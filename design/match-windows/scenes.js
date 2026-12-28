/**
 * 결과 창과 일시정지 창 시안의 움직이는 그림. 1280x720 캔버스에 그립니다.
 *   const scene = MatchScenes.start(canvas, 이름, { win, urls });   scene.replay(), scene.stop()
 *   이름: push(밀어내기), tug(줄다리기), rest(대결 판 휴식), feast(모닥불), center(가운데 모닥불), side(색판과 모닥불), burnt(타 버린 고기), nap(낮잠), race(기록 달리기), faces(배고픈 표정 후보)
 *   win: 'p1' | 'p2' | 'draw'. hungry: 진 공룡의 표정. 0 침 꼴깍, 1 울먹울먹, 2 풀 죽음
 */
window.MatchScenes = (() => {
    'use strict';
    const W = 1280, H = 720, INK = '#14283f', CREAM = '#fff6dc', BLUE = '#1c6fd1', RED = '#c93a26';
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    const NORMAL = 0, SMUG = 1, SHOCK = 2, ANGRY = 3, HUNGRY = 4; // HUNGRY만 hungry.png에서 가져옵니다
    const SEAM = [[448, -10], [410, 118], [426, 124], [386, 262], [402, 268], [352, 460]].map(([x, y]) => [x * 1.6, y * 1.6]);
    const CAST = { p1: 'mort', p2: 'doux' };
    const COLUMN = { mort: 0, doux: 1 };
    const SKIN = { mort: ['#382121', '#a04345', 7, 10], doux: ['#213038', '#437da0', 6, 8] }; // 테두리, 눈가 살, 눈의 줄과 칸
    const clamp = v => Math.min(1, Math.max(0, v));
    const ease = v => { v = clamp(v); return v * v * (3 - 2 * v); };

    const MEAT = ['...ooooo...', 'ooorhrrrooo', 'oworhrrrowo', 'owwrrrrdwwo', 'oworrrddowo', 'ooorrdddooo', '...ooooo...'];
    const cook = colors => {
        const c = document.createElement('canvas');
        c.width = 11; c.height = 7;
        const g = c.getContext('2d');
        MEAT.forEach((row, y) => [...row].forEach((k, x) => { if (k !== '.') { g.fillStyle = colors[k]; g.fillRect(x, y, 1, 1); } }));
        return c;
    };
    const meat = cook({ o: '#2b181c', w: '#fff4dc', r: '#c45434', h: '#f09660', d: '#923628' });
    const coal = cook({ o: '#0e0b10', w: '#8d8494', r: '#2c2630', h: '#5a505f', d: '#1d1820' });

    function start(canvas, name, { win = 'p1', hungry = 0, urls }) {
        const g = canvas.getContext('2d');
        canvas.width = W; canvas.height = H;
        const load = url => { const i = new Image(); i.src = url; return i; };
        const faces = load(urls.faces), hungers = load(urls.hungry);
        const back = { feast: urls.night, center: urls.night, side: urls.night, burnt: urls.night, nap: urls.day }[name];
        const scenery = back && load(back);
        const box = (color, x, y, w, h) => { g.fillStyle = color; g.fillRect(x, y, w, h); };

        /** 공룡 하나. x는 몸 가운데, floor는 발바닥, dot은 도트 한 칸의 크기. 안쪽 그림은 도트 단위로 paint에서 더 그립니다 */
        function dino(id, x, floor, dot, { left = false, face = NORMAL, t = 0, hop = 0, bite = null, sleep = -1 } = {}) {
            const who = CAST[id];
            if (!faces.naturalWidth) return;
            const frame = calm.matches ? 0 : Math.floor(t / 11) % 4, drop = frame === 2 ? 1 : 0;
            const [ink, flesh, eye, at] = SKIN[who];
            const sx = COLUMN[who] * 96 + frame * 24, sy = face * 24;
            g.save();
            g.imageSmoothingEnabled = false;
            g.translate(x, floor - hop);
            g.scale(left ? -dot : dot, dot);
            g.translate(-12, -21);
            if (face === HUNGRY) g.drawImage(hungers, sx, hungry * 24, 24, 24, 0, 0, 24, 24);
            else g.drawImage(faces, sx, sy, 24, 24, 0, 0, 24, 24);
            g.translate(0, drop);
            const dots = (color, a, b, w = 1, h = 1) => { g.fillStyle = color; g.fillRect(a, b, w, h); };
            if (sleep >= 0) { // 감은 눈
                dots(flesh, at, eye, 3, 3);
                if (who === 'doux') dots(flesh, 10, 5);
                dots(ink, at, eye + 1, 3);
            }
            if (sleep >= 0) { // 콧방울
                const n = 2 + Math.round((Math.sin(sleep / 26) + 1) * 1.6), nose = who === 'mort' ? 20 : 19;
                if (n < 4) dots('#8fd3ff', nose, 8 - (n >> 1), n, n);
                else {
                    dots('#4a94d0', nose + 1, 8 - (n >> 1), n - 2, n);
                    dots('#4a94d0', nose, 9 - (n >> 1), n, n - 2);
                    dots('#8fd3ff', nose + 1, 9 - (n >> 1), n - 2, n - 2);
                }
                dots('#ffffff', nose + (n < 4 ? 0 : 1), 8 - (n >> 1) + (n < 4 ? 0 : 1));
            }
            if (bite) { // 게임의 drawBite와 같은 방법. 턱만 한 칸 오르내립니다
                const copy = (a, b, w, h, c, d, cw = w, ch = h) => g.drawImage(faces, COLUMN[who] * 96 + a, b, w, h, c, d, cw, ch);
                const chew = bite.chew ? 1 : 0;
                dots('#601a26', 13, 9, 5, 3 + chew);
                if (bite.width > 0) {
                    g.save();
                    g.beginPath(); g.rect(14, 0, 30, 30); g.clip();
                    if (bite.turned) { g.translate(15 + bite.width, 0); g.scale(-1, 1); g.drawImage(meat, 0, 7); }
                    else g.drawImage(meat, 15, 7);
                    g.restore();
                }
                copy(12, 4, 7, 4, 12, 4);
                dots(ink, 13, 8, 6, 1);
                copy(15, 9, 1, 1, 12, 12 + chew, 5, 1);
                dots(ink, 17, 12 + chew);
                dots(ink, 13, 13 + chew, 4, 1);
            }
            g.restore();
        }

        /** 입에서 떨어지는 물방울. from은 떨어지기 시작하는 자리 */
        function drip(x, y, floor, dot, t, every = 96) {
            const p = calm.matches ? .3 : (t % every) / every;
            if (p > .6) return;
            const q = p / .6;
            box('#aae2ff', x - dot / 2, Math.floor((y + (floor - y - dot) * q * q) / dot) * dot, dot, dot * 1.5);
        }

        function meatAt(img, x, y, dot) {
            g.imageSmoothingEnabled = false;
            g.drawImage(img, Math.round(x - 5.5 * dot), Math.round(y - 7 * dot), 11 * dot, 7 * dot);
        }

        function cover(image) { if (image.naturalWidth) { g.imageSmoothingEnabled = true; g.drawImage(image, 0, 0, W, H); } else box('#26305e', 0, 0, W, H); }

        // ---------- 대결 판 ----------
        let bare = false;
        const panels = {};
        function panel(id) { // 색판과 도트 무늬는 한 번만 그려 둡니다
            if (panels[id]) return panels[id];
            const c = panels[id] = document.createElement('canvas');
            c.width = W; c.height = H;
            const p = c.getContext('2d');
            p.fillStyle = id === 'p1' ? BLUE : RED;
            p.fillRect(0, 0, W, H);
            p.fillStyle = 'rgba(10,20,50,.2)';
            for (let r = 0; r < 14; r++) for (let k = 0; k < 52; k++) {
                const size = 5 + r * 1.2;
                p.fillRect(k * 26 + (r % 2) * 13, 330 + r * 26, size, size);
            }
            return c;
        }
        function split(shift, floor) {
            g.drawImage(panel('p2'), 0, 0);
            g.save();
            g.beginPath();
            for (const [x, y] of SEAM) g.lineTo(x + shift, y);
            g.lineTo(-10, H + 20); g.lineTo(-10, -20);
            g.clip();
            g.drawImage(panel('p1'), 0, 0);
            g.restore();
            g.beginPath();
            for (const [x, y] of SEAM) g.lineTo(x + shift, y);
            g.strokeStyle = CREAM; g.lineWidth = 14; g.stroke();
            box(INK, 0, floor, W, H - floor);
        }

        const scenes = {
            push(t) { // 이긴 쪽이 판을 밀어내고 고기를 뜯습니다
                const p1 = win !== 'p2', dir = p1 ? 1 : -1, loser = p1 ? 'p2' : 'p1';
                const shove = ease((t - 34) / 26);
                split(dir * 236 * shove, 604);
                const arrive = 1 - ease(t / 16);
                const bigX = p1 ? 610 : 670, smallX = p1 ? 1092 : 188;
                const x0 = p1 ? 350 : 930, x1 = p1 ? 930 : 350;
                dino(win, x0 + (bigX - x0) * shove - dir * 500 * arrive, 604, 8 + 5 * shove,
                    { left: !p1, face: SMUG, t, bite: { width: 11, chew: t > 90 && Math.floor(t / 14) % 2 } });
                const sx = x1 + (smallX - x1) * shove + dir * 500 * arrive;
                dino(loser, sx, 604, 8 - 1 * shove, { left: p1, face: t < 60 ? SHOCK : HUNGRY, t });
                if (t > 70 && hungry === 0) drip(sx - dir * (loser === 'p1' ? 5.5 : 4.5) * 7, 604 - 8 * 7, 604, 7, t);
            },
            tug(t) { // 같은 고기를 양쪽에서 물고 끕니다
                split(75, 604);
                const pull = calm.matches ? 0 : Math.round(Math.sin(t / 30) * 1.6) * 12, dot = 12, come = 1 - ease(t / 18);
                const a = 640 - 8.5 * dot + pull;
                dino('p2', a + 17 * dot + 520 * come, 604, dot, { left: true, face: ANGRY, bite: { width: 0 } });
                dino('p1', a - 520 * come, 604, dot, { face: ANGRY, bite: { width: 11 } });
                // 오른쪽 공룡의 윗주둥이가 고기의 다른 쪽 끝을 덮게 한 번 더 겹칩니다
                g.save();
                g.beginPath(); g.rect(a + 12.2 * dot + 520 * come, 0, W, H); g.clip();
                dino('p2', a + 17 * dot + 520 * come, 604, dot, { left: true, face: ANGRY, bite: { width: 11 } });
                g.restore();
            },
            rest(t) {
                const away = 1 - ease(t / 16);
                split(75, 604);
                dino('p1', 440 - 600 * away, 604, 8, { t: t * .6, sleep: t });
                dino('p2', 840 + 600 * away, 604, 8, { left: true, t: t * .6 + 20, sleep: t + 60 });
            },
            faces(t) { // 배고픈 표정 후보 셋을 네 공룡으로
                box(RED, 0, 0, W, H);
                if (!hungers.naturalWidth) return;
                const frame = calm.matches ? 0 : Math.floor(t / 11) % 4;
                g.imageSmoothingEnabled = false;
                for (let row = 0; row < 3; row++) {
                    if (row === 1) box('#b23222', 0, 240, W, 240);
                    for (let c = 0; c < 4; c++) g.drawImage(hungers, c * 96 + frame * 24, row * 24, 24, 24, 330 + c * 236, row * 240 + 16, 216, 216);
                }
            },
            // ---------- 모닥불 ----------
            fire(t, x, floor, high = 1) {
                const f = calm.matches ? 0 : Math.floor(t / 8), d = 8;
                const light = g.createRadialGradient(x, floor - 50, 10, x, floor - 50, 330);
                light.addColorStop(0, 'rgba(255,176,74,.62)'); light.addColorStop(.45, 'rgba(255,140,50,.24)'); light.addColorStop(1, 'rgba(255,120,40,0)');
                g.fillStyle = light; g.fillRect(x - 330, floor - 380, 660, 372);
                const flame = (color, widths, wobble) => widths.forEach((w, i) => {
                    const lean = i > widths.length / 2 ? [0, 1, 0, -1][(f + i + wobble) % 4] : 0;
                    box(color, x + (lean - w / 2) * d, floor - (i + 2) * d, w * d, d);
                });
                const grow = [0, 1, 0, 1][f % 4];
                flame('#e5482b', [8, 9, 9, 8, 7, 5, 4, 3, 2, 1].slice(0, Math.round(9 * high) + grow), 0);
                flame('#ff9a2e', [6, 7, 7, 5, 4, 3, 2].slice(0, Math.round(6 * high) + grow), 1);
                flame('#ffe07a', [4, 4, 3, 2].slice(0, 3 + grow), 2);
                box('#3a2216', x - 6 * d, floor - d, 12 * d, d);
                box('#7a4a2c', x - 5 * d, floor - 2 * d, 4 * d, d); box('#7a4a2c', x + d, floor - 2 * d, 4 * d, d);
            },
            feast(t) { // 이긴 공룡이 고기를 먹어 치우고, 진 공룡은 불 건너에서 침만 흘립니다
                if (!bare) cover(scenery);
                const winX = 1128, loseX = 690, floor = 664, dot = 10, loser = win === 'p1' ? 'p2' : 'p1';
                scenes.fire(t, 905, floor);
                const eaten = Math.min(8, Math.max(0, Math.floor((t - 80) / 42)));
                const eating = t > 60 && eaten < 8, full = eaten >= 8;
                dino(loser, loseX, floor, dot, { face: HUNGRY, t });
                if (hungry === 0) drip(loseX + (loser === 'p1' ? 55 : 45), floor - 80, floor, dot, t);
                if (full) {
                    dino(win, winX, floor, dot, { left: true, t: t * .7, sleep: t });
                    bone(1000, floor, 7);
                } else dino(win, winX, floor, dot, { left: true, face: SMUG, t: 0, bite: { width: 11 - eaten, turned: true, chew: eating && Math.floor(t / 10) % 2 } });
            },
            center(t) { // 모닥불을 화면 가운데로 옮기고 땅을 올려 아래에 버튼 자리를 둡니다. P1은 늘 왼쪽입니다
                const up = 88;
                g.save();
                g.translate(0, -up);
                cover(scenery);
                if (scenery.naturalWidth) for (let y = 0; y < 3; y++) for (let x = -1; x < 1; x++) {
                    const s = scenery.naturalHeight / H;
                    g.drawImage(scenery, 0, 684 * s, W * s, 32 * s, x * W + (y + 1) * 404, 716 + y * 32, W, 32);
                }
                if (win === 'p1') { g.translate(W, 0); g.scale(-1, 1); }
                g.translate(-267, 0);
                bare = true;
                scenes.feast(t);
                bare = false;
                g.restore();
            },
            side(t) { // 이긴 쪽 색의 판이 왼쪽에 서고, 오른쪽에서 고기를 먹습니다
                scenes.feast(t);
                const slide = -620 * (1 - ease(t / 16));
                g.save();
                g.translate(slide, 0);
                g.beginPath();
                const edge = [[548, -10], [502, 188], [524, 198], [472, 426], [494, 436], [430, 730]];
                for (const [x, y] of edge) g.lineTo(x, y);
                g.lineTo(-700, 730); g.lineTo(-700, -10);
                g.save(); g.clip(); g.drawImage(panel(win), 0, 0); g.restore();
                g.beginPath();
                for (const [x, y] of edge) g.lineTo(x, y);
                g.strokeStyle = CREAM; g.lineWidth = 14; g.stroke();
                g.restore();
            },
            burnt(t) { // 둘이 다투는 사이 고기가 타 버렸습니다
                cover(scenery);
                const floor = 664, black = t > 70;
                scenes.fire(t, 905, floor, black ? .75 : 1);
                box('#7a4a2c', 836, floor - 148, 8, 148); box('#7a4a2c', 966, floor - 148, 8, 148);
                box('#5a3520', 820, floor - 136, 170, 8);
                meatAt(black ? coal : meat, 905, floor - 104, 8);
                if (black && !calm.matches) for (let i = 0; i < 4; i++) {
                    const p = ((t / 130) + i / 4) % 1;
                    g.globalAlpha = .55 * Math.sin(Math.PI * p);
                    box('#d8d3e0', 880 + i * 16 + Math.round(p * 3) * 8 * (i % 2 ? 1 : -1), floor - 170 - Math.round(p * 14) * 8, 16, 16);
                    g.globalAlpha = 1;
                }
                const face = !black ? ANGRY : SHOCK, jump = black ? Math.max(0, 4.6 * (t - 70) - .36 * (t - 70) ** 2) : 0;
                dino('p1', 690, floor, 10, { face, t, hop: calm.matches ? 0 : jump });
                dino('p2', 1120, floor, 10, { face, t: t + 9, left: true, hop: calm.matches ? 0 : jump });
            },
            nap(t) {
                cover(scenery);
                dino('p1', 690, 664, 10, { t: t * .6, sleep: t });
                dino('p2', 1120, 664, 10, { left: true, t: t * .6 + 20, sleep: t + 60 });
                meatAt(meat, 905, 664, 9);
            },
            // ---------- 기록 달리기 ----------
            race(t, scores) {
                box(INK, 0, 0, W, H);
                const start = 150, full = 780;
                ['p1', 'p2'].forEach((id, row) => {
                    const top = 148 + row * 232, floor = top + 180;
                    g.save();
                    g.beginPath(); g.rect(0, top, W, 212); g.clip();
                    g.drawImage(panel(id), 0, 0, W, H - 1, 0, top - 360, W, H - 1);
                    box('rgba(10,20,50,.42)', 0, floor, W, 40);
                    g.restore();
                    const time = scores[id] / 10, now = Math.min(time, Math.max(0, t - 20) / 3), end = now >= time;
                    const x = start + full * now / 60;
                    box('#ffd23f', start, floor + 10, x - start, 12);
                    for (let s = 0; s <= 60; s += 10) box(s <= now ? '#fff6dc' : 'rgba(255,255,255,.45)', start + full * s / 60 - 3, floor + 6, 6, 20);
                    const last = Math.max(scores.p1, scores.p2) / 10 * 3 + 20, won = id === win;
                    if (!end) return runner(id, x, floor, 7, t);
                    const face = win === 'draw' ? ANGRY : won ? SMUG : t < last ? SHOCK : HUNGRY;
                    const since = t - last, hop = won && !calm.matches && since < 60 ? Math.abs(Math.sin(since / 60 * Math.PI * 2)) * 14 : 0;
                    dino(id, x, floor, 7, { face, t, hop, bite: won ? { width: 11, chew: since > 60 && Math.floor(t / 14) % 2 } : null });
                });
            }
        };
        /** 이긴 쪽에게 갈 때까지 달리는 모습. 게임의 달리기 그림을 씁니다 */
        const runs = { p1: load(urls.mort), p2: load(urls.doux) };
        function runner(id, x, floor, dot, t) {
            if (!runs[id].naturalWidth) return;
            g.imageSmoothingEnabled = false;
            g.drawImage(runs[id], (4 + Math.floor(t / 5) % 6) * 24, 0, 24, 24, x - 12 * dot, floor - 21 * dot, 24 * dot, 24 * dot);
        }
        function bone(x, floor, d) {
            const y = floor - 5 * d;
            box('#2b181c', x - 5 * d, y, 3 * d, 5 * d); box('#2b181c', x + 2 * d, y, 3 * d, 5 * d); box('#2b181c', x - 3 * d, y + d, 6 * d, 3 * d);
            box('#fff4dc', x - 4 * d, y + d, d, d); box('#fff4dc', x - 4 * d, y + 3 * d, d, d); box('#fff4dc', x + 3 * d, y + d, d, d); box('#fff4dc', x + 3 * d, y + 3 * d, d, d);
            box('#fff4dc', x - 4 * d, y + 2 * d, 8 * d, d);
        }

        let zero = performance.now(), id = 0, scores = { p1: 427, p2: 268 };
        const LAST = { push: 200, tug: 60, rest: 60, feast: 900, center: 900, side: 900, burnt: 200, nap: 60, race: 400, faces: 0 }[name];
        function paint(now) {
            id = requestAnimationFrame(paint);
            const t = calm.matches ? LAST : (now - zero) / 1000 * 60;
            g.setTransform(1, 0, 0, 1, 0, 0);
            scenes[name](Math.max(0, t), scores);
        }
        id = requestAnimationFrame(paint);
        return {
            replay() { zero = performance.now(); },
            set(next) { win = next.win || win; hungry = next.hungry ?? hungry; scores = next.scores || scores; },
            stop() { cancelAnimationFrame(id); }
        };
    }
    return { start };
})();
