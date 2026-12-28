/**
 * 공룡마다 다른 투사체 도트 애니메이션. 모양만 다르고 맞는 범위, 속도, 비용은 모두 같습니다.
 *   mort 불덩이(구르는 용암 바위)   doux 얼음 창   tard 번개 구슬   vita 독 방울
 *
 * 그림 파일 없이 코드로 도트를 찍습니다. 공룡과 같은 도트 크기(DOT)를 써서 한 게임의 그림처럼 보입니다.
 * 모든 프레임은 왼쪽으로 날아가는 모습이고, 오른쪽으로 날아갈 때는 flip을 씁니다.
 *
 *   Fireball.draw(ctx, tick, frontX, baseY, flip, char)   날아가는 투사체. frontX = 맨 앞, baseY = 맨 아래
 *   Fireball.launch(ctx, age, x, y, flip, char)           쏘는 순간의 불꽃. age = 쏜 뒤 지난 틱
 *   Fireball.burst(ctx, age, x, y, char)                  맞은 순간의 폭발. age = 맞은 뒤 지난 틱
 *   Fireball.NAMES[char]                                  투사체 이름
 *   Fireball.paint(canvas, char)                          멈춰 있는 미리보기. 캔버스 크기는 도트 수에 맞게 바뀝니다
 * char가 없거나 모르는 공룡이면 불덩이를 그립니다.
 * 좌표는 캔버스 좌표(아래로 갈수록 커짐)이고, 시간은 60Hz 틱입니다.
 */
