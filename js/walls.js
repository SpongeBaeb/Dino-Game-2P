/**
 * 벽 스킨
 *
 * 규칙의 벽 크기(20x40, 20x140)는 어느 스킨이나 같고 모습만 다릅니다. 도트 크기는 공룡, 불덩이와 같습니다.
 * 어떤 스킨이든 몸통이 판정보다 좁지 않고, 좌우로 넓어도 3px쯤입니다. 스킨에 따라 유불리가 생기지 않게 지켜 주세요.
 *
 *   Walls.SKINS                         [{ id, name }]. 고를 수 있는 스킨. 첫 번째가 기본값
 *   Walls.known(id)                     아는 id면 그대로, 아니면 기본값
 *   Walls.draw(ctx, id, { x, base, w, h, age, flip })   벽 하나. base = 땅의 y, age = 솟은 뒤 지난 틱
 *   Walls.shatter(ctx, id, { x, base, w, h, flip }, s, toward, alpha)   부서지는 모습. s = 지난 시간
 *   Walls.vanish(ctx, { x, base, w, h }, s, paintWall)   가짜 벽이 사라지는 모습. s = 0~1
 *   Walls.paint(canvas, id)             작은 벽 미리보기. 캔버스 크기는 도트 수에 맞게 바뀝니다
 */
