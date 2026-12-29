/**
 * 새 공격 체험판에서만 쓰는 그림. 그림 파일 없이 코드로 도트를 찍습니다. 좌표는 캔버스 좌표(아래로 갈수록 커짐)입니다.
 *
 *   TrialArt.puddle(ctx, tick, x, floor, w, h, flip)   흘러가는 독 웅덩이. floor = 바닥, flip = 오른쪽으로 흐름
 *   TrialArt.magma(ctx, tick, x, y, trail, low)        빙글빙글 도는 마그마 공. (x, y)는 공의 가운데,
 *       trail = 지나온 자리 [[x, y], ...](가까운 것부터), low = 땅에 닿은 만큼(0~1) 납작해집니다
 *   TrialArt.sparks(ctx, tick, x, y)                   번개 익룡 둘레의 전기. (x, y)는 익룡의 가운데
 */
const TrialArt = (() => {
    'use strict';

    const DOT = 64 / 24;
    const POISON = { edge: '#35104f', dark: '#7a2bb8', base: '#a644e0', light: '#cf7bff', shine: '#e9ff7a' };
    const noise = (i, n) => { const v = Math.sin((i + 1) * n) * 43758.5; return v - Math.floor(v); };

    function puddle(ctx, tick, x, floor, w, h, flip) {
        const columns = Math.floor(w / DOT), rows = Math.round(h / DOT);
        ctx.save();
        ctx.translate(flip ? x + w : x, floor);
        if (flip) ctx.scale(-1, 1);
        const dot = (i, row, color, wide = 1, high = 1) => { // row는 바닥에서 센 줄
            ctx.fillStyle = color;
            ctx.fillRect(i * DOT, -(row + high) * DOT, wide * DOT + .3, high * DOT + .3);
        };
        for (let i = 0; i < columns; i++) {
            const end = Math.min(i, columns - 1 - i); // 양 끝은 둥글게
            const wave = Math.sin(i * .42 + tick * .12) + Math.sin(i * .19 - tick * .07);
            const top = Math.min(rows - 1, end + 1, rows - 2 + (wave > .5 ? 1 : 0));
            dot(i, 0, POISON.dark, 1, Math.max(1, top));
            if (top > 2) dot(i, 2, POISON.base, 1, top - 2);
            dot(i, top - 1, (i + Math.floor(tick / 6)) % 11 < 3 ? POISON.shine : POISON.light);
            dot(i, top, POISON.edge);
        }
        for (let i = 0; i * 9 + 6 < columns; i++) { // 부풀었다 터지는 거품
            const age = (tick / 40 + noise(i, 12.9)) % 1, at = i * 9 + 3 + Math.floor(noise(i, 78.2) * 5);
            if (age < .75) {
                const size = age < .3 ? 1 : 2;
                dot(at, rows - 1, POISON.edge, size + 2, size + 1);
                dot(at + 1, rows - 1, POISON.light, size, size);
                dot(at + 1, rows - 2 + size, POISON.shine);
            } else {
                const up = (age - .75) * 14;
                dot(at - 1, rows + up, POISON.shine);
                dot(at + 3, rows + up * .7, POISON.light);
            }
        }
        ctx.restore();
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

    function sparks(ctx, tick, x, y) {
        const beat = Math.floor(tick / 4);
        for (let n = 0; n < 4; n++) { // 매 장면 다르게 꺾이는 짧은 번개
            const angle = n / 4 * Math.PI * 2 + noise(beat, 3.7 + n) * 1.4, dots = [];
            let px = Math.cos(angle) * 20, py = Math.sin(angle) * 13;
            for (let i = 0; i < 6; i++) {
                const side = noise(beat * 7 + i, 5.3 + n) < .5 ? -1 : 1;
                dots.push([Math.round((x + px) / DOT) * DOT, Math.round((y + py) / DOT) * DOT]);
                px += Math.cos(angle) * DOT + (i % 2 ? 0 : side * DOT);
                py += Math.sin(angle) * DOT + (i % 2 ? side * DOT : 0);
            }
            ctx.fillStyle = '#f08a00';
            for (const [cx, cy] of dots) ctx.fillRect(cx - DOT / 2, cy - DOT / 2, DOT * 2, DOT * 2);
            dots.forEach(([cx, cy], i) => {
                ctx.fillStyle = i < 3 ? '#ffffff' : '#ffec5c';
                ctx.fillRect(cx, cy, DOT, DOT);
            });
        }
    }

    return { puddle, magma, sparks };
})();
