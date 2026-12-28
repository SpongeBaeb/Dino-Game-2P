/**
 * 난이도 고르기 시안. 상대의 배고픔으로 고릅니다. 좌표는 게임 좌표(800x450)입니다.
 *
 *   const picker = LevelPickers.faces(host, { char, me, onPick(level) });
 *   picker.tick(); picker.draw(ctx); picker.key(code); picker.destroy();
 */
const LevelPickers = (() => {
    'use strict';

    const W = 800, H = 450, BAR = 406; // BAR 아래는 조작 안내
    const INK = '#14283f', YELLOW = '#ffd23f', CREAM = '#fff6dc';
    const FONT = "Galmuri, 'Malgun Gothic', sans-serif";
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const LEVELS = [
        { id: 'easy', name: '쉬움', shout: '배불러~', color: [74, 88, 196], open: 0 },
        { id: 'normal', name: '보통', shout: '배고파!', color: [240, 146, 43], open: .3 },
        { id: 'hard', name: '어려움', shout: '다 내놔!!', color: [181, 21, 43], open: 1 }
    ];
    const MOVE = { KeyA: -1, ArrowLeft: -1, KeyW: -1, ArrowUp: -1, KeyD: 1, ArrowRight: 1, KeyS: 1, ArrowDown: 1 };
    const LABEL = { KeyA: 'A', ArrowLeft: 'A', KeyW: 'W', ArrowUp: 'W', KeyD: 'D', ArrowRight: 'D', KeyS: 'S', ArrowDown: 'S' };
    const LEAVE = 52; // 고른 뒤 경기로 넘어가기까지

    const pictures = {};
    for (const [name, src] of Object.entries({ keys: 'img/keys.png', names: 'img/names.png', meat: 'img/meat.png',
        mort: 'assets/mort.png', doux: 'assets/doux.png', tard: 'assets/tard.png', vita: 'assets/vita.png' })) {
        pictures[name] = new Image();
        pictures[name].src = src;
    }

    const clamp = v => Math.min(1, Math.max(0, v));
    const smooth = v => { v = clamp(v); return v * v * (3 - 2 * v); };
    const css = ([r, g, b]) => `rgb(${r | 0},${g | 0},${b | 0})`;

    /** 목표를 향해 살짝 넘쳤다 돌아오는 값 */
    function spring(value) {
        let speed = 0;
        return {
            get value() { return value; },
            to(goal) {
                if (calm.matches) { value = goal; return; }
                speed = speed * .68 + (goal - value) * .13;
                value += speed;
            }
        };
    }

    // ---------- 그리기 도구 ----------

    function text(ctx, value, x, y, size, color, { outline = 0, align = 'center' } = {}) {
        ctx.font = `700 ${size}px ${FONT}`;
        ctx.textAlign = align;
        ctx.textBaseline = 'middle';
        if (outline) {
            ctx.lineJoin = 'round';
            ctx.lineWidth = outline;
            ctx.strokeStyle = INK;
            ctx.strokeText(value, x, y);
        }
        ctx.fillStyle = color;
        ctx.fillText(value, x, y);
    }

    /** 난이도 이름 그림을 원하는 색으로 물들입니다 */
    const tinted = {};
    function levelName(ctx, i, x, y, dot, color) {
        if (!tinted[color]) {
            const c = tinted[color] = document.createElement('canvas');
            c.width = c.height = 48;
            const g = c.getContext('2d');
            g.drawImage(pictures.names, 0, 0);
            g.globalCompositeOperation = 'source-in';
            g.fillStyle = color;
            g.fillRect(0, 0, 48, 48);
        }
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(tinted[color], 0, i * 16, 48, 16, x - 24 * dot, y - 8 * dot, 48 * dot, 16 * dot);
    }

    function keycap(ctx, label, x, y, down) {
        const w = label.length > 1 ? 76 : 32, sy = down ? 16 : 0, img = pictures.keys;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, 60, sy, 7, 16, x, y, 15, 34);
        ctx.drawImage(img, 67, sy, 1, 16, x + 15, y, w - 30, 34);
        ctx.drawImage(img, 68, sy, 7, 16, x + w - 15, y, 15, 34);
        text(ctx, label, x + w / 2, y + (down ? 18 : 13), w > 32 ? 14 : 16, INK);
        return w + 4;
    }

    function hints(ctx, items, pressed) {
        ctx.fillStyle = INK;
        ctx.fillRect(0, BAR, W, H - BAR);
        ctx.font = `700 16px ${FONT}`;
        const width = ([labels, word]) => labels.reduce((s, l) => s + (l.length > 1 ? 80 : 36), 6) + ctx.measureText(word).width;
        let x = (W - items.reduce((s, i) => s + width(i), 0) - 32 * (items.length - 1)) / 2;
        for (const item of items) {
            const next = x + width(item) + 32;
            for (const l of item[0]) x += keycap(ctx, l, x, BAR + 5, pressed[l] > 0);
            text(ctx, item[1], x + 6, BAR + 22, 16, CREAM, { align: 'left' });
            x = next;
        }
    }

    /** 아래로 갈수록 굵어지는 도트 무늬. 대결 화면과 같습니다 */
    function halftone(ctx) {
        ctx.fillStyle = 'rgba(10,20,50,.2)';
        for (let y = 0; y < 12; y++) for (let x = 0; x < 51; x++) {
            const s = 3 + y * .8;
            ctx.fillRect(x * 16 + (y % 2) * 8, 216 + y * 16, s, s);
        }
    }

    function burstLines(ctx, x, y) {
        ctx.fillStyle = 'rgba(40,0,16,.28)';
        for (let i = 0; i < 18; i++) {
            const a = i * Math.PI / 9, b = a + .13;
            ctx.beginPath();
            ctx.moveTo(x + Math.cos(a) * 90, y + Math.sin(a) * 90);
            ctx.lineTo(x + Math.cos(a) * 900, y + Math.sin(a) * 900);
            ctx.lineTo(x + Math.cos(b) * 900, y + Math.sin(b) * 900);
            ctx.fill();
        }
    }

    function drawFace(ctx, face, x, y, dot, flip) {
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(x, y);
        if (flip) ctx.scale(-1, 1);
        ctx.drawImage(face.canvas, 0, 0, Faces.W * dot, Faces.H * dot);
        ctx.restore();
    }

    /** 위아래 이빨이 닫히며 화면을 삼킵니다 */
    function bite(ctx, p) {
        if (p <= 0) return;
        const reach = smooth(p) * (H / 2 + 60);
        ctx.fillStyle = INK;
        for (const top of [true, false]) {
            const edge = top ? reach - 60 : H - reach + 60;
            ctx.beginPath();
            ctx.moveTo(-50, top ? -10 : H + 10);
            for (let i = 0; i <= 9; i++) {
                const x = i * 100 - (top ? 50 : 100);
                ctx.lineTo(x, edge);
                ctx.lineTo(x + 50, edge + (top ? 60 : -60));
            }
            ctx.lineTo(W + 150, top ? -10 : H + 10);
            ctx.fill();
        }
    }

    /** 캔버스 위에 겹치는 진짜 버튼. 마우스, 터치, 화면 읽기 프로그램이 씁니다 */
    function hotspot(host, label, handlers) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'spot';
        b.setAttribute('aria-label', label);
        for (const [type, fn] of Object.entries(handlers)) b.addEventListener(type, fn);
        host.append(b);
        return b;
    }
    function place(b, x, y, w, h) {
        Object.assign(b.style, { left: `${x / 8}%`, top: `${y / 4.5}%`, width: `${w / 8}%`, height: `${h / 4.5}%` });
    }

    /** 두 시안이 함께 쓰는 고르기 동작 */
    function chooser(host, onPick, onChange) {
        const state = { t: 0, index: 1, since: 60, picked: -1, pressed: {} };
        state.choose = i => {
            if (state.picked >= 0 || i === state.index) return;
            state.index = i;
            state.since = 0;
            if (onChange) onChange();
        };
        state.confirm = () => { if (state.picked < 0) state.picked = 0; };
        state.spots = LEVELS.map((l, i) => hotspot(host, `${l.name}, ${l.shout}`, {
            pointermove: () => state.choose(i), focus: () => state.choose(i), click: () => { state.choose(i); state.confirm(); }
        }));
        state.tick = () => {
            state.t++;
            state.since++;
            for (const k in state.pressed) state.pressed[k]--;
            if (state.picked >= 0 && ++state.picked === LEAVE) onPick(LEVELS[state.index]);
        };
        state.key = code => {
            if (MOVE[code]) {
                state.choose(Math.min(2, Math.max(0, state.index + MOVE[code])));
                state.pressed[LABEL[code]] = 8;
                return true;
            }
            if (code !== 'Space' && code !== 'Enter') return false;
            state.pressed['스페이스'] = 8;
            state.confirm();
            return true;
        };
        state.destroy = () => state.spots.forEach(b => b.remove());
        return state;
    }

    /** 기분에 맞는 입 벌림. 고르면 물어뜯는 시늉을 합니다 */
    function mouthOf(i, s, on) {
        const l = LEVELS[i];
        if (s.picked >= 0 && on) {
            if (i === 0) return .85 * Math.sin(clamp(s.picked / 34) * Math.PI); // 하품
            return Math.floor(s.picked / 6) % 2 ? .05 : 1;
        }
        if (calm.matches) return l.open;
        if (i === 1) return on ? .28 + .12 * Math.sin(s.t / 14) : .1;
        if (i === 2) return on ? (s.since % 64 < 40 ? 1 : Math.floor(s.since % 64 / 6) % 2 ? .05 : .9) : .55;
        return 0;
    }

    // ---------- 가. 세 얼굴 ----------

    const SEAM = [[48, -10], [10, 118], [26, 124], [-14, 262], [2, 268], [-44, 410]]; // 대결 화면의 이음선
    const WIDE = 440, NARROW = 180, DOT = 3.5;

    function faces(host, { char, onPick }) {
        const s = chooser(host, onPick);
        const heads = LEVELS.map(() => Faces.create(char));
        const widths = LEVELS.map((_, i) => spring(i === 1 ? WIDE : NARROW));
        const eager = LEVELS.map(() => spring(0));
        let frame = -1;

        function edges() {
            const w = widths.map(v => Math.max(0, v.value)), sum = w[0] + w[1] + w[2];
            return [0, w[0] / sum * W, (w[0] + w[1]) / sum * W, W];
        }
        function panel(ctx, left, right) {
            ctx.beginPath();
            if (left <= 2) { ctx.moveTo(-60, -10); ctx.lineTo(-60, 410); } else SEAM.forEach(([x, y]) => ctx.lineTo(left + x, y));
            if (right >= W - 2) { ctx.lineTo(W + 60, 410); ctx.lineTo(W + 60, -10); } else [...SEAM].reverse().forEach(([x, y]) => ctx.lineTo(right + x, y));
            ctx.closePath();
        }

        return {
            key: s.key,
            destroy: s.destroy,
            tick() {
                s.tick();
                widths.forEach((w, i) => {
                    if (s.picked >= 0) w.to(i === s.index ? WIDE : 0); else w.to(i === s.index ? WIDE : NARROW);
                });
                eager.forEach((e, i) => e.to(i === s.index ? 1 : 0));
            },
            draw(ctx) {
                const at = edges();
                if (frame !== Math.floor(s.t / 3)) { // 얼굴은 도트 그림답게 1초에 20장만 바꿉니다
                    frame = Math.floor(s.t / 3);
                    heads.forEach((h, i) => {
                        const on = i === s.index;
                        h.render(LEVELS[i].id, { t: calm.matches ? 40 : s.t + i * 50, open: mouthOf(i, s, on), eager: clamp(eager[i].value), burst: on ? (s.picked >= 0 ? 20 : s.since) : -1 });
                    });
                }
                LEVELS.forEach((l, i) => {
                    const on = i === s.index, left = at[i], right = at[i + 1], mid = (left + right) / 2, e = eager[i].value;
                    if (right - left < 2) return;
                    if (s.picked < 0) place(s.spots[i], left, 0, right - left, BAR);
                    ctx.save();
                    panel(ctx, left, right);
                    ctx.clip();
                    ctx.fillStyle = css(l.color);
                    ctx.fillRect(-60, -10, W + 120, H);
                    if (i === 2) burstLines(ctx, mid, 240);
                    halftone(ctx);
                    // 안 고른 칸은 눈가만 크게, 고르면 얼굴 전체가 보입니다
                    const focus = 44 + (i === 0 ? 34 : 24) * e, flip = i === 2;
                    const shake = i === 2 && on && !calm.matches ? [-1, 1][Math.floor(s.t / 3) % 2] * 1.5 : 0;
                    const lunge = s.picked >= 0 && on ? 1 + .25 * smooth(s.picked / 20) : 1;
                    const dot = DOT * lunge;
                    drawFace(ctx, heads[i], mid + (flip ? 1 : -1) * focus * dot + shake, 48 - 18 * (dot - DOT), dot, flip);
                    if (!on) { ctx.fillStyle = 'rgba(12,20,44,.42)'; ctx.fillRect(-60, -10, W + 120, H); }
                    ctx.restore();
                });
                // 이음선
                ctx.strokeStyle = CREAM;
                ctx.lineWidth = 8;
                ctx.lineJoin = 'miter';
                for (const x of [at[1], at[2]]) {
                    if (x < 2 || x > W - 2) continue;
                    ctx.beginPath();
                    SEAM.forEach(([dx, y]) => ctx.lineTo(x + dx, y));
                    ctx.stroke();
                }
                LEVELS.forEach((l, i) => {
                    // 이음선이 비스듬해서 글자 높이의 칸 너비로 가운데를 잡습니다
                    const mid = (at[i] + (i > 0 && at[i] > 2 ? 34 : 0) + at[i + 1] + (at[i + 1] < W - 2 ? 34 : 0)) / 2;
                    if (at[i + 1] - at[i] < 120) return;
                    if (i !== s.index) { levelName(ctx, i, mid, 44, 2.5, '#ffffff'); return; }
                    const hop = calm.matches ? 0 : Math.max(0, 10 - s.since);
                    levelName(ctx, i, mid, 23, 2, '#ffffff');
                    text(ctx, l.shout, mid, 72 - hop / 2, 40, YELLOW, { outline: 11 });
                });
                hints(ctx, [[['A', 'D'], '고르기'], [['스페이스'], '결정']], s.pressed);
                bite(ctx, (s.picked - 32) / 16);
            }
        };
    }

    // ---------- 나. 커다란 입 ----------

    function maw(host, { char, me, onPick }) {
        const s = chooser(host, onPick);
        const head = Faces.create(char);
        const open = spring(LEVELS[1].open), tone = LEVELS[1].color.map(v => spring(v));
        const NOSE = 404, SIZE = 5, ROW = i => 112 + i * 62;
        s.spots.forEach((b, i) => place(b, 20, ROW(i) - 28, 262, 56));

        return {
            key: s.key,
            destroy: s.destroy,
            tick() {
                s.tick();
                open.to(mouthOf(s.index, s, true));
                tone.forEach((v, i) => v.to(LEVELS[s.index].color[i]));
            },
            draw(ctx) {
                const { index, t } = s, l = LEVELS[index];
                const still = calm.matches;
                ctx.fillStyle = css(tone.map(v => Math.min(255, Math.max(0, v.value))));
                ctx.fillRect(0, 0, W, H);
                if (index === 2) burstLines(ctx, 560, 230);
                halftone(ctx);
                head.render(l.id, { t: still ? 40 : t, open: clamp(open.value), eager: 1, burst: s.picked >= 0 ? 20 : -1, bubble: .55 });
                const go = s.picked >= 0 && index > 0 ? smooth(s.picked / 26) : 0;
                const shake = index === 2 && !still ? [-1, 1][Math.floor(t / 3) % 2] * 2 : 0;
                // 고기를 물고 도망가는 내 공룡
                const run = s.picked >= 0 ? s.picked * 5 : 0;
                const fast = [14, 7, 4][index], frameNo = 4 + Math.floor(t / fast) % 6;
                const px = 346 - run + (index === 2 && !still ? shake : 0);
                ctx.save();
                ctx.imageSmoothingEnabled = false;
                ctx.translate(px, BAR);
                ctx.scale(-1, 1);
                ctx.drawImage(pictures[me], (index === 0 && s.picked < 0 ? Math.floor(t / 12) % 4 : frameNo) * 24, 0, 24, 24, -36, -63, 72, 72);
                ctx.restore();
                ctx.drawImage(pictures.meat, px - 62, BAR - 47, 38, 24);
                drawFace(ctx, head, NOSE + 104 * SIZE + shake - go * 330, -20, SIZE, true);
                if (s.picked < 0) text(ctx, '상대의 배고픔은?', 151, 44, 26, '#fff', { outline: 8 });
                LEVELS.forEach((v, i) => {
                    if (s.picked >= 0) return; // 고르면 얼굴이 달려들 자리를 비웁니다
                    const on = i === index, y = ROW(i);
                    const w = on ? 256 : 128;
                    ctx.fillStyle = INK;
                    ctx.fillRect(20, y - 25, w, 50);
                    ctx.fillStyle = on ? YELLOW : 'rgba(255,255,255,.16)';
                    ctx.fillRect(24, y - 21, w - 8, 42);
                    levelName(ctx, i, 84, y, 2, on ? INK : '#ffffff');
                    if (on) text(ctx, v.shout, 200, y + 1, 26, INK);
                });
                hints(ctx, [[['W', 'S'], '고르기'], [['스페이스'], '결정']], s.pressed);
                bite(ctx, (s.picked - 32) / 16);
            }
        };
    }

    return { faces, maw, loaded: Promise.all(Object.values(pictures).map(p => p.decode())) };
})();
