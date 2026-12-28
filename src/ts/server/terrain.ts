import { createHash } from 'crypto';
import { readFileSync } from 'fs';
import { initializeTileHeightmaps } from '../common/terrain';
import { terrainHash } from '../generated/gameplay';
import { pathTo } from './paths';

export function loadTerrain(file = pathTo('src', 'ts', 'generated', 'terrain.bin')) {
	let data: Buffer;
	try {
		data = readFileSync(file);
	} catch (error) {
		throw new Error('Cannot read terrain.bin. Run npm run build-sprites. ' + error.message);
	}

	if (createHash('sha256').update(data).digest('hex') !== terrainHash) {
		throw new Error('Invalid or outdated terrain.bin. Run npm run build-sprites to regenerate it.');
	}
	initializeTileHeightmaps(data);
}
