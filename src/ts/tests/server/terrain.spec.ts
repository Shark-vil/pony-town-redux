import { loadSprites } from '../lib';
import { expect } from 'chai';
import { createHash } from 'crypto';
import { existsSync, mkdtempSync, readFileSync, rmdirSync, rmSync, unlinkSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { createCanvas } from '../../client/canvasUtils';
import { entityViews } from '../../client/entityViews';
import { extractTerrainData } from '../../client/terrainData';
import { REGION_SIZE, tileWidth, tileHeight } from '../../common/constants';
import { MapType, TileType } from '../../common/interfaces';
import {
	getTileHeight, initializeTileHeightmaps, isInWater, TileTypeNumber, tileVariantCount, updateTileIndices
} from '../../common/terrain';
import { normalSpriteSheet } from '../../generated/sprites';
import { pathTo } from '../../server/paths';
import { createServerMap, setTile } from '../../server/serverMap';
import { loadTerrain } from '../../server/terrain';
import { generateGameData } from '../../tools/game-data';

describe('terrain data', () => {
	const generated = pathTo('src', 'ts', 'generated', 'terrain.bin');

	it('updates server terrain without adding render caches or drawing timestamps', () => {
		const map = createServerMap('tile', MapType.Island, 1, 1, TileType.Ice);
		const region = map.regions[0];
		updateTileIndices(region, map);
		expect(region.tilesDirty).false;
		expect(region).not.to.have.any.keys('frozenTileIndices', 'lastTileUpdate');
	});

	it('matches all samples extracted from the client sheet', async () => {
		expect(await loadSprites()).true;
		const data = extractTerrainData(normalSpriteSheet.data!);
		expect(Buffer.from(data).equals(readFileSync(generated))).true;
	});

	it('leaves the running server terrain intact if a new catalog fails validation', async () => {
		expect(await loadSprites()).true;
		const { width, height } = normalSpriteSheet.data!;
		const blank = createCanvas(width, height);
		const directory = mkdtempSync(join(tmpdir(), 'terrain-'));
		const file = join(directory, 'terrain.bin');
		try {
			writeFileSync(file, readFileSync(generated));
			entityViews.set('test:unregistered', []);
			expect(() => generateGameData(directory, blank)).to.throw('Unexpected entity view: test:unregistered');
			loadTerrain(file);
		} finally {
			entityViews.delete('test:unregistered');
			rmSync(directory, { recursive: true, force: true });
		}
	});

	it('rejects missing, truncated, incompatible and changed data even after initialization', () => {
		loadTerrain();
		const directory = mkdtempSync(join(tmpdir(), 'terrain-'));
		const file = join(directory, 'terrain.bin');
		const data = readFileSync(generated);
		try {
			expect(() => loadTerrain(file)).to.throw(/build-sprites/);
			expect(() => initializeTileHeightmaps(data.slice(1))).to.throw(/Invalid terrain/);
			data[0]++;
			expect(() => initializeTileHeightmaps(data)).to.throw(/Invalid terrain/);
			data[0]--;
			data[1] ^= 1;
			writeFileSync(file, data);
			expect(() => loadTerrain(file)).to.throw(/build-sprites/);
		} finally {
			if (existsSync(file)) unlinkSync(file);
			rmdirSync(directory);
		}
	});

	// Each record from 7d7ced4 is the little-endian double height and one byte for submersion.
	it('retains the full-sheet results at every pixel center of every variant', () => {
		loadTerrain();
		expect(tileVariantCount).equal(66);
		function check(tile: TileType, family: TileTypeNumber, map: MapType, digest: string) {
			const samples = Buffer.alloc(9 * tileVariantCount * tileWidth * tileHeight);
			let pos = 0;
			for (let variant = 0; variant < tileVariantCount; variant++) {
				const index = (family << 8) | variant;
				for (let y = 0; y < tileHeight; y++) {
					for (let x = 0; x < tileWidth; x++) {
						const wx = (x + .5) / tileWidth;
						const wy = (y + .5) / tileHeight;
						pos = samples.writeDoubleLE(getTileHeight(tile, index, wx, wy, 0, map), pos);
						samples[pos++] = Number(isInWater(index, wx, wy));
					}
				}
			}
			expect(createHash('sha256').update(samples).digest('hex')).equal(digest);
		}

		check(TileType.Water, TileTypeNumber.Water, MapType.None,
			'c456ed3072fa8d15222d10d242ce57ada1d2e0d27cc72e93841485f5c5097f5d');
		check(TileType.Ice, TileTypeNumber.Ice, MapType.None,
			'098468a5a0ab47306365be5aabc7a47b164d58dcf1432dcc4665890e3448e7d8');
		check(TileType.Grass, TileTypeNumber.Grass, MapType.Cave,
			'4e1e5883dda31867764d7104edf3993d295afacd387cb2f0972001513ac0de69');
		check(TileType.WalkableIce, TileTypeNumber.Ice, MapType.None,
			'fd4baf7f1b1f679f2c977c27f10754e9d9afca08cb580d9cdf85d83592d156e6');
		check(TileType.WalkableWater, TileTypeNumber.Water, MapType.None,
			'0b1483dec94f8531720df89f2e0f480741fc023a47b504e5a2ec8b127fcc69ce');
		check(TileType.Grass, TileTypeNumber.Grass, MapType.None,
			'fd4baf7f1b1f679f2c977c27f10754e9d9afca08cb580d9cdf85d83592d156e6');
	});

	it('retains all 256 neighbor masks inside a region and on both sides of a four-region seam', () => {
		const offsets = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
		function check(tile: TileType, digest: string) {
			for (const anchor of [3, REGION_SIZE - 1, REGION_SIZE]) {
				const map = createServerMap('seam', MapType.None, 2, 2, TileType.Dirt);
				setTile(map, anchor, anchor, tile);
				const region = map.regions[anchor === REGION_SIZE ? 3 : 0];
				const index = (anchor % REGION_SIZE) * (1 + REGION_SIZE);
				const indices: number[] = [];
				for (let mask = 0; mask < 256; mask++) {
					offsets.forEach(([dx, dy], bit) =>
						setTile(map, anchor + dx, anchor + dy, (mask >> bit) & 1 ? tile : TileType.Dirt));
					region.tileIndices[index] = -1;
					updateTileIndices(region, map);
					indices.push(region.tileIndices[index]);
				}
				expect(createHash('sha256').update(JSON.stringify(indices)).digest('hex')).equal(digest);
			}
		}

		check(TileType.Water, '0633167e21b7229b4f8ee592d2c3507c2ab75ca1a3cfcfc1384d0e586c72bbdf');
		check(TileType.Ice, '9ba5a0e34d9636335153e20c58cbc6aa3a63ee1002f130078a9063907ea27ef0');
		check(TileType.Grass, '7022ad20c953486d58fe954739b87c385c48816271c10884fec6d1cfebf53a76');
		check(TileType.Carpet, '19b8313e3f61906d37cb65e51373a105468c7907208a802fc13d79d3cf48a54d');
	});
});
