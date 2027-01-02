import type { ClientMode } from '../client/modeNetwork';
import { townClient } from '../client/weapons/town';
import { survivalClient } from './survival/client';

export const clientModes: ClientMode[] = [survivalClient, townClient];
