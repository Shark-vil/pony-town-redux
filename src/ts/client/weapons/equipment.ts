import type { PonyEquipment } from '../interfaces';
import type { ClientChannel } from '../modeNetwork';
import { canMagic } from '../../common/characterRules';
import { WHITE } from '../../common/colors';
import { tileHeight } from '../../common/constants';
import type { Point } from '../../common/interfaces';
import type { Shot, WeaponMessages } from '../../common/weapons';
import {
	survivalAura_2, survivalFlare_2, survivalHit_2, survivalPistol_2, survivalRifle_2, survivalSaddle_2, weaponBat_2, weaponBitePistol_2,
} from '../../generated/sprites';
import type { ColorExtra, Palette, PaletteSpriteBatch } from '../../graphics/interfaces';
import { releasePalette } from '../../graphics/paletteManager';
import { combatEffects } from './effects';
import type { weaponSound } from './sound';

export interface WeaponView {
	kind: 'pistol' | 'rifle' | 'melee';
	art: ColorExtra;
}

export const standardViews = {
	pistol: { kind: 'pistol', art: survivalPistol_2 },
	rifle: { kind: 'rifle', art: survivalRifle_2 },
	bat: { kind: 'melee', art: weaponBat_2 },
} satisfies Record<string, WeaponView>;

// The head winds up for four frames. Contact is on frame five.
const angles = [0, .24, .55, .86, 1, .53, -.17, -.76, -.93, -.81, -.54, -.28, -.1, 0];
const frameMs = 30;

export function attackInput(net: ClientChannel, messages: WeaponMessages, show: (shot: Shot) => void) {
	let next = 0;
	return (weapon: string, at: Point, target = 0) => {
		if (performance.now() < next) return;
		next = performance.now() + 250;
		// Mouse and tap coordinates are projected at chest height. Entity positions are at the hooves.
		const y = target ? at.y : at.y + 23 / tileHeight;
		net.call(messages.fire, { weapon, target, x: at.x, y }).then(show, () => { /* Never replay a refused shot. */ });
	};
}

export function dress(net: ClientChannel, messages: WeaponMessages, views: Record<string, WeaponView>,
	sound?: Pick<ReturnType<typeof weaponSound>, 'play' | 'prepare'>) {
	const palettes: Palette[] = [];
	const sprite = (art: ColorExtra, colors = art.palettes![0]) => {
		const palette = net.game!.paletteManager.addArray(colors);
		palettes.push(palette);
		return (batch: PaletteSpriteBatch, x: number, y: number, color = WHITE) => batch.drawSprite(art.color, color, palette, x, y);
	};
	const bite = sprite(weaponBitePistol_2), saddle = sprite(survivalSaddle_2);
	const flash = sprite(survivalFlare_2), aura = sprite(survivalAura_2), spark = sprite(survivalHit_2);
	function poses({ kind, art }: WeaponView) {
		const draw = sprite(art);
		const pistol = kind === 'pistol', melee = kind === 'melee';
		// Tint a white silhouette so dark outlines do not absorb the horn colour.
		const glow = pistol ? aura : sprite(art, art.palettes![0].map(c => c ? WHITE : 0));
		function pose(frame: number, magic: boolean): PonyEquipment {
			const recoil = frame ? 3 : 0;
			function float(batch: PaletteSpriteBatch, x: number, y: number, color: number) {
				if (pistol) glow(batch, x - 1, y - 1, color);
				else {
					glow(batch, x - 1, y, color);
					glow(batch, x + 1, y, color);
					glow(batch, x, y - 1, color);
					glow(batch, x, y + 1, color);
				}
				draw(batch, x, y);
			}
			if (melee) {
				function swing(batch: PaletteSpriteBatch, x: number, y: number, color?: number) {
					batch.save();
					batch.translate(x, y);
					batch.rotate(angles[frame]);
					const top = -Math.floor(art.color.h / 2);
					if (color !== undefined) float(batch, -23, top, color);
					else draw(batch, -23, top);
					batch.restore();
				}
				return magic ? { magic, head(batch, color) { swing(batch, 20, 42, color); } } :
					{ mouth(batch, x, y) { swing(batch, x + 31, y + 43); } };
			}
			if (magic) return { magic, head(batch, color) {
				const x = (pistol ? 5 : -15) + recoil, y = pistol ? 41 : 37;
				float(batch, x, y, color);
				if (recoil) flash(batch, x - 9, 39);
			} };
			if (pistol) return { mouth(batch, x, y) {
				bite(batch, x + 7 + recoil, y + 39);
				if (recoil) flash(batch, x - 2 + recoil, y + 38);
			} };
			return {
				back(batch, x, y) { saddle(batch, x + 33, y + 45); },
				side(batch, x, y) {
					draw(batch, x + 16 + recoil, y + 49);
					if (recoil) flash(batch, x + 7 + recoil, y + 49);
				},
			};
		}
		const frames = (magic: boolean) => Array.from({ length: melee ? angles.length : 2 }, (_, index) => {
			const idle = pose(index, magic);
			return { idle, left: { ...idle, facingRight: false }, right: { ...idle, facingRight: true } };
		});
		return { magic: frames(true), normal: frames(false), melee };
	}

	// Reuse a cached draw batch until the equipment or frame changes.
	const gear = new Map(Object.entries(views).map(([key, view]) => [key, poses(view)]));
	const hit: PonyEquipment = { head: batch => spark(batch, 36, 27) };
	const equipped = new Map<number, string>();
	const effects = new Map<number, { start: number; end: number; weapon?: string; right?: boolean }>();
	net.on(messages.equipment, state => {
		for (const { weapon, players } of state || []) for (const id of players) {
			const previous = equipped.get(id);
			if (previous && previous !== weapon) {
				const at = net.game!.map.entitiesById.get(id);
				if (at) sound?.play('equip', at);
			}
		}
		equipped.clear();
		for (const { weapon, players } of state || []) for (const id of players) equipped.set(id, weapon);
		if (equipped.size) sound?.prepare();
	});
	const effectsView = combatEffects(net, messages, views, sound, ({ player, weapon, hits, x }) => {
		const now = performance.now(), melee = gear.get(weapon)?.melee;
		for (const [id, effect] of effects) if (now >= effect.end) effects.delete(id);
		const right = x > (net.game!.map.entitiesById.get(player)?.x ?? x);
		effects.set(player, { start: now, end: now + (melee ? angles.length * frameMs : 155), weapon, right });
		const start = now + (melee ? 6 * frameMs : 0);
		for (const hit of hits) if (!hit.lethal) effects.set(hit.target, { start, end: start + 180 });
	});
	net.equipment = pony => {
		const now = performance.now(), effect = effects.get(pony.id);
		const active = effect && now >= effect.start && now < effect.end;
		if (effect && now >= effect.end) effects.delete(pony.id);
		const key = equipped.get(pony.id) || (active && effect.weapon);
		const pose = key && gear.get(key);
		if (!pose) return active && !effect.weapon ? hit : undefined;
		const frames = pony.palettePonyInfo && canMagic(pony.palettePonyInfo) ? pose.magic : pose.normal;
		if (!active || effect.weapon !== key) return frames[0].idle;
		const frame = pose.melee ? Math.floor((now - effect.start) / frameMs) : 1;
		return effect.right ? frames[frame].right : frames[frame].left;
	};
	return { ...effectsView, close: () => palettes.forEach(releasePalette) };
}
