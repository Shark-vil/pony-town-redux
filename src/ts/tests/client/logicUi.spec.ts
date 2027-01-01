import '../lib';
import { expect } from 'chai';
import { stub } from 'sinon';
import { currentUiPanel, sendUiEvent, uiClientMode, watchUiPanel } from '../../client/logicUiMode';
import { ModeConnection } from '../../client/modeNetwork';
import { contract, message, text } from '../../common/modeNetwork';
import { logicUiContract, uiPanelMessage, uiEventMessage } from '../../common/logicUi';
import { GameUi } from '../../components/shared/game-ui/game-ui';

describe('Logic UI', () => {
	it('opens the built-in channel, sends an action and clears private state on travel', () => {
		const schema = logicUiContract('town');
		const server: any = { modeCommand: stub() };
		const connection = new ModeConnection([]);
		const changed = stub();
		const off = watchUiPanel(changed);
		try {
			expect(connection.receive(server, 'ticket', 0, 'town', schema.signature)).true;
			const panel = { generation: 'panel-a', title: '<b>Plain text</b>', text: '', progress: -1, input: '', button: 'OK', enabled: true };
			connection.receive(server, 'ticket', 1, 'town:uiPanel', JSON.stringify(panel));
			expect(currentUiPanel()).eql(panel);
			sendUiEvent(connection.channel!, 'button', '');
			expect(JSON.parse(server.modeCommand.firstCall.args[0])).eql(['ticket', 1, 'town:uiEvent', 2, { generation: panel.generation, element: 'button', value: '' }]);
			connection.close();
			expect(currentUiPanel()).undefined;
			connection.receive(server, 'ticket', 2, 'town:uiPanel', JSON.stringify(panel));
			expect(currentUiPanel()).undefined;
		} finally {
			connection.close();
			off();
		}
	});

	it('subscribes to private panels alongside custom events and disposes both', () => {
		const note = message('town:note', 1, 'event', text(16));
		const schema = contract('town', note, uiPanelMessage('town'), uiEventMessage('town'));
		const seen = stub(), off = stub();
		const connection = new ModeConnection([uiClientMode(schema, channel => {
			const unsubscribe = channel.on(note, seen);
			return () => { unsubscribe(); off(); };
		})]);
		const server = { modeCommand: stub() } as any;
		const panel = { generation: 'panel-a', title: 'Private', text: '', progress: -1, input: 'Text', button: '', enabled: true };
		try {
			expect(connection.receive(server, 'current', 0, 'town', schema.signature)).true;
			connection.receive(server, 'current', 1, 'town:note', JSON.stringify('hello'));
			connection.receive(server, 'current', 2, 'town:uiPanel', JSON.stringify(panel));
			expect(seen.calledOnceWithExactly('hello')).true;
			expect(currentUiPanel()).eql(panel);
			sendUiEvent(connection.channel!, 'input', 'hello');
			expect(JSON.parse(server.modeCommand.firstCall.args[0])[4]).eql({ generation: panel.generation, element: 'input', value: 'hello' });
			connection.receive(server, 'current', 3, 'town:uiPanel', JSON.stringify({ ...panel, generation: 'panel-b' }));
			sendUiEvent(connection.channel!, 'input', 'old', panel.generation);
			expect(server.modeCommand.calledOnce).true;
		} finally { connection.close(); }
		expect(off.calledOnce).true;
		expect(currentUiPanel()).undefined;
		expect(() => uiClientMode(contract('town', note))).throw('Missing');
	});

	it('disables panel actions and handles Escape without a game shortcut', () => {
		const view = new GameUi();
		const action = stub();
		view.action.subscribe(action);
		view.panel = { title: 'Panel', enabled: false, text: '', button: 'OK', input: 'Text', progress: -1, generation: 'a' };
		view.press();
		view.submit();
		expect(action.called).false;
		view.panel.enabled = true;
		view.value = 'value';
		view.submit();
		expect(action.firstCall.args[0]).eql({ generation: 'a', element: 'input', value: 'value' });
		const event: any = { target: { blur: stub() }, preventDefault: stub(), stopPropagation: stub() };
		view.onEscape(event);
		expect(event.target.blur.calledOnce).true;
		expect(event.preventDefault.calledOnce).true;
		expect(event.stopPropagation.calledOnce).true;
	});
});
