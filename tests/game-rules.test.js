const test = require('node:test');
const assert = require('node:assert');
const G = require('../js/game-rules.js');
const R = G.RULES;

function run(match, ticks) { for (let i = 0; i < ticks; i++) G.step(match); return match; }
function playing() { return run(G.createMatch(), R.COUNTDOWN_TICKS); }

/** 아무도 안 움직이면 맞는 공격을, 주어진 거리에서 행동해 피하는지 본다 */
function survives(setup, react) {
    const m = playing();
    setup(m);
    for (let i = 0; i < 200; i++) {
        react(m, m.obstacles[0]);
        G.step(m);
        if (m.phase !== 'playing') return false;
    }
    return m.dodged === 1;
}
const fire = m => G.input(m, 'p2', 'up');
const wall = ticks => m => { G.input(m, 'p2', 'down'); run(m, ticks); G.input(m, 'p2', 'release'); };

test('카운트다운 중에는 입력이 먹지 않는다', () => {
    const m = G.createMatch();
    assert.equal(G.input(m, 'p1', 'up'), false);
    assert.equal(playing().phase, 'playing');
});

test('가만히 있으면 파이어볼과 벽에 맞는다', () => {
    assert.equal(survives(fire, () => {}), false);
    assert.equal(survives(wall(0), () => {}), false);
});

test('파이어볼은 슬라이드로 피한다', () => {
    assert.equal(survives(fire, (m, o) => { if (o && o.x < 200 && !m.runner.sliding) G.input(m, 'p1', 'down'); }), true);
});

test('짧게 누른 벽은 점프 한 번, 끝까지 누른 벽은 2단 점프가 필요하다', () => {
    const jumpAt = (first, second) => (m, o) => {
        if (!o) return;
        if (o.x < first && m.runner.jumps === 0 && !m.done) { G.input(m, 'p1', 'up'); m.done = true; }
        if (second && m.runner.jumps === 1 && m.runner.vy < 1) G.input(m, 'p1', 'up');
    };
    const range = Array.from({ length: 60 }, (_, i) => 80 + i * 5);
    const wins = (ticks, second) => range.filter(x => survives(wall(ticks), jumpAt(x, second))).length;
    assert.ok(wins(0, false) > 5);
    assert.equal(wins(60, false), 0);
    assert.ok(wins(60, true) > 5);
});

test('짧게 누르면 작은 벽, 길게 누르면 큰 벽이 나온다', () => {
    const make = t => { const m = playing(); wall(t)(m); return m; };
    const small = make(R.BIG_WALL_CHARGE_TICKS - 1), big = make(R.BIG_WALL_CHARGE_TICKS);
    assert.equal(small.obstacles[0].h, R.SMALL_WALL_H);
    assert.equal(small.attacker.stamina, 100 - R.SMALL_WALL_COST);
    assert.equal(big.obstacles[0].h, R.BIG_WALL_H);
    assert.equal(big.attacker.stamina, 100 - R.BIG_WALL_COST);
});

test('스태미나가 모자라면 길게 눌러도 작은 벽이 나온다', () => {
    const m = playing();
    m.attacker.stamina = R.BIG_WALL_COST - 1;
    wall(60)(m);
    assert.equal(m.obstacles[0].h, R.SMALL_WALL_H);
});

test('쿨다운 중에 뗀 벽은 사라지지 않고 쿨다운이 끝나면 나간다', () => {
    const m = playing();
    wall(0)(m); wall(0)(m);
    assert.equal(m.obstacles.length, 1);
    run(m, R.MAX_COOLDOWN_TICKS);
    assert.equal(m.obstacles.length, 2);
});

test('스태미나는 공격한 뒤 정해진 대기 시간이 지나면 매 틱 회복된다', () => {
    const m = playing();
    fire(m);
    run(m, R.REGEN_WAIT_TICKS);
    assert.equal(m.attacker.stamina, 80);
    run(m, 3);
    assert.ok(Math.abs(m.attacker.stamina - (80 + 3 * R.REGEN_PER_TICK)) < 1e-9);
    run(m, Math.ceil(20 / R.REGEN_PER_TICK));
    assert.equal(m.attacker.stamina, 100);
});

test('피한 횟수는 지나간 뒤 한 번만 세고, 점수는 버틴 시간만 센다', () => {
    const m = playing();
    wall(0)(m);
    assert.equal(m.scores.p1, 0);
    while (m.obstacles[0].x > 160) G.step(m);
    assert.equal(m.dodged, 0);
    G.input(m, 'p1', 'up');
    run(m, 60);
    assert.equal(m.dodged, 1);
    assert.equal(m.scores.p1, Math.floor(m.roundTick / 6));
});

