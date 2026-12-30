import { branchPineView, checkPine } from './expedition/client/entities';
import type { ClientMode } from '../client/modeNetwork';

export const clientModes: ClientMode[] = [];

export const modeViews = [branchPineView];
export const modeViewChecks = [checkPine];
