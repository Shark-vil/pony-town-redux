'use strict';

const assert = require('node:assert/strict');
const { once, getEventListeners } = require('node:events');
const { test } = require('node:test');
const { setTimeout: delay } = require('node:timers/promises');
const WebSocket = require('ws');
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
