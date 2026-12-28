import '../lib';
import { expect } from 'chai';
import { createPalette } from '../../graphics/paletteManager';
import { house } from '../../common/entities';
import { createAnEntity } from '../../client/entities';
import { createPalette as addPalette, fakePaletteManager, setPaletteManager } from '../../client/mixins';
import { PonyTownGame } from '../../client/game';
import { EnvironmentClock, LightData, createLightData, getLightColor, getShadowColor } from '../../client/environmentClock';
import { visualTileIndices } from '../../client/tileUtils';
import { updateTileIndices } from '../../common/terrain';
import { autoEnvironment, MapType, Season, TileType } from '../../common/interfaces';
import { createRegion } from '../../common/region';
import { DAY_LENGTH, HOUR_LENGTH } from '../../common/timeUtils';
import { createWorldMap, setRegion, setTileAtRegion } from '../../client/worldMap';
import { WHITE } from '../../common/colors';

const LIGHT_DAY = WHITE;
const LIGHT_NIGHT = 0x2b3374ff;

describe('daylight', () => {
	let lightData: LightData;

	beforeEach(() => {
		lightData = createLightData(Season.Spring);
	});

	describe('getLightColor()', () => {
		it('returns day light in day time', () => {
			expect(getLightColor(lightData, 12 * HOUR_LENGTH)).equal(LIGHT_DAY);
		});

		it('returns night light in night time', () => {
			expect(getLightColor(lightData, 0)).equal(LIGHT_NIGHT);
		});
	});
});

const seasons = [Season.Spring, Season.Summer, Season.Autumn, Season.Winter];

describe('seasonal surfaces', () => {
	it('uses neutral house and cave materials while the island shows winter', () => {
		const game = Object.create(PonyTownGame.prototype);
		game.season = Season.Winter;
		for (const type of [MapType.House, MapType.Cave, MapType.Island]) {
			game.map = { type };
			expect(game.surfaceSeason).equal(type === MapType.Island ? Season.Winter : Season.Spring);
		}
	});

	it('restores the previous palette manager when a preview fails', () => {
		setPaletteManager(undefined);
		expect(() => fakePaletteManager(() => { throw new Error('preview'); })).to.throw('preview');
		expect(addPalette(new Uint32Array(1))).undefined;
	});

	it('allocates the winter roof before the first draw and keeps indoor variants dry', () => {
		const manager = { addArray: createPalette } as any;
		try {
			const roof = createAnEntity(house.type, 1, 0, 0, {}, manager, { season: Season.Summer });
			const previous = roof.palettes![roof.palettes!.length - 1]!;
			expect(Array.from(previous.colors)).to.include(0xf2d26aff);
			fakePaletteManager(() => roof.prepareSeason!(Season.Winter));
			const winter = roof.palettes![roof.palettes!.length - 1]!;
			expect(previous.refs).equal(0);
			expect(Array.from(winter.colors)).to.include(0xf6fdffff);
			winter.u = .25;
			let drawn = false;
			roof.draw!({ drawSprite(_s: any, _c: any, p: any) { if (p === winter) drawn = p.u === .25; } } as any,
				{ season: Season.Winter } as any);
			expect(drawn).true;
			const inside = createAnEntity(house.type, 2, 0, 0, {}, manager,
				{ season: Season.Winter, surfaceSeason: Season.Spring });
			expect(inside.palettes![inside.palettes!.length - 1]!.colors).deep.equal(previous.colors);
		} finally {
			setPaletteManager(undefined);
		}
	});
});

