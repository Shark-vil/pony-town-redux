import { ClientChannel, ClientMode } from './modeNetwork';
import type { Contract } from '../common/modeNetwork';
import { logicUiContract, logicUiMessages, PanelState } from '../common/logicUi';

type Listener = (panel: PanelState | undefined) => void;
let listener: Listener | undefined;
let shown: PanelState | undefined;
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
export function sendUiEvent(channel: ClientChannel, element: 'button' | 'input', value: string, generation = shown?.generation) {
	const messages = logicUiMessages(channel.schema);
	if (messages && generation && generation === shown?.generation) channel.send(messages.event, { element, value, generation });
}

function set(panel: PanelState | undefined) {
	shown = panel;
	listener?.(panel);
}

/** Use the built-in panel channel or opt in on a mode's registered contract. */
export function uiClientMode(mode: string | Contract, extra?: (channel: ClientChannel) => () => void): ClientMode {
	const schema = typeof mode === 'string' ? logicUiContract(mode) : mode;
	const messages = logicUiMessages(schema);
	if (!messages) throw new Error('Missing built-in panel messages');
	return {
		schema,
		open(channel) {
			const token = ++opened;
			const off = channel.on(messages.panel, (panel: PanelState | undefined) => {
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
