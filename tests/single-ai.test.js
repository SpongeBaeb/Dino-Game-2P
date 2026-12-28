// 실행: node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert');
const GameRules = require('../js/game-rules.js');
const SingleAI = require('../js/single-ai.js');

function seeded(seed) {
    return () => {
        seed = (seed + 0x6D2B79F5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** p1은 humanLevel, p2는 aiLevel로 한 경기를 끝까지 진행한다 */
function playMatch(humanLevel, aiLevel, seed) {
    const rng = seeded(seed);
    const match = GameRules.createMatch();
    const human = SingleAI.create(humanLevel, { player: 'p1', rng });
    const ai = SingleAI.create(aiLevel, { rng });
    const log = [];
    while (match.phase !== 'finished') {
        for (const a of human.think(match)) GameRules.input(match, 'p1', a);
        for (const a of ai.think(match)) {
            log.push([match.tick, a]);
            GameRules.input(match, 'p2', a);
        }
        GameRules.step(match);
    }
    return { match, log };
}

const average = list => list.reduce((sum, n) => sum + n, 0) / list.length;

test('AI는 사람이 쓰는 세 가지 입력만 돌려주고, 경기 중에만 움직인다', () => {
    const { log } = playMatch('normal', 'hard', 1);
    assert.ok(log.length > 0);
    assert.ok(log.every(([, a]) => ['up', 'down', 'release'].includes(a)));
    const match = GameRules.createMatch();
    assert.deepStrictEqual(SingleAI.create('hard').think(match), []);
});

test('같은 난수를 주면 같은 경기가 된다', () => {
    assert.deepStrictEqual(playMatch('normal', 'normal', 7), playMatch('normal', 'normal', 7));
});

test('AI 주자는 첫 불덩이와 큰 벽을 피한다', () => {
    const careful = { ...SingleAI.LEVELS.hard, timingError: 0, lapse: 0 };
    for (const [type, h] of [['bullet', 12], ['wall', 40], ['wall', GameRules.RULES.BIG_WALL_H]]) {
        const match = GameRules.createMatch();
        const ai = SingleAI.create(careful, { player: 'p1', rng: seeded(3) });
        while (match.phase === 'countdown') GameRules.step(match);
        match.obstacles.push(type === 'bullet'
            ? { id: 99, type, x: 660, y: 70, w: 48, h, passed: false }
            : { id: 99, type, x: 688, y: 40, w: 20, h, passed: false });
        for (let i = 0; i < 200; i++) {
            for (const a of ai.think(match)) GameRules.input(match, 'p1', a);
            GameRules.step(match);
        }
        assert.strictEqual(match.phase, 'playing', `${type} ${h}`);
        assert.strictEqual(match.dodged, 1);
    }
});

test('어려운 AI일수록 오래 버티고, 상대를 더 빨리 맞힌다', () => {
    const levels = ['easy', 'normal', 'hard'];
    // 2라운드는 1라운드 기록을 넘으면 끝나므로, 버티는 실력은 AI가 먼저 뛰는 1라운드 점수로 잽니다
    const results = levels.map(level => {
        const seeds = Array.from({ length: 80 }, (_, i) => i + 1);
        return {
            ai: average(seeds.map(seed => playMatch(level, 'normal', seed).match.scores.p1)),
            human: average(seeds.map(seed => playMatch('normal', level, seed).match.scores.p1))
        };
    });
    assert.ok(results[0].ai < results[1].ai && results[1].ai < results[2].ai, JSON.stringify(results));
    assert.ok(results[0].human > results[1].human && results[1].human > results[2].human, JSON.stringify(results));
});

// 기력이나 비용이 바뀌면 AI가 갑자기 몰아치거나 뜸해진다. 이 시험이 깨지면 tools/measure-single-ai.js로 다시 잰다
test('AI가 공격하는 빠르기는 정해 둔 난이도를 벗어나지 않는다', () => {
    const expected = { easy: 6.4, normal: 8, hard: 8.7 };   // 10초 동안의 공격 횟수
    for (const [level, pace] of Object.entries(expected)) {
        let shots = 0, ticks = 0;
        for (let seed = 1; seed <= 60; seed++) {
            const rng = seeded(seed);
            const match = GameRules.createMatch();
            const human = SingleAI.create('normal', { player: 'p1', rng });
            const ai = SingleAI.create(level, { rng });
            while (match.phase !== 'roundOver') {
                for (const a of human.think(match)) GameRules.input(match, 'p1', a);
                for (const a of ai.think(match)) GameRules.input(match, 'p2', a);
                GameRules.step(match);
            }
            shots += match.nextObstacleId - 1;
            ticks += match.roundTick;
        }
        const measured = 600 * shots / ticks;
        assert.ok(Math.abs(measured - pace) < 0.7, `${level}: ${measured.toFixed(2)}`);
    }
});

test('없는 난이도는 바로 알려 준다', () => {
    assert.throws(() => SingleAI.create('없음'));
});
