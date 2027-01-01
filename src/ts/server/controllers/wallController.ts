import { fromByteArray, toByteArray } from 'base64-js';
import { Controller, ServerMap } from '../serverInterfaces';
import { World } from '../world';
import { sameWall, plainWood } from '../../common/buildMaterials';
import { Entity, TileType, WallStyle } from '../../common/interfaces';
import { tileHeight } from '../../common/constants';
import { array } from '../../common/utils';
import { Walls } from '../../common/entities';

export type WallStyles = { [index: number]: WallStyle };
const styleOf = (e?: Entity) => e && (e.options && e.options.wall || plainWood);

const createGetAt = (width: number, height: number) => <T>(items: T[], x: number, y: number) => {
	return (x < 0 || y < 0 || x >= width || y >= height) ? undefined : items[x + y * width];
};

const createSetAt = (width: number, height: number) => <T>(items: T[], x: number, y: number, value: T) => {
	if (x >= 0 && y >= 0 && x < width && y < height) {
		items[x + y * width] = value;
	}
};

export class WallController implements Controller {
	top = 0;
	count = 0;
	isTall = (_x: number, _y: number) => false;
	lockOuterWalls = false;
	private width: number;
	private lockedTiles = new Set<string>();
	private hWalls: (Entity | undefined)[];
	private vWalls: (Entity | undefined)[];
	private get offsetX() { return this.map.editor?.layout.offsetX || 0; }
	private get offsetY() { return this.map.editor?.layout.offsetY || 0; }
	constructor(world: World, private map: ServerMap, walls: Walls) {
		const width = this.width = map.width + 1;
		const height = map.height + 1;

		const getAt = createGetAt(width, height);
		const setAt = createSetAt(width, height);

		const hWalls = this.hWalls = array<Entity | undefined>(width * height, undefined);
		const vWalls = this.vWalls = array<Entity | undefined>(width * height, undefined);
		const cWalls = array<Entity | undefined>(width * height, undefined);

		const yOffset = 3 / tileHeight;

		const { wallHShort, wallVShort, wallH, wallV, wallCorners, wallCornersShort, wallCutR, wallCutL } = walls;

		const calcCorner = (x: number, y: number) => {
			// top right bottom left
			return (getAt(vWalls, x, y - 1) ? 8 : 0)
				+ (getAt(hWalls, x, y) ? 4 : 0)
				+ (getAt(vWalls, x, y) ? 2 : 0)
				+ (getAt(hWalls, x - 1, y) ? 1 : 0);
		};

		const updateCorner = (x: number, y: number) => {
			if (x < 0 || y < 0 || x >= width || y >= height)
				return;

			const top = this.top;
			const isOutside = x === 0 || y <= top || x === width - 1 || this.isTall(x, y);
			const corners = isOutside ? wallCorners : wallCornersShort;
			const current = getAt(cWalls, x, y);
			const calc = calcCorner(x, y);

			if (!calc && !current) return;
			// Prefer the tallest adjoining edge. Resolve ties in a stable order, independent of placement order.
			let style: WallStyle | undefined;
			for (const edge of [getAt(vWalls, x, y - 1), getAt(hWalls, x, y), getAt(vWalls, x, y), getAt(hWalls, x - 1, y)]) {
				const next = styleOf(edge);
				if (next && (!style || next.height === 2 || (style.height === 1 && !next.height))) style = next;
			}
			if (isOutside && this.lockOuterWalls) style = plainWood;
			if (!current || current.type !== corners[calc].type || !sameWall(style, styleOf(current))) {
				if (current) {
					world.removeEntity(current, map);
				}

				setAt(cWalls, x, y, calc ? world.addEntity(corners[calc](x + this.offsetX, y + this.offsetY + yOffset, style === plainWood ? {} : { wall: style }), map) : undefined);
			}
		};

		this.entityAt = (x, y, type) => getAt(type === TileType.WallH ? hWalls : vWalls, x - this.offsetX, y - this.offsetY);
		this.styleAt = (x, y, type) => styleOf(this.entityAt(x, y, type));
		this.setWall = (x, y, type, style) => {
			if (!this.canEdit(x, y, type)) return;
			x -= this.offsetX;
			y -= this.offsetY;

			const walls = type === TileType.WallH ? hWalls : vWalls;
			const entity = getAt(walls, x, y);
			const top = this.top;

			if (type === TileType.WallH && x === (width - 1))
				return;

			if (type === TileType.WallV && y === (height - 1))
				return;

			if (sameWall(styleOf(entity), style)) return;
			if (entity) world.removeEntity(entity, map);
			if (!style) {
				setAt(walls, x, y, undefined);
			} else {
				const options = sameWall(style, plainWood) ? undefined : { wall: style };
				if (type === TileType.WallH) {
					const ctor = (y <= top || this.isTall(x, y)) ?
						wallH : options ? wallHShort : (x === 0 ? wallCutL : (x === (width - 2) ? wallCutR : wallHShort));
					setAt(walls, x, y, world.addEntity(ctor(x + this.offsetX + 0.5, y + this.offsetY + yOffset, options), map));
				} else {
					const ctor = (x === 0 || x === (width - 1) || this.isTall(x, y)) ? wallV : wallVShort;
					setAt(walls, x, y, world.addEntity(ctor(x + this.offsetX, y + this.offsetY + 0.5, options), map));
				}
			}

			this.count += Number(!!style) - Number(!!entity);
			updateCorner(x, y);
			updateCorner(x + 1, y);
			updateCorner(x, y + 1);
		};
	}
	initialize() {
	}
	update() {
	}
	styleAt: (x: number, y: number, type: TileType) => WallStyle | undefined;
	entityAt: (x: number, y: number, type: TileType) => Entity | undefined;
	setWall: (x: number, y: number, type: TileType, style?: WallStyle) => void;
	canEdit(x: number, y: number, type: TileType) {
		x -= this.offsetX;
		y -= this.offsetY;
		if (x < 0 || y < 0 || x >= this.width || y >= this.hWalls.length / this.width) return false;
		if (this.lockedTiles.has(`${x},${y}:${type}`)) return false;
		return !this.lockOuterWalls || (type === TileType.WallH ? y > this.top && y < this.hWalls.length / this.width - 1 :
			x > 0 && x < this.width - 1 && y >= this.top);
	}
	hasWall(x: number, y: number, type: TileType) {
		return !!this.styleAt(x, y, type);
	}
	toggleWall(x: number, y: number, type: TileType) {
		this.setWall(x, y, type, this.hasWall(x, y, type) ? undefined : plainWood);
	}
	lockWall(x: number, y: number, type: TileType.WallH | TileType.WallV) {
		this.lockedTiles.add(`${x},${y}:${type}`);
	}
	removeWalls() {
		for (let i = 0; i < this.vWalls.length; i++) {
			const x = i % this.width + this.offsetX;
			const y = Math.floor(i / this.width) + this.offsetY;
			if (this.vWalls[i]) this.toggleWall!(x, y, TileType.WallV);
			if (this.hWalls[i]) this.toggleWall!(x, y, TileType.WallH);
		}
	}
	serialize() {
		const data = new Uint8Array(Math.ceil(this.vWalls.length / 8) + Math.ceil(this.hWalls.length / 8));
		let offset = 0;

		for (let i = 0; i < this.vWalls.length; i += 8, offset++) {
			let value = 0;

			for (let j = 0; j < 8; j++) {
				if (this.vWalls[i + j]) {
					value |= (1 << j);
				}
			}

			data[offset] = value;
		}

		for (let i = 0; i < this.hWalls.length; i += 8, offset++) {
			let value = 0;

			for (let j = 0; j < 8; j++) {
				if (this.hWalls[i + j]) {
					value |= (1 << j);
				}
			}

			data[offset] = value;
		}

		return fromByteArray(data);
	}
	serializeStyles() {
		const styles: WallStyles = {};
		let i = 0;
		for (const layer of [this.vWalls, this.hWalls]) {
			for (const edge of layer) {
				if (edge && edge.options && edge.options.wall) styles[i] = edge.options.wall;
				i++;
			}
		}
		return Object.keys(styles).length ? styles : undefined;
	}
	deserialize(width: number, height: number, serialized: string, styles: WallStyles = {}) {
		const data = toByteArray(serialized);
		const size = (width + 1) * (height + 1);
		for (const type of [TileType.WallV, TileType.WallH]) {
			const horizontal = type === TileType.WallH;
			const offset = horizontal ? Math.ceil(size / 8) : 0;
			for (let i = 0; i < size; i++) {
				const exists = data[offset + (i >> 3)] & (1 << (i & 7));
				const style = exists ? styles[i + (horizontal ? size : 0)] || plainWood : undefined;
				this.setWall(i % (width + 1) + this.offsetX, Math.floor(i / (width + 1)) + this.offsetY, type, style);
			}
		}
	}
}
