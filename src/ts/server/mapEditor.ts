import { cloneDeep, isEqual } from 'lodash';
import { randomUUID } from 'node:crypto';
import { isAdmin } from '../common/accountUtils';
import { elevate } from '../common/elevation';
import { cat } from '../common/entities';
import { MAX_FLOOR_AREA } from '../common/interfaces';
import { copyCount, editorTiles } from '../common/mapEditor';
import type { EditorAccess, EditorGrant, EditorLayout, EditorRequest, EditorResult, MapObject } from '../common/mapEditor';
import { toScreenX, toScreenY } from '../common/positionUtils';
import { EDITOR_GRANT_LIMIT, EDITOR_HISTORY_LIMIT, EDITOR_PAINT_LIMIT, HOUSE_ENTITY_LIMIT } from './constants';
import { findAccount } from './db';
import { logger } from './consoleLogger';
import { IClient, ServerMap } from './serverInterfaces';
import { dockObjects, dockPlan } from './editorDocks';
import { checkElevation, defaults, prepareLayout, published, resize, scene, validObject } from './editorLayout';
import { changeScenery, removeScenery, restoreScenery, visibleScenery } from './editorScenery';
import { describeOperation, resolveBinding } from './mapActions';
import { editorKey, opaque, saveEditor } from './editorStorage';
import type { World } from './world';

const denied = { error: 'Map editor access required.' };
const bindRequired = { error: 'Bind permission required to change, move, duplicate or remove a bound object, route or native interaction.' };
const stale = { error: 'Map or draft changed. Reopen Map editor.' };
const invalid = { error: 'Invalid map edit.' };
export { editorKey };

/** Resolve editing capabilities for the supplied client and map. No access returns null. */
export function editorAccess(world: World, map: ServerMap, client: IClient): EditorAccess | null {
	// A visitor can have an explicit grant without gaining the owner's island tools.
	if (client.playerView || map.admit) return null;
	const manage = isAdmin(client.account);
	if (!manage && !map.editorGrants?.length) return null;
	const key = editorKey(world, map);
	const id = opaque(key, client.accountId);
	const grant = map.editorGrants?.find(g => g.id === id);
	if (!manage && !grant?.edit) return null;
	const scope = map.instance?.startsWith('party-') ? 'party' : 'private';
	return {
		server: world.server.id, map: map.id, instance: map.instance ? scope + ' ' + key.slice(0, 8) : 'public',
		key, revision: map.editor?.revision || 0, manage, edit: true, bind: manage || !!grant?.bind, publish: manage || !!grant?.publish,
		rollback: !!map.editor?.previous, issue: map.editorIssue,
	};
}

/** Send the latest map editor permissions to this client. */
export function refreshEditorAccess(world: World, client: IClient, map = client.map) {
	client.editorDraft = undefined;
	client.editorAccess(editorAccess(world, map, client));
}

function people(world: World, map: ServerMap, key: string, client: IClient) {
	const list = new Map((map.editorGrants || []).map(grant => [grant.id, grant]));
	for (const other of world.clients) {
		if (other === client || other.map !== map || !other.isConnected || other.offline || isAdmin(other.account)) continue;
		const id = opaque(key, other.accountId);
		const name = other.characterName;
		list.set(id, { edit: false, bind: false, publish: false, ...list.get(id), id, name });
	}
	return [...list.values()];
}

function grant(world: World, map: ServerMap, key: string, client: IClient, request: Extract<EditorRequest, { action: 'grant' }>) {
	const { id, rights } = request;
	const target = people(world, map, key, client).find(p => p.id === id);
	if (!target || !rights || typeof rights.edit !== 'boolean' || typeof rights.bind !== 'boolean' ||
		typeof rights.publish !== 'boolean' || (!rights.edit && (rights.bind || rights.publish))) return invalid;
	const grants: EditorGrant[] = (map.editorGrants || []).filter(g => g.id !== id);
	if (rights.edit) {
		if (grants.length >= EDITOR_GRANT_LIMIT) return { error: 'Creator limit reached.' };
		grants.push({ id, name: target.name, edit: true, bind: rights.bind, publish: rights.publish });
	}
	const error = saveEditor(world, map, key, undefined, grants);
	if (error) return { error };
	map.editorGrants = grants;
	map.editorGrantRevision = (map.editorGrantRevision || 0) + 1;
	for (const other of world.clients) {
		if (other.map === map && opaque(key, other.accountId) === id) refreshEditorAccess(world, other);
	}
	return { people: people(world, map, key, client) };
}

