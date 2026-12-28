/**
 * 달리기 게임(dino-run.js)의 익룡. 그림 파일 없이 코드로 그리고, 도트 크기는 공룡과 같습니다.
 *
 *   Pterosaur.draw(ctx, tick, x, y)   왼쪽으로 나는 익룡. (x, y)는 판정 상자(48x12)의 왼쪽 위
 */
const Pterosaur = (() => {
    'use strict';

    const DOT = 64 / 24;
    const COLORS = { o: '#33213f', b: '#8e5bb5', d: '#6b4191', l: '#f2cfa6', w: '#ffffff', r: '#e5533d', m: '#b98ad6' };
    const BODY_ROW = 7; // 판정 상자의 윗변이 놓이는 줄
    // 날개를 올린 모습과 내린 모습
    const FRAMES = [[
        '....................oo....',
        '..................oomo....',
        '.........oo.....oommmo....',
        '........orro...obmmmo.....',
        '.......orro...obmmmmo.....',
        '.....oobro...obbmmmo......',
        '....obwobo..obbmmmo.......',
        '..ooobbbbo.obbbmmo........',
        'oolllbbbbbobbbbmmooooo....',
        '.oollllbbbbbbbbbbbbbbboo..',
        '...ooooobbbbbbbbbbbbddoooo',
        '........oolllllllddoo.....',
        '..........oooooooo.o.o....',
        '..........................',
        '..........................',
        '..........................',
        '..........................',
        '..........................',
        '..........................'
    ], [
        '..........................',
        '..........................',
        '.........oo...............',
        '........orro..............',
        '.......orro...............',
        '.....oobro................',
        '....obwobo................',
        '..ooobbbbo................',
        'oolllbbbbboooooooooooo....',
        '.oollllbbbbbbbbbbbbbbboo..',
        '...ooooobbddddddddbbddoooo',
        '........odmmmmmmmmddoo....',
        '.........odmmmmmmmmo.o....',
        '..........odmmmmmmmo......',
        '...........odmmmmmmo......',
        '............oodmmmmo......',
        '..............oodmmmo.....',
        '................oodmo.....',
        '..................ooo.....'
    ]].map(rows => {
        const canvas = document.createElement('canvas');
        canvas.width = rows[0].length;
        canvas.height = rows.length;
        const c = canvas.getContext('2d');
        rows.forEach((row, y) => [...row].forEach((key, x) => {
            if (key === '.') return;
            c.fillStyle = COLORS[key];
            c.fillRect(x, y, 1, 1);
        }));
        return canvas;
    });

    function draw(ctx, tick, x, y) {
        const frame = FRAMES[Math.floor(tick / 9) % 2];
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(frame, x - 4 * DOT, y - BODY_ROW * DOT, frame.width * DOT, frame.height * DOT);
        ctx.restore();
    }

    return { draw };
})();
