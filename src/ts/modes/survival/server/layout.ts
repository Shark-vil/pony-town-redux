import { floorId } from '../../../common/buildMaterials';
import * as art from '../../../common/entities';
import { MapType, TileType } from '../../../common/interfaces';
import { rect } from '../../../common/rect';
import { setEntityName } from '../../../server/entityUtils';
import { createSignWithText } from '../../../server/sdk';
import { createServerMap, setTile } from '../../../server/serverMap';
import type { ServerMap } from '../../../server/serverInterfaces';
import type { World } from '../../../server/world';
import { Defenses } from './defenses';
import { cordon, store } from '../shared/district';
import { approaches } from './routes';

function island(world: World, id: string) {
	const map = createServerMap(id, MapType.Island, 4, 4, TileType.Water);
	for (let y = 2; y < 30; y++) {
		for (let x = 2; x < 30; x++) {
			const d = Math.hypot(x - 15.5, (y - 15.5) * 1.08) + Math.sin(x + y * .5) * .55;
			if (d < 14) setTile(map, x, y, d < 12.5 ? TileType.Grass : TileType.Sand);
		}
	}
	for (const prop of [
		...art.pine(8, 10, 0), art.pine2(6, 12), ...art.pine(21, 7, 0), art.pine2(23, 8), art.tree3(25, 12),
		art.rock(8, 11), art.rock2(8.7, 11.5), art.rock(24.5, 12), art.rock3(24, 12.5),
		art.cloverPatch4(11, 9.5), art.flowerPatch3(21, 9), art.tree3(7, 22), art.rock(24, 22),
		art.flowerPatch5(9, 21), ...art.pine(24, 24.5, 0), art.pine2(10, 25), art.rock2(11, 25),
	]) world.addEntity(prop, map);
	return map;
}

export function makeLobby(world: World) {
	const map = island(world, 'survival');
	map.spawnArea = rect(14, 16, 4, 2);
	for (let y = 13; y < 27; y++) {
		const width = y < 19 ? 4 : 1;
		for (let x = 16 - width; x < 16 + width; x++) {
			setTile(map, x, y, y < 15 ? TileType.Wood : TileType.Dirt);
		}
	}
	for (const prop of [
		...art.pine(12, 12, 0), art.pine2(14, 11), ...art.pine(19.5, 12, 0), art.tree3(21, 13),
		art.crate1A(12.5, 14), art.crate3A(13.5, 14.5), art.lanternOn(12, 14.5),
		art.torchOn(14.5, 14), art.torchOn(17.5, 14), art.barrel(19, 14), art.barrel(19.7, 14.5),
		art.bench1(11, 17), art.bench1(21, 17), art.flowerPatch3(12, 18), art.rock2(21, 19),
		art.woodenFencePole1(14, 19), art.woodenFenceBeamH1(13.5, 19), art.woodenFencePole2(13, 19),
		art.woodenFencePole1(18, 19), art.woodenFenceBeamH1(18.5, 19), art.woodenFencePole2(19, 19),
		createSignWithText(16, 14, 'Zombie Survival', 'Try either practice sign. Invite friends or go solo. Ready starts seven waves.'),
	]) world.addEntity(prop, map);
	return map;
}

const city = art.modeEntities;
// Low scenery inside the cordon must never let a flyer hover where ground attacks cannot reach.
const decoration = { editor: { collision: 'pass', range: 1 } } as const;
const solidProp = { editor: { collision: 'sprite', range: 1 } } as const;

