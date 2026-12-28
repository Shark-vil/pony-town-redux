import { Season, TileType, Camera, MapType } from '../common/interfaces';
import { DrawOptions, Region, WorldMap } from './interfaces';
import { PaletteManager, TileSets, PaletteSpriteBatch, Surface } from '../graphics/interfaces';
import * as sprites from '../generated/sprites';
import { Lighting } from './lighting';
import { drawFloor } from './buildPatterns';
import { floorFinishes } from '../common/buildMaterials';
import { getRegionTile, getRegionElevation } from '../common/region';
import { getTileIndex, getTileNormal, TileTypeNumber } from '../common/terrain';
import { tileWidth, tileHeight, tileElevation, REGION_SIZE } from '../common/constants';
import { clamp, toInt, at } from '../common/utils';
import { isAreaVisible } from '../common/camera';
import { lerpColors } from '../common/color';
import { WHITE } from '../common/colors';
import { releasePalette } from '../graphics/paletteManager';
import { drawPixelText } from '../graphics/graphicsUtils';

const waterFrames: number[] = [
	TileTypeNumber.Water, TileTypeNumber.Water2, TileTypeNumber.Water3, TileTypeNumber.Water4
];

export function updateTileSets(
	paletteManager: PaletteManager, tileSets: TileSets | undefined, season: Season, mapType: MapType
) {
	if (tileSets) {
		tileSets.forEach(t => releasePalette(t.palette));
	}

	return createTileSets(paletteManager, season, mapType);
}

export function createTileSets(paletteManager: PaletteManager, season: Season, mapType: MapType): TileSets {
	const isWinter = season === Season.Winter;
	const isAutumn = season === Season.Autumn;
	const isCave = mapType === MapType.Cave;

	const grassTiles = isCave ? sprites.caveTiles : (isWinter ? sprites.snowTiles : sprites.grassTiles);
	const summer = season === Season.Summer && !isCave && mapType !== MapType.House;
	const base = grassTiles.palettes[isCave ? 0 : (isAutumn ? 1 : 0)];
	const grassPalette = summer ? base.map((c, i) => i < 6 && i !== 2 ? lerpColors(c, 0x216b34ff, .21) : c) : base;
	const icePaletteIndex = isWinter ? 2 : (isAutumn ? 1 : 0);
	const waterPaletteIndex = isCave ? 3 : (isWinter ? 2 : (isAutumn ? 1 : 0));
	const water = sprites.waterTiles1.palettes[waterPaletteIndex];
	const waterPalette = summer ? water.map((c, i) => [1, 2, 3, 5, 8].includes(i) ? lerpColors(c, 0x35b4c6ff, .25) : c) : water;
	const icePalette = sprites.iceTiles.palettes[icePaletteIndex];
	const frozen = mapType === MapType.Island && isWinter;

	// indexes equal to TileTypeNumber values
	return [
		{ // 0
			sprites: [sprites.tile_none.color],
			palette: paletteManager.addArray(sprites.tile_none.palettes![0]),
		},
		{ // 1
			sprites: grassTiles.sprites,
			palette: paletteManager.addArray(grassPalette),
		},
		{ // 2 is also used by the Water catalog and placement previews.
			sprites: frozen ? sprites.iceTiles.sprites : sprites.waterTiles1.sprites,
			palette: paletteManager.addArray(frozen ? icePalette : waterPalette),
		},
		{ // 3
			sprites: sprites.woodTiles.sprites,
			palette: paletteManager.addArray(sprites.woodTiles.palettes[0]),
		},
		{ // 4
			sprites: sprites.grassTilesNew.sprites,
			palette: paletteManager.addArray(sprites.grassTilesNew.palettes[0]),
		},
		// water frames
		{ // 5
			sprites: sprites.waterTiles2.sprites,
			palette: paletteManager.addArray(waterPalette),
		},
		{ // 6
			sprites: sprites.waterTiles3.sprites,
			palette: paletteManager.addArray(waterPalette),
		},
		{ // 7
			sprites: sprites.waterTiles4.sprites,
			palette: paletteManager.addArray(waterPalette),
		},
		// ice
		{ // 8
			sprites: sprites.iceTiles.sprites,
			palette: paletteManager.addArray(icePalette),
		},
		// snow on ice
		{ // 9
			sprites: sprites.snowOnIceTiles.sprites,
			palette: paletteManager.addArray(sprites.snowOnIceTiles.palettes[0]),
		},
		// stone
		{ // 10
			sprites: sprites.stoneTiles.sprites,
			palette: paletteManager.addArray(sprites.stoneTiles.palettes[0]),
		},
		// stone 2
		{ // 11
			sprites: sprites.stone2Tiles.sprites,
			palette: paletteManager.addArray(sprites.stone2Tiles.palettes[0]),
		},
	];
}

