import '../lib';
import { expect } from 'chai';
import { stub } from 'sinon';
import { createServer, Server } from 'http';
import { AddressInfo } from 'net';
import { createApi, createJoin, servers } from '../../server/internal';
import { AdminServerActions } from '../../server/adminServerActions';
import { InternalApi, InternalGameServerState } from '../../server/adminInterfaces';
import { SERVER_VERSION_ERROR, VERSION_ERROR } from '../../common/errors';
import { UserError } from '../../server/userError';
import { genObjectId } from '../mocks';

describe('Internal HTTP', () => {
	let server: Server;
	let api: InternalApi;
	let calls: number;
	const token = 'test-internal-token';

	beforeEach(async () => {
		calls = 0;
		server = createServer();
		await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
		api = createApi<InternalApi>(`127.0.0.1:${(server.address() as AddressInfo).port}`, 'api-internal', token);
	});

	afterEach(done => {
		server.close(done);
		(server as Server & { closeAllConnections(): void }).closeAllConnections();
	});

	it('preserves the POST contract, JSON values and empty acknowledgements', async () => {
		const requests: any[] = [];
		server.on('request', (req, res) => {
			let body = '';
			req.setEncoding('utf8').on('data', (data: string) => body += data).on('end', () => {
				requests.push([req.method, req.url, req.headers['api-token'], req.headers['content-type'], JSON.parse(body)]);
				res.end(['false', '"join-token"', ''][calls++]);
			});
		});
		expect(await api.kick('account', undefined)).false;
		expect(await api.join('account', 'pony', 12)).equal('join-token');
		expect(await api.reloadSettings()).undefined;
		const headers = ['POST', '/api-internal/api', token, 'application/json'];
		expect(requests).deep.equal([
			[...headers, { method: 'kick', args: ['account', null] }],
			[...headers, { method: 'join', args: ['account', 'pony', 12] }],
			[...headers, { method: 'reloadSettings', args: [] }],
		]);
	});

	it('preserves an explicit user error at join and rejects other peer failures', async () => {
		server.on('request', (_, res) => {
			res.statusCode = [422, 500, 200][calls++];
			res.end(calls === 3 ? 'invalid' : JSON.stringify({ userError: true, error: 'Server is restricted' }));
		});
		const join = createJoin();
		await expect(join({ api } as any, { _id: genObjectId() } as any, { _id: genObjectId() } as any))
			.rejectedWith(UserError, 'Server is restricted');
		await expect(api.state()).rejectedWith('HTTP 500');
		await expect(api.state()).rejectedWith('Invalid internal API response');
	});

	it('distinguishes a game restart during token creation from a stale browser', async () => {
		server.on('request', (_, res) => res.writeHead(422).end(JSON.stringify({ userError: true, error: VERSION_ERROR })));
		await expect(createJoin()({ api } as any, { _id: genObjectId() } as any, { _id: genObjectId() } as any))
			.rejectedWith(UserError, SERVER_VERSION_ERROR);
	});

	it('rejects missing or invalid state and join responses even on HTTP 200', async () => {
		server.on('request', (_, res) => res.end(['', 'false', '{"dead":0}', '', 'null', '"  "'][calls++]));
		for (let i = 0; i < 3; i++) await expect(api.state()).rejectedWith('Invalid internal API response for state');
		for (let i = 0; i < 3; i++) await expect(api.join('account', 'pony', 12)).rejectedWith('Invalid internal API response for join');
	});

	it('reports timing failures to the admin caller', async () => {
		server.on('request', (_, res) => res.writeHead(503).end());
		servers.push({ id: 'test-timing', api } as InternalGameServerState);
		try {
			await expect(AdminServerActions.prototype.setTimingEnabled('test-timing', true)).rejectedWith('HTTP 503');
		} finally {
			servers.pop();
		}
	});

	it('does not forward the token on redirects or retry mutations', async () => {
		server.on('request', (_, res) => {
			if (++calls === 1) res.writeHead(307, { Location: '/other' });
			res.end('true');
		});
		await expect(api.kickAll()).rejected;
		expect(calls).equal(1);
	});

	it('aborts a stalled response and allows the next state poll', async () => {
		const short = AbortSignal.timeout.bind(AbortSignal);
		const timeout = stub(AbortSignal, 'timeout').callsFake(() => short(150));
		try {
			server.on('request', (_, res) => {
				if (++calls === 1) res.write('{');
				else res.end('{"dead":false}');
			});
			await expect(api.state()).rejected;
			expect(timeout.calledWith(5000)).true;
			expect(await api.state()).deep.equal({ dead: false });
			expect(calls).equal(2);
		} finally {
			timeout.restore();
		}
	});
});
