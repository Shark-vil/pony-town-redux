import { getTileColor } from './colors';
import { Entity, Rect, Season, TileType, WallStyle } from './interfaces';
import { colorFromHSVA, lerpColors } from './color';
import { tileHeight, tileWidth } from './constants';

export function fitsBuildingArea(
	map: { width: number; height: number; editableArea?: Rect; lockedTiles?: Set<number>; }, entity: Entity
) {
	const { editableArea: area, width, height, lockedTiles } = map;
	const { x, y } = entity;
	if (!area || x < area.x || y < area.y || x >= Math.min(width, area.x + area.w) || y >= Math.min(height, area.y + area.h) ||
		(lockedTiles && lockedTiles.has(Math.floor(x) + Math.floor(y) * width))) return false;
	const bounds = entity.placementBounds || entity.collidersBounds;
	if (!bounds) return true;

	const left = Math.floor(x * tileWidth) + bounds.x;
	const top = Math.floor(y * tileHeight) + bounds.y;
	const right = left + bounds.w;
	const bottom = top + bounds.h;
	if (left < area.x * tileWidth || top < area.y * tileHeight ||
		right > Math.min(width, area.x + area.w) * tileWidth ||
		bottom > Math.min(height, area.y + area.h) * tileHeight) return false;
	if (lockedTiles) {
		for (let row = Math.floor(top / tileHeight); row < bottom / tileHeight; row++) {
			for (let col = Math.floor(left / tileWidth); col < right / tileWidth; col++) {
				if (lockedTiles.has(col + row * width)) return false;
			}
		}
	}
	return true;
}

export interface Swatch { name: string; color: number; }
const swatches = (names: string, colors: number[]) => names.split('|').map((name, i) => ({ name, color: colors[i] }));
const wood = swatches('Brown|Dark brown|White', [0xbe8656ff, 0x75493aff, 0xede4d7ff]);
const stone = swatches('Light gray|Gray|Light cold gray|Cold gray|Brown|Green|Beige|White',
	[0xbdb5a8ff, 0x83766fff, 0xbcc6cfff, 0x6d7b89ff, 0xa7795cff, 0x839477ff, 0xd7bb91ff, 0xeee5daff]);

// Local hues and contrast steps. Positions, including the neutral ramps, are part of the save format.
function ramp(names: string, hues: number[], saturation: number[], shades: string[], values: number[]) {
	const colors: Swatch[] = [];
	names.split('|').forEach((name, i) => shades.forEach((shade, j) => {
		const color = colorFromHSVA(hues[i], (saturation[i] || .65) * Math.min(1, (j + 1) / 4), values[j], 1);
		colors.push({ name: shade ? shade + ' ' + name.toLowerCase() : name, color });
	}));
	return colors;
}

export const textiles = ramp(
	'Red|Warm orange|Orange|Warm yellow|Cold yellow|Olive|Warm green|Green|Cold green|Mint|Teal|Cyan|Blue|Blurple|' +
	'Violet|Cold purple|Warm purple|Fuchsia|Magenta|Pink|Warm pink|Warm brown|Sand|Cold brown|Warm gray|Gray|Cold gray',
	[1, 16, 28, 44, 55, 69, 90, 121, 141, 157, 174, 191, 212, 234, 253, 271, 284, 297, 315, 330, 345, 22, 36, 17, 32, 230, 209],
	Array(21).fill(.65).concat([.49, .39, .29, .14, .025, .15]),
	['Pale', 'Very light', 'Light', '', 'Dark', 'Very dark', 'Extra dark'], [1, .97, .93, .85, .68, .49, .32]);
['Warm', '', 'Cold'].forEach((label, i) => {
	textiles[168 + 7 * i].name = label ? label + ' white' : 'White';
	textiles[174 + 7 * i].name = label ? label + ' black' : 'Black';
});

// Furniture excludes the darkest shade in each seven-step textile ramp.
export const fabrics = textiles.filter((_, i) => i % 7 !== 6);
export function directions(item?: { variant?: string; mirror?: boolean; seasonal?: boolean; }) {
	if (item && item.mirror) return 2;
	const variant = item && item.variant;
	if (item && variant === 'small-crate' && item.seasonal) return 2;
	if (variant === 'dresser' || variant === 'nightstand' || variant === 'hutch') return 3;
	if (variant === 'large-pillow') return 6;
	if (variant === 'pillow-seat' || variant === 'pillow-blanket' || variant === 'pillow-blanket-trim') return 2;
	if (variant === 'desk' || variant === 'bench') return 4;
	return variant === 'cushion' ? 2 : variant === 'lockbox' || (variant !== 'seat' && hasFabric(variant)) ? 4 : 0;
}

export function hasFabric(variant?: string) {
	return !!variant && (variant === 'seat' || variant === 'cushion' || variant === 'chair' || variant === 'bed' ||
		variant.includes('pillow') || variant.endsWith('sofa') || variant.endsWith('armless'));
}

