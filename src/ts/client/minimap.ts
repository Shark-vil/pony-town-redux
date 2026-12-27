import { clamp } from 'lodash';

// Centers of the public destinations in server/maps/mainMap.ts.
export const landmarks = [
	{ name: 'Harbor', x: 7, y: 73, color: '#75dcff' },
	{ name: 'Mine', x: 76.5, y: 26, color: '#f59d55' },
	{ name: 'Lake', x: 135, y: 68, color: '#668fff' },
	{ name: 'Forest', x: 106, y: 92, color: '#8be76c' },
	{ name: 'Graveyard', x: 147, y: 102, color: '#d2a2fc' },
	{ name: 'Pumpkins', x: 72, y: 126, color: '#ff7474' },
];

export function mapView(width: number, height: number, map: { width: number; height: number },
	player: { x: number; y: number }, zoom: number) {
	const scale = Math.min(width / map.width, height / map.height) * zoom;
	function offset(size: number, tiles: number, position: number) {
		const space = size - tiles * scale;
		return space >= 0 ? space / 2 : clamp(size / 2 - position * scale, space, 0);
	}
	return { scale, left: offset(width, map.width, player.x), top: offset(height, map.height, player.y) };
}

export function edgeMarker(x: number, y: number, width: number, height: number) {
	if (x >= 0 && x <= width && y >= 0 && y <= height) {
		return { x: clamp(x, 7, width - 7), y: clamp(y, 16, height - 1), angle: 0, edge: false };
	}
	const dx = x - width / 2;
	const dy = y - height / 2;
	const ratio = Math.max(1, Math.abs(dx) / (width / 2 - 10), Math.abs(dy) / (height / 2 - 10));
	return { x: width / 2 + dx / ratio, y: height / 2 + dy / ratio, angle: Math.atan2(dy, dx), edge: ratio > 1 };
}
