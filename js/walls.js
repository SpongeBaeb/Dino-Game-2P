/**
 * 공룡마다 다른 벽
 *
 * 규칙의 벽 크기(20x40, 20x140)는 어느 공룡이나 같고 모습만 다릅니다. 도트 크기는 공룡, 불덩이와 같습니다.
 * 어떤 벽이든 몸통이 판정보다 좁지 않고, 좌우로 넓어도 3px쯤입니다. 공룡에 따라 유불리가 생기지 않게 지켜 주세요.
 * char는 벽을 세우는 공룡입니다: 'mort' | 'doux' | 'tard' | 'vita'
 *
 *   Walls.NAMES[char]                   벽 이름
 *   Walls.draw(ctx, char, { x, base, w, h, age, flip })   벽 하나. base = 땅의 y, age = 솟은 뒤 지난 틱
 *   Walls.shatter(ctx, char, { x, base, w, h, flip }, s, toward, alpha)   부서지는 모습. s = 지난 시간
 *   Walls.paint(canvas, char)           작은 벽 미리보기. 캔버스 크기는 도트 수에 맞게 바뀝니다
 */
const Walls = (() => {
    'use strict';

    const NAMES = { mort: '용암 바위', doux: '얼음 기둥', tard: '뼈 기둥', vita: '가시덩굴' };

    const DOT = 64 / 24;
    const COLS = 10;

    const VERTEBRA = [
        'oolllssdoo',
        'lolssssdod',
        'solsssddod',
        'ooosssdooo',
        '.olsssddo.',
        '.olsssddo.',
        '.ookkkkoo.',
        'oollssddoo'];
    const BONE = {
        colors: { o: '#4a2436', l: '#fffef4', s: '#f5e6c4', d: '#d3b081', k: '#8d6350', p: '#2a1420', r: '#ff5a3c' },
        chips: ['#fffef4', '#f5e6c4', '#d3b081'],
        small: [
            '.ooo..ooo.',
            'ollsoolsdo',
            'olsssssddo',
            'olssssssdo',
            'odssssdddo',
            '.oddssddo.',
            '.olssssdo.',
            '.olssssdo.',
            '.olsksddo.',
            '.olsskddo.',
            '.olssssdo.',
            '.oolssdoo.',
            'oollsssdoo',
            'olsssssddo',
            'olssssdddo'],
        big: [
            '.oooooooo.',
            'ollllssddo',
            'olssssssdo',
            'olpppsppdo',
            'olprpsprdo',
            'olpppsppdo',
            'osssppsddo',
            'olsspsssdo',
            'olsssssddo',
            'ololololoo',
            'okkkkkkkko',
            'olololoddo',
            '.oooooooo.',
            ...VERTEBRA, ...VERTEBRA, ...VERTEBRA, ...VERTEBRA, ...VERTEBRA]
    };

    const LAVA_ROCK = {
        colors: { o: '#33141c', l: '#f0b596', s: '#c07a62', d: '#8f4c44', k: '#642f35', y: '#ffe07a', f: '#ff9a2e', r: '#e2461c' },
        chips: ['#c07a62', '#ff9a2e', '#642f35'],
        small: crag(15, 3),
        big: crag(53, 11)
    };

    const ICE = {
        colors: { o: '#16305c', w: '#ffffff', l: '#d4f6ff', s: '#8fdcfb', d: '#4aa3e0', k: '#2a6bb4' },
        chips: ['#ffffff', '#8fdcfb', '#4aa3e0'],
        small: crystals([15]),
        big: crystals([15, 13, 13, 12])
    };

    // 꼭대기의 이빨 달린 꽃
    const BLOOM = [
        '.oo....oo.',
        'oppo..oppo',
        'opPpoopPpo',
        'oppPppPppo',
        'opwpwpwpPo',
        'orrrrrrrro',
        'orrrrrrrro',
        'oPwPwPwPwo',
        'oPPPPPPPPo',
        '.oPPPPPPo.'];
    const VINE = {
        colors: { o: '#17261f', p: '#ff7db8', P: '#cf3f86', w: '#fffdf0', r: '#6d1440', l: '#eeff94', s: '#a9e63f', d: '#3f8a34', k: '#17402f', t: '#ffd9ea' },
        chips: ['#a9e63f', '#ff7db8', '#3f8a34'],
        small: [...BLOOM, ...braid(5)],
        big: [...BLOOM, ...braid(43)]
    };

    /** 비스듬히 갈라진 바위 기둥. 꼭대기에서 용암이 흘러내리고, 갈라진 틈이 달아올라 있습니다. */
    function crag(rows, seed) {
        const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        for (let i = 0; i < 5; i++) random();
        const out = ['.oo.oo.oo.', 'oyyoyyoyyo', 'oyyyyyyffo', 'offyffrfro', 'orffrorfdo'];
        for (let slab = 0; out.length < rows; slab++) {
            const tall = Math.min(rows - out.length, 8 + Math.floor(random() * 5));
            const left = slab % 3 === 1 ? 1 : 0, right = slab % 3 === 2 ? 8 : 9;
            const ridge = 4 + Math.floor(random() * 2), lean = random() < .5 ? 1 : -1;
            for (let y = 0; y < tall; y++) {
                const row = new Array(COLS).fill('.');
                const edge = ridge + Math.round(lean * (y / tall - .5) * 5); // 비스듬한 모서리에서 밝은 면과 어두운 면이 갈립니다
                for (let x = left; x <= right; x++) {
                    row[x] = x === left || x === right ? 'o'
                        : y === 0 ? (x < edge + 1 ? 'l' : 's')
                        : x < edge ? (x === left + 1 && y < tall * .6 ? 'l' : 's') : x > edge + 2 + (y < 3) ? 'k' : 'd';
                }
                if (y >= tall - 4 && y < tall - 1) row[edge] = y === tall - 2 ? 'f' : 'r'; // 틈에서 위로 갈라져 오르는 금
                if (y === tall - 1) for (let x = left + 1; x < right; x++) row[x] = x === edge ? 'y' : Math.abs(x - edge) < 3 ? 'f' : 'r'; // 달아오른 틈
                out.push(row.join(''));
            }
        }
        return out;
    }

    /** 뾰족한 얼음 결정을 층층이 쌓은 기둥. heights는 위에서부터 층마다의 줄 수 */
    function crystals(heights) {
        const out = [];
        heights.forEach((tall, tier) => {
            // 결정 셋의 끝이 저마다 다른 높이에서 시작합니다. 아래층은 위층에 박혀 있어 빈칸이 없습니다
            const tips = tier % 2 ? [{ at: 6.3, from: 0 }, { at: 2.2, from: 1 }] : [{ at: 3, from: 0 }, { at: 7, from: 1 }];
            for (let y = 0; y < tall; y++) {
                const row = new Array(COLS).fill(tier ? 'k' : '.');
                if (tier) row[0] = row[COLS - 1] = 'o';
                for (const { at, from } of [...tips].reverse()) {
                    const half = Math.min((y - from) * .9 + 1.2, at === tips[0].at ? 3.4 : 2.6);
                    if (y < from) continue;
                    const left = Math.max(0, Math.round(at - half)), right = Math.min(COLS - 1, Math.round(at + half));
                    for (let x = left; x <= right; x++) {
                        row[x] = x === left || x === right ? 'o' : x < at - .8 ? 'l' : x < at + .8 ? 's' : 'd';
                    }
                }
                if (y > 6) { // 밑동은 층마다 꽉 찹니다
                    row[0] = row[COLS - 1] = 'o';
                    if (row[1] === '.' || row[1] === 'k') row[1] = 's';
                    for (let x = 1; x < COLS - 1; x++) if (row[x] === '.' || row[x] === 'k') row[x] = 'd';
                }
                const glint = (y + tier * 3) % 11; // 비스듬히 스치는 빛
                if (y > 4) for (const x of [glint, glint - 1]) if (row[x] === 'l' || row[x] === 's') row[x] = 'w';
                out.push(row.join(''));
            }
        });
        return out;
    }

    /** 두 줄기가 서로 감고 오르는 가시덩굴 */
    function braid(rows) {
        const out = [];
        for (let y = 0; y < rows; y++) {
            const row = ['o', ...new Array(COLS - 2).fill('k'), 'o'];
            const turn = (y + 3) / 14 * Math.PI * 2;
            const strands = [turn, turn + Math.PI].sort((a, b) => Math.cos(a) - Math.cos(b)); // 뒤에 있는 줄기부터
            for (const angle of strands) {
                const middle = 4.5 + Math.sin(angle) * 2.1, front = Math.cos(angle) > 0;
                for (let x = 1; x < COLS - 1; x++) {
                    const off = x - middle;
                    if (Math.abs(off) > 2.4) continue;
                    row[x] = Math.abs(off) > 1.7 && front ? 'o' : off < -.6 ? (front ? 'l' : 's') : off < .8 ? 's' : 'd';
                }
            }
            if (y % 7 === 2) { row[0] = 't'; row[1] = 'p'; } // 가시
            if (y % 7 === 5) { row[9] = 't'; row[8] = 'p'; }
            out.push(row.join(''));
        }
        return out;
    }

    function bake(rows, colors) {
        const canvas = document.createElement('canvas');
        canvas.width = COLS;
        canvas.height = rows.length;
        const c = canvas.getContext('2d');
        rows.forEach((row, y) => {
            if (row.length !== COLS) throw new Error(`${y}번째 줄의 칸 수가 ${row.length}: ${row}`);
            [...row].forEach((key, x) => {
                if (key === '.') return;
                if (!colors[key]) throw new Error(`없는 색 ${key}`);
                c.fillStyle = colors[key];
                c.fillRect(x, y, 1, 1);
            });
        });
        return canvas;
    }

    const ART = {};
    for (const [char, art] of Object.entries({ mort: LAVA_ROCK, doux: ICE, tard: BONE, vita: VINE })) {
        ART[char] = { small: bake(art.small, art.colors), big: bake(art.big, art.colors), chips: art.chips };
    }
    const wild = (i, n) => { const v = Math.sin((i + 1) * n) * 43758.5; return v - Math.floor(v); };

    /** 땅을 뚫고 솟았다가 한 번 출렁이는 높이 */
    function rise(age) {
        if (age >= 20) return 1;
        if (age <= 0) return .05;
        const t = age / 20;
        return 1 - Math.pow(1 - t, 3) * Math.cos(t * 8);
    }

    function draw(ctx, char, wall) {
        const { x, base, w, h, age, flip } = wall;
        const art = ART[char], img = h > 60 ? art.big : art.small;
        const tall = rise(age), wide = 1 + (1 - tall) * .35;
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(x + w / 2, base);
        ctx.save();
        ctx.scale((flip ? -1 : 1) * DOT * wide, DOT * tall);
        ctx.drawImage(img, -COLS / 2, -img.height);
        ctx.restore();
        // 밀려 올라온 흙
        const mound = [[-7, 0, 14, 1, '#5a3a20'], [-6, -1, 2, 1, '#8a5a32'], [4, -1, 3, 1, '#8a5a32'], [-6, 0, 3, 1, '#a8733f'], [2, 0, 3, 1, '#8a5a32']];
        for (const [mx, my, mw, mh, color] of mound) {
            ctx.fillStyle = color;
            ctx.fillRect(mx * DOT, my * DOT, mw * DOT, mh * DOT);
        }
        if (age >= 0 && age < 26) for (let i = 0; i < 9; i++) {
            const vx = (wild(i, 12.9) - .5) * 5, vy = 2.5 + wild(i, 78.2) * 3;
            const py = Math.min(0, -(vy * age - .16 * age * age));
            ctx.fillStyle = i % 3 ? '#8a5a32' : '#58ad30';
            const size = (i % 2 ? 2 : 1) * DOT;
            ctx.fillRect(vx * age, py - size, size, size);
        }
        ctx.restore();
    }

    function shatter(ctx, char, wall, s, toward, alpha) {
        const { x, base, w, h, flip } = wall;
        const art = ART[char], img = h > 60 ? art.big : art.small;
        const n = 5;
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.globalAlpha = alpha;
        for (let row = 0, i = 0; row * n < img.height; row++) for (let col = 0; col < 2; col++, i++) {
            const rows = Math.min(n, img.height - row * n);
            const side = (col ? 1 : -1) * (flip ? -1 : 1);
            const up = (img.height - row * n - rows / 2) * DOT;
            const px = x + w / 2 + side * n / 2 * DOT + toward * (1 + wild(i, 12.9) * 4) * s + side * s * .6;
            const py = Math.max(rows / 2 * DOT, up + (1 + wild(i, 78.2) * 4) * s - .15 * s * s);
            ctx.save();
            ctx.translate(px, base - py);
            ctx.rotate((wild(i, 37.7) - .5) * .5 * s);
            ctx.scale((flip ? -1 : 1) * DOT, DOT);
            ctx.drawImage(img, col * n, row * n, n, rows, -n / 2, -rows / 2, n, rows);
            ctx.restore();
        }
        for (let i = 0; i < 14; i++) { // 잔조각
            const px = x + w / 2 + toward * (1 + wild(i, 5.1) * 6) * s, py = wild(i, 9.7) * h + (1 + wild(i, 3.3) * 5) * s - .15 * s * s;
            if (py < 0) continue;
            ctx.fillStyle = art.chips[i % 3];
            ctx.fillRect(px, base - py, DOT * 1.5, DOT * 1.5);
        }
        ctx.restore();
    }

    function paint(canvas, char) {
        const img = ART[char].small;
        canvas.width = img.width;
        canvas.height = img.height;
        canvas.getContext('2d').drawImage(img, 0, 0);
    }

    return { NAMES, draw, shatter, paint };
})();
