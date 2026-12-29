const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const test = require('node:test');

// Run after npm run ts with an isolated MongoDB instance.
const uri = process.env.PONY_TEST_MONGO;
test('MongoDB account, session and sign-in state', { skip: !uri }, async t => {
	const mongoose = require('mongoose');
	const { MongoStore } = require('connect-mongo');
	require('../src/scripts/server/boot');
	const { Account, Character, Auth, Event, FriendRequest, HideRequest } = require('../src/scripts/server/db');
	const { clearSessions, createEndPoints } = require('../src/scripts/server/api/admin');
	t.after(() => createEndPoints().events.destroy());
	const { createFailureIndex, lockSeconds } = require('../src/scripts/server/passwordProtection');
	const dbName = 'pony_test_' + randomUUID().replace(/-/g, '');
	await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 5000 });
	const db = mongoose.connection.db;
	t.after(async () => {
		try {
			if (db.databaseName === dbName) await db.dropDatabase();
		} finally {
			await mongoose.disconnect();
		}
	});
	assert.equal(db.databaseName, dbName);
	const owner = await Account.create({ name: 'A' });
	const other = await Account.create({ name: 'B' });

	await t.test('reads serialized sessions, enforces expiry and signs out just the selected account', async () => {
		const store = MongoStore.create({ client: mongoose.connection.getClient(), dbName });
		const sessions = db.collection('sessions');
		const get = id => new Promise((resolve, reject) => store.get(id, (err, data) => err ? reject(err) : resolve(data)));
		const session = (id, user, expires) => ({
			_id: id, session: JSON.stringify({ passport: { user } }), expires: new Date(expires),
		});
		const later = Date.now() + 60000;
		await sessions.insertMany([
			session('first', owner.id, later), session('second', owner.id, later),
			session('other', other.id, later), session('expired', other.id, Date.now() - 1000),
		]);
		assert.equal((await get('first')).passport.user, owner.id);
		assert.equal(await get('expired'), null);
		assert.equal((await sessions.indexes()).find(i => i.key.expires).expireAfterSeconds, 0);
		await clearSessions(owner.id);
		assert.equal(await get('first'), null);
		assert.equal(await get('second'), null);
		assert.equal((await get('other')).passport.user, other.id);
	});

	await t.test('shares an atomic failure window across logins and checks expiry before TTL cleanup', async () => {
		await createFailureIndex();
		const indexes = await db.collection('passwordFailures').indexes();
		assert.equal(indexes.find(i => i.key.expires).expireAfterSeconds, 0);
		const ip = '127.0.0.1';
		const now = Date.now();
		await Promise.all([ip, ip, '::ffff:' + ip].map(address => lockSeconds(address, true, now)));
		assert.equal(await lockSeconds(ip, false, now), 300);
		assert.equal(await lockSeconds(ip, false, now + 300000), 0);
		assert.equal(await lockSeconds(ip, true, now + 300001), 0);
	});

	await t.test('admin creation date changes persist and reset on the same document', async () => {
		const { createCommands } = require('../src/scripts/server/commands');
		const command = createCommands({}).find(c => c.names.includes('setcreated'));
		assert.equal(command.role, 'admin');
		const client = { account: owner, accountId: owner.id, pony: { id: 1 }, saysQueue: [] };
		const original = owner.createdAt;
		for (const [arg, date] of [['2015-01-01', new Date('2015-01-01')], ['reset', original]]) {
			await command.handler({}, client, arg);
			assert.deepEqual(owner.createdAt, date);
			assert.deepEqual((await Account.findById(owner.id)).createdAt, date);
		}
	});

	await t.test('admin character removal invalidates search results before refresh', async () => {
		const { findPonies, removeCharacter, removeAllCharacters } = require('../src/scripts/server/api/ponies');
		const removed = [];
		const service = { ponies: { removed: id => removed.push(id) } };
		const first = await Character.create({ account: owner._id, name: 'Search One' });
		const second = await Character.create({ account: owner._id, name: 'Search Two' });
		const third = await Character.create({ account: other._id, name: 'Search Three' });
		const query = { search: 'Search' };
		assert.equal((await findPonies(query, 0)).totalCount, 3);
		assert.equal((await findPonies({ search: 'exact:Search One' }, 0)).totalCount, 1);
		await removeCharacter(service, first.id);
		assert.deepEqual((await findPonies(query, 0)).items.sort(), [second.id, third.id].sort());
		assert.deepEqual((await findPonies({ search: 'exact:Search One' }, 0)).items, []);
		try {
			await removeAllCharacters(async (kind, id) => {
				assert.equal(kind, 'ponies');
				removed.push(id);
				assert.deepEqual(await findPonies(query, 0), { items: [third.id], totalCount: 1 });
			}, owner.id);
			assert.deepEqual(removed, [first.id, second.id]);
		} finally {
			await removeCharacter(service, third.id);
		}
	});

	await t.test('awaits document cleanup and preserves unrelated records', async () => {
		const account = owner._id;
		await Character.create([{ account, name: 'A' }, { account: other._id, name: 'B' }]);
		await Auth.create({ account, openId: 'test', provider: 'test' });
		await Event.create({ account, message: 'test' });
		await FriendRequest.create({ source: account, target: other._id });
		await HideRequest.create({ source: other._id, target: account });
		await owner.deleteOne();
		for (const model of [Auth, Event, FriendRequest, HideRequest]) {
			assert.equal(await model.countDocuments(), 0, model.modelName);
		}
		assert.equal(await Character.countDocuments(), 1);
		assert.equal((await Character.findOne()).account.toString(), other.id);
	});

	await t.test('merges and splits characters, ignores and hide requests from stored snapshots', async () => {
		const { mergeAccounts, splitAccounts } = require('../src/scripts/server/api/merge');
		const keep = await Account.create({ name: 'Kept', ignores: ['common', 'a'], state: { toys: 1 } });
		const split = await Account.create({
			name: 'Older', createdAt: new Date('2011-01-01'), ignores: ['common', 'b'], state: { toys: 2 },
		});
		const character = await Character.create({ account: split._id, name: 'Test' });
		const hide = await HideRequest.create({ source: split._id, target: other._id, name: other.name, date: new Date() });
		await mergeAccounts(keep.id, split.id, 'test', async () => {});
		const merged = await Account.findById(keep.id);
		assert.deepEqual(merged.createdAt, split.createdAt);
		assert.equal(merged.state.toys, 3);
		assert.equal((await Character.findById(character.id)).account.toString(), keep.id);
		const { id, data } = merged.merges[0];
		assert.equal(id, split.id);
		await splitAccounts(keep.id, merged.merges[0]._id.toString(), data.merge, data.account, 'test');
		const restored = await Account.findOne({ name: 'Older' });
		assert.deepEqual(Array.from((await Account.findById(keep.id)).ignores), ['common', 'a']);
		assert.deepEqual(Array.from(restored.ignores), ['common', 'b']);
		assert.equal((await Character.findById(character.id)).account.toString(), restored.id);
		const request = await HideRequest.findById(hide.id);
		assert.equal(request.source.toString(), restored.id);
		assert.equal(request.target.toString(), other.id);
		assert.equal(await HideRequest.countDocuments(), 1);
	});
});
