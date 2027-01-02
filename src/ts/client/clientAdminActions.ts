import { AdminClient, ClientUpdate } from '../common/clientContracts';
import { AdminModel } from '../components/services/adminModel';
import { ModelSubscriber } from '../components/services/modelSubscriber';

/** Route the admin socket lifecycle and record updates to the browser model. */
export class ClientAdminActions implements AdminClient {
	/** Route this admin connection to the supplied model. */
	constructor(private model: AdminModel) {
	}
	/** Notify the admin model that its socket is ready. */
	connected() {
		this.model.connectedToSocket();
	}
	/** Notify the model that its admin connection ended. */
	disconnected() {
		this.model.disconnectedFromSocket();
	}
	/** Flag the incompatible build and stop the admin model. */
	invalidVersion() {
		this.model.versionError = true;
		this.model.stop();
	}
	/** Dispatch each model change to its subscriber by type and ID. */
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
