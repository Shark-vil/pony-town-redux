import '../lib';
import { expect } from 'chai';
import { createBuildingActions, deserializeActions, serializeActions, useAction } from '../../client/buttonActions';
import { wallSection } from '../../client/playerActions';
import { TileType, defaultDrawOptions } from '../../common/interfaces';
import { createWorldMap, updateEntitiesCoverLifted } from '../../common/worldMap';
import { woodenWalls } from '../../common/entities';
import { plainWood } from '../../common/buildMaterials';

describe('Saw selection', () => {
	it('fades masonry across adjacent tiles and restores opacity when the pony leaves', () => {
		const map = createWorldMap();
		const style = { wall: { ...plainWood, height: 2, material: 4 } };
		const walls = [0, 1, 2, 3].map(i => woodenWalls.wallHShort(5 + i, 10, style));
		map.entitiesDrawable.push(...walls);
		const player = woodenWalls.wallH(5, 9);
		const opacity = () => walls.map(wall => {
			let min = 1;
			const batch = { globalAlpha: 1, drawRect() { min = Math.min(min, this.globalAlpha); } };
			wall.draw!(batch as any, defaultDrawOptions);
			expect(batch.globalAlpha).equal(1);
			return min;
		});
		updateEntitiesCoverLifted(map, player, false, .25);
		const halfway = opacity()[0];
		updateEntitiesCoverLifted(map, player, false, .25);
		const [center, , edge, outside] = opacity();
		expect(center).below(halfway);
		expect(edge).above(center).and.below(1);
		expect(outside).equal(1);
		player.y = 11;
		updateEntitiesCoverLifted(map, player, false, .5);
		expect(opacity()).deep.equal([1, 1, 1, 1]);
	});

	it('snaps a click to the nearest side and a drag to the dominant axis in either direction', () => {
		const a = { x: 14.9, y: 13.3 };
		const b = { x: 10.1, y: 13.2 };
		expect(wallSection(a, a)).deep.equal({ x: 15, y: 13, type: TileType.WallV, length: 1 });
		expect(wallSection(a, b)).deep.equal({ x: 10, y: 13, type: TileType.WallH, length: 5 });
		expect(wallSection(b, a)).deep.equal(wallSection(a, b));
		expect(wallSection(a, { x: 15.1, y: 9.4 })).deep.equal({ x: 15, y: 9, type: TileType.WallV, length: 5 });
	});
});

describe('Building actions', () => {
	it('restores fence and season shortcuts and only equips them on editable maps', () => {
		const slots = createBuildingActions().map(action => ({ action }));
		const restored = deserializeActions(serializeActions(slots));
		expect(restored).deep.equal(slots);
		const modes: string[] = [];
		const game = { builder: { object: (mode: string) => modes.push(mode), removeWall: () => modes.push('remove-wall') } };
		for (const canBuild of [false, true]) {
			for (const id of ['rotate-fence', 'object-season', 'remove-walls']) {
				const slot = restored.find(s => s.action && s.action.type === 'action' && s.action.action === id)!;
				useAction({ ...game, canBuild } as any, slot.action);
			}
			expect(modes).deep.equal(canBuild ? ['rotate', 'season', 'remove-wall'] : []);
		}
	});
});
