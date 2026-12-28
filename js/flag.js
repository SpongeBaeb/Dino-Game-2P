/** 깃발 그림. 색과 문양 id는 server/looks.js의 flagColor, flagSymbol과 같아야 합니다. */
const Flag = (() => {
    // [천, 깃대 쪽 띠, 문양]
    const COLORS = {
        red: ['#d8342b', '#8e1720', '#ffe9c9'],
        orange: ['#ef7a1a', '#a3410b', '#fff0c2'],
        yellow: ['#f2c21c', '#1d3a5c', '#1d3a5c'],
        green: ['#4aa83a', '#235c1b', '#f2ffe8'],
        teal: ['#119a86', '#f3f0dc', '#fff7d6'],
        blue: ['#2f7fe0', '#ffffff', '#ffffff'],
        purple: ['#5b3fc4', '#2c1c78', '#ffb03a'],
        pink: ['#e8609a', '#ffffff', '#ffffff']
    };
    const SYMBOLS = {
        star: ['....#....', '...###...', '#########', '.#######.', '..#####..', '.###.###.', '.#.....#.'],
        claw: ['..#..#..#', '..#..#..#', '.##.##.##', '.#..#..#.', '##.##.##.', '#..#..#..', '#..#..#..'],
        meteor: ['......#.#', '.....#.#.', '...##.#..', '.####....', '#####....', '#####....', '.###.....'],
        egg: ['...###...', '..#####..', '.##.####.', '.#####.#.', '.#.#####.', '.####.##.', '..#####..'],
        bolt: ['....###..', '...###...', '..###....', '.######..', '...###...', '..##.....', '.##......'],
        bone: ['.#.....#.', '###...###', '.#######.', '.#######.', '###...###', '.#.....#.', '.........'],
        flame: ['....#....', '...##....', '..###.#..', '.####.##.', '.#######.', '.###.###.', '..##.##..']
    };
    const W = 24, H = 14, FRAMES = 6, FRAME_W = 28, FRAME_H = 20;
    const cache = new Map();

    function draw(key, width, height, paint) {
        if (!cache.has(key)) {
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            paint((x, y, color) => {
                ctx.fillStyle = color;
                ctx.fillRect(x, y, 1, 1);
            });
            cache.set(key, canvas.toDataURL());
        }
        return cache.get(key);
    }

    function shade(hex, amount) {
        const part = i => Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * amount));
        return `rgb(${part(1)}, ${part(3)}, ${part(5)})`;
    }

    /** 천 위 한 점의 색. 문양은 물결 그늘을 받지 않아야 작은 크기에서도 알아볼 수 있습니다. */
    function clothAt(color, symbol, x, y, light = 1) {
        const [cloth, band, mark] = COLORS[color];
        if (SYMBOLS[symbol][y - 3]?.[x - 9] === '#') return mark;
        return shade(x < 4 ? band : cloth, light);
    }

    return {
        COLORS,

        /** 표에 쓰는 멈춘 깃발 (24x14) */
        still: (color, symbol) => draw(`still ${color} ${symbol}`, W, H, dot => {
            for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) dot(x, y, clothAt(color, symbol, x, y));
        }),

        /** 시상대에서 펄럭이는 깃발 (28x20 프레임 6장) */
        waving: (color, symbol) => draw(`waving ${color} ${symbol}`, FRAME_W * FRAMES, FRAME_H, dot => {
            for (let f = 0; f < FRAMES; f++) {
                const columns = Array.from({ length: W }, (_, x) => {
                    const angle = 2 * Math.PI * (x / 16 - f / FRAMES);
                    const slope = Math.cos(angle);
                    return {
                        left: f * FRAME_W + x + 1,
                        top: 3 + Math.round(Math.sin(angle) * 1.15 * Math.min(1, x / 8)),
                        light: slope < -.5 ? 1.12 : slope > .5 ? .82 : 1
                    };
                });
                for (const { left, top } of columns) // 테두리
                    for (let y = -1; y <= H; y++) for (let dx = -1; dx <= 1; dx++) if (!dx || (y >= 0 && y < H)) dot(left + dx, top + y, '#141828');
                columns.forEach(({ left, top, light }, x) => {
                    for (let y = 0; y < H; y++) dot(left, top + y, clothAt(color, symbol, x, y, light));
                });
            }
        }),

        /** 고르는 단추에 쓰는 문양 (9x7) */
        symbol: symbol => draw(`symbol ${symbol}`, 9, 7, dot => {
            SYMBOLS[symbol].forEach((row, y) => [...row].forEach((ch, x) => ch === '#' && dot(x, y, '#ffffff')));
        })
    };
})();
