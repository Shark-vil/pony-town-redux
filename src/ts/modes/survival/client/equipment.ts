import type { PonyEquipment } from '../../../client/interfaces';
import type { ClientChannel } from '../../../client/modeNetwork';
import { canMagic } from '../../../common/characterRules';
import { WHITE } from '../../../common/colors';
import {
	survivalAura_2, survivalFlare_2, survivalHit_2, survivalPistol_2, survivalRifle_2, survivalSaddle_2,
} from '../../../generated/sprites';
import type { ColorExtra, Palette, PaletteSpriteBatch } from '../../../graphics/interfaces';
import { releasePalette } from '../../../graphics/paletteManager';
import { equipment } from '../shared/messages';
import { combatEffects } from './effects';
import type { combatSound } from './sound';

/** One set of palettes per open channel. Stable pose objects let idle ponies keep their cached batch. */
export function dress(net: ClientChannel, sound?: ReturnType<typeof combatSound>) {
	const palettes: Palette[] = [];
	const sprite = (art: ColorExtra) => {
		const palette = net.game!.paletteManager.addArray(art.palettes![0]);
		palettes.push(palette);
		return (batch: PaletteSpriteBatch, x: number, y: number, color = WHITE) => batch.drawSprite(art.color, color, palette, x, y);
	};
	const pistol = sprite(survivalPistol_2), rifle = sprite(survivalRifle_2), saddle = sprite(survivalSaddle_2);
	const flash = sprite(survivalFlare_2), aura = sprite(survivalAura_2), spark = sprite(survivalHit_2);
	const poses = (recoil: number) => ({
		mouth: {
			mouth(batch, x, y) {
				pistol(batch, x + 15 + recoil, y + 39);
				if (recoil) flash(batch, x + 6 + recoil, y + 37);
			},
		},
		floating: {
			magic: true,
			head(batch, color) {
				aura(batch, 4 + recoil, 40, color);
				pistol(batch, 5 + recoil, 41);
				if (recoil) flash(batch, -4 + recoil, 39);
			},
		},
		mounted: {
			back(batch, x, y) { saddle(batch, x + 33, y + 45); },
			side(batch, x, y) {
				rifle(batch, x + 16 + recoil, y + 49);
				if (recoil) flash(batch, x + 7 + recoil, y + 49);
			},
		},
	} satisfies Record<string, PonyEquipment>);
	const idle = poses(0), firing = poses(3);
	const hit: PonyEquipment = { head: batch => spark(batch, 36, 27) };
	const guns = new Map<number, string>();
	const effects = new Map<number, { until: number; gun?: string }>();
	net.on(equipment, state => {
		guns.clear();
		for (const id of state?.pistol || []) guns.set(id, 'pistol');
		for (const id of state?.rifle || []) guns.set(id, 'rifle');
	});
	const showShot = combatEffects(net, sound, ({ player, target, lethal, rifle }) => {
		const now = performance.now();
		for (const [id, effect] of effects) if (now >= effect.until) effects.delete(id);
		effects.set(player, { until: now + 155, gun: rifle ? 'rifle' : 'pistol' });
		if (!lethal) effects.set(target, { until: now + 180 });
	});
	net.equipment = pony => {
		const effect = effects.get(pony.id);
		const firingNow = effect && performance.now() < effect.until;
		if (effect && !firingNow) effects.delete(pony.id);
		const gun = guns.get(pony.id) || (firingNow && effect?.gun);
		if (!gun) return firingNow ? hit : undefined;
		const pose = firingNow ? firing : idle;
		if (gun === 'rifle') return pose.mounted;
		return pony.palettePonyInfo && canMagic(pony.palettePonyInfo) ? pose.floating : pose.mouth;
	};
	return { showShot, close: () => palettes.forEach(releasePalette) };
}
