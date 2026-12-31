import { ClientChannel, ClientMode } from './modeNetwork';
import { logicUiContract, UiPanel } from '../common/logicUi';

type Listener = (panel: UiPanel | undefined) => void;
let listener: Listener | undefined;
let shown: UiPanel | undefined;
let opened = 0;

/** The panel shown to this player, or undefined. */
export function currentUiPanel() {
	return shown;
}

/** Subscribe to the player's panel. One view owns the subscription. */
export function watchUiPanel(next: Listener) {
	listener = next;
	return () => {
		if (listener === next) listener = undefined;
	};
}

/** Send a button press or input to the server. The server checks the owner and enabled state again. */
export function sendUiEvent(channel: ClientChannel, element: 'button' | 'input', value: string) {
	channel.send(channel.schema.find(channel.schema.mode + ':uiEvent') as any, { element, value });
}

function set(panel: UiPanel | undefined) {
	shown = panel;
	listener?.(panel);
}

/** The built-in panel channel. The server sends it with the 'ui' contract for every mode. */
export function uiClientMode(mode: string, extra?: (channel: ClientChannel) => () => void): ClientMode {
	const schema = logicUiContract(mode);
	return {
		schema,
		open(channel) {
			const token = ++opened;
			const off = channel.on(schema.find(mode + ':uiPanel') as any, (panel: UiPanel | undefined) => {
				if (token === opened) set(panel);
			});
			const dispose = extra?.(channel);
			return () => {
				if (token === opened) {
					opened++;
					set(undefined);
				}
				off();
				dispose?.();
			};
		},
	};
}
