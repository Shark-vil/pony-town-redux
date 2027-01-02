// Run from the repository root after npm test. This measures CPU visibility work only.
require('../../../src/scripts/tests/lib');
const { performance: clock } = require('node:perf_hooks');
const { Lighting } = require('../../../src/scripts/client/lighting');

const { PONY_TYPE } = require('../../../src/scripts/common/constants');
const walls = Array.from({ length: 20 }, (_, i) => ({ type: 99, x: i + .5, y: 3, wallPart: 16 }));
const lights = Array.from({ length: 13 }, (_, i) => ({ type: 99, x: 48 + i * 40, y: 150 + (i % 3) * 12 }));
const carriers = Array.from({ length: 32 }, (_, i) => ({ type: PONY_TYPE, x: 4 + i % 8, y: 6 + (i >> 3) }));
const map = { width: 24, type: 2, entitiesDrawable: walls, geometryRevision: 0 };
const batch = { drawImage() { } };
const ambient = new Float32Array(4);

console.log('job,median_ms,p95_ms,p99_ms,max_rebuilt,masks,spans');
for (const job of ['warm', 'cold', 'moving', 'local', 'border', 'bulk', 'held', 'walking', 'crowd']) {
	const lighting = new Lighting();
	const times = [], counts = [];
	for (let i = 0; i < 130; i++) {
		const start = clock.now(), n = lighting.rebuilds;
		if (job === 'cold') lighting.cache.clear();
		if (['local', 'border', 'bulk'].includes(job)) {
			const count = job === 'bulk' ? 48 : 1;
			walls.length = 20;
			for (let j = 0; j < count; j++) {
				const x = (job === 'border' ? 8 : 1) + Math.floor(j / 6) * 2;
				walls.push({ type: 99, wallPart: 17, x, y: 3 + (i % 2) * 6 + j % 6 + .5 });
			}
			map.geometryRevision += count;
		}
		lighting.prepare(map, i * 5000, ambient);
		if (['held', 'walking', 'crowd'].includes(job)) {
			const count = job === 'crowd' ? carriers.length : 1;
			for (let j = 0; j < count; j++) {
				const e = lighting.source = carriers[j];
				const shift = job === 'held' ? 0 : i % 8;
				lighting.filter(batch, 0x916a32ff, e.x * 32 + shift, e.y * 24 - 16, 622, 467);
			}
		} else for (const e of lights) {
			lighting.source = e;
			const shift = job === 'moving' && e === lights[0] ? i % 8 : 0;
			lighting.filter(batch, 0x916a32ff, e.x + shift, e.y, 311, 233);
		}
		if (i >= 30) {
			times.push(clock.now() - start);
			counts.push(lighting.rebuilds - n);
		}
	}
	times.sort((a, b) => a - b);
	console.log([job, times[49].toFixed(3), times[94].toFixed(3), times[98].toFixed(3),
		Math.max(...counts), lighting.masks, lighting.spans].join(','));
}
process.exit(0);
