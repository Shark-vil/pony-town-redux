import { getEntityKeys, placeableEntities } from '../common/entities';
import { PONY_TYPE } from '../common/constants';
import * as sprites from '../generated/sprites';
import type { Sprite } from '../graphics/interfaces';
import { entityViews } from './entityViews';
import { SpritePaint } from './spriteLayers';
import type { SpriteLayer, SpriteProjectAtlas } from './spriteProject';

type Art = SpritePaint['sprite'];

interface AtlasEntry {
	sprite: Art;
	paletteCount: number;
	frames?: number;
	source: 'static' | 'animated' | 'shadow';
	origin: { ox: number; oy: number };
}

/** Resolve stable keys against this build only. Imported sheet indices never select a file or frame. */
export class StudioAtlas {
	readonly entries = new Map<string, AtlasEntry>();
	readonly objects = new Map<string, SpriteLayer | undefined>();
	readonly traders = new Set(placeableEntities.map(item => getEntityKeys()[item.type]));
	readonly lookup: SpriteProjectAtlas = key => this.entries.get(key);

	constructor() {
		const keys = new Map<Art, string>();
		const sheet = new Set(sprites.paletteSpriteSheet.sprites);
		const supported = (frame: Sprite) => frame && sheet.has(frame) && frame.w > 0 && frame.h > 0;
		for (const [name, value] of Object.entries(sprites)) {
			if (!value || typeof value !== 'object' || 'extra' in value) continue;
			const sprite = value as Art;
			if (sprite.shadow && !supported(sprite.shadow)) continue;
			let frame: Sprite | undefined;
			let paletteCount = 1;
			if ('frames' in sprite) {
				if (!sprite.palette?.length || !sprite.frames?.length || !sprite.frames.every(supported)) continue;
				frame = sprite.frames[0];
			} else if (sprite.color) {
				if (!supported(sprite.color) || !sprite.palettes?.length || !sprite.palettes.every(p => p?.length)) continue;
				frame = sprite.color;
				paletteCount = sprite.palettes.length;
			} else {
				frame = sprite.shadow;
			}
			if (!frame) continue;
			this.entries.set(name, {
				sprite, paletteCount, frames: 'frames' in sprite ? sprite.frames.length : undefined,
				source: 'frames' in sprite ? 'animated' : sprite.color ? 'static' : 'shadow',
				origin: { ox: frame.ox + Math.floor(frame.w / 2), oy: frame.oy + frame.h - 1 },
			});
			keys.set(sprite, name);
		}
		getEntityKeys().forEach((name, type) => {
			if (type === 0 || type === PONY_TYPE) return;
			const art = entityViews.get(name)?.find(view => view.art)?.art;
			const spriteKey = art && keys.get(art.sprite);
			this.objects.set(name, art && spriteKey
				? { spriteKey, ox: art.dx, oy: art.dy, palette: art.palette, fps: art.fps || 8 } : undefined);
		});
	}

	layer(spriteKey: string): SpriteLayer {
		const item = this.entries.get(spriteKey);
		if (!item) throw new Error('Missing atlas entry ' + spriteKey);
		return { spriteKey, ...item.origin, palette: 0, fps: 8 };
	}
}
