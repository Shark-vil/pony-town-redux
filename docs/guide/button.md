# Handle a button

**Client** · Let the player ask for a token. Keep the [counter registration](./panel.md) and [server handler](./network-sdk.md#_2-own-the-transfer-on-the-server). Stop the group and replace `src/ts/modes/meadow/client/index.ts`.

## 1. Send the value the player saw

```ts
import type { ClientMode } from '../../../client/modeNetwork';
import { bag, chest, schema, take } from '../shared/messages';

export const meadowClient: ClientMode = {
	schema,
	open(net) {
		let stock: number | undefined;
		let mine: number | undefined;
		let busy = false;
		let status = '';
		let closed = false;

		function draw() {
			if (closed) return;
			net.panel = {
				title: 'Meadow',
				text: 'Bag ' + (mine ?? '?') + ' · Chest ' + (stock ?? '?'),
				status,
				actions: [{ label: 'Take', disabled: busy || !stock || mine !== 0, run }],
			};
		}

		async function run() {
			if (closed || busy || !stock || mine !== 0) return;
			busy = true;
			status = 'Waiting…';
			draw();
			try {
				status = await net.call(take, { expected: stock }) ? 'You won' : 'Empty or bag full';
			} catch (error) {
				status = error instanceof Error && error.message === 'refused'
					? 'Move closer and check the chest.' : 'Check your bag before trying again.';
			} finally {
				busy = false;
				draw();
			}
		}

		net.on(chest, value => { stock = value; draw(); });
		net.on(bag, value => { mine = value; draw(); });
		return () => { closed = true; net.panel = undefined; };
	},
};
```

## 2. Check both players

[Rebuild and start](./mode.md#_4-build-and-play). Open Meadow in two browser profiles. Use a fresh map for the race.

| Try | Expect |
| --- | --- |
| Walk more than four tiles away and press **Take** | The server refuses the request. Both counts stay put. |
| Return to the sign. Press **Take** together. | Both see **Chest 0**. Only one sees **Bag 1**. The button disables on both screens. |
| Leave and rejoin before restarting | The server supplies the current counts. The old status line is gone. |

**Server** · The handler checks range, stock and ownership. Only the `bag` and `chest` listeners set the counters. A timeout can follow a successful transfer, so avoid automatic retries.

**Client** · Keep the button label stable to preserve focus. Closing the channel drops its listeners. The `closed` check prevents a late promise from rebuilding the old view.

[Compare a custom DOM view](./network-sdk.md#_3-show-the-current-values) or [remove Meadow](./network-sdk.md#_4-test-diagnose-and-remove).
