import { PaletteSpriteBatch } from '../graphics/interfaces';
import { lerpColors } from '../common/color';

const outline = 0x532d40ff;
const shadow = 0x80403fff;
const timber = 0xba6145ff;
const honey = 0xe59559ff;
const glint = 0xffd989ff;

// Draw at native resolution with the floor contact at y = 0.
function feet(batch: PaletteSpriteBatch, width: number) {
	for (const left of [2, width - 7]) {
		batch.drawRect(outline, left, -11, 5, 12);
		batch.drawRect(timber, left + 1, -9, 3, 8);
		batch.drawRect(honey, left + 1, -7, 1, 5);
		batch.drawRect(shadow, left + 1, -2, 3, 1);
	}
}

function board(batch: PaletteSpriteBatch, x: number, y: number, w: number, h: number) {
	batch.drawRect(outline, x, y, w, h);
	batch.drawRect(timber, x + 1, y + 1, w - 2, h - 2);
	batch.drawRect(honey, x + 1, y + 1, w - 2, 2);
	batch.drawRect(glint, x + 2, y + 1, w - 4, 1);
	batch.drawRect(shadow, x + 2, y + h - 2, w - 4, 1);
}

export function drawUpholstery(batch: PaletteSpriteBatch, w: number, depth: number, kind: string, direction: number, tint: number) {
	const low = lerpColors(tint, 0x351331ff, .49);
	const dark = lerpColors(tint, 0x441837ff, .24);
	const light = lerpColors(tint, 0xffedceff, .42);
	const shine = lerpColors(tint, 0xfff5eaff, .75);
	const pad = (x: number, y: number, width: number, height: number, tufted = false) => {
		batch.drawRect(outline, x + 2, y, width - 4, height);
		batch.drawRect(outline, x, y + 2, width, height - 4);
		batch.drawRect(low, x + 1, y + 2, width - 2, height - 3);
		batch.drawRect(dark, x + 1, y + 2, width - 2, height - 5);
		batch.drawRect(tint, x + 2, y + 1, width - 4, height - 6);
		batch.drawRect(light, x + 3, y + 1, width - 6, 1);
		batch.drawRect(light, x + 1, y + 3, 1, height - 7);
		batch.drawRect(shine, x + 3, y + 1, 3, 1);
		batch.drawRect(light, x + 3, y + height - 4, width - 6, 1);
		if (tufted) {
			for (let j = 5; j < height - 6; j += 7) {
				for (let i = j % 2 ? 5 : 9; i < width - 3; i += 8) {
					batch.drawRect(dark, x + i - 1, y + j, 3, 1);
					batch.drawRect(low, x + i, y + j - 1, 1, 2);
					batch.drawRect(light, x + i, y + j + 1, 1, 1);
				}
			}
		}
	};
	const side = direction === 1 || direction === 3;
	const top = -depth - 12;
	if (kind.includes('pillow')) {
		if (kind === 'pillow-seat') {
			pad(0, -depth, w, depth, true);
			pad(1, -depth - 5, w - 2, depth, true);
		} else if (kind.includes('blanket')) {
			pad(0, -depth, w, depth, true);
			pad(1, -depth - 2, 17, depth, true);
			const stripe = kind === 'pillow-blanket' ? light : honey;
			for (const x of [16, 19, w - 5]) batch.drawRect(stripe, x, -depth + 2, 2, depth - 7);
			for (let x = 17; x < w - 2; x += 3) batch.drawRect(low, x, -2, 1, 3);
		} else {
			const shift = [0, 0, 1, -1, 2, -2][direction];
			const inset = Math.abs(shift) * 2;
			for (let i = 0; i < depth; i++) {
				const dx = inset + Math.round(shift * (i / (depth - 1) - .5) * 4);
				const edge = Math.min(i, depth - 1 - i);
				const x = dx + (edge === 0 ? 2 : edge === 1 ? 1 : 0);
				const width = w - x * 2 + dx * 2 - inset * 2;
				const y = i - depth;
				batch.drawRect(low, x, y, width, 1);
				if (edge > 0) batch.drawRect(i === 1 ? light : i > depth - 5 ? dark : tint, x + 1, y, width - 2, 1);
				if (edge > 2) {
					batch.drawRect(light, x + 1, y, 1, 1);
					batch.drawRect(dark, x + width - 3, y, 2, 1);
				}
				if (i === 2 || i === depth - 5) batch.drawRect(shine, x + 3, y, width - 7, 1);
				if (i === (depth >> 1)) batch.drawRect(dark, x + (width >> 1) - 1, y, 3, 1);
			}
		}
		return;
	}
	feet(batch, w);
	board(batch, 1, -10, w - 2, 6);
	if (kind === 'corner-sofa') {
		const rear = direction === 2 || direction === 3;
		if (!rear) pad(1, top - 10, w - 2, 22, true);
		pad(2, top + 3, w - 4, depth + 3);
		pad(0, top - 9, 10, depth + 15, true);
		if (rear) pad(0, -32, w, 26, true);
	} else if (kind === 'bed') {
		pad(1, top, w - 2, depth + 5, true);
		const px = side ? 5 : 4, py = side ? top + 4 : -22;
		const pw = side ? 12 : w - 8, ph = side ? depth - 6 : 12;
		batch.drawRect(0xa85c53ff, px, py, pw, ph);
		batch.drawRect(0xe8b78aff, px + 1, py + 1, pw - 2, ph - 2);
		batch.drawRect(0xffe5baff, px + 2, py + 1, pw - 4, ph - 4);
		batch.drawRect(0xfff6ddff, px + 3, py + 2, pw - 6, 2);
		if (side) {
			board(batch, 0, top - 7, 5, depth + 14);
			board(batch, w - 5, top - 1, 5, depth + 8);
			batch.drawRect(light, 18, top + 2, 2, depth);
		} else board(batch, 0, -18, w, 14);
	} else if (side) {
		const arms = !kind.includes('armless');
		if (arms) pad(1, top - 7, w - 1, 12);
		pad(4, top, w - 4, depth + 6);
		const seats = kind === 'chair' ? 1 : depth > 45 ? 3 : 2;
		for (let i = 1; i < seats; i++) {
			const seam = top + Math.round(depth * i / seats);
			batch.drawRect(low, 5, seam, w - 6, 1);
			batch.drawRect(light, 5, seam + 1, w - 6, 1);
		}
		pad(0, top - 17, 10, depth + 21, true);
		if (arms) {
			pad(3, -23, w - 3, 17, true);
			batch.drawRect(low, 6, -10, w - 9, 2);
		}
	} else if (direction === 0) {
		pad(1, -36, w - 2, 25, true);
		const arms = !kind.includes('armless');
		const start = arms ? 6 : 0;
		const seats = w > 60 ? 3 : 2;
		const width = Math.floor((w - 2 * start) / seats);
		for (let i = 0; i < seats; i++) pad(start + i * width, -21, width, 15);
		if (arms) {
			pad(0, -25, 9, 19);
			pad(w - 9, -25, 9, 19);
		}
	} else {
		if (!kind.includes('armless')) {
			pad(0, -28, 10, 21);
			pad(w - 10, -28, 10, 21);
		}
		pad(2, -35, w - 4, 29, true);
		board(batch, 3, -11, w - 6, 6);
	}
}

