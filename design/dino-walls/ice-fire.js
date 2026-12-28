/**
 * 얼음 벽, 불 벽, 얼음 투사체의 두 번째 시안. 게임에서는 쓰지 않습니다.
 *   Drafts.wall(name, h, frame)   구운 캔버스 (1px = FINE칸, 바닥 가운데가 기준)
 *   Drafts.shot(name, frame)      투사체 한 장면 (도트 하나 = 1칸)
 */
const Drafts = (() => {
    'use strict';

    const FINE = 5, PAD = 14, WIDTH = 20, TAU = Math.PI * 2, FRAMES = 8;
    const noise = (i, n) => { const v = Math.sin((i + 1) * n) * 43758.5; return v - Math.floor(v); };

    const LIGHT = (() => { const v = [-.55, .55, .63], n = Math.hypot(...v); return v.map(a => a / n); })();

    function mix(a, b, t) {
        const n = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
        const [p, q] = [n(a), n(b)];
        return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * t))})`;
    }

    /** 면 하나. 점은 [x, y(위로), z(앞으로)], tones는 [그늘, 기본, 빛] */
    function facet(c, points, tones, glow = 0) {
        const [a, b, d] = points;
        const u = b.map((v, i) => v - a[i]), v = d.map((q, i) => q - a[i]);
        let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const size = Math.hypot(...n) || 1;
        n = n.map(q => q / size);
        if (n[2] < 0) n = n.map(q => -q);
        const lit = Math.max(glow, Math.min(1, .5 + .55 * (n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2] - .45) * 1.6));
        const color = lit < .5 ? mix(tones[0], tones[1], lit * 2) : mix(tones[1], tones[2], lit * 2 - 1);
        c.beginPath();
        points.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, -y));
        c.closePath();
        c.fillStyle = c.strokeStyle = color;
        c.lineWidth = .25;
        c.lineJoin = 'round';
        c.fill();
        c.stroke();
    }

    /** 둘레가 각진 기둥. rings는 아래부터 [높이, 반지름, 가운데 x], tone(i)는 층마다의 색 */
    function prism(c, rings, sides, tone, { turn = 0, rough = 0, tip = null, seed = 1 } = {}) {
        const loop = ([y, r, cx = 0], i) => Array.from({ length: sides }, (_, k) => {
            const a = turn + (k + (rough ? (i % 2) * .5 : 0)) / sides * TAU, j = 1 + (noise(k + i * sides + seed, 12.9) - .5) * rough;
            return [cx + Math.cos(a) * r * j, y + (noise(k * 3 + i * 7 + seed, 78.2) - .5) * rough * 5, Math.sin(a) * r * j];
        });
        const loops = rings.map(loop), faces = [];
        for (let i = 0; i + 1 < loops.length; i++) for (let k = 0; k < sides; k++) {
            const m = (k + 1) % sides, [a, b, d, e] = [loops[i][k], loops[i][m], loops[i + 1][m], loops[i + 1][k]];
            if (rough) faces.push([[a, b, e], i], [[b, d, e], i]); else faces.push([[a, b, d, e], i]);
        }
        const last = loops[loops.length - 1];
        if (tip) last.forEach((p, k) => faces.push([[p, last[(k + 1) % sides], tip], rings.length - 1]));
        else faces.push([last, rings.length - 1]);
        const front = p => p.reduce((s, q) => s + q[2], 0) / p.length;
        faces.sort((p, q) => front(p[0]) - front(q[0])).forEach(([p, i]) => { const { tones, glow } = tone(i); facet(c, p, tones, glow); });
    }


    const T = {
        flame: [['#b3160f', '#e8331a', '#ff6a3a'], ['#e8480f', '#ff7d1c', '#ffa63d'], ['#ff9d17', '#ffc62f', '#ffe06a'], ['#ffe27a', '#fff3b8', '#ffffff']],
        lava: ['#e23a12', '#ff8a1f', '#ffe272'],
        rock: ['#3b2530', '#7d5450', '#d9a48c'],
        ice: ['#2b71c4', '#7fcdf6', '#f6feff'], deep: ['#1f519c', '#4f9fe0', '#b8ecff'], pale: ['#6db8ec', '#c9f0ff', '#ffffff'],
        snow: ['#a9c9ea', '#eaf6ff', '#ffffff']
    };
    const plain = (tones, glow = 0) => () => ({ tones, glow });

    /** 일렁이는 불꽃 한 겹. 등뼈에서 가장자리로 면을 나누어 배경처럼 각지게 보입니다 */
    function flame(c, half, top, tones, gap, seed, phase) {
        const edge = side => {
            const points = [[side * half * .95, 0]];
            for (let y = gap * (side > 0 ? .25 : .7), i = 0; y < top - half * 1.6; y += gap, i++) {
                const sway = Math.sin(phase + i * 1.9 + seed + side) * half * .12;
                points.push([side * half * .86 + sway, y], [side * half * 1.02 + sway, y + gap * .3], [side * half * 1.2 + sway, y + gap * .78]);
            }
            const s = Math.sin(phase + seed + side) * half * .1;
            points.push([side * half * .9, top - half * 1.45], [side * half * .98 + s, top - half * .2 - (side > 0 ? half * .3 : 0)], [side * half * .42, top - half * .75]);
            return points;
        };
        const tip = [Math.sin(phase + seed) * half * .22, top + half * .35];
        const spine = y => [Math.sin(y * .13 + phase + seed) * half * .22, y];
        for (const side of [-1, 1]) {
            const p = [...edge(side), tip];
            for (let i = 0; i + 1 < p.length; i++) {
                const a = p[i], b = p[i + 1], m = spine(Math.min(a[1], top - half)), n = spine(Math.min(b[1], top - half));
                const t = (side < 0 ? .72 : .3) + (noise(i + seed, 12.9) - .5) * .5;
                const color = t < .5 ? mix(tones[0], tones[1], t * 2) : mix(tones[1], tones[2], Math.min(1, t * 2 - 1));
                c.beginPath();
                [m, a, b, n].forEach(q => c.lineTo(q[0], -q[1]));
                c.closePath();
                c.fillStyle = c.strokeStyle = color;
                c.lineWidth = .3;
                c.fill(); c.stroke();
            }
        }
    }

    /** 길고 뾰족한 얼음 조각. (x, y)에서 lean만큼 기울어 long만큼 뻗습니다 */
    const shard = (c, x, y, r, long, lean, tones, turn = .3, sharp = .4, foot = .8) =>
        prism(c, [[y, r * foot, x - lean * (.8 - foot) * .4], [y + long * (1 - sharp), r, x + lean * (1 - sharp)]], 5, plain(tones), { turn, tip: [x + lean, y + long, r * .3] });

    const WALLS = {
        // 불 1: 활활 타오르는 불기둥
        fire1: { edge: '#5c0d12', make(c, h, phase) {
            flame(c, 11.8, h + 5, T.flame[0], 25, 0, phase);
            flame(c, 8.8, h - 3, T.flame[1], 23, 2, phase + 1);
            flame(c, 5.6, h - 12, T.flame[2], 21, 4, phase + 2);
            flame(c, 2.5, h * .78, T.flame[3], 19, 6, phase + 3);
        } },
        // 불 2: 벌겋게 녹은 속을 바위 갑옷이 두른 마그마 기둥
        fire2: { edge: '#2b1018', make(c, h) {
            const rings = [], layers = Math.max(2, Math.round(h / 16));
            for (let i = 0; i <= layers; i++) rings.push([i / layers * (h - 2), 11.2 - (i % 2) * .8]);
            prism(c, rings, 7, plain(T.lava, .56), { rough: .16, seed: 9 });
            const plate = (x, y, w, tall, seed) => {
                const p = [[-.5, -.42], [.1, -.55], [.55, -.3], [.48, .32], [.05, .52], [-.52, .36]].map(([u, v], i) => [x + u * w * (1 + (noise(i + seed, 3.7) - .5) * .25), y + v * tall * (1 + (noise(i + seed, 8.1) - .5) * .25)]);
                const mid = [x - w * .1, y + tall * .08];
                p.forEach((a, i) => {
                    const b = p[(i + 1) % 6], nx = (a[0] + b[0]) / 2 - mid[0], ny = (a[1] + b[1]) / 2 - mid[1], d = Math.hypot(nx, ny);
                    const t = .5 + .5 * (-.6 * nx + .7 * ny) / d;
                    c.beginPath(); [mid, a, b].forEach(q => c.lineTo(q[0], -q[1])); c.closePath();
                    c.fillStyle = c.strokeStyle = t < .5 ? mix(T.rock[0], T.rock[1], t * 2) : mix(T.rock[1], T.rock[2], t * 2 - 1);
                    c.lineWidth = .25; c.fill(); c.stroke();
                });
            };
            const rows = Math.max(2, Math.round(h / 19)), tall = h / rows;
            for (let i = 0; i < rows; i++) {
                const y = (i + .5) * tall;
                if (i % 2) { plate(-1, y, 21, tall * .82, i * 7); } else { plate(-7, y + 1, 11.5, tall * .84, i * 7); plate(6.6, y - 1, 12, tall * .8, i * 7 + 3); }
            }
            for (const [x, w] of [[-7, 4], [0, 5], [7, 4]]) prism(c, [[h - 5, w * .8, x], [h - 1, w, x]], 5, plain(T.lava, .62), { tip: [x + 1, h + 4 + w * .4, 1], turn: x });
        } },
        // 얼음 1: 사방으로 뻗은 날카로운 얼음 가시
        ice1: { edge: '#12305e', make(c, h) {
            shard(c, 6.5, h * .2, 7, h * .8 + 3, 2, T.deep, .2, 14 / (h * .8));
            shard(c, -6, h * .1, 7, h * .9 + 5, -2.5, T.deep, .5, 16 / (h * .9));
            shard(c, 0, 0, 10.5, h + 10, 0, T.ice, .3, 22 / h);
            for (let y = h - 46, i = 0; y > 4; y -= 17, i++) { const s = i % 2 ? 1 : -1; shard(c, s * 5, y, 5, 31, s * 10, i % 3 ? T.ice : T.pale, .4, .55, .1); }
            shard(c, -8, 0, 5.6, Math.min(25, h * .6), -6, T.pale, .2, .55); shard(c, 8, 0, 5.4, Math.min(20, h * .48), 6, T.ice, .6, .55);
        } },
        // 얼음 2: 눈을 이고 고드름이 달린 빙벽
        ice2: { edge: '#1b3f73', make(c, h) {
            const rings = [], layers = Math.max(2, Math.round(h / 26));
            for (let i = 0; i <= layers; i++) rings.push([i / layers * (h - 5), 12 - (i % 2) * 1]);
            prism(c, rings, 6, plain(['#3f8ad6', '#8fd8f7', '#e6fbff']), { rough: .17, turn: .25, seed: 11 });
            const icicle = (x, y, r, long) => prism(c, [[y, r, x], [y - long * .45, r * .72, x]], 5, plain(T.pale), { tip: [x, y - long, 1], turn: .4 });
            const shelf = (y, w, drops) => {
                for (const [x, r, long] of drops) icicle(x, y, r, long);
                prism(c, [[y - 1.5, w - 1, 0], [y + 1.5, w, 0], [y + 4.5, w - 3.2, -.5]], 8, plain(T.snow), { rough: .09, turn: .2, seed: y });
            };
            for (let y = h - 46, i = 0; y > 22; y -= 40, i++) shelf(y, 12.6, i % 2 ? [[-7, 2.6, 13], [0, 2, 9], [7, 2.8, 17]] : [[-7.5, 2.8, 17], [-1, 2.3, 11], [6.5, 2.4, 14]]);
            shelf(h - 4, 13.2, [[-8, 2.8, 14], [-2.5, 2.4, 20], [3, 2, 11], [8, 2.8, 17]].map(([x, r, l]) => [x, r, Math.min(l, h * .42)]));
            prism(c, [[0, 13], [3, 11]], 8, plain(T.snow), { rough: .1 });
        } },
        // 얼음 3: 보석처럼 깎인 얼음
        ice3: { edge: '#142f66', make(c, h) {
            const layers = Math.max(2, Math.round(h / 19)), rings = [];
            for (let i = 0; i <= layers; i++) rings.push([i / layers * (h - 3), 12.2]);
            prism(c, rings, 5, i => ({ tones: i % 2 ? T.ice : ['#2f6fd0', '#74c4f5', '#dff8ff'] }), { rough: .001, turn: .55, tip: [-1.5, h + 9, 2] });
        } }
    };

    const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }), made = {};
    function wall(name, h, frame = 0) {
        const key = name + h + (name === 'fire1' ? frame % FRAMES : 0);
        if (made[key]) return made[key];
        const { edge, make } = WALLS[name], w = WIDTH + PAD * 2, body = canvasOf(w * FINE, (h + PAD) * FINE), c = body.getContext('2d');
        c.scale(FINE, FINE);
        c.translate(w / 2, h + PAD);
        make(c, h, frame / FRAMES * TAU);
        const canvas = canvasOf(body.width, body.height), g = canvas.getContext('2d');
        for (let i = 0; i < 24; i++) g.drawImage(body, Math.cos(i / 24 * TAU) * 1.7 * FINE, Math.sin(i / 24 * TAU) * 1.7 * FINE);
        g.globalCompositeOperation = 'source-in';
        g.fillStyle = edge;
        g.fillRect(0, 0, canvas.width, canvas.height);
        g.globalCompositeOperation = 'source-over';
        g.drawImage(body, 0, 0);
        return made[key] = canvas;
    }

    // ---- 얼음 투사체. 도트 격자와 자리는 js/fireball.js와 같습니다 ----
    const W = 40, H = 19, CX = 7, CY = 11, GLOW = ['#2f7fd6', '#58b9f2', '#a5e6ff', '#ffffff'], EDGE = '#173a75';
    function bake(cells) {
        const canvas = canvasOf(W, H), c = canvas.getContext('2d'), put = (x, y, color) => { c.fillStyle = color; c.fillRect(x, y, 1, 1); };
        for (const k in cells) { const [x, y] = k.split(',').map(Number); for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) put(x + u, y + v, EDGE); }
        for (const k in cells) { const [x, y] = k.split(',').map(Number); put(x, y, cells[k]); }
        return { put, canvas };
    }
    /** 줄마다 글자로 찍습니다. 0~3은 GLOW, 빈칸은 투명 */
    const stamp = (cells, rows, left, top) => rows.forEach((row, y) => [...row].forEach((k, x) => { if (k !== ' ' && k !== '.') cells[[left + x, top + y]] = GLOW[k]; }));
    const frost = (put, frame, drifts, from, long) => drifts.forEach((d, i) => {
        const t = (frame / FRAMES + i / drifts.length) % 1;
        put(Math.round(from + t * long), Math.round(CY + d * (1 + t * .3)), t < .5 ? '#ffffff' : GLOW[2]);
    });

    const FLAKE = [
        ['.44344.', '4243424', '4433344', '3333333', '4433344', '4243424', '.44344.'],
        ['3244423', '2344432', '4434344', '4443444', '4434344', '2344432', '3244423']
    ];
    const SHOTS = {
        // 투사체 1: 앞이 길고 날카로운 얼음 송곳
        shot1(frame) {
            const cells = {};
            stamp(cells, [
                '.........222222',
                '....2222222222.',
                '3333333333333..',
                '....1111111111.',
                '.........000000'], CX - 2, CY - 2);
            const shine = frame * 2;
            for (let dy = -2; dy <= 2; dy++) if (cells[[CX - 2 + shine - dy, CY + dy]]) cells[[CX - 2 + shine - dy, CY + dy]] = '#ffffff';
            const { put, canvas } = bake(cells);
            frost(put, frame, [-1, 0, 2, 1, -2], CX + 13, 8);
            return canvas;
        },
        // 투사체 2: 빙글빙글 도는 눈꽃
        shot2(frame) {
            const { put, canvas } = bake({});
            FLAKE[frame % 2].forEach((row, y) => [...row].forEach((k, x) => { if (k !== '.') put(CX - 3 + x, CY - 3 + y, k === '4' ? EDGE : GLOW[k]); }));
            for (let i = 0; i < 3; i++) for (let k = 0; k < (i === 1 ? 13 : 11); k++) { // 뒤로 흐르는 눈보라 세 줄
                const x = CX + 5 + k, y = CY + (i - 1) * 2 + Math.round(Math.sin(k * .7 - frame / FRAMES * TAU + i) * .7);
                if ((k + frame + i) % 4) put(x, y, k < 4 ? '#ffffff' : k < 8 ? GLOW[2] : GLOW[1]);
            }
            return canvas;
        }
    };
    const shots = {};
    const shot = (name, frame) => shots[name + frame % FRAMES] || (shots[name + frame % FRAMES] = SHOTS[name](frame % FRAMES));

    return { wall, shot, FINE, PAD };
})();
