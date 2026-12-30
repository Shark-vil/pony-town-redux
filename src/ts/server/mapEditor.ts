import { createHash, randomUUID } from 'node:crypto';
import { isAdmin } from '../common/accountUtils';
import { PONY_TYPE } from '../common/constants';
import { getEntityType, placeableEntities } from '../common/entities';
import { EntityFlags, houseTiles, MAX_FLOOR_AREA } from '../common/interfaces';
import type { EditorAccess, EditorGrant, EditorLayout, EditorRequest, EditorResult, EditorScene, MapObject } from '../common/mapEditor';
import { EDITOR_GRANT_LIMIT, EDITOR_HISTORY_LIMIT, EDITOR_PAINT_LIMIT, HOUSE_ENTITY_LIMIT } from './constants';
import { findAccount } from './db';
import { IClient, ServerMap } from './serverInterfaces';
import { serializeMap } from './serverMap';
import type { World } from './world';

const denied = { error: 'Map editor access required.' };
const stale = { error: 'Map or draft changed. Reopen Map editor.' };
const invalid = { error: 'Invalid map edit.' };
const available = new Set(placeableEntities.map(item => item.type));

// A party's numeric ID can be reused after restart. A new party must never inherit that instance.
const partySession = randomUUID();
function opaque(...values: string[]) {
	return createHash('sha256').update(JSON.stringify(values)).digest('hex').slice(0, 32);
}

export function editorKey(world: World, map: ServerMap) {
	const instance = map.instance || '';
	return opaque(world.server.id, world.mode.id, map.id, instance, instance.startsWith('party-') ? partySession : '');
}

export function editorAccess(world: World, map: ServerMap, client: IClient): EditorAccess | null {
	// A visitor can have an explicit grant without gaining the owner's island tools.
	if (client.playerView) return null;
	const manage = isAdmin(client.account);
	if (!manage && !map.editorGrants?.length) return null;
	const key = editorKey(world, map);
	const id = opaque(key, client.accountId);
	const grant = map.editorGrants?.find(g => g.id === id);
	if (!manage && !grant?.edit) return null;
	const scope = map.instance?.startsWith('party-') ? 'party' : 'private';
	return {
		server: world.server.id, map: map.id, instance: map.instance ? scope + ' ' + key.slice(0, 8) : 'public',
		key, revision: 0, manage, edit: true, bind: manage || !!grant?.bind, publish: manage || !!grant?.publish,
	};
}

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
	map.editorGrants = grants;
	map.editorGrantRevision = (map.editorGrantRevision || 0) + 1;
	for (const other of world.clients) {
		if (other.map === map && opaque(key, other.accountId) === id) refreshEditorAccess(world, other);
	}
	return { people: people(world, map, key, client) };
}

function scene(world: World, map: ServerMap, client: IClient): EditorScene {
	const scenery: EditorScene['scenery'] = [];
	for (const region of map.regions) {
		for (const e of region.entities) {
			if (e.client || e.type === PONY_TYPE || (e.flags & EntityFlags.Debug)) continue;
			// Do not leak player or controller options through the map preview.
			const { wall, buildColor, buildDirection, buildSeason } = e.options || {};
			if (wall || buildColor || buildDirection || buildSeason) {
				scenery.push([e.type, e.x, e.y, { wall, buildColor, buildDirection, buildSeason }]);
			} else scenery.push([e.type, e.x, e.y]);
		}
	}
	return {
		width: map.width, height: map.height, tiles: serializeMap(map).tiles!, defaultTile: map.defaultTile,
		type: map.type, season: map.state.environment?.season || world.season, scenery, x: client.pony.x, y: client.pony.y,
	};
}

function validObject(item: MapObject, map: ServerMap) {
	return !!item && typeof item.id === 'string' && /^[\da-f-]{36}$/.test(item.id) &&
		typeof item.sprite === 'string' && available.has(getEntityType(item.sprite)) &&
		Number.isFinite(item.x) && item.x >= 0 && item.x < map.width && Number.isFinite(item.y) && item.y >= 0 && item.y < map.height &&
		typeof item.label === 'string' && item.label.length <= 48 && !/[\x00-\x1f\x7f]/.test(item.label) &&
		['sprite', 'pass', 'block'].includes(item.collision) && Number.isInteger(item.range) && item.range >= 1 && item.range <= 5 &&
		Object.keys(item).every(k => ['id', 'sprite', 'x', 'y', 'label', 'collision', 'range'].includes(k));
}

