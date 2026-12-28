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

            const turn = open * .62;
            const jawPoint = (x, y) => [34 + x * Math.cos(turn) - y * Math.sin(turn), 28 + x * Math.sin(turn) + y * Math.cos(turn)];
            const upper = poly([[4, 46], [1, 38], [1, 11], [7, 3], [17, 0], [76, 0], [83, 5], [84, 21], [79, 27], [44, 27], [39, 32], [38, 46]]);
            const jaw = poly([[-4, -2], [40, 0], [45, 4], [42, 11], [2, 15], [-8, 12]].map(p => jawPoint(...p)));
            const front = easy ? [[44, 56], [66, 72], [74, 90], [72, 110]] : hard ? [[36, 60], [35, 78], [40, 110]] : [[40, 60], [48, 80], [50, 110]];
            const body = poly([[8, 38], [36, 38], ...front, [-4, 110], [4, 80]]);
            const cave = poly([[36, 25], [80, 25], jawPoint(43, 3), jawPoint(0, 3)]);
            const spikes = [[8, 0], [20, 1], [32, 2]].map(([y, d]) => poly([[3, y - 5], [-9 + d, y - 1], [3, y + 7]]));

            // 스티커처럼 두른 밝은 테두리
            for (const p of [...(hasBody ? [body] : []), cave, jaw, upper, ...spikes]) stroke(p, CREAM, 11);

            if (hasBody) {
                stroke(body, ink, 5);
                fill(body, light);
                inside(body, () => {
                    fill(poly([[-20, 30], [18, 30], [14, 110], [-20, 110]]), dark);
                    const from = hard ? 24 : 26;
                    fill(poly([[from, 52], [90, 52], [90, 110], [from - 4, 110]]), BELLY);
                    if (easy) fill(poly([[20, 100], [90, 94], [90, 120], [20, 120]]), BELLY_DARK);
                    if (hard) for (const y of [62, 71, 80]) line([[26, y], [38, y + 2]], BELLY_DARK, 3); // 갈비뼈
                });
            }

            if (open > .04) {
                stroke(cave, ink, 5);
                fill(cave, MOUTH);
                inside(cave, () => {
                    const [tx, ty] = jawPoint(20, -1);
                    g.save();
                    g.translate(tx, ty);
                    g.rotate(turn);
                    fill(oval(0, 0, 17, 5), TONGUE);
                    g.restore();
                });
            }
            stroke(jaw, ink, 5);
            fill(jaw, light);
            inside(jaw, () => line([jawPoint(-8, 13), jawPoint(2, 14), jawPoint(42, 10)], dark, 5));
            if (open > .15) for (let x = 14; x <= 38; x += 8) {
                const h = hard ? 8 : 5;
                fill(poly([jawPoint(x - 3, 1), jawPoint(x, -h), jawPoint(x + 3, 1)]), WHITE);
            }

            for (const s of spikes) { stroke(s, ink, 5); fill(s, crest); }
            stroke(upper, ink, 5);
            fill(upper, light);
            inside(upper, () => {
                fill(poly([[-5, -5], [34, -5], [38, 12], [34, 50], [-5, 50]]), dark);
                fill(poly([[46, 5], [66, 5], [66, 10], [46, 10]]), dark);
                line([[46, 27], [80, 27]], dark, 4);
            });
            fill(poly([[72, 9], [77, 9], [77, 14], [72, 14]]), ink);
            if (open > .15) for (let x = 48; x <= 78; x += 10) {
                const h = hard ? 11 : 7;
                fill(poly([[x - 4, 27], [x, 27 + h], [x + 4, 27]]), WHITE);
            }

            // 눈
            const ex = 20, ey = 17;
            if (easy) {
                fill(oval(31, 29, 6, 3.5), BLUSH);
                const lid = burst >= 0 && burst < 50;
                if (lid) {                        // 방울이 터져서 한쪽 눈만 게슴츠레 뜹니다
                    const eye = oval(ex, ey, 10, 8);
                    stroke(eye, ink, 4);
                    fill(eye, WHITE);
                    inside(eye, () => { fill(oval(ex + 4, ey + 4, 3, 5), ink); fill(poly([[5, 0], [36, 0], [36, ey + 1], [5, ey + 1]]), dark); });
                    line([[ex - 10, ey + 1], [ex + 10, ey + 1]], ink, 3);
                } else {
                    { const lid = new Path2D(`M${ex - 10} ${ey} Q${ex} ${ey + 11} ${ex + 10} ${ey}`); stroke(lid, ink, 4); }
                }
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
                const r = hard ? 12 : 10;
                const eye = oval(ex, ey, r, r);
                if (hard) line([[ex - 9, ey + 17], [ex, ey + 20], [ex + 9, ey + 17]], ink, 2); // 다크서클
                const blink = !hard && t % 190 < 8;
                if (blink) line([[ex - 9, ey + 1], [ex + 9, ey + 1]], ink, 4);
                else {
                    stroke(eye, ink, 4);
                    fill(eye, WHITE);
                    inside(eye, () => {
                        if (!hard) {
                            const look = 3 + eager * 2;
                            fill(oval(ex + look, ey, 4, 7), ink);
                            fill(oval(ex + look + 1, ey - 3, 1.6, 1.6), WHITE);
                            return;
                        }
                        for (const [a, b, c] of [[[-12, -5], [-6, -4], [-4, -6]], [[-12, 6], [-7, 4], [-5, 6]], [[0, 12], [1, 7], [-1, 6]], [[12, 6], [7, 5], [6, 7]]]) {
                            line([a, b, c].map(([x, y]) => [ex + x, ey + y]), RED, 1.6);
                        }
                        const jump = Math.floor(t / 5) % 4;
                        fill(oval(ex + 3 + [0, 1.4, 0, -1.4][jump], ey + 1 + [1, 0, -1, 0][jump], 2.8, 2.8), ink);
                    });
                }
                if (hard) line([[ex - 11, ey - 15], [ex + 15, ey - 6]], ink, 5);              // 치켜뜬 눈썹
                else line([[ex - 9, ey - 13], [ex + 9, ey - 15 + eager * -1]], ink, 3);
            }

            // 침
            if (!easy && open > .08) {
                const [jx, jy] = jawPoint(40, 6);
                const drop = (x, y, long, w) => {
                    line([[x, y], [x, y + long]], WATER_EDGE, w + 2);
                    line([[x, y], [x, y + long]], WATER, w);
                };
                const beat = t % 80 / 80;
                drop(jx, jy, 5 + beat * (hard ? 18 : 12) * (.5 + eager / 2), 3);
                if (hard) drop(66, 30, 8 + Math.sin(t / 13) * 4, 2);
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
