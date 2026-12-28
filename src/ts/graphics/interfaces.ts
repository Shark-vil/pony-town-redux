export type Matrix4 = Float32Array;
export type Matrix2D = Float32Array;

export interface Palette {
	x: number;
	y: number;
	u: number;
	v: number;
	refs: number;
	colors: Uint32Array;
}

export interface PaletteManager {
	add(colors: number[]): Palette;
	addArray(colors: Uint32Array): Palette;
	init(gl: WebGLRenderingContext): void;
}

export type Batch = Float32Array;

export interface SpriteBatchBase {
	globalAlpha: number;
	depth: number;
	crop(x: number, y: number, w: number, h: number): void;
	clearCrop(): void;
	save(): void;
	restore(): void;
	translate(x: number, y: number): void;
	scale(x: number, y: number): void;
	rotate(angle: number): void;
	multiplyTransform(mat: Matrix2D): void;
	drawBatch(batch: Batch): void;
	startBatch(): void;
	finishBatch(): Batch | undefined;
	releaseBatch(batch: Batch): void;
	flush(): void;
}

export interface SpriteBatchCommons extends SpriteBatchBase {
	palette: boolean;
	drawRect(color: number, x: number, y: number, w: number, h: number): void;
}

export interface SpriteBatch extends SpriteBatchCommons {
	lightFilter?: (batch: SpriteBatch, color: number, x: number, y: number, w: number, h: number) => void;
	drawImage(
		color: number,
		sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number
	): void;
	drawSprite(sprite: Sprite | undefined, color: number, x: number, y: number): void;
}

// Material IDs are local to the Enhanced palette shader.
export const enum Surface {
	Crown = 1, Trunk, Roof, Wood, Fabric, Pony, Contact, Water, Ice, Floor, Wall, Ground,
}

export interface PaletteSpriteBatch extends SpriteBatchCommons {
	readonly index?: number;
	shadeSurface?(start: number, surface: Surface): void;
	shadowPass?(enabled: boolean): void;
	shadowStart?(): number;
	projectShadow?(start: number, x: number, y: number, dx: number, dy: number, width: number, opacity: number): void;
	drawImage(
		type: number, color: number, palette: Palette | undefined,
		sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number
	): void;
	drawSprite(sprite: Sprite, color: number, palette: Palette | undefined, x: number, y: number): void;
	patchBatchDepth(batch: Batch): void;
}

export function isPaletteSpriteBatch(batch: SpriteBatch | PaletteSpriteBatch): batch is PaletteSpriteBatch {
	return batch.palette;
}

export interface Sprite {
	x: number;
	y: number;
	w: number;
	h: number;
	ox: number;
	oy: number;
	type: number;
}

export interface SpriteBorder {
	border: number;
	topLeft: Sprite;
	top: Sprite;
	topRight: Sprite;
	left: Sprite;
	bg: Sprite;
	right: Sprite;
	bottomLeft: Sprite;
	bottom: Sprite;
	bottomRight: Sprite;
	palette?: number[];
}

export interface PonyEye {
	base?: Sprite;
	irises: (Sprite | undefined)[];
	shadow?: Sprite;
	shine?: Sprite;
}

export interface PonyNose extends ColorExtra {
	mouth?: Sprite;
	fangs?: Sprite;
}

export interface PaletteRenderable {
	color?: Sprite;
	shadow?: Sprite;
	palettes?: Uint32Array[];
}

export interface TileSet {
	sprites: Sprite[];
	palette: Palette;
}

export type TileSets = TileSet[];

export interface ColorExtra {
	color: Sprite;
	colors?: number;
	extra?: Sprite;
	palettes?: Uint32Array[];
	title?: string;
	label?: string;
	timestamp?: any;
	colorMany?: Sprite[];
}

export interface TileSprites {
	sprites: Sprite[];
	palettes: Uint32Array[];
}

export interface ColorShadow {
	color: Sprite;
	shadow: Sprite;
	palettes?: Uint32Array[];
}

export interface Shadow {
	shadow: Sprite;
}

export type ColorExtraSet = (ColorExtra | undefined)[] | undefined;
export type ColorExtraSets = ColorExtraSet[] | undefined;

export interface FontPalettes {
	emoji: Palette;
	white: Palette;
	supporter1: Palette;
	supporter2: Palette;
	supporter3: Palette;
	supporter4: Palette;
	owner: Palette;
}

export interface CommonPalettes {
	defaultPalette: Palette;
	mainFont: FontPalettes;
	smallFont: FontPalettes;
}