export function validFinish(item: { variant?: string; mirror?: boolean; } | undefined, color: number, direction: number) {
	return Number.isInteger(color) && color >= 0 && color <= (item && hasFabric(item.variant) ? fabrics.length : 0) &&
		Number.isInteger(direction) && direction >= 0 && direction < (directions(item) || 1);
}

const bricks = ramp('Red|Reddish brown|Yellow|Green|Bluish green|Cold gray|Warm gray|Beige|Grayish red',
	[4, 16, 45, 102, 166, 214, 31, 40, 352], [.65, .56, .58, .4, .42, .15, .1, .32, .3],
	['Very light', 'Light', '', 'Dark'], [.94, .82, .68, .5]);
const cave = swatches('Red|Orange|Yellow|Green|Dark green|Blue|Cool blue|Purple|Pink|Warm pink|Gray',
	[0xa7434bff, 0xd47942ff, 0xdda84aff, 0x739851ff, 0x40624fff, 0x5273adff, 0x479caaff, 0x765297ff, 0xca6596ff, 0xe17678ff, 0x676678ff]);

export const floorMaterials = [
	{ name: 'Dirt', type: TileType.Dirt, colors: [] },
	{ name: 'Sand', type: TileType.Sand, colors: [] },
	{ name: 'Grass', type: TileType.Grass, colors: [] },
	{ name: 'Water', type: TileType.Water, colors: [] },
	{ name: 'Ice', type: TileType.Ice, colors: [] },
	{ name: 'Wood', type: TileType.Wood, colors: wood },
	{ name: 'Tiled wood', type: TileType.TiledWood, colors: wood },
	{ name: 'Tile', type: TileType.Tile, colors: stone },
	{ name: 'Stone', type: TileType.Stone, colors: [] },
	{ name: 'Brick', type: TileType.Stone2, colors: stone },
	{ name: 'Brick dark border', type: TileType.BorderedBrick, colors: stone },
	{ name: 'Carpet', type: TileType.Carpet, colors: textiles },
];

export function floorId(type: TileType, color: number): TileType {
	if (color === 0) return type;
	if (type === TileType.Wood) return 32 + color;
	if (type === TileType.Stone2) return 34 + color;
	// WallH and WallV occupy 100 and 101 in old packets.
	const id = type + color;
	return id >= 100 ? id + 2 : id;
}

export interface FloorFinish { type: TileType; color: number; shade: number; light: number; }
export const floorFinishes: (FloorFinish | undefined)[] = [];
for (const { type, colors } of floorMaterials) {
	for (let i = 0; i < Math.max(1, colors.length); i++) {
		const id = floorId(type, i);
		if (id < TileType.Sand) continue;
		const color = colors.length ? colors[i].color : 0xe5c588ff;
		floorFinishes[id] = { type, color, shade: lerpColors(color, 0x301b2aff, .35), light: lerpColors(color, 0xfff4deff, .26) };
	}
}

export function getFloorColor(tile: TileType, season: Season) {
	const finish = floorFinishes[tile];
	return finish ? finish.color : getTileColor(tile, season);
}

export const wallMaterials = [
	{ name: 'Fence', colors: wood }, { name: 'Rope fence', colors: wood }, { name: 'Wood', colors: [] },
	{ name: 'Stone', colors: stone }, { name: 'Stone brick', colors: stone }, { name: 'Brick', colors: bricks },
	...['Plain', 'Hearts', 'Striped', 'Wavy', 'Zigzag', 'Vintage', 'Fancy', 'Floral', 'Vintage with wooden trim',
		'Fancy with wooden trim', 'Floral with wooden trim'].map(name => ({ name, colors: textiles })),
	{ name: 'Moon', colors: [] }, { name: 'Dark forest', colors: [] }, { name: 'Void', colors: [] },
	{ name: 'Void with eyes', colors: [] }, { name: 'Bat cave', colors: cave },
	{ name: 'Pumpkins', colors: swatches('Beige|Yellow|Red', [0xe6bd87ff, 0xffbc43ff, 0xe25a3eff]) },
];

export const plainWood: WallStyle = { material: 2, color: 0, height: 0, season: 0 };

export function isTallWall(height: number, tallByDefault: boolean) {
	return height === 2 || (height === 0 && tallByDefault);
}

export function validWall(style: WallStyle) {
	if (!style || !Number.isInteger(style.material)) return false;
	const entry = wallMaterials[style.material];
	return !!entry && Number.isInteger(style.color) && style.color >= 0 && style.color < Math.max(1, entry.colors.length) &&
		(style.material < 2 ? style.height === 0 && [0, Season.Summer, Season.Winter].includes(style.season) :
			style.season === 0 && [0, 1, 2].includes(style.height));
}

export function sameWall(a: WallStyle | undefined, b: WallStyle | undefined) {
	return a === b || !!(a && b && a.material === b.material && a.height === b.height && a.season === b.season && a.color === b.color);
}