const Fireball = (() => {
    'use strict';

    const DOT = 64 / 24; // 공룡 그림은 24칸을 64px로 그립니다
    const TAU = Math.PI * 2;
    const NAMES = { mort: '불덩이', doux: '얼음 창', tard: '번개 구슬', vita: '독 방울' };
    // glow는 바깥부터 안쪽 순서, chunk는 터질 때 튀는 조각의 [밝은 쪽, 어두운 쪽]
    const KINDS = {
        mort: { glow: ['#d8341a', '#f9771c', '#ffc02e', '#fff2b0'], edge: '#7c1a14', chunk: ['#8a5648', '#3a1d1c'] },
        doux: { glow: ['#2f7fd6', '#58b9f2', '#a5e6ff', '#ffffff'], edge: '#173a75', chunk: ['#e2f8ff', '#4a9fe0'] },
        tard: { glow: ['#f08a00', '#ffc400', '#ffec5c', '#ffffff'], edge: '#5a3500', chunk: ['#fff6a8', '#ffb300'] },
        vita: { glow: ['#7a2bb8', '#a644e0', '#cf7bff', '#e9ff7a'], edge: '#35104f', chunk: ['#d6ff4a', '#8a33c9'] }
    };
    const FIRE = KINDS.mort.glow;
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

    function shade(heat, glow = FIRE) {
        return heat > .74 ? glow[3] : heat > .46 ? glow[2] : heat > .22 ? glow[1] : heat > 0 ? glow[0] : null;
    }

    function fireFrame(frame) {
        const g = grid(W, H), phase = frame / FRAMES * TAU;
        for (let y = 0; y < H; y++) for (let x = CX; x < CX + TAIL; x++) {
            const dx = x - CX, dy = y - CY, t = dx / TAIL;
            const middle = Math.sin(dx * .6 - phase) * t * .9;
            const half = Math.min(2.4, HEAD * Math.pow(1 - t, .75) + Math.sin(dx * 1.15 - phase * 2) * .4 * (1 - t)); // 바위보다 두껍지 않게
            g.set(x, y, shade((1 - Math.abs(dy - middle) / Math.max(half, .1)) * (1.15 - t * .8)));
        }
        drawRock(g, phase);
        const canvas = bake(g, KINDS.mort.edge);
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

    /** 테두리 없이 떠다니는 조각을 얹습니다 */
    function bits(canvas, list) {
        const c = canvas.getContext('2d');
        for (const [x, y, color, w = 1, h = 1] of list) {
            c.fillStyle = color;
            c.fillRect(Math.round(x), Math.round(y), w, h);
        }
        return canvas;
    }

    /** 얼음 창: 곧고 뾰족한 결정. 빛줄기가 몸을 훑고 뒤로 서리가 떨어집니다. */
    function iceFrame(frame) {
        const g = grid(W, H), { glow, edge } = KINDS.doux;
        for (let dx = -2; dx < TAIL; dx++) {
            const half = dx < 1 ? dx + 2 : dx < 4 ? 2 : dx < 9 ? 1 : 0;
            for (let dy = -half; dy <= half; dy++) g.set(CX + dx, CY + dy, dy < 0 ? glow[2] : dy === 0 ? glow[3] : glow[1]);
        }
        for (const [dx, side] of [[5, -1], [10, 1]]) for (let i = 0; i < 3; i++) g.set(CX + dx + i, CY + side * (1 + (i >> 1)), side < 0 ? glow[2] : glow[0]); // 곁가지 결정
        const shine = frame * 2 - 1;
        for (let dy = -2; dy <= 2; dy++) if (g.get(CX + shine - dy, CY + dy)) g.set(CX + shine - dy, CY + dy, '#ffffff');
        return bits(bake(g, edge), [-3, 2, -1, 3].map((drift, i) => {
            const t = (frame / FRAMES + i / 4) % 1;
            return [CX + 9 + t * 15, CY + drift + t, t < .5 ? '#ffffff' : glow[2]];
        }));
    }

    /** 번개 구슬: 하얗게 타는 구슬 뒤로 번개 두 줄기가 매 장면 다르게 꺾입니다. */
    function boltFrame(frame) {
        const g = grid(W, H), { glow, edge } = KINDS.tard;
        for (const side of [-1, 1]) {
            let y = side;
            for (let dx = 2; dx < TAIL - (frame + side + 1) % 3 * 2; dx++) {
                const turn = Math.floor(dx / 3) + frame + (side > 0 ? 1 : 0);
                y = Math.max(-3, Math.min(3, y + (turn % 2 ? 1 : -1)));
                g.set(CX + dx, CY + y, dx < 7 ? glow[3] : glow[2]);
                if (dx < 9) g.set(CX + dx, CY + y + 1, glow[1]);
            }
        }
        for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) {
            const d = Math.hypot(x, y);
            if (d <= HEAD) g.set(CX + x, CY + y, d < 1.5 ? glow[3] : (x + y + frame) % 2 ? glow[1] : glow[2]);
        }
        const a = frame / FRAMES * TAU;
        return bits(bake(g, edge), [0, 2.1, 4.2].map(o => [CX + 1 + Math.cos(a + o) * 4.6 + 1, CY + Math.sin(a + o) * 4.6, glow[2]]));
    }

    /** 독 방울: 출렁이는 끈적한 덩어리가 방울을 흘리며 날아갑니다. */
    function poisonFrame(frame) {
        const g = grid(W, H), phase = frame / FRAMES * TAU, { glow, edge } = KINDS.vita;
        const blob = (cx, cy, rx, ry) => {
            for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) {
                const d = Math.hypot(x / rx, y / ry);
                if (d <= 1) g.set(cx + x, cy + y, x + y > rx * .6 ? glow[0] : x + y < -rx * .5 ? glow[2] : glow[1]);
            }
        };
        blob(CX + 14, CY - Math.sin(phase + 4), 1.1, 1.1);
        blob(CX + 9.5, CY - Math.sin(phase + 2) * .9, 1.7, 1.6);
        for (let dx = 1; dx < 9; dx++) g.set(CX + dx, CY + Math.sin(phase + dx * .5) * .8, glow[1]); // 끈적하게 이어진 줄
        blob(CX + 1, CY, 3.1 + .35 * Math.sin(phase), 2.6 - .35 * Math.sin(phase));
        g.set(CX, CY - 1, glow[3]);
        g.set(CX - 1, CY, glow[3]);
        g.set(CX + 2, CY + 1, glow[3]); // 연둣빛 거품
        return bits(bake(g, edge), [3, 10, 15].map((x, i) => {
            const t = (frame / FRAMES + i / 3) % 1;
            return [CX + x + t * 5, CY + 2 + t * 4, t < .6 ? '#d6ff4a' : glow[1]];
        }));
    }

    function burstFrame(frame, { glow, edge, chunk: pieces }) {
        const n = BURST_SIZE, mid = (n - 1) / 2, g = grid(n, n), t = frame / 7, spikes = 7;
        const reach = 4 + 8 * (1 - Math.pow(1 - t, 2.2));
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
            const dx = x - mid, dy = y - mid, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
            const rim = reach * (.76 + .14 * Math.cos(a * spikes + .6) + .1 * Math.sin(a * 3 + 1)); // 꽃처럼 고르지 않게
            const hole = t < .3 ? -1 : reach * (t - .3) * 1.5; // 가운데부터 비면서 사라집니다
            if (d > rim || d < hole) continue;
            // 뒤로 갈수록 덩어리가 끊어집니다
            if (t > .4 && Math.cos(a * spikes + .6) + .7 * Math.sin(a * 2 + d * .35) < (t - .4) * 2.6 - .7) continue;
            const color = shade(1.15 - d / rim - t * .55 + (d > hole + 2 ? .12 : 0), glow);
            g.set(x, y, color || glow[0]);
        }
        if (frame > 1) for (let i = 0; i < 6; i++) { // 튀는 바위 조각. 처음에는 불꽃을 가려서 그리지 않습니다
            const a = i / 6 * TAU + .4, r = 2.5 + t * 11;
            const px = mid + Math.cos(a) * r, py = mid + Math.sin(a) * r + t * t * 4;
            const chunk = t < .7 ? [[0, 0], [1, 0], [0, 1], [1, 1]] : [[0, 0]];
            for (const [x, y] of chunk) g.set(px + x, py + y, pieces[x + y ? 1 : 0]);
        }
        return bake(g, t < .95 ? edge : null);
    }

    function launchFrame(frame, { glow, edge }) {
        const g = grid(LAUNCH_SIZE, LAUNCH_SIZE), reach = [2.5, 4.5, 4, 2.5][frame];
        for (let y = 0; y < LAUNCH_SIZE; y++) for (let x = 0; x < LAUNCH_SIZE; x++) {
            const dx = x - 8, dy = y - 8, a = Math.atan2(dy, dx), d = Math.hypot(dx, dy);
            const rim = reach * (.62 + .38 * Math.cos(a * 5 + Math.PI)); // 왼쪽(날아가는 쪽)이 뾰족한 별
            if (d <= rim && (frame < 2 || d > frame)) g.set(x, y, shade(1.1 - d / rim, glow) || glow[1]);
        }
        return bake(g, edge);
    }

    function lazy(make) {
        const frames = [];
        return i => frames[i] || (frames[i] = make(i));
    }
    const FLYING = { mort: fireFrame, doux: iceFrame, tard: boltFrame, vita: poisonFrame };
    const art = {};
    for (const kind in KINDS) {
        art[kind] = {
            flying: lazy(FLYING[kind]),
            launching: lazy(frame => launchFrame(frame, KINDS[kind])),
            bursting: lazy(frame => burstFrame(frame, KINDS[kind]))
        };
    }
    const artOf = char => art[char] || art.mort;

    function stamp(ctx, image, x, y, flip) {
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(x, y);
        ctx.scale(flip ? -DOT : DOT, DOT);
        ctx.drawImage(image, 0, 0);
        ctx.restore();
    }

    function draw(ctx, tick, frontX, baseY, flip, char) {
        const image = artOf(char).flying(Math.floor(tick / TICKS_PER_FRAME) % FRAMES);
        stamp(ctx, image, frontX + (flip ? FRONT : -FRONT) * DOT, baseY - FLOOR * DOT, flip);
    }

    function launch(ctx, age, x, y, flip, char) {
        if (age < 0 || age >= LAUNCH_TICKS) return;
        const half = LAUNCH_SIZE / 2 * DOT;
        stamp(ctx, artOf(char).launching(Math.floor(age / 4)), x + (flip ? half : -half), y - half, flip);
    }

    function burst(ctx, age, x, y, char) {
        if (age < 0 || age >= BURST_TICKS) return;
        const half = BURST_SIZE / 2 * DOT;
        stamp(ctx, artOf(char).bursting(Math.floor(age / 4)), x - half, y - half, false);
    }

    /** 멈춰 있는 미리보기. 꼬리까지 딱 맞게 자릅니다 */
    function paint(canvas, char) {
        canvas.width = TAIL + 5;
        canvas.height = 9;
        canvas.getContext('2d').drawImage(artOf(char).flying(0), -FRONT, 1 - (CY - 3));
    }

    return { NAMES, BURST_TICKS, draw, launch, burst, paint };
})();
