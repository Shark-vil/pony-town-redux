import '../lib';
import { attachEntityView } from '../../client/entities';
import { Subject } from 'rxjs';
import { expect } from 'chai';
import { spy, useFakeTimers, SinonFakeTimers } from 'sinon';
import {
	addEntity, setRegion, createWorldMap, pickEntities, removeEntity, updateEntities, updateEntitiesTriggers, updateEntitiesWithNames,
} from '../../client/worldMap';
import { getMapHeightAt } from '../../common/worldMap';
import { getRegion, createRegion, generateRegionCollider } from '../../common/region';
import { updateTileIndices } from '../../common/terrain';
import { toWorldZ } from '../../common/positionUtils';
import { WATER_FPS, WATER_HEIGHT } from '../../common/constants';
import { PonyTownGame } from '../../client/game';
import { MessageType, TileType, EntityState, DecodedUpdate, EntityFlags } from '../../common/interfaces';
import { Entity, Pony } from '../../client/interfaces';
import { defaultDrawOptions, defaultPonyState } from '../../client/ponyHelpers';
import { ContextSpriteBatch } from '../../graphics/contextSpriteBatch';
import { boat_wake } from '../../generated/sprites';
import { entity, mock } from '../mocks';
import { rect } from '../../common/rect';
import { pony, apple, fullBoat, triggerDoor, modeEntities } from '../../common/entities';
import { createAnimator } from '../../client/animator';
import { createCamera } from '../../common/camera';
import { chatAnimationDuration } from '../../graphics/graphicsUtils';
import { handleUpdateEntity, handleSays } from '../../client/handlers';

