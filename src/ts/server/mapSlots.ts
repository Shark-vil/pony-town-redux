import { MAP_LOAD_SAVE_TIMEOUT } from './constants';
import { hasPartyPermission } from './services/party';
import { PartyPermission, MapSlotRequest, MapSlotResult, mapSlotCounts } from '../common/interfaces';
import { Account, findAccount, MapSlots } from './db';
import { loadMap, isMapGuest, ownsMapInstance, parseSavedMap, saveMap } from './serverMap';
import { IClient } from './serverInterfaces';
import { World } from './world';
import { defaultIslandSave } from './maps/islandMap';

const changed = { message: 'Map saves changed. Reopen Manage maps.' };

/** Handle a house or island slot request against the player's current map and permissions. */
export async function manageMapSlot(world: World, client: IClient, request: MapSlotRequest): Promise<MapSlotResult> {
	const { map, party, accountId } = client;
	const { editor } = map;
	const current = () => map.editor === editor && client.isConnected && !client.offline && !client.isSwitchingMap && !client.loading &&
		client.map === map && client.party === party && ownsMapInstance(map, client);
	if (!request || request.type !== map.type || (map.id !== 'house' && map.id !== 'island') || !current())
		return { message: 'Open a private house or island.' };

	const { action, name } = request;
	if (action === 'new') {
		if (!map.islandScenery || !defaultIslandSave) return { message: 'Open a private island.' };
		if (isMapGuest(client)) return { message: 'Only the leader can create a new party island layout.' };
		loadMap(world, map, {
			...defaultIslandSave, entities: [], removedIslandScenery: [...map.islandScenery.groups.keys()],
		}, { loadEntities: true, loadWalls: true, loadEntitiesAsEditable: true });
		return { message: 'New island ready. Select an empty slot and choose Save to keep it.' };
	}
	let { index } = request;
	const key = map.id === 'house' ? 'houseSlots' : 'islandSlots';
	const account = await findAccount(accountId, key);
	if (!account || !current()) return { message: 'Map changed. Reopen Manage maps.' };

	const slotCount = mapSlotCounts[Math.max(0, Math.min(4, client.supporterLevel | 0))];
	if (!Number.isInteger(index) || index < 0 || index >= slotCount) return { message: 'Invalid slot.' };
	const saved: MapSlots = account[key] || { revision: 0, slots: Array(slotCount).fill(null) };
	const { revision, slots } = saved;
	if (!Array.isArray(slots) || !mapSlotCounts.includes(slots.length) || !Number.isSafeInteger(revision) ||
		slots.some(s => s !== null && (!s || typeof s.data !== 'string' || typeof s.name !== 'string')))
		return { message: 'Invalid map saves.' };

	// Keep inaccessible layouts when a supporter level drops.
	while (slots.length < slotCount) slots.push(null);
	const result = (message: string): MapSlotResult => ({
		message, names: slots.slice(0, slotCount).map(s => s ? s.name : ''), revision: saved.revision, index,
	});
	if (action === 'list') return result('');
	if (request.revision !== revision) return changed;

	const slot = slots[index];
	if (!slot && action !== 'save') return { message: 'Choose a saved map.' };
	if (action === 'save' && isMapGuest(client) && !hasPartyPermission(client, PartyPermission.Save))
		return { message: 'Ask the leader for permission to save the party map.' };
	if (action === 'load' && isMapGuest(client) && !hasPartyPermission(client, PartyPermission.Load)) return { message: 'Ask the leader for permission to load the party map.' };
	if ((action === 'save' || action === 'load') && Date.now() - client.lastMapLoadOrSave < MAP_LOAD_SAVE_TIMEOUT)
		return { message: 'Wait five seconds between saves and loads.' };

	if (action === 'load') {
		let message = 'Invalid saved map. The current layout is unchanged.';
		const data = parseSavedMap(map, slot!.data, reason => message = reason);
		if (!data) return { message };
		client.lastMapLoadOrSave = Date.now();
		loadMap(world, map, data, { loadEntities: true, loadWalls: true, loadEntitiesAsEditable: true });
		return result('Loaded.');
	}

	let message: string;
	if (action === 'delete') {
		slots[index] = null;
		message = 'Deleted.';
	} else {
		if (typeof name !== 'string' || !name.trim() || name.length > 40 || /[\x00-\x1f\x7f]/.test(name))
			return { message: 'Enter a name of 1 to 40 characters.' };
		if (action === 'clone') {
			index = slots.slice(0, slotCount).indexOf(null);
			if (index < 0) return { message: 'No free slot.' };
			slots[index] = { name: name.trim(), data: slot!.data };
			message = 'Cloned.';
		} else if (action === 'rename') {
			slots[index] = { name: name.trim(), data: slot!.data };
			message = 'Renamed.';
		} else if (action === 'save') {
			client.lastMapLoadOrSave = Date.now();
			const data = saveMap(map, { saveTiles: true, saveEntities: true, saveWalls: true, saveOnlyEditableEntities: true });
			slots[index] = { name: name.trim(), data: JSON.stringify(data) };
			message = 'Saved.';
		} else {
			return { message: 'Invalid map action.' };
		}
	}

	// Compare the whole list version so an old confirmation cannot replace a newer save.
	saved.revision++;
	const filter = { _id: accountId, [key + '.revision']: revision || { $exists: false } };
	const write = await Account.updateOne(filter, { $set: { [key]: saved } }).exec();
	return write.matchedCount === 1 ? result(message) : changed;
}
