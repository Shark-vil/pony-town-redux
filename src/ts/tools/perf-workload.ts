import { randomBytes } from 'crypto';
import { readFileSync, writeFileSync } from 'fs';
import { performance } from 'perf_hooks';
import WebSocket = require('ws');
import { createBinaryReader, createClientSocket, getNames, readUint8, readUint32, SocketService } from 'ag-sockets';
import { decodeSocketOptions } from '../common/binaryUtils';
import { HASH } from '../generated/hash';
import {
	Action, ChatType, DebugRequest, EntityState, JoinRequest, JoinResponse, PartyFlags, PlayerAction, SayData, TileType, UpdateType,
} from '../common/interfaces';
import { GameServer } from '../common/serverContracts';
import { REGION_SIZE, tileHeight, tileWidth } from '../common/constants';
import { encodeMovement, flagsToSpeed } from '../common/movementUtils';
import { decodeUpdate, readOneUpdate } from '../common/encoders/updateDecoder';
import { summarizeSamples } from '../server/perfRecording';

const FIXTURE = 'CAKVlZUvLy82QIxomgCfgAYAGIAoQGEBwAEERFEUEA==';
const CAMERA = { w: 640, h: 360 };
const MAX_CLIENTS = 8;
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

interface Fixture { name: string; password: string; registered?: boolean; }
interface Account { id: string; name: string; birthdate?: string; }
interface Character { id: string; name: string; }
interface Session {
	post<T>(path: string, body: object): Promise<T>;
	character: Character;
}
interface Metrics {
	requested: number;
	admitted: number;
	queued: number;
	failed: number;
	closeRequests: number;
	unexpectedDisconnects: number;
}

