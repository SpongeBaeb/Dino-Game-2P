const test = require('node:test');
const assert = require('node:assert/strict');
const Base = require('../js/trial/attack-trial-rules.js');
const G = require('../js/trial/runner-trial-rules.js');
const R = G.RULES;
const ANY = Array.from({ length: 130 }, (_, i) => i);
const CHORD = ['down', 'up', 'release'];

function playing(move, char = 'mort', rules = G) {
    const m = rules.createMatch();
    Object.assign(m, { special: 'chars', chars: { p1: 'mort', p2: char }, runnerMove: move });
    while (m.phase !== 'playing') rules.step(m);
    return m;
}
const press = (m, player, ...actions) => actions.forEach(action => G.input(m, player, action));
/** attack을 하고, 틱마다 react를 부른 뒤의 경기 */
function run(m, attack, react = () => {}, ticks = 200) {
    attack(m);
    for (let t = 0; t < ticks && m.phase === 'playing'; t++) { react(m, t); G.step(m); }
    return m;
}
const fire = m => press(m, 'p2', 'up');
const special = m => press(m, 'p2', ...CHORD);
const wall = ticks => m => { press(m, 'p2', 'down'); for (let i = 0; i < ticks; i++) G.step(m); press(m, 'p2', 'release'); };
const at = (tick, ...actions) => (m, t) => { if (t === tick) press(m, 'p1', ...actions); };
const windows = (move, attack, char, setup = () => {}) => ANY.filter(t => {
    const m = playing(move, char);
    setup(m);
    let worked = false;
    run(m, attack, (now, tick) => { at(t, ...CHORD)(now, tick); worked = worked || Boolean(now.act && now.act.done); });
    return worked && m.phase === 'playing';
}).length;

test('새 동작을 고르지 않으면 특수 공격 체험판과 똑같다', () => {
    const a = playing(null, 'mort', Base), b = playing(null);
    for (let t = 0; t < 600; t++) {
        for (const [rules, m] of [[Base, a], [G, b]]) {
            if (t % 90 === 5) for (const x of CHORD) rules.input(m, 'p2', x);
            if (t % 45 === 0) for (const x of CHORD) rules.input(m, 'p1', x);
            rules.step(m);
        }
        const { act, moveWait, returned, broken, dizzy, ...rest } = b;
        assert.deepEqual(rest, a);
    }
});

test('발차기는 때를 맞춰야 하고, 라운드 끝에도 되돌릴 틈이 있다', () => {
    for (const roundTick of [0, 1800, 3300]) for (const [name, attack, char] of [['불덩이', fire, 'mort'], ['익룡', special, 'tard']]) {
        const n = windows('kick', attack, char, m => { m.roundTick = roundTick; });
        assert.ok(n >= 7 && n <= 20, `${name} ${roundTick} ${n}`);
    }
});

test('되돌아간 공격에 맞은 공격자는 스태미나를 잃고 잠깐 공격하지 못한다', () => {
    let hit = null;
    const m = playing('kick');
    const t = ANY.find(tick => { const x = playing('kick'); let ok = false; run(x, fire, (now, n) => { at(tick, ...CHORD)(now, n); ok = ok || !!now.returned; }); return ok; });
    run(m, fire, (now, n) => {
        at(t, ...CHORD)(now, n);
        if (now.dizzy === G.DIZZY_TICKS && !hit) { hit = now.attacker.stamina; G.input(now, 'p2', 'up'); assert.equal(now.obstacles.length, 0); }
    });
    assert.ok(hit !== null && hit <= R.MAX_STAMINA - 25, `${hit}`);
});

test('발차기로 벽과 웅덩이는 막지 못하고, 그 앞에서는 그냥 뛴다', () => {
    assert.equal(windows('kick', wall(2)), 0);
    assert.equal(windows('kick', special, 'vita'), 0);
    const m = playing('kick');
    run(m, wall(2), () => {}, 100);
    press(m, 'p1', ...CHORD);
    assert.equal(m.act, null);
    assert.equal(m.runner.jumps, 1);
});

test('박치기는 두 벽을 모두 부수지만 불덩이에는 맞는다', () => {
    assert.ok(windows('butt', wall(2)) >= 9);
    assert.ok(windows('butt', wall(R.BIG_WALL_CHARGE_TICKS + 1)) >= 9);
    assert.equal(windows('butt', fire), 0);
});

test('동작을 하고 나면 몇 초 동안 다시 못 쓴다', () => {
    const m = playing('kick');
    press(m, 'p1', ...CHORD);
    let ticks = 0;
    while (m.moveWait > 0) { G.step(m); ticks++; }
    assert.equal(ticks, G.MOVES.kick.wait);
    assert.equal(m.act, null);
});

