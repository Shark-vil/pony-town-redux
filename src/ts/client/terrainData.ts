import { once } from 'lodash';
import { tileWidth, tileHeight } from '../common/constants';
import { initializeTileHeightmaps, TILE_MAP_MAP, terrainBytes, terrainVersion, tileVariantCount } from '../common/terrain';
import { normalSpriteSheet, dirt_water_heightmap, dirt_ice_heightmap, dirt_stone_cave_height_map } from '../generated/sprites';

export const loadTerrain = once(() => initializeTileHeightmaps(extractTerrainData(normalSpriteSheet.data!)));

const tileIndices = [
	47, 47, 0, 0, 13, 19, 21, 20, 15, 16,
	47, 47, 0, 0, 13, 13, 45, 22, 18, 17,
	9, 2, 2, 2, 10, 14, 14, 14, 35, 36,
	8, 5, null, 7, 4, 27, 26, 29, 37, 38,
	8, null, 46, null, 4, 28, 24, 30, 39, 40,
	8, 3, null, 1, 4, 23, 31, 32, 41, 42,
	12, 6, 6, 6, 11, 25, 33, 34, 43, 44,
];

// Store just the red samples in tile-index order for both prediction and the server.
export function extractTerrainData(sheet: ImageData) {
	const data = new Uint8Array(terrainBytes);
	data[0] = terrainVersion;
	let offset = 1;
	for (const sprite of [dirt_water_heightmap, dirt_ice_heightmap, dirt_stone_cave_height_map]) {
		const counts = new Uint8Array(TILE_MAP_MAP.length);
		for (let i = 0; i < tileIndices.length; i++) {
			const index = tileIndices[i];
			if (index === null) continue;
			const variant = TILE_MAP_MAP[index] + counts[index]++;
			let pos = offset + variant * tileWidth * tileHeight;
			const x = sprite.x + (i % 10) * tileWidth;
			const y = sprite.y + Math.floor(i / 10) * tileHeight;
			for (let row = 0; row < tileHeight; row++) {
				let pixel = (x + (y + row) * sheet.width) * 4;
				for (let col = 0; col < tileWidth; col++, pixel += 4) {
					data[pos++] = sheet.data[pixel];
				}
			}
		}
		offset += tileVariantCount * tileWidth * tileHeight;
	}
	return data;
}
