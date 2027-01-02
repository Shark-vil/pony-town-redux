import type { Vector } from '../../../common/logic';
import type { Side } from '../shared/district';

// Each leg is at most eight tiles. Start under the opaque deck and walk through the open arch.
export const approaches: Record<Side, Vector[]> = {
	west: [[16, 12], [16, 14.25], [16, 20], [16, 24], [23, 24]],
	north: [[46, 10], [46, 12.25], [46, 13], [39, 13], [32, 13], [32, 17]],
	east: [[49, 31], [49, 33.25], [46, 33.25], [46, 26], [46, 24], [41, 24]],
	south: [[16, 32], [16, 34.25], [16, 35], [24, 35], [32, 35], [32, 31]],
};
