import { isDev } from '../../../common/accountUtils';
import type { ScriptReport } from '../../../common/scriptReport';
import type { Interactions } from '../../../server/sdk';
import type { World } from '../../../server/world';
import type { ServerMap } from '../../../server/serverInterfaces';
import type { Initialize, Proposal, RequestRule } from '../../../server/scripts/contract';
import { RuleHost } from '../../../server/scripts/host';
import type { Inventory } from './inventory';

const resources = ['tree', 'branchPine'] as const;
type Resource = typeof resources[number];

export function validHarvest(kind: Resource, proposal: Proposal) {
	return !!proposal && Number.isInteger(proposal.amount) && proposal.amount >= 1 &&
		proposal.amount <= (kind === 'branchPine' ? 1 : 99) && Number.isInteger(proposal.respawnSeconds) &&
		proposal.respawnSeconds >= 1 && proposal.respawnSeconds <= 3600;
}

export function sendScriptReport(world: World, map: ServerMap, report: ScriptReport) {
	if (!DEVELOPMENT) return;
	for (const client of world.clients) {
		if (client.map === map && client.isConnected && !client.playerView && !client.offline && isDev(client.account) &&
			world.clientsByAccount.get(client.accountId) === client) client.scriptReport?.(report);
	}
}

export function gatheringRules(world: World, map: ServerMap): RequestRule<Resource> {
	const description = { id: map.id, width: map.width, height: map.height };
	if (DEVELOPMENT && !TESTS) {
		const host = new RuleHost(description, resources, validHarvest, report => {
			console.log(`[${map.id}] ${report.status} #${report.revision}, active #${report.active}`, ...report.diagnostics);
			sendScriptReport(world, map, report);
		});
		map.controllers.push(host);
		return host.request;
	}

	// Keep the clean build's direct import out of the development watch program and game process.
	const { initialize }: { initialize: Initialize<Resource> } = require('./rules');
	const use = initialize(description, () => { });
	return (target, accept) => {
		const commit = (proposal: Proposal) => {
			if (validHarvest(target, proposal)) accept(proposal);
		};
		const result = use(target);
		if (result instanceof Promise) result.then(commit, () => { });
		else commit(result);
	};
}

export function placeGatheringSpots(place: Interactions, inventory: Inventory, request: RequestRule<Resource>) {
	function gather(kind: Resource, x: number, y: number, name: string) {
		function commit(id: string, state: { branches: number }, { amount, respawnSeconds }: Proposal) {
			if (!inventory.change(id, amount)) return { message: 'Bag full. Store wood in the chest.' };
			const message = `Gathered ${amount} wood. Bag: ${inventory.count(id)}.`;
			if (kind === 'tree') return { message, respawnSeconds };
			if (--state.branches) return { message: message + ' One branch left.' };
			state.branches = 2;
			return { message: message + ' The pine will regrow.', respawnSeconds };
		}
		place.group(kind === 'tree' ? 'wood-tree' : 'branch-pine', () => ({ branches: 2 }), add => {
			add(kind, x, y, name, (id, state) => accept => request(kind, proposal => accept(() => commit(id, state, proposal))));
		});
	}

	gather('tree', 13, 17, 'Gather wood');
	gather('branchPine', 18, 20, 'Gather a branch');
}
