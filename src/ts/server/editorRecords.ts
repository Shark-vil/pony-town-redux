import { isUtf8 } from 'node:buffer';
import { createHash } from 'node:crypto';
import { closeSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

/** Produce a stable 32-character hexadecimal record key from an ordered list of strings. */
export function opaque(...values: string[]) {
	return createHash('sha256').update(JSON.stringify(values)).digest('hex').slice(0, 32);
}

export function readRecord(file: string, limit: number) {
	try {
		if (statSync(file).size > limit) throw new Error('Map record too large');
		const bytes = readFileSync(file);
		if (bytes.length > limit || !isUtf8(bytes)) throw new Error('Invalid map record');
		return bytes.toString('utf8');
	} catch (e) {
		if (e.code === 'ENOENT') return undefined;
		throw e;
	}
}

export function writeRecord(file: string, raw: string, stamp: string | undefined, limit: number) {
	if (Buffer.byteLength(raw) > limit) throw new Error('Map record too large');
	mkdirSync(dirname(file), { recursive: true });
	const temp = file + '.tmp';
	// Exclusive staging serializes writers. Check the exact loaded bytes before replacing the file.
	const fd = openSync(temp, 'wx', 0o600);
	let moved = false;
	try {
		try {
			const last = readRecord(file, limit);
			if ((last === undefined ? undefined : opaque(last)) !== stamp) return false;
			writeFileSync(fd, raw);
			fsyncSync(fd);
		} finally {
			closeSync(fd);
		}
		renameSync(temp, file);
		moved = true;
	} finally {
		if (!moved) unlinkSync(temp);
	}
	return true;
}
