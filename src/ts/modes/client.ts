import { branchPineView, checkPine } from './expedition/client/entities';
import { survivalClient } from './survival/client';
import type { ClientMode } from '../client/modeNetwork';
import { townClient } from '../client/weapons/town';

export { rewardExamples as operationExamples } from './expedition/client/rewards';

export const clientModes: ClientMode[] = [survivalClient, townClient];

export const modeViews = [branchPineView];
export const modeViewChecks = [checkPine];
