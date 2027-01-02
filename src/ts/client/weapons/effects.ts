import { DoAction, Pony } from '../interfaces';
import type { ClientChannel } from '../modeNetwork';
import { createHeadAnimation } from '../ponyAnimations';
import { getPonyHeadPosition } from '../ponyDraw';
import { doPonyAction, isPony, setHeadAnimation } from '../ponyHelpers';
import { canMagic } from '../../common/characterRules';
import { multiplyColor } from '../../common/color';
import { isHidden } from '../../common/entityUtils';
import { Eye, Muzzle, Point } from '../../common/interfaces';
import type { Shot, WeaponMessages } from '../../common/weapons';
import { toScreenX, toScreenY, toScreenYWithZ } from '../../common/positionUtils';
import type { PaletteSpriteBatch } from '../../graphics/interfaces';
import type { WeaponView } from './equipment';
import { bearing, chest, levitate } from './aim';
import type { weaponSound } from './sound';

// Match the raised foreleg, snap the jaw closed at contact, then pull the head back.
const bite = createHeadAnimation('bite', 18, false, [
	[1, -1, Eye.Angry, Eye.Angry, Muzzle.FrownTeeth],
	[2, -2, Eye.Angry, Eye.Angry, Muzzle.FrownOpen],
	[-1, 0, Eye.Angry, Eye.Angry, Muzzle.FrownOpen],
	[-4, 2, Eye.Angry, Eye.Angry, Muzzle.FrownOpen],
	[-5, 3, Eye.Angry2, Eye.Angry2, Muzzle.FrownTeeth],
	[-4, 3, Eye.Angry2, Eye.Angry2, Muzzle.FrownTeeth],
	[-3, 2, Eye.Angry, Eye.Angry, Muzzle.FrownOpen],
	[-2, 1, Eye.Angry, Eye.Angry, Muzzle.FrownTeeth],
	[0, 0, Eye.Angry, Eye.Angry, Muzzle.Frown],
	[1, -1, Eye.Angry, Eye.Angry, Muzzle.Frown],
]);

const swing = createHeadAnimation('swing', 33, false, [
	[0, 0], [1, -1], [2, -2], [3, -3], [3, -4], [0, -3], [-4, 0],
	[-5, 3], [-4, 4], [-3, 3], [-2, 2], [-1, 1], [0, 1], [0, 0],
]);

interface Burst {
	start: number;
	x: number;
	y: number;
	direction: number;
	lethal: boolean;
	wood: boolean;
	contact?: Point & { cue: 'knock' | 'boards' | 'bite' | 'impact' };
	gun?: { x: number; y: number; angle?: number; rifle: boolean; player: number };
}

function muzzle(pony: Pony, angle: number, view: WeaponView) {
	const rifle = view.kind === 'rifle';
	if (pony.palettePonyInfo && canMagic(pony.palettePonyInfo))
		return { ...levitate(pony, angle, view.art.color.w, 3), rifle, player: pony.id };
	const right = Math.abs(angle) < Math.PI / 2;
	const x = toScreenX(pony.x), y = toScreenYWithZ(pony.y, pony.z);
	if (rifle) return { x: x + (right ? 24 : -24), y: y - 17, rifle, player: pony.id };
	const head = getPonyHeadPosition({ ...pony.ponyState, headTurned: false }, 0, 0);
	const center = head.x + 35.5;
	const offset = 28 - center;
	return { x: Math.round(x + (right ? offset : -offset)), y: y + head.y + 42, rifle, player: pony.id };
}

function tracer(batch: PaletteSpriteBatch, burst: Burst, age: number) {
	const { x, y, rifle, angle } = burst.gun!;
	const dx = burst.x - x, dy = burst.y - chest - y;
	// A point-blank hit inside the barrel must not send a tracer back through the shooter.
	const length = angle === undefined ? Math.hypot(dx, dy) : Math.max(0, dx * Math.cos(angle) + dy * Math.sin(angle));
	const t = age / 160;
	batch.save();
	batch.translate(x, y);
	batch.rotate(angle ?? Math.atan2(dy, dx));
	batch.globalAlpha = 1 - t;
	const tail = Math.floor(length * t * t);
	batch.drawRect(0xff933b77, tail, -1, length - tail, 3);
	batch.drawRect(0xfff6b9ff, tail, 0, length - tail, 1);
	const reach = Math.round((rifle ? 22 : 14) * (1 - t));
	batch.drawRect(0xff752bff, 1, -2, reach, 5);
	batch.drawRect(0xffb52aff, 3, -4, reach >> 1, 9);
	batch.drawRect(0xffffd6ff, 0, -1, reach, 3);
	batch.drawRect(0xffffeaff, 4, -3, 2, 7);
	batch.restore();
}

