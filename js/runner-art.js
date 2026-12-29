/**
 * 도망자 동작(발차기, 박치기, 활공, 독 안개)의 그림. 그림 파일 없이 공룡과 같은 크기의 도트를 찍습니다.
 * 좌표는 캔버스 좌표(아래로 갈수록 커짐)이고, flip이면 왼쪽을 보고 있습니다(2라운드).
 *
 *   RunnerArt.pose(act, runner)        동작 중인 주자의 몸짓 { frame, angle, squash, stretch, lunge }
 *   RunnerArt.kick(ctx, act, x, y, flip)       발끝이 그리는 궤적과 맞힌 순간의 번쩍임. (x, y)는 주자의 발 가운데
 *   RunnerArt.butt(ctx, act, x, y, flip)       머리 앞의 바람과 맞힌 순간의 번쩍임
 *   RunnerArt.leaf(ctx, tick, x, y, flip, open)  활공할 때 머리 위의 큰 잎. open = 펼친 정도(0~1)
 *   RunnerArt.mist(ctx, act, x, y, flip, active)  흩어지는 독 안개. active = 통과하는 틱
 *   RunnerArt.stars(ctx, tick, x, y)           어지러운 공격자의 머리 위를 도는 별
 *   RunnerArt.recharge(ctx, x, y, part, flash) 다시 쓸 수 있을 때까지의 막대. flash = 다 찬 뒤 지난 비율(0~1)
 */
