import { TileType } from '../../../common/interfaces';

export const store = { x: 32, y: 24, left: 24, right: 40, top: 18, bottom: 30 };
export const cordon = { left: 21, right: 43, top: 15, bottom: 33 };
export const gates = {
	west: { x: store.left, y: store.y, horizontal: false, label: '← West' },
	east: { x: store.right, y: store.y, horizontal: false, label: 'East →' },
	north: { x: store.x, y: store.top, horizontal: true, label: '↑ North' },
	south: { x: store.x, y: store.bottom, horizontal: true, label: '↓ South' },
};
export type Side = keyof typeof gates;
export const sides = Object.keys(gates) as Side[];

// Placement, occupancy checks and the client preview use the same two wall edges.
export function doorway(side: Side) {
	const { x, y, horizontal } = gates[side];
	return [-1, 0].map(offset => horizontal ?
		{ x: x + offset, y, type: TileType.WallH } :
		{ x, y: y + offset, type: TileType.WallV });
}

export const barricade = { material: 0, color: 1, height: 1, season: 0 };
