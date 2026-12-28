const test = require('node:test');
const assert = require('node:assert/strict');
const GameRules = require('../js/game-rules.js');
const DoubleJump = require('../js/double-jump.js');

const R = GameRules.RULES;
const DINOS = ['mort', 'doux', 'tard', 'vita'];

/** 뛰고 wait틱 뒤에 다시 뛴 주자 */
function leap(wait) {
    const match = GameRules.createMatch();
    match.phase = 'playing';
    GameRules.input(match, 'p1', 'up');
    for (let i = 0; i < wait; i++) GameRules.step(match);
    assert.equal(DoubleJump.age(match.runner), -1, '첫 번째 점프에는 나오지 않음');
    GameRules.input(match, 'p1', 'up');
    return match;
}

test('두 번째로 뛴 때와 높이를 주자의 속도만으로 알아낸다', () => {
    const match = leap(14), height = match.runner.y;
    for (let t = 0; match.runner.jumps === 2; t++) {
        assert.ok(Math.abs(DoubleJump.age(match.runner) - t) < 1e-6);
        assert.ok(Math.abs(DoubleJump.launchHeight(match.runner) - height) < 1e-6);
        GameRules.step(match);
    }
    assert.equal(DoubleJump.age(match.runner), -1, '내려앉으면 끝남');
});

test('빠르게 내려오면 몸짓이 바로 끝난다', () => {
    const match = leap(14);
    GameRules.step(match);
    GameRules.input(match, 'p1', 'down');
    for (const char of DINOS) assert.deepEqual(DoubleJump.pose(char, DoubleJump.age(match.runner)), { angle: 0, squash: 1, stretch: 1 });
});

test('네 공룡의 몸짓이 서로 다르고, 튀지 않게 원래 자세로 돌아온다', () => {
    const early = DINOS.map(char => JSON.stringify(DoubleJump.pose(char, 4)));
    assert.equal(new Set(early).size, DINOS.length);
    for (const char of DINOS) {
        const { angle, squash, stretch } = DoubleJump.pose(char, 23.99);
        assert.ok(Math.abs(Math.sin(angle)) < .02 && Math.abs(squash - 1) < .02 && Math.abs(stretch - 1) < .02, char);
    }
});
