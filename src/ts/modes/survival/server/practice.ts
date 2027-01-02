import { Behavior, LogicContext, MapLogic } from '../../../server/sdk';
import { practiceBlueprint } from './practiceBlueprint';
import { activeChannel } from '../../../server/modeNetwork';
import { reportAttack } from '../../../server/weapons';
import { arms } from '../shared/messages';
import { rules } from './rules';

function stop(ctx: LogicContext, actor: string | null) {
	ctx.hideUi(actor, 'practice');
	ctx.leaveCombat(actor);
}

/** East stand. Mirrors the west stand's graph across the lobby. */
const practice: Behavior = {
	use(ctx, { actor }) {
		if (!ctx.enterCombat(actor) || !ctx.equip(actor, 'pistol')) {
			ctx.say(actor, 'Finish your current practice first.');
			return;
		}
		const blocked = () => {
			ctx.say(actor, 'No clear shot. Try again near the stand.');
			stop(ctx, actor);
		};
		const target = ctx.spawnNpc('target', [21, 15]);
		if (!target || !ctx.moveNpc(target, [21, 16]) || !ctx.showUi(actor, 'practice', {
			title: 'SDK practice', text: 'Stay near the stand. Firing in 3 seconds.', button: 'Cancel',
		})) return blocked();
		ctx.after(3, () => {
			// A cancelled attempt must not shoot or close a newer panel.
			if (!ctx.exists(target)) return;
			const aim = ctx.position(target);
			if (!aim || !ctx.shoot(actor, 'pistol', target, aim)) blocked();
		});
	},
	ui: { button(ctx, { actor }) { stop(ctx, actor); } },
	death(ctx, { actor }) {
		ctx.say(actor, 'Target down!');
		stop(ctx, actor);
	},
};

export function installPractice(logic: MapLogic) {
	const pistol = rules.weapons.pistol;
	logic.registerCombat({
		health: 100, spawns: {}, weapons: { pistol }, onShot(c, weapon, { id, x, y }, lethal) {
			const net = activeChannel(c.map);
			if (net) reportAttack(net, arms, c, {
				player: c.pony.id, weapon, x, y, wall: false, hits: [{ target: id, x, y, lethal }],
			}, true);
		},
		npcs: { target: { ...rules.npcs.zombie, name: 'Target', health: pistol.damage } },
	});
	logic.addGraph({ id: 'west', sprite: 'sign', label: 'Blueprint practice', x: 13.5, y: 15.5, range: 5 }, practiceBlueprint);
	logic.add({ id: 'east', sprite: 'sign', label: 'SDK practice', x: 18.5, y: 15.5, range: 5 }, practice);
}
