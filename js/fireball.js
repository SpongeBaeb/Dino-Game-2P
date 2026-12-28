/**
 * 공룡마다 다른 불덩이 도트 애니메이션: 구르는 용암, 얼음 혜성, 번개, 독
 *
 * 그림 파일 없이 코드로 도트를 찍습니다. 공룡과 같은 도트 크기(DOT)를 써서 한 게임의 그림처럼 보입니다.
 * 모든 프레임은 왼쪽으로 날아가는 모습이고, 오른쪽으로 날아갈 때는 flip을 씁니다.
 * 넷 다 맨 앞, 맨 아래, 길이가 같습니다. 판정(48 x 12)과 속도도 같으니 모습 때문에 유불리가 생기지 않게 지켜 주세요.
 * char는 쏘는 공룡입니다: 'mort' | 'doux' | 'tard' | 'vita'
 *
 *   Fireball.NAMES[char]                                  불덩이 이름
 *   Fireball.draw(ctx, char, tick, frontX, baseY, flip)   날아가는 불덩이. frontX = 맨 앞, baseY = 맨 아래
 *   Fireball.launch(ctx, char, age, x, y, flip)           쏘는 순간의 불꽃. age = 쏜 뒤 지난 틱
 *   Fireball.burst(ctx, char, age, x, y)                  맞은 순간의 폭발. age = 맞은 뒤 지난 틱
 *   Fireball.paint(canvas, char)                          멈춰 있는 미리보기. 캔버스 크기는 도트 수에 맞게 바뀝니다
 * 좌표는 캔버스 좌표(아래로 갈수록 커짐)이고, 시간은 60Hz 틱입니다.
 */
