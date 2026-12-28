/**
 * 불덩이 도트 애니메이션: 혜성처럼 긴 불꽃 꼬리를 끌며 구르는 용암 바위
 *
 * 그림 파일 없이 코드로 도트를 찍습니다. 공룡과 같은 도트 크기(DOT)를 써서 한 게임의 그림처럼 보입니다.
 * 모든 프레임은 왼쪽으로 날아가는 모습이고, 오른쪽으로 날아갈 때는 flip을 씁니다.
 *
 *   Fireball.draw(ctx, tick, frontX, baseY, flip)   날아가는 불덩이. frontX = 맨 앞, baseY = 맨 아래
 *   Fireball.launch(ctx, age, x, y, flip)           쏘는 순간의 불꽃. age = 쏜 뒤 지난 틱
 *   Fireball.burst(ctx, age, x, y)                  맞은 순간의 폭발. age = 맞은 뒤 지난 틱
 * 좌표는 캔버스 좌표(아래로 갈수록 커짐)이고, 시간은 60Hz 틱입니다.
 */
const Fireball = (() => {
    'use strict';

    const DOT = 64 / 24; // 공룡 그림은 24칸을 64px로 그립니다
    const TAU = Math.PI * 2;
    const FIRE = ['#d8341a', '#f9771c', '#ffc02e', '#fff2b0']; // 바깥부터 안쪽 순서
    const EDGE = '#7c1a14';
    const ROCK = { light: '#8a5648', base: '#5a3029', dark: '#3a1d1c' };

    // 보이는 크기를 맞는 범위(48 x 12)와 비슷하게 유지합니다. 바꾸면 GameRules의 FIRE_W, FIRE_H와 비교해 주세요.
    // 날아가는 프레임: 칸 수, 머리 중심과 반지름, 꼬리 길이
    const W = 40, H = 19, CX = 7, CY = 11, HEAD = 2.5, TAIL = 16;
    const FRONT = 4, FLOOR = 15; // 테두리를 포함한 맨 앞 칸과 맨 아래 줄
    const FRAMES = 8, TICKS_PER_FRAME = 5;
    const LAUNCH_TICKS = 16, LAUNCH_SIZE = 17;
    const BURST_TICKS = 32, BURST_SIZE = 37;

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

    function flyingFrame(frame) {
        const g = grid(W, H), phase = frame / FRAMES * TAU;
        for (let y = 0; y < H; y++) for (let x = CX; x < CX + TAIL; x++) {
            const dx = x - CX, dy = y - CY, t = dx / TAIL;
            const middle = Math.sin(dx * .6 - phase) * t * .9;
            const half = Math.min(2.4, HEAD * Math.pow(1 - t, .75) + Math.sin(dx * 1.15 - phase * 2) * .4 * (1 - t)); // 바위보다 두껍지 않게
            g.set(x, y, shade((1 - Math.abs(dy - middle) / Math.max(half, .1)) * (1.15 - t * .8)));
        }
        drawRock(g, phase);
        const canvas = bake(g, EDGE);
        const c = canvas.getContext('2d');
        // 꼬리 뒤로 떨어져 나가는 불똥
        [-2, 2, -1].forEach((drift, i) => {
            const t = (frame / FRAMES + i / 3) % 1;
            c.fillStyle = t < .5 ? FIRE[1] : FIRE[0];
            c.fillRect(Math.round(CX + TAIL * .72 + t * 7), Math.round(CY + drift * (.6 + t * .5)), 1, 1);
        });
        return canvas;
    }

    /** 구르는 바위: 달아오른 금만 돌고, 빛은 항상 왼쪽 위에서 옵니다. */
    function drawRock(g, phase) {
        const cos = Math.cos(phase), sin = Math.sin(phase);
        for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) {
            const d = Math.hypot(x, y);
            if (d > HEAD) continue;
            const u = x * cos - y * sin, v = x * sin + y * cos;
            const crack = Math.abs(u - .3);
            const color = crack < .55 ? (d < 1.2 ? FIRE[2] : FIRE[1])
                : x + y < -1 ? ROCK.light : x + y > 1 ? ROCK.dark : ROCK.base;
            g.set(CX + x, CY + y, color);
        }
    }

    function burstFrame(frame) {
        const n = BURST_SIZE, mid = (n - 1) / 2, g = grid(n, n), t = frame / 7, spikes = 7;
        const reach = 4 + 8 * (1 - Math.pow(1 - t, 2.2));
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
        if (frame > 1) for (let i = 0; i < 6; i++) { // 튀는 바위 조각. 처음에는 불꽃을 가려서 그리지 않습니다
            const a = i / 6 * TAU + .4, r = 2.5 + t * 11;
            const px = mid + Math.cos(a) * r, py = mid + Math.sin(a) * r + t * t * 4;
            const chunk = t < .7 ? [[0, 0], [1, 0], [0, 1], [1, 1]] : [[0, 0]];
            for (const [x, y] of chunk) g.set(px + x, py + y, x + y ? ROCK.dark : ROCK.light);
        }
        return bake(g, t < .95 ? EDGE : null);
    }

    function launchFrame(frame) {
        const g = grid(LAUNCH_SIZE, LAUNCH_SIZE), reach = [2.5, 4.5, 4, 2.5][frame];
        for (let y = 0; y < LAUNCH_SIZE; y++) for (let x = 0; x < LAUNCH_SIZE; x++) {
            const dx = x - 8, dy = y - 8, a = Math.atan2(dy, dx), d = Math.hypot(dx, dy);
            const rim = reach * (.62 + .38 * Math.cos(a * 5 + Math.PI)); // 왼쪽(날아가는 쪽)이 뾰족한 별
            if (d <= rim && (frame < 2 || d > frame)) g.set(x, y, shade(1.1 - d / rim) || FIRE[1]);
        }
        return bake(g, EDGE);
    }

    function lazy(make) {
        const frames = [];
        return i => frames[i] || (frames[i] = make(i));
    }
    const flying = lazy(flyingFrame), launching = lazy(launchFrame), bursting = lazy(burstFrame);

    function stamp(ctx, image, x, y, flip) {
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(x, y);
        ctx.scale(flip ? -DOT : DOT, DOT);
        ctx.drawImage(image, 0, 0);
        ctx.restore();
    }

    function draw(ctx, tick, frontX, baseY, flip) {
        const image = flying(Math.floor(tick / TICKS_PER_FRAME) % FRAMES);
        stamp(ctx, image, frontX + (flip ? FRONT : -FRONT) * DOT, baseY - FLOOR * DOT, flip);
    }

    function launch(ctx, age, x, y, flip) {
        if (age < 0 || age >= LAUNCH_TICKS) return;
        const half = LAUNCH_SIZE / 2 * DOT;
        stamp(ctx, launching(Math.floor(age / 4)), x + (flip ? half : -half), y - half, flip);
    }

    function burst(ctx, age, x, y) {
        if (age < 0 || age >= BURST_TICKS) return;
        const half = BURST_SIZE / 2 * DOT;
        stamp(ctx, bursting(Math.floor(age / 4)), x - half, y - half, false);
    }

    return { BURST_TICKS, draw, launch, burst };
})();
