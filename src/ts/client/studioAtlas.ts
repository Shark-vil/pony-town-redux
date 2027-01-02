import { getEntityKeys, placeableEntities } from '../common/entities';
import { PONY_TYPE } from '../common/constants';
import { Season } from '../common/interfaces';
import type { EntityView } from './mixins';
import * as sprites from '../generated/sprites';
import type { Sprite } from '../graphics/interfaces';
import { entityViews } from './entityViews';
import { SpritePaint } from './spriteLayers';
import type { SpriteLayer, SpriteProjectAtlas } from './spriteProject';

type Art = SpritePaint['sprite'];
const overrides = [['spring', Season.Spring], ['autumn', Season.Autumn], ['winter', Season.Winter]] as const;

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
	readonly seasonal = new Map<string, Map<Season, SpriteLayer | undefined>>();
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
		const layer = ({ sprite, dx, dy, palette, fps }: NonNullable<EntityView['art']>): SpriteLayer | undefined => {
			const spriteKey = keys.get(sprite);
			const count = spriteKey && this.entries.get(spriteKey)?.paletteCount;
			if (!spriteKey || !count || palette < 0 || palette >= count) return undefined;
			return { spriteKey, ox: dx, oy: dy, palette, fps: fps || 8 };
		};
		getEntityKeys().forEach((name, type) => {
			if (type === 0 || type === PONY_TYPE) return;
			const art = entityViews.get(name)?.find(view => view.art)?.art;
			const base = art && layer(art);
			this.objects.set(name, base);
			if (!art?.seasons) return;
			const seasons = art.seasons;
			const count = base?.spriteKey && this.entries.get(base.spriteKey)?.paletteCount;
			// A single layer can vary palettes. A different sprite or anchor needs a season-specific copy.
			if (base && count && Object.values(seasons).every(s => s.sprite === art.sprite && s.dx === art.dx
				&& s.dy === art.dy && s.palette >= 0 && s.palette < count)) {
				for (const [key, season] of overrides) {
					if (seasons[season].palette !== base.palette) base[key] = seasons[season].palette;
				}
			} else {
				const variants = new Map<Season, SpriteLayer | undefined>();
				for (const season of [Season.Spring, Season.Summer, Season.Autumn, Season.Winter]) {
					variants.set(season, layer(seasons[season]));
				}
				this.seasonal.set(name, variants);
			}
		});
	}

	objectArt(name: string, season: Season) {
		const variants = this.seasonal.get(name);
		return variants ? variants.get(season) : this.objects.get(name);
	}

	palette(layer: SpriteLayer, season: Season) {
		for (const [key, value] of overrides) if (season === value) return layer[key] ?? layer.palette;
		return layer.palette;
	}

	matchesSprite(name: string, query: string) {
		const variants = this.seasonal.get(name);
		const choices = variants ? variants.values() : [this.objects.get(name)];
		for (const choice of choices) if (choice?.spriteKey?.toLowerCase().includes(query)) return true;
		return false;
	}

	layer(spriteKey: string): SpriteLayer {
		const item = this.entries.get(spriteKey);
		if (!item) throw new Error('Missing atlas entry ' + spriteKey);
		return { spriteKey, ...item.origin, palette: 0, fps: 8 };
	}
}
