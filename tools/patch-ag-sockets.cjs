'use strict';

const fs = require('node:fs');

if (require('ag-sockets/package.json').version !== '4.7.0' || !require('ws/package.json').version.startsWith('8.')) {
	throw new Error('Review the ag-sockets patches and run tools/pending-socket.test.cjs');
}

function patch(file, original, fixed) {
	const source = fs.readFileSync(file, 'utf8');
	if (source.includes(fixed)) return;
	if (!source.includes(original)) throw new Error('Unexpected ag-sockets source in ' + file);
	fs.writeFileSync(file, source.replace(original, fixed));
}

// isConnected is only set after the version frame. Cancellation must also close a pending transport.
patch(require.resolve('ag-sockets/dist/clientSocket'),
	'if (clientSocket.isConnected) {\n                socket.close();',
	'if (socket.readyState < WebSocket.CLOSING) {\n                socket.close();');

// The shared packet writer can be reused before ws drains an earlier client's frame.
patch(require.resolve('ag-sockets/dist/serverSocket'),
	'socket.send(Buffer.from(data.buffer, data.byteOffset, data.byteLength));',
	'socket.send(Buffer.from(data));');

// ws 8 sends (Buffer, isBinary). Restore text before the byte count, forceBinary check and packet decoder.
patch(require.resolve('ag-sockets/dist/serverSocket'),
	'var messageLength = utils_1.getLength(message);',
	"if (flags === false) message = message.toString('utf8');\n                var messageLength = utils_1.getLength(message);");
