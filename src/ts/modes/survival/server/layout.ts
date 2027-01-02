import * as art from '../../../common/entities';
import { MapType, TileType } from '../../../common/interfaces';
import { rect } from '../../../common/rect';
import { setEntityName } from '../../../server/entityUtils';
import { createSignWithText } from '../../../server/sdk';
import { createServerMap, setTile } from '../../../server/serverMap';
import type { World } from '../../../server/world';
import { Defenses } from './defenses';
import { doorway, gates, store } from '../shared/messages';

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
		createSignWithText(16, 14, 'Zombie Survival', 'Try either practice sign. Invite friends or go solo. Ready starts three waves.'),
	]) world.addEntity(prop, map);
	return map;
}

export function makeArena(world: World, instance: string) {
	const map = createServerMap('cabin', MapType.Island, 8, 6, TileType.Water);
	map.instance = instance;
	map.spawnArea = rect(store.x - 2, store.y - 1, 4, 3);
	const city = art.modeEntities;
	const defenses = new Defenses(world, map);
	for (let y = 4; y < map.height - 4; y++) {
		for (let x = 5; x < map.width - 5; x++) {
			const d = Math.hypot((x - 31.5) * .73, y - 23.5) + Math.sin(x * 1.7 + y) * .35;
			if (d < 20) setTile(map, x, y, d < 17 ? TileType.Stone2 : d < 18.5 ? TileType.Grass : TileType.Sand);
		}
	}
	// The perimeter follows the cordon behind the parked vehicles. The rest of the island is scenery.
	for (let x = 19; x <= 44; x++) {
		for (const y of [18.5, 32.5]) world.addEntity(city.invisibleWall(x + .5, y), map);
	}
	for (let y = 19; y < 32; y++) {
		for (const x of [19.5, 44.5]) world.addEntity(city.invisibleWall(x, y + .5), map);
	}
	for (let x = 16; x <= 48; x += 4) {
		for (const y of [19, 23, 27, 31, 35]) {
			if (x > gates.west && x < gates.east && y <= 27) continue;
			world.addEntity(city.asphalt(x, y), map);
		}
		world.addEntity(city.curb(x, 29.5), map);
		world.addEntity(city.line(x, 31.75), map);
		if (x < gates.west || x > gates.east) world.addEntity(city.curb(x, 21), map);
	}
	for (let x = gates.west; x < gates.east; x++) {
		defenses.wall(x, store.top, TileType.WallH);
		defenses.wall(x, store.bottom, TileType.WallH);
		for (let y = store.top; y < store.bottom; y++) setTile(map, x, y, TileType.Tile);
	}
	for (const x of Object.values(gates)) {
		for (let y = store.top; y < store.bottom; y++) {
			if (doorway.includes(y)) {
				setTile(map, x - 1, y, TileType.Stone);
				setTile(map, x, y, TileType.Stone);
			} else defenses.wall(x, y, TileType.WallV);
		}
	}
	for (const x of [28, 32, 36]) {
		for (const y of [20, 22, 24, 26, 28]) world.addEntity(city.tiles(x, y), map);
	}
	const crate = world.addEntity(art.box(store.x, store.y - 2), map);
	setEntityName(crate, 'Supplies');
	for (const prop of [
		city.tower(16, 17), city.hotel(21, 17.6), city.tower(26, 16.4), city.hotel(31, 16.4),
		city.tower(36, 16), city.hotel(41, 17.4), city.tower(46, 18),
		city.hotel(14.5, 25), city.tower(15.5, 32.5), city.tower(49, 26), city.hotel(49, 32.75),
		city.tower(26, 41), city.hotel(31, 41), city.tower(36, 41),
		city.marketWest(28, 19.25), city.marketSign(32, 19.25), city.marketEast(36, 19.25),
		city.tunnelWest(20, 26), city.tunnelEast(44, 26),
		city.sedan(22, 20.75), city.van(42, 20.8), city.sedan(42.4, 31.4), city.van(23, 34),
		city.light(24.8, 20.75), city.light(39.2, 29.5), city.light(17.2, 31), city.light(47, 21),
		city.barrier(21.3, 29.4), city.barrier(42.6, 28.5), city.barrier(19, 27), city.barrier(45, 28),
		city.barrier(27, 32.7), city.barrier(29.3, 32.7), city.barrier(34.5, 32.7), city.barrier(37, 32.7),
		city.litter(28, 21.25), city.litter(35.3, 26.4), city.litter(30, 28), city.litter(23.8, 25.8),
		city.litter(40, 22), city.litter(38, 30.25), city.litter(42.9, 29.7), city.litter(22, 30),
		city.register(27.75, 20.9), art.crate1B(36.8, 20.5), art.crate3A(35.8, 20.5),
		art.lanternOn(31.1, 21.9), art.lanternOn(32.9, 21.9), art.lanternOn(37.25, 27.6),
		art.barrel(27, 27.8), art.crate3A(36.5, 27.75), art.plank1(30, 28.25), art.plankShort2(29.5, 27.75),
		art.plank3(35.25, 26.5), art.plankShort3(35.5, 26), art.leaves3(24, 21.8), art.leaves2(40, 26.2),
		art.tree3(18, 19.25), art.tree3(46, 29), art.tree3(19, 34), art.tree3(44, 35),
		art.rock(18.5, 28), art.rock2(19.2, 28.6), art.rock3(45.7, 27.3),
		art.torchOn(25.4, 22.8), art.torchOn(38.6, 22.8),
	]) world.addEntity(prop, map);
	return { map, defenses, crate };
}
