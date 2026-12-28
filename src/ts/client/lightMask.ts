// Project solid wall segments away from the emitter. Each horizontal scanline
// loses one interval per intersecting wedge, irrespective of the light radius.
// A run covers x, y, width, height in art pixels. Equal rows share a quad.
export function lightMask(walls: Set<number>, stride: number, x: number, y: number, w: number, h: number) {
	const left = Math.floor(x - w / 2), right = Math.ceil(x + w / 2);
	const top = Math.floor(y - h / 2), bottom = Math.ceil(y + h / 2);
	const segments: number[] = [];
	const x1 = Math.max(0, Math.floor(left / 32)), x2 = Math.min(stride - 1, Math.floor(right / 32));
	const y1 = Math.max(0, Math.floor(top / 24)), y2 = Math.floor(bottom / 24);
	for (let row = y1; row <= y2; row++) {
		for (let col = x1; col <= x2; col++) {
			const edge = (row * stride + col) * 2;
			if (walls.has(edge) && (col === x1 || !walls.has(edge - 2))) {
				let end = col + 1;
				while (end <= x2 && walls.has(edge + (end - col) * 2)) end++;
				segments.push(col * 32 - x, row * 24 - y, end * 32 - x, row * 24 - y);
			}
			if (walls.has(edge + 1) && (row === y1 || !walls.has(edge + 1 - stride * 2))) {
				let end = row + 1;
				while (end <= y2 && walls.has(edge + 1 + (end - row) * stride * 2)) end++;
				segments.push(col * 32 - x, row * 24 - y, col * 32 - x, end * 24 - y);
			}
		}
	}
	if (!segments.length) return [left, top, right - left, bottom - top];

	const runs: number[] = [], visible: number[] = [];
	let previous = -1;
	for (let row = top; row < bottom; row++) {
		const dy = row + .5 - y;
		visible.length = 0;
		visible.push(left, right);
		for (let i = 0; i < segments.length && visible.length; i += 4) {
			const ax = segments[i], ay = segments[i + 1], bx = segments[i + 2], by = segments[i + 3];
			let a: number, b: number;
			if (ay === by) {
				const t = ay / dy;
				if (t <= 0 || t > 1) continue;
				a = ax / t;
				b = bx / t;
			} else {
				if (!ax) continue;
				const near = Math.max(0, (dy > 0 ? ay : by) / dy);
				const far = Math.min(1, (dy > 0 ? by : ay) / dy);
				if (near >= far) continue;
				a = ax / (ax > 0 ? far : near);
				b = ax / (ax > 0 ? near : far);
			}
			const lo = x + Math.round(a), hi = x + Math.round(b);
			for (let k = visible.length - 2; k >= 0; k -= 2) {
				const l = visible[k], r = visible[k + 1];
				if (lo >= r || hi <= l) continue;
				if (lo <= l && hi >= r) visible.splice(k, 2);
				else if (lo <= l) visible[k] = hi;
				else if (hi >= r) visible[k + 1] = lo;
				else visible.splice(k + 1, 0, lo, hi);
			}
		}
		let same = previous >= 0 && (runs.length - previous) === visible.length * 2;
		for (let i = 0; same && i < visible.length; i += 2) {
			const k = previous + i * 2;
			same = runs[k] === visible[i] && runs[k + 2] === visible[i + 1] - visible[i];
		}
		if (same) {
			for (let k = previous; k < runs.length; k += 4) runs[k + 3]++;
		} else {
			previous = runs.length;
			for (let i = 0; i < visible.length; i += 2) runs.push(visible[i], row, visible[i + 1] - visible[i], 1);
		}
	}
	return runs;
}
