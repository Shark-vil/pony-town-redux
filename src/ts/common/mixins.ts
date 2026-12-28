import { EntityFlags, MixinEntity, Rect } from './interfaces';
import { rect } from './rect';
import { toWorldX, toWorldY } from './positionUtils';

export function mixTrigger(tileX: number, tileY: number, tileW: number, tileH: number, tall: boolean): MixinEntity {
	const x = toWorldX(tileX);
	const y = toWorldY(tileY);
	const w = toWorldX(tileW);
	const h = toWorldY(tileH);
	const bounds = rect(x, y, w, h);

	return base => {
		base.triggerBounds = bounds;
		base.triggerTall = tall;
		base.triggerOn = false;
	};
}

export function mixInteract(x: number, y: number, w: number, h: number, interactRange?: number): MixinEntity {
	const interactBounds = rect(x, y, w, h);

	return base => {
		base.flags |= EntityFlags.Interactive;
		base.interactBounds = interactBounds;
		base.interactRange = interactRange;
	};
}

export function mixInteractAt(interactRange?: number): MixinEntity {
	return base => {
		base.flags |= EntityFlags.Interactive;
		base.interactRange = interactRange;
	};
}

export function mixMinimap(color: number, rect: Rect, order = 1): MixinEntity {
	const minimap = { color, rect, order };
	return base => base.minimap = minimap;
}
