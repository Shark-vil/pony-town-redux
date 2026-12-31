import '../lib';
import { expect } from 'chai';
import { stub } from 'sinon';
import { currentUiPanel, sendUiEvent, watchUiPanel } from '../../client/logicUiMode';
import { ModeConnection } from '../../client/modeNetwork';
import { logicUiContract } from '../../common/logicUi';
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
			const panel = { title: '<b>Plain text</b>', text: '', progress: -1, input: '', button: 'OK', enabled: true };
			connection.receive(server, 'ticket', 1, 'town:uiPanel', JSON.stringify(panel));
			expect(currentUiPanel()).eql(panel);
			sendUiEvent(connection.channel!, 'button', '');
			expect(JSON.parse(server.modeCommand.firstCall.args[0])).eql(['ticket', 1, 'town:uiEvent', 1, { element: 'button', value: '' }]);
			connection.close();
			expect(currentUiPanel()).undefined;
			connection.receive(server, 'ticket', 2, 'town:uiPanel', JSON.stringify(panel));
			expect(currentUiPanel()).undefined;
		} finally {
			connection.close();
			off();
		}
	});

	it('disables panel actions and handles Escape without a game shortcut', () => {
		const view = new GameUi();
		const action = stub();
		view.action.subscribe(action);
		view.panel = { title: 'Panel', enabled: false };
		view.press();
		view.submit();
		expect(action.called).false;
		view.panel.enabled = true;
		view.value = 'value';
		view.submit();
		expect(action.firstCall.args[0]).eql({ element: 'input', value: 'value' });
		const event: any = { target: { blur: stub() }, preventDefault: stub(), stopPropagation: stub() };
		view.onEscape(event);
		expect(event.target.blur.calledOnce).true;
		expect(event.preventDefault.calledOnce).true;
		expect(event.stopPropagation.calledOnce).true;
	});
});
