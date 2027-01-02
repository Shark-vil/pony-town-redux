import { branchPineView, checkPine } from './expedition/client/entities';
import { survivalClient } from './survival/client';
import { checkCity, cityViews } from './survival/client/entities';
import type { ClientMode } from '../client/modeNetwork';
import { townClient } from '../client/weapons/town';

export { rewardExamples as operationExamples } from './expedition/client/rewards';

export const clientModes: ClientMode[] = [survivalClient, townClient];

export const modeViews = [branchPineView, ...cityViews];
export const modeViewChecks = [checkPine, checkCity];
