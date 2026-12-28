/**
 * 불덩이 도트 애니메이션
 *
 * 그림 파일 없이 코드로 도트를 찍습니다. 공룡과 같은 도트 크기(DOT)를 써서 한 게임의 그림처럼 보입니다.
 * 모든 프레임은 왼쪽으로 날아가는 모습이고, 오른쪽으로 날아갈 때는 flip을 씁니다.
 *
 *   Fireball.draw(ctx, style, tick, frontX, baseY, flip)   날아가는 불덩이. frontX = 맨 앞, baseY = 맨 아래
 *   Fireball.launch(ctx, style, age, x, y, flip)           쏘는 순간의 불꽃. age = 쏜 뒤 지난 틱
 *   Fireball.burst(ctx, style, age, x, y)                  맞은 순간의 폭발. age = 맞은 뒤 지난 틱
 * 좌표는 캔버스 좌표(아래로 갈수록 커짐)이고, 시간은 60Hz 틱입니다.
 */
(function (root) {
    'use strict';

    const DOT = 64 / 24; // 공룡 그림은 24칸을 64px로 그립니다
    const W = 40, H = 19, CX = 7, CY = 11; // 프레임 크기와 머리 중심
    const FRAMES = 8, TICKS_PER_FRAME = 5;
    const LAUNCH_TICKS = 16, BURST_TICKS = 32, BURST_SIZE = 37;

    // 바깥부터 안쪽 순서
    const FIRE = ['#d8341a', '#f9771c', '#ffc02e', '#fff2b0'];
    const EDGE = '#7c1a14';
    const STYLES = {
        round: { head: 4.6, tail: 15, sway: 1.1, lift: .16, embers: 3 },
        comet: { head: 3.7, tail: 27, sway: .7, lift: 0, embers: 5 },
        magma: { head: 4.9, tail: 12, sway: 1, lift: .22, embers: 0 }
    };
    const FLOOR = { round: CY + 6, comet: CY + 5, magma: CY + 6 }; // 테두리를 포함한 맨 아래 줄

    const cache = new Map();
    const TAU = Math.PI * 2;

    function grid(w, h) {
        const cells = new Array(w * h).fill(null);
        return {
            w, h, cells,
            set(x, y, color) {
                x = Math.round(x); y = Math.round(y);
                if (x >= 0 && y >= 0 && x < w && y < h) cells[y * w + x] = color;
            },
            get(x, y) { return x >= 0 && y >= 0 && x < w && y < h ? cells[y * w + x] : null; }
        };
    }

    /** 색칠된 도트 둘레에 한 칸짜리 테두리를 두르고 캔버스로 굽습니다. */
    function bake(g, edge) {
        const canvas = document.createElement('canvas');
        canvas.width = g.w; canvas.height = g.h;
        const c = canvas.getContext('2d');
        for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
            const color = g.get(x, y)
                || (edge && (g.get(x - 1, y) || g.get(x + 1, y) || g.get(x, y - 1) || g.get(x, y + 1)) ? edge : null);
            if (!color) continue;
            c.fillStyle = color;
            c.fillRect(x, y, 1, 1);
        }
        return canvas;
    }

    function shade(heat) {
        return heat > .74 ? FIRE[3] : heat > .46 ? FIRE[2] : heat > .22 ? FIRE[1] : heat > 0 ? FIRE[0] : null;
    }

    function flyingFrame(style, frame) {
        const s = STYLES[style], g = grid(W, H), phase = frame / FRAMES * TAU;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            const dx = x - CX, dy = y - CY;
            let heat = 1.12 - Math.hypot(dx, dy) / s.head * 1.1;
            if (dx > 0 && dx < s.tail) {
                const t = dx / s.tail;
                const middle = -dx * s.lift + Math.sin(dx * .6 - phase) * s.sway * t * 1.6;
                const half = s.head * Math.pow(1 - t, .75) + Math.sin(dx * 1.15 - phase * 2) * .7 * (1 - t);
                heat = Math.max(heat, (1 - Math.abs(dy - middle) / Math.max(half, .1)) * (1.05 - t * .8));
            }
            const color = shade(heat);
            if (color) g.set(x, y, color);
        }
        if (style === 'magma') rock(g, s.head, phase);
        const canvas = bake(g, EDGE);
        const c = canvas.getContext('2d');
        // 꼬리 뒤로 떨어져 나가는 불똥(용암은 연기)
        for (let i = 0; i < s.embers; i++) {
            const t = (frame / FRAMES + i / s.embers) % 1;
            c.fillStyle = t < .5 ? FIRE[1] : FIRE[0];
            const size = t < .45 && i % 2 === 0 ? 2 : 1;
            c.fillRect(Math.round(CX + s.tail * .72 + t * 9), Math.round(CY - s.tail * .72 * s.lift + [-3, 3, -1, 2, -4][i] * (.6 + t * .5) - t * s.lift * 8), size, size);
        }
        if (style === 'magma') for (let i = 0; i < 3; i++) {
            const t = (frame / FRAMES + i / 3) % 1, r = 2 - t * 1.6;
            const px = CX + 11 + t * 13, py = CY - 3 - t * 5;
            c.fillStyle = t < .5 ? '#6b5a55' : '#94857f';
            for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) {
                if (Math.hypot(x, y) <= r) c.fillRect(Math.round(px + x), Math.round(py + y), 1, 1);
            }
        }
        return canvas;
    }

    /** 구르는 용암 바위: 금이 간 무늬만 돌고, 빛은 항상 왼쪽 위에서 옵니다. */
    function rock(g, radius, phase) {
        const cos = Math.cos(phase), sin = Math.sin(phase);
        for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) {
            const d = Math.hypot(x, y);
            if (d > radius) continue;
            const u = x * cos - y * sin, v = x * sin + y * cos; // 왼쪽으로 구르므로 반시계 방향
            const crack = Math.min(Math.abs(u - .4), Math.abs(v + u * .5 - 1.2));
            let color = x + y < -4 ? '#8a5648' : x + y > 3 ? '#3a1d1c' : '#5a3029';
            if (crack < .55) color = d < radius * .6 ? FIRE[2] : FIRE[1];
            g.set(CX + x, CY + y, color);
        }
    }

    function burstFrame(style, frame) {
        const n = BURST_SIZE, mid = (n - 1) / 2, g = grid(n, n), t = frame / 7, spikes = style === 'comet' ? 6 : 7;
        const reach = 5 + 10 * (1 - Math.pow(1 - t, 2.2));
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
            const dx = x - mid, dy = y - mid, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
            const rim = reach * (.76 + .14 * Math.cos(a * spikes + .6) + .1 * Math.sin(a * 3 + 1)); // 꽃처럼 고르지 않게
            const hole = t < .3 ? -1 : reach * (t - .3) * 1.5; // 가운데부터 비면서 사라집니다
            if (d > rim || d < hole) continue;
            // 뒤로 갈수록 덩어리가 끊어집니다
            if (t > .4 && Math.cos(a * spikes + .6) + .7 * Math.sin(a * 2 + d * .35) < (t - .4) * 2.6 - .7) continue;
            const color = shade(1.15 - d / rim - t * .55 + (d > hole + 2 ? .12 : 0));
            g.set(x, y, color || FIRE[0]);
        }
        if (style === 'magma') for (let i = 0; i < 6; i++) { // 바위 조각
            const a = i / 6 * TAU + .4, r = 3 + t * 13;
            const px = mid + Math.cos(a) * r, py = mid + Math.sin(a) * r + t * t * 4;
            for (const [x, y] of t < .7 ? [[0, 0], [1, 0], [0, 1], [1, 1]] : [[0, 0]]) g.set(px + x, py + y, x + y ? '#3a1d1c' : '#8a5648');
        }
        return bake(g, t < .95 ? EDGE : null);
    }

    function launchFrame(style, frame) {
        const g = grid(17, 17), reach = [3, 5.5, 5, 3][frame];
        for (let y = 0; y < 17; y++) for (let x = 0; x < 17; x++) {
            const dx = x - 8, dy = y - 8, a = Math.atan2(dy, dx), d = Math.hypot(dx, dy);
            const rim = reach * (.62 + .38 * Math.cos(a * 5 + Math.PI)); // 왼쪽(날아가는 쪽)이 뾰족한 별
            if (d <= rim && (frame < 2 || d > frame)) g.set(x, y, shade(1.1 - d / rim) || FIRE[1]);
        }
        return bake(g, EDGE);
    }

    function cached(kind, style, frame, make) {
        const key = kind + style + frame;
        if (!cache.has(key)) cache.set(key, make(style, frame));
        return cache.get(key);
    }

    function stamp(ctx, image, x, y, flip) {
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(x, y);
        ctx.scale(flip ? -DOT : DOT, DOT);
        ctx.drawImage(image, 0, 0);
        ctx.restore();
    }

    function draw(ctx, style, tick, frontX, baseY, flip) {
        const frame = Math.floor(tick / TICKS_PER_FRAME) % FRAMES;
        const front = CX - Math.floor(STYLES[style].head) - 1;
        stamp(ctx, cached('fly', style, frame, flyingFrame), frontX + (flip ? front : -front) * DOT, baseY - FLOOR[style] * DOT, flip);
    }

    function launch(ctx, style, age, x, y, flip) {
        if (age < 0 || age >= LAUNCH_TICKS) return;
        const half = 8.5 * DOT;
        stamp(ctx, cached('launch', style, Math.floor(age / 4), launchFrame), x + (flip ? half : -half), y - half, flip);
    }

    function burst(ctx, style, age, x, y) {
        if (age < 0 || age >= BURST_TICKS) return;
        const half = BURST_SIZE / 2 * DOT;
        stamp(ctx, cached('burst', style, Math.floor(age / 4), burstFrame), x - half, y - half, false);
    }

    root.Fireball = { DOT, STYLES: Object.keys(STYLES), LAUNCH_TICKS, BURST_TICKS, draw, launch, burst };
})(typeof self !== 'undefined' ? self : this);
