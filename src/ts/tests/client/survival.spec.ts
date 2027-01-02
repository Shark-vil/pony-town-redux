import '../lib';
import { expect } from 'chai';
import { stub, useFakeTimers } from 'sinon';
import type { Pony } from '../../client/interfaces';
import { ModeConnection } from '../../client/modeNetwork';
import { createRegion } from '../../common/region';
import { createPalette } from '../../graphics/paletteManager';
import type { Palette } from '../../graphics/interfaces';
import { survivalClient } from '../../modes/survival/client';
import { equipment, fire, kit, schema, shop, shot, wave } from '../../modes/survival/shared/messages';

describe('Survival view', () => {
	function open(game = {}) {
		const palettes: Palette[] = [];
		const paletteManager = {
			addArray(colors: Uint32Array) {
				const palette = createPalette(colors);
				palettes.push(palette);
				return palette;
			},
		};
		const server: any = { modeCommand: stub() };
		const modes = new ModeConnection([survivalClient], { paletteManager, ...game } as any);
		expect(modes.receive(server, 'run', 0, 'survival', schema.signature)).true;
		return { modes, net: modes.channel!, server, palettes };
	}

	it('distinguishes a selected zombie from the nearest one and leaves other ponies selectable', () => {
		const near = { id: 2, x: 2, y: 1 } as Pony, far = { id: 3, x: 6, y: 4 } as Pony;
		const map = { width: 8, height: 8, regionsX: 1, regionsY: 1, regions: [createRegion(0, 0)],
			entitiesById: new Map([[2, near], [3, far]]) };
		const { modes, net, server } = open({ player: { x: 1, y: 1 }, map });
		const clock = useFakeTimers();
		try {
			net.receive(1, wave.id, JSON.stringify({
				phase: 'Defend', seconds: 61, players: 2, left: 2, targets: [3, 2], round: 1, rounds: 3, penalty: 0,
			}));
			const myself = { hp: 100, ammo: 12, credits: 40, weapon: 'pistol', shopping: false, reply: '', west: '', east: '' };
			net.receive(2, kit.id, JSON.stringify(myself));
			expect(net.interactPony!({ id: 4 } as Pony)).false;
			expect(net.interactPony!(far)).true;
			net.panel!.actions[0].run();
			expect(server.modeCommand.calledOnce).true;
			expect(JSON.parse(server.modeCommand.firstCall.args[0])).eql(['run', 1, fire.id, 1, { weapon: 'pistol', target: 3, x: 6, y: 4 }]);
			clock.tick(500);
			net.panel!.actions[0].run();
			expect(JSON.parse(server.modeCommand.secondCall.args[0])[4].target).equal(2);
			net.receive(3, kit.id, JSON.stringify({ ...myself, hp: 0 }));
			clock.tick(500);
			expect(net.panel!.actions).empty;
			net.interactPony!(near);
			expect(server.modeCommand.callCount).equal(2);
		} finally {
			clock.restore();
			modes.close();
		}
	});

	it('attaches gear by race and slot, reacts to nearby hits and releases its palettes on travel', () => {
		const { modes, net, palettes } = open();
		const pony = (id: number, horn = 0, wings = 0) => ({
			id, palettePonyInfo: { horn: { type: horn }, wings: { type: wings } },
		} as Pony);
		const earth = pony(2), unicorn = pony(4, 1), pegasus = pony(8, 0, 1);
		net.receive(1, equipment.id, JSON.stringify({ pistol: [2, 4, 8], rifle: [] }));
		const idle = net.equipment!(unicorn)!;
		expect(idle.head).a('function');
		expect(idle.magic).true;
		expect(idle.mouth).undefined;
		expect(net.equipment!(earth)!.mouth).a('function');
		expect(net.equipment!(pegasus)).equal(net.equipment!(earth));
		expect(net.equipment!(pony(10))).undefined;
		net.receive(2, shot.id, JSON.stringify({ player: 4, target: 10 }));
		const batch = { drawSprite: stub() };
		net.equipment!(unicorn)!.head!(batch as any, 0xffffffff);
		expect(batch.drawSprite.callCount).equal(3);
		expect(net.equipment!(pony(10))!.head).a('function');
		net.receive(3, equipment.id, JSON.stringify({ pistol: [], rifle: [2, 4, 8] }));
		for (const p of [earth, unicorn, pegasus]) {
			const gun = net.equipment!(p)!;
			expect(gun.back).a('function');
			expect(gun.side).a('function');
			expect(gun.magic).undefined;
			expect(gun.mouth).undefined;
		}
		expect(palettes).not.empty;
		modes.close();
		expect(net.equipment).undefined;
		expect(net.interactPony).undefined;
		expect(palettes.every(p => p.refs === 0)).true;
	});

	it('bounds repeated supply inputs and keeps refused orders out of the send queue', () => {
		const { modes, net, server } = open();
		const clock = useFakeTimers();
		try {
			net.receive(1, wave.id, JSON.stringify({
				phase: 'Prepare', seconds: 14, players: 2, left: 0, targets: [], round: 2, rounds: 3, penalty: 0,
			}));
			net.receive(2, kit.id, JSON.stringify({
				hp: 100, ammo: 12, credits: 80, weapon: 'pistol', shopping: true, reply: '', west: '', east: '',
			}));
			const buy = net.panel!.actions.find(a => a.label.includes('rounds'))!;
			for (let i = 0; i < 40; i++) buy.run();
			expect(server.modeCommand.callCount).equal(4);
			expect(net.panel!.status).contain('Wait');
			clock.tick(1000);
			expect(server.modeCommand.callCount).equal(4);
			buy.run();
			expect(server.modeCommand.callCount).equal(5);
		} finally {
			clock.restore();
			modes.close();
		}
	});

	it('previews and cancels without spending, then submits a single confirmed placement', () => {
		const { modes, net, server } = open();
		net.receive(1, wave.id, JSON.stringify({
			phase: 'Prepare', seconds: 12, players: 2, left: 0, targets: [], round: 2, rounds: 3, penalty: 0,
		}));
		net.receive(2, kit.id, JSON.stringify({
			hp: 100, ammo: 12, credits: 40, weapon: 'pistol', shopping: true, reply: '', west: '', east: 'Already barricaded.',
		}));
		const action = (label: string) => net.panel!.actions.find(a => a.label.startsWith(label))!;
		action('East').run();
		expect(action('Build east').disabled).true;
		expect(net.preview).a('function');
		action('Cancel').run();
		expect(net.preview).undefined;
		expect(server.modeCommand.called).false;
		action('West').run();
		action('Build west').run();
		expect(server.modeCommand.callCount).equal(1);
		expect(JSON.parse(server.modeCommand.firstCall.args[0])).eql(['run', 1, shop.id, 1, { item: 'west', round: 2 }]);
		modes.close();
		expect(net.panel).undefined;
	});
});
