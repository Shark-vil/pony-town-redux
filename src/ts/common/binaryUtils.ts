import { ClientOptions } from 'ag-sockets/dist/interfaces';
import { readObject, createBinaryReader } from 'ag-sockets/dist/packet/binaryReader';
import { BinaryWriter, getWriterBuffer, createBinaryWriter, resizeWriter } from 'ag-sockets/dist/packet/binaryWriter';

export function decodeSocketOptions(data: Uint8Array) {
	const options: ClientOptions & { hash: number; } = readObject(createBinaryReader(data));
	options.requestParams = { ...options.requestParams, stamp: options.hash };
	return options;
}

export function writeBinary(write: (writer: BinaryWriter) => void): Uint8Array {
	const writer = createBinaryWriter();

	do {
		try {
			write(writer);
			break;
		} catch (e) {
			if (e instanceof RangeError || /DataView/.test(e.message)) {
				resizeWriter(writer);
			} else {
				throw e;
			}
		}
	} while (true);

	return getWriterBuffer(writer);
}