test('두 라운드의 조건이 좌우만 다르고 똑같다', () => {
    const script = (m, runner, attacker) => {
        while (m.phase !== 'playing') G.step(m);
        for (let i = 0; i < 1500 && m.phase === 'playing'; i++) {
            if (i % 90 === 0) G.input(m, attacker, 'up');
            if (i % 70 === 10) G.input(m, runner, 'up');
            G.step(m);
        }
        return m.scores[runner];
    };
    const m = G.createMatch();
    const first = script(m, 'p1', 'p2');
    const second = script(m, 'p2', 'p1');
    assert.equal(m.round, 2);
    assert.ok(first > 0);
    assert.equal(first, second);
    assert.equal(G.screenX(m, R.RUNNER_X, R.BODY), R.ATTACKER_X);
});

test('60초를 버티면 라운드가 끝나고, 2라운드 뒤 비긴다', () => {
    const m = playing();
    run(m, R.ROUND_TICKS);
    assert.equal(m.phase, 'roundOver');
    assert.equal(m.endReason, 'time');
    assert.equal(m.scores.p1, 600);
    run(m, R.ROUND_OVER_TICKS + R.COUNTDOWN_TICKS + R.ROUND_TICKS + R.ROUND_OVER_TICKS);
    assert.equal(m.phase, 'finished');
    assert.equal(G.winner(m), 'draw');
});

test('1라운드에 공격을 많이 피했어도, 2라운드에 공격을 안 하면 이길 수 없다', () => {
    const m = playing();
    m.dodged = 50;
    run(m, R.ROUND_TICKS + R.ROUND_OVER_TICKS + R.COUNTDOWN_TICKS + R.ROUND_TICKS + R.ROUND_OVER_TICKS);
    assert.equal(G.winner(m), 'draw');
});

test('나간 쪽이 진다', () => {
    const m = playing();
    G.forfeit(m, 'p1');
    assert.equal(G.winner(m), 'p2');
});

test('복사본은 원본과 똑같이 진행된다', () => {
    const m = playing();
    fire(m); wall(20)(m);
    const c = G.clone(m);
    run(m, 100); run(c, 100);
    assert.deepEqual(c, m);
});

/** 1라운드를 score점에서 맞고 끝낸 뒤 2라운드가 시작된 경기 */
function secondRound(score) {
    const m = playing();
    run(m, score * 6 - 1);
    m.obstacles.push({ id: 99, type: 'wall', x: R.RUNNER_X, y: R.GROUND_Y, w: 20, h: 40, passed: false });
    G.step(m);
    assert.equal(m.scores.p1, score);
    while (m.round === 1 || m.phase !== 'playing') G.step(m);
    return m;
}

test('2라운드 주자가 1라운드 기록을 넘는 순간 경기가 끝나고 이긴다', () => {
    const m = secondRound(50);
    run(m, 50 * 6 + 5);
    assert.equal(m.phase, 'playing'); // 같은 점수로는 끝나지 않습니다
    G.step(m);
    assert.equal(m.endReason, 'passed');
    assert.equal(m.scores.p2, 51);
    run(m, R.ROUND_OVER_TICKS);
    assert.equal(G.winner(m), 'p2');
});

test('같은 점수에서 맞으면 비긴다', () => {
    const m = secondRound(50);
    run(m, 50 * 6);
    m.obstacles.push({ id: 99, type: 'wall', x: R.RUNNER_X, y: R.GROUND_Y, w: 20, h: 40, passed: false });
    G.step(m);
    assert.equal(m.endReason, 'hit');
    run(m, R.ROUND_OVER_TICKS + R.HIT_SHOW_TICKS);
    assert.equal(G.winner(m), 'draw');
});

test('화면이 서버보다 앞서 그릴 때는 기록을 넘어도 스스로 끝내지 않는다', () => {
    const m = secondRound(10);
    for (let i = 0; i < 100; i++) G.step(m, { judge: false });
    assert.equal(m.phase, 'playing');
});

test('착지 직전에 누른 점프는 착지하자마자 나가고, 너무 일찍 누른 점프는 잊는다', () => {
    const pressBefore = ticks => {
        const m = playing();
        G.input(m, 'p1', 'up'); run(m, 15); G.input(m, 'p1', 'up');
        const left = c => { c = G.clone(c); let n = 0; while (c.runner.y > R.GROUND_Y) { G.step(c); n++; } return n; };
        while (left(m) > ticks) G.step(m);
        assert.equal(G.input(m, 'p1', 'up'), false);
        run(m, ticks);
        assert.equal(m.runner.y, R.GROUND_Y);
        run(m, 3);
        return m.runner.y > R.GROUND_Y;
    };
    assert.equal(pressBefore(3), true);
    assert.equal(pressBefore(R.EARLY_PRESS_TICKS), true);
    assert.equal(pressBefore(R.EARLY_PRESS_TICKS + 3), false);
});

