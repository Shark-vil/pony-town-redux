import '../lib';
import { expect } from 'chai';
import { stub, useFakeTimers } from 'sinon';
import { limit } from '../../server/requestUtils';
import { logger } from '../../server/logger';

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
