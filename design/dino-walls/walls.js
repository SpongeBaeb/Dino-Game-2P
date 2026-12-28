/**
 * 공룡별 벽 시안 세 가지. 게임에는 아직 적용하지 않았습니다.
 *   face    공룡 얼굴을 쌓은 탑
 *   element 움직이는 원소 기둥 (용암, 얼음, 번개, 독)
 *   solid   배경의 블렌더 그림처럼 각진 입체 기둥
 *
 *   DinoWalls.draw(ctx, style, char, { x, base, w, h, age, flip }, tick)   js/walls.js의 draw와 같은 좌표
 */
const DinoWalls = (() => {
    'use strict';

    const DOT = 64 / 24, COLS = 10, FRAMES = 8, TAU = Math.PI * 2;
    const SMALL = 15, BIG = 53;

    const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
    const noise = (i, n) => { const v = Math.sin((i + 1) * n) * 43758.5; return v - Math.floor(v); };

    /** paint(x, y)가 돌려준 색을 한 칸씩 찍습니다. */
    function bake(rows, paint) {
        const canvas = canvasOf(COLS, rows), c = canvas.getContext('2d');
        for (let y = 0; y < rows; y++) for (let x = 0; x < COLS; x++) {
            const color = paint(x, y);
            if (color) { c.fillStyle = color; c.fillRect(x, y, 1, 1); }
        }
        return canvas;
    }
    const fromRows = (rows, colors) => bake(rows.length, (x, y) => colors[rows[y][x]]);

    // ---------- 공룡 얼굴 탑 ----------
    // l, s, d: 몸의 밝은 쪽, 기본, 어두운 쪽 / c, C: 주둥이 / g, G: 볏 / o: 테두리
    const SKIN = {
        mort: { o: '#2c1218', l: '#ef7a6c', s: '#c94f4f', d: '#8f3140', c: '#ffdcae', C: '#dda57c', g: '#ffcf3d', G: '#f0731d' },
        doux: { o: '#122442', l: '#93dcf7', s: '#4f9fd0', d: '#2f6c9f', c: '#ffe3c0', C: '#dcae8c', g: '#ffffff', G: '#9fe4ff' },
        tard: { o: '#3d2410', l: '#ffe58c', s: '#f8b83c', d: '#c47a1e', c: '#fff0cf', C: '#e2b184', g: '#6fc3ff', G: '#2a73d6' },
        vita: { o: '#1c2612', l: '#dcf07c', s: '#a4c63e', d: '#67882a', c: '#ffe3bd', C: '#d9ab80', g: '#ff7a8a', G: '#c92f49' }
    };
    const FACE_COLORS = { w: '#ffffff', p: '#17101c', r: '#a32338', t: '#ff8d96', b: '#79d7ff' };
    const EYES = {
        angry: ['oossssoo', 'woossoow', 'wpwsswpw', 'wwwsswww'],
        smug: ['ssssssss', 'ooossooo', 'wppsswpp', 'dwwddwwd'],
        shock: ['swwsswws', 'wwwsswww', 'wpwsswpw', 'swwsswws'],
        side: ['swwsswws', 'wwpsswwp', 'wwpsswwp', 'swwsswws'],
        dizzy: ['pspsspsp', 'spssssps', 'pspsspsp', 'ssssssss'],
        sad: ['ssossoss', 'sowsswos', 'owpsspwo', 'swbssbws']
    };
    const MOUTHS = {
        roar: ['cccccccccC', 'cpcccccpcC', 'rrrrrrrrrr', 'rwrwrwrwrr', 'rrttttttrr', 'rwrwrwrwrr', 'CccccccccC'],
        grin: ['cccccccccC', 'cpcccccpcC', 'cccccccccC', 'owwowwowwo', 'owwowwowwo', 'CooooooooC', 'CcccccccCC'],
        smirk: ['cccccccccC', 'cpcccccpcC', 'cccccccccC', 'ccccccccoC', 'cooooooocC', 'cccwcccccC', 'CcccccccCC'],
        tongue: ['cccccccccC', 'cpcccccpcC', 'cccccccccC', 'coooooooCC', 'ccccttttcC', 'ccccttttcC', 'CccccttcCC'],
        squashed: ['cccccccccC', 'cpcccccpcC', 'cccoooocCC', 'ccorrrrocC', 'corwwwwroC', 'cooooooooC', 'CcccccccCC']
    };
    // 위에서부터 [눈, 입]. 위는 신났고 아래로 갈수록 눌려서 힘듭니다
    const TOWERS = {
        mort: { small: ['angry', 'roar'], big: [['angry', 'roar'], ['smug', 'grin'], ['sad', 'squashed']] },
        doux: { small: ['smug', 'smirk'], big: [['smug', 'smirk'], ['side', 'grin'], ['shock', 'squashed']] },
        tard: { small: ['side', 'tongue'], big: [['shock', 'tongue'], ['side', 'grin'], ['dizzy', 'squashed']] },
        vita: { small: ['side', 'grin'], big: [['angry', 'grin'], ['side', 'tongue'], ['sad', 'squashed']] }
    };
    const CREST = {
        mort: ['..g..g..g.', '.ggg.gggg.', 'gGgGgGGgGg'],
        doux: ['g...gg...g', 'gG.gGGg.Gg', 'gGGgGGgGGg'],
        tard: ['g..gg..g..', 'ggggggggg.', 'GgGGgGGgGG'],
        vita: ['.gg.gg.gg.', 'gggggggggg', 'GGgGGgGGgG']
    };

    function faceRows(char, tower) {
        const out = [...CREST[char]];
        tower.forEach(([eyes, mouth], i) => {
            out.push('oooooooooo');
            const head = ['llllllllss', 'llllssssdd', ...EYES[eyes].map(row => `.${row}.`), 'llssssssdd'];
            if (tower.length === 1) head.splice(0, 2, 'llllllssdd');
            if (tower.length === 1) head.splice(-1);
            const body = [...head, ...(tower.length === 1 ? MOUTHS[mouth].slice(0, 6) : MOUTHS[mouth])];
            for (const row of body) out.push(`o${[...row].slice(1, 9).join('')}o`);
            if (tower.length > 1) out.push(i === tower.length - 1 ? 'odddddddd' + 'o' : 'oGgGGgGGgo');
            if (i === tower.length - 1 && tower.length > 1) out.push('oddddddddo');
        });
        return out;
    }

    const FACE = {};
    for (const char in SKIN) {
        const colors = { ...SKIN[char], ...FACE_COLORS }, { small, big } = TOWERS[char];
        // 눈은 가운데 여덟 칸에 맞추고, 크기에 맞게 위에서부터 자르거나 채웁니다
        const fit = (rows, n) => { while (rows.length < n) rows.splice(rows.length - 1, 0, rows[rows.length - 1]); return rows.slice(0, n); };
        FACE[char] = { small: [fromRows(fit(faceRows(char, [small]), SMALL), colors)], big: [fromRows(fit(faceRows(char, big), BIG), colors)] };
    }

    // ---------- 움직이는 원소 ----------
    const ELEMENTS = {
        /** 솟구치는 용암. 검은 바위 껍질이 가장자리에 붙어 함께 떠오릅니다 */
        mort(rows, f) {
            const phase = f / FRAMES * TAU;
            return (x, y) => {
                const top = 1.6 + 1.5 * Math.sin(x * 1.4 + phase) + (x === 0 || x === 9 ? 1 : 0);
                if (y < top) return null;
                if (y < top + 1) return '#fff2b0';
                const up = y + f * 2 + (x < 5 ? 0 : 4), slab = Math.floor(up / 8) % 2 + (x < 5 ? 0 : 5), crust = .35 + noise(slab, 12.9) * .65;
                const depth = Math.min(x, 9 - x);
                if (x === 0 || x === 9) return '#4a1016';
                if (y > 5 && depth < 1 + crust * 3.2 - (up % 8 === 1 || up % 8 === 7 ? 1 : 0) && up % 8 > 0) return up % 8 < 3 ? '#a8685a' : depth === 1 ? '#4b2527' : '#6e3b36';
                const heat = .55 + .3 * Math.sin(up * TAU / 16 + x * .9) + .22 * Math.sin(x * 2.1 - up * TAU / 8) + depth * .08 - y / rows * .12;
                return heat > .95 ? '#fff2b0' : heat > .66 ? '#ffc02e' : heat > .36 ? '#f9771c' : '#d8341a';
            };
        },
        /** 고기, 물고기 뼈, 알이 통째로 언 얼음 */
        doux(rows, f) {
            const THINGS = [
                { at: rows > SMALL ? 9 : 6, art: ['..ww..', '.wwww.', '..ww..', '.hrrd.', 'hrrrrd', 'hrrrrd', '.rrdd.', '..ww..', '.wwww.'] },
                { at: 24, art: ['.wwww.', 'wwpwww', '.wwww.', '..ww..', 'wwwwww', '..ww..', 'wwwwww', '..ww..', '.wwww.', 'ww..ww'] },
                { at: 40, art: ['..ee..', '.eeqe.', 'eeeeee', 'eqeeee', 'eeeeqe', 'eeeeee', '.eeee.'] }
            ];
            const INSIDE = { w: '#f4fbff', p: '#1c3d70', h: '#f59a7c', r: '#cf5a50', d: '#97405a', e: '#fff0c8', q: '#6db879' };
            const tip = [2, 1, 0, 1, 2, 2, 1, 0, 1, 2];
            return (x, y) => {
                if (y < tip[x]) return null;
                if (x === 0 || x === 9 || y === tip[x]) return '#1b4684';
                for (const { at, art } of THINGS) {
                    const key = art[y - at] && art[y - at][x - 2];
                    if (key && key !== '.') return INSIDE[key];
                }
                const shine = ((x + y - f * 2) % 16 + 16) % 16;
                if (shine < 2) return '#ffffff';
                if (y > 4 && (y + 3) % 17 === 0) return '#3f8fd0';
                if (y > 4 && (y + 2) % 17 === 0) return '#e4faff';
                return x === 1 ? '#e4faff' : x === 8 ? '#5cb1e8' : x > 5 ? '#8ed6f8' : '#b4e9ff';
            };
        },
        /** 먹구름 속에서 갈라지는 번개 */
        tard(rows, f) {
            const side = Math.floor(f / 2);
            const bolt = (y, seed) => {
                const k = Math.floor(y / 5), t = (y % 5) / 5, a = 1.8 + noise(k + side * 13 + seed, 78.2) * 5.4, b = 1.8 + noise(k + 1 + side * 13 + seed, 78.2) * 5.4;
                return a + (b - a) * t;
            };
            const puff = [2, 1, 0, 0, 1, 1, 0, 0, 1, 2];
            return (x, y) => {
                if (y < puff[x]) return null;
                if (x === 0 || x === 9 || y === puff[x]) return '#241c48';
                const near = Math.min(Math.abs(x - bolt(y, 0)), y > 8 ? Math.abs(x - bolt(y, 40)) + .5 : 9);
                if (y < 9) return near < .7 && y > 5 ? '#fff6a8' : y < 3 + (x % 3) ? '#a99ad8' : y < 7 ? '#7565b0' : '#4c3f86';
                if (near < .8) return '#ffffff';
                if (near < 1.6) return '#ffec5c';
                if (near < 2.1) return '#f0a01a';
                return (x + y) % 7 === f % 7 ? '#8f74d8' : '#43337e';
            };
        },
        /** 거품이 떠오르고 흘러내리는 독 늪 */
        vita(rows, f) {
            const phase = f / FRAMES * TAU, bubbles = [];
            for (let i = 0; i < rows / 6; i++) bubbles.push({ x: 2 + Math.floor(noise(i, 12.9) * 5), y: ((i * 6 + 5 - f * 6 / FRAMES) % rows + rows) % rows, r: noise(i, 5.1) > .45 ? 1.5 : .8 });
            return (x, y) => {
                const top = 1.5 + 1.3 * Math.sin(x * .9 - phase);
                if (y < top) return null;
                if (x === 0 || x === 9 || y < top + 1) return '#35104f';
                for (const b of bubbles) {
                    const d = Math.hypot(x - b.x - .5, y - b.y);
                    if (d < b.r && y > 4) return x < b.x + .5 && y < b.y ? '#ffffff' : '#d6ff4a';
                    if (b.r > 1 && d < b.r + .9 && y > 4) return '#7fae22';
                }
                const drip = 6 + 4 * noise(x, 3.3) + 2 * Math.sin(phase + x) + (rows > SMALL ? 5 * noise(x, 9.7) : -3);
                if (y < drip) return x < 4 ? '#eaff8a' : y > drip - 1.5 ? '#8fc02a' : '#c4ee3f';
                const swirl = Math.sin(y * TAU / 13 + x * .7 + phase);
                return swirl > .55 ? '#cf7bff' : swirl > -.2 ? '#a644e0' : '#7a2bb8';
            };
        }
    };
    const ELEMENT = {};
    for (const char in ELEMENTS) {
        const frames = rows => Array.from({ length: FRAMES }, (_, f) => bake(rows, ELEMENTS[char](rows, f)));
        ELEMENT[char] = { small: frames(SMALL), big: frames(BIG) };
    }

    // ---------- 각진 입체 기둥 ----------
    const FINE = 5, PAD = 8; // 게임 1px을 몇 칸으로 그릴지, 둘레의 여백(px)
    const LIGHT = (() => { const v = [-.55, .55, .63], n = Math.hypot(...v); return v.map(a => a / n); })();

    function mix(a, b, t) {
        const n = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
        const [p, q] = [n(a), n(b)];
        return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * t))})`;
    }

    /** 면 하나. 점은 [x, y(위로), z(앞으로)], tones는 [그늘, 기본, 빛] */
    function facet(c, points, tones, glow = 0) {
        const [a, b, d] = points;
        const u = b.map((v, i) => v - a[i]), v = d.map((q, i) => q - a[i]);
        let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const size = Math.hypot(...n) || 1;
        n = n.map(q => q / size);
        if (n[2] < 0) n = n.map(q => -q);
        const lit = Math.max(glow, Math.min(1, .5 + .55 * (n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2] - .45) * 1.6));
        const color = lit < .5 ? mix(tones[0], tones[1], lit * 2) : mix(tones[1], tones[2], lit * 2 - 1);
        c.beginPath();
        points.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, -y));
        c.closePath();
        c.fillStyle = c.strokeStyle = color;
        c.lineWidth = .25;
        c.lineJoin = 'round';
        c.fill();
        c.stroke();
    }

    /** 둘레가 각진 기둥. rings는 아래부터 [높이, 반지름, 가운데 x], tone(i)는 층마다의 색 */
    function prism(c, rings, sides, tone, { turn = 0, rough = 0, tip = null, seed = 1 } = {}) {
        const loop = ([y, r, cx = 0], i) => Array.from({ length: sides }, (_, k) => {
            const a = turn + (k + (rough ? (i % 2) * .5 : 0)) / sides * TAU, j = 1 + (noise(k + i * sides + seed, 12.9) - .5) * rough;
            return [cx + Math.cos(a) * r * j, y + (noise(k * 3 + i * 7 + seed, 78.2) - .5) * rough * 5, Math.sin(a) * r * j];
        });
        const loops = rings.map(loop), faces = [];
        for (let i = 0; i + 1 < loops.length; i++) for (let k = 0; k < sides; k++) {
            const m = (k + 1) % sides, [a, b, d, e] = [loops[i][k], loops[i][m], loops[i + 1][m], loops[i + 1][k]];
            if (rough) faces.push([[a, b, e], i], [[b, d, e], i]); else faces.push([[a, b, d, e], i]);
        }
        const last = loops[loops.length - 1];
        if (tip) last.forEach((p, k) => faces.push([[p, last[(k + 1) % sides], tip], rings.length - 1]));
        else faces.push([last, rings.length - 1]);
        const front = p => p.reduce((s, q) => s + q[2], 0) / p.length;
        faces.sort((p, q) => front(p[0]) - front(q[0])).forEach(([p, i]) => { const { tones, glow } = tone(i); facet(c, p, tones, glow); });
    }

    const TONES = {
        rock: ['#4a2a34', '#96604f', '#eab492'], lava: ['#e23a12', '#ff8a1f', '#ffe272'],
        ice: ['#2b71c4', '#7fcdf6', '#f6feff'], deep: ['#1f519c', '#4f9fe0', '#b8ecff'],
        slate: ['#383158', '#6b61a0', '#b9b2e6'], amber: ['#e07d0a', '#ffc828', '#fffbd0'],
        cactus: ['#12606a', '#2fae84', '#d9ff9a'], thorn: ['#d9a86a', '#fff0c4', '#ffffff'], bloom: ['#b02a78', '#ff6fb2', '#ffd6ea']
    };
    const plain = name => () => ({ tones: TONES[name] });

    const SOLIDS = {
        /** 갈라진 틈으로 용암이 비치는 화산암 */
        mort(c, h) {
            const rings = [], layers = Math.round(h / 17), hot = [];
            for (let i = 0; i <= layers; i++) {
                const y = i / layers * (h - 3);
                rings.push([y, 12.6 - (i % 2) * .5]);
                if (i < layers) { hot.push(rings.length - 1); rings.push([y + 4.2, 11.6]); }
            }
            prism(c, rings, 7, i => hot.includes(i) && i ? { tones: TONES.lava, glow: .62 } : { tones: TONES.rock }, { rough: .16, turn: .3 });
            prism(c, [[h - 6, 8.5], [h - 1, 9.5]], 7, () => ({ tones: TONES.lava, glow: .7 }), { rough: .1 });
            prism(c, [[h - 7, 12.4], [h - 3, 11.6]], 7, plain('rock'), { rough: .2, tip: [0, h - 3, 9] });
            for (const [x, w, long] of [[-5, 1.7, 13], [2.5, 2.1, 20], [8, 1.3, 9]]) prism(c, [[h - 3 - Math.min(long, h * .35), w * .8, x], [h - 2, w, x]], 5, () => ({ tones: TONES.lava, glow: .66 }), { turn: .4 });
        },
        /** 모여 자란 얼음 수정 */
        doux(c, h) {
            const crystal = (x, r, top, tones, turn) => prism(c, [[0, r * .92, x], [top - r * .9, r, x]], 6, plain(tones), { turn, tip: [x - r * .2, top, r * .35] });
            crystal(6.5, 6.5, h - 1, 'deep', .2);
            crystal(-6.5, 6.5, h - 4, 'deep', .5);
            crystal(0, 9, h + 2, 'ice', .35);
            for (let y = h * .62; y > 14; y -= 30) { crystal(-7, 5.2, y, 'ice', .1); crystal(7.4, 4.8, y - 13, 'ice', .6); }
        },
        /** 번개를 머금은 호박 수정이 박힌 바위 */
        tard(c, h) {
            const layers = Math.max(2, Math.round(h / 22)), rings = [];
            for (let i = 0; i <= layers; i++) rings.push([i / layers * (h - 8), 12.4 - (i % 2) * 1]);
            prism(c, rings, 6, plain('slate'), { rough: .2, turn: .1, seed: 5 });
            const shard = (x, y, r, long, lean) => prism(c, [[y, r * .8, x], [y + long * .6, r, x + lean * .6]], 5, () => ({ tones: TONES.amber, glow: .42 }), { turn: .3, tip: [x + lean, y + long, r * .4] });
            for (let y = h - 34, i = 0; y > 6; y -= 21, i++) { shard(i % 2 ? 6 : -6, y, 3.6, 17, i % 2 ? 4 : -4); shard(i % 2 ? 1 : -1, y - 2, 3, 12, 0); }
            shard(-6.5, h - 14, 4.4, 14, -2.5); shard(7, h - 14, 4.2, 13, 2); shard(0, h - 14, 5.4, 17, 0);
        },
        /** 꽃 핀 선인장 */
        vita(c, h) {
            const parts = h > 60 ? 4 : 1, tall = (h - 5) / parts;
            for (let i = 0; i < parts; i++) {
                const y = i * tall;
                prism(c, [[y, 10.4], [y + tall * .25, 12.8], [y + tall * .75, 12.6], [y + tall * 1.02, 10.2]], 9, plain('cactus'), { turn: .17 });
            }
            const spike = (x, y, lean) => prism(c, [[y, 1.5, x]], 4, plain('thorn'), { tip: [x + lean, y + 2.2, 13] });
            for (let y = 7, i = 0; y < h - 9; y += 8.5, i++) { spike(-10.5, y, -4.5); spike(10.5, y + 3, 4.5); spike(i % 2 ? 4 : -4, y + 2, i % 2 ? 2.5 : -2.5); }
            for (const [x, y, r] of [[-5.5, h - 6, 4.6], [5.5, h - 6, 4.6], [0, h - 4.5, 5]]) prism(c, [[y, r * .5, x], [y + 3, r, x]], 6, plain('bloom'), { tip: [x, y + 5.5, r * .3] });
            prism(c, [[h - 2.5, 2, 0]], 5, () => ({ tones: TONES.amber, glow: .5 }), { tip: [0, h + 1, 2] });
        }
    };
    const OUTLINE = { mort: '#26121a', doux: '#12305e', tard: '#1f1838', vita: '#102c26' };
    const SOLID = {};
    for (const char in SOLIDS) {
        const make = h => {
            const w = 20 + PAD * 2, body = canvasOf(w * FINE, (h + PAD) * FINE), c = body.getContext('2d');
            c.scale(FINE, FINE);
            c.translate(w / 2, h + PAD);
            SOLIDS[char](c, h);
            // 도트 공룡과 어울리게 한 도트 가까운 테두리를 두릅니다
            const canvas = canvasOf(body.width, body.height), g = canvas.getContext('2d');
            for (let i = 0; i < 24; i++) g.drawImage(body, Math.cos(i / 24 * TAU) * 1.7 * FINE, Math.sin(i / 24 * TAU) * 1.7 * FINE);
            g.globalCompositeOperation = 'source-in';
            g.fillStyle = OUTLINE[char];
            g.fillRect(0, 0, canvas.width, canvas.height);
            g.globalCompositeOperation = 'source-over';
            g.drawImage(body, 0, 0);
            g.clearRect(0, (h + PAD) * FINE, canvas.width, 9);
            return [canvas];
        };
        SOLID[char] = { small: make(40), big: make(140) };
    }

    const ART = { face: FACE, element: ELEMENT, solid: SOLID };

    /** 땅을 뚫고 솟았다가 한 번 출렁이는 높이. js/walls.js와 같습니다 */
    function rise(age) {
        if (age >= 20) return 1;
        if (age <= 0) return .05;
        const t = age / 20;
        return 1 - Math.pow(1 - t, 3) * Math.cos(t * 8);
    }

    function draw(ctx, style, char, wall, tick = 0) {
        const { x, base, w, h, age, flip } = wall;
        const frames = ART[style][char][h > 60 ? 'big' : 'small'], img = frames[Math.floor(tick / 6) % frames.length];
        const size = style === 'solid' ? 1 / FINE : DOT, tall = rise(age), wide = 1 + (1 - tall) * .35;
        ctx.save();
        ctx.imageSmoothingEnabled = style === 'solid';
        ctx.translate(x + w / 2, base);
        ctx.save();
        ctx.scale((flip ? -1 : 1) * size * wide, size * tall);
        ctx.drawImage(img, -img.width / 2, -img.height);
        ctx.restore();
        for (const [mx, my, mw, mh, color] of [[-7, 0, 14, 1, '#5a3a20'], [-6, -1, 2, 1, '#8a5a32'], [4, -1, 3, 1, '#8a5a32'], [-6, 0, 3, 1, '#a8733f'], [2, 0, 3, 1, '#8a5a32']]) {
            ctx.fillStyle = color;
            ctx.fillRect(mx * DOT, my * DOT, mw * DOT, mh * DOT);
        }
        ctx.restore();
    }

    return { STYLES: { face: '공룡 얼굴 탑', element: '움직이는 원소', solid: '입체 기둥' }, draw };
})();
