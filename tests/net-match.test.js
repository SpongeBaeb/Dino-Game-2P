const test = require('node:test');
const assert = require('node:assert');
const G = require('../js/game-rules.js');
const NetMatch = require('../js/net-match.js');
const GameSession = require('../server/multiplayer/gameSession.js');
const TICK = 1000 / 60;

/** 왕복 지연과 흔들림이 있는 통신을 흉내 내 경기를 돌립니다. script(시각ms) → [player, action] 목록 */
function simulate({ rtt, otherRtt = rtt, jitter = 0, ms, script, chars }) {
    let seed = 3;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const delay = id => (id === 'p1' ? rtt : otherRtt) / 2 + random() * jitter;
    const mail = [];
    const post = (at, run, line) => { // 소켓처럼 보낸 순서를 지킵니다
        at = Math.max(at, line.last || 0);
        line.last = at;
        mail.push({ at, run });
    };
    let now = 0;
    const clients = {}, up = { p1: {}, p2: {} }, downLine = { p1: {}, p2: {} };
    const history = {};
    const session = new GameSession({
        chars,
        onSnapshot(s) {
            const copy = JSON.stringify(s);
            for (const id of ['p1', 'p2']) post(now + delay(id), () => clients[id].receive(JSON.parse(copy), now), downLine[id]);
        },
        onFinish() {}
    });
    for (const id of ['p1', 'p2']) {
        clients[id] = NetMatch.create({ player: id, send: input => post(now + delay(id), () => session.input(id, input), up[id]) });
        clients[id].setRtt(Math.max(rtt, otherRtt) + jitter);
    }
    session.sendSnapshot();
    const shown = { p1: [], p2: [] };
    for (let step = 0; step * TICK < ms; step++) {
        now = step * TICK;
        mail.sort((a, b) => a.at - b.at);
        while (mail.length && mail[0].at <= now) mail.shift().run();
        session.tick();
        history[session.match.tick] = G.clone(session.match);
        for (const [id, action] of script(step)) clients[id].press(action, now);
        for (const id of ['p1', 'p2']) {
            const v = clients[id].view(now);
            if (v) shown[id].push(v);
        }
    }
    return { session, shown, history };
}

const script = step => {
    const t = step - 200;
    if (t < 0) return [];
    const out = [];
    if (t % 100 === 0) out.push(['p1', 'up']);
    if (t % 100 === 20) out.push(['p1', 'up']);
    if (t % 230 === 60) out.push(['p2', 'up']);
    return out;
};

for (const [rtt, jitter] of [[0, 0], [60, 10], [150, 20], [300, 20]]) {
    test(`왕복 ${rtt}ms: 내 캐릭터는 서버와 똑같이 움직이고 순간이동하지 않는다`, () => {
        const { shown, history } = simulate({ rtt, jitter, ms: 9000, script });
        let compared = 0, wrong = 0, jumped = 0;
        shown.p1.forEach((v, i) => {
            const real = history[v.tick];
            if (!real || real.phase !== 'playing' || v.phase !== 'playing') return;
            compared++;
            if (Math.abs(real.runner.y - v.runner.y) > 0.01) wrong++;
            const before = shown.p1[i - 1];
            if (before.phase === 'playing' && Math.abs(before.runner.y - v.runner.y) > 25) jumped++;
        });
        assert.ok(compared > 200, `비교한 장면 ${compared}`);
        assert.equal(wrong, 0);
        assert.equal(jumped, 0);
    });
}

test('누른 순간 바로 화면에 반영된다', () => {
    const { shown } = simulate({ rtt: 200, ms: 4000, script: s => s === 220 ? [['p1', 'up']] : [] });
    const first = shown.p1.findIndex(v => v.runner.y > G.RULES.GROUND_Y);
    assert.ok(shown.p1[first].phase === 'playing');
    const started = shown.p1.length - (Math.ceil(4000 / TICK) - 220);
    assert.ok(first - started <= 2, `${first - started}틱 늦음`);
});

