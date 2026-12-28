const test = require('node:test');
const assert = require('node:assert');
const { SLOTS, defaultLook, resolveLook, checkChange, listOptions } = require('../server/looks.js');
const NEW = { mmr: 1000, rank: 50, matches: 0, wins: 0 };
const TOP = { mmr: 2300, rank: 1, matches: 200, wins: 120 };

test('같은 닉네임은 늘 같은 기본 깃발을 받고, 모든 항목이 목록에 있다', () => {
    for (const name of ['Steve', '공룡대장', '🦖']) {
        const look = defaultLook(name);
        assert.deepEqual(look, defaultLook(name));
        for (const slot of Object.keys(SLOTS)) assert.ok(SLOTS[slot].some(o => o.id === look[slot]), slot);
    }
});

test('잠긴 칭호와 모르는 값은 저장할 수 없다', () => {
    assert.match(checkChange({ title: 'volcano-king' }, NEW), /locked/);
    assert.equal(checkChange({ title: 'volcano-king' }, TOP), null);
    assert.equal(checkChange({ flagColor: 'red', flagSymbol: 'egg' }, NEW), null);
    for (const bad of [null, [], 'red', { flagColor: 'nope' }, { flagColor: {} }, { mmr: 9999 }, { constructor: 'x' }, JSON.parse('{"__proto__":"x"}')])
        assert.ok(checkChange(bad, TOP), JSON.stringify(bad));
});

test('1위에서 내려오면 Volcano King이 사라지고, 다시 오르면 돌아온다', () => {
    const saved = { title: 'volcano-king', flagColor: 'pink' };
    assert.equal(resolveLook('a', saved, { ...TOP, rank: 2 }).title, 'rookie');
    assert.equal(resolveLook('a', saved, { ...TOP, rank: 2 }).flagColor, 'pink');
    assert.equal(resolveLook('a', saved, TOP).title, 'volcano-king');
});

test('스킨은 id 모양만 검사하고, 없거나 이상하면 기본값을 쓴다', () => {
    assert.equal(checkChange({ wall: 'bone', meat: 'classic' }, NEW), null);
    for (const bad of ['', 'A B', '<img>', 'x'.repeat(21), 3, null]) assert.ok(checkChange({ wall: bad }, NEW), String(bad));
    assert.equal(resolveLook('a', { wall: 'bone' }, NEW).wall, 'bone');
    assert.deepEqual([resolveLook('a', { wall: '<img>' }, NEW).wall, resolveLook('a', null, NEW).meat], ['totem', 'classic']);
});

test('목록에서 없어진 칭호가 저장돼 있으면 기본값을 쓴다', () => {
    assert.equal(resolveLook('a', { title: 'gone' }, TOP).title, 'rookie');
    assert.equal(listOptions(NEW).title.filter(o => o.unlocked).length, 1);
});
