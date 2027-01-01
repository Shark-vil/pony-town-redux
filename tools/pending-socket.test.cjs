'use strict';

const assert = require('node:assert/strict');
const { once, getEventListeners } = require('node:events');
const { test } = require('node:test');
const { createServer } = require('node:http');
const { setTimeout: delay } = require('node:timers/promises');
const WebSocket = require('ws');
const { createServerRaw } = require('ag-sockets');
const { createClientSocket } = require('ag-sockets/dist/browser');

test('disconnect closes the transport before version validation and isolates the next session', { timeout: 6000 }, async t => {
	const server = new WebSocket.Server({ host: '127.0.0.1', port: 0 });
	t.after(() => {
		for (const peer of server.clients) peer.terminate();
		server.close();
	});
	await once(server, 'listening');

	// Use the browser entry point and the workload driver's WebSocket against a real silent peer.
	global.window = new EventTarget();
	global.location = { protocol: 'http:' };
	const attempts = [];
	global.WebSocket = class extends WebSocket {
		constructor(url) {
			super(url);
			attempts.push(this);
		}
	};
	const socket = createClientSocket({
		host: '127.0.0.1:' + server.address().port, hash: 7, client: [], server: [], reconnectTimeout: 20,
	});
	t.after(() => socket.disconnect());
	const listeners = () => getEventListeners(window, 'beforeunload').length;
	const nextPeer = () => once(server, 'connection', { signal: AbortSignal.timeout(3000) });
	async function open() {
		const pending = nextPeer();
		socket.connect();
		const transport = attempts.at(-1);
		const [[peer]] = await Promise.all([pending, once(transport, 'open')]);
		return { transport, peer };
	}

	socket.connect();
	const first = attempts[0];
	const firstClosed = new Promise(resolve => first.once('close', resolve));
	assert.equal(first.readyState, WebSocket.CONNECTING);
	socket.disconnect();
	assert.ok(first.readyState >= WebSocket.CLOSING);
	await firstClosed;
	assert.equal(listeners(), 0);

	const { transport, peer } = await open();
	assert.equal(socket.isConnected, false);
	const closed = once(peer, 'close', { signal: AbortSignal.timeout(1500) });
	socket.disconnect();
	socket.disconnect();
	await closed;
	assert.equal(listeners(), 0);
	await delay(70);
	assert.equal(attempts.length, 2);

	const current = await open();
	const version = JSON.stringify([255, 7]);
	transport.onmessage({ data: version });
	assert.equal(socket.isConnected, false);
	const connected = new Promise(resolve => socket.client.connected = resolve);
	current.peer.send(version);
	await connected;
	assert.equal(socket.isConnected, true);

	const retry = nextPeer();
	current.peer.close();
	const [replacement] = await retry;
	const pendingClose = once(replacement, 'close', { signal: AbortSignal.timeout(1500) });
	socket.disconnect();
	await pendingClose;
	await delay(70);
	assert.equal(attempts.length, 4);
	assert.equal(listeners(), 0);
});

for (const forceBinary of [false, true]) {
	const description = forceBinary ? 'game socket rejects text frames' : 'admin socket decodes JSON text frames';
	test(description, { timeout: 5000 }, async t => {
		const http = createServer();
		const result = Promise.withResolvers();
		const actions = { subscribe: (...args) => result.resolve(args) };
		const socket = createServerRaw(http, client => {
			// Closing the listener leaves upgraded connections alive.
			t.after(() => client.disconnect(true));
			return actions;
		}, {
			server: ['subscribe'], client: [], forceBinary,
		}, {
			handleError: (_, error) => result.reject(error),
			handleRecvError: (_, error) => result.resolve(error.message),
		});
		t.after(() => {
			socket.close();
			http.close();
		});
		http.listen(0, '127.0.0.1');
		await once(http, 'listening');
		const peer = new WebSocket('ws://127.0.0.1:' + http.address().port + '/ws');
		t.after(() => peer.terminate());
		await once(peer, 'open');
		peer.send('[0,"accounts","example-id"]');
		assert.deepEqual(await result.promise, forceBinary ? 'String message while forced binary' : ['accounts', 'example-id']);
	});
}

test('queued map and region frames keep their original bytes when the packet writer is reused', { timeout: 5000 }, async t => {
	const { Bin } = require('ag-sockets/dist/interfaces');
	const http = createServer();
	const connected = once(http, 'connection');
	const clients = [];
	const socket = createServerRaw(http, client => {
		clients.push(client);
		return {};
	}, {
		server: [], forceBinary: true, perMessageDeflate: false,
		client: [['map', { binary: [Bin.U8Array] }], ['update', { binary: [Bin.U8] }]],
	});
	t.after(() => {
		for (const client of clients) client.disconnect(true);
		socket.close();
		http.close();
	});
	http.listen(0, '127.0.0.1');
	await once(http, 'listening');
	async function join() {
		const peer = new WebSocket('ws://127.0.0.1:' + http.address().port + '/ws');
		t.after(() => peer.terminate());
		await once(peer, 'message'); // version
		return peer;
	}
	const first = await join();
	const second = await join();
	const [connection] = await connected;
	const map = once(first, 'message');
	const update = once(second, 'message');
	// Hold the first write while a different recipient receives an update.
	connection.cork();
	clients[0].map(Uint8Array.of(42, 43, 44));
	clients[1].update(9);
	connection.uncork();
	const [[frame], [next]] = await Promise.all([map, update]);
	assert.deepEqual([...frame], [0, 3, 42, 43, 44]);
	assert.deepEqual([...next], [1, 9]);
});
