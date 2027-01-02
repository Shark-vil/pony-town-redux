# Show a counter

**Client** · Display Meadow's stock in the game's own panel. You need [Meadow](./mode.md) through step 3 and the [schema and server](./network-sdk.md#_1-share-one-schema) through step 2. Stop the group before rebuilding.

## 1. Subscribe to stock

Create `src/ts/modes/meadow/client/index.ts`. If you already built the DOM view, save it elsewhere and replace it for this lesson. Both views listen to the same message and only one listener can own it.

```ts
import type { ClientMode } from '../../../client/modeNetwork';
import { chest, schema } from '../shared/messages';

export const meadowClient: ClientMode = {
	schema,
	open(net) {
		const off = net.on(chest, stock => {
			net.panel = stock === undefined ? undefined : {
				title: 'Meadow',
				text: 'Tokens left: ' + stock,
				progress: stock * 100,
				actions: [],
			};
		});
		return () => { off(); net.panel = undefined; };
	},
};
```

| Incoming value | Panel |
| --- | --- |
| `1` | **Tokens left: 1** and a full bar |
| `0` | **Tokens left: 0** and an empty bar |
| `undefined` | Clear the panel. The previous value is no longer visible. |

The example chest holds one token. For larger capacities pass a percentage between 0 and 100. Omit `progress` to hide the bar.

## 2. Register the view once

Edit [modes/runtime.ts](/source/src/ts/modes/runtime.ts.txt). Add the import and replace the existing array declaration. Keep the other imports and any additional modes in your fork.

```ts
import { meadowClient } from './meadow/client';

export const clientModes: ClientMode[] = [survivalClient, townClient, meadowClient];
```

## 3. Check the lifecycle

1. [Build and launch](./mode.md#_4-build-and-play). Join Meadow with a new server process. Expect **Tokens left: 1**.
2. Switch to town. The panel should disappear. Rejoin Meadow to get the current value again.
3. If the panel is missing, check that the game UI is visible. An active server prompt takes priority. Check the mode ID and schema on both sides, then reload the browser after rebuilding.

[Add a Take button](./button.md) or [remove the example](./network-sdk.md#_4-test-diagnose-and-remove).

See <a href="/engine/interfaces/client_modeNetwork.ModePanel.html" target="_self">ModePanel</a>, the [button template](/source/src/ts/components/shared/game-ui/game-ui.pug.txt) and the [Survival lobby](/source/src/ts/modes/survival/client/index.ts.txt).
