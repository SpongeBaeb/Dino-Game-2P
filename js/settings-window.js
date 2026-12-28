/**
 * 설정 창과 여는 톱니바퀴. 값은 settings.js와 sound.js에 있고, 여기서는 보여 주고 바꾸기만 합니다.
 * 메인 화면(.menu)과 경기 화면(.stage) 어디에나 붙습니다.
 *
 *   SettingsWindow.button(host, onKeys)   // host 안에 창을 여는 버튼. onKeys는 조작 키가 바뀐 채 창이 닫히면 부릅니다
 *
 * sound.js보다 먼저 불러와야 합니다. 바꿀 키를 기다리는 동안 M이나 N을 눌러도 소리가 꺼지지 않게 먼저 받습니다.
 */
const SettingsWindow = (() => {
    'use strict';

    const SOUNDS = [['effects', '효과음'], ['music', '배경음악']];
    const ACTIONS = { up: ['점프', '불덩이'], down: ['슬라이드', '벽'], left: ['왼쪽'], right: ['오른쪽'], ok: ['결정'] };
    const STEPS = 10; // 소리 크기의 칸 수
    const GEAR = ['....###....', '.##.###.##.', '.#########.', '..#######..', '####...####', '####...####', '####...####', '..#######..', '.#########.', '.##.###.##.', '....###....'];
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

    let shown = null; // 열려 있는 창. { onKey(e), close() }

    function el(tag, className, ...children) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        node.append(...children);
        return node;
    }
    function push(className, label, onClick) {
        const node = el('button', className, label);
        node.type = 'button';
        node.addEventListener('click', onClick);
        return node;
    }

    function soundRow([kind, name]) {
        const slider = el('input', 'level');
        Object.assign(slider, { type: 'range', min: 0, max: STEPS, step: 1 });
        slider.setAttribute('aria-label', `${name} 크기`);
        const value = el('b', 'value');
        const show = () => {
            const off = Sound.toggles[kind].off(), level = off ? 0 : Math.round(Sound.volume(kind) * STEPS);
            slider.value = level;
            slider.style.setProperty('--fill', level / STEPS);
            value.textContent = level || '끔';
        };
        slider.addEventListener('input', () => {
            const level = Number(slider.value), toggle = Sound.toggles[kind];
            if (level) Sound.setVolume(kind, level / STEPS); // 0은 끄기와 같습니다. 다시 켜면 끄기 전 크기로 돌아옵니다
            if (toggle.off() === level > 0) toggle.flip();
            if (kind === 'effects') Sound.play('jump');
        });
        show();
        return { node: el('label', 'row', el('span', 'name', name), slider, value), show };
    }

    function shakeRow(panel) {
        const button = push('switch', '', () => {
            Settings.shake = !Settings.shake;
            show();
            if (!Settings.shake || calm.matches) return;
            panel.animate([0, -7, 6, -4, 2, 0].map(x => ({ transform: `translateX(calc(var(--u) * ${x}))` })), 320); // 켜면 어떤 느낌인지 보여 줍니다
        });
        button.setAttribute('role', 'switch');
        button.setAttribute('aria-label', '화면 흔들림');
        const show = () => {
            button.setAttribute('aria-checked', Settings.shake);
            button.textContent = Settings.shake ? '켬' : '끔';
        };
        show();
        return el('div', 'row', el('span', 'name', '화면 흔들림'), button);
    }

    /** 조작 키 표. 바꾸는 중이면 waiting에 { player, action }이 들어 있습니다 */
    function keyTable() {
        const say = el('p', 'say'), table = el('div', 'keys');
        const slots = {};
        let waiting = null, changed = false, held = null;
        const GUIDE = '바꿀 키를 누르세요';
        say.setAttribute('role', 'status');

        const nameOf = (player, action) => ACTIONS[action].join(', ');
        function tell(message, warn = false) {
            say.textContent = message;
            say.classList.toggle('warn', warn);
        }
        function show() {
            for (const player of Settings.PLAYERS) for (const action of Settings.ACTIONS) {
                const slot = slots[player + action], code = Settings.key(player, action);
                const now = Boolean(waiting) && waiting.player === player && waiting.action === action;
                slot.classList.toggle('waiting', now);
                slot.replaceChildren(Keycap.node(code));
                slot.setAttribute('aria-label', `${player.toUpperCase()} ${nameOf(player, action)}, 지금은 ${Settings.keyName(code)}`);
            }
        }
        function stop(message = GUIDE) {
            waiting = null;
            show();
            tell(message);
        }

        table.append(el('b', 'who p1', 'P1'), el('span'), el('b', 'who p2', 'P2'));
        for (const action of Settings.ACTIONS) {
            const [left, right] = Settings.PLAYERS.map(player => slots[player + action] = push('slot', '', () => {
                if (waiting && waiting.player === player && waiting.action === action) return stop();
                waiting = { player, action };
                show();
                tell(`${player.toUpperCase()} ${nameOf(player, action)}: 새 키를 누르세요 (Esc 취소)`);
            }));
            table.append(left, el('span', 'action', ...ACTIONS[action].map(word => el('span', '', word))), right);
        }
        stop();

        return {
            node: el('div', 'key-box', table, say),
            stop,
            changed: () => changed,
            reset() {
                Settings.resetKeys();
                changed = true;
                stop('모든 키를 처음으로 되돌렸어요');
            },
            /** 키를 기다리던 중이라 이 입력을 썼으면 true */
            take(e) {
                if (e.type === 'keyup') { // 방금 고른 키를 떼는 것이 버튼을 다시 누르지 않게 합니다
                    if (held !== e.code) return false;
                    held = null;
                    return true;
                }
                if (!waiting) return held === e.code;
                if (e.repeat) return true;
                held = e.code;
                if (e.code === 'Escape') { stop(); return true; }
                const { player, action } = waiting, name = Settings.keyName(e.code);
                const result = Settings.setKey(player, action, e.code);
                if (result === 'taken') tell(`${name} 키는 ${player === 'p1' ? 'P2' : 'P1'} 것이에요. 다른 키를 누르세요`, true);
                else if (result === 'unusable') tell({ KeyM: 'M은 효과음을 끄는 키예요', KeyN: 'N은 음악을 끄는 키예요' }[e.code] || '이 키는 쓸 수 없어요. 다른 키를 누르세요', true);
                else {
                    changed = true;
                    stop(result === 'swapped' ? '두 키를 서로 바꿨어요' : '바꿨어요');
                }
                if (result === 'taken' || result === 'unusable') Sound.play('refuse');
                else Sound.play('skin');
                return true;
            }
        };
    }

    function open(host, onKeys) {
        const from = document.activeElement;
        const panel = el('div', 'settings-panel');
        const sounds = SOUNDS.filter(([kind]) => Sound.toggles[kind]).map(soundRow);
        const keys = keyTable();
        const done = push('act go', '닫기', close);
        panel.append(
            el('h2', '', '설정'),
            el('section', 'plate options', ...sounds.map(row => row.node), shakeRow(panel)),
            el('section', 'plate', keys.node),
            el('div', 'acts', push('act', '키 처음으로', keys.reset), done));
        const node = el('div', 'settings-window', panel);
        node.setAttribute('role', 'dialog');
        node.setAttribute('aria-label', '설정');

        const refresh = () => sounds.forEach(row => row.show());
        function close() {
            shown = null;
            window.removeEventListener('soundchange', refresh);
            node.remove();
            host.classList.remove('settings-open'); // 뒤에 있던 제목과 버튼이 다시 보입니다
            if (from) from.focus();
            if (keys.changed() && onKeys) onKeys();
        }
        shown = {
            close,
            onKey(e) {
                if (keys.take(e)) {
                    e.preventDefault();
                    e.stopImmediatePropagation();
                    return;
                }
                if (e.type === 'keyup' || e.code === 'KeyM' || e.code === 'KeyN') return;
                e.stopImmediatePropagation(); // 뒤에 있는 화면이 움직이지 않게 합니다
                if (e.code !== 'Escape' || e.repeat) return;
                e.preventDefault();
                Sound.play('cancel');
                close();
            }
        };
        window.addEventListener('soundchange', refresh);
        host.classList.add('settings-open');
        host.append(node);
        done.focus();
    }

    for (const type of ['keydown', 'keyup']) window.addEventListener(type, e => { if (shown) shown.onKey(e); }, true);

    function button(host, onKeys) {
        const node = push('sound-toggle gear', '', () => {
            Sound.play('select');
            if (shown) shown.close();
            else open(host, onKeys);
        });
        node.title = '설정';
        node.setAttribute('aria-label', '설정');
        const dots = GEAR.flatMap((row, y) => [...row].map((dot, x) => dot === '#' ? `M${x} ${y}h1v1h-1z` : '')).join('');
        node.innerHTML = `<svg viewBox="0 0 11 11" shape-rendering="crispEdges" aria-hidden="true"><path d="${dots}"/></svg>`;
        return node;
    }

    return { button };
})();
