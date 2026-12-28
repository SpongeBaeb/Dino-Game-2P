/**
 * 더블 점프의 방귀 구름. 그림 파일 없이 코드로 그리고, 도트 크기는 공룡과 같습니다.
 *
 *   Puff.TICKS                          구름이 사라질 때까지의 틱
 *   Puff.draw(ctx, age, x, y, flip)     뀐 지 age틱 지난 모습. (x, y)는 꽁무니. flip이면 오른쪽으로 뀝니다
 *
 * 구름은 공룡 뒤로만 퍼지므로 앞에서 오는 장애물을 가리지 않습니다.
 */
const Puff = (() => {
    'use strict';

    const DOT = 64 / 24, TICKS = 34;
    const EDGE = '#4d4a16', BODY = '#d3d145', LIGHT = '#fbf6a6';
    // 구름마다 나오는 틱, 뒤로 퍼지는 거리, 나오는 높이, 가장 클 때의 반지름. 모두 도트 칸
    // 높이는 솟아오르는 공룡의 꽁무니를 따라가서, 방귀 힘으로 떠오르는 것처럼 이어집니다. 처음 것들은 한 덩어리로 뭉칩니다
    const CLOUDS = [[0, 12, -2, 3], [0, 6, -1, 4.2], [1, 9, 3, 3.6], [1, 3, 4, 3.2], [4, 5, 12, 2.2], [7, 3, 19, 1.5]];
    const W = 22, H = 36, TAIL_ROW = 28; // 작은 캔버스에 도트로 그린 뒤 한 번에 키웁니다

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const dots = canvas.getContext('2d');

    function disc(cx, cy, r, color) {
        dots.fillStyle = color;
        for (let y = -Math.ceil(r); y <= r; y++) {
            const half = Math.round(Math.sqrt(Math.max(0, r * r - y * y)));
            if (half) dots.fillRect(cx - half, cy + y, half * 2, 1);
        }
    }

    function draw(ctx, age, x, y, flip) {
        if (age < 0 || age >= TICKS) return;
        dots.clearRect(0, 0, W, H);
        const puffs = [];
        for (const [start, back, up, size] of CLOUDS) {
            const p = (age - start) / (TICKS - 8);
            if (p <= 0 || p >= 1) continue;
            const far = 1 - (1 - p) ** 3;
            const r = size * Math.min(1, p * 5) * (p > .55 ? 1 - (p - .55) / .45 : 1); // 뿡 부풀었다가 스르르 사라집니다
            if (r >= .8) puffs.push([Math.round(4 + back * far), Math.round(TAIL_ROW - up + 2 * far), r]);
        }
        // 테두리를 먼저 모두 그려 여러 구름이 한 덩어리로 보이게 합니다
        for (const [cx, cy, r] of puffs) disc(cx, cy, r + 1, EDGE);
        for (const [cx, cy, r] of puffs) disc(cx, cy, r, BODY);
        for (const [cx, cy, r] of puffs) if (r > 1.5) disc(cx, cy - 1, r * .45, LIGHT);
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(x, y);
        ctx.scale(flip ? DOT : -DOT, DOT);
        ctx.drawImage(canvas, -4, -TAIL_ROW);
        ctx.restore();
    }

    return { TICKS, draw };
})();
