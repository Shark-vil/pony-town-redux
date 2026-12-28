import { readFileSync } from 'fs';
import { performance } from 'perf_hooks';
import * as ctrl from './controllers';
import { World, goToMap } from './world';
import { create } from './reporter';
import { logger } from './logger';
import { SERVER_FPS } from '../common/constants';
import { ServerConfig } from '../common/adminInterfaces';
import { timingReset, timingStart, timingEnd } from './timing';
import { initializeTileHeightmaps } from '../common/terrain';
import {
	normalSpriteSheet, normalSpriteWidth, normalSpriteHeight, dirt_water_heightmap, dirt_ice_heightmap, dirt_stone_cave_height_map
} from '../generated/sprites';
import { pathTo } from './paths';
import { createMainMap } from './maps/mainMap';
import { createIslandMap } from './maps/islandMap';
import { createHouseMap } from './maps/houseMap';
import { createPaletteMap } from './maps/paletteMap';
import { createCaveMap } from './maps/caveMap';
import { createCustomMap } from './maps/customMap';
import { createSign } from './controllerUtils';
import { signQuestion } from '../common/entities';
import { createPerfRecording } from './perfRecording';
import { getWorldPerfStats } from './worldPerfStats';

export function start(world: World, server: ServerConfig, local: boolean) {
	const data = readFileSync(pathTo('src', 'ts', 'generated', 'pony.bin'));
	if (data.length !== normalSpriteWidth * normalSpriteHeight * 4) {
		throw new Error('Invalid pony.bin size. Run npm run build-sprites to regenerate the sprite sheet.');
	}

	normalSpriteSheet.data = {
		width: normalSpriteWidth,
		height: normalSpriteHeight,
		data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength),
	};

	initializeTileHeightmaps(normalSpriteSheet.data, dirt_water_heightmap, dirt_ice_heightmap, dirt_stone_cave_height_map);

	world.maps.push(createMainMap(world));
	world.maps.push(createCaveMap(world));

	// custom map
	if (DEVELOPMENT) { // remove `if` when you're ready to publish your map
		// place sign that will teleport the player to your custom map
		world.addEntity(createSign(
			75, 69, 'Go to custom map', (_, client) => goToMap(world, client, 'custom'), signQuestion), world.getMainMap());

		// add map to the world, go to `/src/ts/server/maps/customMap.ts` to customize your map
		world.maps.push(createCustomMap(world));
	}

	if (world.featureFlags.test) {
		const island = createIslandMap(world, false);
		island.id = 'public-island';
		world.maps.push(island);

		const house = createHouseMap(world, false);
		house.id = 'public-house';
		world.maps.push(house);
	}

	if (BETA) {
		world.maps.push(createPaletteMap(world));
	}

	if (DEVELOPMENT) {
		world.controllers.push(new ctrl.TestController(world, world.getMainMap()));

		// world.controllers.push(new ctrl.PerfController(world, {
		// 	count: 2000, moving: 1000, unique: true, spread: false, saying: false, x: 20, y: 20
		// }));

		// world.controllers.push(new ctrl.FakeClientsController(world, server, {
		// 	count: 1000,
		// }));

		world.setTime(12);
	}

	let last = Date.now();
	let frames = 0;

	world.initialize(last);

	if (!DEVELOPMENT) {
		create(server).info(`Server started`);
	}

	const budgetMs = 1000 / SERVER_FPS;
	const recording = createPerfRecording(local, budgetMs);
	setInterval(() => {
		const sampleStart = recording && recording.begin();
		let sparseMs: number | undefined;
		let failed = false;
		timingReset();
		timingStart('frame');

		try {
			const now = Date.now();
			world.update(now - last, now);
			last = now;
			frames++;

			if (frames >= SERVER_FPS) {
				frames = 0;
				const sparseStart = sampleStart === undefined ? undefined : performance.now();
				world.sparseUpdate(now);
				if (sparseStart !== undefined) sparseMs = performance.now() - sparseStart;
			}
		} catch (e) {
			failed = true;
			create(server).danger(e.message);
			logger.error(e);
		}

		timingEnd();
		if (recording && sampleStart !== undefined) {
			recording.end(sampleStart, failed ? undefined : getWorldPerfStats(), sparseMs);
		}
	}, budgetMs);

	return world;
}