test('쿨다운 직전에 누른 파이어볼은 쿨다운이 끝나면 한 발만 나간다', () => {
    const m = playing();
    fire(m);
    while (m.attacker.fireCooldown > 3) G.step(m);
    assert.equal(fire(m), false);
    run(m, 10);
    assert.equal(m.obstacles.length, 2);
});

test('일찍 누른 입력은 가능해진 순간에 정확히 누른 것과 똑같다', () => {
    const early = playing(), exact = playing();
    fire(early); fire(exact);
    while (early.attacker.fireCooldown > 4) { G.step(early); G.step(exact); }
    fire(early);
    while (exact.attacker.fireCooldown > 0) { G.step(early); G.step(exact); }
    fire(exact);
    assert.deepEqual(early, exact);
});

test('스태미나가 모자랄 때 누른 벽은 계속 누르고 있으면 충전되고, 떼면 사라진다', () => {
    const empty = () => { const m = playing(); m.attacker.stamina = 0; m.attacker.idleTicks = 0; G.input(m, 'p2', 'down'); return m; };
    const held = empty();
    run(held, 150);
    G.input(held, 'p2', 'release');
    assert.equal(held.obstacles[0].h, R.BIG_WALL_H);
    const tapped = empty();
    G.input(tapped, 'p2', 'release');
    run(tapped, 150);
    assert.equal(tapped.obstacles.length, 0);
    assert.equal(tapped.attacker.charging, false);
});

/** 큰 벽을 모은 뒤 action으로 내보낸 경기 */
const charged = (action, wait = 0) => { const m = playing(); run(m, wait); G.input(m, 'p2', 'down'); run(m, R.BIG_WALL_CHARGE_TICKS); G.input(m, 'p2', action); return m; };

test('가짜 벽은 신호가 나오기 전까지 기력 막대까지 진짜와 똑같고, 닿기 전에 사라지며 차이를 돌려준다', () => {
    const fake = charged('feint'), real = charged('release');
    fake.attacker.stamina = real.attacker.stamina = 0; // 가득 차서 넘치지 않게
    const seen = m => ({ ...G.clone(m), held: null, obstacles: m.obstacles.map(({ fake, ...o }) => o) });
    while (G.fading(fake, fake.obstacles[0]) === 0) {
        assert.deepEqual(seen(fake), seen(real));
        G.step(fake); G.step(real);
    }
    assert.ok(G.ticksToRunner(fake, fake.obstacles[0]) > R.FAKE_TELL_TICKS - 2);
    while (fake.obstacles.length) { G.step(fake); G.step(real); }
    assert.equal(fake.phase, 'playing');
    assert.ok(Math.abs(fake.attacker.stamina - real.attacker.stamina - (R.BIG_WALL_COST - R.FAKE_WALL_COST)) < 1e-6);
    run(fake, 120);
    assert.equal(fake.phase, 'playing', '가만히 있어도 맞지 않는다');
});

test('신호를 읽을 시간은 라운드 처음과 끝이 같다', () => {
    const tellTicks = wait => {
        const m = playing();
        m.roundTick = wait;
        G.input(m, 'p2', 'down'); run(m, R.BIG_WALL_CHARGE_TICKS); G.input(m, 'p2', 'feint');
        let ticks = 0;
        while (m.obstacles.length) { if (G.fading(m, m.obstacles[0]) > 0) ticks++; G.step(m); }
        return ticks;
    };
    assert.ok(Math.abs(tellTicks(0) - tellTicks(3300)) <= 1);
});

test('큰 벽을 다 모으기 전이거나 주자일 때 옆 키는 아무 일도 하지 않는다', () => {
    const m = playing();
    G.input(m, 'p2', 'down');
    run(m, R.BIG_WALL_CHARGE_TICKS - 2);
    assert.equal(G.input(m, 'p2', 'feint'), false);
    assert.equal(G.input(m, 'p1', 'feint'), false);
    assert.equal(m.obstacles.length, 0);
    G.input(m, 'p2', 'release');
    assert.equal(m.obstacles[0].fake, undefined);
});

test('가짜 벽을 낸 뒤 아래 키를 떼도 벽이 또 나가지 않는다', () => {
    const m = charged('feint');
    assert.equal(G.input(m, 'p2', 'release'), false);
    assert.equal(m.obstacles.length, 1);
});