const RunnerArt = (() => {
    'use strict';

    const DOT = 64 / 24, TAU = Math.PI * 2, INK = '#14283f';
    const clamp = p => Math.max(0, Math.min(1, p));
    const snap = v => Math.round(v / DOT) * DOT;
    const dot = (ctx, x, y, color, w = 1, h = 1) => { ctx.fillStyle = color; ctx.fillRect(snap(x), snap(y), w * DOT + .3, h * DOT + .3); };

    function pose(act) {
        const t = act.t;
        if (act.kind === 'kick') {
            const swing = clamp(t / 3) * (1 - clamp((t - 11) / 9));
            return { frame: t < 2 ? 10 : t < 13 ? 12 : 10, angle: -.5 * swing, squash: 1 + .06 * swing, stretch: 1, lunge: 8 * swing };
        }
        if (act.kind === 'butt') {
            const out = clamp(t / 3) * (1 - clamp((t - 10) / 10));
            return { frame: 18 + Math.floor(t / 2) % 6, angle: .16 * out, squash: 1 - .08 * out, stretch: 1 + .16 * out, lunge: 16 * out };
        }
        if (act.kind === 'mist') {
            const fade = clamp(t / 4) * (1 - clamp((t - 14) / 5));
            return { frame: 18 + Math.floor(t / 3) % 6, angle: 0, squash: 1 - .12 * fade, stretch: 1 + .12 * fade, lunge: 0, alpha: 1 - .78 * fade };
        }
        if (act.landed) return { frame: Math.floor(t / 6) % 4, angle: .12, squash: .9, stretch: 1.05, lunge: 0 }; // 잎을 접는 중
        return { frame: Math.floor(t / 8) % 2 ? 8 : 5, angle: -.08 + Math.sin(t * .12) * .12, squash: 1, stretch: 1, lunge: 0 };
    }

    /** 맞힌 순간의 별 모양 번쩍임 */
    function flash(ctx, x, y, age) {
        if (age < 0 || age > 8) return;
        const long = 5 + age * 1.4, thin = age < 3 ? 2 : 1;
        for (let k = 0; k < 8; k++) {
            const angle = k / 8 * TAU, reach = k % 2 ? long * .6 : long;
            for (let i = Math.floor(age * .9); i < reach; i++) {
                const size = i < reach * .5 ? thin : 1;
                dot(ctx, x + Math.cos(angle) * i * DOT, y + Math.sin(angle) * i * DOT, i < reach * .45 ? '#ffffff' : i < reach * .75 ? '#fff2b0' : '#ffc02e', size, size);
            }
        }
    }

    function kick(ctx, act, x, y, flip) {
        const side = flip ? -1 : 1, t = act.t;
        if (t <= 12) { // 아래에서 위로 휘두른 초승달
            const head = -.7 + 2 * clamp(t / 5), tail = -.7 + 2 * clamp((t - 4) / 8), steps = 26;
            for (let i = 0; i <= steps; i++) {
                const p = i / steps, a = tail + (head - tail) * p, thick = Math.round(Math.sin(p * Math.PI) * 3);
                for (let n = 0; n <= thick; n++) {
                    const r = 40 - n * DOT;
                    dot(ctx, x + side * Math.cos(a) * r, y - 22 - Math.sin(a) * r, n === 0 ? '#ffffff' : n === 1 ? '#fff2b0' : '#ffc02e');
                }
            }
        }
        if (act.done) flash(ctx, x + side * 40, y - act.high, t - act.done);
    }

    function butt(ctx, act, x, y, flip) {
        const side = flip ? -1 : 1, t = act.t;
        if (t <= 14) for (let row = 0; row < 4; row++) { // 뒤로 흐르는 바람
            const from = 26 + (t * 7 + row * 13) % 30, long = 5 + row % 2 * 3;
            for (let i = 0; i < long; i++) dot(ctx, x - side * (from + i * DOT), y - 8 - row * 9, i < 2 ? '#ffffff' : '#cfe8ff');
        }
        if (t <= 11) for (let i = -4; i <= 4; i++) dot(ctx, x + side * (44 - i * i * .9), y - 24 + i * DOT * 1.6, Math.abs(i) < 3 ? '#ffffff' : '#ffd23f', 1, 2);
        if (act.done) flash(ctx, x + side * 46, y - 24, t - act.done);
    }

    const LEAF = { edge: '#1d4a2b', dark: '#2f7d3a', base: '#4fae45', light: '#8fdc5a', vein: '#d6f59a' };
    const LEAF_W = 27, LEAF_H = 9;
    /** 가운데가 볼록하고 양 끝이 처진 잎. 잎맥과 톱니가 있습니다 */
    const leafImage = (() => {
        const canvas = document.createElement('canvas'), cells = new Map(), mid = (LEAF_W - 1) / 2;
        canvas.width = LEAF_W; canvas.height = LEAF_H + 2;
        const c = canvas.getContext('2d');
        for (let x = 1; x < LEAF_W - 1; x++) {
            const u = (x - mid) / mid, top = 1 + Math.round(5.5 * u * u), thick = Math.max(1, Math.round(4.2 * Math.sqrt(1 - u * u)) - (x % 4 === 0 ? 1 : 0));
            for (let n = 0; n < thick; n++) {
                const vein = n === 1 || (Math.abs(x - mid) + n * 2) % 6 === 0;
                cells.set((top + n) * LEAF_W + x, n === 0 ? LEAF.light : vein ? LEAF.vein : n === thick - 1 ? LEAF.dark : LEAF.base);
            }
        }
        for (let y = 0; y < canvas.height; y++) for (let x = 0; x < LEAF_W; x++) {
            const at = y * LEAF_W + x, near = [x && at - 1, x < LEAF_W - 1 && at + 1, at - LEAF_W, at + LEAF_W];
            const color = cells.get(at) || (near.some(n => n !== false && cells.has(n)) ? LEAF.edge : null);
            if (color) { c.fillStyle = color; c.fillRect(x, y, 1, 1); }
        }
        return canvas;
    })();

    function leaf(ctx, tick, x, y, flip, open) {
        const sway = Math.sin(tick * .12) * .12 * (flip ? -1 : 1);
        ctx.save();
        ctx.translate(x, y - 50);
        ctx.rotate(sway);
        ctx.fillStyle = LEAF.edge; // 입으로 문 줄기
        ctx.fillRect(-DOT, -14, DOT * 1.5, 24);
        ctx.fillStyle = LEAF.dark;
        ctx.fillRect(-DOT * .6, -14, DOT * .7, 24);
        ctx.imageSmoothingEnabled = false;
        const w = LEAF_W * DOT * (.3 + .7 * open), h = (LEAF_H + 2) * DOT;
        ctx.drawImage(leafImage, -w / 2, -h - 4, w, h);
        ctx.restore();
        for (const [side, n] of [[-1, 0], [1, 1], [-1, 2]]) { // 잎 옆으로 올라가는 바람
            const p = (tick / 22 + n * .33) % 1;
            for (let i = 0; i < 4; i++) dot(ctx, x + side * (40 + n * 4), y - 20 - p * 46 - i * DOT, i ? '#cfe8ff' : '#ffffff');
        }
    }

    const MIST = { edge: '#35104f', dark: '#7a2bb8', base: '#a644e0', light: '#cf7bff', shine: '#e9ff7a' };
    /** 독 안개: 공룡 둘레에서 부풀었다 뒤로 흩어지는 뭉게구름. active가 지나면 사라집니다 */
    function mist(ctx, act, x, y, flip, active) {
        const side = flip ? -1 : 1, t = act.t, gone = clamp((t - active + 2) / 12);
        if (gone >= 1) return;
        const puffs = [[-20, 12, 7], [16, 10, 6], [-4, 34, 7], [-30, 28, 5], [14, 32, 5], [-2, 14, 8]];
        const cells = new Map();
        puffs.forEach(([px, py, size], i) => {
            const r = size * clamp(t / (4 + i * .6)) * (1 - gone * .8) + Math.sin(t * .4 + i * 2) * .5;
            const cx = Math.round((px - gone * 34 - t * .4) / DOT), cy = Math.round((py + gone * 14) / DOT);
            for (let v = -9; v <= 9; v++) for (let u = -9; u <= 9; u++) {
                const d = Math.hypot(u, v);
                if (d > r || (gone > .3 && (u * 3 + v * 5 + i) % 4 === 0)) continue;
                cells.set(`${cx + u},${cy + v}`, d > r - 1 ? 'edge' : v > r * .45 ? 'light' : v < -r * .4 ? 'dark' : 'base');
            }
        });
        ctx.save();
        ctx.globalAlpha *= .82 * (1 - gone * .6);
        for (const [key, tone] of cells) {
            const [u, v] = key.split(',').map(Number);
            if (v >= -1) dot(ctx, x + side * u * DOT, y - v * DOT, MIST[tone]);
        }
        ctx.globalAlpha = 1 - gone;
        for (let i = 0; i < 6; i++) dot(ctx, x + side * (Math.cos(i * 2.4) * 34 - t * 1.2), y - 22 - Math.sin(i * 1.7) * 20 - t * .8, MIST.shine, i % 2 + 1, i % 2 + 1);
        ctx.restore();
    }

    const STAR = ['..o..', '.oyo.', 'oywyo', '.oyo.', '..o..'];
    function stars(ctx, tick, x, y) {
        const all = [0, 1, 2].map(n => tick * .13 + n / 3 * TAU).sort((a, b) => Math.sin(a) - Math.sin(b));
        for (const a of all) STAR.forEach((row, j) => [...row].forEach((ch, i) => {
            if (ch !== '.') dot(ctx, x + Math.cos(a) * 24 + (i - 2) * DOT, y + Math.sin(a) * 6 + (j - 2) * DOT, { o: '#7a4a00', y: '#ffd23f', w: '#ffffff' }[ch]);
        }));
    }

    function recharge(ctx, x, y, part, bright) {
        const w = 40, h = 5;
        ctx.globalAlpha = bright === null ? .9 : 1 - bright;
        ctx.fillStyle = INK;
        ctx.fillRect(x - w / 2 - 2, y - 2, w + 4, h + 4);
        ctx.fillStyle = bright === null ? '#7fd0ff' : '#ffffff';
        ctx.fillRect(x - w / 2, y, Math.round(w * part), h);
        ctx.globalAlpha = 1;
    }

    return { pose, kick, butt, leaf, mist, stars, recharge };
})();
