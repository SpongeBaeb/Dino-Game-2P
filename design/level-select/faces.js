/**
 * 큰 공룡 얼굴. 배부른 얼굴, 배고픈 얼굴, 굶주린 얼굴
 *
 * 작은 캔버스에 도형으로 그린 뒤 공룡 색 몇 가지로만 다시 칠해서 도트 그림으로 만듭니다.
 * 색은 assets/<이름>.png에서 가져온 네 공룡의 색 그대로입니다.
 *
 *   const face = Faces.create(이름);          // 오른쪽을 보는 얼굴. canvas 크기는 Faces.W x Faces.H 도트
 *   face.render(기분, { t, open, eager, burst });
 *     기분: 'easy' | 'normal' | 'hard'
 *     bubble 콧방울 크기 배율, body 목과 몸통을 그릴지, tilt 고개를 든 각도(음수면 위로)
 *     t 흐르는 시간(1/60초), open 입을 벌린 정도 0~1, eager 골라서 흥분한 정도 0~1, burst 콧방울이 터진 뒤 지난 시간
 */
const Faces = (() => {
    'use strict';

    const W = 146, H = 120, OX = 20, OY = 20;
    const COLORS = { // 테두리, 어두운 살, 밝은 살, 볏
        mort: ['#382121', '#a04345', '#bc4d4f', '#4b9a27'],
        doux: ['#213038', '#437da0', '#4d92bc', '#9a2890'],
        tard: ['#4a3b1f', '#e5ab3d', '#fdc760', '#2379ea'],
        vita: ['#323821', '#88a043', '#9fbc4d', '#c43f31']
    };
    const CREAM = '#fff6dc', WHITE = '#ffffff', MOUTH = '#601a26', TONGUE = '#e8607a', RED = '#d3182f';
    const WATER = '#8fd3ff', WATER_EDGE = '#4a94d0', BELLY = '#ffd7a8', BELLY_DARK = '#d8b78f', BLUSH = '#f08c7a';

    const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

    function create(name) {
        const [ink, dark, light, crest] = COLORS[name];
        const canvas = document.createElement('canvas');
        canvas.width = W;
        canvas.height = H;
        const g = canvas.getContext('2d', { willReadFrequently: true });
        const palette = [ink, dark, light, crest, CREAM, WHITE, MOUTH, TONGUE, RED, WATER, WATER_EDGE, BELLY, BELLY_DARK, BLUSH].map(rgb);
        const nearest = new Map();

        function poly(points) {
            const p = new Path2D();
            points.forEach(([x, y], i) => i ? p.lineTo(x, y) : p.moveTo(x, y));
            p.closePath();
            return p;
        }
        const oval = (x, y, rx, ry) => { const p = new Path2D(); p.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); return p; };
        const fill = (path, color) => { g.fillStyle = color; g.fill(path); };
        const stroke = (path, color, width) => { g.strokeStyle = color; g.lineWidth = width; g.stroke(path); };
        const line = (points, color, width) => {
            const p = new Path2D();
            points.forEach(([x, y], i) => i ? p.lineTo(x, y) : p.moveTo(x, y));
            stroke(p, color, width);
        };
        const inside = (path, paint) => { g.save(); g.clip(path); paint(); g.restore(); };

        /** 섞인 색을 가장 가까운 색으로 바꿔 도트로 만듭니다 */
        function dots() {
            const image = g.getImageData(0, 0, W, H), d = image.data;
            for (let i = 0; i < d.length; i += 4) {
                if (d[i + 3] < 128) { d[i + 3] = 0; continue; }
                const key = d[i] << 16 | d[i + 1] << 8 | d[i + 2];
                let best = nearest.get(key);
                if (!best) {
                    let low = Infinity;
                    for (const c of palette) {
                        const far = (c[0] - d[i]) ** 2 + (c[1] - d[i + 1]) ** 2 + (c[2] - d[i + 2]) ** 2;
                        if (far < low) { low = far; best = c; }
                    }
                    nearest.set(key, best);
                }
                [d[i], d[i + 1], d[i + 2]] = best;
                d[i + 3] = 255;
            }
            // 색이 섞이던 자리에 한 점씩 남은 얼룩을 옆 색으로 지웁니다
            const px = new Uint32Array(d.buffer);
            for (let i = W + 1; i < px.length - W - 1; i++) {
                if (px[i] !== px[i - 1] && px[i] !== px[i + 1] && px[i] !== px[i - W] && px[i] !== px[i + W]) px[i] = px[i - 1];
            }
            g.putImageData(image, 0, 0);
        }

        function render(mood, { t = 0, open = 0, eager = 0, burst = -1, bubble = 1, body: hasBody = true, tilt = 0 } = {}) {
            const easy = mood === 'easy', hard = mood === 'hard';
            const breath = Math.sin(t / 24);
            g.setTransform(1, 0, 0, 1, 0, 0);
            g.clearRect(0, 0, W, H);
            g.lineJoin = g.lineCap = 'round';
            g.translate(OX, OY + (easy ? 3 + breath * 2 : 0));
            if (tilt) { g.translate(22 - tilt * 24, 44); g.rotate(tilt); g.translate(-22, -44); }

            // 머리와 턱은 한 덩어리입니다. 턱을 따로 끼우면 기계처럼 보여서, 입을 벌리면 턱선만 말랑하게 늘어납니다
            const gap = open > .12 ? 4 + open * 15 : 0, chin = 41 + open * 11;
            const head = new Path2D(`M1 13 Q1 -5 19 -5 H42 Q53 -5 57 5 H68 Q82 6 82 19 Q82 26 79 30 Q79 ${chin} 64 ${chin} H50 Q42 ${chin} 37 47 H6 Q1 46 1 38 Z`);
            const front = easy ? [[44, 56], [66, 72], [74, 90], [72, 110]] : hard ? [[36, 60], [35, 78], [40, 110]] : [[40, 60], [48, 80], [50, 110]];
            const body = poly([[6, 38], [37, 38], ...front, [-4, 110], [4, 80]]);
            const spikes = [[8, 0], [20, 1], [32, 2]].map(([y, d]) => new Path2D(`M4 ${y - 6} Q${-10 + d} ${y - 6} ${-8 + d} ${y + 1} Q${-7 + d} ${y + 6} 4 ${y + 6} Z`));
            const parts = hasBody ? [body, head] : [head];

            // 스티커처럼 두른 밝은 테두리
            for (const p of [...parts, ...spikes]) stroke(p, CREAM, 11);
            for (const s of spikes) { stroke(s, ink, 5); fill(s, crest); }
            for (const p of parts) stroke(p, ink, 5); // 테두리를 먼저 다 그려야 목에 이음선이 안 생깁니다
            if (hasBody) {
                fill(body, light);
                inside(body, () => {
                    fill(poly([[-20, 30], [11, 30], [9, 110], [-20, 110]]), dark);
                    const from = hard ? 24 : 26;
                    fill(new Path2D(`M${from - 4} 112 L${from} 66 Q${from + 1} 56 ${from + 12} 56 H90 V112 Z`), BELLY);
                    if (easy) fill(poly([[20, 100], [90, 94], [90, 120], [20, 120]]), BELLY_DARK);
                });
            }
            fill(head, light);
            inside(head, () => {
                fill(poly([[-5, -8], [8, -8], [11, 20], [11, 50], [-5, 50]]), dark);
                line([[48, chin], [66, chin], [78, chin - 8]], dark, 5);
            });
            fill(poly([[70, 11], [74, 11], [74, 15], [70, 15]]), ink);

            // 입
            if (gap) {
                const mouth = new Path2D(`M49 27 Q62 30 76 26 Q77 ${28 + gap} 64 ${28 + gap} Q50 ${28 + gap} 49 27 Z`);
                stroke(mouth, ink, 4);
                fill(mouth, MOUTH);
                inside(mouth, () => fill(oval(61, 30 + gap, 10, gap * .45), TONGUE));
            } else stroke(new Path2D('M46 25 Q50 31 62 30 Q72 30 78 27'), ink, 3);
            // 이빨은 뭉툭하게 몇 개만. 배고픈 얼굴은 덧니 하나, 굶주린 얼굴은 두 개
            if (!easy) for (const x of hard ? [56, 69] : [69]) fill(new Path2D(`M${x - 3} 28 V31 Q${x} 36 ${x + 3} 31 V28 Z`), WHITE);

            // 눈. 눈동자를 크게 그려야 순해 보입니다
            const ex = 26, ey = 17;
            fill(oval(easy ? 32 : 30, 36, 6, 3.5), BLUSH);
            if (easy) {
                if (burst >= 0 && burst < 50) {   // 방울이 터져서 게슴츠레 뜹니다
                    const eye = oval(ex, ey, 12, 11);
                    stroke(eye, ink, 4);
                    fill(eye, WHITE);
                    inside(eye, () => { fill(oval(ex + 3, ey + 5, 7, 8), ink); fill(oval(ex + 6, ey + 5, 2, 2), WHITE); fill(poly([[5, -5], [45, -5], [45, ey + 1], [5, ey + 1]]), light); });
                    line([[ex - 12, ey + 1], [ex + 12, ey + 1]], ink, 3);
                } else stroke(new Path2D(`M${ex - 11} ${ey + 1} Q${ex} ${ey + 13} ${ex + 11} ${ey + 1}`), ink, 4);
                if (burst < 0 || burst > 60) {
                    const r = (5 + (breath + 1) * 5.5) * bubble, bx = 85 + r, by = 13;
                    stroke(oval(bx, by, r, r), WATER_EDGE, 3);
                    fill(oval(bx, by, r, r), WATER);
                    fill(oval(bx - r * .3, by - r * .35, r * .22, r * .22), WHITE);
                } else if (burst < 12) {
                    for (let i = 0; i < 8; i++) {
                        const a = i * Math.PI / 4, r = 10 + burst;
                        line([[95 + Math.cos(a) * r, 13 + Math.sin(a) * r], [95 + Math.cos(a) * (r + 3), 13 + Math.sin(a) * (r + 3)]], WATER, 3);
                    }
                }
            } else {
                const eye = oval(ex, ey, 12, 13);
                const look = 1 + eager * 2;
                if (t % 190 < 8) stroke(new Path2D(`M${ex - 11} ${ey + 2} Q${ex} ${ey + 8} ${ex + 11} ${ey + 2}`), ink, 4);
                else {
                    stroke(eye, ink, 4);
                    fill(eye, WHITE);
                    inside(eye, () => {
                        // 굶주리면 먹을 생각에 눈이 커지고 초롱초롱 떨립니다
                        const jump = hard ? [0, 1, 0, -1][Math.floor(t / 5) % 4] : 0, big = hard ? 1.5 : 0;
                        fill(oval(ex + look, ey + 1, 8 + big, 10 + big), ink);
                        fill(oval(ex + look + 3 + jump, ey - 4, 3.6, 3.6), WHITE);
                        fill(oval(ex + look - 3 + jump, ey + 5, 2, 2), WHITE);
                        if (hard) fill(oval(ex + look + 4 + jump, ey + 5, 1.6, 1.6), WHITE);
                    });
                }
                if (hard) line([[ex - 6, ey - 16], [ex + 12, ey - 11]], ink, 4);   // 잔뜩 힘준 짧은 눈썹
            }

            // 침
            if (!easy) {
                const long = 5 + t % 80 / 80 * (hard ? 18 : 12) * (.5 + eager / 2), y = 29 + gap * .6;
                line([[75, y], [75, y + long]], WATER_EDGE, 5);
                line([[75, y], [75, y + long]], WATER, 3);
            }
            // 콧김
            if (hard) {
                const p = t % 56 / 56;
                if (p < .6) for (const [dx, dy, s] of [[6, 0, 5], [12, -4, 4], [13, 4, 3]]) {
                    const k = 1 - p / .6;
                    fill(oval(84 + dx + p * 12, 12 + dy, s * k + .5, s * k + .5), CREAM);
                }
            }
            dots();
        }

        return { canvas, render };
    }

    return { create, W, H, OX, OY, COLORS };
})();
