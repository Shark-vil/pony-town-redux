/** Both canvases keep the original port in the graph and use the label only for display. */
export function graphPinLabel(name: string, execution: boolean) {
	return execution && ['in', 'exec', 'next'].includes(name) ? 'Run' :
		name.charAt(0).toUpperCase() + name.slice(1).replace(/([a-z])([A-Z])/g, '$1 $2');
}

export function graphPin(port: string, name: string, type: string) {
	const label = graphPinLabel(name, type === 'exec');
	const hint = label + ' (' + (type === 'exec' ? 'execution' : type) + ')';
	return { port, label, type, hint };
}

export type GraphPin = ReturnType<typeof graphPin>;

interface WirePoint { x: number; y: number; top?: number; bottom?: number }

export function graphWire(a: WirePoint, b: WirePoint) {
	const x = (a.x + b.x) / 2;
	const start = 'M ' + a.x + ' ' + a.y;
	const end = b.x + ' ' + b.y;
	// A backwards curve can disappear behind both nodes. Use the gap between rows or go below them.
	if (a.x >= b.x && a.top !== undefined && b.top !== undefined && a.bottom !== undefined && b.bottom !== undefined) {
		const top = Math.max(a.top, b.top), bottom = Math.min(a.bottom, b.bottom);
		const y = top > bottom ? (top + bottom) / 2 : Math.max(a.bottom, b.bottom) + 22;
		const right = a.x + 24, left = b.x - 24;
		const path = start + ' C ' + right + ' ' + a.y + ', ' + right + ' ' + y + ', ' + a.x + ' ' + y +
			' H ' + b.x + ' C ' + left + ' ' + y + ', ' + left + ' ' + b.y + ', ' + end;
		return { path, x, y: y - 6 };
	}
	const bend = Math.max(40, Math.abs(b.x - a.x) / 2);
	const path = start + ' C ' + (a.x + bend) + ' ' + a.y + ', ' + (b.x - bend) + ' ' + b.y + ', ' + end;
	return { path, x, y: (a.y + b.y) / 2 - 6 };
}
