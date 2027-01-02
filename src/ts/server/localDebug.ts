import { DebugRequest, DebugResult } from '../common/interfaces';
import { hasRole } from '../common/accountUtils';
import { randomPoint } from '../common/utils';
import { isOutsideMap, isStaticCollision } from '../common/collision';
import { getRegionGlobal, generateRegionCollider } from '../common/region';
import { refreshEditorAccess } from './mapEditor';
import { localHost } from './config';
import { findAccount } from './db';
import { IClient, ServerMap } from './serverInterfaces';
import { World, resolveDestination } from './world';
import { ownsMapInstance, privateInstance } from './serverMap';
import { setPlayerSpeed, teleportTo } from './playerUtils';

function error(code: string, message: string): DebugResult {
	return { ok: false, code, message };
}

function walkable(map: ServerMap, client: IClient, x: number, y: number) {
	if (!Number.isFinite(x) || !Number.isFinite(y) || isOutsideMap(x, y, map)) return false;
	const region = getRegionGlobal(map, x, y);
	if (region.colliderDirty) generateRegionCollider(region, map);
	return !isStaticCollision({ ...client.pony, x, y }, map, true);
}

export class LocalDebug {
	private busy = false;
	private previous?: { id: string; instance?: string; x: number; y: number };
	private complete?: (ok: boolean) => void;

	constructor(private client: IClient, private world: World) { }

	private authorized() {
		return localHost && this.world.featureFlags.localDebug === true && this.client.isConnected &&
			!this.client.offline && hasRole(this.client.account, 'owner');
	}
	private state(): DebugResult {
		const { playerView, pony, map, speedMultiplier } = this.client;
		const result = { ok: true, code: 'ok', message: 'Ready' };
		return playerView ? { ...result, mode: 'player' } :
			{ ...result, mode: 'admin', map: map.id, x: pony.x, y: pony.y, speed: speedMultiplier || 1 };
	}
	ready() {
		const c = this.client;
		if (this.complete && !c.loading && !c.fixingPosition && !c.isSwitchingMap) this.complete(true);
	}
	cancel() {
		if (this.complete) this.complete(false);
	}
	async run(request: DebugRequest): Promise<DebugResult> {
		const c = this.client;
		const denied = error('denied', 'Local owner access required.');
		if (!this.authorized() || !request) return denied;
		if (this.busy || c.isSwitchingMap || c.loading || c.fixingPosition) return error('busy', 'Wait for the map to load.');
		const { map, party } = c;
		this.busy = true;
		try {
			const account = await findAccount(c.accountId, 'roles');
			if (!hasRole(account, 'owner')) {
				c.isMod = false;
				c.disconnect(true);
				return denied;
			}
			if (!this.authorized() || map !== c.map || party !== c.party || c.isSwitchingMap || c.loading || c.fixingPosition)
				return error('stale', 'Session or map changed. Try again.');
			if (request.action === 'state') return this.state();
			if (c.playerView && (request.action !== 'mode' || request.mode !== 'admin')) return denied;
			switch (request.action) {
				case 'mode':
					if (request.mode !== 'admin' && request.mode !== 'player') break;
					c.playerView = request.mode === 'player';
					c.isMod = !c.playerView;
					this.world.sendChatCommands(c, map);
					refreshEditorAccess(this.world, c);
					c.selected = undefined;
					c.pony.vx = c.pony.vy = 0;
					setPlayerSpeed(c, 1);
					this.previous = undefined;
					return this.state();
				case 'speed':
					if (![1, 2, 4].includes(request.value)) break;
					setPlayerSpeed(c, request.value);
					return this.state();
				case 'tp':
					return await this.travel(map, request.x, request.y);
				case 'back': {
					const last = this.previous;
					if (!last || (last.instance && last.instance !== privateInstance(c)))
						return error('no-return', 'No valid return position.');
					const target = resolveDestination(this.world, last.id, c);
					if (!target || target.instance !== last.instance) return error('stale', 'The map changed.');
					return await this.travel(target, last.x, last.y);
				}
				case 'go': {
					const dest = request.destination;
					if (dest !== 'island' && dest !== 'house' && dest !== 'spawn' && dest !== 'harbor') break;
					const target = dest === 'spawn' || dest === 'harbor' ? this.world.getMainMap() :
						resolveDestination(this.world, dest, c);
					if (!target) return error('missing', 'Destination unavailable.');
					const area = dest === 'harbor' ? target.spawns.get('harbor') : target.spawnArea;
					if (!area) return error('missing', 'Destination unavailable.');
					for (let i = 0; i < 16; i++) {
						const { x, y } = randomPoint(area);
						if (walkable(target, c, x, y)) return await this.travel(target, x, y);
					}
					return error('blocked', 'No free landing in the spawn area.');
				}
			}
			return error('invalid', 'Invalid action or value.');
		} finally {
			this.busy = false;
		}
	}
	private async travel(map: ServerMap, x: number, y: number) {
		const c = this.client;
		if ((map.instance && !ownsMapInstance(map, c)) || !walkable(map, c, x, y))
			return error('blocked', 'Choose a walkable position inside the map.');
		const previous = { id: c.map.id, instance: c.map.instance, x: c.pony.x, y: c.pony.y };
		if (map === c.map) teleportTo(c, x, y);
		else this.world.switchToMap(c, map, x, y, { localDebug: true });
		const ready = await new Promise<boolean>(resolve => {
			const timer = setTimeout(() => this.cancel(), 8000);
			this.complete = ok => {
				clearTimeout(timer);
				this.complete = undefined;
				resolve(ok);
			};
		});
		if (!ready) return error('timeout', 'Transfer unconfirmed. Check your position before retrying.');
		if (!this.authorized() || c.map !== map || (map.instance && !ownsMapInstance(map, c)))
			return error('stale', 'Session or destination changed.');
		this.previous = previous;
		return this.state();
	}
}