// A plain origin shift keeps every bound copy in the same place relative to the template.
function sameBindings(map: ServerMap, source: EditorLayout, target: EditorLayout) {
	const bindings = (layout: EditorLayout) => layout.objects.filter(o => o.binding || o.logic)
		.concat([...visibleScenery(map, layout).values()].filter(o => {
			const site = map.editorScenery?.get(o.source);
			return site?.bindings || site?.crop || site?.parts.some(p => p.type === cat.type) || map.editorSigns?.has(o.source) || map.docks?.get(o.source)?.route;
		}));
	const bound = new Map(bindings(source).map(o => [o.id, o]));
	// Match roundPosition at installation. A shift and its inverse can introduce rounding errors in tile coordinates.
	const dx = toScreenX(target.offsetX - source.offsetX), dy = toScreenY(target.offsetY - source.offsetY);
	for (const item of bindings(target)) {
		const old = bound.get(item.id);
		if (!old || toScreenX(item.x) - toScreenX(old.x) !== dx || toScreenY(item.y) - toScreenY(old.y) !== dy ||
			!isEqual(item, { ...old, x: item.x, y: item.y })) return false;
		bound.delete(item.id);
	}
	return !bound.size;
}

function publish(world: World, map: ServerMap, access: EditorAccess, layout: EditorLayout): EditorResult {
	if (map.editorIssue) return { error: map.editorIssue };
	if (!access.bind && !sameBindings(map, published(map), layout)) return bindRequired;
	if (world.mapSwitchQueue.some(q => q.map === map || q.client.map === map) ||
		world.clients.some(c => c.map === map && (c.isSwitchingMap || c.loading))) {
		return { error: 'A player is changing maps. Retry in a moment.' };
	}
	// Even failed publications can walk the full collider grid. Share the budget across authors.
	if (world.now && world.editorCheckAt === world.now) return { error: 'Another map was checked this tick. Retry in a moment.' };
	world.editorCheckAt = world.now;
	const install = prepareLayout(world, map, layout, access.revision + 1, published(map));
	if (typeof install === 'string') return { error: install };
	try {
		const error = install(() => saveEditor(world, map, access.key, layout));
		if (error) return { error };
		world.refreshPublishedMap(map);
		return {};
	} catch (cause) {
		// The durable revision already includes its predecessor. Never overwrite a later writer on recovery.
		logger.error('Failed to finish map publication', cause);
		map.editorIssue = 'Revision saved but not fully installed. Restart the map before publishing again.';
		world.cancelMapInteractions(map);
		return { error: map.editorIssue };
	}
}

function duplicateObject(source: MapObject, width: number) {
	const copy = cloneDeep(source);
	copy.id = randomUUID();
	copy.x += copy.x + 2 < width ? 2 : -2;
	if (copy.binding?.graph) copy.binding.graph.id = copy.id;
	// Keep Find by key pointing to its authored targets, including the original.
	if (copy.logic) delete copy.logic.key;
	return copy;
}

