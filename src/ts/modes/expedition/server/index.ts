import { pine, rock, rock2, torchOn } from '../../../common/entities';
import { MapType, TileType } from '../../../common/interfaces';
import { rect } from '../../../common/rect';
import { addEditorScenery, addEditorSign } from '../../../server/editorScenery';
import { readSign } from '../../../server/mapActions';
import { createServerMap, setTile } from '../../../server/serverMap';
import { createInteractions, createSignWithText } from '../../../server/sdk';
import { World } from '../../../server/world';
import { placeChest } from './chest';
import { gatheringRules, placeGatheringSpots } from './gathering';
import { createInventory } from './inventory';
import { cutKey, installRewards, keyTrader, openChest } from './rewards';

export const expedition = {
	id: 'expedition',
	namedInteractions: true,
	operations: [readSign, cutKey, openChest, keyTrader],
	install(world: World) {
		world.maps.push(createExpedition(world));
	},
} as const;

export function createExpedition(world: World) {
	const map = createServerMap(expedition.id, MapType.None, 4, 4, TileType.Grass);
	map.spawnArea = rect(16, 17, 0, 0);
	for (let y = 15; y < map.height; y++) {
		for (let x = 15; x <= 16; x++) setTile(map, x, y, TileType.Dirt);
	}
	addEditorScenery(world, map, 'pine-west', pine(10, 12, 0));
	addEditorScenery(world, map, 'pine-north', pine(12, 10, 0));
	addEditorScenery(world, map, 'pine-east', pine(22, 13, 0));
	addEditorScenery(world, map, 'trail-small-rock', rock2(11, 13.5));
	addEditorScenery(world, map, 'trail-rock', rock(10, 13));
	addEditorScenery(world, map, 'trail-torch-east', torchOn(18.5, 15));
	addEditorScenery(world, map, 'trail-torch-west', torchOn(14.5, 15));

	const sign = createSignWithText(16, 15, 'Trailhead', 'Welcome to Expedition!\nTree: gather • Box: store • Sign by box: take');
	addEditorSign(world, map, 'trailhead', sign, 'text');
	const place = createInteractions(world, map);
	const inventory = createInventory();
	installRewards(map, inventory);
	placeGatheringSpots(place, inventory, gatheringRules(world, map));
	placeChest(place, inventory);
	return map;
}