// Keep the water height and boat animation indices intact for gameplay.
export function visualTileIndices(region: Region, map: WorldMap, season: Season) {
	if (map.type !== MapType.Island || season !== Season.Winter) return region.tileIndices;
	if (region.frozenTileIndices) return region.frozenTileIndices;

	const indices = region.tileIndices.slice();
	for (let i = 0; i < indices.length; i++) {
		const type = indices[i] >>> 8;
		if (type === TileTypeNumber.Water || type === TileTypeNumber.Boat || type === TileTypeNumber.Ice) {
			indices[i] = getTileIndex(region, i, i & 7, i >> 3, map, true);
		}
	}
	region.frozenTileIndices = indices;
	return indices;
}

export function drawTiles(
	batch: PaletteSpriteBatch, region: Region, camera: Camera, map: WorldMap, tileSets: TileSets, options: DrawOptions, lighting?: Lighting
) {
	const { tileTime } = map;
	const regionX = region.x * REGION_SIZE;
	const regionY = region.y * REGION_SIZE;

	if (isAreaVisible(camera, regionX * tileWidth, regionY * tileHeight, REGION_SIZE * tileWidth, REGION_SIZE * tileHeight)) {
		const tileIndices = visualTileIndices(region, map, options.season);
		const minX = clamp(Math.floor(camera.x / tileWidth - regionX), 0, REGION_SIZE);
		const minY = clamp(Math.floor(camera.actualY / tileHeight - regionY), 0, REGION_SIZE);
		const maxX = clamp(Math.ceil((camera.x + camera.w) / tileWidth - regionX), 0, REGION_SIZE);
		const maxY = clamp(Math.ceil((camera.actualY + camera.h) / tileHeight - regionY), 0, REGION_SIZE);

		for (let y = minY; y < maxY; y++) {
			for (let x = minX; x < maxX; x++) {
				const tileIndex = tileIndices[x | (y << 3)];

				if (tileIndex === -1) {
					options.error(`Uninitialized tile index at (${x}, ${y}) ` +
						`region: (${region.x}, ${region.y}, ${region.tilesDirty}, ${region.lastTileUpdate}) ` +
						`now: ${performance.now()}`);
					region.tilesDirty = true;
					continue;
				}

				const start = lighting ? batch.index || 0 : 0;
				const finish = floorFinishes[region.tiles[x | (y << 3)]];
				if (finish) {
					drawFloor(batch, finish, (x + regionX) * tileWidth, (y + regionY) * tileHeight, tileIndex & 15, options.season);
					if (lighting && batch.shadeSurface) batch.shadeSurface(start, Surface.Floor);
					continue;
				}

				const tileTypeNumber = tileIndex >>> 8;
				const isWater = tileTypeNumber === TileTypeNumber.Water || tileTypeNumber === TileTypeNumber.Boat;
				const tileSpriteIndex = tileIndex & 0xff;
				const tileSetIndex = isWater ? at(waterFrames, toInt(tileTime) % waterFrames.length)! : tileTypeNumber;
				const tileSet = tileSets[tileSetIndex];

				if (!tileSet) {
					options.error(`Missing tileset: position: (${x}, ${y}) tile: (${getRegionTile(region, x, y)}) ` +
						`info: (${tileIndex}, ${tileSetIndex}, ${tileTime}, ${tileSpriteIndex}, ${JSON.stringify(waterFrames)})`);
					tileIndices[x | (y << 3)] = -1;
					region.tilesDirty = true;
					continue;
				}

				const rx = (x + regionX) * tileWidth;
				const ry = (y + regionY) * tileHeight;

				if (DEVELOPMENT && !tileSet.sprites[tileSpriteIndex]) {
					console.error('Missing sprite', tileSetIndex, tileSpriteIndex);
				}

				batch.drawSprite(tileSet.sprites[tileSpriteIndex], WHITE, tileSet.palette, rx, ry);
				if (lighting && batch.shadeSurface) {
					if (isWater && map.type !== MapType.Cave) batch.shadeSurface(start, Surface.Water);
					else if (tileTypeNumber === TileTypeNumber.Ice) batch.shadeSurface(start, Surface.Ice);
					else if (tileTypeNumber === TileTypeNumber.Grass && map.type !== MapType.Cave)
						batch.shadeSurface(start, Surface.Ground);
					else if (tileTypeNumber === TileTypeNumber.Wood || tileTypeNumber === TileTypeNumber.Stone ||
						tileTypeNumber === TileTypeNumber.Stone2) batch.shadeSurface(start, Surface.Floor);
				}
			}
		}
	}
}