function edit(world: World, map: ServerMap, client: IClient, access: EditorAccess, request: EditorRequest): EditorResult {
	if (request.action === 'open') {
		const initial = published(map);
		client.editorDraft = { map, token: randomUUID(), cursor: 0, initial, history: [initial] };
		const operations = access.bind ? world.mode.operations?.map(describeOperation) : undefined;
		return { token: client.editorDraft.token, scene: scene(world, map, client, initial), layout: initial, operations };
	}
	const draft = client.editorDraft;
	if (!draft || draft.map !== map || draft.token !== request.token) return stale;
	const { history, cursor } = draft;
	const layout = history[cursor];
	let next: EditorLayout | undefined;
	let destination = cursor;
	let selected: string | undefined;
	let result: EditorResult = {};
	switch (request.action) {
		case 'close':
			client.editorDraft = undefined;
			return {};
		case 'people':
			if (!access.manage) return denied;
			result.people = people(world, map, access.key, client);
			break;
		case 'grant':
			if (!access.manage) return denied;
			if (draft.grantRevision !== (map.editorGrantRevision || 0)) {
				return { error: 'Access changed. Refresh players before saving.' };
			}
			result = grant(world, map, access.key, client, request);
			if (result.error) return result;
			break;
		case 'publish':
		case 'rollback': {
			if (!access.publish) return denied;
			const target = request.action === 'publish' ? layout : map.editor?.previous;
			if (request.confirm !== true || !target || target === draft.initial) return invalid;
			return publish(world, map, access, target);
		}
		case 'defaults':
		case 'revert':
		case 'restore': {
			if (request.confirm !== true) return invalid;
			if (request.action === 'restore') {
				const restored = restoreScenery(map, layout, request.id);
				if (typeof restored === 'string') return { error: restored };
				next = restored;
				selected = request.id;
			} else {
				next = request.action === 'revert' ? draft.initial : defaults(map);
			}
			if (isEqual(next, draft.initial)) next = draft.initial;
			if (next === layout || next !== draft.initial && isEqual(next, layout)) return { error: 'The draft already matches.' };
			break;
		}
		case 'previewResize':
		case 'resize': {
			const { edge, regions } = request;
			const change = resize(map, layout, edge, regions);
			if (!change) return { error: 'Choose a valid edge and size within the region limits.' };
			if (change.next.raised) {
				const { error } = checkElevation(world, map, change.next);
				if (error) change.impact.blocked.push(error);
			}
			if (request.action === 'previewResize') {
				draft.preview = { edge, regions };
				result.impact = change.impact;
			} else {
				if (draft.preview?.edge !== edge || draft.preview.regions !== regions ||
					(change.impact.removedTiles && request.confirm !== true)) return { error: 'Preview and confirm this resize first.' };
				if (change.impact.blocked.length) return { error: 'Cannot crop ' + change.impact.blocked[0] + '. Preview again.' };
				next = change.next;
			}
			break;
		}
		case 'elevate': {
			const change = elevate(layout, request);
			if (typeof change === 'string') return { error: change };
			next = change;
			break;
		}
		case 'unpaint':
		case 'paint': {
			const { x, y, w, h } = request;
			if (![x, y, w, h].every(Number.isInteger) || x < 0 || y < 0 || w < 1 || h < 1 || w * h > MAX_FLOOR_AREA ||
				x + w > layout.width || y + h > layout.height) return invalid;
			const tiles = layout.tiles.filter(([tx, ty]) => tx < x || ty < y || tx >= x + w || ty >= y + h);
			if (layout.raised?.some(n => n % layout.width >= x && n % layout.width < x + w &&
				Math.floor(n / layout.width) >= y && Math.floor(n / layout.width) < y + h))
				return { error: 'Lower raised ground before painting it.' };
			if (request.action === 'unpaint') {
				if (tiles.length === layout.tiles.length) return { error: 'There is no paint here.' };
				next = { ...layout, tiles };
				break;
			}
			const { tile } = request;
			if (!editorTiles.some(t => t.type === tile)) return invalid;
			const dock = dockPlan(map, layout);
			for (let ty = y; ty < y + h; ty++) {
				for (let tx = x; tx < x + w; tx++) {
					if (dock.surface.has(tx + ty * layout.width)) return { error: 'Move the dock before painting its surface.' };
				}
			}
			if (tiles.length + w * h + (layout.raised?.length || 0) > EDITOR_PAINT_LIMIT) return { error: 'Painted tile limit reached.' };
			for (let ty = y; ty < y + h; ty++) {
				for (let tx = x; tx < x + w; tx++) tiles.push([tx, ty, tile]);
			}
			next = { ...layout, tiles };
			break;
		}
		case 'place': {
			if (copyCount(layout) >= HOUSE_ENTITY_LIMIT) return { error: 'Object limit reached.' };
			const item: MapObject = {
				id: randomUUID(), x: request.x, y: request.y, sprite: request.sprite, label: '', collision: 'sprite', range: 4,
			};
			if (!validObject(item, layout)) return invalid;
			selected = item.id;
			next = { ...layout, objects: [...layout.objects, item] };
			break;
		}
		case 'duplicate':
		case 'change':
		case 'remove': {
			const id = request.action === 'change' ? request.object?.id : request.id;
			const current = visibleScenery(map, layout).get(id);
			if (current) {
				if (request.action === 'remove') next = removeScenery(layout, id);
				else {
					const changed = changeScenery(map, layout, current, request.action === 'change' ? request.object : undefined);
					if (typeof changed === 'string') return { error: changed };
					next = changed.next;
					selected = changed.selected;
				}
				break;
			}
			const index = layout.objects.findIndex(item => item.id === id);
			if (index === -1) return { error: 'Select an object in this draft.' };
			const objects = layout.objects.slice();
			const scripted = (o: MapObject) => !!(o.binding || o.logic);
			if (!access.bind && (scripted(objects[index]) || request.action === 'change' && scripted(request.object))) return bindRequired;
			if (request.action === 'remove') objects.splice(index, 1);
			else {
				if (request.action === 'duplicate' && copyCount(layout) >= HOUSE_ENTITY_LIMIT) return { error: 'Object limit reached.' };
				const item = request.action === 'change' ? request.object : duplicateObject(objects[index], layout.width);
				const action = resolveBinding(world.mode, item);
				if (typeof action === 'string') return { error: action };
				if (!validObject(item, layout, world.mode.operations)) return { error: 'Check the sprite, position, label, collision and use range.' };
				const logicKey = item.logic?.key;
				if (logicKey !== undefined && objects.some((o, i) => i !== index && o.logic?.key === logicKey))
					return { error: 'Logic key ' + logicKey + ' is already used in this map.' };
				if (request.action === 'duplicate') objects.push(item);
				else objects[index] = item;
				selected = item.id;
			}
			next = { ...layout, objects };
			break;
		}
		case 'undo':
			if (!cursor) return { error: 'Nothing to undo.' };
			destination--;
			break;
		case 'redo':
			if (cursor === history.length - 1) return { error: 'Nothing to redo.' };
			destination++;
			break;
		case 'playtest':
			result.scene = scene(world, map, client, layout);
			break;
		default: return invalid;
	}
	if (!access.bind && (next || destination !== cursor) && !sameBindings(map, draft.initial, next || history[destination])) return bindRequired;
	// Preserve old painted decks when loading or rolling back. Newly covered cells must be clear.
	if (next && selected && map.docks?.has(selected) && layout.tiles.length) {
		const before = dockPlan(map, layout).surface;
		const after = dockPlan(map, next).surface;
		for (const [x, y] of layout.tiles) {
			const n = x + y * layout.width;
			if (!before.has(n) && after.has(n)) return { error: 'Clear paint under the original surface first.' };
		}
	}
	if (next?.raised && request.action !== 'revert' && request.action !== 'resize' && request.action !== 'paint' && request.action !== 'unpaint') {
		const { error } = checkElevation(world, map, next);
		if (error) return { error };
	}
	draft.cursor = destination;
	if (next) {
		history.length = cursor + 1;
		history.push(next);
		if (history.length > EDITOR_HISTORY_LIMIT + 1) history.shift();
		draft.cursor = history.length - 1;
	}
	const current = history[draft.cursor];
	if (!result.impact) draft.preview = undefined;
	if (current.width !== layout.width || current.height !== layout.height || current.offsetX !== layout.offsetX ||
		current.offsetY !== layout.offsetY || (current !== layout && !!map.docks && !isEqual(dockObjects(map, layout), dockObjects(map, current))) ||
		request.action === 'defaults' || request.action === 'revert' || request.action === 'restore') {
		result.scene = scene(world, map, client, current);
	}
	if (result.people) draft.grantRevision = map.editorGrantRevision || 0;
	draft.token = randomUUID();
	return {
		...result, token: draft.token, layout: result.people ? undefined : history[draft.cursor], selected,
		dirty: history[draft.cursor] !== draft.initial, undo: !!draft.cursor, redo: draft.cursor < history.length - 1,
	};
}

