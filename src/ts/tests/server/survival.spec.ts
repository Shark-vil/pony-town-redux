import '../lib';
import { expect } from 'chai';
import { frame, Message } from '../../common/modeNetwork';
import { EntityFlags } from '../../common/interfaces';
import { selectMode } from '../../modes/server';
import { ready, roster, wave } from '../../modes/survival/shared/messages';
import { activeChannel, receiveMode, syncChannel } from '../../server/modeNetwork';
import { IClient, ServerMap } from '../../server/serverInterfaces';
import { NotificationService } from '../../server/services/notification';
import { PartyService } from '../../server/services/party';
import { loadTerrain } from '../../server/terrain';
import { resolveDestination, World } from '../../server/world';
import { mockClient } from '../mocks';

describe('Zombie Survival', () => {
	let world: World;
	let lobby: ServerMap;
	let parties: PartyService;
	const notices = new NotificationService();

	before(() => loadTerrain());
	beforeEach(() => {
		const unused = {} as any;
		parties = new PartyService(notices, () => { });
		const server = { id: 'trial', mode: 'survival', flags: {} } as const;
		world = new World(server as any, selectMode(server), parties, unused, unused, notices, () => ({}), unused,
			{ stats: () => ({}) } as any);
		world.mode.install(world);
		world.initialize(1000);
		lobby = world.getMainMap();
	});
	afterEach(() => parties.dispose());

	function tick(ms = 100) {
		world.update(ms, world.now + ms);
		for (const c of world.clients) c.loading = false;
	}

	function join() {
		const c = mockClient({ map: lobby, isConnected: true, lastPacket: 1000 });
		Object.assign(c.pony, { id: 0, x: 16, y: 17, flags: EntityFlags.Movable });
		Object.assign(c.camera, { w: 600, h: 400 });
		world.clients.push(c);
		world.clientsByAccount.set(c.accountId, c);
		world.addEntity(c.pony, lobby);
		const values = new Map<string, string>();
		let ticket = '', sequence = 0;
		c.modeMessage = (token, seq, key, data) => {
			if (!seq || !key) values.clear();
			ticket = token;
			if (seq && key) values.set(key, data);
		};
		function read<T>(m: Message<'owner' | 'instance', T>) {
			syncChannel(world, c);
			const json = values.get(m.id);
			if (!json) throw new Error('Missing ' + m.id);
			return m.data.read(JSON.parse(json));
		}
		function send<T>(m: Message<'command' | 'request', T>, value: T) {
			return receiveMode(world, c, frame([ticket, ++sequence, m.id, m.version, value]), m.kind);
		}
		return { c, read, send, vote(value = true) { return send(ready, { value, revision: read(roster).revision }); } };
	}

	function invite(a: IClient, b: IClient) {
		parties.invite(a, b);
		notices.acceptNotification(b, b.notifications[0].id);
		expect(b.party).equal(a.party).and.not.undefined;
	}

	it('invalidates votes even when a party adds and removes a member between two ticks', () => {
		const a = join(), b = join(), c = join();
		invite(a.c, b.c);
		a.vote();
		expect(b.read(roster).ready).eql([a.c.pony.id]);
		expect(c.read(roster).ready).empty;
		const stale = a.read(roster).revision;
		invite(a.c, c.c);
		parties.leave(c.c);
		a.send(ready, { revision: stale, value: true });
		expect(b.read(roster).ready).empty;
		b.vote();
		b.vote(false);
		expect(a.read(roster).ready).empty;
		b.c.loading = true;
		a.vote();
		expect(a.read(roster).present).equal(1);
		expect(world.maps).length(1);
	});

	it('freezes two concurrent rosters and checks admission again when travel completes', () => {
		const a = join(), b = join(), c = join(), d = join();
		invite(a.c, b.c);
		invite(c.c, d.c);
		a.vote();
		c.vote();
		expect(world.mapSwitchQueue).empty;
		b.vote();
		d.vote();
		const [, first, second] = world.maps;
		expect(first.instance).not.equal(second.instance);
		expect(resolveDestination(world, first.id, c.c)).undefined;
		parties.leave(b.c);
		const outside = join();
		expect(world.switchToMap(outside.c, first, 16, 16)).false;
		d.c.shadowed = true;
		tick();
		expect(a.read(wave).phase).equal('Joining');
		tick();
		tick();
		tick();
		tick();
		expect(a.c.map).equal(first);
		expect(b.c.map).equal(first);
		expect(c.c.map).equal(second);
		expect(d.c.map).equal(lobby);
		expect(d.c.isSwitchingMap).false;
		expect(a.read(wave).players).equal(2);
		expect(c.read(wave).players).equal(1);
		expect(world.switchToMap(c.c, first, 16, 16)).false;
	});

	it('returns to an unready lobby and releases channels and entities, also on abandonment', () => {
		const a = join(), b = join();
		a.vote();
		b.vote();
		const [, first, second] = world.maps;
		const prop = first.regions.flatMap(r => r.entities)[0];
		world.sparseUpdate(world.now);
		expect(world.maps).length(3);
		tick();
		tick();
		world.leaveClient(b.c);
		world.sparseUpdate(world.now);
		expect(world.maps).not.include(second);
		expect(activeChannel(second)).undefined;
		expect(a.read(wave).phase).equal('Prepare');
		tick(21000);
		expect(a.c.map).equal(lobby);
		expect(a.read(roster).ready).empty;
		world.sparseUpdate(world.now);
		expect(world.maps).length(1);
		expect(activeChannel(first)).undefined;
		expect(world.getEntityById(prop.id)).undefined;
	});
});