export function drawTilesDebugInfo(batch: PaletteSpriteBatch, region: Region, camera: Camera, options: DrawOptions) {
	const { tileIndices } = region;
	const regionX = region.x * REGION_SIZE;
	const regionY = region.y * REGION_SIZE;

	if (isAreaVisible(camera, regionX * tileWidth, regionY * tileHeight, REGION_SIZE * tileWidth, REGION_SIZE * tileHeight)) {
		const minX = clamp(Math.floor(camera.x / tileWidth - regionX), 0, REGION_SIZE);
		const minY = clamp(Math.floor(camera.actualY / tileHeight - regionY), 0, REGION_SIZE);
		const maxX = clamp(Math.ceil((camera.x + camera.w) / tileWidth - regionX), 0, REGION_SIZE);
		const maxY = clamp(Math.ceil((camera.actualY + camera.h) / tileHeight - regionY), 0, REGION_SIZE);

		for (let y = minY; y < maxY; y++) {
			for (let x = minX; x < maxX; x++) {
				const tileIndex = tileIndices[x | (y << 3)];

				if (tileIndex === -1) {
					continue;
				}

				const tileTypeNumber = tileIndex >>> 8;
				const tileSpriteIndex = tileIndex & 0xff;
				const rx = (x + regionX) * tileWidth;
				const ry = (y + regionY) * tileHeight;

				if (options.tileIndices) {
					drawPixelText(batch, rx + 2, ry + 2, 0x000000ff, `${tileTypeNumber}:${tileSpriteIndex}`);
					drawPixelText(batch, rx + 2, ry + 2 + 7, 0x555555ff, `${region.tiles[x + REGION_SIZE * y]}`);
				}

				if (options.tileGrid) {
					batch.drawRect(y !== 0 ? 0x00000011 : 0x00000022, rx, ry, tileWidth, 1);
					batch.drawRect(x !== 0 ? 0x00000011 : 0x00000022, rx, ry + 1, 1, tileHeight - 1);
				}
			}
		}
	}
}

