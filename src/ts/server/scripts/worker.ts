import { diagnostic, Diagnostic, Initialize, isRuleFile, Rule, WorkerReply, WorkerRequest } from './contract';

// Only mapped rule frames cross IPC. Errors can contain local paths, source text and secrets.
function location(message: string, error: unknown): Diagnostic {
	const result = diagnostic(message);
	if (!(error instanceof Error) || typeof error.stack !== 'string') return result;
	const frames: string[] = [];
	for (const frame of error.stack.replace(/\\/g, '/').split('\n').slice(1, 12)) {
		const match = /\/server\/rules\/([^:]{1,160}\.ts):(\d+):(\d+)\)?$/.exec(frame);
		if (!match || !isRuleFile(match[1])) continue;
		const [, file, line, column] = match;
		if (!frames.length) Object.assign(result, { file, line: +line, column: +column });
		frames.push(file + ':' + line + ':' + column);
	}
	if (frames.length) result.stack = frames.join('\n');
	return result;
}

function send(reply: WorkerReply) {
	if (process.connected) process.send!(reply);
}

process.once('disconnect', () => process.exit());
process.once('uncaughtException', error => send({ error: location('Script stopped unexpectedly.', error) }));

export function serve<T extends string>(initialize: Initialize<T>) {
	let use: Rule<T>;
	process.on('message', async (request: WorkerRequest) => {
		try {
			if ('map' in request) {
				let warning: Diagnostic | undefined;
				use = await initialize(Object.freeze(request.map), () => {
					warning = location('Review the marked rule before release.', new Error());
				});
				if (typeof use !== 'function') throw new Error();
				send({ ready: true, warning });
			} else {
				const { amount, respawnSeconds } = await use(request.target as T);
				// Never serialize a return object or a thrown value supplied by a script.
				if (typeof amount !== 'number' || typeof respawnSeconds !== 'number') throw new Error();
				send({ id: request.id, proposal: { amount, respawnSeconds } });
			}
		} catch (error) {
			send({ error: location('map' in request ? 'Initialization failed.' : 'Use failed. No reward applied.', error) });
		}
	});
}
