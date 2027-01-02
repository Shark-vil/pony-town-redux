import { signOperation } from '../../src/ts/common/blueprint'
import { logicCatalog } from '../../src/ts/common/logicCatalog'
import { cutKeyOperation, lockedChest } from '../../src/ts/modes/expedition/shared/reward'
import { keyTrade } from '../../src/ts/modes/expedition/shared/trader'

export default {
	load() {
		return logicCatalog([signOperation, cutKeyOperation, lockedChest, keyTrade])
	}
}
