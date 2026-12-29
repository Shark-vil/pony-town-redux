import '../lib';
import { expect } from 'chai';
import { stub, useFakeTimers } from 'sinon';
import { limit, wrapApi } from '../../server/requestUtils';
import * as reporter from '../../server/reporter';
import { logger } from '../../server/logger';

describe('Internal API dispatch', () => {
	it('accepts class methods but rejects built-in methods and invalid arguments', async () => {
		class Peer {
			handle() { return 'ok'; }
		}
		const create = stub(reporter, 'createFromRequest').returns({ danger: stub() } as any);
		const error = stub(logger, 'error');
		try {
			const handle = wrapApi({} as any, new Peer());
			const call = (method: string, args: any) => new Promise(resolve => {
				const response = { header: stub(), status: stub().returnsThis(), json: resolve };
				handle({ method: 'POST', body: { method, args } } as any, response as any, () => resolve('unhandled'));
			});
			expect(await call('handle', [])).equal('ok');
			expect(await call('toString', [])).deep.equal({ error: 'Error occurred' });
			expect(await call('handle', 'bad')).deep.equal({ error: 'Error occurred' });
		} finally {
			create.restore();
			error.restore();
		}
	});
});

describe('HTTP request limits', () => {
	it('keeps the initial attempt, progressive backoff, idle expiry and independent keys', () => {
		const clock = useFakeTimers();
		const warn = stub(logger, 'warn');
		try {
			const ip = limit(1, 60);
			const name = limit(0, 60, req => req.body.nickname);
			const response = { set: stub(), status: stub().returnsThis(), send: stub() };
			function allowed(handler: typeof ip, address: string, nickname = 'one') {
				const next = stub();
				handler({ ip: address, body: { nickname } } as any, response as any, next);
				return next.called;
			}

			expect(allowed(ip, 'a')).true;
			expect(allowed(ip, 'a')).true;
			expect(allowed(ip, 'a')).false;
			expect(response.status.calledWith(429)).true;
			expect(response.set.calledWith('Retry-After', '1')).true;
			expect(allowed(ip, 'b')).true;
			expect(allowed(name, 'a')).true;
			expect(allowed(name, 'b')).false;
			expect(allowed(name, 'b', 'two')).true;
			for (const delay of [500, 500, 1000, 1500, 2500]) {
				clock.tick(delay - 1);
				expect(allowed(ip, 'a')).false;
				clock.tick(1);
				expect(allowed(ip, 'a')).true;
			}
			clock.tick(60000);
			expect(allowed(ip, 'a')).true;
			expect(allowed(ip, 'a')).true;
		} finally {
			warn.restore();
			clock.restore();
		}
	});
});
