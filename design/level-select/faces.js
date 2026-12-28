/**
 * 큰 공룡 얼굴. 배부른 얼굴, 배고픈 얼굴, 굶주린 얼굴
 *
 * 게임 속 공룡 그림(assets/<이름>.png)의 첫 장면을 그대로 쓰고, 눈과 입만 같은 크기의 도트로 다시 찍습니다.
 * 부드러운 도형이나 회전은 쓰지 않습니다. 움직임도 도트 한 칸씩입니다.
 *
 *   const face = Faces.create(이름);          // 오른쪽을 보는 얼굴. canvas 크기는 Faces.W x Faces.H, 공룡의 도트 한 칸은 Faces.CELL
 *   face.render(기분, { t, open, eager, burst, bubble, body });
 *     기분: 'easy' | 'normal' | 'hard'
 *     t 흐르는 시간(1/60초), open 입을 벌린 정도 0~1, eager 골라서 흥분한 정도 0~1, burst 콧방울이 터진 뒤 지난 시간
 *     bubble 콧방울 크기 배율, body 몸통도 그릴지
 */
const Faces = (() => {
    'use strict';

    const W = 146, H = 120, CELL = 6, LEFT = -12, TOP = -9; // 공룡 그림의 (0, 0)이 놓이는 자리
    const COLORS = { // 테두리, 어두운 살, 밝은 살
        mort: ['#382121', '#a04345', '#bc4d4f'],
        doux: ['#213038', '#437da0', '#4d92bc'],
        tard: ['#4a3b1f', '#e5ab3d', '#fdc760'],
        vita: ['#323821', '#88a043', '#9fbc4d']
    };
    // 그림마다 머리가 놓인 칸이 조금씩 다릅니다
    const HEAD_X = { mort: 2 }, EYE_Y = { doux: 6 };
    const WHITE = '#ffffff', MOUTH = '#601a26', TONGUE = '#e8607a', BLUSH = '#f08c7a', PUFF = '#fff6dc';
    const WATER = '#8fd3ff', WATER_EDGE = '#4a94d0';

    const sprites = {};
    for (const name in COLORS) {
        sprites[name] = new Image();
        sprites[name].src = `assets/${name}.png`;
    }

    function create(name) {
        const [ink, dark, light] = COLORS[name], sprite = sprites[name];
        const headX = HEAD_X[name] || 0, eyeY = EYE_Y[name] || 7;
        const canvas = document.createElement('canvas');
        canvas.width = W;
        canvas.height = H;
        const g = canvas.getContext('2d');
        const box = (color, x, y, w = 1, h = 1) => { g.fillStyle = color; g.fillRect(x, y, w, h); };

        function render(mood, { t = 0, open = 0, eager = 0, burst = -1, bubble = 1, body = true } = {}) {
            const easy = mood === 'easy', hard = mood === 'hard';
            const breath = Math.sin(t / 24);
            const popped = easy && burst >= 0 && burst < 50;
            g.setTransform(1, 0, 0, 1, 0, 0);
            g.clearRect(0, 0, W, H);
            g.imageSmoothingEnabled = false;
            g.setTransform(CELL, 0, 0, CELL, LEFT, TOP);
            if (body) g.drawImage(sprite, 0, 12, 24, 12, -headX, 12, 24, 12);
            face.drop = breath < (easy ? 0 : -.5) ? 1 : 0;
            g.translate(0, face.drop); // 숨 쉴 때 머리가 한 칸 내려갑니다
            g.drawImage(sprite, 0, 0, 24, 12, -headX, 0, 24, 12);

            // 입. 게임에서 고기를 물 때처럼 앞이 트이고, 벌릴수록 아래턱이 한 칸씩 내려갑니다
            const gap = open < .12 ? 0 : open < .5 ? 1 : open < .8 ? 2 : 3;
            if (gap) {
                g.clearRect(17, 9, 1, 3);
                box(ink, 13, 8, 5);
                box(MOUTH, 13, 9, 5, gap + 1);
                box(light, 12, 10 + gap, 5);
                box(ink, 17, 10 + gap);
                box(ink, 12, 11 + gap, 5);
                if (gap > 1) box(TONGUE, 14, 9 + gap, 3);
                if (hard) box(WHITE, 13, 9, 5); // 이빨은 한 줄로. 띄엄띄엄 찍으면 어두운 입 속의 눈처럼 보입니다
            } else {
                box(ink, 13, 9, 5);
                if (hard) box(WHITE, 13, 10, 5); // 이를 악문 입
            }

            // 눈. 원래 눈은 세 칸짜리 흰자에 두 칸짜리 눈동자입니다
            box(dark, 8, eyeY, 3, 3);
            if (name === 'doux' && (easy || hard)) box(dark, 10, 5); // 원래 눈 위에 붙어 있던 점. 표정이 바뀌면 눈썹 위에 따로 뜹니다
            box(BLUSH, 8, eyeY + 3, 2);
            if (popped) {                         // 방울이 터져서 게슴츠레 뜹니다
                box(ink, 8, eyeY + 1, 3);
                box(WHITE, 8, eyeY + 2, 3);
                box(ink, 9, eyeY + 2);
            } else if (easy) {
                box(ink, 8, eyeY + 1, 3);
            } else if (t % 190 < 8) box(ink, 8, eyeY + 1, 3);
            else {
                box(WHITE, 8, eyeY, 3, 3);
                // 배고프면 가끔 앞을 힐끔거리고, 굶주리면 눈동자가 떨립니다
                const look = hard ? Math.floor(t / 6) % 2 : eager > .5 && t % 120 > 60 ? 1 : 0;
                box(ink, 9 + look, eyeY, 1, hard ? 3 : 2);
                if (hard) {                       // 힘줘서 내리깐 눈썹
                    box(ink, 7, eyeY - 1, 2);
                    box(ink, 8, eyeY, 4);
                }
            }

            if (easy) {
                const n = 1 + Math.round((breath + 1) / 2 * 4.5 * bubble);
                if (burst < 0 || burst > 60) {
                    const y = 8 - Math.floor(n / 2);
                    if (n < 4) box(WATER, 18, y, n, n);
                    else {
                        box(WATER_EDGE, 19, y, n - 2, n);
                        box(WATER_EDGE, 18, y + 1, n, n - 2);
                        box(WATER, 19, y + 1, n - 2, n - 2);
                    }
                    if (n > 1) box(WHITE, n < 4 ? 18 : 19, n < 4 ? y : y + 1);
                } else if (burst < 12) {
                    const r = 1 + Math.floor(burst / 6);
                    for (const [x, y] of [[-r, -r], [r, -r], [-r, r], [r, r]]) box(WATER, 20 + x, 7 + y);
                }
            } else {                              // 침
                const long = 2 + Math.floor(t % 80 / 80 * (hard ? 3 : 2));
                box(WATER, 17, 10 + gap, 1, long);
            }
            if (hard) {                           // 콧김
                const p = Math.floor(t % 56 / 7);
                if (p < 4) { box(PUFF, 19 + p, 7, p < 2 ? 2 : 1); box(PUFF, 20 + p, 6); }
            }
        }

        const face = { canvas, render, drop: 0 };
        return face;
    }

    return { create, W, H, CELL, COLORS, loaded: Promise.all(Object.values(sprites).map(s => s.decode())) };
})();