function district(world: World, map: ServerMap) {
	const pavement = floorId(TileType.Stone2, 0), road = TileType.Stone;
	for (let y = 1; y < 47; y++) {
		for (let x = 1; x < 63; x++) {
			// A strip of canal runs beside the western street and under the tram crossings.
			const bridge = y >= 12 && y <= 15 || y >= 33 && y <= 36;
			if (x >= 9 && x <= 12 && !bridge) continue;
			const street = y >= 11 && y <= 14 || y >= 33 && y <= 36 ||
				x >= 15 && x <= 19 || x >= 44 && x <= 48 || x >= 20 && x < 44 && y >= 23 && y <= 24;
			const alley = x >= 55 && x <= 57 || x >= 4 && x <= 5 || y === 6 || y === 43;
			setTile(map, x, y, street || alley ? road : pavement);
		}
	}
	for (const [cx, cy, radius] of [[22, 18, 2], [40, 16, 2], [19, 31, 2], [45, 28, 1],
		[13, 19, 2], [41, 37, 2], [35, 9, 2], [13, 27, 1], [51, 22, 2], [27, 37, 1],
		[4, 9, 2], [8, 29, 2], [6, 21, 2], [6, 41, 2], [56, 32, 2], [59, 15, 2], [59, 25, 2],
		[26, 6, 2], [41, 8, 1], [49, 5, 2], [44, 42, 2], [16, 40, 2]]) {
		for (let y = -radius; y <= radius; y++) {
			for (let x = -radius; x <= radius; x++) {
				if (x * x + y * y <= radius * radius && (cx + x >= 13 || cx + x < 9)) setTile(map, cx + x, cy + y, TileType.Grass);
			}
		}
	}

	// Border tiles stop walkers and flyers. Shots and the four inbound lanes cross them freely.
	for (const y of [cordon.top - .5, cordon.bottom + .5]) {
		for (let x = cordon.left - 1; x <= cordon.right; x++) world.addEntity(city.cordon(x + .5, y), map);
	}
	for (const x of [cordon.left - .5, cordon.right + .5]) {
		for (let y = cordon.top; y < cordon.bottom; y++) world.addEntity(city.cordon(x, y + .5), map);
	}
	for (const [, [x, y]] of Object.values(approaches)) {
		world.addEntity(city.passage(x, y), map);
		world.addEntity((x < store.x ? city.tunnelWest : city.tunnelEast)(x, y), map);
	}

	// Leave the two track breaks open. The old tram and its replacement cart were abandoned here.
	for (let x = 8; x < 53; x++) {
		if (x === 27 || x === 41) world.addEntity(city.railBreak(x + 1, 35), map);
		else if (x !== 28 && x !== 42) world.addEntity(art.mineRailsH(x + .5, 35), map);
	}
	for (const x of [9.5, 11.5]) {
		for (const y of [12, 16, 33, 37]) world.addEntity(art.stoneWallFull(x, y), map);
	}
	for (const prop of [
		city.ruin(15.15, 9.6), city.grocer(20.3, 10.1), city.apothecary(25.55, 9.55), city.clock(31, 10.25),
		city.ruin(37.8, 10.4), city.apothecary(43, 8.25), city.grocer(51.5, 12.4),
		city.ruin(52.4, 19.8), city.memorial(51.45, 24.9), city.apothecary(52.65, 31.4),
		city.apothecary(20.3, 41.6), city.ruin(26, 41), city.grocer(31, 42), city.apothecary(36.8, 42.6),
		city.ruin(42.4, 42.6), city.grocer(48.5, 42), city.apothecary(53.75, 43),
		city.grocer(5.5, 10.45), city.ruin(4.3, 18.5), city.apothecary(5.45, 28.5), city.ruin(4.85, 39.4),
		city.ruin(59.3, 11), city.apothecary(59.45, 21.3), city.grocer(59.65, 31), city.ruin(59.25, 39.4),
		art.tree2(52.55, 22.65), art.largeLeafedBush1(50.5, 23.45), art.flowerPatch3(51.25, 22.9),
		art.bench1(53.75, 24.65), city.streetlamp(50, 25.35), art.leaves2(51.4, 25.15),
		art.tree1(6, 21.65), art.tree2(8, 30.75), art.tree2(57.7, 16.5), art.tree1(60, 26.65),
		art.tree1(28, 6), art.tree2(40, 8.5), art.tree3(57.1, 32.6), art.tree3(42.3, 41),
		art.waterRock4(10, 25), art.waterRock7(12, 19.1), art.waterRock2(10.65, 25.2), art.waterRock8(11.9, 31.3),
		art.largeLeafedBush2(7.5, 29.8), art.largeLeafedBush3(59.15, 27.1), art.largeLeafedBush1(6, 21.7),
		art.bench1(6.7, 22.7), art.rock(8, 30.6), art.rock3(6, 41), art.leaves2(57.55, 17.25),
		city.cart(56.9, 30.35), city.parapet(6.95, 18.8), city.parapet(57.5, 21.35),
		city.tram(21.3, 34.6), city.cart(37.6, 32.6), city.poster(40, 15.65),
		city.poster(20.7, 27.9), city.cart(24.6, 13.7), city.tram(51.5, 15.75),
		city.streetlamp(22, 21.3), city.streetlamp(42, 26.85), city.streetlamp(30, 16),
		city.streetlamp(34, 32.7), city.streetlamp(14, 25.6), city.streetlamp(44.6, 36.65),
		city.streetlamp(44.6, 21.95), city.streetlamp(19.25, 25.95), city.streetlamp(45, 28.85),
		city.streetlamp(7.65, 16.55), city.streetlamp(54.65, 34.05), city.streetlamp(6.75, 37.6),
		city.streetlamp(16.95, 19.75), city.streetlamp(24.4, 36.5), city.streetlamp(21.3, 30.75), city.streetlamp(39, 10.8),
		city.sandbags(22.5, 22.45), city.sandbags(41.55, 25.75), city.sandbags(34.85, 15.85),
		city.sandbags(30.1, 31.4), city.sandbags(39.8, 36.8),
		city.parapet(14.1, 20.25), city.parapet(14.1, 21), city.parapet(23.3, 16.75),
		city.parapet(36.8, 15.45), city.parapet(42.4, 20.35), city.parapet(23.65, 32.2),
		city.parapet(24.5, 36.8), city.parapet(43.65, 30), city.parapet(41.65, 30),
		art.tree3(21.15, 17.45), art.largeLeafedBush1(22.3, 18.2, decoration), art.largeLeafedBush4(41.25, 16.75, decoration),
		art.largeLeafedBush3(14.1, 27.25), art.tree3(19.15, 31.8), art.largeLeafedBush2(41.55, 37.3),
		art.tree3(36, 10.6), art.largeLeafedBush1(44, 28.5), art.flowerPatch3(21.6, 18.45),
		art.flowerPatch5(20, 32.4), art.leaves3(23, 20.25), art.leaves2(43, 26.1), art.leaves1(40, 17.5),
		art.bench1(26, 15.9), art.rock(19, 31.8), art.rock2(21.6, 19.7, decoration),
		art.plank1(28.1, 34.65), art.plankShort2(27.5, 35.4), art.plankShort3(41.2, 35.6),
		art.crate1A(41.9, 19.8), art.crate3A(42.8, 18.9), art.barrel(20.35, 27.2, solidProp),
	]) world.addEntity(prop, map);
	for (const [x, y] of [[17, 15], [25, 13], [19, 26], [42, 22], [28, 16], [25, 31.5],
		[38.5, 34.6], [48, 23], [35, 16], [23, 32], [26, 36], [45, 30], [20, 22.8], [41, 27.9]]) {
		world.addEntity(city.crack(x, y), map);
		world.addEntity(city.rubble(x + .65, y + .35), map);
	}
}

