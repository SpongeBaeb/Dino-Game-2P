const test = require('node:test');
const assert = require('node:assert');
const Tutorial = require('../js/tutorial.js');
const GameRules = require('../js/game-rules.js');

const R = GameRules.RULES;

/** 수업마다 press(course, look, tick)으로 누르며 한 수업이 끝날 때까지, 길어도 seconds초 진행합니다 */
function run(course, id, press, seconds = 60) {
    let hits = 0, before = course.match.phase;
    for (let tick = 0; tick < seconds * 60 && course.match.phase !== 'finished' && course.look().lesson.id === id; tick++) {
        press(course, course.look(), tick);
        course.step();
        if (course.match.phase === 'roundOver' && before !== 'roundOver') hits++;
        before = course.match.phase;
    }
    return hits;
}

/** 시간이 멈출 때마다 0.5초 뒤에 시키는 키를 누르고, 숙이는 키는 다 지나갈 때까지 누릅니다 */
function obedient() {
    let stopped = 0, down = false;
    return (course, look) => {
        stopped = look.frozen ? stopped + 1 : 0;
        if (stopped === 30) {
            course.input(look.prompt);
            down = down || look.prompt === 'down';
            stopped = 0; // 두 키를 차례로 눌러야 하는 수업도 있습니다
        } else if (down && !look.frozen && !look.holding) {
            course.input('release');
            down = false;
        }
    };
}
const every = (period, ...keys) => (course, look, tick) => { for (const [at, key] of keys) if (tick % period === at) course.input(key); };

test('시간이 멈출 때 시키는 키만 눌러도 피하기 수업의 공격을 모두 피한다', () => {
    const lessons = Tutorial.lessonsOf('mort').filter(lesson => lesson.role === 'runner');
    const course = Tutorial.create(), press = obedient();
    for (const { id } of lessons) {
        for (let tick = 0; course.look().done === 0; tick++) {
            assert.ok(tick < 60 * 20, `${id} 수업이 끝나지 않습니다`);
            press(course, course.look());
            course.step();
            assert.notStrictEqual(course.match.phase, 'roundOver', `${id}: 시키는 대로 했는데 맞았습니다`);
        }
        run(course, id, press, 120); // 놓치면 맞고 다시 도움을 받습니다
        assert.notStrictEqual(course.look().lesson.id, id);
    }
});

test('시간이 멈춘 동안에는 아무것도 움직이지 않고, 다른 키는 듣지 않는다', () => {
    const course = Tutorial.create();
    while (!course.look().frozen) course.step();
    const before = JSON.stringify(course.match);
    for (let i = 0; i < 600; i++) assert.strictEqual(course.step(), false);
    course.input('down');
    assert.strictEqual(JSON.stringify(course.match), before);
    course.input('up');
    assert.strictEqual(course.step(), true);
    assert.ok(course.match.runner.y > R.GROUND_Y);
});

test('아무것도 누르지 않으면 다음 수업으로 넘어가지 않는다', () => {
    const course = Tutorial.create();
    run(course, 'jump', () => {}, 120);
    assert.strictEqual(course.look().lesson.id, 'jump');
    assert.strictEqual(course.look().done, 0);
});

test('맞히기 수업까지 마치면 끝난다', () => {
    const course = Tutorial.create(), press = obedient();
    for (const { id } of Tutorial.lessonsOf('mort').filter(lesson => lesson.role === 'runner')) run(course, id, press, 300);
    assert.strictEqual(course.look().lesson.id, 'fire');
    run(course, 'fire', every(60, [0, 'up']));
    run(course, 'wall', every(90, [0, 'down'], [8, 'release']));
    // 짧게 눌러 나온 작은 벽은 큰 벽으로 치지 않습니다
    run(course, 'big', every(120, [0, 'down'], [8, 'release']), 10);
    assert.strictEqual(course.look().done, 0);
    run(course, 'big', every(120, [0, 'down'], [40, 'release']));
    run(course, 'special', every(150, [0, 'down'], [5, 'up'], [10, 'release']));
    assert.strictEqual(course.look().lesson.id, 'hit');
    run(course, 'hit', every(80, [0, 'up'], [20, 'down'], [30, 'release']), 600);
    assert.strictEqual(course.match.phase, 'finished');
});

test('특수 공격 수업: 시키는 대로만 하면 네 공룡의 특수 공격을 모두 피한다', () => {
    const chars = { p1: 'mort', p2: 'doux' }, foes = [];
    const course = Tutorial.create({ chars, from: 'dodge-tard' }), press = obedient();
    while (course.look().lesson.id !== 'move') {
        const { id, foe } = course.look().lesson;
        assert.strictEqual(chars.p2, foe);
        foes.push(foe);
        assert.strictEqual(run(course, id, press, 60), 0, `${id}: 시키는 대로 했는데 맞았습니다`);
        assert.notStrictEqual(course.look().lesson.id, id);
    }
    assert.deepStrictEqual(foes, ['tard', 'vita', 'mort', 'doux']);
    assert.strictEqual(chars.p2, 'doux');
});

test('특수 공격 수업: 내 공룡의 특수 공격을 쏘면 넘어간다', () => {
    for (const char of ['mort', 'doux', 'tard', 'vita']) {
        const course = Tutorial.create({ chars: { p1: char, p2: 'doux' }, from: 'dodge-doux' });
        run(course, 'dodge-doux', obedient(), 20);
        assert.strictEqual(course.look().lesson.word, GameRules.OWN_MOVE[char].name);
        if (char !== 'tard') { // 활공은 점프 키만으로 나갑니다
            run(course, 'move', every(90, [0, 'up'], [20, 'up']), 6);
            assert.strictEqual(course.look().done, 0, `${char}: 자기 동작 없이 넘어갔습니다`);
        }
        assert.strictEqual(course.look().lesson.id, 'move');
        run(course, 'move', obedient(), 60);
        assert.strictEqual(course.look().lesson.id, 'fire');
        run(course, 'fire', every(60, [0, 'up']));
        run(course, 'wall', every(90, [0, 'down'], [8, 'release']));
        run(course, 'big', every(120, [0, 'down'], [40, 'release']));
        run(course, 'special', every(60, [0, 'up']), 10);
        assert.strictEqual(course.look().done, 0); // 보통 불덩이는 치지 않습니다
        run(course, 'special', every(150, [0, 'down'], [5, 'up'], [10, 'release']));
        assert.strictEqual(course.look().lesson.id, 'hit', char);
    }
});
