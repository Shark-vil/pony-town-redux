import { writeBinary } from '../common/binaryUtils';
import { ServerRegion, IClient } from '../server/serverInterfaces';
import { writeRegion, writeUpdate } from '../server/updates';

export function encodeUpdateSimple(region: ServerRegion) {
	return writeBinary(writer => writeUpdate(writer, region));
}

// For testing
export function encodeRegionSimple(region: ServerRegion, client: IClient) {
	return writeBinary(writer => writeRegion(writer, region, client));
}
