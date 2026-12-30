import { BuildSound, MessageType } from '../../../common/interfaces';
import type { Offer } from '../../../common/trader';
import { filterBadWords } from '../../../common/swears';
import { filterUrls, sayTo } from '../../../server/chat';
import type { RegisteredOperation } from '../../../server/mapActions';
import type { IClient, ServerEntity, ServerMap } from '../../../server/serverInterfaces';
import { alreadyOpen, lockedChest } from '../shared/reward';
import { keyTrade } from '../shared/trader';
import type { Inventory } from './inventory';

const inventories = new WeakMap<ServerMap, Inventory>();

export function installRewards(map: ServerMap, inventory: Inventory) {
	inventories.set(map, inventory);
}

function tradeKey(actor: IClient, target: ServerEntity) {
	const bag = inventories.get(actor.map);
	if (!bag) return;
	if (!bag.cutKey(actor.characterId)) {
		sayTo(actor, target, bag.hasKey(actor.characterId) ? 'You already have a key.' : 'Gather one wood first.', MessageType.System);
		return;
	}
	return 'Key ready. Use it at a locked chest.';
}

export const cutKey: RegisteredOperation = {
	id: 'expedition.cutKey', name: 'Cut a key', field: 'wood', type: 'integer', min: 1, max: 1,
	help: 'Trade one wood for a personal key. Carry one key at a time.',
	run: tradeKey,
};

export const keyTrader: RegisteredOperation = {
	...keyTrade,
	run(actor: IClient, target: ServerEntity, { dialogue }: Offer) {
		const line = filterBadWords(filterUrls(dialogue.trim()));
		if (tradeKey(actor, target)) return line + ' · Key ready.';
		return;
	},
};

export const openChest: RegisteredOperation = {
	...lockedChest,
	onClaim: {
		label: 'Open chest', suffix: 'Open', notice: 'The chest opened.',
		repeat: alreadyOpen, sound: BuildSound.Place,
	},
	run(actor: IClient, target: ServerEntity, amount: number) {
		const bag = inventories.get(actor.map);
		if (!bag) return;
		const result = bag.redeem(actor.characterId, amount);
		if (typeof result === 'string') {
			sayTo(actor, target, result, MessageType.System);
			return;
		}
		return 'Chest opened! +' + amount + ' wood. Bag: ' + result + '.';
	},
};
