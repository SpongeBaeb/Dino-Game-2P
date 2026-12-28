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
    assert.deepStrictEqual(nextRatings({ mmr: 1000, games: PLACEMENT_GAMES - 1 }, old(1000), 1), [1032, 996]);
    assert.deepStrictEqual(nextRatings(old(5), old(5), 0), [0, 21]);
});

test('첫 10판을 마친 사람은 못 마친 사람과 하면 이기든 지든 비기든 4분의 1만 움직인다', () => {
    const fresh = mmr => ({ mmr, games: 0 });
    assert.deepStrictEqual(nextRatings(old(1000), fresh(1000), 1), [1004, 968]);
    assert.deepStrictEqual(nextRatings(old(1000), fresh(1000), 0), [996, 1032]);
    assert.deepStrictEqual(nextRatings(old(1200), fresh(1000), .5), [1198, 1017]);
    assert.deepStrictEqual(nextRatings(fresh(1000), old(1000), 0), [968, 1004]);
});

test('둘 다 첫 10판이면 둘 다 두 배로 움직인다', () => {
    const fresh = { mmr: 1000, games: 0 };
    assert.deepStrictEqual(nextRatings(fresh, fresh, 1), [1032, 968]);
});

test('새 계정 10개가 3판씩 져 줘도, 첫 10판을 마친 사람은 플래티넘이 되지 못한다', () => {
    let main = old(1000);
    for (let i = 0; i < 10; i++) {
        let other = { mmr: 1000, games: 0 };
        for (let j = 0; j < 3; j++) {
            const [mine, theirs] = nextRatings(main, other, 1);
            main = { mmr: mine, games: main.games + 1 };
            other = { mmr: theirs, games: other.games + 1 };
        }
    }
    assert.ok(!atLeast(main.mmr, 'platinum'), `${main.mmr}점`);
});

test('등급은 기준 점수부터 바뀐다', () => {
    for (const tier of TIERS) assert.strictEqual(tierOf(tier.least), tier);
    assert.strictEqual(tierOf(1000).id, 'silver');
    assert.ok(atLeast(TIERS[0].least, 'gold'));
    assert.ok(!atLeast(tierOf(1000).least, 'gold'));
});
