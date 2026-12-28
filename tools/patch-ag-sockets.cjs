'use strict';

// ag-sockets 4.7.0 sets isConnected only after the version frame. Cancel must
// also close a connecting socket or an open peer waiting for that frame.
const fs = require('node:fs');
const file = require.resolve('ag-sockets/dist/clientSocket');
const source = fs.readFileSync(file, 'utf8');
const original = 'if (clientSocket.isConnected) {\n                socket.close();';
const fixed = 'if (socket.readyState < WebSocket.CLOSING) {\n                socket.close();';

if (require('ag-sockets/package.json').version !== '4.7.0' ||
	(!source.includes(fixed) && !source.includes(original))) {
	throw new Error('Review the ag-sockets disconnect fix and run tools/pending-socket.test.cjs');
}

if (source.includes(original)) {
	fs.writeFileSync(file, source.replace(original, fixed));
}
