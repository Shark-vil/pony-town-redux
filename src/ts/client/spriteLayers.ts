import { addRect, rect } from '../common/rect';
import { EntityFlags, Rect } from '../common/interfaces';
import type { PaletteRenderable } from '../graphics/interfaces';
import { firefly_light } from '../generated/sprites';
import {
	AnimatedRenderable, EntityView, mixAnimation, mixBobbing, mixDraw, mixDrawSeasonal, mixDrawShadow, mixLight, mixLightSprite,
	mixPickable, withBounds,
} from './mixins';
import type { SpriteLayer, SpriteProject } from './spriteProject';

export type SpritePaint = Omit<SpriteLayer, 'spriteKey'> & { sprite: PaletteRenderable | AnimatedRenderable };

function layerView({ sprite, ox, oy, fps, palette, first, last, active, spring, autumn, winter }: SpritePaint): EntityView {
	if ('frames' in sprite) {
		const frames = sprite.frames.slice(first || 0, last === undefined ? undefined : last + 1);
		if (!frames.length || frames.some(frame => !frame)) throw new Error('Missing animation frames');
		if (active) {
			const sequence = (start: number, end: number) => {
				if (start < 0 || end < start || end >= sprite.frames.length) throw new Error('Missing animation state');
				return Array.from({ length: end - start + 1 }, (_, i) => i + start);
			};
			const animations = [sequence(first ?? 0, last ?? sprite.frames.length - 1), sequence(active.first, active.last)];
			return mixAnimation(sprite, fps, ox, oy, { useGameTime: true, animations });
		}
		return mixAnimation({ ...sprite, frames }, fps, ox, oy, { useGameTime: true });
	}
	if (!sprite.color && sprite.shadow) return mixDrawShadow(sprite, ox, oy);
	for (const i of [palette, spring, autumn, winter]) {
		if (i !== undefined && !sprite.palettes?.[i]) throw new Error('Missing sprite palette ' + i);
	}
	if (spring === undefined && autumn === undefined && winter === undefined)
		return mixDraw(sprite, ox, oy, palette);
	return mixDrawSeasonal({
		summer: { sprite, dx: ox, dy: oy, palette },
		spring: { palette: spring ?? palette }, autumn: { palette: autumn ?? palette }, winter: { palette: winter ?? palette },
	});
}

/** One catalogue view with a single set of bounds. Later layers paint over earlier ones. */
export function spriteLayers(layers: SpritePaint[]): EntityView {
	const parts = layers.filter(l => !l.hidden).map(layerView);
	if (parts.length === 1) return parts[0];
	const bounds = rect(0, 0, 0, 0);
	for (const part of parts) if (part.bounds) addRect(bounds, part.bounds);
	return withBounds(bounds, (base, options, world) => {
		const views = parts.map(attach => {
			const layer = { ...base };
			attach(layer, options, world);
			return layer;
		});
		base.palettes = views.flatMap(v => v.palettes || []);
		base.prepareSeason = season => {
			for (const view of views) view.prepareSeason?.(season);
			base.palettes = views.flatMap(v => v.palettes || []);
		};
		if (views.some(view => view.update)) {
			base.update = (delta, time) => {
				let changed = false;
				for (const view of views) if (view.update?.call(base, delta, time)) changed = true;
				return changed;
			};
		}
		base.draw = function (batch, options) {
			for (const view of views) view.draw!.call(this, batch, options);
		};
	});
}

export function spriteParts(layers: SpritePaint[], style: Pick<SpriteProject, 'grip' | 'light' | 'bobbing'> & { cover?: Rect; bounds?: Rect }) {
	const paint = spriteLayers(layers);
	const parts = [style.bounds ? withBounds(style.bounds, paint) : paint];
	const { grip, light, bobbing, cover } = style;
	if (bobbing) {
		// Keep the client flag with its heights so a catalog without this view cannot sample an absent sequence.
		parts.push(mixBobbing(bobbing.fps, bobbing.values), base => base.flags |= EntityFlags.Bobbing);
	}
	if (grip) parts.push(mixPickable(grip.x, grip.y));
	if (cover) parts.push(entity => entity.coverBounds = cover);
	if (light) {
		const color = parseInt(light.color.slice(1) + 'ff', 16);
		parts.push(mixLight(color, -light.x, -light.y, light.radius * 2, light.radius * 1.5));
		if (light.glow) parts.push(mixLightSprite(firefly_light, color,
			Math.floor(firefly_light.w / 2) - light.x, Math.floor(firefly_light.h / 2) - light.y));
	}
	return parts;
}
