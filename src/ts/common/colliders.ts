import { Collider, EntityFlags, MixinEntity } from './interfaces';
import { rect, addRect } from './rect';

const predefinedSteps = [
	[],
	[1],
	[3, 1],
	[3, 2, 1],
	[4, 2, 1, 1],
	[5, 3, 2, 1, 1],
	[9, 5, 3, 2, 1, 1],
	[14, 9, 5, 3, 2, 1, 1],
];

export function collider(x: number, y: number, w: number, h: number, tall = true, exact = false): Collider {
	return { x, y, w, h, tall, exact };
}

export const ponyColliders = roundedColliderList(-12, -4, 25, 7, 2);
export const ponyCollidersBounds = getColliderBounds(ponyColliders);

function getColliderBounds(colliders: Collider[]) {
	const bounds = rect(0, 0, 0, 0);

	for (const collider of colliders) {
		addRect(bounds, collider);
	}

	return bounds;
}

function roundedColliderList(x: number, y: number, w: number, h: number, stepsCount: number, tall = true) {
	const list: Collider[] = [];
	const steps = predefinedSteps[stepsCount];

	if (DEVELOPMENT && !steps) {
		console.error('Invalid step count', steps);
	}

	for (let i = 0; i < steps.length; i++) {
		list.push(collider(x + steps[i], y + i, w - steps[i] * 2, 1, tall));
	}

	list.push(collider(x, y + steps.length, w, h - steps.length * 2, tall));

	for (let i = 0; i < steps.length; i++) {
		const ii = steps.length - (i + 1);
		list.push(collider(x + steps[ii], y + h - steps.length + i, w - steps[ii] * 2, 1, tall));
	}

	return list;
}

export function mixColliderRect(x: number, y: number, w: number, h: number, tall = true, exact = false): MixinEntity {
	return mixColliders(collider(x, y, w, h, tall, exact));
}

export function mixColliderRounded(x: number, y: number, w: number, h: number, stepsCount: number, tall = true): MixinEntity {
	return mixColliders(...roundedColliderList(x, y, w, h, stepsCount, tall));
}

export function mixColliders(...list: Collider[]): MixinEntity {
	const bounds = getColliderBounds(list);

	return base => {
		base.flags |= EntityFlags.CanCollideWith;
		base.colliders = list;
		base.collidersBounds = bounds;
	};
}

export function taperColliderSE(x: number, y: number, w: number, h: number, tall?: boolean) {
	const colliders: Collider[] = [];

	for (let iy = 0, ix = w - 2; iy < h; iy++ , ix -= ((iy % 3) ? 1 : 2)) {
		colliders.push(collider(x + ix, y + iy, w - ix, 1, tall));
	}

	return colliders;
}

export function taperColliderSW(x: number, y: number, w: number, h: number, tall?: boolean) {
	const colliders: Collider[] = [];

	for (let iy = 0, ix = w - 2; iy < h; iy++ , ix -= ((iy % 3) ? 1 : 2)) {
		colliders.push(collider(x, y + iy, w - ix, 1, tall));
	}

	return colliders;
}

export function taperColliderNW(x: number, y: number, w: number, h: number, tall?: boolean) {
	const colliders: Collider[] = [];

	for (let iy = 0, ix = 2; iy < h; iy++ , ix += ((iy % 3) ? 1 : 2)) {
		colliders.push(collider(x, y + iy, w - ix, 1, tall));
	}

	return colliders;
}

export function taperColliderNE(x: number, y: number, w: number, h: number, tall?: boolean) {
	const colliders: Collider[] = [];

	for (let iy = 0, ix = 2; iy < h; iy++ , ix += ((iy % 3) ? 1 : 2)) {
		colliders.push(collider(x + ix, y + iy, w - ix, 1, tall));
	}

	return colliders;
}

export function skewColliderNW(x: number, y: number, w: number, h: number, tall?: boolean) {
	const colliders: Collider[] = [];

	for (let iy = 0, ix = 2; iy < h; iy++ , ix += ((iy % 3) ? 1 : 2)) {
		colliders.push(collider(x - ix, y + iy, w, 1, tall));
	}

	return colliders;
}

export function skewColliderNE(x: number, y: number, w: number, h: number, tall?: boolean) {
	const colliders: Collider[] = [];

	for (let iy = 0, ix = 2; iy < h; iy++ , ix += ((iy % 3) ? 1 : 2)) {
		colliders.push(collider(x + ix, y + iy, w, 1, tall));
	}

	return colliders;
}

export function triangleColliderNW(x: number, y: number, w: number, h: number, tall?: boolean) {
	const colliders: Collider[] = [];

	for (let iy = 0, ix = 2; iy < h; iy++ , ix += ((iy % 3) ? 1 : 2)) {
		colliders.push(collider(x - ix, y + iy, w + ix, 1, tall));
	}

	return colliders;
}

export function triangleColliderNE(x: number, y: number, w: number, h: number, tall?: boolean) {
	const colliders: Collider[] = [];

	for (let iy = 0, ix = 2; iy < h; iy++ , ix += ((iy % 3) ? 1 : 2)) {
		colliders.push(collider(x, y + iy, w + ix, 1, tall));
	}

	return colliders;
}
