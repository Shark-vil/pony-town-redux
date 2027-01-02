// Sprite generation loads this catalogue before the asset revision manifest exists.
import { branchPineView, checkPine } from './expedition/client/entities';
import { checkCity, cityViews } from './survival/client/entities';

export { rewardExamples as operationExamples } from './expedition/client/rewards';

export const modeViews = [branchPineView, ...cityViews];
export const modeViewChecks = [checkPine, checkCity];
