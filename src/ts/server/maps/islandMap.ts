import * as fs from 'fs';
import { sample } from 'lodash';
import * as entities from '../../common/entities';
import { dockBuilder } from '../editorDocks';
import { addEditorScenery } from '../editorScenery';
import { pathTo } from '../paths';
import { ServerMap, MapUsage, ServerEntity } from '../serverInterfaces';
import { World, goToMap } from '../world';
import {
	addSpawnPointIndicators, generateTileIndicesAndColliders, removePonies, worldForTemplates, createBunny
} from '../mapUtils';
import { lockTiles, createServerMap, copyMapTiles, deserializeMap, refreshBuilding, refreshIslandScenery, MapData, saveMap } from '../serverMap';
import { TileType, MapType, Season, MapFlags, EntityState } from '../../common/interfaces';
import { rect } from '../../common/rect';
import { boopLight, createSignWithText, createWoodenFenceMaker, createBoxOfLanterns } from '../controllerUtils';
import { setEntityName } from '../entityUtils';
import { holdItem, useToyStash } from '../playerUtils';
import { tileWidth, tileHeight } from '../../common/constants';
import { TorchController, UpdateController, WallController } from '../controllers';
import { resetRegionUpdates } from '../serverRegion';
import { point } from '../../common/utils';

const islandMapData = JSON.parse(fs.readFileSync(pathTo('src', 'maps', 'island.json'), 'utf8'));

export let defaultIslandSave: MapData | undefined;
let islandMapTemplate: ServerMap | undefined;