async function main() {
	const [target, file, scenario = 'idle', rawCount = '2', rawSeconds = '15', rawSeed = '52'] = process.argv.slice(2);
	const base = new URL(target);
	const count = Number(rawCount), seconds = Number(rawSeconds), seed = Number(rawSeed);
	if (base.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(base.hostname) ||
		base.href !== base.origin + '/' || !file || !['empty', 'idle', 'motion', 'reconnect', 'spread', 'islands'].includes(scenario) ||
		!Number.isInteger(count) || count < 1 || count > MAX_CLIENTS ||
		(scenario === 'islands' && count % 2 !== 0) ||
		!Number.isInteger(seconds) || seconds < 2 || seconds > 120 || !Number.isSafeInteger(seed)) {
		throw new Error('Usage: perf-workload http://127.0.0.1:8093/ <private-fixture-file> empty|idle|motion|reconnect|spread|islands [1–8 clients] [2–120 seconds] [integer seed]');
	}

	const request = (url: string, init: RequestInit = {}) =>
		fetch(url, { ...init, redirect: 'error', signal: (AbortSignal as any).timeout(5000) });
	const getStatus = () => request(base.origin + '/api2/game/status?d=30').then(r => r.json());
	let status = await getStatus();
	let server = status.servers.find((s: any) => s.id === 'test' && !s.offline);
	for (let attempt = 0; !server && attempt < 10; attempt++) {
		await delay(500);
		status = await getStatus();
		server = status.servers.find((s: any) => s.id === 'test' && !s.offline);
	}
	if (!server || (server.host && server.host !== base.host) || !/^\/[a-z\d/]+$/i.test(server.path)) {
		throw new Error('The local Test server must be online and use the same socket host');
	}

	const html = await request(base.href).then(r => r.text());
	const encoded = /id="socket-options"[^>]*>([\w+/=]+)<\/script>/.exec(html);
	if (!encoded || !/data-password-auth="true"/.test(html)) throw new Error('Local password sign-in and socket options are required');
	const options = decodeSocketOptions(Buffer.from(encoded[1], 'base64'));
	// The library retries even with a zero timeout. Only the reconnect scenario should reconnect.
	const socketOptions = { ...options, path: server.path, host: base.host, reconnectTimeout: 180000 };
	const events = new EventTarget();
	const transports = new Set<WebSocket>();
	class WorkloadSocket extends WebSocket {
		constructor(url: string) {
			super(url);
			transports.add(this);
			this.once('close', () => transports.delete(this));
		}
	}
	Object.assign(global, { window: events, location: base, WebSocket: WorkloadSocket });
	const metrics: Metrics = { requested: 0, admitted: 0, queued: 0, failed: 0, closeRequests: 0, unexpectedDisconnects: 0 };
	const sockets = new Set<{ disconnect(): void; }>();
	const playerIds = new Set<number>();
	const connectMs: number[] = [];
	const chatMs: number[] = [];
	const messages = new Map<string, number>();
	const bytes = { sent: 0, received: 0 };
	let subscriptions = 0, unsubscriptions = 0, remoteMoves = 0, correctionCount = 0;
	let duplicateProbes = 0, outOfOrderProbes = 0;
	const islandEditsByParty = scenario === 'islands' ? new Array<number>(count / 2).fill(0) : [];
	let islandCrossovers = 0, successfulTrips = 0;
	let stopping = false;
	const stop = () => {
		stopping = true;
		sockets.forEach(s => s.disconnect());
	};
	process.once('SIGINT', stop);
	process.once('SIGTERM', stop);

	try {
		const fixtures: Fixture[] = [];
		if (scenario !== 'empty') {
			try {
				fixtures.push(...JSON.parse(readFileSync(file, 'utf8')));
			} catch (error) {
				if (error.code !== 'ENOENT') throw error;
				const run = randomBytes(4).toString('hex');
				for (let i = 0; i < count; i++) fixtures.push({
					name: `perf_${run}_${i}`, password: randomBytes(18).toString('hex'),
				});
				writeFileSync(file, JSON.stringify(fixtures), { flag: 'wx', mode: 0o600 });
			}
			if (fixtures.length < count || fixtures.some(f => !/^perf_[a-f0-9]{8}_\d$/.test(f.name) || !/^[a-f0-9]{36}$/.test(f.password))) {
				throw new Error('Expected a private fixture file generated by this tool with enough accounts');
			}
		}

		const sessions: Session[] = [];
		for (const identity of fixtures.slice(0, scenario === 'empty' ? 0 : count)) {
			if (stopping) return;
			const authenticate = (endpoint: string) => request(base.origin + '/auth/password/' + endpoint, {
				method: 'POST', redirect: 'error',
				headers: { Origin: base.origin, Accept: 'application/json', 'Content-Type': 'application/json' },
				body: JSON.stringify({ nickname: identity.name, password: identity.password, confirmation: identity.password }),
			});
			let authenticated = await authenticate(identity.registered ? 'login' : 'register');
			if (!identity.registered && authenticated.status === 422) authenticated = await authenticate('login');
			const cookie = authenticated.headers.get('set-cookie');
			if (!authenticated.ok || !cookie) throw new Error(`Fixture authentication returned HTTP ${authenticated.status}`);
			let account: Account;
			const post = async <T>(path: string, body: object): Promise<T> => {
				const res = await request(base.origin + path, {
					method: 'POST', redirect: 'error',
					headers: { Cookie: cookie.split(';')[0], 'Api-Version': HASH, 'Content-Type': 'application/json' },
					body: JSON.stringify({ ...(account ? { accountId: account.id, accountName: account.name } : {}), ...body }),
				});
				if (!res.ok) throw new Error(`${path} returned HTTP ${res.status}`);
				return res.json();
			};
			account = await post<Account>('/api1/account', {});
			if (account.name !== identity.name) throw new Error('Fixture login returned a different account');
			if (!identity.registered) {
				identity.registered = true;
				writeFileSync(file, JSON.stringify(fixtures), { mode: 0o600 });
			}
			if (!account.birthdate) await post('/api/account-update', { account: { birthdate: '1990-01-01' } });
			let [character] = await post<Character[]>('/api/account-characters', {});
			if (!character) character = await post<Character>('/api/pony/save', {
				pony: { name: identity.name, info: FIXTURE, respawnAtSpawn: true },
			});
			if (character.name !== identity.name) throw new Error('Fixture account contains unexpected character data');
			sessions.push({ post, character });
		}

		async function connect({ post, character }: Session, index: number) {
			metrics.requested++;
			const requestedAt = performance.now();
			let connection: { disconnect(): void; } | undefined;
			try {
				const request: JoinRequest = {
					ponyId: character.id, serverId: server.id, version: status.version, stamp: options.hash, url: base.href,
				};
				const { token } = await post<JoinResponse>('/api/game/join', request);
				if (!token || stopping) throw new Error('Join did not return a token');
				const socket: SocketService<Record<string, Function>, GameServer> = createClientSocket(socketOptions, token, {
					handleRecvError: error => {
						console.error('Workload socket receive failed', error.message);
						socket.disconnect();
					},
				});
				const client = { socket, id: 0, x: 0, y: 0, ready: false, connectedAt: 0, direction: index % 2 ? -1 : 1 };
				let queued = false, expected = false, lost = false, mapLoaded = false;
				let partnerId: number | undefined;
				let partyReady = false;
				const seenProbes = new Set<string>();
				let lastProbe = 0;
				const disconnect = () => {
					if (expected) return;
					expected = true;
					socket.disconnect();
					metrics.closeRequests++;
					bytes.sent += socket.sentSize;
					bytes.received += socket.receivedSize;
					playerIds.delete(client.id);
					sockets.delete(connection!);
				};
				connection = { disconnect };
				sockets.add(connection);
				const dummy = () => { };
				for (const name of getNames(socketOptions.client)) socket.client[name] = dummy;
				socket.client.connected = () => client.connectedAt = performance.now();
				socket.client.disconnected = () => {
					if (expected || lost) return;
					lost = true;
					metrics.unexpectedDisconnects++;
					socket.disconnect();
				};
				socket.client.queue = () => {
					if (!queued) metrics.queued++;
					queued = true;
				};
				socket.client.myEntity = (id: number) => {
					playerIds.delete(client.id);
					client.id = id;
					playerIds.add(id);
				};
				socket.client.mapState = () => { mapLoaded = false; };
				socket.client.addNotification = (id: number, from: number, _name: string, message: string) => {
					if (from === partnerId && message.includes('Party invite')) socket.server.acceptNotification(id);
				};
				socket.client.updateParty = (members: [number, PartyFlags][] | undefined) => {
					partyReady = Boolean(members && members.some(([id, flags]) => id === partnerId && !(flags & PartyFlags.Pending)));
				};
				socket.client.fixPosition = (x: number, y: number) => {
					client.x = x;
					client.y = y;
					correctionCount++;
					socket.server.fixedPosition();
				};
				const readPosition = (update: ReturnType<typeof readOneUpdate>) => {
					if (update && update.id === client.id && update.x !== undefined && update.y !== undefined) {
						if (!client.ready) {
							client.x = update.x;
							client.y = update.y;
							client.ready = true;
							connectMs.push(performance.now() - requestedAt);
							metrics.admitted++;
						}
					} else if (update && update.id !== client.id && (update.vx || update.vy) && playerIds.has(update.id)) {
						remoteMoves++;
					}
				};
				socket.client.update = (
					unsubs: number[], subs: Uint8Array[], adds: Uint8Array | null, regions: Uint8Array[], says: SayData[],
				) => {
					subscriptions += subs.length;
					unsubscriptions += unsubs.length;
					for (const region of subs.concat(regions)) {
						const decoded = decodeUpdate(region);
						decoded.updates.forEach(readPosition);
						if (scenario === 'islands') {
							for (const tile of decoded.tiles) {
								const x = decoded.x * REGION_SIZE + tile.x;
								const y = decoded.y * REGION_SIZE + tile.y;
								if (y === 22 && x === 33 + Math.floor(index / 2)) islandEditsByParty[Math.floor(index / 2)]++;
								else if (y === 22 && x >= 33 && x < 33 + count / 2) islandCrossovers++;
							}
						}
					}
					if (adds) {
						const reader = createBinaryReader(adds);
						while (reader.offset < reader.view.byteLength) {
							switch (readUint8(reader)) {
								case UpdateType.None: break;
								case UpdateType.AddEntity:
								case UpdateType.UpdateEntity: readPosition(readOneUpdate(reader)); break;
								case UpdateType.RemoveEntity: readUint32(reader); break;
								case UpdateType.UpdateTile: readUint32(reader); readUint8(reader); break;
								default: throw new Error('Unexpected update type');
							}
						}
					}
					for (const [id, message] of says) {
						const sent = messages.get(message);
						if (sent !== undefined && id !== client.id) {
							if (seenProbes.has(message)) duplicateProbes++;
							if (sent < lastProbe) outOfOrderProbes++;
							seenProbes.add(message);
							lastProbe = sent;
							chatMs.push(performance.now() - sent);
						}
					}
					if (!mapLoaded && subs.length) {
						mapLoaded = true;
						socket.server.loaded();
					}
				};
				socket.connect();
				while (!client.ready && !lost && performance.now() - requestedAt < 6000 && !stopping) await delay(20);
				if (!client.ready) throw new Error('Timed out waiting for the player snapshot');
				const camera = () => ({
					...CAMERA,
					x: Math.max(0, Math.floor(client.x * tileWidth - CAMERA.w / 2)),
					y: Math.max(0, Math.floor(client.y * tileHeight - CAMERA.h / 2)),
				});
				const view = camera();
				socket.server.updateCamera(view.x, view.y, view.w, view.h);
				let last = performance.now();
				let moving = false;
				return {
					close: disconnect,
					get id() { return client.id; },
					get partyReady() { return partyReady; },
					get online() { return socket.isConnected; },
					get stalled() { return performance.now() - socket.lastPacket > 5000; },
					prepareParty(id: number) { partnerId = id; },
					invite(id: number) { socket.server.playerAction(id, PlayerAction.InviteToParty, undefined); },
					async debug(request: DebugRequest) {
						const timeout = setTimeout(disconnect, 9000);
						try {
							const result = await socket.server.localDebug(request);
							if (!result.ok) throw new Error(`Local debug setup: ${result.code}`);
							if (result.x !== undefined && result.y !== undefined) {
								client.x = result.x;
								client.y = result.y;
								const view = camera();
								socket.server.updateCamera(view.x, view.y, view.w, view.h);
							}
							return result;
						} finally {
							clearTimeout(timeout);
						}
					},
					paint(step: number) {
						socket.server.equipBuildTool(Action.SwitchToTileTool);
						socket.server.paintArea({ x: 33 + Math.floor(index / 2), y: 22, w: 1, h: 1,
							type: step % 8 === 0 ? TileType.Dirt : TileType.Wood });
					},
					move(step: number) {
						const now = performance.now();
						if (moving) client.x += client.direction * flagsToSpeed(EntityState.PonyWalking) * (now - last) / 1000;
						if ((step + index + seed) % 4 === 0) client.direction *= -1;
						socket.server.move(...encodeMovement(client.x, client.y, client.direction > 0 ? 4 : 12,
							EntityState.PonyWalking, (now - client.connectedAt) >>> 0, camera()));
						last = now;
						moving = true;
					},
					say(message: string) {
						messages.set(message, performance.now());
						socket.server.say(0, message, ChatType.Say);
					},
				};
			} catch (error) {
				if (connection) connection.disconnect();
				metrics.failed++;
				throw error;
			}
		}

		let clients = await Promise.all(sessions.map(connect));
		if (scenario === 'spread') {
			await Promise.all(clients.map(async (client, index) => {
				await client.debug({ action: 'go', destination: index % 2 ? 'harbor' : 'spawn' });
				await client.debug({ action: 'mode', mode: 'player' });
			}));
			await delay(250);
			remoteMoves = 0;
		}
		if (scenario === 'islands') {
			clients.forEach((client, index) => client.prepareParty(clients[index ^ 1].id));
			clients.forEach((client, index) => { if (index % 2 === 0) client.invite(clients[index + 1].id); });
			for (let attempt = 0; clients.some(c => !c.partyReady) && attempt < 20 && !stopping; attempt++) await delay(100);
			if (clients.some(c => !c.partyReady)) throw new Error('Test parties did not form');
			await Promise.all(clients.map(client => client.debug({ action: 'go', destination: 'island' })));
			await Promise.all(clients.filter((_, index) => index % 2 === 1).map(client => client.debug({ action: 'mode', mode: 'player' })));
		}
		const readyAt = Date.now();
		const started = performance.now();
		const cpuBefore = process.cpuUsage();
		for (let step = 0; performance.now() - started < seconds * 1000 && !stopping; step++) {
			if (clients.some(c => !c.online)) throw new Error('Workload stopped after an unexpected socket disconnect');
			if (clients.some(c => c.stalled)) throw new Error('Workload stopped after five seconds without a socket packet');
			if (scenario === 'motion' || scenario === 'spread') clients.forEach(c => c.move(step));
			if (clients.length && step % 8 === 2) clients[0].say(`sample pulse ${step}`);
			if (scenario === 'islands' && step % 4 === 0) {
				clients.forEach((client, index) => { if (index % 2 === 1) client.paint(step); });
				await Promise.all(clients.filter((_, index) => index % 2 === 0).map(async client => {
					await client.debug({ action: 'go', destination: step % 8 === 0 ? 'house' : 'island' });
					successfulTrips++;
				}));
			}
			if (scenario === 'reconnect' && step === seconds * 2) {
				clients.forEach(c => c.close());
				await delay(350);
				clients = await Promise.all(sessions.map(connect));
			}
			await delay(250);
		}
		const durationMs = performance.now() - started;
		const cpu = process.cpuUsage(cpuBefore);
		stop();
		if (duplicateProbes || outOfOrderProbes) throw new Error('Received duplicate or out-of-order chat probes');
		if (scenario === 'spread' && clients.length === 2 && (remoteMoves || chatMs.length)) {
			throw new Error('The two separated clients received each other’s movement or local chat');
		}
		if (scenario === 'islands' && (islandEditsByParty.some(edits => !edits) || islandCrossovers || !successfulTrips)) {
			throw new Error(`Island checks failed: [${islandEditsByParty}] edits by party, ${islandCrossovers} crossovers, ${successfulTrips} trips`);
		}
		console.log(JSON.stringify({
			scenario, seed, count: clients.length, readyAt, durationMs, cameraPixels: CAMERA, metrics, bytes,
			connectMs: summarizeSamples(connectMs), observedChatMs: summarizeSamples(chatMs), remoteMoves,
			subscriptions, unsubscriptions, correctionCount,
			duplicateProbes, outOfOrderProbes, islandEditsByParty, islandCrossovers, successfulTrips,
			driverCpuMs: (cpu.user + cpu.system) / 1000, driverRssBytes: process.memoryUsage().rss,
		}, null, 2));
	} catch (error) {
		console.error(error.message, JSON.stringify(metrics));
		process.exitCode = 1;
	} finally {
		stop();
		// Give normal WebSocket close messages time to reach the server, then release stalled sockets.
		if (transports.size) await delay(200);
		transports.forEach(transport => transport.terminate());
		process.removeListener('SIGINT', stop);
		process.removeListener('SIGTERM', stop);
	}
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
