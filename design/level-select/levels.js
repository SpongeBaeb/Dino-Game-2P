/**
 * 난이도 고르기 시안 두 가지. 좌표는 게임 좌표(800x450)입니다.
 *
 *   const picker = LevelPickers.hunger(host, { char, onPick(level) });
 *   picker.tick(); picker.draw(ctx); picker.key(code); picker.destroy();
 */
const LevelPickers = (() => {
    'use strict';

    const W = 800, FLOOR = 410, D = 64 / 24;
    const INK = '#14283f', YELLOW = '#ffd23f', CREAM = '#fff6dc';
    const FONT = "Galmuri, 'Malgun Gothic', sans-serif";
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const LEVELS = [
        { id: 'easy', name: '쉬움', line: '배불러서 꾸벅꾸벅' },
        { id: 'normal', name: '보통', line: '배에서 꼬르륵' },
        { id: 'hard', name: '어려움', line: '사흘 굶어 눈이 핑핑' }
    ];
    const keys = new Image(), meatImage = new Image(), names = new Image();
    keys.src = 'img/keys.png';
    meatImage.src = 'img/meat.png';
    names.src = 'img/names.png';

    const clamp = v => Math.min(1, Math.max(0, v));
    const smooth = v => { v = clamp(v); return v * v * (3 - 2 * v); };
    /** 눌렸다가 튀어 오르며 멈추는 움직임. 0에서 시작해 1로 끝납니다 */
    const spring = t => calm.matches || t > 40 ? 1 : 1 - Math.exp(-t / 7) * Math.cos(t / 3.4);

    function text(ctx, value, x, y, size, color, { outline, align = 'center' } = {}) {
        ctx.font = `700 ${size}px ${FONT}`;
        ctx.textAlign = align;
        ctx.textBaseline = 'middle';
        if (outline) {
            ctx.lineJoin = 'round';
            ctx.lineWidth = size / 3.2;
            ctx.strokeStyle = outline;
            ctx.strokeText(value, x, y);
        }
        ctx.fillStyle = color;
        ctx.fillText(value, x, y);
    }

    /** 난이도 이름. 세로 가운데가 y */
    function levelName(ctx, level, x, y) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(names, 0, LEVELS.indexOf(level) * 16, 48, 16, x - 48, y - 16, 96, 32);
    }

    /** 나무 판자. 시작 설명의 표지판과 같은 색입니다 */
    function plank(ctx, x, y, w, h, on) {
        const r = (dx, dy, dw, dh, color) => { ctx.fillStyle = color; ctx.fillRect(x + dx, y + dy, dw, dh); };
        r(D, 0, w - D * 2, h, '#3a2116');
        r(0, D, w, h - D * 2, '#3a2116');
        r(D, D, w - D * 2, h - D * 2, on ? YELLOW : '#cb9154');
        r(D, D, w - D * 2, D, on ? '#fff0a8' : '#e9b674');
        r(D, h - D * 3, w - D * 2, D * 2, on ? '#dea026' : '#a66d3a');
    }

    function keycap(ctx, label, x, y, down) {
        const wide = label.length > 1, h = 34, w = wide ? 76 : 32;
        if (!keys.naturalWidth) return;
        ctx.imageSmoothingEnabled = false;
        const sy = down ? 16 : 0;
        ctx.drawImage(keys, 60, sy, 7, 16, x, y, 15, h);
        ctx.drawImage(keys, 67, sy, 1, 16, x + 15, y, w - 30, h);
        ctx.drawImage(keys, 68, sy, 7, 16, x + w - 15, y, 15, h);
        text(ctx, label, x + w / 2, y + (down ? 18 : 13), wide ? 14 : 16, INK);
        return w;
    }

    /** [['A', '설명'], ...]을 땅 위에 가운데로 늘어놓습니다. 글자만 있으면 키 없이 씁니다 */
    function hints(ctx, items, pressed) {
        ctx.font = `700 16px ${FONT}`;
        const parts = items.map(([labels, word]) => ({ labels, word, w: labels.reduce((s, l) => s + (l.length > 1 ? 76 : 32) + 4, 0) + 6 + ctx.measureText(word).width }));
        let x = (W - parts.reduce((s, p) => s + p.w, 0) - 32 * (parts.length - 1)) / 2;
        for (const p of parts) {
            for (const l of p.labels) x += keycap(ctx, l, x, 413, pressed[l] > 0) + 4;
            text(ctx, p.word, x + 6, 431, 16, '#fff', { outline: INK, align: 'left' });
            x += 6 + ctx.measureText(p.word).width + 32;
        }
    }

    function meat(ctx, x, y, dot, angle = 0) {
        if (!meatImage.naturalWidth) return;
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(x, y);
        ctx.rotate(angle);
        ctx.drawImage(meatImage, -5.5 * dot, -3.5 * dot, 11 * dot, 7 * dot);
        ctx.restore();
    }

    // ---------- 세 가지 배고픔 ----------

    const rect = (ctx, color, x, y, w = 1, h = 1) => { ctx.fillStyle = color; ctx.fillRect(x, y, w + .05, h + .05); }; // 도트 사이에 실금이 안 생기게 조금 넘칩니다

    /** 잠잘 때 코에서 커졌다 작아지는 방울 */
    function bubble(ctx, x, y, r) {
        for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
            const d = Math.hypot(i, j);
            if (d > r + .4) continue;
            rect(ctx, d > r - .7 ? '#5aa9dc' : '#d9f1ff', x + r + i, y + j);
        }
        if (r > 1) rect(ctx, '#ffffff', x + r - 1, y - 1);
    }

    function drool(ctx, x, t, speed) {
        const n = Math.floor(t / speed) % 9;
        rect(ctx, '#8fd3ff', x, 13, 1, Math.min(3, 1 + n));
        if (n > 3) rect(ctx, '#8fd3ff', x, 12 + n);
    }

    /** t: 계속 흐르는 시간, on: 고른 뒤 지난 시간(안 골랐으면 -1) */
    const MOODS = {
        easy(t, on) {
            const breath = calm.matches ? 0 : Math.sin(t / 22);
            const awake = on >= 0 && on < 46;   // 고르면 방울이 터지며 잠깐 깼다가 다시 좁니다
            return {
                face: { eyes: awake ? 'half' : 'shut', mouth: on >= 14 && on < 34 ? 'gape' : 'shut', belly: 4 },
                sx: 1 - breath * .015, sy: 1 + breath * .025,
                extra(ctx, eye) {
                    const nose = eye + 10;
                    if (!awake) { bubble(ctx, nose, 8, 1 + Math.round((breath + 1) * 1.3)); return; }
                    if (on < 8) for (const [x, y] of [[1, -3], [4, -1], [4, 3], [1, 4]]) rect(ctx, '#8fd3ff', nose + x, 8 + y);
                }
            };
        },
        normal(t, on) {
            const hungry = on >= 0;
            const hop = hungry && !calm.matches ? Math.abs(Math.sin(on / 9)) * 9 : 0;
            return {
                face: { eyes: t % 170 < 7 ? 'shut' : 'open', mouth: hungry ? 'gape' : 'shut', belly: 0 }, hop,
                extra(ctx, eye) { if (hungry) drool(ctx, eye + 7, t, 6); }
            };
        },
        hard(t, on) {
            const wild = on >= 0;
            const shake = calm.matches ? 0 : wild ? [-1, 0, 1, 0][Math.floor(t / 3) % 4] * .5 : [-1, 1][Math.floor(t / 5) % 2] * .25;
            const turn = calm.matches ? 0 : Math.floor(t / (wild ? 4 : 9)) % 4;
            const bite = wild && Math.floor(t / 7) % 2 === 0;
            return {
                face: { eyes: `crazy${turn}`, mouth: bite ? 'shut' : 'gape', belly: -1 }, shake,
                extra(ctx, eye) { if (!bite) drool(ctx, eye + 7, t, 3); }
            };
        }
    };

    const Z = ['zzz', '..z', '.z.', 'z..', 'zzz'];
    function snore(ctx, x, y, t) {
        for (let n = 0; n < 2; n++) {
            const p = calm.matches ? .35 + n * .3 : (t / 130 + n / 2) % 1, s = 3 + n;
            if (p > .88) continue;
            Z.forEach((row, j) => [...row].forEach((c, i) => {
                if (c === 'z') { rect(ctx, INK, x + p * 26 + i * s - 1, y - p * 42 + j * s - 1, s + 2, s + 2); }
            }));
            Z.forEach((row, j) => [...row].forEach((c, i) => {
                if (c === 'z') rect(ctx, '#fff', x + p * 26 + i * s, y - p * 42 + j * s, s, s);
            }));
        }
    }

    function drawMood(ctx, level, char, t, on, place) {
        const mood = MOODS[level](t, on);
        const grow = place.grow || 1;
        Puppet.draw(ctx, char, { ...mood.face, ...place.face }, {
            x: place.x + (mood.shake || 0) * place.dot, floor: FLOOR - (mood.hop || 0), dot: place.dot * grow, flip: place.flip,
            sx: (mood.sx || 1) * (place.sx || 1), sy: (mood.sy || 1) * (place.sy || 1), extra: place.quiet ? null : mood.extra
        });
        if (level === 'easy' && !(on >= 0 && on < 46) && !place.quiet) snore(ctx, place.x + place.dot * 8, FLOOR - place.dot * 19 * grow, t);
        if (level === 'normal' && (on >= 0 || t % 150 < 80) && !place.quiet) {
            const jiggle = calm.matches ? 0 : (Math.floor(t / 6) % 2) * 2;
            text(ctx, '꼬르륵', place.x + (place.flip ? -1 : 1) * place.dot * 14, FLOOR - place.dot * 5 + jiggle, 18, '#fff', { outline: INK });
        }
    }

    /** 캔버스 위에 겹치는 진짜 버튼. 마우스, 터치, 화면 읽기 프로그램이 씁니다 */
    function hotspot(host, label, [x, y, w, h], handlers) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'spot';
        b.setAttribute('aria-label', label);
        Object.assign(b.style, { left: `${x / 8}%`, top: `${y / 4.5}%`, width: `${w / 8}%`, height: `${h / 4.5}%` });
        for (const [type, fn] of Object.entries(handlers)) b.addEventListener(type, fn);
        host.append(b);
        return b;
    }

    // ---------- 가. 배고픈 정도로 고르기 ----------

    function hunger(host, { char, onPick }) {
        const COLUMN = [140, 400, 660];
        let t = 0, index = 1, since = 0, picked = -1;
        const pressed = {};
        const choose = i => { if (picked < 0 && i !== index) { index = i; since = 0; } };
        const confirm = () => { if (picked < 0) picked = 0; };
        const spots = LEVELS.map((l, i) => hotspot(host, `${l.name}, ${l.line}`, [i * 266 + 6, 90, 256, 320], {
            pointerenter: () => choose(i), focus: () => choose(i), click: () => { choose(i); confirm(); }
        }));

        return {
            tick() {
                t++; since++;
                for (const k in pressed) pressed[k]--;
                if (picked >= 0 && ++picked === 60) onPick(LEVELS[index]);
            },
            key(code) {
                const move = { KeyA: -1, ArrowLeft: -1, KeyD: 1, ArrowRight: 1 }[code];
                if (move) { choose(Math.min(2, Math.max(0, index + move))); pressed[move < 0 ? 'A' : 'D'] = 8; return true; }
                if (code !== 'Space' && code !== 'Enter') return false;
                pressed['스페이스'] = 8;
                confirm();
                return true;
            },
            draw(ctx) {
                const column = (i, on) => {
                    const l = LEVELS[i], s = on ? spring(since) : 0;
                    const leave = picked >= 0 && on ? smooth(picked / 14) : 0;
                    drawMood(ctx, l.id, char, t + i * 37, on ? since : -1, { x: COLUMN[i], dot: 6.5, flip: i === 2, grow: 1 + .16 * s + .12 * leave });
                    if (!on) return;
                    label(i, true, s);
                };
                const label = (i, on, s) => {
                    const l = LEVELS[i], w = 208, h = 74, y = 104 - 8 * s;
                    plank(ctx, COLUMN[i] - w / 2, y, w, h, on);
                    levelName(ctx, l, COLUMN[i], y + 26);
                    text(ctx, l.line, COLUMN[i], y + 54, 16, on ? INK : '#4a2a18');
                };
                for (let i = 0; i < 3; i++) if (i !== index) column(i, false);
                // 고르지 않은 쪽만 그늘로 덮어서, 고른 쪽에 햇빛이 드는 것처럼 보이게 합니다
                const left = COLUMN[index] - 128;
                ctx.fillStyle = 'rgba(12,26,48,.55)';
                ctx.beginPath();
                ctx.rect(0, 0, W, 450);
                ctx.rect(left, 86, 256, 324);
                ctx.fill('evenodd');
                for (let i = 0; i < 3; i++) if (i !== index) label(i, false, 0);
                column(index, true);
                text(ctx, '상대가 얼마나 배고플까요?', W / 2, 46, 32, '#fff', { outline: INK });
                hints(ctx, [[['A', 'D'], '고르기'], [['스페이스'], '결정']], pressed);
            },
            destroy() { spots.forEach(b => b.remove()); }
        };
    }

    // ---------- 나. 고기를 먹여서 고르기 ----------

    function feed(host, { char, onPick }) {
        const SEAT = [118, 236], TABLE = 292, DINO = 560, DOT = 9;
        const FLY = 26, CHEW = 24;
        const order = ['hard', 'normal', 'easy'];   // 먹인 개수 순서
        let t = 0, fed = 1, shown = 1, action = null, since = 0, picked = -1, ready = false;
        const pressed = {};
        const level = () => LEVELS.find(l => l.id === order[shown]);
        const want = n => { if (picked < 0 && !ready) fed = Math.min(2, Math.max(0, n)); };
        const confirm = () => { ready = true; }; // 먹는 중이면 다 먹은 뒤에 시작합니다
        const spots = [
            ...SEAT.map((x, i) => hotspot(host, `고기 ${i + 1}`, [x - 54, TABLE - 62, 108, 62], { click: () => want(fed > i ? i : i + 1) })),
            hotspot(host, '이대로 붙기', [72, 346, 210, 52], { click: confirm })
        ];
        const mouth = () => ({ x: DINO + 5 * DOT, y: FLOOR - 11 * DOT });

        return {
            tick() {
                t++; since++;
                for (const k in pressed) pressed[k]--;
                if (action) {
                    action.t++;
                    if (action.t === (action.into ? FLY : 8)) { shown += action.into ? 1 : -1; since = 0; }
                    if (action.t >= FLY + (action.into ? CHEW : 4)) action = null;
                } else if (fed !== shown) action = { into: fed > shown, seat: fed > shown ? shown : shown - 1, t: 0 };
                else if (ready && picked < 0) picked = 0;
                if (picked >= 0 && ++picked === 60) onPick(level());
            },
            key(code) {
                const move = { KeyA: -1, ArrowLeft: -1, KeyD: 1, ArrowRight: 1 }[code];
                if (move) { want(fed + move); pressed[move < 0 ? 'A' : 'D'] = 8; return true; }
                if (code !== 'Space' && code !== 'Enter') return false;
                pressed['스페이스'] = 8;
                confirm();
                return true;
            },
            draw(ctx) {
                ctx.fillStyle = 'rgba(12,26,48,.22)';
                ctx.fillRect(0, 0, W, 450);
                // 고기를 올려 둔 식탁
                plank(ctx, 48, TABLE, 258, 24, false);
                for (const x of [70, 268]) { rect(ctx, '#3a2116', x, TABLE + 24, 16, FLOOR - TABLE - 24); rect(ctx, '#7a4c2a', x + D, TABLE + 24, 16 - D * 2, FLOOR - TABLE - 24); }
                SEAT.forEach((x, i) => {
                    plank(ctx, x - 44, TABLE - 9, 88, 9, false);
                    const flying = action && action.seat === i && action.t < FLY;
                    if (i >= shown && !flying) meat(ctx, x, TABLE - 30, 6);
                });
                // 공룡
                const chewing = action && action.into && action.t >= FLY;
                const opening = action && (action.into ? action.t > 6 && action.t < FLY : action.t < 14);
                const face = opening ? { mouth: 'gape' } : chewing ? { mouth: Math.floor(action.t / 5) % 2 ? 'gape' : 'shut' } : {};
                const s = spring(since), go = picked >= 0 ? smooth(picked / 14) : 0;
                if (action && shown !== 0) face.eyes = 'open';
                drawMood(ctx, level().id, char, t, picked >= 0 ? picked + (shown === 2 ? 0 : 1) : -1,
                    { x: DINO, dot: DOT, flip: true, face, quiet: Boolean(action), sx: 1 + .12 * (1 - s), sy: 1 - .12 * (1 - s), grow: 1 + .1 * go });
                if (action && action.t < FLY) {
                    const p = smooth(action.t / FLY), k = action.into ? p : 1 - p;
                    const from = { x: SEAT[action.seat], y: TABLE - 30 }, to = { x: DINO - 6 * DOT, y: mouth().y };
                    meat(ctx, from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k - 300 * k * (1 - k), 6 - 1.5 * k, calm.matches ? 0 : k * Math.PI * 2);
                }
                const w = 330, y = 88 - 6 * (1 - s);
                plank(ctx, DINO - w / 2, y, w, 82, true);
                levelName(ctx, level(), DINO, y + 28);
                text(ctx, level().line, DINO, y + 60, 18, INK);
                text(ctx, '고기를 먹이면 순해져요', W / 2, 46, 32, '#fff', { outline: INK });
                text(ctx, `먹인 고기 ${fed} / 2`, 177, 198, 20, '#fff', { outline: INK });
                plank(ctx, 72, 346, 210, 52, true);
                text(ctx, '이대로 붙기!', 177, 368, 22, INK);
                hints(ctx, [[['D'], '먹이기'], [['A'], '도로 뺏기'], [['스페이스'], '결정']], pressed);
            },
            destroy() { spots.forEach(b => b.remove()); }
        };
    }

    return { hunger, feed, loaded: Promise.all([keys.decode(), meatImage.decode(), names.decode(), Puppet.loaded]) };
})();