function scatter(batch: PaletteSpriteBatch, burst: Burst, age: number) {
	const { x, y, direction, lethal, wood } = burst;
	const count = lethal ? 16 : 9;
	for (let i = 0; i < count; i++) {
		const t = age / (330 + i * 47 % 180);
		if (t >= 1) continue;
		const dx = (i * 13 % 34 - 10) * direction;
		const lift = 4 + i * 7 % 17;
		const px = x + Math.round(dx * t * (lethal ? 1.55 : 1));
		const py = y - Math.round((1 - t) * (23 + t * lift * 4)) + i % 5 - 2;
		const size = 1 + i % 3;
		batch.drawRect(wood ? 0x672c19ff : 0x710f2cff, px, py, size + 1, size + 1);
		batch.drawRect(wood ? 0xffc574ff : i % 2 ? 0xfe4145ff : 0xc51536ff, px, py, size, size);
	}
}

export function combatEffects(net: ClientChannel, messages: WeaponMessages, views: Record<string, WeaponView>,
	sound: Pick<ReturnType<typeof weaponSound>, 'play'> | undefined, fire: (data: Shot, angle: number) => void) {
	const game = net.game!;
	const bursts: Burst[] = [];
	function add(burst: Burst) {
		if (bursts.length === 24) bursts.shift();
		bursts.push(burst);
	}
	function showShot(data: Shot) {
		const { player, weapon, x, y, hits, wall } = data;
		const view = views[weapon];
		if (!view) return;
		const from = game.map.entitiesById.get(player);
		if (!from || !isPony(from) || isHidden(from)) return;
		const angle = bearing(from, data);
		fire(data, angle);
		const start = performance.now(), direction = x > from.x ? 1 : -1;
		const melee = view.kind === 'melee';
		if (melee) {
			if (!from.palettePonyInfo || !canMagic(from.palettePonyInfo)) setHeadAnimation(from, swing);
		} else {
			add({ start, x: toScreenX(x), y: toScreenY(y), direction, lethal: false, wood: wall,
				gun: muzzle(from, angle, view) });
		}
		sound?.play(view.kind === 'melee' ? 'swing' : view.kind, from);
		for (const hit of hits) add({
			start: start + (melee ? 180 : 0), x: toScreenX(hit.x), y: toScreenY(hit.y), direction, lethal: hit.lethal, wood: false,
			contact: melee && hit === hits[0] ? { x: hit.x, y: hit.y, cue: 'impact' } : undefined,
		});
	}
	net.on(messages.shot, showShot);
	function showStrike({ zombie, x, y, wall, broken }: Point & { zombie: number; wall: boolean; broken: boolean }) {
		const from = game.map.entitiesById.get(zombie);
		if (from && isPony(from)) {
			doPonyAction(from, DoAction.Boop);
			setHeadAnimation(from, bite);
		}
		add({ start: performance.now() + 4000 / bite.fps, x: toScreenX(x), y: toScreenY(y),
			contact: { x, y, cue: broken ? 'boards' : wall ? 'knock' : 'bite' },
			direction: from && from.x > x ? -1 : 1, lethal: false, wood: wall });
	}
	net.lights = (batch, now, lighting) => {
		for (const { gun, start } of bursts) {
			if (!gun || now - start >= 180) continue;
			const radius = gun.rifle ? 115 : 86;
			const color = multiplyColor(0xffac47ff, 1 - (now - start) / 180);
			if (lighting) {
				lighting.source = game.map.entitiesById.get(gun.player);
				lighting.filter(batch, color, gun.x, gun.y, radius * 2, radius * 2);
				lighting.source = undefined;
			} else batch.drawImage(color, -1, -1, 2, 2, gun.x - radius, gun.y - radius, radius * 2, radius * 2);
		}
	};
	net.ground = batch => {
		const now = performance.now();
		for (const { start, x, y, direction, wood, lethal, gun } of bursts) {
			const age = now - start;
			if (gun || wood || age < 325 || age >= 4600) continue;
			const w = lethal ? 9 : 5;
			batch.save();
			batch.globalAlpha = Math.min(1, (age - 325) / 150, (4600 - age) / 1200);
			batch.drawRect(0x650e25cf, x - w, y - 1, w * 2, 4);
			batch.drawRect(0x650e25cf, x - 2, y + 3, w, 2);
			batch.drawRect(0xb31831ee, x - w + 1, y - 2, w + 3, 4);
			batch.drawRect(0x970e2aff, x - 1, y, w + 3, 3);
			batch.drawRect(0xe73242cc, x - w + 3, y - 2, 3, 1);
			batch.drawRect(0x800e24ff, x - direction * (w + 1), y + 4, 2, 2);
			batch.drawRect(0x8e122aff, x + direction * (w + 4), y - 3, 4, 2);
			batch.drawRect(0xb31c33ff, x + direction * (w + 8), y + 2, 2, 1);
			batch.restore();
		}
	};
	net.effects = (batch, now) => {
		for (let i = bursts.length - 1; i >= 0; i--) {
			const burst = bursts[i], age = now - burst.start;
			if (age >= (burst.wood || burst.gun ? 520 : 4600)) bursts.splice(i, 1);
			if (age < 0 || age > 520) continue;
			if (burst.contact) {
				if (age < 150) sound?.play(burst.contact.cue, burst.contact);
				burst.contact = undefined;
			}
			if (burst.gun && age < 160) tracer(batch, burst, age);
			if (!burst.gun || burst.wood) scatter(batch, burst, age);
		}
	};
	return { showShot, showStrike };
}
