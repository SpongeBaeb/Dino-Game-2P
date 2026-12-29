/**
 * 달리기 게임(dino-run.js)의 익룡. 그림 파일 없이 코드로 그리고, 도트 크기는 공룡과 같습니다.
 *
 *   Pterosaur.draw(ctx, tick, x, y, look = 'plain')   왼쪽으로 나는 익룡. (x, y)는 판정 상자(48x12)의 왼쪽 위
 *     look  storm은 tard의 특수 공격인 번개 익룡, ghost는 그 잔상
 */
const Pterosaur = (() => {
    'use strict';

    const DOT = 64 / 24;
    const LOOKS = {
        plain: { o: '#33213f', b: '#8e5bb5', d: '#6b4191', l: '#f2cfa6', w: '#ffffff', r: '#e5533d', m: '#b98ad6' },
        storm: { o: '#1c1840', b: '#4a49a8', d: '#33327c', l: '#fff2a0', w: '#ffffff', r: '#ffd23f', m: '#ffc400' },
        ghost: { o: '#ffc400', b: '#ffec5c', d: '#ffec5c', l: '#ffec5c', w: '#ffec5c', r: '#ffec5c', m: '#ffec5c' }
    };
    const BODY_ROW = 7; // 판정 상자의 윗변이 놓이는 줄
    // 날개를 올린 모습과 내린 모습
    const SHAPES = [[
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
    ]];
    const bake = colors => SHAPES.map(rows => {
        const canvas = document.createElement('canvas');
        canvas.width = rows[0].length;
        canvas.height = rows.length;
        const c = canvas.getContext('2d');
        rows.forEach((row, y) => [...row].forEach((key, x) => {
            if (key === '.') return;
            c.fillStyle = colors[key];
            c.fillRect(x, y, 1, 1);
        }));
        return canvas;
    });
    const FRAMES = {};
    for (const look in LOOKS) FRAMES[look] = bake(LOOKS[look]);

    function draw(ctx, tick, x, y, look = 'plain') {
        const frame = FRAMES[look][Math.floor(tick / 9) % 2];
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(frame, x - 4 * DOT, y - BODY_ROW * DOT, frame.width * DOT, frame.height * DOT);
        ctx.restore();
    }

    return { draw };
})();