function edit(world: World, map: ServerMap, client: IClient, access: EditorAccess, request: EditorRequest): EditorResult {
	if (request.action === 'open') {
		const initial: EditorLayout = { tiles: [], objects: [] };
		client.editorDraft = { map, token: randomUUID(), cursor: 0, initial, history: [initial] };
		return { token: client.editorDraft.token, scene: scene(world, map, client), layout: initial };
	}
	const draft = client.editorDraft;
	if (!draft || draft.map !== map || draft.token !== request.token) return stale;
	const { history, cursor } = draft;
	const layout = history[cursor];
	let next: EditorLayout | undefined;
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
		case 'paint': {
			const { x, y, w, h, tile } = request;
			if (![x, y, w, h].every(Number.isInteger) || x < 0 || y < 0 || w < 1 || h < 1 || w * h > MAX_FLOOR_AREA ||
				x + w > map.width || y + h > map.height || !houseTiles.some(t => t.type === tile)) return invalid;
			const tiles = layout.tiles.filter(([tx, ty]) => tx < x || ty < y || tx >= x + w || ty >= y + h);
			if (tiles.length + w * h > EDITOR_PAINT_LIMIT) return { error: 'Painted tile limit reached.' };
			for (let ty = y; ty < y + h; ty++) {
				for (let tx = x; tx < x + w; tx++) tiles.push([tx, ty, tile]);
			}
			next = { ...layout, tiles };
			break;
		}
		case 'place': {
			if (layout.objects.length >= HOUSE_ENTITY_LIMIT) return { error: 'Object limit reached.' };
			const item: MapObject = {
				id: randomUUID(), x: request.x, y: request.y, sprite: request.sprite, label: '', collision: 'sprite', range: 4,
			};
			if (!validObject(item, map)) return invalid;
			selected = item.id;
			next = { ...layout, objects: [...layout.objects, item] };
			break;
		}
		case 'change':
		case 'remove': {
			const id = request.action === 'remove' ? request.id : request.object?.id;
			const index = layout.objects.findIndex(item => item.id === id);
			if (index === -1) return { error: 'Select an object in this draft.' };
			const objects = layout.objects.slice();
			if (request.action === 'remove') objects.splice(index, 1);
			else {
				if (!validObject(request.object, map)) return { error: 'Check the sprite, position, label, collision and use range.' };
				objects[index] = request.object;
				selected = id;
			}
			next = { ...layout, objects };
			break;
		}
		case 'undo':
			if (!cursor) return { error: 'Nothing to undo.' };
			draft.cursor--;
			break;
		case 'redo':
			if (cursor === history.length - 1) return { error: 'Nothing to redo.' };
			draft.cursor++;
			break;
		case 'playtest':
			result.scene = scene(world, map, client);
			break;
		default: return invalid;
	}
	if (next) {
		history.length = cursor + 1;
		history.push(next);
		if (history.length > EDITOR_HISTORY_LIMIT + 1) history.shift();
		draft.cursor = history.length - 1;
	}
	if (result.people) draft.grantRevision = map.editorGrantRevision || 0;
	draft.token = randomUUID();
	return {
		...result, token: draft.token, layout: result.people ? undefined : history[draft.cursor], selected,
		dirty: history[draft.cursor] !== draft.initial, undo: !!draft.cursor, redo: draft.cursor < history.length - 1,
	};
}

export async function manageEditor(world: World, client: IClient, request: EditorRequest): Promise<EditorResult> {
	const { map, accountId, characterId, pony, party } = client;
	const current = () => client.isConnected && !client.offline && !client.loading && !client.isSwitchingMap &&
		client.accountId === accountId && client.characterId === characterId && client.pony === pony && pony.client === client &&
		world.clientsByAccount.get(accountId) === client && client.party === party && client.map === map && world.maps.includes(map);
	if (!request || !current() || client.editorPending) return stale;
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
