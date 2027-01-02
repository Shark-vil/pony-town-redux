import type { ClientMode } from '../client/modeNetwork';
import { townClient } from '../client/weapons/town';
import { survivalClient } from './survival/client';

/** Views available when a map opens a matching message contract. Keep existing entries when adding a mode. */
export const clientModes: ClientMode[] = [survivalClient, townClient];