const Walls = (() => {
    'use strict';

    const SKINS = [{ id: 'totem', name: '토템' }, { id: 'bone', name: '뼈' }, { id: 'rock', name: '바위' }];
    const known = id => SKINS.some(s => s.id === id) ? id : SKINS[0].id;

    const DOT = 64 / 24;
    const COLS = 10;

    const TOTEM = {
        colors: { o: '#3b1f2b', l: '#ffe2a8', s: '#eebb74', d: '#c08347', k: '#7a4330', w: '#fffdf0', p: '#1d1420', t: '#22b3a6', T: '#15776f', r: '#8e2430', c: '#7fdcf5' },
        chips: ['#eebb74', '#c08347', '#22b3a6'],
        small: [
            '.oooooooo.',
            'otttttttTo',
            'otTttTttTo',
            'olllssssdo',
            'okkssssdko',
            'olkkssdkko',
            'owwkslkwwo',
            'owpkslkpwo',
            'olssslsddo',
            'olsslllddo',
            'olssssssdo',
            'olkkkkkkdo',
            'okkwkwkkko',
            'olsssssddo',
            'odddddddko'],
        big: [
            // 위: 소리 지르는 얼굴
            '.oo.oo.oo.',
            'otTotTotTo',
            'otttttttTo',
            'otttttttTo',
            'oooooooooo',
            'okkssssdko',
            'olkkssdkko',
            'owwkslkwwo',
            'owpkslkpwo',
            'olssslsddo',
            'olkkkkkkdo',
            'okwwwwwwko',
            'okrrrrrrko',
            'okrrrrrrko',
            'okwwwwwwko',
            'olkkkkkkdo',
            'olssssdddo',
            'oooooooooo',
            // 가운데: 비웃는 얼굴
            'otTtttTtTo',
            'olllssssdo',
            'olkkssskko',
            'okkksskkko',
            'owppslwppo',
            'olkksskkdo',
            'olssllsddo',
            'olsslllddo',
            'olsssssdko',
            'okssssskko',
            'okkkkkkwko',
            'olkwkwkkdo',
            'olskkkkddo',
            'olssssdddo',
            'odddddddko',
            'oooooooooo',
            // 아래: 무거워서 우는 얼굴
            'otTtttTtTo',
            'olllssssdo',
            'olsksskddo',
            'olkssssddo',
            'okwwsswwko',
            'olwpsswpdo',
            'olccssccdo',
            'olcsllscdo',
            'olcslllcdo',
            'olcsssscdo',
            'olskkkkddo',
            'olkrrrrkdo',
            'olkwkwkkdo',
            'okkssdskko',
            'olssssdddo',
            'olssssdddo',
            'olsssddddo',
            'odddddddko',
            'odddddddko']
    };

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

    const ROCK = {
        colors: { o: '#262b46', l: '#f1f5fb', s: '#b9c4d8', d: '#7f8bab', k: '#4d577a', g: '#a4e85a', G: '#58ad30' },
        chips: ['#f1f5fb', '#b9c4d8', '#7f8bab'],
        small: crag(15, 3),
        big: crag(53, 11)
    };

    /** 비스듬히 갈라진 바위 기둥. 꼭대기에 뜯겨 올라온 잔디가 얹혀 있습니다. */
    function crag(rows, seed) {
        const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        for (let i = 0; i < 5; i++) random();
        const out = ['.oo.oo.oo.', 'oggoggoggo', 'oggggggGGo', 'oGgGGgGoGo'];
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
                if (y === tall - 1) for (let x = left + 1; x < right; x++) row[x] = x === ridge - 1 ? 'k' : 'o'; // 갈라진 틈
                out.push(row.join(''));
            }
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
    for (const [name, art] of Object.entries({ totem: TOTEM, bone: BONE, rock: ROCK })) {
        ART[name] = { small: bake(art.small, art.colors), big: bake(art.big, art.colors), chips: art.chips };
    }
    const wild = (i, n) => { const v = Math.sin((i + 1) * n) * 43758.5; return v - Math.floor(v); };

    /** 땅을 뚫고 솟았다가 한 번 출렁이는 높이 */
    function rise(age) {
        if (age >= 20) return 1;
        if (age <= 0) return .05;
        const t = age / 20;
        return 1 - Math.pow(1 - t, 3) * Math.cos(t * 8);
    }

    function draw(ctx, id, wall) {
        const { x, base, w, h, age, flip } = wall;
        const art = ART[known(id)], img = h > 60 ? art.big : art.small;
        const tall = rise(age), wide = 1 + (1 - tall) * .35;
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(x + w / 2, Pixels.snap(ctx, x, base, 0, 0)[1]); // 벽 밑과 흙 사이가 비치지 않게
        ctx.save();
        ctx.scale((flip ? -1 : 1) * DOT * wide, DOT * tall);
        ctx.drawImage(img, -COLS / 2, -img.height);
        ctx.restore();
        // 밀려 올라온 흙
        const mound = [[-7, 0, 14, 1, '#5a3a20'], [-6, -1, 2, 1, '#8a5a32'], [4, -1, 3, 1, '#8a5a32'], [-6, 0, 3, 1, '#a8733f'], [2, 0, 3, 1, '#8a5a32']];
        for (const [mx, my, mw, mh, color] of mound) {
            Pixels.rect(ctx, color, mx * DOT, my * DOT, mw * DOT, mh * DOT);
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

    /**
     * 가짜 벽이 사라지는 모습. paintWall이 그린 벽을 흐리게 하고 그 위에 구름을 얹습니다.
     * 벽의 색이나 그림을 쓰지 않으므로 어느 벽이든 똑같이 보입니다. s = 사라진 정도(0~1)
     */
    function vanish(ctx, { x, base, w, h }, s, paintWall) {
        ctx.save();
        ctx.globalAlpha = .6 * (1 - s);
        paintWall();
        ctx.restore();
        const puffs = [];
        for (let i = 0; i < 9; i++) {
            const side = i % 2 ? 1 : -1, up = (i + .5) / 9 * h;
            const r = Math.round((3.4 + wild(i, 12.9) * 1.6) * Math.min(1, .7 + s * 3) * Math.min(1, (1 - s) * 1.35));
            if (r >= 1) puffs.push([x + w / 2 + side * (6 + 34 * Math.sqrt(s)) * (.5 + wild(i, 78.2) * .8), base - up - 22 * s * (.4 + wild(i, 5.1)), r]);
        }
        const disc = ([cx, cy, r], more, color) => {
            ctx.fillStyle = color;
            for (let y = -(r + more); y <= r + more; y++) {
                const half = Math.round(Math.sqrt((r + more) ** 2 - y * y));
                if (half) ctx.fillRect(cx - half * DOT, cy + y * DOT, half * 2 * DOT, DOT + .5);
            }
        };
        ctx.save();
        ctx.beginPath();
        ctx.rect(-50, -50, 2000, base + 50); // 흙 아래로는 나오지 않습니다
        ctx.clip();
        for (const puff of puffs) disc(puff, 1, '#14283f');
        for (const puff of puffs) disc(puff, 0, '#ffffff');
        ctx.restore();
    }

    function shatter(ctx, id, wall, s, toward, alpha) {
        const { x, base, w, h, flip } = wall;
        const art = ART[known(id)], img = h > 60 ? art.big : art.small;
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

    function paint(canvas, id) {
        const img = ART[known(id)].small;
        canvas.width = img.width;
        canvas.height = img.height;
        canvas.getContext('2d').drawImage(img, 0, 0);
    }

    return { SKINS, known, draw, shatter, vanish, paint };
})();
