const test = require('node:test');
const assert = require('node:assert');
const load = require('../js/settings.js');

/** 저장된 값에서 시작하는 설정. 같은 store로 다시 부르면 새로 고친 것과 같습니다 */
function open(store = {}) {
    return load({ localStorage: { getItem: key => store[key] ?? null, setItem(key, value) { store[key] = value; } } });
}

test('처음 값: 둘이 나눠 쓰고, 혼자면 한 사람이 다 씁니다', () => {
    const s = open();
    assert.deepEqual(s.controls({ p1: ['p1'], p2: ['p2'] }), { KeyW: ['p1', 'up'], KeyS: ['p1', 'down'], ArrowUp: ['p2', 'up'], ArrowDown: ['p2', 'down'] });
    assert.deepEqual(s.labels({ p1: ['p1', 'p2'] }), { p1: { up: ['W', '↑'], down: ['S', '↓'] } });
    assert.deepEqual(s.controls({ p1: ['p1'] }, { feint: true }), { KeyA: ['p1', 'feint'], KeyD: ['p1', 'feint'], KeyW: ['p1', 'up'], KeyS: ['p1', 'down'] });
    assert.deepEqual(s.labels({ p1: ['p1'] }, { feint: true }), { p1: { up: ['W'], down: ['S'], feint: ['A'] } });
    assert.deepEqual(s.pickKeys(['p2']).ok, ['Enter', 'NumpadEnter']);
    assert.equal(s.shake, true);
});

test('바꾼 키와 흔들림은 저장됩니다', () => {
    const store = {}, s = open(store);
    assert.equal(s.setKey('p1', 'up', 'KeyT'), 'set');
    s.shake = false;
    const again = open(store);
    assert.equal(again.key('p1', 'up'), 'KeyT');
    assert.equal(again.shake, false);
    again.resetKeys();
    assert.equal(open(store).key('p1', 'up'), 'KeyW');
    assert.equal(open(store).shake, false, '키만 되돌립니다');
});

test('상대 키는 막고, 내 다른 키와는 맞바꿉니다', () => {
    const s = open();
    assert.equal(s.setKey('p1', 'up', 'ArrowDown'), 'taken');
    assert.equal(s.setKey('p1', 'ok', 'NumpadEnter'), 'taken', '두 엔터는 한 키입니다');
    assert.equal(s.key('p1', 'up'), 'KeyW');
    assert.equal(s.setKey('p1', 'up', 'KeyS'), 'swapped');
    assert.equal(s.key('p1', 'down'), 'KeyW');
    assert.equal(s.setKey('p1', 'up', 'KeyS'), 'set', '같은 키를 다시 눌러도 그대로입니다');
});

test('쓸 수 없는 키', () => {
    const s = open();
    for (const code of ['Escape', 'KeyM', 'KeyN', 'Tab', 'ShiftLeft', 'ControlLeft', 'MetaLeft', 'F5', 'Lang1', '']) {
        assert.equal(s.setKey('p2', 'up', code), 'unusable', code);
    }
});

test('깨지거나 겹친 저장값은 처음 값으로 엽니다', () => {
    const twice = { p1: { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', ok: 'Space' }, p2: { up: 'KeyW', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', ok: 'Enter' } };
    for (const saved of ['{', 'null', '5', '{"keys":5}', '{"keys":{"p1":{}}}', JSON.stringify({ keys: twice })]) {
        assert.equal(open({ settings: saved }).key('p2', 'up'), 'ArrowUp', saved);
    }
});
