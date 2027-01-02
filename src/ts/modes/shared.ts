import type { CreateEntityMethod, MixinEntity } from '../common/interfaces';
import { tileHeight, tileWidth } from '../common/constants';
import { mixColliderRect } from '../common/colliders';
import { branchPine } from './expedition/shared/entities';
import { registerCity } from './survival/shared/entities';

export { keyTrade as studioTrade, createKeyTrader as createStudioTrader } from './expedition/shared/trader';

// Append calls in wire order on every server. Enumerating the result would put numeric placement names first.
/** Append mode factories to the shared entity catalog. Preserve call order to keep existing type IDs stable. */
export function registerModeObjects(register: (key: string, ...mixins: MixinEntity[]) => CreateEntityMethod) {
	return {
		branchPine: register(branchPine.key, ...branchPine.mixins),
		invisibleWall: register('collider-invisible-wall', mixColliderRect(-tileWidth / 2, -tileHeight / 2, tileWidth, tileHeight, true, true)),
		...registerCity(register),
	};
}
