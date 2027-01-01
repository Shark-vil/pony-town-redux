import { createHash, randomUUID } from 'node:crypto';
import { closeSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { EditorGrant, EditorLayout } from '../common/mapEditor';
import { EDITOR_GRANT_LIMIT, EDITOR_RECORD_BYTES } from './constants';
import { prepareLayout, published, validLayout } from './editorLayout';
import type { ServerMap } from './serverInterfaces';
import type { World } from './world';

interface MapRecord {
	version: 1 | 2 | 3;
	key: string;
	baseWidth: number;
	baseHeight: number;
	grants: EditorGrant[];
	grantRevision: number;
	revision: number;
	current: EditorLayout;
	previous?: EditorLayout;
}

const partySession = randomUUID();
export function opaque(...values: string[]) {
	return createHash('sha256').update(JSON.stringify(values)).digest('hex').slice(0, 32);
}

export function editorKey(world: World, map: ServerMap) {
	const instance = map.instance || '';
	return opaque(world.server.id, world.mode.id, map.id, instance, instance.startsWith('party-') ? partySession : '');
}

function read(file: string) {
	try {
		if (statSync(file).size > EDITOR_RECORD_BYTES) throw new Error('Map record too large');
		return readFileSync(file, 'utf8');
	} catch (e) {
		if (e.code === 'ENOENT') return undefined;
		throw e;
	}
}

function validGrant(grant: EditorGrant) {
	return grant && typeof grant.id === 'string' && /^[a-f0-9]{32}$/.test(grant.id) &&
		typeof grant.name === 'string' && grant.name.length <= 128 && grant.edit === true &&
		typeof grant.bind === 'boolean' && typeof grant.publish === 'boolean' &&
		Object.keys(grant).every(k => ['id', 'name', 'edit', 'bind', 'publish'].includes(k));
}

export function restoreEditor(world: World, map: ServerMap) {
	const key = editorKey(world, map);
	try {
		const raw = map.partyLayouts ? map.partyLayouts.get(key) : world.editorDirectory && read(join(world.editorDirectory, key + '.json'));
		if (raw === undefined) return;
		const record: MapRecord = JSON.parse(raw);
		const { revision, grantRevision, current, previous, grants } = record;
		if (![1, 2, 3].includes(record.version) || record.key !== key || record.baseWidth !== map.width || record.baseHeight !== map.height ||
			!Number.isSafeInteger(revision) || revision < 0 || !Number.isSafeInteger(grantRevision) || grantRevision < 0 ||
			!Array.isArray(grants) || grants.length > EDITOR_GRANT_LIMIT || !grants.every(validGrant) ||
			new Set(grants.map(g => g.id)).size !== grants.length || !validLayout(current, world.mode.operations) ||
			(record.version === 1 && (current.removedScenery !== undefined || previous?.removedScenery !== undefined)) ||
			(record.version !== 3 && [current, previous].some(l => l?.objects.some(o => o.logic !== undefined))) ||
			(revision ? !previous || !validLayout(previous, world.mode.operations) : previous || current.objects.length || current.tiles.length ||
				current.removedScenery?.length || current.width !== map.width || current.height !== map.height || current.offsetX || current.offsetY)) {
			throw new Error('Invalid map revision');
		}
		if (revision) {
			const install = prepareLayout(world, map, current, revision, previous);
			if (typeof install === 'string') {
				map.editorIssue = install + ' Saved revision preserved.';
				return;
			}
			const error = install();
			if (error) throw new Error(error);
		}
		map.editorGrants = grants;
		map.editorGrantRevision = grantRevision;
		map.editorStamp = opaque(raw);
	} catch {
		map.editorIssue = 'Cannot load the saved map revision. Check the original file and restart. Publishing disabled.';
	}
}

export function saveEditor(world: World, map: ServerMap, key: string, layout?: EditorLayout, grants?: EditorGrant[]) {
	if (map.editorIssue) return map.editorIssue;
	const current = published(map);
	const previous = layout ? current : map.editor?.previous;
	const record: MapRecord = {
		// Older releases reject version 3 instead of dropping authored logic.
		version: [layout || current, previous].some(l => l?.objects.some(o => o.logic)) ? 3 :
			(layout || current).removedScenery || previous?.removedScenery ? 2 : 1,
		key, baseWidth: map.editor?.baseWidth || map.width, baseHeight: map.editor?.baseHeight || map.height,
		grants: grants || map.editorGrants || [], grantRevision: (map.editorGrantRevision || 0) + Number(!!grants),
		revision: (map.editor?.revision || 0) + Number(!!layout), current: layout || current,
		previous,
	};
	const raw = JSON.stringify(record);
	if (!record.grants.every(validGrant) || Buffer.byteLength(raw) > EDITOR_RECORD_BYTES) return 'Invalid or oversized map revision.';
	const conflict = 'Map record changed on disk. Reload the server before publishing.';
	try {
		if (map.partyLayouts) {
			// A party exists only for this process. Retain its edits across idle map disposal.
			map.partyLayouts.set(key, raw);
		} else if (world.editorDirectory) {
			mkdirSync(world.editorDirectory, { recursive: true });
			const file = join(world.editorDirectory, key + '.json');
			const temp = file + '.tmp';
			// Exclusive staging serializes writers. Check the exact loaded bytes before replacing the file.
			const fd = openSync(temp, 'wx', 0o600);
			let moved = false;
			try {
				try {
					const last = read(file);
					if ((last === undefined ? undefined : opaque(last)) !== map.editorStamp) return conflict;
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
		}
		map.editorStamp = opaque(raw);
		return undefined;
	} catch {
		return 'Could not save the map. Check storage and any unfinished .tmp file, then retry.';
	}
}