describe('environment clock', () => {
	it('fades the rendered colors even when skipping twelve hours or interrupting the fade', () => {
		const clock = new EnvironmentClock();
		const day = { ...autoEnvironment, time: 1 };
		const night = { ...autoEnvironment, time: 2 };
		clock.sync(0, day, undefined, true);
		clock.sync(100, night);
		let red = clock.light(100) >>> 24;
		expect(red).equal(255);
		for (let t = 150; t <= 850; t += 50) {
			const next = clock.light(t) >>> 24;
			expect(red - next).within(0, 22);
			red = next;
		}
		expect(clock.light(850)).equal(getLightColor(clock.lightData, 0));
		clock.sync(900, day);
		const colors = [clock.light(1200), clock.shadow(1200)];
		clock.sync(1200, night);
		expect([clock.light(1200), clock.shadow(1200)]).deep.equal(colors);
	});

	it('approaches midnight corrections on the short arc in both directions', () => {
		const clock = new EnvironmentClock();
		for (const sign of [-1, 1]) {
			const time = DAY_LENGTH + sign * 2000;
			clock.sync(0, undefined, { time, timeFrozen: true }, true);
			clock.sync(100, undefined, { time: DAY_LENGTH - sign * 2000, timeFrozen: true });
			expect(clock.read(100)).equal(time % DAY_LENGTH);
			expect(clock.read(475)).equal(0);
			expect(clock.read(850)).equal((DAY_LENGTH - sign * 2000) % DAY_LENGTH);
		}
	});

	it('retains the current phase on a repeated correction and snaps on reconnect', () => {
		const clock = new EnvironmentClock();
		clock.sync(0, undefined, { time: 12 * HOUR_LENGTH }, true);
		clock.sync(100, undefined, { time: 4 * HOUR_LENGTH });
		const before = clock.read(400);
		clock.sync(400, undefined, { time: 6 * HOUR_LENGTH });
		expect(clock.read(400)).equal(before);
		expect(clock.read(1200)).equal(6 * HOUR_LENGTH + 800);
		clock.sync(1300, undefined, { time: 10, timeFrozen: true, frozenHour: 0 }, true);
		expect(clock.read(1300)).equal(0);
		expect(clock.read(5000)).equal(0);
	});

	it('keeps server phase through pause, resume, suspension and different frame rates', () => {
		const clock = new EnvironmentClock();
		const paused = { ...autoEnvironment, time: 5, pausedAt: 8.5 };
		const time = Date.UTC(2026, 11, 27);
		for (const step of [7, 33, 1000]) {
			clock.sync(0, undefined, { time, timeSpeed: 2 }, true);
			clock.sync(100, paused);
			for (let t = 100; t < 900; t += step) clock.read(t);
			expect(clock.read(900)).equal(8.5 * HOUR_LENGTH);
			clock.sync(1000, paused, { time: time + 2000, timeSpeed: 2 });
			expect(clock.read(2000)).equal(8.5 * HOUR_LENGTH);
			clock.sync(2000, autoEnvironment);
			expect(clock.read(DAY_LENGTH + 3000)).equal((time + 6000) % DAY_LENGTH);
		}
	});

	it('bounds channel changes over a complete day, including every stop and wrap', () => {
		for (const season of seasons) {
			const data = createLightData(season);
			for (const evaluate of [getLightColor, getShadowColor]) {
				let previous = evaluate(data, 0);
				let largest = 0;
				for (let t = 100; t <= DAY_LENGTH; t += 100) {
					const color = evaluate(data, t);
					for (let shift = 0; shift < 32; shift += 8) {
						largest = Math.max(largest, Math.abs((color >>> shift & 255) - (previous >>> shift & 255)));
					}
					previous = color;
				}
				expect(largest).at.most(1);
				expect(previous).equal(evaluate(data, 0));
			}
		}
	});
});

describe('winter island shores', () => {
	it('joins mixed ice and water across regions without changing terrain or height indices', () => {
		const map = createWorldMap({ type: MapType.Island, flags: 0, regionsX: 3, regionsY: 1, defaultTile: TileType.Water });
		const regions = [0, 1, 2].map(x => createRegion(x, 0));
		for (const region of regions) {
			region.tiles.fill(TileType.Ice);
			region.randoms.fill(0);
			setRegion(map, region.x, 0, region);
		}
		const [left, right, distant] = regions;
		const update = () => regions.forEach(r => { if (r.tilesDirty) updateTileIndices(r, map); });
		update();
		const ice = regions.map(r => r.tileIndices.slice());
		const far = visualTileIndices(distant, map, Season.Winter);
		for (const type of [TileType.Water, TileType.WalkableWater, TileType.Boat]) {
			setTileAtRegion(map, 0, 0, 7, 3, type);
			update();
			const original = left.tileIndices.slice();
			expect(original[31]).not.equal(ice[0][31]);
			expect(right.tileIndices[24]).not.equal(ice[1][24]);
			for (const season of [Season.Winter, ...seasons, Season.Spring]) {
				const frozen = season === Season.Winter;
				expect(visualTileIndices(left, map, season)).deep.equal(frozen ? ice[0] : original);
				expect(visualTileIndices(right, map, season)).deep.equal(frozen ? ice[1] : right.tileIndices);
			}
			expect(left.tiles[31]).equal(type);
			expect(left.tileIndices).deep.equal(original);
		}
		setTileAtRegion(map, 0, 0, 7, 3, TileType.Dirt);
		update();
		expect(visualTileIndices(right, map, Season.Winter)[24]).not.equal(ice[1][24]);
		expect(visualTileIndices(distant, map, Season.Winter)).equal(far);
		for (const type of [MapType.None, MapType.House, MapType.Cave]) {
			map.type = type;
			expect(visualTileIndices(left, map, Season.Winter)).equal(left.tileIndices);
		}
	});
});
