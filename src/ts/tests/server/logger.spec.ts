import '../lib';
import { expect } from 'chai';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { createDailyLogger } from '../../server/logger';

describe('daily logger', () => {
	it('prepares the directory synchronously and preserves existing logs', () => {
		const directory = mkdtempSync(join(tmpdir(), 'pony-logger-'));
		const root = join(directory, 'logs');
		const previous = join(root, 'info.20260101.log');
		try {
			createDailyLogger(root);
			expect(existsSync(root)).true;
			writeFileSync(previous, 'previous entry');
			createDailyLogger(root);
			expect(readFileSync(previous, 'utf8')).equal('previous entry');
		} finally {
			rmSync(directory, { recursive: true, force: true });
		}
	});
});
