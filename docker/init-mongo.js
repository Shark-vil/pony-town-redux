const { URL } = require('url');
const config = require('/run/pony-town/config.json');
const uri = new URL(config.db);
const database = decodeURIComponent(uri.pathname.slice(1));

if (uri.hostname !== 'mongo' || !uri.username || !uri.password || !database) {
	throw new Error('Create a Docker config.json with docker/init-config.cjs before initializing MongoDB.');
}

db.getSiblingDB(database).createUser({
	user: decodeURIComponent(uri.username),
	pwd: decodeURIComponent(uri.password),
	roles: [{ role: 'readWrite', db: database }],
});
