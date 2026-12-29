/**
 * 공룡마다 다른 더블 점프. 뛰는 높이와 시간은 공룡의 능력치(game-rules.js의 TRAITS)를 따릅니다.
 *   mort 불방귀 로켓   doux 얼음 발판   tard 번개 도약   vita 독가스 공중제비
 *
 *   DoubleJump.age(runner)                        두 번째로 뛴 뒤 지난 틱. 두 번째 점프 중이 아니면 -1
 *   DoubleJump.launchHeight(runner)               두 번째로 뛴 순간의 높이(규칙의 y)
 *   DoubleJump.pose(char, age)                    그때의 몸짓 { angle, squash, stretch }. angle은 앞으로 도는 쪽이 +
 *   DoubleJump.draw(ctx, char, age, { x, y, lift, flip, image })
 *       x, y   뛴 순간의 발 자리(캔버스 좌표)   lift  그 뒤로 떠오른 높이. 공중이 아니면 null
 *       image  공룡 그림. 타드의 잔상에 씁니다
 *   DoubleJump.TICKS                              효과가 모두 사라질 때까지의 틱
 *
 * 몸짓은 주자의 속도만 보고 정하므로, 온라인에서 장면이 건너뛰거나 되돌아가도 어긋나지 않습니다.
 * 효과는 공룡의 뒤와 아래에만 나오고 장애물보다 먼저 그려서, 다가오는 장애물을 가리지 않습니다.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./game-rules.js'));
    else root.DoubleJump = factory(root.GameRules);
})(typeof self !== 'undefined' ? self : this, function (GameRules) {
    'use strict';

    const R = GameRules.RULES;
    const DOT = 64 / 24, TICKS = 34; // 도트 크기는 공룡과 같습니다
    // 작은 캔버스에 도트로 그린 뒤 한 번에 키웁니다. (OX, OY)는 뛴 순간의 발 자리
    const W = 48, H = 80, OX = 30, OY = 62;
    const FIRE = ['#d8341a', '#f9771c', '#ffc02e', '#fff2b0'];
    const SMOKE = { edge: '#7a5648', body: '#e6d3bd', light: '#fffaf0' };
    const GAS = { edge: '#35104f', body: '#a644e0', light: '#cf7bff' };
    const STILL = Object.freeze({ angle: 0, squash: 1, stretch: 1 });

    const clamp = p => Math.max(0, Math.min(1, p));
    const smooth = p => { p = clamp(p); return p * p * (3 - 2 * p); };

    // ---------- 때와 몸짓 ----------

    function age(runner) {
        const N = GameRules.numbersOf(runner);
        return runner.jumps === 2 && runner.y > R.GROUND_Y ? Math.max(0, (N.JUMP_SPEED - runner.vy) / N.GRAVITY) : -1;
    }

    /** 뛴 뒤 t틱 동안 떠오르는 높이. GameRules.fall과 같은 셈입니다 */
    function rise(runner, t) {
        const N = GameRules.numbersOf(runner);
        return N.JUMP_SPEED * t - N.GRAVITY * t * (t + 1) / 2;
    }

    function launchHeight(runner) { return runner.y - rise(runner, age(runner)); }

    const POSES = {
        // 코를 치켜들고 길쭉하게 솟구칩니다
        mort(t) {
            const p = smooth(t / 3) * (1 - smooth((t - 13) / 9));
            return { angle: -.55 * p, squash: 1 + .1 * p, stretch: 1 - .1 * p };
        },
        // 발판을 꾹 밟았다가 튕겨 오릅니다
        doux(t) {
            const press = 1 - smooth(t / 5), spring = smooth((t - 3) / 4) * (1 - smooth((t - 9) / 9));
            return { angle: .3 * press, squash: 1 - .28 * press + .14 * spring, stretch: 1 + .2 * press - .12 * spring };
        },
        // 번개처럼 가늘어졌다가 찌릿찌릿 떱니다
        tard(t) {
            const thin = 1 - smooth(t / 7);
            const buzz = t > 5 && t < 20 ? (Math.floor(t / 2) % 2 ? .1 : -.1) : 0;
            return { angle: .3 * thin + buzz, squash: 1 + .22 * thin, stretch: 1 - .32 * thin };
        },
        // 가스에 떠밀려 앞으로 한 바퀴 돕니다
        vita(t) {
            const p = clamp(t / 24);
            const tuck = Math.sin(p * Math.PI) * .1;
            return { angle: Math.PI * 2 * (1 - (1 - p) ** 1.7), squash: 1 - tuck, stretch: 1 - tuck };
        }
    };

    function pose(char, t) {
        return t < 0 || t >= 24 ? STILL : (POSES[char] || POSES.mort)(t);
    }

    // ---------- 도트 ----------

    let canvas = null, dots = null;

    function box(color, x, y, w = 1, h = 1) {
        dots.fillStyle = color;
        dots.fillRect(OX + Math.round(x), OY + Math.round(y), w, h);
    }

    function disc(cx, cy, r, color) {
        cx = Math.round(cx); cy = Math.round(cy);
        for (let y = -Math.ceil(r); y <= r; y++) {
            const half = Math.round(Math.sqrt(Math.max(0, r * r - y * y)));
            if (half) box(color, cx - half, cy + y, half * 2, 1);
        }
    }

    /** 테두리를 먼저 모두 그려 여러 구름이 한 덩어리로 보이게 합니다. puffs는 [x, y, 반지름] */
    function cloud(puffs, { edge, body, light }) {
        puffs = puffs.filter(p => p[2] >= .8);
        for (const [x, y, r] of puffs) disc(x, y, r + 1, edge);
        for (const [x, y, r] of puffs) disc(x, y, r, body);
        for (const [x, y, r] of puffs) if (r > 1.5) disc(x, y - 1, r * .45, light);
    }

    /** 부풀었다가 스르르 사라지는 크기 */
    const swell = p => p <= 0 || p >= 1 ? 0 : Math.min(1, p * 5) * (p > .5 ? 1 - (p - .5) / .5 : 1);

    // ---------- 공룡별 효과 ----------
    // t는 뛴 뒤 지난 틱, up은 지금 발이 떠오른 칸 수(공중이 아니면 null). x는 앞이 +, y는 아래가 +

    const EFFECTS = {
        mort(t, up) {
            // 날아간 길에 남는 연기. 뒤로 흩어집니다
            cloud([[0, 4.4], [0, 3.4], [2, 3.2], [5, 2.9], [8, 2.5], [11, 2.1]].map(([from, size], i) => {
                const p = (t - from) / 20, far = 1 - (1 - clamp(p)) ** 2;
                return [-6 - (i ? 7 : 11) * far, -rise({ char: 'mort' }, from) / DOT + 1 + 2 * far, size * swell(p)];
            }), SMOKE);
            if (t < 6) { // 점화
                const r = [3, 5, 4][Math.floor(t / 2)];
                disc(-3, 1, r, FIRE[0]);
                disc(-3, 1, r - 1, FIRE[1]);
                if (t < 4) disc(-3, 1, r - 2.5, FIRE[3]);
            }
            if (up === null || t >= 15) return;
            const length = (17 - t * .6) * (Math.floor(t / 2) % 2 ? 1 : .78); // 꽁무니에서 뿜는 불길
            for (let i = 0; i < length; i++) {
                const q = i / length, half = Math.max(0, Math.round((i < 2 ? 2 : 3.4) * (1 - q * q)));
                const x = -1 - i * .5, y = -up - 4 + i;
                box(FIRE[0], x - half, y, half * 2 + 1);
                if (half > 0 && q < .8) box(FIRE[1], x - half + 1, y, Math.max(1, half * 2 - 1));
                if (q < .6) box(q < .35 ? FIRE[3] : FIRE[2], x - (half > 2 ? 1 : 0), y, half > 2 ? 3 : 1);
            }
        },

        doux(t) {
            const ice = { edge: '#173a75', top: '#ffffff', body: '#a5e6ff', low: '#58b9f2' };
            const slab = (left, y, w, spark) => {
                box(ice.edge, left - 1, y - 1, w + 2, 6);
                box(ice.edge, left + 1, y + 5, w - 2, 1);
                box(ice.body, left, y, w, 4);
                box(ice.top, left, y, w, 1);
                box(ice.low, left + 1, y + 3, w - 2, 2);
                box(ice.top, left + spark, y + 2, 2, 1);
            };
            const apart = t - 5, drop = apart * apart * .045;
            if (apart < 0) { // 밟는 순간 발밑에 발판이 얼어붙고
                slab(-9, t < 3 ? 2 : 1, 17, 3);
                if (t >= 2) for (const [x, y] of [[0, 0], [-1, 1], [0, 2], [1, 3], [0, 4]]) box(ice.edge, x, y + (t < 3 ? 2 : 1)); // 금
            } else if (t < 26) for (const side of [-1, 1]) { // 두 쪽으로 갈라져 떨어집니다
                const shrink = t > 18 ? Math.floor((t - 18) / 3) : 0, w = 8 - shrink * 2;
                slab((side < 0 ? -9 : 1) + apart * (.16 * side - .25) + shrink, 1 + drop + (side > 0 ? apart * .08 : 0), w, side < 0 ? 2 : 4);
            }
            for (let i = 0; i < 9; i++) { // 튀는 얼음 조각
                const p = (t - 5) / (14 + i % 4 * 3);
                if (p <= 0 || p >= 1) continue;
                const x = (i - 4) * (.6 + 3 * p) - p * 4, y = 3 - (5 + i * 5 % 4) * p * 3 + p * p * 22;
                box(ice.edge, x - 1, y - 1, 3, 3);
                box(i % 2 ? ice.top : ice.body, x, y, p < .6 ? 2 : 1, p < .6 ? 2 : 1);
            }
        },

        tard(t, up) {
            const glow = ['#5a3500', '#ffc400', '#ffec5c', '#ffffff'];
            if (up !== null && t < 13) { // 발밑에서 공룡까지 이어지는 번개. 두 틱마다 다르게 꺾입니다
                const turn = Math.floor(t / 2), path = [], STEP = 6;
                const corner = k => k === 0 ? -2 : (k % 2 ? 1 : -1) * (3 + (k * 7 + turn * 3) % 3) * (turn % 2 ? 1 : -1) - 1;
                for (let h = 0; h < up + 3; h++) {
                    const k = Math.floor(h / STEP), p = h % STEP / STEP;
                    path.push([corner(k) + (corner(k + 1) - corner(k)) * p, 1 - h]);
                }
                const thick = t < 8 ? 3 : 2;
                for (const [px, y] of path) box(glow[0], px - 1, y - 1, thick + 2, 3);
                for (const [px, y] of path) box(glow[1], px, y, thick);
                for (const [px, y] of path) box(glow[3], px + 1, y, thick - 1);
            }
            if (t < 10) { // 뛴 자리에 번쩍이는 별
                const r = [4, 7, 6, 4, 2][Math.floor(t / 2)];
                for (const [color, long] of [[glow[1], r], [glow[3], r - 2]]) {
                    if (long < 1) continue;
                    box(color, -2 - long, 1, long * 2 + 1);
                    box(color, -2, 1 - Math.ceil(long / 2), 1, Math.ceil(long / 2) * 2 + 1);
                }
            }
            for (let i = 0; i < 6; i++) { // 사방으로 기는 정전기
                const p = (t - 2 - i) / 13;
                if (p <= 0 || p >= 1 || Math.floor(t + i) % 3 === 0) continue;
                const x = -3 - 9 * p + i % 3 * 3, y = 2 - rise({ char: 'tard' }, i * 2) / DOT + (i % 2 ? 4 : -4) * p;
                box(glow[1], x, y, 2);
                box(glow[2], x + (i % 2 ? 2 : -1), y + 1, 1);
            }
        },

        vita(t) {
            const CLOUDS = [[-3, 15, -1, 3.6], [-3, 8, 0, 5.2], [-2, 12, 5, 4.4], [-1, 5, 7, 4], [3, 8, 16, 3], [6, 5, 24, 2.2]]; // 나오는 틱, 뒤로, 위로, 크기
            cloud(CLOUDS.map(([from, back, high, size]) => {
                const p = (t - from) / (TICKS - 8), far = 1 - (1 - clamp(p)) ** 3;
                return [-4 - back * far, -high + 1 + 2 * far, size * swell(p)];
            }), GAS);
            for (let i = 0; i < 5; i++) { // 가스에서 보글보글 떠오르는 연둣빛 거품
                const p = (t - 4 - i * 3) / 14;
                if (p <= 0 || p >= 1) continue;
                const x = -7 - i * 5 % 11 + Math.sin(t * .4 + i * 2), y = -3 - i * 3 - p * 9;
                if (p > .85) { box('#e9ff7a', x - 1, y); box('#e9ff7a', x + 2, y + 1); continue; } // 톡
                box(GAS.edge, x - 1, y - 1, 4, 4);
                box('#d6ff4a', x, y, 2, 2);
                box('#ffffff', x, y);
            }
        }
    };

    // ---------- 타드의 잔상 ----------

    const JUMP_FRAME = 12;
    const shadows = new Map();
    function shadowOf(image) {
        if (!shadows.has(image.src)) {
            const cell = image.naturalHeight, out = document.createElement('canvas');
            out.width = out.height = cell;
            const c = out.getContext('2d');
            c.drawImage(image, JUMP_FRAME * cell, 0, cell, cell, 0, 0, cell, cell);
            c.globalCompositeOperation = 'source-in';
            c.fillStyle = '#ffec5c';
            c.fillRect(0, 0, cell, cell);
            shadows.set(image.src, out);
        }
        return shadows.get(image.src);
    }

    /** 지나온 자리에 남는 노란 그림자. 앞의 좌표계(뛴 순간의 발 자리)에서 그립니다 */
    function drawShadows(ctx, t, image) {
        if (!image || !image.complete || !image.naturalWidth) return;
        const alpha = ctx.globalAlpha;
        for (const from of [0, 3, 6, 9]) {
            const p = (t - from - 2) / 9;
            if (p <= 0 || p >= 1) continue;
            ctx.globalAlpha = alpha * .6 * (1 - p);
            ctx.drawImage(shadowOf(image), -32 - p * 8, -56 - rise({ char: 'tard' }, from), 64, 64);
        }
        ctx.globalAlpha = alpha;
    }

    function draw(ctx, char, t, { x, y, lift, flip, image }) {
        if (t < 0 || t >= TICKS) return;
        if (!canvas) {
            canvas = document.createElement('canvas');
            canvas.width = W;
            canvas.height = H;
            dots = canvas.getContext('2d');
        }
        dots.clearRect(0, 0, W, H);
        (EFFECTS[char] || EFFECTS.mort)(t, lift === null ? null : Math.max(0, lift / DOT));
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(x, y);
        if (flip) ctx.scale(-1, 1);
        if (char === 'tard' && lift !== null) drawShadows(ctx, t, image);
        ctx.drawImage(canvas, -OX * DOT, -OY * DOT, W * DOT, H * DOT);
        ctx.restore();
    }

    return { TICKS, age, launchHeight, pose, draw };
});
