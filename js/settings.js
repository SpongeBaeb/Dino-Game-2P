/**
 * 사람이 바꾸는 설정값과 저장. 화면은 settings-window.js에 있고, 소리 크기는 sound.js가 따로 저장합니다.
 *
 *   Settings.shake                          // 화면을 흔들지. 바꿀 때는 Settings.shake = false
 *   Settings.key('p1', 'up')                // 'KeyW' (KeyboardEvent.code)
 *   Settings.setKey('p1', 'up', 'KeyT')     // 결과는 아래 setKey 설명
 *   Settings.controls({ p1: ['p1', 'p2'] }) // 경기에 쓸 { KeyW: ['p1', 'up'], ... }
 *   Settings.labels({ p1: ['p1', 'p2'] })   // 대결 화면에 쓸 { p1: { up: ['W', '↑'], down: ['S', '↓'] } }
 *     둘 다 { feint: true }를 더하면 옆 키(왼쪽, 오른쪽)로 가짜 벽을 냅니다
 *   Settings.pickKeys(['p1'])               // 캐릭터 선택에 쓸 { left, right, ok, wall, meat }
 *
 * controls와 labels가 받는 것은 "경기의 누가 어느 자리의 키를 쓰는지"입니다.
 * 혼자 할 때는 한 사람이 두 자리의 키를 모두 쓸 수 있습니다.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory;
    else root.Settings = factory(root);
})(typeof self !== 'undefined' ? self : this, function (root) {
    'use strict';

    const STORE = 'settings';
    const PLAYERS = ['p1', 'p2'];
    const ACTIONS = ['up', 'down', 'left', 'right', 'ok'];
    const DEFAULT_KEYS = {
        p1: { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', ok: 'Space' },
        p2: { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', ok: 'Enter' }
    };
    const NAMES = {
        ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: '스페이스', Enter: '엔터',
        Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'",
        Comma: ',', Period: '.', Slash: '/', Backquote: '`',
        NumpadAdd: '패드+', NumpadSubtract: '패드-', NumpadMultiply: '패드*', NumpadDivide: '패드/', NumpadDecimal: '패드.'
    };

    const copy = keys => ({ p1: { ...keys.p1 }, p2: { ...keys.p2 } });
    const same = code => code === 'NumpadEnter' ? 'Enter' : code; // 두 엔터는 한 키로 칩니다
    const both = code => code === 'Enter' ? ['Enter', 'NumpadEnter'] : [code];

    /** 화면에 적을 이름. 쓸 수 없는 키면 빈 글자입니다 */
    function keyName(code) {
        code = same(code);
        if (NAMES[code]) return NAMES[code];
        const [, kind, name] = /^(Key|Digit|Numpad)([A-Z]|\d)$/.exec(code) || [];
        return !name || code === 'KeyM' || code === 'KeyN' ? '' : kind === 'Numpad' ? `패드${name}` : name; // 효과음과 음악을 끄는 키
    }

    function load() {
        let saved = null;
        try { saved = JSON.parse(root.localStorage.getItem(STORE)); } catch (error) { /* 저장을 막아 두었거나 깨진 값 */ }
        const value = { shake: !(saved && saved.shake === false), keys: copy(DEFAULT_KEYS) };
        if (saved && saved.keys) {
            const codes = PLAYERS.flatMap(p => ACTIONS.map(a => saved.keys[p] && saved.keys[p][a]));
            const usable = codes.every(code => typeof code === 'string' && keyName(code)) && new Set(codes).size === codes.length;
            if (usable) value.keys = copy(saved.keys);
        }
        return value;
    }

    const value = load();

    function save() {
        try { root.localStorage.setItem(STORE, JSON.stringify(value)); } catch (error) { /* 이번 화면에서만 적용됩니다 */ }
    }

    /**
     * 키를 바꿉니다. 돌려주는 값:
     *   'set'      바꿈
     *   'swapped'  같은 사람의 다른 동작에 쓰던 키라 둘을 맞바꿈
     *   'taken'    상대가 쓰는 키라 그대로 둠
     *   'unusable' 쓸 수 없는 키라 그대로 둠
     */
    function setKey(player, action, code) {
        code = same(code);
        if (!keyName(code)) return 'unusable';
        const other = PLAYERS.find(p => p !== player);
        if (ACTIONS.some(a => value.keys[other][a] === code)) return 'taken';
        const mine = value.keys[player];
        const twin = ACTIONS.find(a => a !== action && mine[a] === code);
        if (twin) mine[twin] = mine[action];
        mine[action] = code;
        save();
        return twin ? 'swapped' : 'set';
    }

    const codes = (seats, action) => seats.flatMap(seat => both(value.keys[seat][action]));

    return {
        PLAYERS, ACTIONS, keyName, setKey,
        key: (player, action) => value.keys[player][action],
        resetKeys() { value.keys = copy(DEFAULT_KEYS); save(); },
        get shake() { return value.shake; },
        set shake(on) { value.shake = Boolean(on); save(); },
        controls(hands, { feint = false } = {}) {
            const controls = {};
            if (feint) for (const player in hands) for (const side of ['left', 'right']) {
                for (const code of codes(hands[player], side)) controls[code] = [player, 'feint'];
            }
            for (const player in hands) for (const action of ['up', 'down']) {
                for (const code of codes(hands[player], action)) controls[code] = [player, action];
            }
            return controls;
        },
        labels(hands, { feint = false } = {}) {
            const labels = {};
            for (const player in hands) {
                const names = action => hands[player].map(seat => keyName(value.keys[seat][action]));
                labels[player] = { up: names('up'), down: names('down') };
                if (feint) labels[player].feint = names('left');
            }
            return labels;
        },
        pickKeys(seats) {
            return { left: codes(seats, 'left'), right: codes(seats, 'right'), ok: codes(seats, 'ok'), wall: codes(seats, 'up'), meat: codes(seats, 'down') };
        }
    };
});
