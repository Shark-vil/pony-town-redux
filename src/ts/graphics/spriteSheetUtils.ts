import { Sprite } from '../common/interfaces';
import { Texture2D, createTexture, disposeTexture } from './webgl/texture2d';

export interface SpriteSheet {
	src?: string;
	srcA?: string;
	data?: ImageData;
	texture: Texture2D | undefined;
	sprites: (Sprite | undefined)[];
	palette: boolean;
	isSingleChannel: boolean;
}

export function createTexturesForSpriteSheets(gl: WebGLRenderingContext, sheets: SpriteSheet[], texture = createTexture) {
	sheets.forEach(sheet => {
		if (sheet.data) {
			let format = sheet.isSingleChannel ? gl.LUMINANCE : gl.RGBA;
			sheet.texture = texture(gl, sheet.data, format);
		}
	});
}

export function disposeTexturesForSpriteSheets(gl: WebGLRenderingContext, sheets: SpriteSheet[]) {
	sheets.forEach(sheet => {
		sheet.texture = disposeTexture(gl, sheet.texture);
	});
}
