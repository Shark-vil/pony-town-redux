import '../lib';
import { expect } from 'chai';
import { stub, useFakeTimers } from 'sinon';
import { DoAction, Pony } from '../../client/interfaces';
import { ClientChannel, ModeConnection } from '../../client/modeNetwork';
import { defaultPonyState } from '../../client/ponyHelpers';
import { createPony, updatePonyEntity } from '../../client/pony';
import { collapse, fallenFace, stand } from '../../client/ponyAnimations';
import { combatEffects } from '../../client/weapons/effects';
import { standardViews } from '../../client/weapons/equipment';
import { PONY_TYPE } from '../../common/constants';
import { EntityState, Season } from '../../common/interfaces';
import { createRegion } from '../../common/region';
import { createPalette } from '../../graphics/paletteManager';
import type { Palette } from '../../graphics/interfaces';
import { survivalClient } from '../../modes/survival/client';
import { offerSound } from '../../modes/survival/client/sound';
import { arms, equipment, fire, kit, schema, shop, shot, strike, wave } from '../../modes/survival/shared/messages';

describe('Survival view', () => {
	it('interrupts a moving pony, settles without looping and restores the standing pose', () => {
		const pony = createPony(2, EntityState.PonyStanding, undefined, {} as Palette, { addArray: stub() } as any);
		pony.vx = 2;
		updatePonyEntity(pony, .1, 100, false);
		pony.state = EntityState.PonyFallen;
		pony.doAction = DoAction.Boop;
		updatePonyEntity(pony, .01, 110, false);
		expect(pony.ponyState.animation).equal(collapse);
		expect(pony.ponyState.animationFrame).equal(0);
		pony.vx = 0;
		updatePonyEntity(pony, .25, 360, false);
		expect(pony.ponyState.animationFrame).within(4, 7);
		for (const delta of [1, 2.5]) {
			updatePonyEntity(pony, delta, 360, false);
			expect(pony.ponyState.animationFrame).equal(collapse.frames.length - 1);
			expect(pony.ponyState.headAnimation).equal(fallenFace);
		}
		pony.state = EntityState.PonyStanding;
		updatePonyEntity(pony, .02, 4000, false);
		expect(pony.ponyState.animation).equal(stand);
		expect(pony.ponyState.headAnimation).undefined;
		expect(pony.ponyState.headTilt).equal(0);
	});

	it('prepares combat audio on explicit opt-in before the first practice shot', () => {
		const browser = { soundEffects: false, uiSounds: false, volume: 0 };
		const audio = { setVolume: stub(), play: stub(), prepareEffects: stub() };
		const game = { settings: { browser, saveBrowserSettings: stub() }, audio,
			get uiSoundsEnabled() { return browser.soundEffects && browser.uiSounds; },
			get volume() { return browser.volume; },
		};
		const panel = { title: '', text: '', actions: [{ label: 'Ready', run() {} }] };
		const prepare = stub();
		offerSound(game as any, panel, prepare);
		expect(prepare.called || browser.soundEffects).false;
		panel.actions[1].run();
		expect(prepare.calledOnce && audio.play.calledOnce && audio.setVolume.calledWith(40)).true;
		expect(browser).eql({ soundEffects: true, uiSounds: true, volume: 40 });
		expect(game.settings.saveBrowserSettings.calledOnce).true;
		expect(panel.actions.map(a => a.label)).eql(['Ready']);
		offerSound(game as any, panel, prepare);
		expect(panel.actions).length(1);
	});

	function open(game = {}) {
		const palettes: Palette[] = [];
		const paletteManager = {
			addArray(colors: Uint32Array) {
				const palette = createPalette(colors);
				palettes.push(palette);
				return palette;
			},
		};
		const server: any = { modeCommand: stub(), modeRequest: stub().resolves({ error: 'refused' }) };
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
				phase: 'Defend', seconds: 61, players: 2, left: 2, targets: [3, 2], round: 1, rounds: 7, penalty: 0,
			}));
			const myself = { hp: 100, ammo: 12, credits: 40, weapon: 'pistol', firearm: 'pistol', melee: 'bat', boards: false, near: '', shopping: false, reply: '', north: '', south: '', west: '', east: '' };
			net.receive(2, kit.id, JSON.stringify(myself));
			expect(net.interactPony!({ id: 4 } as Pony)).false;
			expect(net.interactPony!(far)).true;
			net.panel!.actions[0].run();
			expect(server.modeRequest.calledOnce).true;
			expect(JSON.parse(server.modeRequest.firstCall.args[0])).eql(['run', 1, fire.id, 3, { weapon: 'pistol', target: 3, x: 6, y: 4 }]);
			clock.tick(500);
			net.panel!.actions[0].run();
			expect(JSON.parse(server.modeRequest.secondCall.args[0])[4].target).equal(2);
			clock.tick(500);
			expect(net.aim!({ x: 7, y: 1 })).true;
			const click = JSON.parse(server.modeRequest.thirdCall.args[0])[4];
			expect(click).include({ x: 7, target: 0 });
			expect(click.y).closeTo(1 + 23 / 24, .001);
			net.receive(3, kit.id, JSON.stringify({ ...myself, ammo: 0 }));
			expect(net.panel!.actions[0].disabled).true;
			expect(net.panel!.actions[1].label).equal('Draw bat');
			net.panel!.actions[1].run();
			expect(JSON.parse(server.modeCommand.firstCall.args[0])[4]).eql({ item: 'switch', round: 1 });
			net.receive(4, kit.id, JSON.stringify({ ...myself, hp: 0 }));
			expect(net.aim!({ x: 7, y: 1 })).false;
			clock.tick(500);
			expect(net.panel!.actions).empty;
			net.interactPony!(near);
			expect(server.modeRequest.callCount).equal(3);
		} finally {
			clock.restore();
			modes.close();
		}
	});

	it('attaches gear by race and slot, reacts to nearby hits and releases its palettes on travel', () => {
		const entitiesById = new Map<number, Pony>();
		const { modes, net, palettes } = open({ map: { entitiesById } });
		const pony = (id: number, horn = 0, wings = 0) => ({
			id, x: 1, y: 1, z: 0, type: PONY_TYPE, palettePonyInfo: { magicColorValue: 0x72ffbcff, horn: { type: horn }, wings: { type: wings } },
		} as Pony);
		const earth = pony(2), unicorn = pony(4, 1), pegasus = pony(8, 0, 1);
		entitiesById.set(4, unicorn);
		net.receive(1, equipment.id, JSON.stringify([{ weapon: 'pistol', players: [2, 4, 8], angles: [0, 128, 0] }]));
		const idle = net.equipment!(unicorn)!;
		expect(idle.float).a('function');
		expect(idle.magic).true;
		expect(idle.mouth).undefined;
		expect(net.equipment!(earth)!.mouth).a('function');
		expect(net.equipment!(pegasus)).equal(net.equipment!(earth));
		expect(net.equipment!(pony(10))).undefined;
		net.receive(2, shot.id, JSON.stringify({
			player: 4, weapon: 'pistol', x: 5, y: 8, wall: false, hits: [{ target: 10, x: 5, y: 8, lethal: false }],
		}));
		const batch = { drawSprite: stub(), save: stub(), restore: stub(), translate: stub(), rotate: stub(), scale: stub() };
		net.equipment!(unicorn)!.float!(batch as any, unicorn);
		expect(batch.drawSprite.callCount).equal(3);
		expect(net.equipment!(pony(10))!.head).a('function');
		net.receive(3, equipment.id, JSON.stringify([{ weapon: 'rifle', players: [2, 4, 8], angles: [0, 128, 0] }]));
		expect(net.equipment!(unicorn)!.magic).true;
		batch.drawSprite.resetHistory();
		net.equipment!(unicorn)!.float!(batch as any, unicorn);
		const [, tint, glow] = batch.drawSprite.firstCall.args;
		expect(tint).equal(0x72ffbcff);
		expect(new Set(glow.colors)).eql(new Set([0, 0xffffffff]));
		expect(batch.drawSprite.lastCall.args[2]).not.equal(glow);
		for (const p of [earth, pegasus]) {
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

	it('mirrors across the pony, turns locally between packets and traces from the rotated muzzle', () => {
		const player = { id: 1, type: PONY_TYPE, x: 10, y: 10, z: 0, palettePonyInfo: { horn: { type: 1 } } } as Pony;
		const { modes, net, server } = open({ player, map: { entitiesById: new Map([[1, player]]) } });
		const clock = useFakeTimers();
		try {
			const batch = { drawRect: stub(), drawSprite: stub(), save() {}, restore() {}, rotate: stub(), translate: stub(), scale: stub() };
			net.receive(1, equipment.id, JSON.stringify([{ weapon: 'pistol', players: [1], angles: [128] }]));
			const draw = () => net.equipment!(player)!.float!(batch as any, player);
			draw();
			expect(batch.translate.lastCall.args).eql([285, 217]);
			expect(batch.scale.called).false;
			net.point!({ x: 13, y: 10 - 23 / 24 });
			draw();
			expect(batch.translate.lastCall.args).eql([355, 217]);
			expect(batch.scale.lastCall.args).eql([-1, 1]);
			expect(JSON.parse(server.modeCommand.lastCall.args[0]).slice(2)).eql([arms.aim.id, 1, 0]);
			net.point!({ x: 10, y: 3 });
			draw();
			expect(batch.rotate.lastCall.args[0]).closeTo(-Math.PI / 2, .0001);
			expect(server.modeCommand.calledOnce).true;
			clock.tick(350);
			net.point!();
			expect(JSON.parse(server.modeCommand.lastCall.args[0]).slice(2)).eql([arms.aim.id, 1, 192]);
			const other = { ...player, id: 2 };
			net.receive(2, equipment.id, JSON.stringify([{ weapon: 'pistol', players: [1, 2], angles: [192, 192] }]));
			batch.scale.resetHistory();
			net.equipment!(other)!.float!(batch as any, other);
			expect(batch.scale.lastCall.args).eql([-1, 1]);
			net.receive(2, shot.id, JSON.stringify({ player: 1, weapon: 'pistol', x: 13, y: 14, hits: [], wall: false }));
			draw();
			expect(net.equipment!(player)!.facingRight).undefined;
			expect(batch.rotate.lastCall.args[0]).closeTo(Math.PI / 4, .0001);
			const muzzle = batch.translate.lastCall.args;
			expect(muzzle).eql([343, 240]);
			net.effects!(batch as any, performance.now());
			expect(batch.translate.lastCall.args).eql(muzzle);
			expect(batch.rotate.lastCall.args[0]).closeTo(Math.PI / 4, .0001);
			clock.tick(500);
			net.receive(3, shot.id, JSON.stringify({ player: 1, weapon: 'pistol', x: 9.9, y: 10, hits: [], wall: true }));
			batch.drawRect.resetHistory();
			net.effects!(batch as any, performance.now());
			expect(batch.drawRect.firstCall.args[3]).equal(0);
		} finally {
			clock.restore();
			modes.close();
		}
		expect(net.point).undefined;
	});

	it('keeps a lethal hit visible after removal, then clears the flash, stain and practice weapon', () => {
		const player = { id: 1, type: PONY_TYPE, x: 15, y: 16, z: 0, vx: 1, ponyState: defaultPonyState() } as Pony;
		const { modes, net } = open({ map: { entitiesById: new Map([[1, player]]) } });
		const clock = useFakeTimers();
		try {
			const batch = { drawRect: stub(), drawImage: stub(), save() {}, restore() {}, rotate() {}, translate() {} };
			net.receive(1, shot.id, JSON.stringify({
				player: 1, weapon: 'pistol', x: 10, y: 16, wall: false, hits: [{ target: 2, x: 10, y: 16, lethal: true }],
			}));
			expect(net.equipment!(player)!.mouth).a('function');
			expect(net.equipment!(player)!.facingRight).false;
			net.lights!(batch as any, performance.now());
			net.effects!(batch as any, performance.now());
			expect(batch.drawImage.calledOnce && batch.drawRect.called).true;
			clock.tick(600);
			expect(net.equipment!(player)).undefined;
			batch.drawRect.resetHistory();
			net.effects!(batch as any, performance.now());
			expect(batch.drawRect.called).false;
			net.ground!(batch as any);
			expect(batch.drawRect.called).true;
			clock.tick(4100);
			batch.drawRect.resetHistory();
			net.ground!(batch as any);
			expect(batch.drawRect.called).false;
		} finally {
			clock.restore();
			modes.close();
		}
		expect(net.ground || net.effects || net.lights).undefined;
	});

	it('swings from the jaw or by magic and leaves no blood on a miss', () => {
		const player = { id: 1, type: PONY_TYPE, x: 15, y: 16, z: 0, ponyState: defaultPonyState() } as Pony;
		const mage = { ...player, id: 2, palettePonyInfo: { horn: { type: 1 } } } as Pony;
		const { modes, net } = open({ map: { entitiesById: new Map([[1, player], [2, mage]]) } });
		const clock = useFakeTimers();
		try {
			net.receive(1, equipment.id, JSON.stringify([{ weapon: 'axe', players: [1, 2], angles: [0, 128] }]));
			const rest = net.equipment!(player);
			for (const player of [1, 2]) net.receive(1 + player, shot.id, JSON.stringify({
				player, weapon: 'axe', x: 13, y: 16, wall: false, hits: [],
			}));
			clock.tick(160);
			expect(player.headAnimation?.name).equal('swing');
			expect(mage.headAnimation).undefined;
			expect(net.equipment!(mage)!.magic).true;
			expect(net.equipment!(player)).not.equal(rest);
			clock.tick(400);
			expect(net.equipment!(player)).equal(rest);
			const batch = { drawRect: stub() };
			net.ground!(batch as any);
			expect(batch.drawRect.called).false;
		} finally {
			clock.restore();
			modes.close();
		}
	});

	it('plays a thump at melee contact only on a hit and differentiates a broken door', () => {
		const player = { id: 2, type: PONY_TYPE, x: 10, y: 16 } as Pony;
		const net = { game: { map: { entitiesById: new Map([[2, player]]) } }, on: stub() } as unknown as ClientChannel;
		const clock = useFakeTimers(), play = stub();
		try {
			const fx = combatEffects(net, arms, standardViews, { play }, stub());
			const swing = { player: 2, weapon: 'bat', x: 11, y: 16, wall: false, hits: [] };
			const hit = { target: 3, x: 11, y: 16, lethal: true };
			fx.showShot(swing);
			fx.showShot({ ...swing, hits: [hit] });
			const frame = (ms: number) => net.effects!({ drawRect: stub() } as any, ms);
			frame(170);
			expect(play.args.map(a => a[0])).eql(['swing', 'swing']);
			frame(180);
			frame(190);
			for (const broken of [true, false]) fx.showStrike({ zombie: 2, x: 10, y: 16, wall: true, broken });
			frame(250);
			expect(play.args.map(a => a[0])).eql(['swing', 'swing', 'impact', 'knock', 'boards']);
		} finally {
			clock.restore();
		}
	});

	it('animates a zombie on impact and leaves no blood on a wooden wall', () => {
		const zombie = { id: 2, type: PONY_TYPE, x: 10, y: 16 } as Pony;
		const { modes, net } = open({ map: { entitiesById: new Map([[2, zombie]]) } });
		const clock = useFakeTimers();
		try {
			const batch = { drawRect: stub(), save() {}, restore() {} };
			net.receive(1, strike.id, JSON.stringify({ zombie: 2, x: 10.4, y: 16, wall: true, broken: false }));
			expect(zombie.doAction).equal(DoAction.Boop);
			expect(zombie.headAnimation).include({ name: 'bite', loop: false });
			clock.tick(700);
			net.ground!(batch as any);
			expect(batch.drawRect.called).false;
			net.receive(2, strike.id, JSON.stringify({ zombie: 2, x: 10.6, y: 16, wall: false, broken: false }));
			clock.tick(700);
			net.ground!(batch as any);
			expect(batch.drawRect.called).true;
		} finally {
			clock.restore();
			modes.close();
		}
	});

	it('bounds repeated supply inputs and keeps refused orders out of the send queue', () => {
		const { modes, net, server } = open();
		const clock = useFakeTimers();
		try {
			net.receive(1, wave.id, JSON.stringify({
				phase: 'Prepare', seconds: 14, players: 2, left: 0, targets: [], round: 2, rounds: 7, penalty: 0,
			}));
			net.receive(2, kit.id, JSON.stringify({
				hp: 100, ammo: 12, credits: 80, weapon: 'pistol', firearm: 'pistol', melee: 'bat', boards: false, near: '', shopping: true, reply: '', north: '', south: '', west: '', east: '',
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

	it('shows ghost boards after buying and enables installation only at a clear door', () => {
		const { modes, net, server } = open();
		net.receive(1, wave.id, JSON.stringify({
			phase: 'Prepare', seconds: 12, players: 2, left: 0, targets: [], round: 2, rounds: 7, penalty: 0,
		}));
		const carried = { hp: 100, ammo: 12, credits: 20, weapon: 'pistol', firearm: 'pistol', melee: 'bat',
			boards: true, near: '', shopping: false, reply: '', north: '', south: '', west: '', east: '' };
		net.receive(2, kit.id, JSON.stringify(carried));
		const install = () => net.panel!.actions.find(a => a.label.startsWith('Install'));
		expect(net.preview).a('function');
		expect(install()).undefined;
		net.receive(3, kit.id, JSON.stringify({ ...carried, near: 'west', west: 'Move clear of the doorway.' }));
		expect(install()!.disabled).true;
		net.receive(4, kit.id, JSON.stringify({ ...carried, near: 'west' }));
		expect(install()!.disabled).false;
		install()!.run();
		expect(JSON.parse(server.modeCommand.firstCall.args[0])[4]).eql({ item: 'west', round: 2 });
		net.receive(5, kit.id, JSON.stringify({ ...carried, boards: false }));
		expect(net.preview).undefined;
		modes.close();
	});

	it('previews and cancels without spending, then submits a single confirmed placement', () => {
		const { modes, net, server } = open();
		net.receive(1, wave.id, JSON.stringify({
			phase: 'Prepare', seconds: 12, players: 2, left: 0, targets: [], round: 2, rounds: 7, penalty: 0,
		}));
		net.receive(2, kit.id, JSON.stringify({
			hp: 100, ammo: 12, credits: 40, weapon: 'pistol', firearm: 'pistol', melee: 'bat', boards: false, near: '', shopping: true, reply: '', north: '', south: '', west: '', east: 'Already barricaded.',
		}));
		const action = (label: string) => net.panel!.actions.find(a => a.label.startsWith(label))!;
		action('Build from crate').run();
		action('East').run();
		expect(action('Build east').disabled).true;
		expect(net.preview).a('function');
		action('Cancel').run();
		expect(net.preview).undefined;
		expect(server.modeCommand.called).false;
		for (const name of ['↑ North', '↓ South']) {
			action(name).run();
			const drawRect = stub();
			net.preview!({ drawRect } as any, Season.Summer);
			expect(drawRect.args.some(([,,, width]) => width === 32)).true;
			action('Cancel').run();
		}
		action('← West').run();
		action('Build west').run();
		expect(server.modeCommand.callCount).equal(1);
		expect(JSON.parse(server.modeCommand.firstCall.args[0])).eql(['run', 1, shop.id, 1, { item: 'west', round: 2 }]);
		modes.close();
		expect(net.panel).undefined;
	});
});
