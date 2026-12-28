const test = require('node:test');
const assert = require('node:assert');
const { nextRatings, PLACEMENT_GAMES } = require('../server/multiplayer/mmr.js');
const { TIERS, tierOf, atLeast } = require('../js/tiers.js');

const old = mmr => ({ mmr, games: PLACEMENT_GAMES });

test('이긴 만큼 상대가 잃고, 강한 상대를 이길수록 많이 오른다', () => {
    assert.deepStrictEqual(nextRatings(old(1000), old(1000), 1), [1016, 984]);
    assert.deepStrictEqual(nextRatings(old(1000), old(1200), 1), [1024, 1176]);
    assert.deepStrictEqual(nextRatings(old(1000), old(1200), 0), [992, 1208]);
});

test('비기면 점수가 낮던 쪽이 오르고, 같으면 그대로다', () => {
    assert.deepStrictEqual(nextRatings(old(1000), old(1200), .5), [1008, 1192]);
    assert.deepStrictEqual(nextRatings(old(1200), old(1000), .5), [1192, 1008]);
    assert.deepStrictEqual(nextRatings(old(1000), old(1000), .5), [1000, 1000]);
});

test('첫 10판인 사람만 두 배로 움직이고, 0 아래로는 내려가지 않는다', () => {
    assert.deepStrictEqual(nextRatings({ mmr: 1000, games: PLACEMENT_GAMES - 1 }, old(1000), 1), [1032, 984]);
    assert.deepStrictEqual(nextRatings(old(5), old(5), 0), [0, 21]);
});

test('등급은 기준 점수부터 바뀐다', () => {
    for (const tier of TIERS) assert.strictEqual(tierOf(tier.least), tier);
    assert.strictEqual(tierOf(1000).id, 'silver');
    assert.ok(atLeast(TIERS[0].least, 'gold'));
    assert.ok(!atLeast(tierOf(1000).least, 'gold'));
});
