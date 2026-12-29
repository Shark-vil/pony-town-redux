import '../lib';
import { attachEntityView } from '../../client/entities';
import { expect } from 'chai';
import { createBuildingActions, deserializeActions, serializeActions, useAction } from '../../client/buttonActions';
import { wallSection } from '../../client/playerActions';
import { TileType } from '../../common/interfaces';
import { PaletteSpriteBatch } from '../../graphics/interfaces';
import { defaultDrawOptions } from '../../client/ponyHelpers';
import { createWorldMap, updateEntitiesCoverLifted } from '../../client/worldMap';
import { placeableEntities, woodenWalls } from '../../common/entities';
import { PonyTownGame } from '../../client/game';
import { plainWood } from '../../common/buildMaterials';
import { entity } from '../mocks';

describe('Saw selection', () => {
	it('fades only foreground masonry covering the pony and restores opacity when the pony leaves', () => {
		const map = createWorldMap();
		const style = { wall: { ...plainWood, height: 2, material: 4 } };
		const walls = [0, 1, 2, 3].map(i => attachEntityView(woodenWalls.wallHShort(5 + i, 10, style)));
		const behind = attachEntityView(woodenWalls.wallHShort(5, 8, style));
		const beside = attachEntityView(woodenWalls.wallVShort(6.125, 9.5, style));
		map.entitiesDrawable.push(...walls, behind, beside);
		const player = entity(1, 5.125, 9, 0, { interactBounds: { x: -20, y: -50, w: 40, h: 50 } });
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
		const [center, edge, outside] = opacity();
		expect(center).below(halfway);
		expect(edge).above(center).and.below(1);
		expect(outside).equal(1);
		expect(behind.coverLifted).false;
		expect(beside.coverLifted).false;
		player.x = 6.125;
		updateEntitiesCoverLifted(map, player, false, .5);
		expect(beside.coverLifted).true;
		player.y = 11;
		updateEntitiesCoverLifted(map, player, false, .5);
		expect(opacity()).deep.equal([1, 1, 1, 1]);
		updateEntitiesCoverLifted(map, player, true, .5);
		expect(behind.coverLifted).true;
		expect(behind.wallFadeX).undefined;
	});

	it('uses the map height for Auto walls and keeps explicit heights fixed', () => {
		const batch = { globalAlpha: 1, drawSprite() {}, drawRect() {} } as unknown as PaletteSpriteBatch;
		for (const material of [2, 3]) {
			for (const height of [0, 1, 2]) {
				const wall = attachEntityView(woodenWalls.wallHShort(5.5, 6, { wall: { ...plainWood, material, height } }));
				wall.draw!(batch, { ...defaultDrawOptions, tallWalls: false });
				expect(wall.wallFaceHeight).equal(height === 2 ? 78 : 15);
				wall.draw!(batch, { ...defaultDrawOptions, tallWalls: true });
				expect(wall.wallFaceHeight).equal(height === 1 ? 15 : 78);
			}
		}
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
	it('cycles the selected finish or paired sprite without placing an object', () => {
		let synced = 0;
		const effects: string[] = [];
		const browser = { soundEffects: true, uiSounds: true };
		const select = (name: string) => placeableEntities.findIndex(item => item.name === name);
		const game: PonyTownGame = Object.assign(Object.create(PonyTownGame.prototype), {
			placeEntity: select('Bed (rose)'), placeDirection: 0, placeColor: 42, placeSeason: undefined,
			builder: { syncSelection() { synced++; } },
			settings: { browser },
			audio: { playEffect(effect: string) { effects.push(effect); } },
			send() { throw new Error('Preview rotation should stay on the client'); },
		});
		for (const direction of [1, 2, 3, 0]) {
			game.rotatePlaceEntity();
			expect(game.placeDirection).equal(direction);
			expect(game.placeColor).equal(42);
		}

		const table = select('Small table');
		game.placeColor = 0;
		game.placeEntity = table;
		game.rotatePlaceEntity();
		expect(placeableEntities[game.placeEntity].type).equal(placeableEntities[table].rotatedType);
		game.rotatePlaceEntity();
		expect(game.placeEntity).equal(table);

		game.placeEntity = select('Box');
		game.rotatePlaceEntity();
		expect(game.placeEntity).equal(select('Box'));
		expect(synced).equal(6);
		expect(effects).deep.equal(Array(6).fill('rotate'));

		browser.uiSounds = false;
		game.playEffect('click');
		expect(game.playerSoundsEnabled).true;
		browser.soundEffects = false;
		browser.uiSounds = true;
		expect(game.playerSoundsEnabled).false;
		game.placeEntity = table;
		game.rotatePlaceEntity();
		expect(effects).length(6);
	});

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