describe('worldMap', () => {
	it('keeps street art under the actors and excludes a covered NPC from hover and selection', () => {
		const map = createWorldMap({ type: 0, flags: 0, regionsX: 1, regionsY: 1, defaultTile: TileType.Dirt });
		const region = createRegion(0, 0);
		setRegion(map, 0, 0, region);
		const roof = attachEntityView(modeEntities.tunnelWest(2, 6));
		const street = attachEntityView(modeEntities.crack(4, 4));
		const line = attachEntityView(modeEntities.railBreak(4, 3));
		const fence = attachEntityView(modeEntities.cordon(5, 4));
		const npc = pony(3, 4) as Pony;
		npc.ponyState = defaultPonyState();
		npc.flags |= EntityFlags.Interactive;
		npc.name = 'Zombie';
		npc.interactBounds = rect(-16, -24, 32, 25);
		for (const e of [line, roof, street, fence, npc]) addEntity(map, e);
		expect(map.entitiesGround).eql([street, line]);
		expect(map.entitiesDrawable).to.include(roof).and.not.include(street);
		generateRegionCollider(region, map);
		const hover = () => {
			updateEntitiesWithNames(map, npc, roof);
			return pickEntities(map, npc, false, false);
		};
		expect(hover()).not.to.include(npc);
		expect(map.entitiesWithNames).empty;
		npc.x = 5;
		expect(hover()).to.include(npc);
		expect(map.entitiesWithNames).to.include(npc);
		removeEntity(map, line);
		expect(map.entitiesGround).eql([street]);
	});

	it('sends a trigger interaction once on each entry', () => {
		const map = createWorldMap({ type: 0, flags: 0, regionsX: 1, regionsY: 1, defaultTile: TileType.Dirt });
		setRegion(map, 0, 0, createRegion(0, 0));
		const door = attachEntityView(triggerDoor(3, 4));
		door.id = 42;
		addEntity(map, door);
		const player = entity(1, 3, 4) as Pony;
		const interact = spy();
		const game = mock(PonyTownGame, { send: PonyTownGame.prototype.send, socket: { isConnected: true, server: { interact } } });

		expect(door.triggerOn).false;
		updateEntitiesTriggers(map, player, game);
		updateEntitiesTriggers(map, player, game);
		expect(door.triggerOn).true;
		expect(interact.args).deep.equal([[42]]);
		player.y = 6;
		updateEntitiesTriggers(map, player, game);
		expect(door.triggerOn).false;
		player.y = 4;
		updateEntitiesTriggers(map, player, game);
		expect(interact.args).deep.equal([[42], [42]]);
	});

	it('keeps the boat and deck synchronized across a full cycle at epoch-sized game times', () => {
		const map = createWorldMap({ type: 0, flags: 0, regionsX: 1, regionsY: 1, defaultTile: TileType.Water });
		const region = createRegion(0, 0);
		setRegion(map, 0, 0, region);
		region.tiles.fill(TileType.Boat);
		region.tileIndices.fill(-1);
		updateTileIndices(region, map);
		const game = mock(PonyTownGame, { map });
		const [hull, front, sail, rope, wake] = fullBoat(4, 3).map(entity => attachEntityView(entity));
		const drawSprite = spy();
		const batch = mock(ContextSpriteBatch, { save() {}, restore() {}, translate() {}, drawSprite });
		map.entities.push(hull, front, sail, rope);
		for (const start of [0, Date.UTC(2026, 11, 27), -2000]) {
			WATER_HEIGHT.forEach((height, i) => {
				const time = start + (i + 0.5) * 1000 / WATER_FPS;
				updateEntities(game, time, 0, false);
				expect(getMapHeightAt(map, 4, 3, time)).equal(toWorldZ(height));
				for (const part of map.entities) expect(part.z).equal(toWorldZ(height));
				wake.draw!(batch, { ...defaultDrawOptions, gameTime: time });
				expect(drawSprite.lastCall.args[0]).equal(boat_wake.frames[i]);
				drawSprite.resetHistory();
			});
		}
	});

	describe('updateEntityInternal()', () => {
		let game: PonyTownGame;
		const def: DecodedUpdate = {
			id: 0, x: 0, y: 0, vx: 0, vy: 0, state: 0, expression: 0, playerState: 0, switchRegion: false,
			options: undefined, name: undefined, info: undefined, crc: undefined, type: undefined, action: undefined,
			filterName: false,
		};

		beforeEach(() => {
			game = {} as any;
			game.map = createWorldMap({ type: 0, flags: 0, regionsX: 2, regionsY: 1, defaultTile: 0 });
			setRegion(game.map, 0, 0, createRegion(0, 0));
			setRegion(game.map, 1, 0, createRegion(1, 0));
			game.onActionsUpdate = new Subject();
		});

		it('updates x, y, vx, vy', () => {
			const e = entity(123, 0, 0, 2);
			addEntity(game.map, e);

			handleUpdateEntity(game, { ...def, id: 123, x: 2, y: 3, vx: 4, vy: 5, state: 123 as EntityState, expression: 234 });

			expect(e.x).equal(2);
			expect(e.y).equal(3);
			expect(e.vx).equal(4);
			expect(e.vy).equal(5);
		});

		it('switches regions', () => {
			const e = entity(123, 0, 0, 1) as Pony;
			e.ponyState = defaultPonyState();
			addEntity(game.map, e);

			handleUpdateEntity(game, { ...def, id: 123, x: 12, y: 3, vx: 4, vy: 5, switchRegion: true });

			expect(getRegion(game.map, 1, 0)!.entities).includes(e);
		});

		it('keeps local position for small corrections but syncs server velocity', () => {
			const e = entity(123, 0, 0, 1) as Pony;
			e.ponyState = defaultPonyState();
			addEntity(game.map, e);
			game.playerId = e.id;
			game.player = e as any;

			handleUpdateEntity(game, { ...def, id: 123, x: 2, y: 3, vx: 4, vy: 5 });

			expect(e.x).equal(0);
			expect(e.y).equal(0);
			expect(e.vx).equal(4);
			expect(e.vy).equal(5);
		});

		it('updates flags', () => {
			const e = entity(123, 0, 0, 1) as Pony;
			e.ponyState = defaultPonyState();
			addEntity(game.map, e);

			handleUpdateEntity(game, { ...def, id: 123, x: 2, y: 3, vx: 4, vy: 5, state: 123 as EntityState });

			expect(e.state).equal(123);
		});

		it('updates expression', () => {
			const e = entity(123, 0, 0, 1) as Pony;
			e.expr = 0;
			e.ponyState = defaultPonyState();
			addEntity(game.map, e);

			handleUpdateEntity(game, { ...def, id: 123, x: 2, y: 3, vx: 4, vy: 5, expression: 234 });

			expect(e.expr).equal(234);
		});

		it('applies speed multiplier from options', () => {
			const e = entity(123, 0, 0, 1) as Pony;
			e.ponyState = defaultPonyState();
			addEntity(game.map, e);

			handleUpdateEntity(game, { ...def, id: 123, options: { speedMultiplier: 2 } });
			expect(e.speedMultiplier).equal(2);
		});

		it('overrides right flag for player', () => {
			const player = entity(123, 0, 0, 1);
			game.player = player as any;
			game.player!.ponyState = defaultPonyState();
			game.rightOverride = true;
			addEntity(game.map, player);

			handleUpdateEntity(game, { ...def, id: 123, x: 2, y: 3, vx: 4, vy: 5 });

			expect(player.state).equal(EntityState.FacingRight);
		});

		it('overrides headTurned flag for player', () => {
			const player = entity(123, 0, 0, 1);
			game.player = player as any;
			game.player!.ponyState = defaultPonyState();
			game.headTurnedOverride = true;
			addEntity(game.map, player);

			handleUpdateEntity(game, { ...def, id: 123, x: 2, y: 3, vx: 4, vy: 5 });

			expect(player.state).equal(EntityState.HeadTurned);
		});

		it('overrides sitting flag for player', () => {
			const player = entity(123, 0, 0, 1);
			game.player = player as any;
			game.player!.ponyState = defaultPonyState();
			game.stateOverride = EntityState.PonySitting;
			addEntity(game.map, player);

			handleUpdateEntity(game, { ...def, id: 123, x: 2, y: 3, vx: 4, vy: 5 });

			expect(player.state).equal(EntityState.PonySitting);
		});
	});

	describe('handleSays()', () => {
		let e: Entity;
		let clock: SinonFakeTimers;
		let game: PonyTownGame;

		beforeEach(() => {
			game = mock(PonyTownGame);
			e = entity(1, 1, 1, 2, { bounds: rect(0, 0, 10, 10) });
			(e as Pony).animator = createAnimator();
			(e as Pony).ponyState = defaultPonyState();
			game.map = createWorldMap({ type: 0, flags: 0, regionsX: 1, regionsY: 1, defaultTile: TileType.None });
			setRegion(game.map, 0, 0, createRegion(0, 0));
			addEntity(game.map, e);
			game.camera = createCamera();
			game.settings = { account: {} } as any;
			game.messageQueue = [];
			game.findEntityFromChatLog = () => undefined;
			(game as any).model = { friends: [] };
			clock = useFakeTimers();
		});

		afterEach(() => {
			clock.restore();
		});

		it('adds says object to entity', () => {
			handleSays(game, 1, 'test', MessageType.Chat);

			expect(e.says).eql({ message: 'test', timer: 5.046875, total: 5.046875, type: MessageType.Chat, created: 0 });
		});

		// it('does nothing if entity is not on the map', () => {
		// 	game.map.removeEntity(1);

		// 	handleSays(game, 1, 'test', MessageType.Chat);

		// 	expect(e.says).undefined;
		// });

		it('does nothing if entity is not visible', () => {
			e.x = 1000;

			handleSays(game, 1, 'test', MessageType.Chat);

			expect(e.says).undefined;
		});

		// it('does nothing if entity is ignored', () => {
		// 	e.playerState = setFlag(e.playerState, EntityPlayerState.Ignored, true);

		// 	handleSays(game, 1, 'test', MessageType.Chat);

		// 	expect(e.says).undefined;
		// });

		it('emits chat message', () => {
			e.name = 'foo';
			e.type = pony.type;
			e.crc = 123;

			handleSays(game, 1, 'test', MessageType.Chat);

			expect(game.messageQueue).eql([
				{ id: 1, name: 'foo', crc: 123, message: 'test', type: MessageType.Chat },
			]);
		});

		it('distinguishes an incoming whisper from dismiss on the same wire value', () => {
			e.type = pony.type;
			e.name = 'Birch';
			handleSays(game, 1, 'hello', MessageType.Whisper);
			handleSays(game, 1, '.', MessageType.Dismiss);

			expect(game.messageQueue).eql([
				{ id: 1, name: 'Birch', crc: undefined, message: 'hello', type: MessageType.Whisper },
			]);
			expect(game.lastWhisperFrom).include({ entityId: 1 });
			expect(e.says!.timer).equal(chatAnimationDuration);
		});

		it('keeps the non-friend whisper filter while accepting a friend', () => {
			e.type = pony.type;
			e.name = 'Birch';
			game.settings.account.ignoreNonFriendWhispers = true;
			handleSays(game, 1, 'hello', MessageType.Whisper);
			expect(game.messageQueue).empty;

			game.model.friends!.push({ entityId: 1 } as any);
			handleSays(game, 1, 'hello', MessageType.Whisper);
			expect(game.messageQueue).length(1);
		});

		it('emits chat message for party message even if entity is not visible', () => {
			e.name = 'foo';
			e.type = pony.type;
			e.x = 1000;
			e.crc = 123;

			handleSays(game, 1, 'test', MessageType.Party);

			expect(game.messageQueue).eql([
				{ id: 1, name: 'foo', crc: 123, message: 'test', type: MessageType.Party },
			]);
		});

		it('does nothing if entity is not visible', () => {
			e.type = pony.type;
			e.x = 1000;

			handleSays(game, 1, 'test', MessageType.Chat);

			expect(game.messageQueue).eql([]);
		});

		it('does not call game.onMessage for non-pony entities', () => {
			e.type = apple.type;

			handleSays(game, 1, 'test', MessageType.Chat);

			expect(game.messageQueue).eql([]);
		});

		it('does not call game.onMessage for "." message', () => {
			e.type = pony.type;

			handleSays(game, 1, '.', MessageType.Chat);

			expect(game.messageQueue).eql([]);
		});

		it('dismisses previous message for "." message', () => {
			e.type = pony.type;
			handleSays(game, 1, 'test', MessageType.Chat);

			handleSays(game, 1, '.', MessageType.Chat);

			expect(e.says!.timer).equal(chatAnimationDuration);
		});
	});
});
