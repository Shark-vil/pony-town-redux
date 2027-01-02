import '../lib';
import { expect } from 'chai';
import { canLand, isStaticCollision, updatePosition } from '../../common/collision';
import { PONY_TYPE, REGION_WIDTH, tileWidth, tileHeight } from '../../common/constants';
import { EntityFlags, EntityState, MapType, TileType } from '../../common/interfaces';
import { encodeMovement } from '../../common/movementUtils';
import { updateTileIndices } from '../../common/terrain';
import { isInWaterAt } from '../../common/worldMap';
import { createMove } from '../../server/move';
import { createServerMap, setTile } from '../../server/serverMap';
import { CounterService } from '../../server/services/counter';
import { loadTerrain } from '../../server/terrain';
import { mockClient, serverEntity } from '../mocks';
import { createRange } from './fixtures/range';

describe('FW07 disposable range', () => {
	const east = { x: 1, y: 0 };

	function enter(range: ReturnType<typeof createRange>, x: number, y: number, ranged = false, ammo = 2) {
		const client = mockClient({ map: range.map, connectedTime: 0, isConnected: true });
		Object.assign(client.pony, { x, y });
		range.join(client, ranged ? 'ranged' : 'melee', ammo);
		return client;
	}

	it('checks melee reach, aim, equipment, cooldown and map instance before applying damage', () => {
		const range = createRange(false);
		const attacker = enter(range, 8, 3.5);
		const observer = enter(range, 9, 3);
		expect(range.attack(attacker, 'sight', east)).false;
		expect(range.attack(attacker, 'melee', { x: Infinity, y: 0 })).false;
		expect(range.attack(attacker, 'melee', east)).true;
		expect(range.view(observer)?.health).equal(100);

		attacker.pony.x = 9.5;
		expect(range.attack(attacker, 'melee', east)).false;
		for (let i = 0; i < 5; i++) range.tick(.1);
		attacker.map = createServerMap(range.map.id, MapType.None, 1, 1);
		expect(range.attack(attacker, 'melee', east)).false;
		attacker.map = range.map;
		expect(range.attack(attacker, 'melee', east)).true;
		expect(range.view(observer)).deep.equal(range.view(attacker));
		expect(range.view(observer)?.health).equal(80);
	});

	for (const kind of ['sight', 'projectile'] as const) {
		for (const blocked of [true, false]) {
			it(`${kind} ${blocked ? 'stops at a one-pixel wall' : 'hits a target across the segment'}`, () => {
				const range = createRange(blocked);
				const attacker = enter(range, 5, 3.5, true, 1);
				const observer = enter(range, 8, 3);
				expect(range.attack(attacker, kind, east)).true;
				expect(range.ammo(attacker)).equal(0);
				if (kind === 'projectile') {
					expect(range.view(observer)?.health).equal(100);
					expect(range.tick(.02)).equal(1);
				}
				expect(range.view(observer)?.health).equal(blocked ? 100 : 80);
				expect(range.view(attacker)).deep.equal(range.view(observer));
				for (let i = 0; i < 6; i++) range.tick(.1);
				expect(range.attack(attacker, kind, east)).false;
			});
		}
	}

	it('drops in-flight practice shots after the shooter leaves the map', () => {
		const range = createRange(false);
		const shooter = enter(range, 5, 3.5, true);
		const observer = enter(range, 8, 3);
		expect(range.attack(shooter, 'projectile', east)).true;
		const destination = createServerMap('destination', MapType.None, 1, 1);
		expect(range.travel(shooter, destination)).true;
		range.tick(.02);
		expect(range.view(observer)?.health).equal(100);
	});

	it('rejects malformed commands, stale identities, duplicate joins and offline seat claims', () => {
		const range = createRange(false);
		const shooter = enter(range, 5, 3.5, true, 1);
		expect(range.join(shooter, 'ranged', 6)).false;
		for (const aim of [null, { x: '1', y: 0 }, { x: 0, y: 0 }, { x: NaN, y: 1 }])
			expect(range.attack(shooter, 'sight', aim as any)).false;
		expect(range.attack(shooter, 'unknown' as any, east)).false;
		expect(range.ammo(shooter)).equal(1);
		const other = mockClient({ map: range.map, isConnected: true });
		for (const count of [NaN, -1, .5, 7]) expect(range.join(other, 'ranged', count)).false;
		shooter.pony.x = 3;
		shooter.pony.y = 7;
		for (const field of ['offline', 'shadowed', 'isSwitchingMap', 'loading'] as const) {
			shooter[field] = true;
			expect(range.board(shooter, 0)).false;
			shooter[field] = false;
		}
		shooter.isConnected = false;
		expect(range.board(shooter, 0)).false;
		shooter.isConnected = true;
		expect(range.board(shooter, 0)).true;
		shooter.characterId = other.characterId;
		expect(range.stow(shooter, 'bag')).false;
		expect(range.view(shooter)).undefined;
		const passenger = enter(range, 3, 7);
		expect(range.view(passenger)!.seats[0]).undefined;
		expect(range.occupant(0)).undefined;
		expect(range.seat(shooter)).equal(-1);
		range.tick(.02);
		expect(range.view(passenger)!.seats[0]).undefined;
	});

	it('keeps ammo and the previous cooldown when changing equipment and rejects invalid positions', () => {
		const range = createRange(false);
		const rider = enter(range, 9.5, 3.5, true, 2);
		expect(range.attack(rider, 'sight', east)).true;
		expect(range.equip(rider, 'other' as any)).false;
		expect(range.equip(rider, 'melee')).true;
		expect(range.attack(rider, 'melee', east)).false;
		for (let i = 0; i < 5; i++) range.tick(.1);
		expect(range.attack(rider, 'melee', east)).true;
		expect(range.ammo(rider)).equal(1);
		expect(range.view(rider)).includes({ health: 60, targetX: 10.75 });
		Object.assign(rider.pony, { x: 3, y: 7 });
		expect(range.board(rider, 0)).true;
		expect(range.equip(rider, 'ranged')).false;
		expect(range.dismount(rider)).true;
		expect(range.equip(rider, 'ranged')).true;
		for (let i = 0; i < 5; i++) range.tick(.1);
		for (const value of [NaN, -1, Infinity, range.map.width + 1]) {
			rider.pony.x = value;
			expect(range.attack(rider, 'sight', east)).false;
		}
		rider.pony.x = 3;
		expect(range.ammo(rider)).equal(1);
	});

	it('removes an old projectile even when the same session rejoins before the next step', () => {
		const range = createRange(false);
		const shooter = enter(range, 5, 3.5, true);
		expect(range.attack(shooter, 'projectile', east)).true;
		range.leave(shooter);
		range.join(shooter, 'ranged', 1);
		range.tick(.02);
		expect(range.view(shooter)!.health).equal(100);
	});

	it('sweeps against a crate entering the path mid-step and replicates knockback on the clear lane', () => {
		const range = createRange();
		const shooter = enter(range, 5, 3.5, true, 3);
		const helper = enter(range, 8.25, 1.5);
		expect(range.attack(shooter, 'sight', east)).true;
		expect(range.snapshot()).include({ blocks: 1, health: 100, wallClosed: true });
		range.openWall();
		for (let i = 0; i < 5; i++) range.tick(.1);
		expect(range.push(shooter)).false;
		expect(range.push(helper)).true;
		expect(range.push(helper)).false;
		range.tick(.1);
		range.tick(.08);
		expect(range.snapshot().crateY + .75).below(3.5);
		expect(range.attack(shooter, 'projectile', east)).true;
		range.tick(.02);
		expect(range.snapshot()).include({ blocks: 2, health: 100, targetX: 10.25 });
		range.tick(.1);
		expect(range.push(helper)).false;
		helper.pony.y = 4.4;
		expect(range.push(helper)).true;
		for (let i = 0; i < 4; i++) range.tick(.1);
		expect(range.attack(shooter, 'projectile', east)).true;
		range.tick(.02);
		expect(range.view(helper)).include({ health: 80, targetX: 10.5, crateY: 2 });
		expect(range.view(shooter)).eql(range.view(helper));
		expect(createRange().snapshot()).include({ health: 100, targetX: 10.25, wallClosed: true });
	});

	it('uses the current engine for walking, aerial collision masks, landing, sliding and water speed', () => {
		loadTerrain();
		const range = createRange();
		const { map } = range;
		const pony = serverEntity(1, 6, 3.5, PONY_TYPE, { flags: EntityFlags.CanCollide, vx: 4 });
		updatePosition(pony, .1, map);
		expect(pony.x).equal(6.4);
		updatePosition(pony, .3, map);
		expect(pony.x).below(7).and.above(6.9);
		pony.state = EntityState.Flying | EntityState.PonyFlying;
		updatePosition(pony, .3, map);
		expect(pony.x).above(7);
		pony.x = 7;
		expect(isStaticCollision(pony, map)).false;
		expect(canLand(pony, map)).false;
		pony.x = 8;
		expect(canLand(pony, map)).true;

		Object.assign(pony, { x: 6.9, y: 3.5, vy: 2, state: EntityState.None });
		updatePosition(pony, .2, map);
		expect(pony.x).below(7);
		expect(pony.y).above(3.5);

		for (let y = 9; y <= 11; y++) {
			for (let x = 9; x <= 11; x++) setTile(map, x, y, TileType.Water);
		}
		map.regions.forEach(region => updateTileIndices(region, map));
		Object.assign(pony, { x: 10.5, y: 5.5, vy: 0 });
		expect(isInWaterAt(map, pony.x, pony.y)).false;
		updatePosition(pony, .1, map);
		expect(pony.x).closeTo(10.9, 1e-9);

		Object.assign(pony, { x: 10.5, y: 10.5 });
		expect(isInWaterAt(map, pony.x, pony.y)).true;
		updatePosition(pony, .1, map);
		expect(pony.x).closeTo(10.7, 1e-9);
		pony.x = 10.5;
		pony.state = EntityState.Flying | EntityState.PonyFlying;
		updatePosition(pony, .1, map);
		expect(pony.x).closeTo(10.9, 1e-9);
	});

	it('passes delayed input through the normal move handler and corrects a predicted wall overlap', () => {
		const range = createRange();
		const client = enter(range, 6.8, 3.5);
		const move = createMove(new CounterService<void>(1000));
		const corrections: number[] = [];
		client.fixPosition = x => { corrections.push(x); };
		const packet = (x: number, time: number, now: number) => {
			const [a, b, c, d, e] = encodeMovement(x, 3.5, 3, EntityState.PonyTrotting, time, client.camera);
			move(client, now, a, b, c, d, e, { kickLagging: true });
		};

		packet(6.9, 100, 250);
		const safeX = client.pony.x;
		expect(safeX).above(6.8).and.below(7);
		packet(7, 200, 380);
		expect(client.pony.x).equal(safeX);
		expect(corrections).deep.equal([safeX]);
		expect(client.lastTime).equal(200);
		packet(6.9, 250, 400);
		expect(client.lastTime).equal(200);
		client.fixingPosition = false;
		packet(6.9, 300, 16000);
		expect(client.leaveReason).equal('lagging');
		expect(client.lastTime).equal(200);
	});

	it('resolves same-turn boarding requests and caps catch-up while rejecting stale steering', () => {
		const range = createRange();
		const driver = enter(range, 3, 7);
		const passenger = enter(range, 3, 7);
		expect(range.board(driver, 0)).true;
		expect(range.board(passenger, 0)).false;
		expect(range.board(driver, 1)).false;
		expect(range.board(passenger, 1)).true;
		expect(range.steer(passenger, 0, 1)).false;
		expect(range.steer(driver, 2, 1)).true;
		expect(range.steer(driver, 1, -1)).false;
		expect(range.tick(.01)).equal(0);
		expect(range.tick(.01)).equal(1);
		expect(range.tick(4)).equal(5);
		expect(range.tick(0)).equal(0);
		const sight = range.view(passenger)!;
		expect(sight.seats).deep.equal([driver.pony.id, passenger.pony.id]);
		expect(sight.x).closeTo(3.0672, 1e-9);
		expect(driver.pony).include({ x: sight.x + .375, y: sight.y });
		expect(passenger.pony).include({ x: sight.x - .375, y: sight.y });
	});

	it('stops a cart whose footprint meets unsuitable terrain while its center remains on grass', () => {
		const range = createRange();
		const driver = enter(range, 3, 7);
		setTile(range.map, 5, 6, TileType.Water);
		expect(range.board(driver, 0)).true;
		expect(range.steer(driver, 0, 1)).true;
		for (let i = 0; i < 12; i++) range.tick(.1);
		expect(range.snapshot().x).above(4.2).and.below(4.25);
	});

	it('sweeps the cart footprint against a thin obstacle beside its centerline', () => {
		const range = createRange();
		const driver = enter(range, 3, 7);
		expect(range.board(driver, 0)).true;
		expect(range.steer(driver, 0, 1)).true;
		for (let i = 0; i < 12; i++) range.tick(.1);
		expect(range.snapshot().x).above(5.2).and.at.most(5.25);
	});

	it('keeps a seated rider when dismount is blocked and uses a safe alternate spot', () => {
		const range = createRange();
		const driver = enter(range, 3, 7);
		expect(range.board(driver, 0)).true;
		setTile(range.map, 3, 8, TileType.Water);
		const north = 3 * tileWidth + 6 * tileHeight * REGION_WIDTH;
		range.map.regions[0].collider[north] = 1;
		expect(range.dismount(driver)).false;
		expect(range.view(driver)?.seats[0]).equal(driver.pony.id);
		range.map.regions[0].collider[north] = 0;
		expect(range.dismount(driver)).true;
		expect(driver.pony).include({ x: 3, y: 6 });
		expect(range.view(driver)?.seats[0]).undefined;
	});

	it('keeps storage private, releases a traveler and stops on driver disconnect', () => {
		const range = createRange();
		const driver = enter(range, 3, 7);
		const passenger = enter(range, 3, 7);
		const replacement = enter(range, 3, 7);
		expect(range.board(driver, 0)).true;
		expect(range.board(passenger, 1)).true;
		expect(range.stow(passenger, 'crate')).false;
		expect(range.stow(driver, 'crate')).true;
		expect(range.stow(driver, 'bag')).true;
		expect(range.stow(driver, 'crate')).false;
		expect(range.view(driver)?.cargo).deep.equal(['crate', 'bag']);
		expect(range.view(passenger)?.cargo).undefined;

		expect(range.steer(driver, 8, 1)).true;
		range.tick(.1);
		const { x } = range.snapshot();
		range.leave(driver);
		expect(range.view(driver)).undefined;
		range.tick(.1);
		expect(range.view(passenger)).include({ x });
		expect(range.view(passenger)?.seats).deep.equal([undefined, passenger.pony.id]);
		expect(range.steer(driver, 9, 1)).false;
		expect(range.board(replacement, 0)).true;
		expect(range.steer(replacement, 0, 1)).true;

		const destination = createServerMap('destination', MapType.None, 1, 1);
		expect(range.travel(passenger, destination)).true;
		expect(passenger.map).equal(destination);
		expect(range.view(passenger)).undefined;
		expect(range.view(replacement)?.seats).deep.equal([replacement.pony.id, undefined]);
		expect(range.view(replacement)?.cargo).deep.equal(['crate', 'bag']);
		expect(range.travel(replacement, destination)).true;
		range.tick(.1);
		expect(replacement.pony.x).equal(x + .375);
	});
});
