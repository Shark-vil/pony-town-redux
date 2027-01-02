import { pathTo } from './paths';
import { loadTerrain } from './terrain';
import { performance } from 'perf_hooks';
import { World } from './world';
import { create } from './reporter';
import { logger } from './logger';
import { SERVER_FPS } from '../common/constants';
import { ServerConfig } from './adminInterfaces';
import { timingReset, timingStart, timingEnd } from './timing';
import { createPerfRecording } from './perfRecording';
import { getWorldPerfStats } from './worldPerfStats';

export function start(world: World, server: ServerConfig, local: boolean) {
	loadTerrain();
	world.editorDirectory = pathTo('settings', 'map-editor');
	world.mode.install(world);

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
