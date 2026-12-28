import { Season, TileType, WallStyle } from '../common/interfaces';
import { PaletteSpriteBatch } from '../graphics/interfaces';
import { FloorFinish, wallMaterials } from '../common/buildMaterials';
import { lerpColors } from '../common/color';
import { rect } from '../common/rect';

type Batch = Pick<PaletteSpriteBatch, 'drawRect'>;

export function drawFloor(batch: Batch, finish: FloorFinish, x: number, y: number, edges: number, season: Season) {
	const { color, shade, light, type } = finish;
	const snow = type === TileType.Sand && season === Season.Winter;
	batch.drawRect(snow ? 0xdde8f6ff : color, x, y, 32, 24);
	if (type === TileType.Sand) {
		for (let i = 0; i < 6; i++) {
			const dx = (i * 17 + Math.abs(x + y)) % 28;
			const dy = (i * 7 + Math.abs(x)) % 22;
			batch.drawRect(snow ? 0xb6c8dfff : shade, x + dx, y + dy, 2, 1);
			batch.drawRect(snow ? 0xffffffff : light, x + dx + 1, y + dy + 1, 3, 1);
		}
	} else if (type === TileType.Carpet) {
		for (let i = 0; i < 4; i++) {
			batch.drawRect(light, x + 4 + i * 7, y + 4 + i % 2 * 12, 2, 1);
			batch.drawRect(shade, x + 5 + i * 7, y + 5 + i % 2 * 12, 1, 1);
		}
	} else if (type === TileType.TiledWood || type === TileType.Wood) {
		const vertical = type === TileType.TiledWood && ((x / 32 + y / 24) & 1);
		for (let i = 0; i < 4; i++) {
			const dx = vertical ? 8 * i : 0;
			const dy = vertical ? 0 : 6 * i;
			batch.drawRect(shade, x + dx, y + dy, vertical ? 1 : 32, vertical ? 24 : 1);
			batch.drawRect(light, x + dx + 1, y + dy + 1, vertical ? 1 : 30, vertical ? 22 : 1);
			batch.drawRect(shade, x + dx + 3, y + dy + 3, vertical ? 1 : 5 + i, vertical ? 6 + i : 1);
		}
	} else {
		const seam = type === TileType.BorderedBrick ? 0x543c39ff : shade;
		for (let row = 0; row < 3; row++) {
			const dy = y + row * 8;
			const offset = type === TileType.Tile ? 0 : ((y / 8 + row) & 1) * 8;
			batch.drawRect(seam, x, dy, 32, 1);
			batch.drawRect(light, x, dy + 1, 32, 1);
			for (let col = offset; col < 32; col += 16) batch.drawRect(seam, x + col, dy, 1, 8);
		}
	}
	const edge = snow ? 0xb6c8dfff : shade;
	if (edges & 1) batch.drawRect(edge, x, y, 32, 1);
	if (edges & 2) batch.drawRect(edge, x + 31, y, 1, 24);
	if (edges & 4) batch.drawRect(edge, x, y + 23, 32, 1);
	if (edges & 8) batch.drawRect(edge, x, y, 1, 24);
}

// Original motifs use one repeat per horizontal edge. Vertical edges show the cap and end grain.
const motifs = [
	['00110110', '01111111', '01111111', '00111110', '00011100', '00001000'],
	['10000001', '11000011', '01100110', '00111100', '00011000'],
	['00011000', '00100100', '01000010', '10000001', '01000010', '00100100', '00011000'],
	['00100100', '01011010', '00111100', '10011001', '01111110', '10011001', '00100100'],
	['00011000', '01011010', '10111101', '01100110', '00111100', '01111110', '00011000'],
	['00100100', '01111110', '11011011', '01111110', '00100100', '00011000', '01011000', '00111000'],
	['00011100', '00110000', '01100000', '01100001', '01100000', '00110001', '00011110'],
	['00011000', '00111100', '00011000', '01111110', '00111100', '11111111', '00011000'],
	['11000011', '01100110', '00100100'],
	['10000001', '11011011', '11111111', '00111100', '00011000'],
	['00011000', '01111110', '11011011', '11111111', '10111101', '01100110'],
];

const tallWallHeight = 76;

export function tallPatternWallBounds(part: number) {
	const width = part === 16 ? 32 : 8;
	const depth = part === 17 ? 12 : 0;
	return rect(-width / 2, -tallWallHeight - depth - 5, width, tallWallHeight + depth * 2 + 6);
}

