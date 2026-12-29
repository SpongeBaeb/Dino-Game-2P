/**
 * 공룡마다 다른 특수 공격의 그림. 그림 파일 없이 코드로 도트를 찍습니다. 좌표는 캔버스 좌표(아래로 갈수록 커짐)입니다.
 * age는 그 공격이 나온 뒤(깨지는 얼음은 깨진 뒤) 지난 틱, flip은 오른쪽으로 날아가는지입니다.
 *
 *   SpecialArt.magma(ctx, tick, x, y, trail, low)        빙글빙글 도는 마그마 공. (x, y)는 공의 가운데,
 *       trail = 지나온 자리 [[x, y], ...](가까운 것부터), low = 땅에 닿은 만큼(0~1) 납작해집니다
 *   SpecialArt.landing(ctx, age, x, floor)               마그마가 땅을 때린 자리에서 튀는 불똥
 *   SpecialArt.storm(ctx, tick, x, y, flip, tilt, trail) 번개 익룡. (x, y)는 가운데, tilt = 고개를 숙인 각도
 *   SpecialArt.cloud(ctx, age, x, y)                     익룡이 나온 먹구름
 *   SpecialArt.puddle(ctx, tick, x, floor, w, h, flip)   흘러가는 독 웅덩이. floor = 바닥
 *   SpecialArt.pour(ctx, tick, from, to)                 입에서 웅덩이로 쏟아지는 독. from, to = [x, y]
 *   SpecialArt.shatter(ctx, age, x, y)                   얼음 송곳이 깨지는 순간의 서리꽃과 눈가루
 *   SpecialArt.shards(ctx, tick, x, bottom, w, h, flip, sliding)  깨진 뒤 땅을 쓸고 오는 얼음 조각. 맞는 범위와 크기가 같습니다
 * 깨지는 얼음은 깨지기 전까지 보통 얼음 송곳과 똑같이 보여야 합니다. 쏘는 순간에도 다른 효과를 넣지 마세요.
 */
