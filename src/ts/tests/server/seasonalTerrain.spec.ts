import '../lib';
import { expect } from 'chai';
import { readFileSync } from 'fs';
import { MapType, Season, TileType } from '../../common/interfaces';
import { getTile } from '../../common/worldMap';
import { getRegionGlobal } from '../../common/region';
import { updateMainMapSeason } from '../../server/maps/mainMap';
import { pathTo } from '../../server/paths';
import { createServerMap, deserializeMap, setTile, snapshotTiles } from '../../server/serverMap';
import { tickTilesRestoration } from '../../server/serverRegion';

describe('main map seasonal terrain', () => {
	it('retains edits, restores current ice, thaws and leaves the western channel open', () => {
		const map = createServerMap('fixture', MapType.None, 20, 20, TileType.Grass);
		deserializeMap(map, JSON.parse(readFileSync(pathTo('src', 'maps', 'main.json'), 'utf8')));
		snapshotTiles(map);
		const world = { addEntity: (e: any) => e } as any;
		const change = (season: Season) => updateMainMapSeason(world, map, season, 0);
		change(Season.Summer);
		function water(from: number, to: number) {
			for (let x = from; x <= to; x++) {
				for (let y = 0; y < map.height; y++) {
					if (getTile(map, x, y) === TileType.Water) return { x, y };
				}
			}
			throw new Error('Missing water in fixture');
		}
		const west = water(0, 18);
		const { x, y } = water(19, map.width - 1);
		const region = getRegionGlobal(map, x, y);
		const index = (x & 7) | ((y & 7) << 3);
		setTile(map, x, y, TileType.Dirt);
		const timeout = region.tilesTimeouts![index];
		expect(timeout).above(0);
		change(Season.Winter);
		expect(getTile(map, west.x, west.y)).equal(TileType.Water);
		expect(getTile(map, x, y)).equal(TileType.Dirt);
		expect(region.tilesTimeouts![index]).equal(timeout);
		for (let t = 0; t < timeout; t++) tickTilesRestoration(map, region);
		expect(getTile(map, x, y)).equal(TileType.Ice);
		change(Season.Spring);
		expect(getTile(map, x, y)).equal(TileType.Water);
	});
});
