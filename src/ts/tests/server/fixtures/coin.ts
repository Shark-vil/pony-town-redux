import type { RegisteredOperation } from '../../../server/mapActions';
import type { IClient } from '../../../server/serverInterfaces';

// Disposable walkthrough only. No balance is written to a character or account.
export function createCoinAction(): RegisteredOperation {
	const balances = new WeakMap<IClient, number>();
	return {
		id: 'fixture.addCoinToPlayer', name: 'AddCoinToPlayer', once: true,
		field: 'amount', type: 'integer', min: 1, max: 1,
		run(actor, _target, amount) {
			const total = (balances.get(actor) || 0) + amount;
			if (total > 5) return;
			balances.set(actor, total);
			return 'Coin +1 · Your balance is ' + total + '.';
		},
	};
}
