import { Season } from '../common/interfaces';
import { PaletteRenderable } from '../graphics/interfaces';
import { lerpColors } from '../common/color';
import { toScreenX, toScreenYWithZ } from '../common/positionUtils';
import { fabrics } from '../common/buildMaterials';
import { rect } from '../common/rect';
import * as sprites from '../generated/sprites';
import { drawCabinet, drawUpholstery } from './furnitureViews';
import { mixDraw, withBounds, EntityView } from './mixins';

export function snowCap(width: number, height: number): EntityView {
	return (base, input) => {
		base.casterHeight = height;
		const fixed = input && input.buildSeason;
		const draw = base.draw;
		if (draw) base.draw = function (batch, options) {
			draw.call(this, batch, options);
			if ((fixed || options.season) !== Season.Winter) return;
			const x = toScreenX(this.x) - (width >> 1);
			const y = toScreenYWithZ(this.y, this.z) - height;
			batch.drawRect(0xa4bcdfff, x, y + 2, width, 3);
			batch.drawRect(0xe0f3ffff, x, y + 1, width - 1, 3);
			batch.drawRect(0xfaffffff, x + 2, y, width - 5, 2);
			batch.drawRect(0xd6eaffff, x + 3, y + 4, 3, 3);
			batch.drawRect(0xe0f3ffff, x + width - 5, y + 4, 2, 2);
		};
	};
}

// Use the existing sprites for the front view. Side and rear views keep the feet on the same anchor.
export function fabricDraw(kind: string, sprite: PaletteRenderable, dx: number, dy: number, palette: number): EntityView {
	const original = mixDraw(sprite, dx, dy, palette);
	const cushion = kind === 'cushion';
	const source = cushion ? sprite : kind === 'bed' ? sprites.linden_bed_rose :
		kind === 'chair' ? sprites.linden_chair_rose : sprites.linden_sofa_rose;
	return withBounds(original.bounds, (base, options, world) => {
		const color = options && options.buildColor || 0;
		const direction = options && options.buildDirection || 0;
		base.casterHeight = cushion ? 5 : 20;
		base.cushion = cushion;
		if (!color && !direction) return original(base, options, world);
		const selected = fabrics[color - 1];
		const tint = selected ? selected.color : cushion ? [0xc73c3bff, 0x3b7bc7ff, 0x92c73bff][palette] :
			sprite === sprites.linden_chair_lagoon || sprite === sprites.linden_sofa_lagoon || sprite === sprites.linden_bed_lagoon ?
				0x499c9aff : sprite === source ? 0xd46779ff : 0x805691ff;
		if (!direction || cushion) {
			const ramp = source.palettes![0].map((pixel, i) => {
				if (!i) return pixel;
				if (cushion) return lerpColors(0x211525ff, tint, i / 5);
				switch (pixel) {
					case 0x672c46ff: return lerpColors(tint, 0x221129ff, .55);
					case 0xa6405aff: return lerpColors(tint, 0x221129ff, .25);
					case 0xd46779ff: return tint;
					case 0xf8978cff: return lerpColors(tint, 0xfff1cdff, .4);
					default: return pixel;
				}
			});
			const front = color ? mixDraw({ ...source, palettes: [ramp] }, dx, dy) : original;
			front(base, options, world);
			if (!direction) return;
			const { x, y, h } = front.bounds;
			const draw = base.draw;
			const left = -(h >> 1);
			if (draw) base.draw = function (batch, options) {
				const px = toScreenX(this.x), py = toScreenYWithZ(this.y, this.z);
				batch.save();
				batch.translate(px + left + h, py);
				batch.rotate(Math.PI / 2);
				batch.translate(-px - x, -py - y);
				draw.call(this, batch, options);
				batch.restore();
			};
			return;
		}
		const { x: left, w: width, h: depth } = base.placementBounds!;
		base.draw = function (batch) {
			const x = toScreenX(this.x) + left, y = toScreenYWithZ(this.y, this.z);
			batch.save();
			batch.translate(direction === 3 ? x + width : x, y);
			if (direction === 3) batch.scale(-1, 1);
			drawUpholstery(batch, width, depth, kind, direction, tint);
			batch.restore();
		};
	}, original.art);
}

