import { randomUUID } from 'node:crypto';
import { opaque, readRecord, writeRecord } from './editorRecords';
export { opaque } from './editorRecords';
import { join } from 'node:path';
import { objectLogicError } from '../common/logicGraph';
import type { EditorGrant, EditorLayout } from '../common/mapEditor';
import { EDITOR_GRANT_LIMIT, EDITOR_RECORD_BYTES } from './constants';
import { MapLogic } from './logic';
import { resolveBinding } from './mapActions';
import { logicConflict, prepareLayout, published, validLayout } from './editorLayout';
import type { ServerMap } from './serverInterfaces';
import type { World } from './world';

interface MapRecord {
	version: 1 | 2 | 3 | 4 | 5;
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

/** Resolve the storage key for this server and map. */
export function editorKey(world: World, map: ServerMap) {
	const instance = map.instance || '';
	return opaque(world.server.id, world.mode.id, map.id, instance, instance.startsWith('party-') ? partySession : '');
}

function validGrant(grant: EditorGrant) {
	return grant && typeof grant.id === 'string' && /^[a-f0-9]{32}$/.test(grant.id) &&
		typeof grant.name === 'string' && grant.name.length <= 128 && grant.edit === true &&
		typeof grant.bind === 'boolean' && typeof grant.publish === 'boolean' &&
		Object.keys(grant).every(k => ['id', 'name', 'edit', 'bind', 'publish'].includes(k));
}

/** Load saved map edits and grants during map initialization. */
export function restoreEditor(world: World, map: ServerMap) {
	MapLogic.captureTemplate(map);
	const key = editorKey(world, map);
	try {
		const raw = map.partyLayouts ? map.partyLayouts.get(key) : world.editorDirectory && readRecord(join(world.editorDirectory, key + '.json'), EDITOR_RECORD_BYTES);
		if (raw === undefined) return;
		const record: MapRecord = JSON.parse(raw);
		const { revision, grantRevision, current, previous, grants } = record;
		if (![1, 2, 3, 4, 5].includes(record.version) || record.key !== key || record.baseWidth !== map.width || record.baseHeight !== map.height ||
			!Number.isSafeInteger(revision) || revision < 0 || !Number.isSafeInteger(grantRevision) || grantRevision < 0 ||
			!Array.isArray(grants) || grants.length > EDITOR_GRANT_LIMIT || !grants.every(validGrant) ||
			new Set(grants.map(g => g.id)).size !== grants.length || !validLayout(current, world.mode.operations) ||
			(record.version === 1 && (current.removedScenery !== undefined || previous?.removedScenery !== undefined)) ||
			(record.version === 5) !== [current, previous].some(l => l?.scenery !== undefined) ||
			(record.version < 5 && (record.version === 4) !== [current, previous].some(l => l?.raised !== undefined)) ||
			(record.version < 3 && [current, previous].some(l => l?.objects.some(o => o.logic !== undefined))) ||
			(revision ? !previous || !validLayout(previous, world.mode.operations) : previous || current.objects.length || current.tiles.length ||
				current.raised || current.scenery || current.removedScenery?.length || current.width !== map.width || current.height !== map.height || current.offsetX || current.offsetY)) {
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

/** Save a layout or grant update for the specified editor key. */
export function saveEditor(world: World, map: ServerMap, key: string, layout?: EditorLayout, grants?: EditorGrant[]) {
	if (map.editorIssue) return map.editorIssue;
	const current = published(map);
	// A compatible live layout can still have an unavailable rollback. Never rotate that last copy away.
	if (layout) {
		for (const saved of [current, map.editor?.previous]) {
			if (!saved) continue;
			const clash = logicConflict(world, map, saved);
			if (clash) return 'Cannot replace saved revision. ' + clash;
			for (const item of saved.objects) {
				const action = resolveBinding(world.mode, item);
				const error = typeof action === 'string' ? action : item.logic && objectLogicError(item.logic, world.mode.operations)?.message;
				if (error) return 'Cannot replace saved revision. ' + error;
			}
		}
	}
	const previous = layout ? current : map.editor?.previous;
	const record: MapRecord = {
		// Require a reader that understands both the visible scene and its rollback.
		version: (layout || current).scenery || previous?.scenery ? 5 : (layout || current).raised || previous?.raised ? 4 :
			[layout || current, previous].some(l => l?.objects.some(o => o.logic)) ? 3 :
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
			const file = join(world.editorDirectory, key + '.json');
			if (!writeRecord(file, raw, map.editorStamp, EDITOR_RECORD_BYTES)) return conflict;
		}
		map.editorStamp = opaque(raw);
		return undefined;
	} catch {
		return 'Could not save the map. Check storage and any unfinished .tmp file, then retry.';
	}
}
