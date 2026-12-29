const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../js/game-rules.js');
const { pairs, storms } = require('../tools/simulate-attacks.js');
const R = G.RULES;

/** special: 공격하는 공룡 */
function playing(special, runner = 'mort') {
    const m = G.createMatch({ p1: runner, p2: special });
    while (m.phase !== 'playing') G.step(m);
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

test('공룡을 정하지 않은 경기에는 특수 공격이 없고, 벽 키를 누른 채 불덩이 키를 눌러도 보통 불덩이가 나간다', () => {
    const m = playing(null);
    assert.equal(G.canSpecial(m), false);
    for (const action of ['down', 'up']) G.input(m, 'p2', action);
    assert.deepEqual(m.obstacles.map(o => [o.type, o.kind]), [['bullet', undefined]]);
    assert.equal(m.attacker.charging, true);
});

test('익룡은 숙이면 지나가고, 가만히 있거나 한 번만 뛰면 언제 뛰어도 거의 맞는다', () => {
    assert.equal(survives(playing('tard'), slide), true);
    assert.equal(survives(playing('tard'), () => {}), false);
    const lucky = ANY.filter(t => survives(playing('tard'), jumpAt(t))).length;
    assert.ok(lucky <= 3, `${lucky}`);
});

test('튀는 불덩이는 높게 오면 가만히, 낮게 오면 뛰어서 피한다', () => {
    const results = ANY.slice(0, 8).map(n => {
        const make = () => { const m = playing('mort'); m.nextObstacleId += n; return m; };
        return [survives(make(), () => {}), ANY.filter(t => survives(make(), jumpAt(t))).length];
    });
    assert.equal(results.filter(([stay]) => stay).length, 4);
    for (const [, windows] of results) assert.ok(windows >= 15);
});

test('깨지는 얼음은 가만히 있거나 숙이거나 너무 일찍 뛰면 맞고, 깨진 뒤에 뛰면 넘는다', () => {
    for (const roundTick of [0, 1800, 3300]) {
        const make = () => { const m = playing('doux'); m.roundTick = roundTick; return m; };
        const watch = make();
        for (const action of ['down', 'up', 'release']) G.input(watch, 'p2', action);
        let broke = 0;
        while (!watch.obstacles[0].broken) { G.step(watch); broke++; }
        assert.equal(survives(make(), () => {}), false);
        assert.equal(survives(make(), slide), false);
        const windows = ANY.filter(t => survives(make(), jumpAt(t)));
        assert.ok(windows.length >= 12 && windows[0] >= broke - 6, `${broke} ${windows}`);
        assert.ok(windows[windows.length - 1] - broke >= 28, '깨진 것을 보고 뛸 시간이 있어야 합니다');
    }
});

test('공룡마다 하나씩 쓸 때는 벽 뒤의 불덩이가 0.5초 뒤부터 나간다', () => {
    const wall = playing('vita');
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

test('공룡마다 뛰는 높이가 달라도, 네 공룡 모두 네 특수 공격을 같은 해법으로 피한다', () => {
    const twice = (at, gap) => (m, t) => { if (t === at || t === at + gap) G.input(m, 'p1', 'up'); };
    for (const runner of Object.keys(G.BY_CHAR)) for (const roundTick of [0, 1800, 3300]) {
        const make = (attacker, skip = 0) => { const m = playing(attacker, runner); m.roundTick = roundTick; m.nextObstacleId += skip; return m; };
        const count = (attacker, how, skip) => ANY.filter(t => survives(make(attacker, skip), how(t))).length;
        assert.equal(survives(make('tard'), slide), true);
        assert.ok(count('doux', jumpAt) >= 12);
        for (let skip = 0; skip < 8; skip++) assert.ok(survives(make('mort', skip), () => {}) || count('mort', jumpAt, skip) >= 12);
        assert.ok(count('vita', t => twice(t, 25)) >= 12);
        assert.ok(count('vita', jumpAt) <= 6, '한 번 뛰어서 넘는 것은 운이 좋을 때뿐이어야 합니다');
        for (const attacker of Object.keys(G.BY_CHAR)) {
            assert.deepEqual(pairs(attacker, 1, runner, [roundTick]).bad, {});
            assert.equal(storms(attacker, 0, 2, runner), 0);
        }
    }
});

test('어떤 두 공격을 이어도, 마구 퍼부어도 피할 길이 있다', () => {
    for (const special of ['mort', 'doux', 'tard', 'vita']) {
        assert.deepEqual(pairs(special, 1).bad, {});
        assert.equal(storms(special, 0, 5), 0);
    }
});
