import { boolean, Contract, contract, finite, frame, Payload, record, text } from './modeNetwork';

/**
 * One panel shown to one player. Absent parts are empty text and a progress of -1.
 * Labels are plain text. The client never renders HTML from a panel.
 */
export interface UiPanel {
	/** Plain text heading, up to 48 UTF-16 units. */
	title: string;
	/** Optional body, up to 96 UTF-16 units. */
	text?: string;
	/** Percent from 0 to 100. */
	progress?: number;
	/** Placeholder of the optional input field. */
	input?: string;
	/** Label of the optional action button, up to 24 UTF-16 units. */
	button?: string;
	/** Set false to disable input and button actions. */
	enabled?: boolean;
}

/** Submission from a specific version of a player's panel. */
export interface UiEvent {
	/** `button` or `input`. */
	element: 'input' | 'button';
	/** Identifies the panel that produced the action so a stale submission can be rejected. */
	generation: string;
	value: string;
}

export const UI_PANEL_ID = 'uiPanel';
export const UI_EVENT_ID = 'uiEvent';
export const UI_PANEL_NAME = /^[a-z][a-zA-Z0-9_-]{0,31}$/;

const version = 2;
const generation = text(36);
/** Maximum lengths of each panel field in UTF-16 units. */
export const panelLimits = { title: 48, text: 96, input: 48, button: 24 };
export const uiPanelField = record({
	title: text(panelLimits.title), text: text(panelLimits.text), progress: finite,
	input: text(panelLimits.input), button: text(panelLimits.button), enabled: boolean, generation,
});
/** Normalized panel payload sent only to its viewer. */
export type PanelState = Payload<typeof uiPanelField>;
export const uiEventField = record({ element: text(16), value: text(panelLimits.text), generation });

/** Validate the actual escaped frame before replacing the viewer's working panel. */
export function panelState(content: UiPanel, id: string): PanelState | undefined {
	try {
		const panel = uiPanelField.read({
			title: content.title, text: content.text ?? '', input: content.input ?? '', button: content.button ?? '',
			progress: content.progress ?? -1, enabled: content.enabled ?? true, generation: id,
		});
		if (panel.progress !== -1 && (panel.progress < 0 || panel.progress > 100)) return;
		frame(panel);
		return panel;
	} catch { return undefined; }
}

/** Declare the built-in private snapshot for one player's panel. */
export const uiPanelMessage = (mode: string) => ({ id: mode + ':' + UI_PANEL_ID, version, kind: 'owner' as const, data: uiPanelField });
/** Declare the built-in command that carries a button press or input submission. */
export const uiEventMessage = (mode: string) => ({ id: mode + ':' + UI_EVENT_ID, version, kind: 'command' as const, data: uiEventField });

/** Construct the built-in panel state and submission channel for a mode. */
export function logicUiContract(mode: string) {
	return contract(mode, uiPanelMessage(mode), uiEventMessage(mode));
}

/** A custom channel can opt in by including both built-in messages with their original readers and audiences. */
export function logicUiMessages(schema: Contract) {
	const panel = schema.find(schema.mode + ':' + UI_PANEL_ID);
	const event = schema.find(schema.mode + ':' + UI_EVENT_ID);
	if (panel?.version !== version || panel.kind !== 'owner' || panel.data !== uiPanelField ||
		event?.version !== version || event.kind !== 'command' || event.data !== uiEventField) return undefined;
	return { panel: panel as ReturnType<typeof uiPanelMessage>, event: event as ReturnType<typeof uiEventMessage> };
}
