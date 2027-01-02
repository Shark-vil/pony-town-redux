import * as art from '../../../common/entities';
import { MapType, TileType } from '../../../common/interfaces';
import { rect } from '../../../common/rect';
import { setEntityName } from '../../../server/entityUtils';
import { createSignWithText } from '../../../server/sdk';
import { createServerMap, setTile } from '../../../server/serverMap';
import type { World } from '../../../server/world';
import { Defenses } from './defenses';
import { gates } from '../shared/messages';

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
	const map = island(world, 'cabin');
	map.instance = instance;
	map.spawnArea = rect(14, 15, 4, 3);
	const defenses = new Defenses(world, map);
	for (let x = 10; x < 22; x++) {
		defenses.wall(x, 11, TileType.WallH);
		defenses.wall(x, 21, TileType.WallH);
		for (let y = 11; y < 21; y++) setTile(map, x, y, TileType.Wood);
	}
	for (const x of Object.values(gates)) {
		for (let y = 11; y < 21; y++) {
			if (y === 15 || y === 16) {
				setTile(map, x - 1, y, TileType.Stone);
				setTile(map, x, y, TileType.Stone);
			} else {
				defenses.wall(x, y, TileType.WallV);
			}
		}
	}
	const crate = world.addEntity(art.box(16, 14), map);
	setEntityName(crate, 'Supplies');
	for (const prop of [
		art.window1(12, 11.17), art.window1(20, 11.17), art.lanternOnWall(16, 11.17),
		art.leaves3(12.5, 15.5), art.leaves2(20.5, 16.5), art.leaves1(13, 19.5),
		art.plank1(14, 20.25), art.plankShort2(13.5, 19.75), art.plankShort1(17, 12.5),
		art.plank3(19.25, 18.5), art.plankShort3(19.5, 18), art.rock3(19, 19.5),
		art.lanternOn(15.1, 13.9), art.lanternOn(16.9, 13.9),
		art.table1(11.5, 12.5), art.crate1B(20.8, 12.5), art.crate3A(19.8, 12.5),
		art.barrel(11, 19.8), art.rock2(11.8, 19.8), art.rock3(12.2, 20.25),
		art.crate3A(20.5, 19.75), art.lanternOn(21.3, 19.75),
		art.torchOn(9.4, 14.8), art.torchOn(22.6, 14.8),
		// Keep the approach to both barricades clear even when defenders hug the south wall.
		art.rock(9, 19.5), art.rock2(9.4, 19.8), art.rock(23, 19.5),
	]) world.addEntity(prop, map);
	return { map, defenses, crate };
}