export function storageBox(palette: number, crate = false): EntityView {
	const front = mixDraw(crate ? sprites.crate_3 : sprites.crate_2, 15, 23, palette);
	return withBounds(front.bounds, (base, input, world) => {
		const direction = input && input.buildDirection || 0;
		const side = direction === 1 || direction === 3;
		const { x: left, w, h } = base.colliders![0];
		if (!direction) front(base, input, world);
		else {
			base.draw = function (batch) {
				const x = toScreenX(this.x) + left;
				const y = toScreenYWithZ(this.y, this.z) - h - 9;
				const dark = palette ? 0x423037ff : 0x5f372aff;
				batch.drawRect(0x382132ff, x, y + 1, w, h + 8);
				batch.drawRect(dark, x + 1, y + 2, w - 2, h + 6);
				for (let i = 0; i < h; i += 4) {
					batch.drawRect(palette ? 0x89625aff : 0xc98957ff, x + 1, y + i + 1, w - 2, 3);
				}
				for (const offset of [3, w - 6]) {
					batch.drawRect(0x493238ff, x + offset, y + 1, 3, h + 7);
					batch.drawRect(0xa08a7bff, x + offset, y + 1, 2, h - 1);
				}
				if (side && !crate) batch.drawRect(0xffc770ff, x + (direction === 1 ? w - 3 : 0), y + h, 3, 4);
			};
		}
		snowCap(w - 4, h + 9)(base, input, world);
	}, front.art);
}

export function cabinet(kind: string, sprite: PaletteRenderable, dx: number, dy: number, height: number): EntityView {
	const front = mixDraw(sprite, dx, dy);
	return withBounds(front.bounds, (base, input, world) => {
		base.casterHeight = height;
		const direction = input && input.buildDirection || 0;
		const side = direction === 1 || direction === 3;
		if (!direction) return front(base, input, world);
		const { x: left, w, h } = base.placementBounds || base.colliders![0];
		base.draw = function (batch) {
			const x = toScreenX(this.x) + left, y = toScreenYWithZ(this.y, this.z);
			batch.save();
			batch.translate(direction === 3 ? x + w : x, y);
			if (direction === 3) batch.scale(-1, 1);
			drawCabinet(batch, w, h, height, kind, side);
			batch.restore();
		};
	}, front.art);
}

export function verticalTable(width: number, depth: number): EntityView {
	return withBounds(rect(-width / 2 - 1, -depth - 13, width + 2, depth + 14), base => {
		base.casterHeight = depth + 13;
		base.draw = function (batch) {
			const x = toScreenX(this.x) - width / 2, y = toScreenYWithZ(this.y, this.z);
			for (const left of [x + 2, x + width - 7]) {
				batch.drawRect(0x563531ff, left, y - 12, 5, 13);
				batch.drawRect(0x996049ff, left + 1, y - 8, 2, 7);
			}
			batch.drawRect(0x563531ff, x - 1, y - depth - 13, width + 2, depth + 6);
			batch.drawRect(0x95513bff, x, y - depth - 12, width, depth + 4);
			for (let dy = 0; dy < depth; dy += 6) {
				batch.drawRect(0xc8875bff, x, y - 12 - depth + dy, width, 5);
				batch.drawRect(0xe6ac76ff, x + 1, y - 12 - depth + dy, width - 2, 1);
				batch.drawRect(0xb36d49ff, x + 3 + dy % 7, y - 9 - depth + dy, 6, 1);
			}
		};
	});
}

export function softFurniture(kind: string): EntityView {
	const pillow = kind.includes('pillow');
	const corner = kind === 'corner-sofa';
	return (base, options) => {
		const direction = options && options.buildDirection || 0;
		const color = options && options.buildColor || 0;
		const { x: left, w, h: d } = base.placementBounds!;
		const mirror = corner ? direction === 1 || direction === 2 : kind.includes('blanket') ? direction === 1 : direction === 3 && !pillow;
		const tint = color ? fabrics[color - 1].color : pillow ? 0xd99864ff : 0xd46779ff;
		base.draw = function (batch) {
			batch.save();
			batch.translate(toScreenX(this.x) + left + (mirror ? w : 0), toScreenYWithZ(this.y, this.z));
			if (mirror) batch.scale(-1, 1);
			drawUpholstery(batch, w, d, kind, direction, tint);
			batch.restore();
		};
	};
}
