import { AdminClient, ClientUpdate } from '../common/clientContracts';
import { AdminModel } from '../components/services/adminModel';
import { ModelSubscriber } from '../components/services/modelSubscriber';

export class ClientAdminActions implements AdminClient {
	constructor(private model: AdminModel) {
	}
	connected() {
		this.model.connectedToSocket();
	}
	disconnected() {
		this.model.disconnectedFromSocket();
	}
	invalidVersion() {
		this.model.versionError = true;
		this.model.stop();
	}
	updates(updates: ClientUpdate[]) {
		for (const { type, id, update } of updates) {
			const model = this.model[type] as ModelSubscriber<any>;

			if (model) {
				model.update(id, update);
			} else {
				console.error(`Invalid model type "${type}"`);
			}
		}
	}
}