export function drawWall(batch: Batch, style: WallStyle, part: number, x: number, y: number, tall: boolean, season: Season) {
	const m = style.material;
	const horizontal = part === 16;
	const vertical = part === 17;
	const w = horizontal ? 32 : 8;
	const left = x - w / 2;
	const colors = wallMaterials[m].colors;
	const base = colors.length ? colors[style.color].color : m === 2 ? 0xc78b62ff : m === 17 ? 0x453e71ff : m === 18 ? 0x29404cff : 0x201a30ff;
	const dark = lerpColors(base, 0x180f20ff, .48);
	const light = lerpColors(base, 0xffedceff, .34);
	const rim = 0x382435ff;
	if (m < 2) {
		const cap = (style.season || season) === Season.Winter ? 0xe2f0ffff : light;
		if (horizontal || vertical) {
			for (let i = 0; i < (m ? 1 : 2); i++) {
				for (let j = 0; j < (m ? 8 : 1); j++) {
					const dx = horizontal ? left + j * 4 : x - 2;
					const dy = y - 19 + i * 8 + (vertical ? -12 + j * 3 : 0) + (m ? Math.min(j, 7 - j) : 0);
					const width = horizontal && !m ? 32 : 4;
					const height = vertical && !m ? 28 : m ? 3 : 5;
					batch.drawRect(dark, dx, dy, width, height);
					batch.drawRect(base, dx, dy + 1, width, height - 2);
					batch.drawRect(cap, dx, dy, width, 1);
				}
			}
		} else {
			batch.drawRect(rim, left, y - 25, w, 25);
			batch.drawRect(base, left + 1, y - 24, 6, 23);
			batch.drawRect(dark, left + 5, y - 23, 2, 22);
			batch.drawRect(cap, left, y - 26, w, 4);
		}
		return;
	}
	// Continuous runs meet flush. Drawing an end post at every joint hides the masonry.
	if (part < 16 && (!(part & 5) || !(part & 10))) return;
	const height = tall ? tallWallHeight : 13;
	const top = y - height - (vertical ? 12 : 0);
	const bottom = y + (vertical ? 12 : 0);
	const trim = m >= 14 && m <= 16;
	batch.drawRect(rim, left, top - 5, w, 1);
	batch.drawRect(rim, left, bottom, w, 1);
	batch.drawRect(horizontal ? base : dark, left, top, w, bottom - top - 2);
	batch.drawRect(trim ? 0x83513aff : dark, left, bottom - (trim ? 6 : 3), w, trim ? 6 : 3);
	batch.drawRect(trim ? 0xd99e66ff : light, left, bottom - (trim ? 6 : 3), w, 1);
	if (!vertical && horizontal) {
		if (m === 2) {
			for (let dx = 0; dx < 32; dx += 8) {
				batch.drawRect(dark, left + dx, top, 1, height - 3);
				batch.drawRect(light, left + dx + 1, top, 1, height - 3);
			}
		} else if (m <= 5) {
			const step = m === 3 ? 10 : 6;
			const pitch = m === 4 ? 14 : 16;
			for (let row = 0; row * step < height - 3; row++) {
				const dy = top + row * step;
				batch.drawRect(dark, left, dy, w, 1);
				const phase = (left + (row % 2) * (pitch / 2)) % pitch;
				for (let dx = -phase; dx < w; dx += pitch) {
					const start = Math.max(0, dx);
					const end = Math.min(w, dx + pitch);
					const hash = Math.abs((left + dx) * 13 + row * 37);
					const size = Math.min(step, bottom - dy - 2);
					if (hash % 3 && size > 1)
						batch.drawRect(lerpColors(base, hash % 2 ? light : dark, .22), left + start, dy + 1, end - start, size - 1);
					if (dx >= 0) batch.drawRect(dark, left + dx, dy, 1, size);
					if (end - start > 4) batch.drawRect(light, left + start + 2, dy + 1, 2, 1);
				}
			}
		} else if (m === 8) {
			for (let i = 1; i < 32; i += 8) batch.drawRect(dark, left + i, top, 3, height - 3);
		} else if (m === 9) {
			for (let i = 0; i < 16; i++) batch.drawRect(dark, left + i * 2, top + 4 + Math.round(Math.sin(i * Math.PI / 8) * 3), 2, 2);
		} else if (m !== 6 && m !== 19) {
			const index = m === 7 ? 0 : m === 10 ? 1 : m <= 16 ? 3 + (m - 11) % 3 : m <= 18 ? m - 11 : m - 12;
			const motif = motifs[index];
			const ink = m === 17 ? 0xffe6aaff : m === 20 ? 0xff734dff : m === 22 ? 0xf38a31ff : m === 18 || m === 21 ? rim : light;
			const scale = tall ? 2 : 1;
			for (let row = 0; row < motif.length; row++) {
				for (let col = 0; col < 8; col++) {
					if (motif[row][col] === '1') batch.drawRect(ink, x + (col - 4) * scale, top + (tall ? 21 : 1) + row * scale, scale, scale);
				}
			}
		}
	}
	batch.drawRect(trim ? 0xba7c51ff : dark, left, top - 4, w, vertical ? 26 : 4);
	batch.drawRect(light, left, top - 4, w, 1);
	batch.drawRect(dark, left, top - 1 + (vertical ? 24 : 0), w, 1);
}