test('활공은 더 오래 떠 있고, 숙이는 키로 바로 내려온다', () => {
    const air = (...extra) => {
        const m = playing('glide');
        let t = 0;
        do { if (t === 0 || t === 20) press(m, 'p1', 'up'); for (const [when, action] of extra) if (t === when) press(m, 'p1', action); G.step(m); t++; } while (m.runner.y > R.GROUND_Y);
        return t;
    };
    const plain = air(), glide = air([48, 'up']), cut = air([48, 'up'], [55, 'down']);
    assert.ok(glide > plain + 8, `${plain} ${glide}`);
    assert.ok(cut < glide - 8, `${cut} ${glide}`);
});

test('경기를 JSON으로 옮겨도 이어서 똑같이 진행된다 (온라인의 장면 전송과 미리 그리기)', () => {
    for (const move of ['kick', 'butt', 'glide', 'mist', 'chars']) {
        let a = playing(move), b = playing(move);
        for (let t = 0; t < 500; t++) {
            for (const m of [a, b]) {
                if (t % 80 === 5) press(m, 'p2', 'up');
                if (t % 60 === 10) press(m, 'p1', 'down', 'up', 'release');
                if (t % 60 === 30) press(m, 'p1', 'up', 'up');
                if (t % 60 === 38) press(m, 'p1', 'up');
                G.step(m, { judge: false });
            }
            b = JSON.parse(JSON.stringify(b));
            assert.deepEqual(b, a);
        }
    }
});

test('활공으로 내려앉으면 잠깐 못 뛰고, 먼저 접고 내려오면 바로 뛸 수 있다', () => {
    const land = cut => {
        const m = playing('glide');
        for (let t = 0; t === 0 || m.runner.y > R.GROUND_Y; t++) {
            if (t === 0 || t === 20 || t === 48) press(m, 'p1', 'up');
            if (cut && t === 55) press(m, 'p1', 'down', 'release');
            G.step(m);
        }
        return G.input(m, 'p1', 'up');
    };
    assert.equal(land(false), false);
    assert.equal(land(true), true);
});

test('독 안개는 때를 맞추면 벽과 투사체를 통과하지만 웅덩이는 못 건넌다', () => {
    const passes = (attack, char) => ANY.filter(t => { let used = false; const m = run(playing('mist', char), attack, (now, n) => { at(t, ...CHORD)(now, n); used = used || !!now.act; }); return used && m.phase === 'playing'; }).length;
    for (const [attack, char] of [[fire, 'mort'], [wall(2), 'mort'], [wall(R.BIG_WALL_CHARGE_TICKS + 1), 'mort'], [special, 'tard']]) {
        const n = passes(attack, char);
        assert.ok(n >= 3 && n <= 12, `${char} ${n}`);
    }
    assert.equal(passes(special, 'vita'), 0);
});

test('공룡마다 자기 동작 하나만 나간다', () => {
    for (const [char, kind] of Object.entries(G.MOVE_BY_CHAR)) {
        const m = playing('chars');
        m.chars = { p1: char, p2: 'mort' };
        press(m, 'p1', ...(kind === 'glide' ? ['up', 'up', 'up'] : CHORD));
        for (let t = 0; t < 12 && !m.act; t++) { G.step(m); if (kind === 'glide') press(m, 'p1', 'up'); }
        assert.equal(m.act.kind, kind);
    }
});

test('깨진 얼음 조각은 발차기로 되돌리고 안개로 지나가지만, 박치기로는 못 막는다', () => {
    for (const roundTick of [0, 1800, 3300]) {
        const setup = m => { m.roundTick = roundTick; };
        const kick = windows('kick', special, 'doux', setup);
        assert.ok(kick >= 6 && kick <= 20, `발차기 ${kick}`);
        assert.equal(windows('butt', special, 'doux', setup), 0);
        const mist = ANY.filter(t => { let used = false; const m = playing('mist', 'doux'); setup(m); run(m, special, (now, n) => { at(t, ...CHORD)(now, n); used = used || !!now.act; }); return used && m.phase === 'playing'; }).length;
        assert.ok(mist >= 3 && mist <= 14, `안개 ${mist}`);
    }
});

test('얼음이 깨지기 전에 차면 헛친다', () => {
    const m = playing('kick', 'doux');
    let early = false;
    run(m, special, now => { if (!early && now.obstacles[0] && now.obstacles[0].x < 300 && !now.obstacles[0].broken) { early = true; press(now, 'p1', ...CHORD); } });
    assert.equal(early, true);
    assert.equal(m.returned, null);
    assert.equal(m.phase, 'roundOver');
});
