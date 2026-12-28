import { Entity, EntityFlags, EntityOptions, EntityWorldState, MixinEntity } from './interfaces';
import { mixColliderRect, mixColliders, collider } from './colliders';
import { rect } from './rect';

export function seating(kind: string, base: Entity, options: EntityOptions, world: EntityWorldState, width: number, depth: number) {
	const direction = options && options.buildDirection || 0;
	const left = -Math.floor(width / 2);
	const side = direction === 1 || direction === 3;
	base.placementBounds = rect(left, -depth, width, depth);
	if (direction !== 2 && !(kind === 'corner-sofa' && direction === 3)) base.sortOffsetY = -depth;
	if (kind === 'cushion' || kind.includes('pillow')) return;

	const back = kind === 'bed' ? 5 : side ? 8 : 4;
	if (kind === 'corner-sofa') {
		const rear = direction === 2 || direction === 3;
		const mirror = direction === 1 || direction === 2;
		mixColliders(collider(left, rear ? -back : -depth, width, back, true, true),
			collider(mirror ? left + width - 8 : left, -depth, 8, depth, true, true))(base, options, world);
	} else if (side) {
		mixColliderRect(direction === 3 ? left + width - back : left, -depth, back, depth, true, true)(base, options, world);
	} else {
		mixColliderRect(left, direction === 2 ? -back : -depth, width, back, true, true)(base, options, world);
	}
}

export function fabric(kind: string): MixinEntity {
	return (base, options, world) => {
		const color = options && options.buildColor || 0;
		const direction = options && options.buildDirection || 0;
		if (direction || color) base.options = { buildColor: color, buildDirection: direction };
		if (kind === 'cushion') {
			if (direction) {
				const { w, h } = base.bounds!;
				base.bounds = rect(-(h >> 1), 0, h, w);
			}
			return;
		}
		const side = direction === 1 || direction === 3;
		const bed = kind === 'bed';
		const width = bed ? (side ? 54 : 35) : side ? 23 : kind === 'chair' ? 31 : 57;
		const depth = bed ? (side ? 26 : 34) : side ? (kind === 'chair' ? 23 : 42) : 12;
		seating(kind, base, options, world, width, depth);
		if (direction) base.bounds = rect(-Math.floor(width / 2), -depth - 29, width, depth + 30);
	};
}

export const storageBox: MixinEntity = (base, input, world) => {
	const direction = input && input.buildDirection || 0;
	const side = direction === 1 || direction === 3;
	const w = side ? 19 : 29, h = side ? 22 : 14;
	const left = -(w >> 1);
	mixColliderRect(left, -h, w, h)(base, input, world);
	if (direction) {
		base.options = { buildDirection: direction };
		base.bounds = rect(left, -h - 9, w, h + 10);
	}
};

export function cabinet(kind: string, width: number, depth: number, height: number, sideWidth: number, sideDepth: number): MixinEntity {
	return (base, input, world) => {
		const direction = input && input.buildDirection || 0;
		const side = direction === 1 || direction === 3;
		const w = side ? sideWidth : width;
		const h = side ? sideDepth : depth;
		const left = -(w >> 1);
		if (kind === 'bench') {
			base.placementBounds = rect(left, -h, w, h);
			base.sortOffsetY = -h;
		} else mixColliderRect(left, -h, w, h)(base, input, world);
		if (direction) {
			base.options = { buildDirection: direction };
			base.bounds = rect(left, -h - height - 11, w, h + height + 12);
		}
	};
}

export function upholstery(kind: string, width: number, depth: number, sideWidth: number, sideDepth: number): MixinEntity {
	const pillow = kind.includes('pillow');
	const corner = kind === 'corner-sofa';
	return (base, options, world) => {
		const direction = options && options.buildDirection || 0;
		const color = options && options.buildColor || 0;
		if (direction || color) base.options = { buildDirection: direction, buildColor: color };
		const side = direction === 1 || direction === 3;
		const w = side ? sideWidth : width, d = side ? sideDepth : depth;
		const left = -(w >> 1);
		seating(kind, base, options, world, w, d);
		const height = d + (pillow ? 5 : side && !corner ? 29 : 24);
		base.bounds = rect(left, -height, w, height + 1);
		if (pillow) base.flags |= EntityFlags.Decal;
	};
}
