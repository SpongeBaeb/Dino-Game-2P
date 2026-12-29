const test = require('node:test');
const assert = require('node:assert');
const { standing } = require('../server/multiplayer/standing.js');

/** 1위부터 total위까지 있고 after위가 나인 순위표 */
const board = (total, after) => {
    const users = Array.from({ length: total }, (_, i) => ({ username: i + 1 === after ? '나' : `${i + 1}번`, mmr: 2000 - i }));
    return async (offset, limit) => users.slice(offset, offset + limit);
};
const look = (total, before, after) => standing({ username: '나', before, after, listFrom: board(total, after) });
const ranks = place => place.near.map(user => user.rank);

test('오르면 제친 사람까지, 내려가면 나를 제친 사람까지 담는다', async () => {
    assert.deepStrictEqual(ranks(await look(50, 23, 20)), [18, 19, 20, 21, 22, 23, 24, 25]);
    assert.deepStrictEqual(ranks(await look(50, 20, 23)), [18, 19, 20, 21, 22, 23, 24, 25]);
    assert.deepStrictEqual(ranks(await look(50, 20, 20)), [18, 19, 20, 21, 22]);
});

test('크게 바뀌어도 여섯 명까지만 더 담고, 순위표의 끝을 넘지 않는다', async () => {
    assert.deepStrictEqual(ranks(await look(90, 80, 20)), [18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28]);
    assert.deepStrictEqual(ranks(await look(3, 2, 1)), [1, 2, 3]);
    assert.deepStrictEqual(ranks(await look(3, 1, 3)), [1, 2, 3]);
});

test('내 줄은 하나이고, 끝난 순위는 그 줄의 순위다', async () => {
    const place = await look(50, 23, 20);
    assert.deepStrictEqual(place.near.filter(user => user.me).map(user => user.username), ['나']);
    assert.strictEqual(place.after, 20);
});

test('순위표에 나오지 않는 사람이나 그사이 멀리 밀려난 사람은 순위를 보내지 않는다', async () => {
    assert.strictEqual(await look(50, null, null), null);
    assert.strictEqual(await standing({ username: '나', before: 5, after: 5, listFrom: board(50, 40) }), null);
});
