const test = require('node:test');
const assert = require('node:assert');
const { EventEmitter } = require('node:events');
const attachLobby = require('../server/multiplayer/lobby.js');
const { createGuest } = require('../server/multiplayer/guest.js');
const GameRules = require('../js/game-rules.js');

const KEY = '0123456789abcdef'.repeat(2);

/** 소켓 서버를 흉내 냅니다. connect(이름)은 { say(이벤트, 값), last(이벤트), drop() }을 돌려줍니다. */
async function lobby(t, options = {}) {
    const io = new EventEmitter();
    let guard;
    io.use = fn => { guard = fn; };
    const saved = [];
    const attached = attachLobby(io, {
        authenticate: async ({ token, guest, key }) => (token ? { userId: token, username: token, mmr: 1000 } : createGuest(guest, key)),
        saveResult: async result => { saved.push(result); return { p1: { mmr: 990, games: 3 }, p2: { mmr: 990, games: 30 }, [result.winner]: { mmr: 1010, games: 10 } }; },
        ...options
    });
    const drops = [];
    t.after(() => { drops.forEach(drop => drop()); attached.close(); });
    async function connect(name, auth = { token: name }) {
        const incoming = new EventEmitter();
        const got = [];
        const socket = {
            data: {}, handshake: { auth: { rules: GameRules.VERSION, ...auth } },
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
            await until(() => a.last('found'));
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
    await until(() => b.last('found'));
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

/** 두 사람이 고르고, 둘 다 가만히 있다가 경기가 끝까지 갑니다. 기다리지 않도록 한 틱에 여러 틱을 진행합니다. */
async function playToEnd(t, a, b) {
    const overs = a.all('over').length;
    const { step } = GameRules;
    const fast = t.mock.method(GameRules, 'step', match => { for (let i = 0; i < 200; i++) step(match); });
    a.say('pick', 'mort');
    b.say('pick', 'doux');
    await until(() => a.all('over').length > overs);
    fast.mock.restore();
}

async function friends(t) {
    const all = await lobby(t);
    const a = await all.connect('a'), b = await all.connect('b');
    a.say('host');
    b.say('join', a.last('hosting').code);
    await playToEnd(t, a, b);
    return { ...all, a, b };
}

test('친구와 한 판 더는 둘 다 눌러야 시작하고, 컷신 없이 바로 고른다', async t => {
    const { a, b, saved } = await friends(t);
    assert.strictEqual(a.last('over').again, true);
    a.say('again');
    a.say('again');
    assert.strictEqual(a.all('found').length, 1);
    assert.strictEqual(b.all('againAsked').length, 1);
    b.say('again');
    assert.strictEqual(a.all('found').length, 2);
    assert.strictEqual(b.last('found').greetSeconds, 0);
    assert.notStrictEqual(a.last('found').you, b.last('found').you);
    await playToEnd(t, a, b);
    assert.strictEqual(a.last('over').again, true);
    assert.strictEqual(saved.length, 0);
});

for (const [how, go] of [['로비로 가면', p => p.say('leave')], ['접속이 끊기면', p => p.drop()], ['새 방을 만들면', p => p.say('host')], ['다른 상대를 찾으면', p => p.say('find')]]) {
    test(`결과 창에서 한 사람이 ${how} 한 판 더는 없어진다`, async t => {
        const { a, b } = await friends(t);
        a.say('again');
        b.say('again', go(b));
        assert.strictEqual(a.all('againGone').length, 1);
        assert.strictEqual(a.all('found').length, 1);
    });
}

test('같은 상대와 거듭해도 모든 판을 저장하고 MMR에 반영한다', async t => {
    const saved = [];
    const saveResult = async result => {
        saved.push(result);
        const next = player => ({ mmr: result[player].mmr + (result.winner === player ? 10 : -10), games: saved.length });
        return { p1: next('p1'), p2: next('p2') };
    };
    const { connect } = await lobby(t, { saveResult, rematchWaitSeconds: 0 });
    const a = await connect('a'), b = await connect('b');
    for (let game = 0; game < 5; game++) {
        const before = b.all('found').length;
        a.say('find');
        b.say('find');
        await until(() => b.all('found').length > before);
        a.say('pick', 'mort');
        b.say('pick', 'doux');
        const overs = a.all('over').length;
        b.say('leave');
        await until(() => a.all('over').length > overs);
        assert.strictEqual(a.last('over').again, false);
        const { before: from, after } = a.last('over').mmr;
        assert.strictEqual(after - from, 10);
    }
    assert.strictEqual(saved.length, 5);
});

test('방금 만난 상대보다 다른 사람을 먼저 만나고, 아무도 없으면 기다린 뒤 다시 만난다', async t => {
    const { connect } = await lobby(t, { rematchWaitSeconds: 0.5, leaveWaits: [0] });
    const a = await connect('a'), b = await connect('b'), c = await connect('c');
    const meet = async (x, y) => {
        const before = x.all('found').length;
        x.say('find');
        y.say('find');
        await until(() => x.all('found').length > before);
        x.say('leave');
    };
    await meet(a, b);
    a.say('find');
    b.say('find');
    assert.strictEqual(a.all('found').length, 1);
    c.say('find');
    await until(() => c.last('found'));
    assert.strictEqual(a.all('found').length, 2);
    assert.strictEqual(b.all('found').length, 1);
    c.say('leave');
    b.say('cancel');
    await meet(a, c); // 둘뿐이면 잠시 뒤 다시 만납니다
});

test('손님이 끊겼다가 다시 들어오면 기다리던 친구에게 바로 알린다', async t => {
    const { connect } = await lobby(t);
    const host = await connect('host'), guest = await connect('guest', { guest: 'a', key: KEY });
    host.say('host');
    guest.say('join', host.last('hosting').code);
    await playToEnd(t, host, guest);
    host.say('again');
    const back = await connect('guest', { guest: 'a', key: KEY }); // 서버는 아직 옛 연결이 끊긴 줄 모릅니다
    assert.strictEqual(host.all('againGone').length, 1);
    assert.ok(back.last('me'));
});

test('손님은 친구 방에서만 놀 수 있다', async t => {
    const { connect, saved } = await lobby(t);
    const guest = await connect('guest', { guest: ' a ', key: KEY }), other = await connect('a');
    assert.deepStrictEqual(guest.last('me'), { username: '손님 a', mmr: null, guest: true, needsTutorial: false });
    other.say('find');
    guest.say('find');
    assert.strictEqual(guest.last('waiting'), undefined);
    assert.strictEqual(other.last('found'), undefined);
    other.say('host');
    guest.say('join', other.last('hosting').code);
    await playToEnd(t, guest, other);
    assert.strictEqual(guest.last('over').mmr.after, null);
    assert.strictEqual(saved.length, 0);
});

test('손님 닉네임은 보이는 글자가 있어야 하고 열 글자까지다', () => {
    for (const bad of ['', '   ', '\u3164', '\u200b\u200b', '...', 7, null, undefined, {}, 'a'.repeat(101)]) assert.strictEqual(createGuest(bad, KEY), null);
    assert.strictEqual(createGuest('김\u202e  철\n수', KEY).username, '손님 김 철 수');
    assert.strictEqual(createGuest('가나다라마바사아자차카', KEY).username, '손님 가나다라마바사아자차');
    for (const bad of [undefined, '', 'x'.repeat(32), KEY + '0', {}]) assert.strictEqual(createGuest('a', bad), null);
});

test('랭크에서는 상대 이름을 경기가 시작할 때 알려 준다', async t => {
    const { connect } = await lobby(t);
    const a = await connect('a'), b = await connect('b');
    a.say('find');
    b.say('find');
    await until(() => a.last('found'));
    assert.deepStrictEqual(Object.values(a.last('found').names), ['a']);
    a.say('pick', 'mort');
    b.say('pick', 'doux');
    assert.deepStrictEqual(Object.values(a.last('start').names).sort(), ['a', 'b']);
    assert.deepStrictEqual(a.last('start').mmrs, { p1: 1000, p2: 1000 });
    b.say('leave');
    await until(() => a.last('over'));
    assert.deepStrictEqual(a.last('over').placement, { game: 10, of: 10 });
});

test('랭크에서 고르다 나간 사람만, 거듭할수록 오래 기다린다', async t => {
    t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
    const { connect } = await lobby(t, { rematchWaitSeconds: 0 });
    const other = await connect('other');
    let quitter = await connect('quitter');
    for (const [wait, how] of [[30, 'leave'], [120, 'drop'], [600, 'leave'], [600, 'leave']]) {
        const met = other.all('found').length;
        other.say('find');
        quitter.say('find');
        await until(() => other.all('found').length > met);
        if (how === 'drop') {
            quitter.drop();
            quitter = await connect('quitter');
        } else quitter.say('leave');
        quitter.say('find');
        assert.deepStrictEqual(quitter.last('mustWait'), { seconds: wait });
        t.mock.timers.tick(wait * 1000);
    }
    assert.strictEqual(other.last('mustWait'), undefined);
    quitter.say('host'); // 기다리는 동안에도 친구 방은 됩니다
    assert.ok(quitter.last('hosting'));
});

test('튜토리얼을 마치지 않은 사람은 랭크 상대를 찾을 수 없고 친구 방은 쓸 수 있다', async t => {
    const { connect } = await lobby(t, {
        authenticate: async ({ token }) => ({ userId: token, username: token, mmr: 1000, needsTutorial: token === 'newbie' })
    });
    const newbie = await connect('newbie'), other = await connect('other');
    assert.strictEqual(newbie.last('me').needsTutorial, true);
    assert.strictEqual(other.last('me').needsTutorial, false);
    other.say('find');
    newbie.say('find');
    assert.strictEqual(newbie.last('waiting'), undefined);
    assert.strictEqual(other.last('found'), undefined);
    other.say('cancel');
    newbie.say('host');
    other.say('join', newbie.last('hosting').code);
    assert.strictEqual(newbie.last('found').friendly, true);
});

test('한 경기의 고기는 두 사람 모두에게 같다', async t => {
    const { connect } = await lobby(t);
    const host = await connect('host'), guest = await connect('guest');
    host.say('host');
    guest.say('join', host.last('hosting').code);
    host.say('skins', { meat: 'steak' });
    guest.say('skins', { meat: 'fish' });
    host.say('pick', 'mort');
    guest.say('pick', 'doux');
    const { skins } = host.last('start');
    assert.deepStrictEqual(skins.p1, skins.p2);
    assert.ok(['steak', 'fish'].includes(skins.p1.meat));
    assert.deepStrictEqual(guest.last('start').skins, skins);
});

test('랭크 결과에는 저장할 때 구한 순위를 각자에게 보내고, 친구 방에는 보내지 않는다', async t => {
    const saveResult = async () => ({ p1: { mmr: 1010, games: 20, standing: { after: 1 } }, p2: { mmr: 990, games: 20, standing: { after: 2 } } });
    for (const friendly of [true, false]) {
        const { connect } = await lobby(t, { saveResult });
        const a = await connect('a'), b = await connect('b');
        if (friendly) {
            a.say('host');
            b.say('join', a.last('hosting').code);
        } else {
            a.say('find');
            b.say('find');
            await until(() => a.last('found'));
        }
        a.say('pick', 'mort');
        b.say('pick', 'doux');
        b.say('leave');
        await until(() => a.last('over') && b.last('over'));
        for (const player of [a, b]) {
            const expected = friendly ? null : { after: player.last('found').you === 'p1' ? 1 : 2 };
            assert.deepStrictEqual(player.last('over').standing, expected);
        }
    }
});

test('업데이트 전에 열어 둔 화면은 들어오지 못하고, 새로 고치라는 안내를 받는다', async t => {
    const { connect } = await lobby(t);
    const now = await connect('철수');
    const veryOld = await connect('철수', { token: '철수', rules: undefined });
    const old = await connect('영희', { token: '영희', rules: GameRules.VERSION - 1 });
    assert.equal(veryOld.all('replaced').length, 1);
    assert.equal(old.all('outdated').length, 1);
    for (const page of [veryOld, old]) assert.equal(page.last('me'), undefined);
    assert.equal(now.all('replaced').length, 0); // 새 화면을 쓰던 사람은 끊기지 않습니다
    now.say('host');
    assert.ok(now.last('hosting').code);
});
