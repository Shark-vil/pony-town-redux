import { RuleHost } from '../../../server/scripts/host';

const [, , project, phase] = process.argv;
const host = new RuleHost({ id: 'expedition', width: 32, height: 32 }, ['tree', 'branchPine'], () => true, report => {
	// Allow compile() to send its request before the test kills this process.
	if (report.status === phase) setImmediate(() => process.send!(phase));
}, project);
process.once('disconnect', () => process.exit());
host.initialize();
setInterval(() => host.update(), 20);