export function createIslandMap(world: World, instanced: boolean, template = false): ServerMap {
	if (!template && !islandMapTemplate) {
		islandMapTemplate = createIslandMap(worldForTemplates, false, true);
	}

	// Editable instances need their own colliders, locks and tile indices.
	const map = createServerMap('island', MapType.Island, 7, 7, TileType.Water, instanced ? MapUsage.Party : MapUsage.Public);
	if (instanced) {
		map.flags |= MapFlags.EditableEntities | MapFlags.EditableTiles | MapFlags.EditableWalls;
		map.editableEntityLimit = 600;
		map.editableArea = rect(10, 10, 29, 26);
		lockTiles(map, 26, 22, 3, 4); // Door trigger and return spawn.
		map.islandScenery = { groups: new Map(), removed: new Set() };
		map.controllers.push(new WallController(world, map, entities.woodenWalls));
	}
	map.spawnArea = rect(43.4, 20, 3.3, 2.5);
	map.spawns.set('house', rect(27, 24, 2, 2));

	if (islandMapTemplate) {
		copyMapTiles(map, islandMapTemplate);
	} else {
		deserializeMap(map, islandMapData);
	}

	const goto = instanced ? 'house' : 'public-house';
	const add = (entity: ServerEntity) => world.addEntity(entity, map);
	const addEntities = (entities: ServerEntity[]) => entities.map(add);
	const addSceneryGroup = (group: ServerEntity[], season?: Season) => {
		const scenery = map.islandScenery;
		if (!scenery) {
			if (!season || season === world.season || (season === Season.Summer && world.season === Season.Spring)) addEntities(group);
			return;
		}
		// Fence posts share anchors with vertical beams and their visual variants are randomized.
		const { x, y } = group[0];
		const family = entities.getEntityTypeName(group[0].type).replace(/\d+$/, '');
		const key = family + ':' + x + ',' + y + (season ? ',' + season : '');
		if (scenery.groups.has(key)) throw new Error('Duplicate island scenery at ' + key);
		for (const entity of group) {
			entity.islandSceneryKey = key;
			entity.state |= EntityState.Editable;
		}
		scenery.groups.set(key, { entities: group, season });
	};
	const addScenery = (entity: ServerEntity) => {
		addSceneryGroup([entity]);
		return entity;
	};

	const house: ServerEntity = entities.house(28, 23);
	const door: ServerEntity = entities.triggerHouseDoor(27.40, 22.87);
	house.interact = door.trigger = (_, client) => goToMap(world, client, goto);
	addSceneryGroup([house, door]);

	addScenery(createBoxOfLanterns(25.5, 25.5));

	const boxOfFruits = addScenery(entities.boxFruits(20.72, 20.88));
	setEntityName(boxOfFruits, 'Box of fruits');

	const giftPile = addScenery(entities.giftPileInteractive(37.66, 18.21));
	giftPile.interact = (_, client) => useToyStash(client);
	setEntityName(giftPile, 'Toy stash');

	const types = entities.stashEntities.map(e => e.type);

	const itemSign = addScenery(entities.signQuest(24.41, 25.00));
	itemSign.interact = (_, client) => {
		const index = types.indexOf(client.pony.options!.hold || 0);
		holdItem(client.pony, types[(index + 1) % types.length]);
	};
	setEntityName(itemSign, 'Item stash');

	const addTorch = (x: number, y: number) => addScenery(entities.torch(x, y)).boop = boopLight;

	addTorch(25.00, 24.00);
	addTorch(39.69, 18.38);
	addTorch(39.66, 21.67);
	addTorch(23.34, 38.46);
	addTorch(28.16, 31.79);
	addTorch(29.13, 38.17);
	addTorch(30.84, 29.42);
	addTorch(29.69, 25.00);
	addTorch(20.00, 27.88);
	addTorch(22.63, 30.54);
	addTorch(19.22, 32.08);
	addTorch(25.50, 26.79);
	addTorch(15.94, 26.42);
	addTorch(15.88, 29.75);

	// pier
	map.woodenDecks = [rect(40, 18, 8, 4), rect(44, 22, 4, 2), rect(27, 40, 1, 2)];

	const px = 1 / tileWidth;
	const plankWidth = 78 / tileWidth;
	const plankHeight = 12 / tileHeight;
	const plankOffsets = [0, -1, 0, -2, -1, -1, 0, -2, -1, 0].map(x => x / tileWidth);

	const pier = dockBuilder(add);
	entities.fullBoat(45.06, 24).forEach(pier.place);
	pier.place(entities.pierLeg(41.31, 20.54));
	pier.place(entities.pierLeg(43.00, 22.58));
	pier.place(entities.pierLeg(44.84, 22.58));
	pier.place(entities.pierLeg(46.65, 22.58));
	addEditorScenery(world, map, 'pier-barrel', entities.barrel(46.83, 23.35));
	pier.place(entities.lanternOn(46.19, 23.38));
	pier.place(entities.lanternOn(42.63, 21.42));
	pier.place(entities.lanternOn(47.00, 18.96));
	pier.place(entities.triggerBoat(45.5, 24.8)).trigger = (_, client) => goToMap(world, client, 'main', 'harbor');
	pier.place(createSignWithText(43, 23.5, 'Return to land', `Hop on the boat to return to the mainland`));

	for (let y = 0; y < 10; y++) {
		const minX = y < 5 ? 0 : 1;
		const maxX = (y % 2) ? 4 : 3;
		const baseX = 40 + ((y % 2) ? 0 : (plankWidth / 2)) + plankOffsets[y];
		const baseY = 19 - (9 / tileHeight);

		for (let x = minX; x < maxX; x++) {
			if ((x === minX && (y % 2)) || (x === (maxX - 1) && (y % 2))) {
				const ox = x === minX ? (18 / tileWidth) : (-18 / tileWidth);
				const plank = sample(entities.planksShort)!;
				pier.place(plank(baseX + ox + x * plankWidth, baseY + y * plankHeight));
			} else {
				const plank = sample(entities.planks)!;
				pier.place(plank(baseX + x * plankWidth, baseY + y * plankHeight));
			}
		}
	}

	pier.place(entities.plankShadow(41.31, 20.58));
	pier.place(entities.plankShadowShort(43.03, 21.08));
	pier.place(entities.plankShadowShort(43, 21.08 + plankHeight * 2));

	const baseY = 18.58;
	const baseX = 46.71;
	pier.place(entities.plankShadowShort(baseX, baseY));
	pier.place(entities.plankShadowShort(baseX + 2 * px, baseY + plankHeight));
	pier.place(entities.plankShadowShort(baseX, baseY + plankHeight * 2));
	pier.place(entities.plankShadowShort(baseX + 1 * px, baseY + plankHeight * 3));
	pier.place(entities.plankShadowShort(baseX - 1 * px, baseY + plankHeight * 4));
	pier.place(entities.plankShadowShort(baseX + 2 * px, baseY + plankHeight * 5));
	pier.place(entities.plankShadowShort(baseX, baseY + plankHeight * 6));
	pier.place(entities.plankShadowShort(baseX + 1 * px, baseY + plankHeight * 7));
	pier.place(entities.plankShadowShort(baseX - 1 * px, baseY + plankHeight * 8));
	pier.place(entities.plankShadowShort(baseX + 3 * px, baseY + plankHeight * 9));

	pier.place(entities.collider3x1(40, 18));
	pier.place(entities.collider3x1(43, 18));
	pier.place(entities.collider2x1(46, 18));
	pier.place(entities.collider1x3(47, 19));
	pier.place(entities.collider1x3(47, 22));

	pier.place(entities.collider3x1(40, 21));
	pier.place(entities.collider1x3(42, 22));
	pier.place(entities.collider1x1(43, 24));
	pier.place(entities.collider3x1(42, 25));
	pier.place(entities.collider3x1(45, 25));
	pier.place(entities.collider1x3(47.6, 23));
	pier.place(entities.collider1x3(41.5, 22));

	pier.register(map, 'return-pier', rect(40, 18, 9, 8), map.woodenDecks.slice(0, 2),
		{ route: 'Town', spawn: '', barrel: 'pier-barrel' });

	// lone boat

	const skiff = dockBuilder(add);
	entities.fullBoat(27.12, 42, false).forEach(skiff.place);
	skiff.place(entities.plankShort3(27.43, 39.67));
	skiff.place(entities.plankShort3(27.46, 40.21));
	skiff.place(entities.plankShort3(27.43, 40.75));
	skiff.place(entities.plankShort3(27.46, 41.21));
	skiff.place(entities.pierLeg(27.96, 40.88));
	skiff.place(entities.pierLeg(27.02, 40.79));
	skiff.place(entities.plankShadowShort(27.5, 39.67));
	skiff.place(entities.plankShadowShort(27.5 + 1 * px, 39.67 + plankHeight));
	skiff.place(entities.plankShadowShort(27.5, 39.67 + plankHeight * 2));
	skiff.place(entities.plankShadowShort(27.5 + 1 * px, 39.67 + plankHeight * 3));
	skiff.place(entities.lanternOn(28.77, 42.27));

	skiff.place(entities.collider3x1(24, 41));
	skiff.place(entities.collider2x1(24, 42));
	skiff.place(entities.collider1x2(26, 40));
	skiff.place(entities.collider1x2(28, 40));
	skiff.place(entities.collider2x1(28, 41));
	skiff.place(entities.collider3x1(24, 43));
	skiff.place(entities.collider3x1(27, 43));
	skiff.place(entities.collider1x1(29, 42));
	skiff.place(entities.collider1x3(29.7, 41));
	skiff.place(entities.collider1x3(23.5, 41));

	skiff.register(map, 'lone-boat', rect(23, 39, 8, 5), map.woodenDecks.slice(2));

	const addWoodenFence = createWoodenFenceMaker(world, map, addScenery);

	addWoodenFence(20, 20, 4);
	addWoodenFence(20, 20, 4, false, true);
	addWoodenFence(24, 20, 4, false, true);
	addWoodenFence(20, 24, 1, true, true);
	addWoodenFence(23, 24, 1, true, false, true);

	addSceneryGroup(entities.tree(22.41, 18.21, 0));
	addSceneryGroup(entities.tree(30.44, 23.46, 1 + 4));
	addSceneryGroup(entities.tree5(34.53, 27.04, 0));
	addSceneryGroup(entities.tree5(19.28, 21.75, 1));
	addScenery(entities.pumpkin(23.22, 20.58));
	addScenery(entities.pumpkin(20.53, 22.29));
	addScenery(entities.pumpkin(20.91, 23.08));
	addScenery(entities.largeLeafedBush2(35.03, 26.71));
	addScenery(entities.largeLeafedBush4(34.13, 27.54));
	addScenery(entities.largeLeafedBush2(20.34, 24.42));
	addScenery(entities.largeLeafedBush3(19.72, 24.04));
	addScenery(entities.largeLeafedBush3(23.03, 38.67));
	addScenery(entities.largeLeafedBush4(23.72, 38.04));
	addScenery(entities.barrel(39.53, 18.96));
	addScenery(entities.barrel(38.78, 18.38));
	addScenery(entities.barrel(38.47, 19.21));
	addScenery(entities.barrel(24.63, 23.50));
	addScenery(entities.treeStump1(20.25, 36.46));
	addScenery(entities.lanternOn(20.75, 37.00));
	addScenery(entities.lanternOn(36.06, 34.25));
	addScenery(entities.lanternOn(37.63, 36.83));
	addScenery(entities.lanternOn(37.84, 26.94));

	addScenery(entities.waterRock1(22.63, 41.83));
	addScenery(entities.waterRock1(28.56, 13.75));
	addScenery(entities.waterRock1(16.25, 20.88));
	addScenery(entities.waterRock1(40.62, 29.62));
	addScenery(entities.waterRock1(40.63, 17.96));
	addScenery(entities.waterRock2(40.22, 17.50));
	addScenery(entities.waterRock2(20.34, 15.75));
	addScenery(entities.waterRock2(15.41, 34.13));
	addScenery(entities.waterRock2(36.50, 40.63));
	addScenery(entities.waterRock3(36.13, 40.96));
	addScenery(entities.waterRock3(41.63, 34.38));
	addScenery(entities.waterRock3(15.16, 34.67));
	addScenery(entities.waterRock3(20.88, 15.50));
	addScenery(entities.waterRock4(36.56, 41.13));
	addScenery(entities.waterRock4(40.72, 17.29));
	addScenery(entities.waterRock4(28.22, 13.25));
	addScenery(entities.waterRock5(28.66, 13.17));
	addScenery(entities.waterRock5(16.84, 20.42));
	addScenery(entities.waterRock5(14.44, 30.50));
	addScenery(entities.waterRock5(23.13, 41.88));
	addScenery(entities.waterRock5(30.44, 39.71));
	addScenery(entities.waterRock5(41.84, 34.83));
	addScenery(entities.waterRock5(36.63, 14.75));
	addScenery(entities.waterRock6(36.25, 14.54));
	addScenery(entities.waterRock6(14.84, 34.29));
	addScenery(entities.waterRock6(40.44, 38.71));
	addScenery(entities.waterRock7(42.13, 34.42));
	addScenery(entities.waterRock7(20.34, 15.25));
	addScenery(entities.waterRock7(28.78, 40.79));
	addScenery(entities.waterRock7(22.66, 42.08));
	addScenery(entities.waterRock8(22.25, 41.92));
	addScenery(entities.waterRock8(14.13, 30.79));
	addScenery(entities.waterRock8(16.28, 20.21));
	addScenery(entities.waterRock8(42.19, 34.79));
	addScenery(entities.waterRock9(36.78, 14.29));
	addScenery(entities.waterRock9(13.97, 30.33));
	addScenery(entities.waterRock10(14.50, 25.83));
	addScenery(entities.waterRock10(18.88, 40.75));
	addScenery(entities.waterRock11(25.37, 13.75));
	addScenery(entities.waterRock11(18.44, 40.58));
	addScenery(entities.waterRock11(15.41, 24.33));
	addScenery(entities.waterRock4(15.13, 23.96));
	addScenery(entities.waterRock11(35.38, 31.08));
	addScenery(entities.waterRock8(35.09, 30.71));
	addScenery(entities.waterRock3(34.03, 29.79));
	addScenery(entities.waterRock4(34.31, 29.67));
	addScenery(entities.waterRock4(24.50, 35.92));
	addScenery(entities.waterRock3(33.44, 38.21));
	addScenery(entities.waterRock4(33.16, 37.92));
	addScenery(entities.waterRock1(25.50, 17.79));
	addScenery(entities.waterRock9(25.66, 18.13));
	addScenery(entities.waterRock4(25.97, 17.79));

	addScenery(entities.flower3Pickable(30.25, 24.92)).interact = (_, { pony }) => holdItem(pony, entities.flowerPick.type);

	addScenery(entities.bench1(37.78, 24.96));
	addSceneryGroup([entities.benchSeat(37.75, 28.29), entities.benchBack(37.75, 29.17)]);

	// small island bit
	addSceneryGroup(entities.tree(9.16, 16.50, 2 + 8));
	addScenery(entities.waterRock1(5.34, 23.71));
	addScenery(entities.waterRock1(13.28, 14.33));
	addScenery(entities.waterRock1(11.19, 24.83));
	addScenery(entities.waterRock3(10.94, 25.21));
	addScenery(entities.waterRock3(6.31, 18.92));
	addScenery(entities.waterRock3(13.59, 14.71));
	addScenery(entities.waterRock5(13.84, 14.17));
	addScenery(entities.waterRock4(11.38, 25.13));
	addScenery(entities.waterRock6(6.41, 15.92));
	addScenery(entities.waterRock8(5.16, 23.13));
	addScenery(entities.waterRock10(6.06, 16.33));
	addScenery(entities.waterRock11(14.66, 20.75));
	addScenery(entities.torch(9.31, 17.83));
	addScenery(entities.torch(9.44, 21.67));
	addScenery(entities.torch(12.75, 18.29));

	for (const flower of [
		entities.flowerPatch1(21.16, 26.04),
		entities.flowerPatch3(35.81, 34.75),
		entities.flowerPatch3(23.09, 32.29),
		entities.flowerPatch5(19.63, 33.04),
		entities.flowerPatch5(37.38, 26.42),
		entities.flowerPatch5(18.75, 26.38),
		entities.flowerPatch5(35.38, 33.88),
		entities.flowerPatch6(25.78, 31.04),
		entities.flowerPatch6(33.00, 33.79),
		entities.flowerPatch6(38.72, 26.00),
		entities.flowerPatch3(11.34, 19.33),
		entities.flowerPatch6(11.09, 17.79),
		entities.flowerPatch7(8.63, 21.67),
	]) addSceneryGroup([flower], Season.Summer);

	for (const leaf of [
		entities.leafpileStickRed(31.00, 22.75),
		entities.leaves5(18.41, 21.46),
		entities.leaves2(21.59, 18.17),
		entities.leaves2(23.56, 18.00),
		entities.leaves1(22.00, 17.21),
		entities.leaves1(22.47, 20.00),
		entities.leaves2(33.69, 25.42),
		entities.leaves1(33.47, 26.75),
		entities.leaves1(35.66, 27.08),
		entities.leaves3(30.31, 24.04),
		entities.leaves1(31.56, 23.00),
		entities.leaves1(29.47, 23.21),
		entities.leaves3(8.84, 17.04),
		entities.leaves2(8.91, 15.25),
		entities.leaves1(10.44, 16.46),
	]) addSceneryGroup([leaf], Season.Autumn);

	refreshIslandScenery(world, map);
	if (instanced) {
		let decoratedFor = map.state.environment && map.state.environment.season || world.season;
		map.controllers.push({ initialize() {}, update() {}, sparseUpdate() {
			const season = map.state.environment && map.state.environment.season || world.season;
			if (decoratedFor === season) return;
			decoratedFor = season;
			refreshIslandScenery(world, map);
			refreshBuilding(map);
		} });
	}

	addEntities(createBunny([
		point(22.19, 27.25),
		point(19.75, 26.13),
		point(18.44, 29.04),
		point(20.41, 31.42),
		point(19.94, 33.04),
		point(22.88, 33.67),
		point(24.91, 31.25),
		point(26.09, 32.50),
		point(26.34, 34.83),
		point(32.50, 35.46),
		point(34.03, 34.67),
		point(36.06, 36.50),
		point(36.47, 35.33),
		point(36.22, 34.63),
		point(33.63, 34.83),
		point(31.88, 33.25),
		point(32.00, 28.46),
		point(33.22, 25.75),
		point(35.09, 24.75),
		point(36.13, 25.67),
		point(36.72, 27.38),
		point(38.31, 27.42),
		point(38.63, 26.54),
		point(37.31, 26.63),
		point(36.06, 26.42),
		point(35.34, 24.29),
		point(33.13, 25.83),
		point(30.06, 25.13),
		point(26.50, 26.38),
		point(24.66, 28.25),
		point(22.25, 28.50),
		point(20.97, 27.00),
		point(19.13, 27.13),
		point(20.69, 29.25),
		point(22.34, 29.42),
		point(21.53, 31.46),
		point(23.50, 31.54),
		point(23.81, 29.71),
	]));

	map.controllers.push(new TorchController(world, map));
	map.controllers.push(new UpdateController(map));

	if (DEVELOPMENT) {
		addSpawnPointIndicators(world, map);
	}

	if (!islandMapTemplate) {
		generateTileIndicesAndColliders(map);
	}

	if (instanced && !defaultIslandSave)
		defaultIslandSave = saveMap(map, { saveTiles: true, saveWalls: true, saveEntities: true, saveOnlyEditableEntities: true });
	refreshBuilding(map);
	return map;
}

export function resetIslandMap(map: ServerMap) {
	copyMapTiles(map, islandMapTemplate!);

	for (const region of map.regions) {
		region.clients = [];
		removePonies(region.entities);
		removePonies(region.movables);
		resetRegionUpdates(region);
	}
}