const SpecialArt = (() => {
    'use strict';

    const DOT = 64 / 24;
    const POISON = { edge: '#35104f', dark: '#7a2bb8', base: '#a644e0', light: '#cf7bff', shine: '#e9ff7a' };
    const noise = (i, n) => { const v = Math.sin((i + 1) * n) * 43758.5; return v - Math.floor(v); };

    const snap = v => Math.round(v / DOT) * DOT;
    /** 도트 하나. (x, y)는 도트의 가운데 */
    function dotAt(ctx, x, y, color, size = 1) {
        ctx.fillStyle = color;
        ctx.fillRect(snap(x - size * DOT / 2), snap(y - size * DOT / 2), size * DOT, size * DOT);
    }

    const glows = {};
    /** 둘레에 번지는 빛. 세 단계로만 옅어지는 도트 원 */
    function glow(ctx, x, y, color, radius, alpha) {
        const canvas = glows[color] || (glows[color] = (() => {
            const c = document.createElement('canvas');
            c.width = c.height = 25;
            const g = c.getContext('2d');
            g.fillStyle = color;
            for (let py = 0; py < 25; py++) for (let px = 0; px < 25; px++) {
                const d = Math.hypot(px - 12, py - 12) / 12.5;
                if (d >= 1) continue;
                g.globalAlpha = d < .45 ? 1 : d < .75 ? .55 : .25;
                g.fillRect(px, py, 1, 1);
            }
            return c;
        })());
        ctx.save();
        ctx.globalAlpha *= alpha;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(canvas, x - radius, y - radius, radius * 2, radius * 2);
        ctx.restore();
    }

    /** 맞는 높이(h)는 물결의 윗면까지입니다. 그 위로는 작은 거품과 옅은 김만 올라와, 얼마나 높이 뛰면 되는지 헷갈리지 않게 합니다 */
    function puddle(ctx, tick, x, floor, w, h, flip) {
        const columns = Math.floor(w / DOT), rows = Math.round(h / DOT);
        ctx.save();
        ctx.translate(flip ? x + w : x, floor);
        if (flip) ctx.scale(-1, 1);
        const dot = (i, row, color, wide = 1, high = 1) => { // row는 바닥에서 센 줄
            ctx.fillStyle = color;
            ctx.fillRect(i * DOT, -(row + high) * DOT, wide * DOT + .3, high * DOT + .3);
        };
        ctx.globalAlpha = .28; // 땅에 비치는 보랏빛
        dot(-2, -2, POISON.light, columns + 4, 2);
        ctx.globalAlpha = 1;
        for (let i = 0; i < columns; i++) {
            const end = Math.min(i * 1.6, columns - 1 - i), front = Math.max(0, 1 - i / 9); // 앞은 가파르고 뒤는 길게 늘어집니다
            const wave = Math.sin(i * .36 + tick * .16) + Math.sin(i * .17 - tick * .08) + front * 1.6;
            const top = Math.max(1, Math.min(rows, Math.floor(end) + 1, rows - 1 + (wave > .3 ? 1 : 0)));
            dot(i, 0, POISON.dark, 1, top);
            if (top > 2) dot(i, 1, POISON.base, 1, top - 2);
            // 안쪽에서 천천히 도는 소용돌이 무늬
            if (top > 3 && Math.sin(i * .5 - tick * .1) > .35) dot(i, 2, POISON.light);
            if (top > 2 && Math.sin(i * .31 + tick * .05) > .8) dot(i, 1, POISON.dark);
            dot(i, top - 1, (i + Math.floor(tick / 5)) % 13 < 4 ? POISON.shine : POISON.light);
            dot(i, top, POISON.edge);
            if (i === 0 || i === columns - 1) dot(i ? i + 1 : -1, 0, POISON.edge, 1, 1);
        }
        for (let i = 0; i * 10 + 8 < columns; i++) { // 부풀었다 터지는 거품
            const age = (tick / 44 + noise(i, 12.9)) % 1, at = i * 10 + 3 + Math.floor(noise(i, 78.2) * 5), size = age < .25 ? 1 : age < .5 ? 2 : 3;
            if (age < .72) {
                dot(at, rows - 1, POISON.edge, size + 2, size + 1);
                dot(at + 1, rows - 1, POISON.light, size, size);
                dot(at + 1, rows - 2 + size, POISON.shine);
            } else {
                const up = (age - .72) * 12;
                for (const [side, lift] of [[-1, 1], [1, 1.5], [3, .8]]) dot(at + side, rows + Math.round(up * lift), side === 1 ? POISON.shine : POISON.light);
            }
        }
        for (let i = 0; i * 14 + 10 < columns; i++) { // 옅은 김
            const age = (tick / 90 + noise(i, 31.7)) % 1;
            ctx.globalAlpha = .34 * (1 - age);
            const at = i * 14 + 6 + Math.round(Math.sin(age * 7 + i) * 2), size = 2 + Math.floor(age * 3);
            dot(at, rows + 1 + Math.floor(age * 8), POISON.light, size, size - 1);
        }
        ctx.globalAlpha = 1;
        for (let n = 0; n < 5; n++) { // 앞머리에서 튀는 방울
            const age = (tick / 22 + n / 5) % 1, up = age * 14 - age * age * 15;
            if (up > 0) dot(-1 - Math.round(age * (3 + n % 3)), Math.round(up * .7), n % 2 ? POISON.shine : POISON.light);
        }
        ctx.restore();
    }

    /** 굵은 독 줄기 */
    function pour(ctx, tick, [x0, y0], [x1, y1]) {
        const steps = 12;
        for (const [size, color] of [[5, POISON.edge], [3, POISON.base]]) for (let i = 0; i <= steps; i++) {
            const p = i / steps, sway = Math.sin(tick * .5 + i) * .8;
            dotAt(ctx, x0 + (x1 - x0) * p, y0 + (y1 - y0) * p * p + sway, color, size);
        }
        for (let i = 0; i < 4; i++) {
            const p = (tick / 14 + i / 4) % 1;
            dotAt(ctx, x0 + (x1 - x0) * p, y0 + (y1 - y0) * p * p, POISON.shine);
        }
        for (let n = 0; n < 6; n++) { // 바닥에 부딪혀 튀는 방울
            const age = (tick / 16 + n / 6) % 1, way = (n % 2 ? 1 : -1) * (6 + n * 3);
            dotAt(ctx, x1 + way * age, y1 - 34 * age * (1 - age) - 2, n % 3 ? POISON.light : POISON.shine);
        }
    }

    const MAGMA = { edge: '#7c1a14', glow: ['#d8341a', '#f9771c', '#ffc02e', '#fff2b0'], light: '#8a5648', base: '#5a3029', dark: '#3a1d1c' };
    const SIZE = 17, SPINS = 8;
    /** 소용돌이 불꽃을 두른 돌. 불꽃 혀 셋의 길이가 달라 도는 것이 보입니다. 빛은 늘 왼쪽 위에서 옵니다 */
    const BALLS = Array.from({ length: SPINS }, (_, frame) => {
        const phase = frame / SPINS * Math.PI * 2, middle = (SIZE - 1) / 2, cells = new Map();
        for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
            const dx = x - middle, dy = y - middle, d = Math.hypot(dx, dy);
            const turn = ((Math.atan2(dy, dx) + phase + d * .28) / (Math.PI * 2) + 2) % 1 * 3; // 도는 반대쪽으로 휘는 혀
            const reach = 3.4 + [3.6, 2.2, 2.8][Math.floor(turn)] * Math.pow(1 - turn % 1, 1.3);
            if (d > reach) continue;
            const u = dx * Math.cos(phase) - dy * Math.sin(phase);
            cells.set(y * SIZE + x, d > 2.6 ? MAGMA.glow[d / reach > .86 ? 0 : d / reach > .66 ? 1 : 2]
                : Math.abs(u - .4) < .6 ? MAGMA.glow[d < 1.3 ? 3 : 2] : dx + dy < -1 ? MAGMA.light : dx + dy > 1 ? MAGMA.dark : MAGMA.base);
        }
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = SIZE;
        const c = canvas.getContext('2d');
        for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
            const at = y * SIZE + x, near = [x && at - 1, x < SIZE - 1 && at + 1, at - SIZE, at + SIZE];
            c.fillStyle = cells.get(at) || (near.some(n => n !== false && cells.has(n)) ? MAGMA.edge : 'transparent');
            c.fillRect(x, y, 1, 1);
        }
        return canvas;
    });

    function magma(ctx, tick, x, y, trail, low) {
        trail.forEach(([tx, ty], i) => { // 지나온 길을 따라 작아지며 식는 불똥
            const size = Math.max(1, 3 - Math.floor(i * 3 / trail.length)) * DOT, wobble = Math.round(noise(i + Math.floor(tick / 3), 9.1) * 2 - 1) * DOT;
            ctx.fillStyle = MAGMA.glow[Math.max(0, 2 - Math.floor(i * 3 / trail.length))];
            ctx.fillRect(Math.round(tx - size / 2), Math.round(ty - size / 2 + wobble), size, size);
        });
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(x, y + SIZE * DOT * .12 * low);
        ctx.scale(1 + .18 * low, 1 - .24 * low);
        const size = SIZE * DOT * .8;
        ctx.drawImage(BALLS[Math.floor(tick / 3) % SPINS], -size / 2, -size / 2, size, size);
        ctx.restore();
    }

    /** 땅에 닿을 때 부채꼴로 튀는 불똥과 납작한 빛 */
    function landing(ctx, age, x, floor) {
        const p = age / 16;
        ctx.save();
        ctx.globalAlpha = .7 * (1 - p);
        ctx.fillStyle = MAGMA.glow[2];
        ctx.fillRect(snap(x - 10 - age * 1.3), floor - DOT, snap(20 + age * 2.6), DOT);
        ctx.restore();
        for (let n = 0; n < 7; n++) {
            const angle = Math.PI * (.12 + .76 * n / 6), power = 26 + noise(n, 7.3) * 18;
            dotAt(ctx, x + Math.cos(angle) * power * p, floor - 3 - Math.max(0, Math.sin(angle) * power * p * 1.4 - 30 * p * p), MAGMA.glow[p < .35 ? 3 : p < .7 ? 2 : 1], p < .4 && n % 2 ? 2 : 1);
        }
    }

    const BOLT = { edge: '#e08a00', core: '#ffec5c', hot: '#ffffff' };
    /** (x0, y0)에서 (x1, y1)로 꺾이며 가는 번개 */
    function bolt(ctx, seed, x0, y0, x1, y1, bend) {
        const dots = [], length = Math.hypot(x1 - x0, y1 - y0), steps = Math.max(2, Math.ceil(length / DOT));
        const nx = -(y1 - y0) / length, ny = (x1 - x0) / length;
        for (let i = 0; i <= steps; i++) {
            const p = i / steps, at = p * 4, k = Math.floor(at), turn = n => n <= 0 || n >= 4 ? 0 : noise(seed + n, 5.3) * 2 - 1;
            const off = (turn(k) + (turn(k + 1) - turn(k)) * (at - k)) * bend;
            dots.push([x0 + (x1 - x0) * p + nx * off, y0 + (y1 - y0) * p + ny * off]);
        }
        for (const [x, y] of dots) dotAt(ctx, x, y, BOLT.edge, 2);
        dots.forEach(([x, y], i) => dotAt(ctx, x, y, i % 5 < 3 ? BOLT.hot : BOLT.core));
    }

    /** 번개를 두른 익룡. trail은 지나온 자리의 [x, y]로, 노란 잔상과 전기 꼬리가 됩니다 */
    function storm(ctx, tick, x, y, flip, tilt, trail) {
        const beat = Math.floor(tick / 4), way = flip ? -1 : 1;
        const bird = (bx, by, look) => {
            ctx.save();
            ctx.translate(bx, by);
            ctx.scale(way, 1);
            ctx.rotate(-tilt);
            Pterosaur.draw(ctx, tick, -24, -6, look);
            ctx.restore();
        };
        ctx.save();
        trail.forEach(([tx, ty], i) => {
            ctx.globalAlpha = [.34, .16][i];
            bird(tx, ty, 'ghost');
        });
        ctx.restore();
        glow(ctx, x, y, BOLT.core, 46 + (beat % 2) * 4, .3);
        if (trail.length) bolt(ctx, beat * 3, x + 20 * way, y, trail[trail.length - 1][0] + 22 * way, trail[trail.length - 1][1], 9);
        bird(x, y, 'storm');
        for (let n = 0; n < 3; n++) { // 몸을 타고 도는 짧은 번개
            const from = noise(beat, 3.1 + n) * Math.PI * 2, to = from + 1.1 + noise(beat, 8.7 + n);
            bolt(ctx, beat * 7 + n * 11, x + Math.cos(from) * 30, y + Math.sin(from) * 17, x + Math.cos(to) * 34, y + Math.sin(to) * 20, 5);
        }
    }

    /** 번쩍이며 나타났다가 흩어지는 먹구름 */
    function cloud(ctx, age, x, y) {
        const p = age / 44, grow = Math.min(1, age / 6), flash = age < 5 || (age > 9 && age < 13);
        ctx.save();
        ctx.globalAlpha = Math.min(1, (1 - p) * 1.8);
        for (const [grown, color] of [[DOT * 1.6, '#1c1840'], [0, flash ? '#fff2a0' : '#4b4a86']]) for (const [cx, cy, radius] of [[-22, 3, 13], [-4, -5, 17], [17, 0, 14], [31, 6, 9]]) {
            const size = radius * grow + grown;
            ctx.fillStyle = color;
            for (let row = -Math.floor(size / DOT); row <= size / DOT; row++) {
                const half = Math.sqrt(Math.max(0, size * size - row * row * DOT * DOT));
                ctx.fillRect(snap(x + cx * (1 + p * .5) - half), snap(y + cy + row * DOT), snap(half * 2), DOT + .3);
            }
        }
        ctx.restore();
        if (flash) for (const side of [-1, 1]) bolt(ctx, Math.floor(age / 3) + side, x + side * 8, y + 12, x + side * 22, y + 44, 8);
    }

    const ICE = { edge: '#2a63b8', dark: '#6cc4f5', base: '#b8ecff', shine: '#ffffff' };
    /** 하얗게 번쩍이며 서리꽃이 피고 눈가루가 내려앉습니다. 맞는 조각은 shards가 따로 그립니다 */
    function shatter(ctx, age, x, y) {
        ctx.save();
        if (age < 14) { // 서리꽃: 여섯 갈래와 곁가지
            const p = age / 14, far = 14 + 28 * Math.sqrt(p);
            glow(ctx, x, y, ICE.base, 26 + age * 3, .8 * (1 - p));
            ctx.globalAlpha = Math.min(1, 2 * (1 - p));
            for (const [color, size] of [[ICE.edge, 3], [ICE.shine, 1]]) for (let n = 0; n < 6; n++) {
                const angle = n / 6 * Math.PI * 2 + Math.PI / 6;
                for (let r = far * p; r <= far; r += DOT) dotAt(ctx, x + Math.cos(angle) * r, y + Math.sin(angle) * r, color, size);
                for (const side of [-1, 1]) for (let r = 0; r < 9; r += DOT) {
                    dotAt(ctx, x + Math.cos(angle) * far * .68 + Math.cos(angle + side) * r, y + Math.sin(angle) * far * .68 + Math.sin(angle + side) * r, color, size);
                }
            }
        }
        ctx.globalAlpha = Math.max(0, 1 - age / 34);
        for (let n = 0; n < 16; n++) { // 반짝이는 눈가루
            if ((Math.floor(age / 3) + n) % 4 === 0) continue;
            dotAt(ctx, x + (noise(n, 6.6) - .5) * (34 + age * 3.4), y - 10 + (noise(n, 1.7) - .5) * 52 + age * .6, n % 3 ? ICE.shine : ICE.base, n % 5 ? 1 : 2);
        }
        ctx.restore();
    }

    /** 앞으로 기운 결정들. 떨어지는 동안은 흔들리고, 땅에서는 서릿발을 남기며 미끄러집니다 */
    const SPIKES = [[2, 5, 4], [6, 9, 5], [11, 6, 4], [14, 8, 4]]; // [밑동의 칸, 높이(칸), 밑동의 너비(칸)]
    function shards(ctx, tick, x, bottom, w, h, flip, sliding) {
        const columns = Math.round(w / DOT), rows = Math.round(h / DOT), cells = new Map();
        const put = (cx, cy, color) => { if (cx >= 0 && cx < columns && cy >= 0 && cy < rows) cells.set(cy * 100 + cx, color); };
        for (const [left, high, wide] of SPIKES) for (let row = 0; row < high; row++) {
            const width = Math.max(1, Math.round(wide * (1 - row / high))), lean = left - Math.round(row * .35);
            for (let k = 0; k < width; k++) put(lean + k, row, k === 0 ? ICE.shine : k < width / 2 ? ICE.base : ICE.dark);
        }
        const glint = Math.floor(tick / 3) % 26; // 결정을 훑고 지나가는 빛
        ctx.save();
        ctx.translate(flip ? x + w : x, bottom - (sliding ? 0 : Math.round(noise(Math.floor(tick / 2), 3.3) * 2) * DOT / 2));
        if (flip) ctx.scale(-1, 1);
        const dot = (cx, cy, color, grow = 0) => {
            ctx.fillStyle = color;
            ctx.fillRect(cx * DOT - grow, -(cy + 1) * DOT - grow, DOT + .3 + grow * 2, DOT + .3 + grow * 2);
        };
        if (sliding) {
            ctx.globalAlpha = .5; // 지나온 자리의 서릿발
            for (let i = 0; i < 9; i++) dot(columns + i * 2, 0, i % 2 ? ICE.shine : ICE.base);
            ctx.globalAlpha = 1;
        }
        for (const key of cells.keys()) dot(key % 100, Math.floor(key / 100), ICE.edge, DOT);
        for (const [key, color] of cells) {
            const cx = key % 100, cy = Math.floor(key / 100);
            dot(cx, cy, cx + cy === glint ? ICE.shine : color);
        }
        if (sliding) for (let n = 0; n < 7; n++) { // 앞에서 튀는 얼음 가루
            const age = (tick / 13 + n / 7) % 1;
            dot(-1 - age * (2 + n % 3) + (n % 2 ? 0 : 8 + n * 2), age * 11 * (1 - age) * 1.6, n % 3 ? ICE.shine : ICE.base);
        }
        ctx.restore();
    }

    return { magma, landing, storm, cloud, puddle, pour, shatter, shards };
})();
