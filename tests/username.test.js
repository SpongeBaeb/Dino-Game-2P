const test = require('node:test');
const assert = require('node:assert');
const { memberName } = require('../server/username.js');

test('회원 닉네임은 보이는 글자로 3글자에서 20글자까지다', () => {
    assert.strictEqual(memberName('  김  철수 '), '김 철수');
    assert.strictEqual(memberName('Steve_7'), 'Steve_7');
    for (const bad of ['', 'ab', '   ', '\u3164\u3164\u3164', '...', 'a'.repeat(21), 7, null, undefined, {}]) assert.strictEqual(memberName(bad), null);
});

test('손님으로 보이는 닉네임은 받지 않는다', () => {
    for (const bad of ['손님 철수', '손\u200b님 철수', ' 손님  철수']) assert.strictEqual(memberName(bad), null);
    assert.strictEqual(memberName('손님맞이'), '손님맞이');
});
