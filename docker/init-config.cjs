const { randomBytes } = require('node:crypto');
const { writeFileSync } = require('node:fs');
const { resolve } = require('node:path');
const config = require('../config-template.json');

const randomSecret = () => randomBytes(32).toString('hex');
Object.assign(config, {
	secret: randomSecret(),
	token: randomSecret(),
	db: `mongodb://pony:${randomSecret()}@mongo:27017/ponytown`,
	oauth: {},
	passwordAuth: true,
});

const file = resolve(__dirname, '../config.json');
try {
	writeFileSync(file, JSON.stringify(config, null, 2) + '\n', { flag: 'wx' });
	console.log('Created config.json');
} catch (error) {
	if (error.code !== 'EEXIST') throw error;
	console.log('Found config.json');
}
