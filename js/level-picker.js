/**
 * 싱글 플레이의 난이도 고르기. 상대 공룡의 배고픔으로 고릅니다.
 * 만화 컷처럼 가로로 갈라진 세 칸에서 고른 칸이 벌어지며 얼굴이 드러납니다. 좌표는 게임 좌표(800x450)입니다.
 *
 *   LevelPicker.open(view, { char: 'vita', level: 'normal', onPick(level) { ... }, back: { label, onClick } });
 */
const LevelPicker = (() => {
    'use strict';

    const W = 800, H = 450, BAR = 406; // BAR 아래는 조작 안내
    const INK = '#14283f', YELLOW = '#ffd23f', CREAM = '#fff6dc';
    const FONT = "'Level Picker', 'Malgun Gothic', sans-serif";
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const LEVELS = [
        { id: 'easy', name: '쉬움', shout: '배불러~', color: [74, 88, 196] },
        { id: 'normal', name: '보통', shout: '배고파!', color: [240, 146, 43] },
        { id: 'hard', name: '어려움', shout: '다 내놔!!', color: [181, 21, 43] }
    ];
    const BITE_AT = 32; // 고른 뒤 이빨이 닫히기 시작할 때까지
    const LEAVE = 52; // 고른 뒤 경기로 넘어가기까지

    const pictures = {};
    for (const name of ['keys', 'names']) {
        pictures[name] = new Image();
        pictures[name].src = `assets/level/${name}.png`;
    }
    const font = new FontFace('Level Picker', "url('assets/guide/Galmuri11-Bold.woff2')", { weight: '700' });
    document.fonts.add(font);
    font.load().catch(() => {}); // 글꼴을 못 받아도 기본 글꼴로 고를 수 있습니다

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
        if (!pictures.names.naturalWidth) return;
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
        if (img.complete && img.naturalWidth) {
            Pixels.image(ctx, img, 60, sy, 7, 16, x, y, 15, 34);
            Pixels.image(ctx, img, 67, sy, 1, 16, x + 15, y, w - 30, 34);
            Pixels.image(ctx, img, 68, sy, 7, 16, x + w - 15, y, 15, 34);
        }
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

    function drawFace(ctx, face, x, y, dot, flip) {
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(x, y);
        if (flip) ctx.scale(-1, 1);
        ctx.drawImage(face.canvas, 0, 0, DinoFaces.W * dot, DinoFaces.H * dot);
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

    // ---------- 세 컷 ----------

    const CUT = [[-10, 22], [248, 8], [256, 18], [530, 2], [538, 12], [810, -4]];
    const TALL = 230, THIN = 88;

    /** 캔버스 위에 겹치는 진짜 버튼 자리 */
    function place(b, x, y, w, h) {
        Object.assign(b.style, { left: `${x / 8}%`, top: `${y / 4.5}%`, width: `${w / 8}%`, height: `${h / 4.5}%` });
    }

    /** 기분에 맞는 입 벌림. 고르면 물어뜯는 시늉을 합니다 */
    function mouthOf(i, s, on) {
        if (s.picked >= 0 && on) {
            if (i === 0) return .85 * Math.sin(clamp(s.picked / 34) * Math.PI); // 하품
            return Math.floor(s.picked / 6) % 2 ? .05 : 1;
        }
        if (calm.matches) return [0, .3, 1][i];
        if (i === 1) return on ? .28 + .12 * Math.sin(s.t / 14) : .1;
        if (i === 2) return on ? (s.since % 64 < 40 ? 1 : Math.floor(s.since % 64 / 6) % 2 ? .05 : .9) : .55;
        return 0;
    }

    function open(view, { char, level = 'normal', onPick, back }) {
        const s = { t: 0, index: LEVELS.findIndex(l => l.id === level), since: 60, picked: -1, pressed: {}, spots: [] };
        const keys = Settings.pickKeys(['p1', 'p2']);
        const [upName, downName, okName] = ['up', 'down', 'ok'].map(action => Settings.keyName(Settings.key('p1', action)));
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        const heads = LEVELS.map(() => DinoFaces.create(char));
        const heights = LEVELS.map((_, i) => spring(i === s.index ? TALL : THIN));
        const eager = LEVELS.map((_, i) => spring(i === s.index ? 1 : 0));
        let faceFrame = -1;

        function choose(i) {
            if (s.picked >= 0 || i === s.index) return;
            s.index = i;
            s.since = 0;
            Sound.play('move');
        }
        function confirm() {
            if (s.picked >= 0) return;
            s.picked = 0;
            Sound.play('select');
            if (leave) leave.remove(); // 경기가 곧 시작됩니다
        }
        const leave = back && GameView.backButton(back.label, () => { close(); back.onClick(); });

        // 마우스, 터치, 화면 읽기 프로그램은 캔버스 위의 진짜 버튼을 씁니다
        s.spots = LEVELS.map((l, i) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'spot';
            b.setAttribute('aria-label', `${l.name}, ${l.shout}`);
            b.addEventListener('pointermove', () => choose(i));
            b.addEventListener('focus', () => choose(i));
            b.addEventListener('click', () => { choose(i); confirm(); });
            return b;
        });

        function onKey(e) {
            if (e.ctrlKey || e.metaKey || e.altKey) return;
            const step = keys.up.includes(e.code) ? -1 : keys.meat.includes(e.code) ? 1 : 0; // 위아래 키
            if (step) {
                choose(Math.min(2, Math.max(0, s.index + step)));
                s.pressed[step < 0 ? upName : downName] = 8;
            } else if (keys.ok.includes(e.code)) {
                if (!e.repeat) { // 캐릭터를 고를 때 누르고 있던 키로 바로 넘어가지 않게 합니다
                    s.pressed[okName] = 8;
                    confirm();
                }
            } else return;
            e.preventDefault();
        }

        function close() {
            loop.stop();
            if (leave) leave.remove();
            window.removeEventListener('keydown', onKey);
            view.hideOverlay();
        }

        function tick() {
            s.t++;
            s.since++;
            for (const k in s.pressed) s.pressed[k]--;
            heights.forEach((h, i) => h.to(i === s.index ? TALL : s.picked >= 0 ? 0 : THIN));
            eager.forEach((e, i) => e.to(i === s.index ? 1 : 0));
            if (s.picked === BITE_AT + 8) Sound.play('chomp');
            if (s.picked >= 0 && s.picked < LEAVE && ++s.picked === LEAVE) {
                close();
                onPick(LEVELS[s.index].id);
            }
        }

        /** 얼굴은 도트 그림답게 1초에 20장만 바꿉니다 */
        function renderFaces() {
            if (faceFrame === Math.floor(s.t / 3)) return;
            faceFrame = Math.floor(s.t / 3);
            heads.forEach((h, i) => {
                const on = i === s.index;
                h.render(LEVELS[i].id, {
                    t: calm.matches ? 40 : s.t + i * 50, open: mouthOf(i, s, on), eager: clamp(eager[i].value),
                    burst: on ? (s.picked >= 0 ? 20 : s.since) : -1, bubble: .6
                });
            });
        }

        function draw() {
            const shake = s.index === 2 && !calm.matches ? [-1.5, 1.5][Math.floor(s.t / 3) % 2] : 0;
            const hop = calm.matches ? 0 : Math.max(0, 10 - s.since) / 2;
            renderFaces();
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
                drawFace(ctx, heads[i], 560 + (44 + 18 * e) * dot + (on ? shake : 0), mid - (42 + 5 * e) * dot, dot, true);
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
                text(ctx, l.shout, 150, mid + 18 - hop, 44, YELLOW, { outline: 12 });
            });
            hints(ctx, view.touched() ? [[[], '화면을 눌러 고르기']] : [[[upName, downName], '고르기'], [[okName], '결정']], s.pressed);
            bite(ctx, (s.picked - BITE_AT) / 16);
        }

        const loop = GameView.createLoop({
            tick,
            frame() {
                if (s.picked >= LEAVE) return; // 이미 경기로 넘어갔습니다
                const w = Math.max(1, Math.round(canvas.clientWidth * (window.devicePixelRatio || 1)));
                if (canvas.width !== w) { canvas.width = w; canvas.height = Math.round(w * H / W); }
                ctx.setTransform(w / W, 0, 0, w / W, 0, 0);
                draw();
            }
        });
        window.addEventListener('keydown', onKey);
        view.showOverlay('levels', canvas, ...s.spots, ...(leave ? [leave.node] : []));
        loop.start();
        return { close };
    }

    return { open };
})();