export function drawCabinet(batch: PaletteSpriteBatch, w: number, depth: number, height: number, kind: string, side: boolean) {
	const top = -height - depth;
	const desk = kind === 'desk';
	const bench = kind === 'bench';
	feet(batch, w);
	if (desk || bench) {
		board(batch, 1, -height, w - 2, 5);
		if (desk) {
			const drawer = side ? w - 4 : 16;
			board(batch, 2, -height + 3, drawer, height - 5);
			batch.drawRect(shadow, 5, -height + 6, drawer - 6, height - 11);
			batch.drawRect(timber, 6, -height + 7, drawer - 8, height - 13);
		}
	} else {
		board(batch, 1, -height, w - 2, height - 2);
		batch.drawRect(shadow, 3, -height + 3, w - 6, height - 8);
		batch.drawRect(0xae5847ff, 4, -height + 4, w - 8, height - 10);
		for (let i = 6; i < w - 4; i += 6) {
			batch.drawRect(shadow, i, -height + 4, 1, height - 10);
			batch.drawRect(timber, i + 1, -height + 4, 1, height - 10);
		}
		board(batch, 1, -7, w - 2, 5);
	}
	board(batch, 0, top, w, depth + 3);
	for (let row = 0; row < depth; row++) {
		const plank = row % 6;
		batch.drawRect(plank === 0 ? timber : plank === 1 ? glint : 0xe89c65ff, 1, top + row + 1, w - 2, 1);
		if (plank === 3) batch.drawRect(0xd68153ff, 3 + (row * 5) % (w - 10), top + row + 1, 5, 1);
	}
	if (desk) {
		const bx = side ? 3 : w - 18;
		for (let i = 0; i < 4; i++) {
			const h = 9 + i % 3;
			batch.drawRect(outline, bx + i * 3, top - h + 4, 4, h);
			batch.drawRect([0xa64553ff, 0x557e86ff, 0xe6b275ff, 0x99576dff][i], bx + i * 3 + 1, top - h + 5, 2, h - 2);
			batch.drawRect(glint, bx + i * 3 + 1, top + 1, 2, 1);
		}
		const x = side ? 4 : 17, y = top + (side ? 14 : 4);
		batch.drawRect(0xae6046ff, x, y + 1, 14, 8);
		batch.drawRect(0xffefc2ff, x, y, 14, 8);
		for (let i = 0; i < 3; i++) batch.drawRect(0xc7a780ff, x + 2, y + 1 + i * 2, 10 - i, 1);
		const inkX = side ? 10 : 7, inkY = side ? -height - 5 : y + 3;
		batch.drawRect(0x48273bff, inkX, inkY, 6, 5);
		batch.drawRect(0x79608bff, inkX + 1, inkY + 1, 3, 2);
		for (let i = 0; i < 9; i++) batch.drawRect(0x813d59ff, inkX + 2 + (i >> 2), inkY - i, 1, 1);
	} else if (bench) {
		if (side) board(batch, 0, top - 11, 4, depth + 12);
		else {
			for (const x of [3, w - 7]) board(batch, x, -24, 4, 18);
			board(batch, 0, -25, w, 9);
		}
	}
}