test('통신 속도가 달라도 상대의 공격을 똑같이 일찍 본다', () => {
    // 주자(p1)의 화면에 불덩이가 처음 보일 때 남은 거리
    const firstSeen = (rtt, otherRtt) => {
        const { shown } = simulate({ rtt, otherRtt, ms: 5000, script: s => s === 220 ? [['p2', 'up']] : [] });
        return shown.p1.find(v => v.obstacles.length).obstacles[0].x;
    };
    const fast = firstSeen(20, 200), slow = firstSeen(200, 20);
    assert.ok(Math.abs(fast - slow) <= 30, `빠른 쪽 ${fast}, 느린 쪽 ${slow}`);
});

test('이상한 입력은 버린다', () => {
    const s = new GameSession({ onSnapshot() {}, onFinish() {} });
    for (const bad of [null, {}, { action: 'win', tick: 1, seq: 1 }, { action: 'up', tick: 'x', seq: 1 }, { action: 'up', tick: 1, seq: 0 }]) s.input('p1', bad);
    assert.equal(s.waiting.p1.length, 0);
    s.input('p1', { action: 'up', tick: 1e9, seq: 1 });
    assert.ok(s.waiting.p1[0].tick <= 30);
    for (let i = 2; i < 200; i++) s.input('p1', { action: 'up', tick: 5, seq: i });
    assert.ok(s.waiting.p1.length <= 40);
});

test('틱 사이 비율까지 더하면 144Hz 화면에서도 시간이 고르게 흐른다', () => {
    const net = NetMatch.create({ player: 'p1', send() {} });
    const match = G.createMatch();
    const FRAME = 1000 / 144;
    let last = null;
    for (let i = 0; i < 600; i++) {
        const now = i * FRAME;
        while ((match.tick + 1) * TICK <= now) G.step(match);
        if (i % 14 === 0) net.receive({ match: G.clone(match), ack: { p1: 0, p2: 0 } }, now);
        const shown = net.view(now).tick + net.part();
        if (i > 60) assert.ok(Math.abs(shown - last - FRAME / TICK) < 0.03, `${i}번째 장면에서 ${shown - last}틱`);
        last = shown;
    }
});

test('서버 소식이 끊기면 틱 사이에서도 멈춘다', () => {
    const net = NetMatch.create({ player: 'p1', send() {} });
    net.receive({ match: G.createMatch(), ack: { p1: 0, p2: 0 } }, 0);
    net.view(0);
    const stopped = net.view(3000).tick;
    assert.equal(net.part(), 0);
    assert.equal(net.view(3010).tick, stopped);
});

test('도망자의 동작은 늦은 통신에서도 누른 사람의 화면과 서버가 똑같다', () => {
    const CHORD = ['down', 'up', 'release'];
    for (const p1 of Object.keys(G.MOVE_BY_CHAR)) for (const rtt of [0, 150]) {
        const { shown, history } = simulate({ rtt, jitter: rtt / 10, ms: 14000, chars: { p1, p2: 'mort' }, script: step => {
            const t = step - 200, out = [];
            if (t < 0) return out;
            if (p1 === 'tard') { if ([0, 20, 40].includes(t % 200)) out.push(['p1', 'up']); }
            else if (t % 230 === 120) CHORD.forEach(action => out.push(['p1', action]));
            if (t % 230 === 60 && p1 !== 'mort') out.push(['p2', 'up']);
            return out;
        } });
        let acted = 0;
        for (const v of shown.p1) {
            const real = history[v.tick];
            if (!real || real.phase !== 'playing' || v.phase !== 'playing') continue;
            if (v.act && v.act.t === 0) continue; // 누른 바로 그 틱은 서버의 기록이 누르기 전에 적힌 것입니다
            if (real.act) acted++;
            assert.deepEqual([v.act && [v.act.kind, v.act.t, v.act.done], v.moveWait], [real.act && [real.act.kind, real.act.t, real.act.done], real.moveWait], `${p1} ${rtt}ms ${v.tick}틱`);
        }
        assert.ok(acted > 10, `${p1} ${acted}`);
    }
});
