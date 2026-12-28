/**
 * 공룡마다 다른 벽. 배경의 블렌더 그림처럼 각진 입체 기둥을 코드로 그립니다.
 *   mort 마그마 바위   doux 얼음 가시   tard 번개 수정이 박힌 바위   vita 꽃 핀 선인장
 *
 * 규칙의 벽 크기(20x40, 20x140)는 어느 공룡이나 같고 모습만 다릅니다. 몸통이 판정보다 좁지 않고, 넓어도 양옆으로 5px쯤입니다
 * (선인장 가시 끝만 더 나옵니다). 공룡에 따라 유불리가 생기지 않게 지켜 주세요.
 * 빛은 늘 왼쪽 위에서 오므로 2라운드에도 좌우를 뒤집지 않습니다.
 *
 *   Walls.NAMES[char]                   벽 이름
 *   Walls.draw(ctx, char, { x, base, w, h, age })   벽 하나. base = 땅의 y, age = 솟은 뒤 지난 틱
 *   Walls.shatter(ctx, char, { x, base, w, h }, s, toward, alpha)   부서지는 모습. s = 지난 시간
 *   Walls.paint(canvas, char)           작은 벽 미리보기. 캔버스 크기는 그림에 맞게 바뀝니다
 */
const Walls = (() => {
    'use strict';

    const NAMES = { mort: '마그마 바위', doux: '얼음 가시', tard: '번개 수정', vita: '선인장' };

    const DOT = 64 / 24, TAU = Math.PI * 2;
    const WIDTH = 20, SMALL = 40, BIG = 140; // GameRules의 WALL_W, SMALL_WALL_H, BIG_WALL_H
    const FINE = 5, PAD = 12; // 게임 1px을 몇 칸으로 그릴지, 둘레의 여백(px)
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

    const TONES = {
        rock: ['#2c1a28', '#6e4648', '#d8a08c'], lava: ['#e23a12', '#ff8a1f', '#ffe272'],
        ice: ['#2b71c4', '#7fcdf6', '#f6feff'], deep: ['#1f519c', '#4f9fe0', '#b8ecff'],
        slate: ['#383158', '#6b61a0', '#b9b2e6'], amber: ['#e07d0a', '#ffc828', '#fffbd0'],
        cactus: ['#12606a', '#2fae84', '#d9ff9a'], thorn: ['#d9a86a', '#fff0c4', '#ffffff'], bloom: ['#b02a78', '#ff6fb2', '#ffd6ea']
    };
    const plain = name => () => ({ tones: TONES[name] });

    /** 다각형에서 (p - at)·n <= 0인 쪽만 남깁니다 */
    function cut(shape, at, n) {
        const side = p => (p[0] - at[0]) * n[0] + (p[1] - at[1]) * n[1], kept = [];
        shape.forEach((a, i) => {
            const b = shape[(i + 1) % shape.length], u = side(a), v = side(b);
            if (u <= 0) kept.push(a);
            if (u * v < 0) kept.push([a[0] + (b[0] - a[0]) * u / (u - v), a[1] + (b[1] - a[1]) * u / (u - v)]);
        });
        return kept;
    }

    function fill(c, points, color) {
        c.beginPath();
        points.forEach(([x, y]) => c.lineTo(x, -y));
        c.closePath();
        c.fillStyle = c.strokeStyle = color;
        c.lineWidth = .25;
        c.fill();
        c.stroke();
    }

    /** 금이 간 바위들. 이웃한 바위끼리 틈을 두고 맞물리고, 모서리를 깎아 도톰하게 보입니다 */
    function stones(c, h) {
        const seeds = [], rows = Math.max(2, Math.round(h / 13));
        for (let i = 0; i < rows; i++) {
            const y = (i + .5) / rows * h, shift = i % 2 ? 3.4 : -3.4;
            if (i % 3 === 2) seeds.push([shift * .5, y]);
            else for (const x of [-7.4, 7.4]) seeds.push([x + shift + (noise(i, 5.3) - .5) * 3, y + (noise(i * 2 + (x > 0 ? 1 : 0), 7.9) - .5) * 9]);
        }
        const tone = t => t < .5 ? mix(TONES.rock[0], TONES.rock[1], Math.max(0, t) * 2) : mix(TONES.rock[1], TONES.rock[2], Math.min(1, t) * 2 - 1);
        seeds.forEach((seed, i) => {
            const wide = 12.4 + noise(i, 3.1) * 1.6;
            let shape = [[-wide, 0], [wide, 0], [wide, h], [-wide, h]];
            seeds.forEach((other, k) => {
                if (k === i) return;
                const d = [other[0] - seed[0], other[1] - seed[1]], long = Math.hypot(...d), n = d.map(v => v / long);
                const gap = .9 + noise(i + k, 9.1) * .9;
                shape = cut(shape, [seed[0] + n[0] * (long / 2 - gap), seed[1] + n[1] * (long / 2 - gap)], n);
            });
            if (shape.length < 3) return;
            // 바깥 모서리를 쳐 내 네모나지 않게
            for (const [sx, sy] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
                const reach = Math.max(...shape.map(p => p[0] * sx * .8 + p[1] * sy * .6)) - 1.3 - noise(i + sx + sy * 2, 6.7) * 1.2;
                shape = cut(shape, [sx * .8 * reach, sy * .6 * reach], [sx * .8, sy * .6]);
            }
            const mid = [0, 1].map(a => shape.reduce((sum, p) => sum + p[a], 0) / shape.length);
            const inner = shape.map(p => [mid[0] + (p[0] - mid[0]) * .58 - .4, mid[1] + (p[1] - mid[1]) * .58 + .6]);
            const round = -mid[0] * .012; // 기둥의 오른쪽일수록 그늘
            fill(c, shape.map(p => [mid[0] + (p[0] - mid[0]) * 1.07, mid[1] + (p[1] - mid[1]) * 1.07 - .3]), '#b8260f'); // 틈의 열기로 달아오른 가장자리
            shape.forEach((a, k) => {
                const m = (k + 1) % shape.length, b = shape[m], dx = b[0] - a[0], dy = b[1] - a[1], long = Math.hypot(dx, dy) || 1;
                fill(c, [a, b, inner[m], inner[k]], tone(.42 + round + .55 * (-.6 * dy - .8 * dx) / long));
            });
            fill(c, inner, tone(.56 + round + (noise(i, 2.3) - .5) * .16));
            fill(c, [inner[0], inner[1], inner[2]], tone(.64 + round));
        });
    }
    const SOLIDS = {
        /** 벌겋게 녹은 속을 갈라진 바위가 감싼 마그마 바위. hot은 틈이 달아오른 정도(0~1) */
        mort(c, h, hot = 0) {
            const layers = Math.round(h / 12), rings = [];
            for (let i = 0; i <= layers; i++) rings.push([i / layers * (h - 1), 11 - (i % 2) * .6]);
            prism(c, rings, 7, () => ({ tones: TONES.lava, glow: .45 + hot * .25 }), { rough: .14, seed: 9 });
            for (const [x, w, tip] of [[-7, 4, 2.5], [6.8, 4.2, 3.5], [0, 5, 6]]) prism(c, [[h - 6, w * .8, x], [h - 1.5, w, x]], 5, () => ({ tones: TONES.lava, glow: .6 + hot * .2 }), { tip: [x + 1, h + tip, 1], turn: x });
            stones(c, h - 3);
        },
        /** 보석처럼 깎인 큰 얼음에 날카로운 얼음 가시가 돋은 벽 */
        doux(c, h) {
            // y에서 솟아 lean만큼 기운 가시. 아래쪽도 뾰족해 몸통에 박힌 듯 보입니다
            const spike = (x, y, r, long, lean, tones, foot = .1) => prism(c, [[y, r * foot, x], [y + long * .5, r, x + lean * .5]], 5, plain(tones), { turn: .35, tip: [x + lean, y + long, r * .3] });
            prism(c, [[0, 7, 6], [h - 7, 6.6, 6.4]], 5, plain('deep'), { turn: .2, tip: [8.5, h + 4, 2] });
            prism(c, [[0, 7, -6], [h - 4, 6.6, -6.2]], 5, plain('deep'), { turn: .5, tip: [-8.5, h + 6.5, 2] });
            const layers = Math.max(1, Math.round(h / 28)), rings = [];
            for (let i = 0; i <= layers; i++) rings.push([i / layers * (h - 9), 11.2]);
            prism(c, rings, 5, plain('ice'), { rough: .001, turn: .55, tip: [-.5, h + 9, 2] });
            if (h > 60) {
                spike(6, h * .5, 5.4, 44, 8.5, 'ice');
                spike(-6, h * .27, 5.4, 46, -8.5, 'ice');
            }
            spike(8, -4, 6, Math.min(44, h * .72), 4.5, 'deep', .8);
            spike(-8.5, -4, 5.6, Math.min(30, h * .56), -4, 'ice', .8);
        },
        /** 번개를 머금은 호박 수정이 박힌 바위 */
        tard(c, h) {
            const layers = Math.max(2, Math.round(h / 22)), rings = [];
            for (let i = 0; i <= layers; i++) rings.push([i / layers * (h - 8), 12.4 - (i % 2) * 1]);
            prism(c, rings, 6, plain('slate'), { rough: .2, turn: .1, seed: 5 });
            const shard = (x, y, r, long, lean) => prism(c, [[y, r * .8, x], [y + long * .6, r, x + lean * .6]], 5, () => ({ tones: TONES.amber, glow: .42 }), { turn: .3, tip: [x + lean, y + long, r * .4] });
            for (let y = h - 34, i = 0; y > 6; y -= 21, i++) { shard(i % 2 ? 6 : -6, y, 3.6, 17, i % 2 ? 4 : -4); shard(i % 2 ? 1 : -1, y - 2, 3, 12, 0); }
            shard(-6.5, h - 14, 4.4, 14, -2.5); shard(7, h - 14, 4.2, 13, 2); shard(0, h - 14, 5.4, 17, 0);
        },
        /** 꽃 핀 선인장 */
        vita(c, h) {
            const parts = h > 60 ? 4 : 1, tall = (h - 5) / parts;
            for (let i = 0; i < parts; i++) {
                const y = i * tall;
                prism(c, [[y, 10.4], [y + tall * .25, 12.8], [y + tall * .75, 12.6], [y + tall * 1.02, 10.2]], 9, plain('cactus'), { turn: .17 });
            }
            const spike = (x, y, lean) => prism(c, [[y, 1.5, x]], 4, plain('thorn'), { tip: [x + lean, y + 2.2, 13] });
            for (let y = 7, i = 0; y < h - 9; y += 8.5, i++) { spike(-10.5, y, -4.5); spike(10.5, y + 3, 4.5); spike(i % 2 ? 4 : -4, y + 2, i % 2 ? 2.5 : -2.5); }
            for (const [x, y, r] of [[-5.5, h - 6, 4.6], [5.5, h - 6, 4.6], [0, h - 4.5, 5]]) prism(c, [[y, r * .5, x], [y + 3, r, x]], 6, plain('bloom'), { tip: [x, y + 5.5, r * .3] });
            prism(c, [[h - 2.5, 2, 0]], 5, () => ({ tones: TONES.amber, glow: .5 }), { tip: [0, h + 1, 2] });
        }
    };
    const OUTLINE = { mort: '#26121a', doux: '#12305e', tard: '#1f1838', vita: '#102c26' };
    const CHIPS = { mort: ['#d8a08c', '#ff8a1f', '#6e4648'], doux: ['#f6feff', '#7fcdf6', '#4f9fe0'], tard: ['#ffc828', '#6b61a0', '#b9b2e6'], vita: ['#d9ff9a', '#2fae84', '#ff6fb2'] };

    const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

    function bake(char, h, hot) {
        const w = WIDTH + PAD * 2, body = canvasOf(w * FINE, (h + PAD) * FINE), c = body.getContext('2d');
        c.scale(FINE, FINE);
        c.translate(w / 2, h + PAD);
        SOLIDS[char](c, h, hot);
        // 도트 공룡과 어울리게 어두운 테두리를 두릅니다
        const canvas = canvasOf(body.width, body.height), g = canvas.getContext('2d');
        for (let i = 0; i < 24; i++) g.drawImage(body, Math.cos(i / 24 * TAU) * 1.7 * FINE, Math.sin(i / 24 * TAU) * 1.7 * FINE);
        g.globalCompositeOperation = 'source-in';
        g.fillStyle = OUTLINE[char];
        g.fillRect(0, 0, canvas.width, canvas.height);
        g.globalCompositeOperation = 'source-over';
        g.drawImage(body, 0, 0);
        return canvas;
    }

    /** 그림을 삼각형 조각으로 쪼갭니다. x, y는 조각의 가운데이고 땅에서 위로 잰 게임 px입니다 */
    function split(image, h) {
        const cols = 2, rows = Math.max(3, Math.round(h / 15)), w = image.width, tall = image.height, pieces = [];
        const point = (i, j) => [
            i === 0 ? 0 : i === cols ? w : w * (i / cols + (noise(i + j * 3, 12.9) - .5) * .25),
            j === 0 ? 0 : j === rows ? tall : tall * (j + (noise(i * 5 + j, 78.2) - .5) * .5) / rows
        ];
        for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
            const [a, b, d, e] = [point(i, j), point(i + 1, j), point(i + 1, j + 1), point(i, j + 1)];
            for (const corners of (i + j) % 2 ? [[a, b, d], [a, d, e]] : [[a, b, e], [b, d, e]]) {
                const xs = corners.map(p => p[0]), ys = corners.map(p => p[1]), left = Math.min(...xs), top = Math.min(...ys);
                const piece = canvasOf(Math.ceil(Math.max(...xs) - left) || 1, Math.ceil(Math.max(...ys) - top) || 1), c = piece.getContext('2d');
                c.translate(-left, -top);
                c.beginPath();
                corners.forEach(p => c.lineTo(...p));
                c.clip();
                c.drawImage(image, 0, 0);
                pieces.push({ image: piece, x: (left + piece.width / 2 - w / 2) / FINE, y: (tall - top - piece.height / 2) / FINE });
            }
        }
        return pieces;
    }

    const lazy = make => { const made = {}; return (char, h) => made[char + h] || (made[char + h] = make(char, h)); };
    const art = lazy((char, h) => bake(char, h)), heated = lazy((char, h) => bake(char, h, 1)), pieces = lazy((char, h) => split(art(char, h), h));
    for (const char in SOLIDS) { art(char, SMALL); art(char, BIG); }
    for (const h of [SMALL, BIG]) heated('mort', h); // 경기 중에 처음 그리느라 끊기지 않게 미리 굽습니다
    const sizeOf = h => h > 60 ? BIG : SMALL;

    /** 땅을 뚫고 솟았다가 한 번 출렁이는 높이 */
    function rise(age) {
        if (age >= 20) return 1;
        if (age <= 0) return .05;
        const t = age / 20;
        return 1 - Math.pow(1 - t, 3) * Math.cos(t * 8);
    }

    function draw(ctx, char, wall) {
        const { x, base, w, h, age } = wall, image = art(char, sizeOf(h));
        const tall = rise(age), wide = 1 + (1 - tall) * .35;
        const width = image.width / FINE * wide, height = image.height / FINE * tall;
        ctx.save();
        ctx.translate(x + w / 2, base);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(image, -width / 2, -height, width, height);
        if (char === 'mort') { // 틈이 숨 쉬듯 달아올랐다 식습니다
            ctx.globalAlpha = .5 - .5 * Math.cos(Math.max(0, age) * .09);
            ctx.drawImage(heated(char, sizeOf(h)), -width / 2, -height, width, height);
            ctx.globalAlpha = 1;
        }
        // 밀려 올라온 흙
        const mound = [[-7, 0, 14, 1, '#5a3a20'], [-6, -1, 2, 1, '#8a5a32'], [4, -1, 3, 1, '#8a5a32'], [-6, 0, 3, 1, '#a8733f'], [2, 0, 3, 1, '#8a5a32']];
        for (const [mx, my, mw, mh, color] of mound) {
            ctx.fillStyle = color;
            ctx.fillRect(mx * DOT, my * DOT, mw * DOT, mh * DOT);
        }
        if (age >= 0 && age < 26) for (let i = 0; i < 9; i++) {
            const vx = (noise(i, 12.9) - .5) * 5, vy = 2.5 + noise(i, 78.2) * 3;
            const py = Math.min(0, -(vy * age - .16 * age * age));
            ctx.fillStyle = i % 3 ? '#8a5a32' : '#58ad30';
            const size = (i % 2 ? 2 : 1) * DOT;
            ctx.fillRect(vx * age, py - size, size, size);
        }
        ctx.restore();
    }

    function shatter(ctx, char, wall, s, toward, alpha) {
        const { x, base, w, h } = wall, middle = x + w / 2;
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.globalAlpha = alpha;
        pieces(char, sizeOf(h)).forEach((piece, i) => {
            const width = piece.image.width / FINE, height = piece.image.height / FINE;
            const px = middle + piece.x + toward * (1 + noise(i, 12.9) * 4) * s + Math.sign(piece.x) * s * .6;
            const py = Math.max(height / 2, piece.y + (1 + noise(i, 78.2) * 4) * s - .15 * s * s);
            ctx.save();
            ctx.translate(px, base - py);
            ctx.rotate((noise(i, 37.7) - .5) * .5 * s);
            ctx.drawImage(piece.image, -width / 2, -height / 2, width, height);
            ctx.restore();
        });
        for (let i = 0; i < 14; i++) { // 잔조각
            const px = middle + toward * (1 + noise(i, 5.1) * 6) * s, py = noise(i, 9.7) * h + (1 + noise(i, 3.3) * 5) * s - .15 * s * s;
            if (py < 0) continue;
            const r = 2 + noise(i, 7.7) * 2, turn = noise(i, 2.9) * TAU + s * .1;
            ctx.fillStyle = CHIPS[char][i % 3];
            ctx.beginPath();
            for (let k = 0; k < 3; k++) ctx.lineTo(px + Math.cos(turn + k * TAU / 3) * r, base - py + Math.sin(turn + k * TAU / 3) * r);
            ctx.fill();
        }
        ctx.restore();
    }

    function paint(canvas, char) {
        const image = art(char, SMALL);
        canvas.width = image.width;
        canvas.height = image.height;
        canvas.getContext('2d').drawImage(image, 0, 0);
    }

    return { NAMES, draw, shatter, paint };
})();