/** Validate and process a map editing request for the connected player's current map. */
export async function manageEditor(world: World, client: IClient, request: EditorRequest): Promise<EditorResult> {
	const { map, accountId, characterId, pony, party, interactionRevision } = client;
	const current = () => client.isConnected && !client.offline && !client.loading && !client.isSwitchingMap &&
		client.accountId === accountId && client.characterId === characterId && client.pony === pony && pony.client === client &&
		client.interactionRevision === interactionRevision &&
		world.clientsByAccount.get(accountId) === client && client.party === party && client.map === map && world.maps.includes(map);
	if (!request || Object.getPrototypeOf(request) !== Object.prototype || !current() || client.editorPending) return stale;
	const before = editorAccess(world, map, client);
	if (!before) return denied;
	if (request.key !== before.key || request.revision !== before.revision) return stale;
	client.editorPending = true;
	try {
		if (before.manage && !isAdmin(await findAccount(accountId, 'roles') || {})) {
			client.editorDraft = undefined;
			client.editorAccess(null);
			return denied;
		}
		const access = current() && editorAccess(world, map, client);
		if (!access || access.key !== request.key || access.revision !== request.revision || access.manage !== before.manage) return stale;
		return edit(world, map, client, access, request);
	} finally {
		client.editorPending = false;
	}
}