const Fireball = (() => {
    'use strict';

    const DOT = 64 / 24; // 공룡 그림은 24칸을 64px로 그립니다
    const TAU = Math.PI * 2;
    const NAMES = { mort: '용암 불', doux: '얼음 불', tard: '번개', vita: '독 불' };

    /**
     * heat: 불꽃 색. 바깥부터 안쪽 순서. chunk: 맞았을 때 튀는 조각의 [밝은 색, 어두운 색]
     * spikes: 폭발의 뾰족한 갈래 수. round: 폭발이 둥근 정도(1이면 동그라미)
     */
    const KINDS = {
        mort: { heat: ['#d8341a', '#f9771c', '#ffc02e', '#fff2b0'], edge: '#7c1a14', chunk: ['#8a5648', '#3a1d1c'], spikes: 7, round: 0, head: rock, tail: flame },
        doux: { heat: ['#2f7fd6', '#58b8f2', '#b4ecff', '#ffffff'], edge: '#16305c', chunk: ['#d4f6ff', '#2a6bb4'], spikes: 6, round: 0, head: crystal, tail: frost },
        tard: { heat: ['#f08a12', '#ffc21f', '#ffe968', '#ffffff'], edge: '#5c2c10', chunk: ['#ffe968', '#f08a12'], spikes: 9, round: 0, head: spark, tail: lightning },
        vita: { heat: ['#7a2bb8', '#b04be6', '#dc8cff', '#eaff8a'], edge: '#2f0f4a', chunk: ['#c6f04a', '#7a2bb8'], spikes: 5, round: .6, head: goo, tail: drips }
    };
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

    function shade({ heat }, hot) {
        return hot > .74 ? heat[3] : hot > .46 ? heat[2] : hot > .22 ? heat[1] : hot > 0 ? heat[0] : null;
    }

    function flyingFrame(kind, frame) {
        const g = grid(W, H), phase = frame / FRAMES * TAU;
        kind.tail(g, kind, phase, frame);
        kind.head(g, kind, phase, frame);
        const canvas = bake(g, kind.edge);
        const c = canvas.getContext('2d');
        // 꼬리 뒤로 떨어져 나가는 조각
        [-2, 2, -1].forEach((drift, i) => {
            const t = (frame / FRAMES + i / 3) % 1;
            c.fillStyle = t < .5 ? kind.heat[1] : kind.heat[0];
            c.fillRect(Math.round(CX + TAIL * .72 + t * 7), Math.round(CY + drift * (.6 + t * .5)), 1, 1);
        });
        return canvas;
    }

    /** 꼬리의 바탕: 뒤로 갈수록 가늘어지는 띠. half(dx, t)는 dx칸 뒤의 두께 절반, middle(dx, t)은 가운데 높이 */
    function streak(g, kind, middle, half) {
        for (let y = 0; y < H; y++) for (let x = CX; x < CX + TAIL; x++) {
            const dx = x - CX, t = dx / TAIL;
            const thick = Math.max(Math.min(2.4, half(dx, t)), .1); // 머리보다 두껍지 않게
            g.set(x, y, shade(kind, (1 - Math.abs(y - CY - middle(dx, t)) / thick) * (1.15 - t * .8)));
        }
    }

    // ---- 모르트: 불꽃 꼬리를 끌며 구르는 용암 바위 ----
    function flame(g, kind, phase) {
        streak(g, kind, (dx, t) => Math.sin(dx * .6 - phase) * t * .9,
            (dx, t) => HEAD * Math.pow(1 - t, .75) + Math.sin(dx * 1.15 - phase * 2) * .4 * (1 - t));
    }

    /** 달아오른 금만 돌고, 빛은 항상 왼쪽 위에서 옵니다. */
    function rock(g, kind, phase) {
        const cos = Math.cos(phase), sin = Math.sin(phase);
        for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) {
            const d = Math.hypot(x, y);
            if (d > HEAD) continue;
            const u = x * cos - y * sin;
            const color = Math.abs(u - .3) < .55 ? (d < 1.2 ? kind.heat[2] : kind.heat[1])
                : x + y < -1 ? ROCK.light : x + y > 1 ? ROCK.dark : ROCK.base;
            g.set(CX + x, CY + y, color);
        }
    }

    // ---- 두: 눈보라를 끄는 얼음 결정 ----
    function frost(g, kind, phase) {
        // 곧게 뻗은 세 갈래 서릿발
        streak(g, kind, () => 0, (dx, t) => (2.3 - t * 2) + (dx % 3 === 0 ? .5 : 0));
        for (const [row, from, to] of [[-2, 1, 9], [2, 2, 11]]) for (let dx = from; dx < to; dx++) {
            const lit = (dx * 2 + Math.round(phase / TAU * FRAMES)) % 8 < 2;
            g.set(CX + dx, CY + row, kind.heat[lit ? 3 : dx < to - 3 ? 1 : 0]);
        }
    }

    const CRYSTAL = ['..w..', '.wwl.', 'wwlls', '.lsd.', '..d..'];
    function crystal(g, kind, phase, frame) {
        const colors = { w: '#ffffff', l: '#d4f6ff', s: '#8fdcfb', d: '#2f7fd6' };
        CRYSTAL.forEach((row, y) => [...row].forEach((key, x) => { if (key !== '.') g.set(CX - 2 + x, CY - 2 + y, colors[key]); }));
        const glint = [[-1, 0], [0, -1], [0, 0], [1, 0]][frame >> 1]; // 구르지 않고 반짝임만 흐릅니다
        g.set(CX + glint[0], CY + glint[1], '#ffffff');
        g.set(CX - glint[0], CY + 1, '#58b8f2');
    }

    // ---- 타르: 지그재그 번개 ----
    function lightning(g, kind, phase, frame) {
        const zig = dx => { // 네 칸마다 꺾이고, 두 프레임마다 모양이 바뀝니다
            const at = dx + (frame >> 1) * 2, side = at % 8;
            return (side < 4 ? side : 8 - side) - 2;
        };
        for (let dx = 0; dx < TAIL; dx++) {
            const y = Math.round(zig(dx) * (dx < 2 ? .5 : 1)), end = dx > TAIL - 5;
            const inner = y > 0 ? y - 1 : y + 1; // 다른 불덩이보다 위아래로 튀어나오지 않게 안쪽으로만 두껍게 합니다
            g.set(CX + dx, CY + inner, kind.heat[end ? 0 : dx < 7 ? 2 : 1]);
            g.set(CX + dx, CY + y, kind.heat[end ? 1 : 3]);
        }
    }

    function spark(g, kind, phase, frame) {
        for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) {
            const d = Math.abs(x) + Math.abs(y);
            const ray = frame % 4 < 2 ? x === 0 || y === 0 : Math.abs(x) === Math.abs(y);
            if (d < 3 || ray) g.set(CX + x, CY + y, kind.heat[d < 2 ? 3 : d < 3 ? 2 : 1]);
        }
        g.set(CX - 2, CY, kind.heat[2]); // 맨 앞은 어느 프레임에나 있습니다
    }

    // ---- 비타: 출렁이는 독 방울 ----
    function drips(g, kind, phase) {
        streak(g, kind, (dx, t) => Math.sin(dx * .5 - phase) * t * 1.2,
            (dx, t) => 2.1 * (1 - t) + .9 * Math.sin(dx * .9 - phase) * (1 - t * .4));
        // 뒤에 따라오는 동그란 방울
        const bob = Math.round(Math.sin(phase));
        for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) g.set(CX + 12 + x, CY - 1 + bob + y, kind.heat[x + y ? 1 : 2]);
    }

    function goo(g, kind, phase, frame) {
        for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) {
            if (Math.hypot(x, y) > HEAD) continue;
            g.set(CX + x, CY + y, x + y < -1 ? kind.heat[2] : x + y > 1 ? kind.heat[0] : kind.heat[1]);
        }
        const rise = 1 - (frame >> 1); // 속에서 떠오르는 거품
        g.set(CX, CY + rise, '#c6f04a');
        g.set(CX + 1, CY - rise, '#eaff8a');
        g.set(CX - 1, CY - 1, '#ffffff');
    }

    function burstFrame(kind, frame) {
        const n = BURST_SIZE, mid = (n - 1) / 2, g = grid(n, n), t = frame / 7, { spikes, round } = kind;
        const reach = 4 + 8 * (1 - Math.pow(1 - t, 2.2));
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
            const dx = x - mid, dy = y - mid, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
            const rim = reach * (.76 + (1 - round) * (.14 * Math.cos(a * spikes + .6) + .1 * Math.sin(a * 3 + 1))); // 꽃처럼 고르지 않게
            const hole = t < .3 ? -1 : reach * (t - .3) * 1.5; // 가운데부터 비면서 사라집니다
            if (d > rim || d < hole) continue;
            // 뒤로 갈수록 덩어리가 끊어집니다
            if (t > .4 && Math.cos(a * spikes + .6) + .7 * Math.sin(a * 2 + d * .35) < (t - .4) * 2.6 - .7) continue;
            const color = shade(kind, 1.15 - d / rim - t * .55 + (d > hole + 2 ? .12 : 0));
            g.set(x, y, color || kind.heat[0]);
        }
        if (frame > 1) for (let i = 0; i < 6; i++) { // 튀는 조각. 처음에는 불꽃을 가려서 그리지 않습니다
            const a = i / 6 * TAU + .4, r = 2.5 + t * 11;
            const px = mid + Math.cos(a) * r, py = mid + Math.sin(a) * r + t * t * 4;
            const chunk = t < .7 ? [[0, 0], [1, 0], [0, 1], [1, 1]] : [[0, 0]];
            for (const [x, y] of chunk) g.set(px + x, py + y, kind.chunk[x + y ? 1 : 0]);
        }
        return bake(g, t < .95 ? kind.edge : null);
    }

    function launchFrame(kind, frame) {
        const g = grid(LAUNCH_SIZE, LAUNCH_SIZE), reach = [2.5, 4.5, 4, 2.5][frame];
        for (let y = 0; y < LAUNCH_SIZE; y++) for (let x = 0; x < LAUNCH_SIZE; x++) {
            const dx = x - 8, dy = y - 8, a = Math.atan2(dy, dx), d = Math.hypot(dx, dy);
            const rim = reach * (.62 + .38 * Math.cos(a * 5 + Math.PI)); // 왼쪽(날아가는 쪽)이 뾰족한 별
            if (d <= rim && (frame < 2 || d > frame)) g.set(x, y, shade(kind, 1.1 - d / rim) || kind.heat[1]);
        }
        return bake(g, kind.edge);
    }

    function lazy(make) {
        const frames = {};
        return (char, i) => frames[char + i] || (frames[char + i] = make(KINDS[char], i));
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

    function draw(ctx, char, tick, frontX, baseY, flip) {
        const image = flying(char, Math.floor(tick / TICKS_PER_FRAME) % FRAMES);
        stamp(ctx, image, frontX + (flip ? FRONT : -FRONT) * DOT, baseY - FLOOR * DOT, flip);
    }

    function launch(ctx, char, age, x, y, flip) {
        if (age < 0 || age >= LAUNCH_TICKS) return;
        const half = LAUNCH_SIZE / 2 * DOT;
        stamp(ctx, launching(char, Math.floor(age / 4)), x + (flip ? half : -half), y - half, flip);
    }

    function burst(ctx, char, age, x, y) {
        if (age < 0 || age >= BURST_TICKS) return;
        const half = BURST_SIZE / 2 * DOT;
        stamp(ctx, bursting(char, Math.floor(age / 4)), x - half, y - half, false);
    }

    function paint(canvas, char) {
        const left = FRONT, top = CY - 4, w = TAIL + 5, h = 9; // 테두리까지 딱 맞게 자릅니다
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(flying(char, 0), -left, -top);
    }

    return { NAMES, BURST_TICKS, draw, launch, burst, paint };
})();
