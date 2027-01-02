import { signQuestion } from '../../common/entities';
import { TestController } from '../controllers';
import { readSign } from '../mapActions';
import { createSign } from '../controllerUtils';
import { World, goToMap } from '../world';
import { createMainMap, updateMainMapSeason } from './mainMap';
import { createIslandMap } from './islandMap';
import { createHouseMap } from './houseMap';
import { createPaletteMap } from './paletteMap';
import { createCaveMap } from './caveMap';
import { createCustomMap } from './customMap';
import { installTownWeapons } from './townWeapons';

export const town = {
	id: 'town',
	install: installTown,
	operations: [readSign],
	privateMaps: true,
	updateSeason: updateMainMapSeason,
} as const;

function installTown(world: World) {
	world.maps.push(createMainMap(world));
	installTownWeapons(world);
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
		world.controllers.push(new TestController(world, world.getMainMap()));

		world.setTime(12);
	}
}
