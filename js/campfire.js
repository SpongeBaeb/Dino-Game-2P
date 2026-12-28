/**
 * 경기 결과의 모닥불 장면. 이긴 공룡은 고기를 먹고 잠들고, 진 공룡은 불 건너에서 침을 흘립니다.
 * 비기면 둘이 다투는 사이 고기가 타 버립니다. 배경은 그리지 않습니다.
 *
 *   Campfire.draw(ctx, t, { winner, chars, meat })
 *     1280x720 좌표로 그립니다. t는 결과 창이 열린 뒤 지난 시간(1/60초)
 *     winner 'p1' | 'p2' | 'draw', chars { p1, p2 }, meat 고기 스킨 id
 *     walk(player, p, pose)를 함께 주면 경기 끝에서 이어지는 장면을 ARRIVE틱 동안 먼저 보여 줍니다.
 *     화산의 불똥이 날아와 불이 붙고, 공룡들이 불가로 걸어옵니다
 *   Campfire.drawPanel(ctx, t, winner)
 *     점수와 메뉴가 놓이는 왼쪽 색판. 이긴 쪽의 색이고, 비기면 남색입니다
 *
 * 표정 그림 assets/faces.png는 tools/bake-faces.py가 만듭니다.
 */
const Campfire = (() => {
    'use strict';

    const FLOOR = 664, GROUND = 656, DOT = 10;       // 발바닥 높이, 잔디가 시작하는 높이, 공룡의 도트 한 칸
    const LEFT_X = 690, FIRE_X = 905, RIGHT_X = 1125;
    const EAT_AT = 80, BITE_TICKS = 42, BITES = 8;   // 고기의 살은 8칸, 손잡이 뼈는 3칸
    const BURN_AT = 70;
    const DONE = EAT_AT + BITE_TICKS * BITES;        // 움직임 줄이기에서는 다 끝난 모습만 보여 줍니다
    const SMUG = 0, SHOCK = 1, ANGRY = 2, HUNGRY = 3; // faces.png의 줄
    const ORDER = ['mort', 'doux', 'tard', 'vita'];
    // 테두리, 눈가 살, 눈 세 칸의 왼쪽 위, 콧방울이 붙는 칸
    const LOOK = {
        mort: { ink: '#382121', flesh: '#a04345', eye: [10, 7], nose: 20 },
        doux: { ink: '#213038', flesh: '#437da0', eye: [8, 6], nose: 19 },
        tard: { ink: '#4a3b1f', flesh: '#e5ab3d', eye: [8, 7], nose: 19 },
        vita: { ink: '#323821', flesh: '#88a043', eye: [8, 7], nose: 19 }
    };

    // 불똥 장면(1/60초): 분화구에서 튀어나옴, 땅에 떨어짐, 공룡이 걷기 시작함, 불가에 도착함
    const SPARK = 8, LAND = 54, WALK = 68, ARRIVE = 116;
    const CRATER = [648, 180];
    const EMBER = ['#ffe07a', '#ff9a2e', '#e5482b', '#8d2a2a'];
    const ease = p => { p = Math.max(0, Math.min(1, p)); return p * p * (3 - 2 * p); };

    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const faces = new Image();
    faces.src = 'assets/faces.png';

    const light = document.createElement('canvas'); // 불빛은 한 번만 그려 둡니다
    light.width = 330;
    light.height = 222;
    {
        const g = light.getContext('2d');
        g.scale(.5, .5);
        const glow = g.createRadialGradient(330, 330, 10, 330, 330, 330);
        glow.addColorStop(0, 'rgba(255,176,74,.62)');
        glow.addColorStop(.45, 'rgba(255,140,50,.24)');
        glow.addColorStop(1, 'rgba(255,120,40,0)');
        g.fillStyle = glow;
        g.fillRect(0, 0, 660, 444);
    }

    const burnt = {};
    function charcoal(id) {
        if (burnt[id]) return burnt[id];
        const canvas = burnt[id] = document.createElement('canvas');
        canvas.width = 11;
        canvas.height = 7;
        const g = canvas.getContext('2d');
        g.drawImage(Meats.image(id), 0, 0);
        g.globalCompositeOperation = 'source-atop';
        g.fillStyle = 'rgba(18,14,22,.8)';
        g.fillRect(0, 0, 11, 7);
        return canvas;
    }

    const EDGE = [[548, -10], [502, 188], [524, 198], [472, 426], [494, 436], [430, 730]]; // 색판의 오른쪽 가장자리
    const PANEL_COLORS = { p1: '#1c6fd1', p2: '#c93a26', draw: '#14283f' };
    const panels = {};
    function panel(winner) { // 색판도 한 번만 그려 둡니다
        if (panels[winner]) return panels[winner];
        const canvas = panels[winner] = document.createElement('canvas');
        canvas.width = 560;
        canvas.height = 720;
        const g = canvas.getContext('2d');
        const edge = new Path2D();
        for (const [x, y] of EDGE) edge.lineTo(x, y);
        const shape = new Path2D(edge);
        shape.lineTo(-20, 730);
        shape.lineTo(-20, -10);
        g.save();
        g.clip(shape);
        g.fillStyle = PANEL_COLORS[winner];
        g.fillRect(0, 0, 560, 720);
        g.fillStyle = winner === 'draw' ? 'rgba(255,255,255,.05)' : 'rgba(10,20,50,.2)';
        for (let row = 0; row < 15; row++) for (let column = 0; column < 23; column++) {
            const size = 5 + row * 1.2;
            g.fillRect(column * 26 + row % 2 * 13, 330 + row * 26, size, size);
        }
        g.restore();
        g.strokeStyle = '#fff6dc';
        g.lineWidth = 14;
        g.stroke(edge);
        return canvas;
    }

    function drawPanel(ctx, t, winner) {
        const left = calm.matches ? 1 : Math.min(1, t / 16);
        const away = 1 - left * left * (3 - 2 * left);
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(panel(winner), -570 * away, 0);
    }

    /** 입을 벌린 얼굴 한 칸. GameView의 openMouth와 같은 모양이고, chew면 턱이 한 도트 더 내려갑니다 */
    const mouthCell = document.createElement('canvas');
    mouthCell.width = mouthCell.height = 24;
    function openMouth(sx, sy, drop, chew, ink) {
        const g = mouthCell.getContext('2d');
        const jaw = 12 + drop + chew;
        g.imageSmoothingEnabled = false;
        g.globalCompositeOperation = 'copy';
        g.drawImage(faces, sx, sy, 24, 24, 0, 0, 24, 24);
        g.globalCompositeOperation = 'source-atop';
        g.fillStyle = ink;
        g.fillRect(13, 8 + drop, 8, 1); // 윗주둥이의 아랫선
        g.globalCompositeOperation = 'source-over';
        g.clearRect(17, 9 + drop, 5, 3);
        g.fillStyle = '#601a26';
        g.fillRect(13, 9 + drop, 4, 3 + chew);
        g.drawImage(faces, sx + 15, sy + 9 + drop, 1, 1, 11, jaw, 6, 1); // 아래턱
        g.fillStyle = ink;
        g.fillRect(17, jaw, 1, 1);
        g.fillRect(13, jaw + 1, 4, 1);
        return mouthCell;
    }

    function draw(ctx, time, { winner, chars, meat, walk = null }) {
        const arriving = walk && time < ARRIVE;
        const t = calm.matches ? DONE : walk && !arriving ? time - ARRIVE : time;
        const box = (color, x, y, w, h) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };

        /** face는 표정, asleep은 자는 중, bite는 { width, chew }: 입 밖에 남은 고기의 칸 수와 턱을 내렸는지 */
        function dino(id, x, face, { left = false, still = false, hop = 0, asleep = false, bite = null } = {}) {
            if (!faces.complete || !faces.naturalWidth) return;
            const { ink, flesh, eye, nose } = LOOK[id];
            const frame = still || calm.matches ? 0 : Math.floor((t + (left ? 9 : 0)) / (asleep ? 18 : 11)) % 4;
            const sx = ORDER.indexOf(id) * 96 + frame * 24, sy = face * 24;
            const dots = (color, a, b, w = 1, h = 1) => { ctx.fillStyle = color; ctx.fillRect(a, b, w, h); };
            ctx.save();
            ctx.imageSmoothingEnabled = false;
            ctx.translate(x, FLOOR - hop);
            ctx.scale(left ? -DOT : DOT, DOT);
            ctx.translate(-12, -21);
            ctx.drawImage(bite ? openMouth(sx, sy, frame === 2 ? 1 : 0, bite.chew ? 1 : 0, ink) : faces, bite ? 0 : sx, bite ? 0 : sy, 24, 24, 0, 0, 24, 24);
            if (frame === 2) ctx.translate(0, 1); // 이 칸에서는 머리가 한 도트 내려갑니다
            if (asleep) {
                dots(flesh, eye[0], eye[1], 3, 3);
                dots(ink, eye[0], eye[1] + 1, 3);
                const n = 2 + Math.round((Math.sin(t / 26) + 1) * 1.6), top = 8 - (n >> 1), edge = n < 4 ? 0 : 1;
                if (edge) {
                    dots('#4a94d0', nose + 1, top, n - 2, n);
                    dots('#4a94d0', nose, top + 1, n, n - 2);
                }
                dots('#8fd3ff', nose + edge, top + edge, n - 2 * edge, n - 2 * edge);
                dots('#ffffff', nose + edge, top + edge);
            }
            if (bite) { // 게임의 drawBite와 같은 자리이고, 고기는 살이 입 쪽입니다
                ctx.beginPath();
                ctx.rect(14, 0, 30, 30);
                ctx.clip();
                ctx.translate(15 + bite.width, 0);
                ctx.scale(-1, 1);
                ctx.drawImage(Meats.image(meat), 0, 7);
            }
            ctx.restore();
        }

        function drip(x) {
            const p = calm.matches ? 0 : t % 96 / 58;
            if (p > 1) return;
            box('#8fd3ff', x - DOT / 2, Math.floor((FLOOR - 80 + 65 * p * p) / DOT) * DOT, DOT, DOT * 1.5);
        }

        function fire(low) {
            ctx.imageSmoothingEnabled = true;
            const shown = GROUND - (FLOOR - 380); // 불빛은 땅에 번지지 않습니다
            ctx.drawImage(light, 0, 0, 330, shown / 2, FIRE_X - 330, FLOOR - 380, 660, shown);
            const beat = calm.matches ? 0 : Math.floor(t / 8), d = 8, grow = beat % 2;
            const flame = (color, widths, wobble) => widths.forEach((w, i) => {
                const lean = i > widths.length / 2 ? [0, 1, 0, -1][(beat + i + wobble) % 4] : 0;
                box(color, FIRE_X + (lean - w / 2) * d, FLOOR - (i + 2) * d, w * d, d);
            });
            flame('#e5482b', [8, 9, 9, 8, 7, 5, 4, 3, 2, 1].slice(0, (low ? 7 : 9) + grow), 0);
            flame('#ff9a2e', [6, 7, 7, 5, 4, 3, 2].slice(0, (low ? 5 : 6) + grow), 1);
            flame('#ffe07a', [4, 4, 3, 2].slice(0, 3 + grow), 2);
            box('#3a2216', FIRE_X - 6 * d, FLOOR - d, 12 * d, d);
            box('#7a4a2c', FIRE_X - 5 * d, FLOOR - 2 * d, 4 * d, d);
            box('#7a4a2c', FIRE_X + d, FLOOR - 2 * d, 4 * d, d);
        }

        function bone(x) {
            const d = 7, y = FLOOR - 5 * d;
            box('#2b181c', x - 5 * d, y, 3 * d, 5 * d);
            box('#2b181c', x + 2 * d, y, 3 * d, 5 * d);
            box('#2b181c', x - 3 * d, y + d, 6 * d, 3 * d);
            for (const [a, b, w] of [[-4, 1, 1], [-4, 3, 1], [3, 1, 1], [3, 3, 1], [-4, 2, 8]]) box('#fff4dc', x + a * d, y + b * d, w * d, d);
        }

        function spit(rise = 1) {
            const down = 160 * (1 - rise);
            ctx.save();
            ctx.beginPath();
            ctx.rect(0, 0, 1280, FLOOR);
            ctx.clip();
            box('#7a4a2c', FIRE_X - 69, FLOOR - 148 + down, 8, 148);
            box('#7a4a2c', FIRE_X + 61, FLOOR - 148 + down, 8, 148);
            box('#5a3520', FIRE_X - 85, FLOOR - 136 + down, 170, 8);
            ctx.restore();
        }

        /** 떨어진 불똥에서 불이 자라고, 놀란 공룡들이 다가옵니다 */
        function arrive() {
            const since = t - LAND, p = (t - WALK) / (ARRIVE - WALK);
            if (since > 0) { // 불은 바닥 가운데에서부터 커집니다
                const g = Math.min(1, since / 34), size = .3 + .7 * ease(g) + .14 * Math.sin(g * Math.PI);
                ctx.save();
                ctx.translate(FIRE_X, FLOOR);
                ctx.scale(size, size);
                ctx.translate(-FIRE_X, -FLOOR);
                fire(false);
                ctx.restore();
            }
            if (winner === 'draw') { // 땅에 떨어져 있던 고기가 불똥에 튕겨 꼬치 자리에 얹힙니다
                if (since > 0) spit(ease(since / 16));
                const u = Math.max(0, Math.min(1, since / 32)), e = ease(u), size = 4.267 + (8 - 4.267) * e;
                ctx.save();
                ctx.imageSmoothingEnabled = false;
                ctx.translate(640 + (FIRE_X - 640) * u, 642 + (FLOOR - 132 - 642) * u - 4 * 190 * u * (1 - u));
                ctx.rotate(Math.PI * (3 - 3 * e));
                ctx.scale(size, size);
                ctx.drawImage(Meats.image(meat), -5.5, -3.5);
                ctx.restore();
            }
            const hop = since > 0 ? Math.max(0, 3.6 * since - .4 * since * since) : 0;
            const face = t >= 20 && t < WALK ? 'shock' : null;
            walk('p1', p, { t, hop, face, toss: since / 16 });
            walk('p2', p, { t, hop, face, toss: since / 16 });

            if (t >= SPARK && t < LAND) for (let i = 14; i >= 0; i--) { // 꼬리를 끄는 불똥
                const u = (t - SPARK - i * 1.3) / (LAND - SPARK);
                if (u < 0) continue;
                const x = CRATER[0] + (FIRE_X - CRATER[0]) * u;
                const y = CRATER[1] - 840 * u * (1 - u) * (1 - u * .35) + (FLOOR - 24 - CRATER[1]) * u * u;
                const s = Math.max(4, (8 + 26 * u) * (1 - i / 16));
                box(EMBER[i > 9 ? 3 : i > 5 ? 2 : i > 1 ? 1 : 0], Math.round((x - s / 2) / 4) * 4, Math.round((y - s / 2) / 4) * 4, s, s);
            }
            if (since >= 0 && since < 40) for (let i = 0; i < 18; i++) { // 떨어진 자리에서 튀는 불티
                const a = Math.PI * (1.08 + .84 * (i * .618 % 1)), v = 5 + i * 7 % 5 * 1.5;
                const x = FIRE_X + Math.cos(a) * v * since, y = FLOOR - 20 + Math.sin(a) * v * since + .24 * since * since;
                const s = since < 22 ? 9 : 5;
                if (y < FLOOR) box(EMBER[i % 3], Math.round(x / 4) * 4, Math.round(y / 4) * 4, s, s);
            }
            if (since >= 0 && since < 14) {
                ctx.globalAlpha = .22 * (1 - since / 14);
                box(EMBER[1], 0, 0, 1280, 720);
                ctx.globalAlpha = 1;
            }
        }

        if (arriving) return arrive();
        if (winner === 'draw') {
            const black = t >= BURN_AT, since = t - BURN_AT;
            fire(black);
            spit();
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(black ? charcoal(meat) : Meats.image(meat), FIRE_X - 44, FLOOR - 160, 88, 56);
            if (black && !calm.matches) for (let i = 0; i < 4; i++) { // 연기
                const p = (since / 130 + i / 4) % 1;
                ctx.globalAlpha = .55 * Math.sin(Math.PI * p);
                box('#d8d3e0', FIRE_X - 25 + i * 16 + Math.round(p * 3) * 8 * (i % 2 ? 1 : -1), FLOOR - 170 - Math.round(p * 14) * 8, 16, 16);
                ctx.globalAlpha = 1;
            }
            const hop = black && !calm.matches ? Math.max(0, 4.6 * since - .36 * since * since) : 0;
            dino(chars.p1, LEFT_X, black ? SHOCK : ANGRY, { hop });
            dino(chars.p2, RIGHT_X, black ? SHOCK : ANGRY, { hop, left: true });
            return;
        }
        ctx.save();
        if (winner === 'p1') { // 경기에서 P1은 왼쪽이었으므로, 이기면 불을 가운데 두고 장면을 뒤집어 자리가 바뀌지 않게 합니다
            ctx.translate(FIRE_X * 2, 0);
            ctx.scale(-1, 1);
        }
        const loser = chars[winner === 'p1' ? 'p2' : 'p1'];
        const eaten = Math.max(0, Math.floor((t - EAT_AT) / BITE_TICKS));
        fire(false);
        dino(loser, LEFT_X, HUNGRY);
        drip(LEFT_X + (loser === 'mort' ? 55 : 45));
        if (eaten < BITES) {
            const chew = t > EAT_AT - 20 && Math.floor(t / 10) % 2 === 1;
            dino(chars[winner], RIGHT_X, SMUG, { left: true, still: true, bite: { width: 11 - eaten, chew } });
        } else {
            dino(chars[winner], RIGHT_X, SMUG, { left: true, asleep: true });
            bone(1000);
        }
        ctx.restore();
    }

    return { draw, drawPanel, SPARK, LAND, ARRIVE, LEFT_X, RIGHT_X, FIRE_X, FLOOR, DOT };
})();
