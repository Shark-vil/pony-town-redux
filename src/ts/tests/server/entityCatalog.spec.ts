import '../lib';
import { expect } from 'chai';
import { createHash } from 'crypto';
import { directions, fabrics, hasFabric } from '../../common/buildMaterials';
import { createEntity, getEntityKeys, getEntityTypesAndNames, getEntityType, modeEntities, placeableEntities, tree4 } from '../../common/entities';
import { Entity, EntityOptions, Season } from '../../common/interfaces';

// Replayed from 7d7ced4 without depth and triggerOn. Client entity view tests check both defaults.
const fields: (keyof Entity)[] = [
	'id', 'type', 'x', 'y', 'z', 'vx', 'vy', 'order', 'state', 'playerState', 'flags', 'timestamp',
	'serverFlags', 'colliders', 'collidersBounds', 'triggerBounds', 'triggerTall', 'bounds',
	'interactBounds', 'interactRange', 'minimap', 'interactAction', 'options', 'placementBounds', 'sortOffsetY',
];

// Compare only gameplay values. Property insertion order may differ between factories.
function sorted(value: any): any {
	if (Array.isArray(value)) return value.map(sorted);
	if (!value || typeof value !== 'object') return value;
	const result: any = {};
	for (const key of Object.keys(value).sort()) result[key] = sorted(value[key]);
	return result;
}

function record(hash: ReturnType<typeof createHash>, key: string, type: number, options: EntityOptions) {
	const entity = createEntity(type, 0x7654321, 7.125, 8.5, options, { season: Season.Summer });
	expect(entity.type).equal(type);
	const data: any = {};
	for (const field of fields) data[field] = entity[field];
	hash.update(JSON.stringify([key, sorted(data)]));
}

describe('server entity catalog from 7d7ced4', () => {
	it('preserves flags, colliders, bounds, triggers and interactions', () => {
		const hash = createHash('sha256');
		const registrations = getEntityTypesAndNames().slice(0, 713);
		expect(() => createEntity(0, 0, 0, 0, {}, { season: Season.Summer })).to.throw(/Invalid type/);
		for (const { type, name } of registrations) {
			expect(getEntityType(name)).equal(type, name);
			if (type) record(hash, 'base/' + type, type, {});
		}
		expect(hash.digest('hex')).equal('9da8ad691dffa79ac8eabbf75a34db71c211d57bb2ea964ae86bed7a1bba64ed');
	});

	it('appends the same saved mode object after the base catalog on every server', () => {
		const key = 'expedition:branch_pine';
		expect(getEntityKeys()[713]).equal(key);
		expect(getEntityType(key)).equal(713);
		expect(modeEntities.branchPine.type).equal(713);
	});

	it('uses a single collider for the tall stump and trunk of the same tree', () => {
		const [stump, trunk, crown] = tree4(10, 20, 0);
		expect(stump.collidersBounds).deep.equal({ x: -5, y: -1, w: 12, h: 6 });
		expect(trunk.colliders).undefined;
		expect(trunk.bounds).deep.equal({ x: -5, y: -36, w: 10, h: 36 });
		expect(crown.y).equal(20.5);
	});

	it('preserves builder rotations, colors and fixed seasons', () => {
		const hash = createHash('sha256');
		for (const item of placeableEntities.slice(0, 190)) {
			const seasons = item.seasonal ? [0, Season.Summer, Season.Winter] : [0];
			if (item.autumn) seasons.push(Season.Autumn);
			const colors = hasFabric(item.variant) ? fabrics.length : 0;
			for (const season of seasons) {
				for (let direction = 0; direction < (directions(item) || 1); direction++) {
					for (let color = 0; color <= colors; color++) {
						const options: EntityOptions = {};
						if (season) options.buildSeason = season;
						if (color) options.buildColor = color;
						if (direction) options.buildDirection = direction;
						record(hash, ['finish', item.type, season, direction, color].join('/'), item.type, options);
					}
				}
			}
		}
		expect(hash.digest('hex')).equal('ebc149de9a5dde43158cb24d8a079fb28e862eec61edca5a660b73a108107418');
	});
});
