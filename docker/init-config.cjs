const { randomBytes } = require('node:crypto');
const { writeFileSync } = require('node:fs');
const { resolve } = require('node:path');
const template = require('../config-template.json');

const randomSecret = () => randomBytes(32).toString('hex');
function createConfig(file, overrides) {
	const config = {
		...template,
		secret: randomSecret(),
		token: randomSecret(),
		db: `mongodb://pony:${randomSecret()}@mongo:27017/ponytown`,
		oauth: {},
		passwordAuth: true,
		...overrides,
	};
	try {
		writeFileSync(file, JSON.stringify(config, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
	} catch (error) {
		if (error.code !== 'EEXIST') throw error;
		return false;
	}
	return true;
}

if (require.main === module) {
	// The default Compose service starts and exposes only the first game.
	const created = createConfig(resolve(__dirname, '../config.json'), { servers: template.servers.slice(0, 1) });
	console.log(created ? 'Created config.json' : 'Found config.json');
}

module.exports = createConfig;
