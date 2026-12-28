const test = require('node:test');
const assert = require('node:assert');
const G = require('../js/game-rules.js');
const D = require('../js/dino-run.js');
const R = G.RULES;

function seeded(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

/** 다음 장애물이 가까워지면 피하는 단순한 선수 */
function play(run) {
    const me = run.runner;
    const next = run.obstacles.filter(o => o.x + o.w > me.x).sort((a, b) => a.x / (run.speed + a.extra) - b.x / (run.speed + b.extra))[0];
    const time = next ? (next.x - me.x - R.BODY) / (run.speed + next.extra) : Infinity;
    if (next && next.type === 'bullet' && time < 12) {
        if (!me.sliding) D.input(run, 'down');
        return;
    }
    if (me.sliding) D.input(run, 'release');
    if (!next || next.type === 'bullet') return;
    if (next.h > R.SMALL_WALL_H) {
        if (me.jumps === 0 && time < 38) D.input(run, 'up');
        else if (me.jumps === 1 && me.vy <= 1 && time < 20) D.input(run, 'up');
    } else if (me.jumps === 0 && time < 14) D.input(run, 'up');
}

test('피할 수 없는 장애물은 나오지 않는다', () => {
    for (let seed = 1; seed <= 200; seed++) {
        const run = D.create(seeded(seed * 7919));
        while (!run.over && run.tick < 60 * 120) { play(run); D.step(run); }
        assert.ok(!run.over, `seed ${seed}: ${D.score(run)}점에서 부딪힘`);
    }
});

test('가만히 있으면 부딪히고, 끝난 뒤에는 움직이지 않는다', () => {
    const run = D.create(seeded(1));
    for (let i = 0; i < 1000; i++) D.step(run);
    assert.ok(run.over);
    const { tick } = run;
    D.input(run, 'up');
    D.step(run);
    assert.equal(run.tick, tick);
    assert.equal(run.runner.jumps, 0);
});

test('장애물은 화면 밖에서 나타난다', () => {
    const run = D.create(seeded(3));
    let seen = 0;
    while (!run.over && run.tick < 3000) {
        play(run);
        D.step(run);
        for (const o of run.obstacles) if (o.id > seen) { seen = o.id; assert.ok(o.x > R.WORLD_WIDTH); }
    }
    assert.ok(seen > 10);
});
