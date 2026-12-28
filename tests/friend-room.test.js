const test = require('node:test');
const assert = require('node:assert');
const { EventEmitter } = require('node:events');
const attachLobby = require('../server/multiplayer/lobby.js');

/** 소켓 서버를 흉내 냅니다. connect(이름)은 { say(이벤트, 값), last(이벤트), drop() }을 돌려줍니다. */
async function lobby(t, options = {}) {
    const io = new EventEmitter();
    let guard;
    io.use = fn => { guard = fn; };
    const saved = [];
    const attached = attachLobby(io, {
        authenticate: async token => ({ userId: token, username: token, mmr: 1000 }),
        saveResult: async result => { saved.push(result); return { p1: 990, p2: 990, [result.winner]: 1010 }; },
        ...options
    });
    const drops = [];
    t.after(() => { drops.forEach(drop => drop()); attached.close(); });
    async function connect(name) {
        const incoming = new EventEmitter();
        const got = [];
        const socket = {
            data: {}, handshake: { auth: { token: name } },
            on: (event, fn) => incoming.on(event, fn),
            emit: (event, data) => got.push({ event, data }),
            disconnect() { incoming.emit('disconnect'); }
        };
        await new Promise((resolve, reject) => guard(socket, error => (error ? reject(error) : resolve())));
        io.emit('connection', socket);
        drops.push(() => incoming.emit('disconnect'));
        return {
            say: (event, data) => incoming.emit(event, data),
            all: event => got.filter(m => m.event === event).map(m => m.data),
            last: event => got.filter(m => m.event === event).map(m => m.data).pop(),
            drop: () => incoming.emit('disconnect')
        };
    }
    return { connect, saved, attached };
}

const until = async check => {
    for (let i = 0; i < 200 && !check(); i++) await new Promise(resolve => setTimeout(resolve, 10));
    assert.ok(check(), '기다리던 일이 일어나지 않았습니다');
};

test('코드로 들어가면 두 사람이 친구 방에서 만난다', async t => {
    const { connect } = await lobby(t);
    const host = await connect('host'), guest = await connect('guest');
    host.say('host');
    const { code } = host.last('hosting');
    assert.match(code, /^[A-HJ-NP-Z2-9]{4}$/);
    guest.say('join', code.toLowerCase());
    for (const [player, name] of [[host, 'host'], [guest, 'guest']]) {
        const { you, names, friendly, host: isHost } = player.last('found');
        assert.strictEqual(names[you], name);
        assert.strictEqual(friendly, true);
        assert.strictEqual(isHost, name === 'host');
    }
    assert.notStrictEqual(host.last('found').you, guest.last('found').you);
});

test('방을 만든 사람이 늘 먼저 뛰지는 않는다', async t => {
    const { connect } = await lobby(t);
    const host = await connect('host'), guest = await connect('guest');
    for (let i = 0; i < 40; i++) {
        host.say('host');
        guest.say('join', host.last('hosting').code);
        guest.say('leave');
    }
    assert.deepStrictEqual([...new Set(host.all('found').map(found => found.you))].sort(), ['p1', 'p2']);
});

test('없는 코드, 이상한 값, 닫힌 방, 이미 찬 방에는 들어갈 수 없다', async t => {
    const { connect } = await lobby(t);
    const host = await connect('host'), guest = await connect('guest'), late = await connect('late');
    for (const bad of ['ZZZZ', '', null, undefined, 7, {}, ['A']]) guest.say('join', bad);
    assert.strictEqual(guest.all('joinFailed').length, 7);
    host.say('host');
    const closed = host.last('hosting').code;
    host.say('cancel');
    guest.say('join', closed);
    assert.strictEqual(guest.all('joinFailed').length, 8);
    host.say('host');
    const { code } = host.last('hosting');
    host.say('join', code);
    assert.strictEqual(host.all('joinFailed').length, 1);
    guest.say('join', code);
    late.say('join', code);
    assert.strictEqual(late.all('joinFailed').length, 1);
    assert.strictEqual(late.last('found'), undefined);
});

test('방을 만든 사람이 나가거나 다른 상대를 찾으면 방이 닫힌다', async t => {
    const { connect } = await lobby(t);
    const guest = await connect('guest');
    const gone = await connect('gone');
    gone.say('host');
    gone.drop();
    guest.say('join', gone.last('hosting').code);
    const busy = await connect('busy');
    busy.say('host');
    busy.say('find');
    guest.say('join', busy.last('hosting').code);
    assert.strictEqual(guest.all('joinFailed').length, 2);
});

test('상대를 찾던 사람이 방을 만들면 모르는 사람과 만나지 않는다', async t => {
    const { connect } = await lobby(t);
    const host = await connect('host'), other = await connect('other');
    host.say('find');
    host.say('host');
    other.say('find');
    assert.strictEqual(other.last('found'), undefined);
});

for (const friendly of [true, false]) {
    test(friendly ? '친구 방 경기는 저장하지 않아 MMR이 그대로다' : '모르는 상대와의 경기는 저장한다', async t => {
        const { connect, saved } = await lobby(t);
        const a = await connect('a'), b = await connect('b');
        if (friendly) {
            a.say('host');
            b.say('join', a.last('hosting').code);
        } else {
            a.say('find');
            b.say('find');
        }
        a.say('pick', 'mort');
        b.say('pick', 'doux');
        assert.ok(a.last('start'));
        b.say('leave');
        await until(() => a.last('over'));
        assert.strictEqual(saved.length, friendly ? 0 : 1);
        assert.strictEqual(a.last('over').friendly, friendly);
        assert.strictEqual(a.last('over').mmr.after, friendly ? 1000 : 1010);
    });
}

test('경기 중에 차단되면 내보내지고 상대가 이긴다', async t => {
    const { connect, saved, attached } = await lobby(t);
    const a = await connect('a');
    const b = await connect('b');
    a.say('find');
    b.say('find');
    a.say('pick', 'mort');
    b.say('pick', 'doux');
    assert.deepStrictEqual(attached.status(), { players: ['a', 'b'], rooms: 1, searching: 0, hosting: 0 });
    assert.strictEqual(attached.kickBanned('a'), true);
    await until(() => b.last('over'));
    assert.strictEqual(a.all('banned').length, 1);
    assert.strictEqual(b.last('over').winner, b.last('found').you);
    assert.strictEqual(saved.length, 1);
    assert.deepStrictEqual(attached.status().players, ['b']);
    assert.strictEqual(attached.kickBanned('a'), false);
});
