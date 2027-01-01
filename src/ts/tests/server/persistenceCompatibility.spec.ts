import '../lib';
import { town } from '../../server/maps/town';
import { expect } from 'chai';
import { createHash } from 'crypto';
import { readFileSync } from 'fs';
import { compressPony, decodePonyStrict } from '../../common/compressPony';
import { getEntityTypesAndNames } from '../../common/entities';
import { TileType } from '../../common/interfaces';
import { getTile } from '../../common/worldMap';
import { pathTo } from '../../server/paths';
import { createHouseMap } from '../../server/maps/houseMap';
import { createServerMap, loadMap, parseSavedMap, saveMap } from '../../server/serverMap';
import { World } from '../../server/world';

describe('Saved data from 7d7ced4', () => {
	it('retains existing entity and tile numbers', () => {
		// Later registrations may be appended after the original 713.
		const original = getEntityTypesAndNames().slice(0, 713);
		expect(createHash('sha256').update(JSON.stringify(original)).digest('hex'))
			.equal('23cf08f07d216c2373c68bb2ffaf06bf5cce5a4dce33411f3c1fd443abd7ce11');
		expect([
			TileType.None, TileType.Dirt, TileType.Grass, TileType.Water, TileType.Wood, TileType.Ice, TileType.SnowOnIce,
			TileType.WalkableWater, TileType.Boat, TileType.WalkableIce, TileType.Stone, TileType.Stone2, TileType.ElevatedDirt,
			TileType.Sand, TileType.TiledWood, TileType.Tile, TileType.BorderedBrick, TileType.Carpet, TileType.WallH, TileType.WallV,
		]).deep.equal([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 17, 25, 42, 100, 101]);
	});

	it('round trips pre-refactor v7 and v8 characters, including asymmetric features', () => {
		const v7 = 'HAVEiLtCXLXMehH/1wAekP+2gAAkAChCckAJ/8ABwAHCAJggOCA5wDhAW4AAAAgAMAA=';
		const v8 = 'IAREiLvapSD/1wAekP+VgAEQCGQAJkKSAE/AAYADCAHBAYIDOAYQFgAAIYCBAASAAgA=';
		for (const saved of [v7, v8]) {
			const pony = decodePonyStrict(saved);
			expect(pony.coatFill).equal(0x4488bbff);
			expect(pony.wings!.type).equal(2);
			expect(pony.horn!.type).equal(14);
			if (saved === v7) {
				expect(pony.eyeColorLeft).equal(0xcc7a11ff);
				expect(pony.eyeColorRight).equal(0x425cb5ff);
			} else {
				expect(pony.wingsRight!.type).equal(3);
				expect(pony.useExtraFacePattern).true;
				expect(pony.darkenLockedOutlines).true;
			}
			expect(compressPony(pony)).equal(saved);
			expect(() => decodePonyStrict(saved.slice(0, -4))).to.throw();
		}
	});

	it('loads a saved furnished house, preserves its serialized layers and reloads an edit', () => {
		const unused = {} as any;
		const world = new World({ flags: {} } as any, town, { partyChanged: { subscribe() { } } } as any,
			unused, unused, unused, () => ({}), unused, unused);
		world.maps.push(createServerMap('', 0, 1, 1));
		const map = createHouseMap(world, true);
		const saved = readFileSync(pathTo('src', 'tests', 'compatibility', 'house.json'), 'utf8');
		const save = () => JSON.stringify(saveMap(map, { saveTiles: true, saveWalls: true, saveEntities: true, saveOnlyEditableEntities: true }));
		const load = (text: string) => loadMap(world, map, parseSavedMap(map, text)!,
			{ loadEntities: true, loadWalls: true, loadEntitiesAsEditable: true });
		load(saved);
		expect(getTile(map, 6, 6)).equal(TileType.Stone);
		expect(JSON.parse(save())).deep.equal(JSON.parse(saved));
		world.setTile(map, 6, 6, TileType.Grass);
		const edited = save();
		world.setTile(map, 6, 6, TileType.Wood);
		load(edited);
		expect(getTile(map, 6, 6)).equal(TileType.Grass);
		expect(save()).equal(edited);
		const copy = JSON.parse(saved);
		copy.entities[0].options = { nativeRange: 0 };
		expect(parseSavedMap(map, JSON.stringify(copy))).undefined;
		expect(parseSavedMap(map, JSON.stringify({ ...JSON.parse(saved), walls: 'broken' }))).undefined;
		expect(save()).equal(edited);
	});
});
