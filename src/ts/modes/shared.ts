import type { CreateEntityMethod, MixinEntity } from '../common/interfaces';
import { branchPine } from './expedition/shared/entities';

export { keyTrade as studioTrade, createKeyTrader as createStudioTrader } from './expedition/shared/trader';

// Append calls in wire order on every server. Enumerating the result would put numeric placement names first.
export function registerModeObjects(register: (key: string, ...mixins: MixinEntity[]) => CreateEntityMethod) {
	return {
		branchPine: register(branchPine.key, ...branchPine.mixins),
	};
}
