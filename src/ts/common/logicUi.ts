import { boolean, contract, finite, record, text } from './modeNetwork';

/**
 * One panel shown to one player. Absent parts are empty text and a progress of -1.
 * Labels are plain text. The client never renders HTML from a panel.
 */
export interface UiPanel {
	title: string;
	text?: string;
	/** Percent from 0 to 100. */
	progress?: number;
	/** Placeholder of the optional input field. */
	input?: string;
	button?: string;
	enabled?: boolean;
}

export interface UiEvent {
	/** `button` or `input`. */
	element: string;
	value: string;
}

export const UI_PANEL_ID = 'uiPanel';
export const UI_EVENT_ID = 'uiEvent';
export const UI_PANEL_NAME = /^[a-z][a-zA-Z0-9_-]{0,31}$/;

export const uiPanelField = record({
	title: text(48), text: text(96), progress: finite, input: text(48), button: text(24), enabled: boolean,
});
export const uiEventField = record({ element: text(16), value: text(96) });

/** The built-in mode channel messages. A mode with its own channel must include these messages. */
export function logicUiContract(mode: string) {
	return contract(mode,
		{ id: mode + ':' + UI_PANEL_ID, version: 1, kind: 'owner', data: uiPanelField },
		{ id: mode + ':' + UI_EVENT_ID, version: 1, kind: 'command', data: uiEventField },
	);
}

export const uiPanelMessage = (mode: string) => ({ id: mode + ':' + UI_PANEL_ID, version: 1, kind: 'owner' as const, data: uiPanelField });
export const uiEventMessage = (mode: string) => ({ id: mode + ':' + UI_EVENT_ID, version: 1, kind: 'command' as const, data: uiEventField });
