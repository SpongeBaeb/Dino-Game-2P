const test = require('node:test');
const assert = require('node:assert/strict');
const Base = require('../js/game-rules.js');
const G = require('../js/trial/attack-trial-rules.js');
const { pairs, storms } = require('../tools/simulate-attacks.js');
const R = G.RULES;

function playing(special, rules = G) {
    const m = rules.createMatch();
    if (G.BY_CHAR[special]) Object.assign(m, { special: 'chars', chars: { p1: 'mort', p2: special } });
    else if (special) m.special = special;
    while (m.phase !== 'playing') rules.step(m);
    return m;
}
/** 새 공격 하나를 쏘고, react대로 움직인 주자가 피했는지 */
function survives(m, react) {
    for (const action of ['down', 'up', 'release']) G.input(m, 'p2', action);
    for (let t = 0; t < 240 && m.phase === 'playing'; t++) { react(m, t); G.step(m); }
    return m.phase === 'playing';
}
const slide = (m, t) => { if (t === 0) G.input(m, 'p1', 'down'); };
const jumpAt = at => (m, t) => { if (t === at) G.input(m, 'p1', 'up'); };
const ANY = Array.from({ length: 120 }, (_, i) => i);

test('새 공격을 고르지 않으면 원래 규칙과 똑같다', () => {
    const a = playing(null, Base), b = playing(null);
    for (let t = 0; t < 900; t++) {
        for (const [rules, m] of [[Base, a], [G, b]]) {
            if (t % 70 === 5) rules.input(m, 'p2', 'down');
            if (t % 70 === 15) rules.input(m, 'p2', 'up'); // 충전 중의 불덩이
            if (t % 70 === 40) rules.input(m, 'p2', 'release');
            if (t % 45 === 0) rules.input(m, 'p1', 'up');
            rules.step(m);
        }
        assert.deepEqual({ ...b, wallAt: 0, wallBig: 0, lastWall: 0 }, { ...a, wallAt: 0, wallBig: 0, lastWall: 0 });
    }
});

test('익룡은 숙이면 지나가고, 가만히 있거나 한 번만 뛰면 언제 뛰어도 거의 맞는다', () => {
    assert.equal(survives(playing('swoop'), slide), true);
    assert.equal(survives(playing('swoop'), () => {}), false);
    const lucky = ANY.filter(t => survives(playing('swoop'), jumpAt(t))).length;
    assert.ok(lucky <= 3, `${lucky}`);
});

test('튀는 불덩이는 높게 오면 가만히, 낮게 오면 뛰어서 피한다', () => {
    const results = ANY.slice(0, 8).map(n => {
        const make = () => { const m = playing('bounce'); m.nextObstacleId += n; return m; };
        return [survives(make(), () => {}), ANY.filter(t => survives(make(), jumpAt(t))).length];
    });
    assert.equal(results.filter(([stay]) => stay).length, 4);
    for (const [, windows] of results) assert.ok(windows >= 15);
});

test('속임수에는 맞지 않는다', () => {
    assert.equal(survives(playing('feint'), () => {}), true);
});

test('모두 쓰기: 누르는 길이에 따라 다른 공격이 나가고, 벽 뒤의 불덩이는 0.5초 뒤부터 나간다', () => {
    const kindAfter = hold => {
        const m = playing('all');
        G.input(m, 'p2', 'down');
        for (let t = 0; t < hold; t++) G.step(m);
        G.input(m, 'p2', 'up');
        return m.obstacles[0].kind;
    };
    assert.equal(kindAfter(0), 'bounce');
    assert.equal(kindAfter(R.BIG_WALL_CHARGE_TICKS), 'swoop');

    const m = playing('all');
    G.input(m, 'p2', 'up');
    for (let t = 0; t < 14; t++) G.step(m);
    assert.equal(G.input(m, 'p2', 'fake'), true);
    assert.equal(m.obstacles[0].kind, 'feint');

    const wall = playing('all');
    G.input(wall, 'p2', 'down');
    G.input(wall, 'p2', 'release');
    G.step(wall);
    let waited = 0;
    while (!wall.obstacles.some(o => o.type === 'bullet') && waited < 100) { G.input(wall, 'p2', 'up'); G.step(wall); waited++; }
    assert.ok(waited >= 20 && waited <= 32, `${waited}`);
});

test('공룡마다 자기 특수 공격 하나만 나간다', () => {
    for (const [char, kind] of [['mort', 'bounce'], ['doux', 'feint'], ['tard', 'swoop'], ['vita', 'puddle']]) {
        const m = playing(char);
        for (const action of ['down', 'up', 'release']) G.input(m, 'p2', action);
        assert.deepEqual(m.obstacles.map(o => o.kind), [kind]);
        assert.equal(G.input(m, 'p2', 'fake'), false);
    }
});

test('독 웅덩이는 언제 한 번 뛰어도 맞고, 공중에서 한 번 더 뛰면 넉넉히 건넌다', () => {
    for (const roundTick of [0, 1800, 3300]) {
        const make = () => { const m = playing('vita'); m.roundTick = roundTick; return m; };
        assert.equal(survives(make(), () => {}), false);
        assert.equal(survives(make(), slide), false);
        assert.deepEqual(ANY.filter(t => survives(make(), jumpAt(t))), []);
        const twice = (at, gap) => (m, t) => { if (t === at || t === at + gap) G.input(m, 'p1', 'up'); };
        const windows = ANY.filter(t => survives(make(), twice(t, 25))).length;
        assert.ok(windows >= 12, `${windows}`);
    }
});

test('어떤 두 공격을 이어도, 마구 퍼부어도 피할 길이 있다', () => {
    for (const special of ['swoop', 'bounce', 'feint', 'all', 'mort', 'doux', 'tard', 'vita']) {
        assert.deepEqual(pairs(special, 1).bad, {});
        assert.equal(storms(special, 0, 5), 0);
    }
});
