/**
 * 새 공격 체험판에서만 쓰는 그림. 그림 파일 없이 코드로 도트를 찍습니다. 좌표는 캔버스 좌표(아래로 갈수록 커짐)입니다.
 *
 *   TrialArt.puddle(ctx, tick, x, floor, w, h, flip)   흘러가는 독 웅덩이. floor = 바닥, flip = 오른쪽으로 흐름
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

    return { puddle, sparks };
})();