function shop(world: World, map: ServerMap, defenses: Defenses) {
	const { left, right, top, bottom } = store;
	for (let x = left; x < right; x++) {
		if (x !== store.x - 1 && x !== store.x) {
			defenses.wall(x, top, TileType.WallH);
			defenses.wall(x, bottom, TileType.WallH);
		}
		for (let y = top; y < bottom; y++) {
			const backRoom = x < 27 && y < 22 || x >= 37 && y >= 26;
			const aisle = x === 31 || x === 32 || y === 23 || y === 24;
			const worn = (x * 11 + y * 31 + x * y) % 17 === 0;
			setTile(map, x, y, backRoom ? TileType.Wood : floorId(TileType.Tile, aisle || worn ? 0 : 6));
		}
	}
	for (let y = top; y < bottom; y++) {
		if (y !== store.y - 1 && y !== store.y) {
			defenses.wall(left, y, TileType.WallV);
			defenses.wall(right, y, TileType.WallV);
		}
	}
	for (const x of [24, 25]) defenses.wall(x, 22, TileType.WallH);
	for (const x of [38, 39]) defenses.wall(x, 26, TileType.WallH);
	for (const y of [18, 19, 20]) defenses.wall(27, y, TileType.WallV);
	for (const y of [27, 28, 29]) defenses.wall(37, y, TileType.WallV);

	// Keep the centre lines clear all the way to each door, including past the supply chest.
	const crate = world.addEntity(art.box(33.65, 22.25), map);
	setEntityName(crate, 'Supplies');
	for (const prop of [
		art.window1(29.7, top + .17), art.window1(37.9, top + .17),
		art.lanternOnWall(27.8, top + .2), art.lanternOnWall(34.1, top + .2), city.shopSign(35.9, top + .23),
		art.bookshelf(25.55, 19.55), art.barrel(24.6, 21.45, solidProp), art.broom(26.65, 20.5),
		city.shelf(29.4, 19.35), city.shelf(35.5, 19.35), art.crate1A(39.1, 19.6),
		art.crate3A(38, 19.85), art.crate3A(39.3, 20.25), art.leaves2(37.35, 20.4),
		city.shelf(29.35, 21.9), city.shelf(36.55, 21.9), city.till(38.45, 22.1),
		city.rug(33.75, 22.15), art.lanternOn(34.52, 22.25, decoration),
		city.bin(28, 27.3), city.bin(30.05, 27.3), city.bin(34.2, 27.3), city.bin(36.25, 27.3),
		art.table3(25.8, 27.1), art.lanternOnTable(25.8, 27.15), art.crate1B(25.15, 28.75),
		art.barrel(26.35, 28.7, solidProp), city.till(38.6, 27.65), art.toolboxFull(38.8, 29.4, solidProp),
		art.lanternOn(37.7, 28.6, decoration), art.lanternOn(30.55, 29.45, decoration), art.lanternOn(25, 22.6, decoration),
		art.plank3(34.6, 29.15), art.plankShort2(35.4, 28.55), art.leaves3(27.65, 25.7), art.leaves2(38.45, 25.4),
		art.leaves2(31.3, 19.4), art.leaves1(30.5, 28.35), art.plankShort2(38.8, 25.45),
		city.crack(25.15, 23.85), city.crack(36.4, 28.85), city.crack(37.15, 19.6),
		city.rubble(24.5, 25.4), city.rubble(39.4, 22.5),
	]) world.addEntity(prop, map);
	return crate;
}

export function makeArena(world: World, instance: string) {
	const map = createServerMap('cabin', MapType.Island, 8, 6, TileType.Water);
	map.instance = instance;
	map.spawnArea = rect(store.x - 2, store.y - 1, 4, 3);
	const defenses = new Defenses(world, map);
	district(world, map);
	const crate = shop(world, map, defenses);
	return { map, defenses, crate };
}
