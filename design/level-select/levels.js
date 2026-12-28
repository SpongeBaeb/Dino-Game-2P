/**
 * 난이도 고르기 시안. 상대의 배고픔으로 고릅니다. 좌표는 게임 좌표(800x450)입니다.
 *
 *   const picker = LevelPickers.faces(host, { char, onPick(level) });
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
    for (const [name, src] of Object.entries({ keys: 'img/keys.png', names: 'img/names.png', meat: 'img/meat.png' })) {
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

    /** 모든 시안이 함께 쓰는 고르기 동작 */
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
                        h.render(LEVELS[i].id, { t: calm.matches ? 40 : s.t + i * 50, open: mouthOf(i, s, on), eager: clamp(eager[i].value), burst: on ? (s.picked >= 0 ? 20 : s.since) : -1, bubble: .8 });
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
                    drawFace(ctx, heads[i], mid + (flip ? 1 : -1) * focus * dot + shake, 100 - 9.5 * dot, dot, flip);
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

    /** 세 얼굴을 한꺼번에 그려 둡니다. 도트 그림답게 1초에 20장만 바꿉니다 */
    function cast(char, s) {
        const heads = LEVELS.map(() => Faces.create(char));
        let frame = -1;
        heads.update = (eager, extra = () => ({})) => {
            if (frame === Math.floor(s.t / 3)) return;
            frame = Math.floor(s.t / 3);
            heads.forEach((h, i) => {
                const on = i === s.index;
                h.render(LEVELS[i].id, { t: calm.matches ? 40 : s.t + i * 50, open: mouthOf(i, s, on), eager: clamp(eager[i].value),
                    burst: on ? (s.picked >= 0 ? 20 : s.since) : -1, ...extra(i, on) });
            });
        };
        return heads;
    }
    const jitter = (s, i, size) => i === 2 && i === s.index && !calm.matches ? [-1, 1][Math.floor(s.t / 3) % 2] * size : 0;
    const hop = s => calm.matches ? 0 : Math.max(0, 10 - s.since) / 2;

    // ---------- 나. 눈빛 컷 ----------

    const CUT = [[-10, 22], [248, 8], [256, 18], [530, 2], [538, 12], [810, -4]];
    const TALL = 230, THIN = 88;

    function cuts(host, { char, onPick }) {
        const s = chooser(host, onPick), heads = cast(char, s);
        const heights = LEVELS.map((_, i) => spring(i === 1 ? TALL : THIN)), eager = LEVELS.map((_, i) => spring(i === 1 ? 1 : 0));

        return {
            key: s.key,
            destroy: s.destroy,
            tick() {
                s.tick();
                heights.forEach((h, i) => h.to(i === s.index ? TALL : s.picked >= 0 ? 0 : THIN));
                eager.forEach((e, i) => e.to(i === s.index ? 1 : 0));
            },
            draw(ctx) {
                heads.update(eager, () => ({ bubble: .6 }));
                const h = heights.map(v => Math.max(0, v.value)), k = BAR / (h[0] + h[1] + h[2]);
                const at = [0, h[0] * k, (h[0] + h[1]) * k, BAR];
                LEVELS.forEach((l, i) => {
                    const on = i === s.index, top = at[i], bottom = at[i + 1], mid = (top + bottom) / 2, e = eager[i].value;
                    if (bottom - top < 2) return;
                    if (s.picked < 0) place(s.spots[i], 0, top, W, bottom - top);
                    ctx.save();
                    ctx.beginPath();
                    if (top < 2) { ctx.moveTo(-10, -10); ctx.lineTo(W + 10, -10); } else CUT.forEach(([x, y]) => ctx.lineTo(x, top + y));
                    if (bottom > BAR - 2) { ctx.lineTo(W + 10, BAR); ctx.lineTo(-10, BAR); } else [...CUT].reverse().forEach(([x, y]) => ctx.lineTo(x, bottom + y));
                    ctx.clip();
                    ctx.fillStyle = css(l.color);
                    ctx.fillRect(0, 0, W, H);
                    halftone(ctx);
                    if (i === 2) { // 달려드는 속도선
                        ctx.fillStyle = 'rgba(40,0,16,.3)';
                        for (let n = 0; n < 9; n++) {
                            const slide = on && !calm.matches ? s.t * 5 : 0;
                            const from = W - (n * 337 + slide) % 760, long = 170 + n % 3 * 60; // 글자 자리는 비웁니다
                            ctx.fillRect(Math.max(290, from), mid - 104 + n * 26, Math.max(0, from + long - Math.max(290, from)), 5);
                        }
                    }
                    // 안 고른 컷은 눈만, 고르면 얼굴 전체
                    const dot = 3.8 - .5 * e + (s.picked >= 0 && on ? smooth(s.picked / 20) : 0);
                    drawFace(ctx, heads[i], 560 + (44 + 18 * e) * dot + jitter(s, i, 1.5), mid - (37 + (i ? 0 : 6 * (1 - e)) + 10 * e) * dot, dot, true);
                    if (!on) { ctx.fillStyle = 'rgba(12,20,44,.42)'; ctx.fillRect(0, 0, W, H); }
                    ctx.restore();
                });
                ctx.strokeStyle = CREAM;
                ctx.lineWidth = 8;
                ctx.lineJoin = 'miter';
                for (const y of [at[1], at[2]]) {
                    if (y < 2 || y > BAR - 2) continue;
                    ctx.beginPath();
                    CUT.forEach(([x, dy]) => ctx.lineTo(x, y + dy));
                    ctx.stroke();
                }
                LEVELS.forEach((l, i) => {
                    if (at[i + 1] - at[i] < 60) return;
                    const mid = (at[i] + at[i + 1]) / 2 + (i === 0 ? 4 : i === 1 ? 14 : 8);
                    if (i !== s.index) { levelName(ctx, i, 150, mid, 2.5, '#ffffff'); return; }
                    levelName(ctx, i, 150, mid - 40, 2.5, '#ffffff');
                    text(ctx, l.shout, 150, mid + 18 - hop(s), 44, YELLOW, { outline: 12 });
                });
                hints(ctx, [[['W', 'S'], '고르기'], [['스페이스'], '결정']], s.pressed);
                bite(ctx, (s.picked - 32) / 16);
            }
        };
    }

    // ---------- 다. 머리 셋 ----------

    const PX = 2.5;                       // 목과 몸통의 도트 크기
    const NECK = [42, 62];                // 얼굴 그림에서 목이 붙는 자리
    const [SMALL, BIG] = [2, 2.85];
    const [BACK, FRONT] = [36, 67];      // 목 자리에서 볏 끝, 코끝까지

    function hydra(host, { char, onPick }) {
        const s = chooser(host, onPick), heads = cast(char, s);
        const eager = LEVELS.map((_, i) => spring(i === 1 ? 1 : 0)), tone = LEVELS[1].color.map(v => spring(v));
        const [ink, dark, light] = Faces.COLORS[char];
        const low = document.createElement('canvas');
        low.width = W / PX;
        low.height = Math.ceil(BAR / PX);
        const g = low.getContext('2d', { willReadFrequently: true });
        const skin = document.createElement('canvas'); // 테두리 없는 목 살. 머리와 이을 때 한 번 더 덮습니다
        skin.width = low.width;
        skin.height = low.height;
        const k = skin.getContext('2d', { willReadFrequently: true });
        s.spots.forEach((b, i) => place(b, i * W / 3, 0, W / 3, BAR));

        /** 머리마다 목이 붙는 자리. 고른 머리가 커지는 만큼 옆 머리가 비켜 서서 겹치지 않습니다 */
        function joints() {
            const size = eager.map(e => SMALL + (BIG - SMALL) * e.value);
            let left = (W - (size[0] + size[1] + size[2]) * (BACK + FRONT)) / 2;
            return size.map((dot, i) => {
                const wave = calm.matches ? 0 : Math.sin(s.t / 26 + i * 2) * 4;
                const hide = s.picked >= 0 && i !== s.index ? 260 * smooth(s.picked / 16) : 0; // 고르면 다른 머리는 숨습니다
                const x = left + (i === 0 ? FRONT : BACK) * dot;
                left += (BACK + FRONT) * dot;
                const center = s.picked >= 0 && i === s.index ? smooth(s.picked / 20) : 0; // 고른 머리는 가운데로 달려듭니다
                return { x: x + ([480, 340, 340][i] - x) * center + jitter(s, i, 1.5), y: 292 - 12 * eager[i].value + wave + hide, dot: dot + .9 * center };
            });
        }

        /** 가장자리의 흐린 점을 없애 도트로 만듭니다 */
        function crisp(c) {
            const image = c.getImageData(0, 0, low.width, low.height), d = image.data;
            for (let i = 3; i < d.length; i += 4) d[i] = d[i] < 128 ? 0 : 255;
            c.putImageData(image, 0, 0);
        }
        const neckWidth = at => 28 * at.dot / PX;
        function neckPath({ x, y }, i, shift = 0) {
            const p = new Path2D(), root = 400 + (i - 1) * 46;
            p.moveTo(x / PX + shift, y / PX);
            p.bezierCurveTo(x / PX + shift, (y + 60) / PX, root / PX + shift, (y + 50) / PX, root / PX + shift, 180);
            return p;
        }
        /** 등 쪽만 어두운 목 살 */
        function paintSkin(at, i) {
            const w = neckWidth(at), back = i === 0 ? 1 : -1;
            k.globalCompositeOperation = 'source-over';
            k.clearRect(0, 0, skin.width, skin.height);
            k.lineWidth = w;
            k.strokeStyle = light;
            k.stroke(neckPath(at, i));
            k.globalCompositeOperation = 'source-atop';
            k.strokeStyle = dark;
            k.stroke(neckPath(at, i, back * w * .78));
            crisp(k);
        }

        function necks(at, order) {
            g.clearRect(0, 0, low.width, low.height);
            const body = new Path2D();
            body.ellipse(400 / PX, 176, 58, 28, 0, 0, Math.PI * 2);
            g.strokeStyle = CREAM;
            order.forEach(i => { g.lineWidth = neckWidth(at[i]) + 11; g.stroke(neckPath(at[i], i)); });
            g.lineWidth = 11;
            g.stroke(body);
            g.strokeStyle = ink;
            g.lineWidth = 5;
            g.stroke(body);
            g.fillStyle = dark;
            g.fill(body);
            for (const i of order) {
                g.strokeStyle = ink;
                g.lineWidth = neckWidth(at[i]) + 5;
                g.stroke(neckPath(at[i], i));
                paintSkin(at[i], i);
                g.drawImage(skin, 0, 0);
            }
            crisp(g);
        }

        return {
            key: s.key,
            destroy: s.destroy,
            tick() {
                s.tick();
                eager.forEach((e, i) => e.to(i === s.index ? 1 : 0));
                tone.forEach((v, i) => v.to(LEVELS[s.index].color[i]));
            },
            draw(ctx) {
                heads.update(eager, () => ({ body: false, bubble: .5 }));
                const at = joints(), order = [0, 1, 2].sort((a, b) => (a === s.index) - (b === s.index)); // 고른 머리를 맨 앞에
                ctx.fillStyle = css(tone.map(v => Math.min(255, Math.max(0, v.value))));
                ctx.fillRect(0, 0, W, H);
                if (s.index === 2) burstLines(ctx, 400, 300);
                halftone(ctx);
                necks(at, order);
                ctx.imageSmoothingEnabled = false;
                ctx.drawImage(low, 0, 0, low.width * PX, low.height * PX);
                order.forEach(i => {
                    const { x, y } = at[i], on = i === s.index, flip = i === 0;
                    const dot = at[i].dot;
                    drawFace(ctx, heads[i], x + (flip ? 1 : -1) * NECK[0] * dot, y - NECK[1] * dot, dot, flip);
                    // 머리 밑 테두리를 목 살로 덮어서 이음선을 없앱니다
                    paintSkin(at[i], i);
                    const sag = i === 0 ? 4 : 0, half = 17 * dot; // 조는 머리는 조금 처져 있습니다
                    const band = (image, from, to) => {
                        const x0 = Math.round((x - half) / PX), y0 = Math.round((y + from * dot) / PX);
                        const wide = Math.round(half * 2 / PX), tall = Math.round((y + to * dot) / PX) - y0;
                        ctx.drawImage(image, x0, y0, wide, tall, x0 * PX, y0 * PX, wide * PX, tall * PX);
                    };
                    band(skin, 1 + sag, 8 + sag);
                    band(low, 8 + sag, 14 + sag);
                });
                if (s.picked < 0) LEVELS.forEach((l, i) => {
                    const { x, dot } = at[i], on = i === s.index;
                    const mid = x + (i === 0 ? -1 : 1) * 20 * dot;
                    if (!on) { levelName(ctx, i, mid, 128, 2, '#ffffff'); return; }
                    levelName(ctx, i, mid, 28, 2, '#ffffff');
                    text(ctx, l.shout, mid, 78 - hop(s), 42, YELLOW, { outline: 12 });
                });
                hints(ctx, [[['A', 'D'], '고르기'], [['스페이스'], '결정']], s.pressed);
                bite(ctx, (s.picked - 32) / 16);
            }
        };
    }

    // ---------- 라. 고기 낚시 ----------

    const SHELF = 346, COLUMN = i => 133 + i * 267, HOOK = i => COLUMN(i) + (i ? 90 : -20); // 배고픈 얼굴에는 코앞에 매답니다

    function bait(host, { char, onPick }) {
        const s = chooser(host, onPick), heads = cast(char, s);
        const eager = LEVELS.map((_, i) => spring(i === 1 ? 1 : 0)), tone = LEVELS[1].color.map(v => spring(v)), line = spring(HOOK(1));
        let last = HOOK(1), swing = 0, force = 0;
        s.spots.forEach((b, i) => place(b, i * W / 3, 0, W / 3, BAR));

        return {
            key: s.key,
            destroy: s.destroy,
            tick() {
                s.tick();
                eager.forEach((e, i) => e.to(i === s.index ? 1 : 0));
                tone.forEach((v, i) => v.to(LEVELS[s.index].color[i]));
                line.to(HOOK(s.index));
                // 줄이 움직인 반대쪽으로 고기가 흔들립니다
                force = force * .94 - swing * .02 - (line.value - last) * .0007;
                swing = calm.matches ? 0 : swing + force;
                last = line.value;
            },
            draw(ctx) {
                heads.update(eager, i => ({ bubble: .35, tilt: i === 0 ? 0 : -.34 * clamp(eager[i].value) }));
                ctx.fillStyle = css(tone.map(v => Math.min(255, Math.max(0, v.value))));
                ctx.fillRect(0, 0, W, H);
                if (s.index === 2) burstLines(ctx, COLUMN(2), 220);
                halftone(ctx);
                const spots = LEVELS.map((_, i) => {
                    const e = eager[i].value, on = i === s.index, dot = 2.1 + (i ? .3 : .1) * e;
                    const leap = on && i > 0 && s.picked < 0 && !calm.matches ? Math.abs(Math.sin(s.t / (i === 2 ? 9 : 16))) * (i === 2 ? 12 : 6) : 0;
                    return { dot, x: COLUMN(i) + (i ? -1 : 1) * 57.5 * dot + jitter(s, i, 1.5), y: SHELF - 78 * dot - 14 * e - leap };
                });
                // 줄에 매단 고기. 고르면 입으로 떨어지고, 배부른 얼굴은 본 체도 안 해서 도로 올라갑니다
                const fed = s.index > 0, drop = s.picked >= 0 ? Math.min(1, (s.picked / 12) ** 2) : 0;
                const mouth = spots[s.index].y + 40 * spots[s.index].dot - 4;
                const y = fed ? 76 + (mouth - 76) * drop : 76 - 130 * drop;
                spots.forEach(({ x, y, dot }, i) => drawFace(ctx, heads[i], x, y, dot, i === 0));
                ctx.save();
                ctx.translate(Math.min(HOOK(2), line.value), -20);
                ctx.rotate(Math.max(-.2, Math.min(.2, swing * (1 - drop))));
                ctx.fillStyle = CREAM;
                if (!fed || !drop) ctx.fillRect(-2, 0, 4, Math.max(0, y + 12));
                ctx.imageSmoothingEnabled = false;
                ctx.drawImage(pictures.meat, -38, y, 76, 48);
                ctx.restore();
                // 이름판
                ctx.fillStyle = CREAM;
                ctx.fillRect(0, SHELF - 6, W, 6);
                LEVELS.forEach((l, i) => {
                    const on = i === s.index, left = Math.round(i * W / 3), right = Math.round((i + 1) * W / 3);
                    ctx.fillStyle = on ? YELLOW : css(l.color.map(v => v * .55));
                    ctx.fillRect(left, SHELF, right - left, BAR - SHELF);
                    const mid = (left + right) / 2;
                    levelName(ctx, i, on ? mid - 70 : mid, SHELF + 30, 2, on ? INK : '#ffffff');
                    if (on) text(ctx, l.shout, mid + 58, SHELF + 31 - hop(s) / 2, 28, INK);
                });
                hints(ctx, [[['A', 'D'], '고르기'], [['스페이스'], '결정']], s.pressed);
                bite(ctx, (s.picked - 32) / 16);
            }
        };
    }

    return { faces, cuts, hydra, bait, loaded: Promise.all(Object.values(pictures).map(p => p.decode())) };
})();