export function drawTilesNew(
	batch: PaletteSpriteBatch, region: Region, camera: Camera, map: WorldMap, tileSets: TileSets, options: DrawOptions
) {
	const regionX = region.x * REGION_SIZE;
	const regionY = region.y * REGION_SIZE;
	const TILE_COLOR = 0x666666ff;
	const TILE_FRONT_COLOR = 0x5e5e5eff;
	const OUTLINE_2_COLOR = 0xffffff22;
	const OUTLINE_COLOR = 0x00000022;

	if (isAreaVisible(camera, regionX * tileWidth, regionY * tileHeight, REGION_SIZE * tileWidth, REGION_SIZE * tileHeight)) {
		const minX = clamp(Math.floor(camera.x / tileWidth - regionX), 0, REGION_SIZE);
		const minY = clamp(Math.floor(camera.y / tileHeight - regionY), 0, REGION_SIZE);
		const maxX = clamp(Math.ceil((camera.x + camera.w) / tileWidth - regionX), 0, REGION_SIZE);
		const maxY = clamp(Math.ceil((camera.y + camera.h) / tileHeight - regionY), 0, REGION_SIZE);

		for (let y = minY; y < maxY; y++) {
			for (let x = minX; x < maxX; x++) {
				const elevation = getRegionElevation(region, x, y);
				const cliffTop = getRegionElevation(region, x, y - 1) < elevation;
				const cliffLeft = getRegionElevation(region, x - 1, y) < elevation;
				const cliffRight = getRegionElevation(region, x + 1, y) < elevation;
				const cliffBottom = getRegionElevation(region, x, y + 1) < elevation;
				const elevDiff = Math.max(0, elevation - getRegionElevation(region, x, y + 1));
				const tx = (x + regionX) * tileWidth;
				const ty = (y + regionY) * tileHeight - elevation * tileElevation;

				batch.drawRect(TILE_COLOR, tx, ty, tileWidth, tileHeight);

				if (elevation) {
					batch.drawRect(TILE_FRONT_COLOR, tx, ty + tileHeight, tileWidth, elevDiff * tileElevation);

					if (cliffLeft) {
						batch.drawRect(OUTLINE_COLOR, tx, ty + tileHeight, 1, elevation * tileElevation);
					}

					if (cliffRight) {
						batch.drawRect(OUTLINE_COLOR, tx + tileWidth - 1, ty + tileHeight, 1, elevation * tileElevation);
					}

					if (cliffBottom) {
						batch.drawRect(OUTLINE_2_COLOR, tx, ty + tileHeight - 1, tileWidth, 1);
						batch.drawRect(OUTLINE_2_COLOR, tx, (ty + tileHeight + elevDiff * tileElevation) - 1, tileWidth, 1);
					}
				}

				if (cliffTop) {
					batch.drawRect(OUTLINE_2_COLOR, tx, ty, tileWidth, 1);
				}

				if (cliffLeft) {
					batch.drawRect(OUTLINE_2_COLOR, tx, ty, 1, tileHeight);
				}

				if (cliffRight) {
					batch.drawRect(OUTLINE_COLOR, tx + tileWidth - 1, ty, 1, tileHeight);
				}

				if (cliffBottom) {
					batch.drawRect(OUTLINE_COLOR, tx, ty + tileHeight - 1, tileWidth, 1);
				}

				if (options.gridLines) {
					batch.drawRect(OUTLINE_COLOR, tx + tileWidth - 1, ty, 1, tileHeight);
					batch.drawRect(OUTLINE_COLOR, tx, ty + tileHeight - 1, tileWidth - 1, 1);
					// drawPixelText(batch, tx + 1, ty + 1, OUTLINE_COLOR, elevation.toString(10));
				}

				const rx = x + regionX;
				const ry = y + regionY;

				const tileIndex = region.tileIndices[x | (y << 3)];
				// const tileTypeNumber = tileIndex >> 8;
				const tileOffset = tileIndex & 0xff;
				const grass = tileSets[3];
				const baseX = (region.x * REGION_SIZE) | 0;
				const baseY = (region.y * REGION_SIZE) | 0;

				if (getTileNormal(region.tiles, baseX, baseY, x, y, map, TileType.None) === TileType.Grass) {
					batch.drawSprite(grass.sprites[tileOffset], WHITE, grass.palette, rx * tileWidth, ry * tileHeight);
				}
			}
		}
	}
}
