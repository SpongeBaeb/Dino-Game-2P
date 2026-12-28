/**
 * 경기 시작 설명 시안 세 가지. 좌표는 게임 좌표(800x450)입니다.
 *
 * 시안마다 { pose?(match), back?(ctx, match, info), front(ctx, match, info) }
 *   pose   카운트다운 동안 공룡이 취할 자세. 규칙의 match는 건드리지 않습니다
 *   back   공룡 뒤에 그리는 것,  front  공룡 앞에 그리는 것
 */
const Guides = (() => {
    'use strict';

    const DOT = 64 / 24, W = 800, H = 450, GROUND = 410;
    const INK = '#14283f', YELLOW = '#ffd23f', CREAM = '#fff6dc';
    const SIDE = { p1: '#1c6fd1', p2: '#c93a26' };
    const NUMBER = "'Supply Center', sans-serif";
    const FONT = "Galmuri, 'Malgun Gothic', sans-serif";
    const GLYPH = ['W', 'S', '↑', '↓'];
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

    const pictures = {};
    for (const [name, src] of Object.entries({ keys: 'img/keys.png', sign: 'img/sign.png', meat: 'assets/meat.png', wall: 'assets/wall.png',
        mort: 'assets/mort.png', doux: 'assets/doux.png', tard: 'assets/tard.png', vita: 'assets/vita.png' })) {
        pictures[name] = new Image();
        pictures[name].src = src;
    }
    const ready = img => img.complete && img.naturalWidth > 0;

    const clamp = v => Math.min(1, Math.max(0, v));
    const smooth = v => { v = clamp(v); return v * v * (3 - 2 * v); };
    const pop = v => { v = clamp(v); return 1 + 2.2 * Math.pow(v - 1, 3) + 1.2 * Math.pow(v - 1, 2); }; // 살짝 넘쳤다 돌아옴

    // ---------- 도구 ----------

    function text(ctx, value, x, y, size, color, { outline, width, font = FONT, align = 'center' } = {}) {
        ctx.font = `${font === FONT ? 700 : 400} ${size}px ${font}`;
        ctx.textAlign = align;
        ctx.textBaseline = 'middle';
        if (outline) {
            ctx.lineJoin = 'round';
            ctx.lineWidth = width || size / 3.2;
            ctx.strokeStyle = outline;
            ctx.strokeText(value, x, y);
        }
        ctx.fillStyle = color;
        ctx.fillText(value, x, y);
    }

    /** 키캡. x는 가운데, y는 위. scale 1이면 40x43 */
    function key(ctx, label, x, y, down, scale = 1) {
        const img = pictures.keys;
        if (!ready(img)) return;
        const i = GLYPH.indexOf(label), w = 15 * DOT * scale, h = 16 * DOT * scale;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, (i < 0 ? 4 : i) * 15, down ? 16 : 0, 15, 16, x - w / 2, y, w, h);
        if (i < 0) text(ctx, label, x, y + h * (down ? .55 : .4), 14 * scale, INK);
    }

    function dino(ctx, name, frame, x, bottom, size, flip) {
        const img = pictures[name];
        if (!ready(img)) return;
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(x, bottom);
        if (flip) ctx.scale(-1, 1);
        ctx.drawImage(img, frame * 24, 0, 24, 24, -size / 2, -size * 21 / 24, size, size); // 발끝이 bottom에 옵니다
        ctx.restore();
    }

    function meat(ctx, x, y, dot, angle = 0) {
        const img = pictures.meat;
        if (!ready(img)) return;
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(x, y);
        ctx.rotate(angle);
        ctx.drawImage(img, -5.5 * dot, -3.5 * dot, 11 * dot, 7 * dot);
        ctx.restore();
    }

    function wall(ctx, x, bottom, w, h) {
        if (!ready(pictures.wall)) return;
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.beginPath();
        ctx.rect(x, bottom - h, w, h);
        ctx.clip();
        for (let y = bottom - w; y > bottom - h - w; y -= w) ctx.drawImage(pictures.wall, x, y, w, w);
        ctx.restore();
    }

    function count(ctx, match, y = 205) {
        const left = Math.max(1, Math.ceil((180 - match.phaseTick) / 60));
        const age = match.phaseTick % 60;
        const size = 96 * (calm.matches ? 1 : 1 + .28 * (1 - smooth(age / 9)));
        text(ctx, String(left), W / 2, y, size, YELLOW, { outline: INK, width: size / 7, font: NUMBER });
    }

    const isRunner = (match, id) => GameRules.roleOf(match, id) === 'runner';

    /** 한 번 눌렀다 떼는 동작을 되풀이할 때 눌려 있는지 */
    const tapped = (t, ...spans) => spans.some(([a, b]) => t >= a && t < b);

    // ---------- 동작 그림. 폭 48, 바닥 기준으로 작게 되풀이합니다 ----------

    const LOOP = 90;
    const ACTIONS = {
        jump: {
            word: '점프', more: '두 번: 2단',
            down: t => tapped(t, [8, 16], [30, 38]),
            draw(ctx, t, x, floor, name) {
                const y = t < 8 ? 0 : t < 30 ? 13 * Math.sin((t - 8) / 22 * Math.PI * .8) : t < 66 ? 8 + 12 * Math.sin((t - 30) / 36 * Math.PI) - 8 * (t - 30) / 36 : 0;
                dino(ctx, name, y > 0 ? 8 : 0, x, floor - Math.max(0, y), 30);
            }
        },
        slide: {
            word: '슬라이드', more: '꾹 누르기',
            down: t => t >= 14 && t < 70,
            draw(ctx, t, x, floor, name) {
                const low = t >= 14 && t < 70;
                dino(ctx, name, low ? 18 + Math.floor(t / 6) % 6 : 0, x, floor, 38);
            }
        },
        fire: {
            word: '불덩이', more: '톡 누르기',
            down: t => tapped(t, [10, 20]),
            draw(ctx, t, x, floor, name, tick) {
                if (t > 12 && t < 62) {
                    ctx.save();
                    ctx.beginPath();
                    ctx.rect(x - 22, floor - 40, 46, 44);
                    ctx.clip();
                    ctx.translate(x + 22 - (t - 12) * 1.6, floor - 10);
                    ctx.scale(.62, .62);
                    Fireball.draw(ctx, tick, 0, 0, false);
                    ctx.restore();
                }
            }
        },
        wall: {
            word: '벽', more: '꾹: 큰 벽',
            down: t => tapped(t, [6, 14], [40, 72]),
            draw(ctx, t, x, floor) {
                if (t >= 14 && t < 38) wall(ctx, x - 6, floor, 12, 12 * pop((t - 14) / 8));
                if (t >= 40) wall(ctx, x - 6, floor, 12, Math.min(36, 6 + (t - 40) * 1.2));
            }
        }
    };
    const rolesActions = runner => runner ? ['jump', 'slide'] : ['fire', 'wall'];

    // ---------- 가. 나무 표지판 ----------

    const SIGN = { w: 80 * DOT, h: 83 * DOT };

    function signFace(ctx, match, id, runner, info, x) {
        const top = GROUND - SIGN.h, left = x - SIGN.w / 2;
        ctx.imageSmoothingEnabled = false;
        if (ready(pictures.sign)) ctx.drawImage(pictures.sign, left, top, SIGN.w, SIGN.h);
        text(ctx, runner ? '고기를 쫓아라!' : '고기 물고 도망!', x, top + 25, 20, '#fff', { outline: '#3a2116', width: 6 });
        const t = match.phaseTick % LOOP;
        rolesActions(runner).forEach((name, i) => {
            const a = ACTIONS[name], y = top + (19 * (i + 1)) * DOT;
            key(ctx, info.keys[id][i ? 'down' : 'up'], left + 32, y + 3, a.down(t));
            a.draw(ctx, t, left + 78, y + 43, info.chars[id], match.tick);
            text(ctx, a.word, left + 108, y + 17, 18, '#2b160c', { align: 'left' });
            text(ctx, a.more, left + 108, y + 36, 14, '#4a2a18', { align: 'left' });
        });
    }

    const sign = {
        name: '표지판',
        back(ctx, match, info) {
            const t = match.phaseTick;
            const flips = match.round === 2;
            for (const id of ['p1', 'p2']) {
                const x = id === 'p1' ? 227 : 573;
                const delay = id === 'p1' ? 0 : 5;
                const up = calm.matches ? 1 : (1 - Math.pow(1 - clamp((t - delay) / 16), 3)) * (1 - smooth((t - 166) / 14));
                const turn = flips && !calm.matches ? clamp((t - 34 - delay) / 20) : 1; // 2라운드: 지난 역할이 보였다가 뒤집힙니다
                const before = turn < .5;
                ctx.save();
                ctx.beginPath();
                ctx.rect(0, 0, W, GROUND + 3); // 땅에서 솟아오르게
                ctx.clip();
                ctx.translate(x, (1 - up) * SIGN.h);
                ctx.scale(Math.max(.02, Math.abs(Math.cos(turn * Math.PI))), 1);
                ctx.translate(-x, 0);
                signFace(ctx, match, id, isRunner(match, id) !== before, info, x);
                ctx.restore();
            }
        },
        front: (ctx, match) => count(ctx, match)
    };

    // ---------- 나. 시범 경기 ----------
    // 카운트다운 3초 동안 공룡들이 불덩이와 슬라이드, 벽과 점프를 한 번씩 직접 해 보입니다

    const SHOW = { fire: 16, slide: [64, 98], charge: [80, 94], jump: 127, end: 178 };
    const active = t => ({
        fire: t >= SHOW.fire - 3 && t < SHOW.fire + 14,
        slide: t >= SHOW.slide[0] && t < SHOW.slide[1],
        wall: t >= SHOW.charge[0] && t < SHOW.charge[1],
        jump: t >= SHOW.jump && t < SHOW.jump + 16
    });

    const demo = {
        name: '시범 경기',
        pose(match) {
            const t = match.phaseTick, air = t - SHOW.jump;
            const y = air > 0 ? Math.max(0, 10 * air - .2 * air * air) : 0;
            return {
                runner: { y: 40 + y, vy: y ? 10 - .4 * air : 0, sliding: active(t).slide },
                attacker: { charging: active(t).wall, recoil: t > SHOW.fire && t < SHOW.fire + 20 ? 1 : 0 }
            };
        },
        back(ctx, match, info) {
            this.panels(ctx, match, info);
            const t = match.phaseTick, mirrored = match.round === 2;
            const place = (x, w) => mirrored ? W - x - w : x;
            const fire = 660 - (t - SHOW.fire) * 9;
            if (t >= SHOW.fire && fire > -110) Fireball.draw(ctx, match.tick, mirrored ? W - fire : fire, 380, mirrored);
            const brick = 688 - (t - SHOW.charge[1]) * 9.5;
            if (t >= SHOW.charge[1] && brick > -20) wall(ctx, place(brick, 20), GROUND, 20, 40 * (calm.matches ? 1 : pop((t - SHOW.charge[1]) / 8)));
        },
        /** 점수판 밑에서 내려오는 조작판. 점수판보다 먼저 그려서 뒤에서 나오는 것처럼 보입니다 */
        panels(ctx, match, info) {
            const t = match.phaseTick, now = active(t);
            const hidden = calm.matches ? 0 : 1 - smooth(t / 12) + smooth((t - 168) / 12);
            for (const id of ['p1', 'p2']) {
                const runner = isRunner(match, id);
                const x = id === 'p1' ? 131 : W - 131;
                ctx.save();
                ctx.beginPath();
                ctx.rect(0, 30, W, H); // 점수판 위로는 나오지 않게
                ctx.clip();
                ctx.translate(x, -190 * hidden);
                ctx.fillStyle = INK; // 모서리를 한 도트 깎은 판
                ctx.fillRect(-107, 30, 214, 200);
                ctx.fillRect(-107 - DOT, 30, 214 + DOT * 2, 200 - DOT);
                ctx.fillStyle = id === 'p1' ? '#164f97' : '#942a1b';
                ctx.fillRect(-107 + DOT, 30, 214 - DOT * 2, 200 - DOT * 2);
                text(ctx, runner ? '고기를 쫓아라!' : '고기 물고 도망!', 0, 87, 24, '#fff');
                rolesActions(runner).forEach((name, i) => {
                    const kx = i ? 52 : -52, on = now[name];
                    const grow = on ? 1.3 : 1.1;
                    key(ctx, info.keys[id][i ? 'down' : 'up'], kx, 135 - 21.3 * grow, on, grow);
                    text(ctx, ACTIONS[name].word, kx, 181, 19, on ? YELLOW : '#fff');
                    text(ctx, ACTIONS[name].more, kx, 205, 15, on ? YELLOW : CREAM);
                });
                ctx.restore();
            }
        },
        front(ctx, match) {
            count(ctx, match, 175);
            text(ctx, '시범', W / 2, 246, 16, '#fff', { outline: INK, width: 6 });
        }
    };

    // ---------- 다. 대결 화면 ----------

    const SEAM = [[448, -10], [410, 118], [426, 124], [386, 262], [402, 268], [352, 460]];

    function panel(ctx, left) {
        ctx.beginPath();
        for (const [x, y] of SEAM) ctx.lineTo(x, y);
        ctx.lineTo(left ? -500 : 1300, 460);
        ctx.lineTo(left ? -500 : 1300, -10);
        ctx.closePath();
    }

    const versus = {
        name: '대결 화면',
        front(ctx, match, info) {
            const t = match.phaseTick;
            const away = calm.matches ? 0 : 1 - smooth(t / 13) + smooth((t - 154) / 16);
            const swap = match.round === 2;
            const flight = swap && !calm.matches ? smooth((t - 22) / 30) : 1; // 2라운드: 고기가 새 주인에게 날아갑니다
            for (const id of ['p1', 'p2']) {
                const left = id === 'p1', runner = isRunner(match, id);
                const cx = left ? 186 : 614;
                ctx.save();
                ctx.translate((left ? -520 : 520) * away, 0);
                panel(ctx, left);
                ctx.save();
                ctx.clip();
                ctx.fillStyle = SIDE[id];
                ctx.fillRect(-100, 0, 1000, H);
                ctx.fillStyle = 'rgba(10,20,50,.2)'; // 아래로 갈수록 촘촘해지는 도트 무늬
                for (let y = 0; y < 14; y++) for (let x = 0; x < 50; x++) {
                    const s = 3 + y * .8;
                    ctx.fillRect(x * 16 + (y % 2) * 8, 232 + y * 16, s, s);
                }
                ctx.restore();
                text(ctx, info.names[id], cx, 36, 20, '#fff');
                text(ctx, runner ? '쫓아라!' : '도망쳐!', cx, 82, 46, YELLOW, { outline: INK, width: 13 });
                rolesActions(runner).forEach((name, i) => {
                    const a = ACTIONS[name], y = 122 + i * 56, x = cx - 82;
                    key(ctx, info.keys[id][i ? 'down' : 'up'], x, y, a.down(t % LOOP), 1.12);
                    text(ctx, a.word, x + 36, y + 14, 22, '#fff', { align: 'left' });
                    text(ctx, a.more, x + 36, y + 37, 15, CREAM, { align: 'left' });
                });
                const frame = 4 + Math.floor(t / 6) % 6;
                dino(ctx, info.chars[id], frame, left ? 150 : 650, 434, 190, !left);
                ctx.restore();
            }
            // 가운데 이음선
            ctx.save();
            ctx.globalAlpha = 1 - clamp(away * 3);
            ctx.beginPath();
            for (const [x, y] of SEAM) ctx.lineTo(x, y);
            ctx.lineJoin = 'miter';
            ctx.strokeStyle = CREAM;
            ctx.lineWidth = 9;
            ctx.stroke();
            ctx.restore();
            const holder = GameRules.attackerId(match);
            const spot = id => ({ x: id === 'p1' ? 226 : 574, y: 366 });
            const to = spot(holder), from = spot(holder === 'p1' ? 'p2' : 'p1');
            const p = swap ? flight : 1;
            const shift = (p < .5 ? from : to).x < 400 ? -520 * away : 520 * away;
            meat(ctx, from.x + (to.x - from.x) * p + shift, to.y - 130 * p * (1 - p) * (swap ? 1 : 0), 190 / 24, swap ? Math.round(p * 8) * Math.PI / 4 : 0);
            count(ctx, match, 200);
        }
    };

    return { sign, demo, versus };
})();
