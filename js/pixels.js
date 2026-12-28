/**
 * 맞붙은 그림 사이에 선이 비치지 않게 그리는 도구
 *
 * 화면 크기에 따라 도트 한 칸이 7.47픽셀처럼 딱 떨어지지 않으면, 캔버스는 네모의 가장자리 픽셀을 반투명하게 칠합니다.
 * 네모 두 개가 그 자리에서 맞닿으면 둘 다 반투명해서 뒤의 색이 가는 선으로 비칩니다.
 * 여기서는 가장자리를 실제 화면 픽셀에 맞춰, 맞닿은 두 그림이 같은 픽셀에서 끝나고 시작하게 합니다.
 *
 * 여러 네모나 그림 조각을 이어 붙여 모양을 만들 때는 ctx.fillRect, ctx.drawImage 대신 이것을 쓰세요.
 * 작은 캔버스에 1픽셀씩 찍어 둔 뒤 한 번에 확대하는 그림(벽, 고기, 불덩이)에는 필요 없습니다. 기울인 그림은 그대로 그립니다.
 *
 *   Pixels.snap(ctx, x, y, w, h)          [x, y, w, h]. 화면 픽셀에 맞춘 자리
 *   Pixels.rect(ctx, color, x, y, w, h)   네모
 *   Pixels.image(ctx, img, sx, sy, sw, sh, x, y, w, h)   그림 조각. drawImage와 같은 순서
 */
const Pixels = (() => {
    'use strict';

    function snap(ctx, x, y, w, h) {
        const m = ctx.getTransform();
        if (m.b || m.c || !m.a || !m.d) return [x, y, w, h];
        const across = v => (Math.round(v * m.a + m.e) - m.e) / m.a, down = v => (Math.round(v * m.d + m.f) - m.f) / m.d;
        const left = across(x), top = down(y);
        return [left, top, across(x + w) - left, down(y + h) - top];
    }

    function rect(ctx, color, x, y, w, h) {
        ctx.fillStyle = color;
        ctx.fillRect(...snap(ctx, x, y, w, h));
    }

    function image(ctx, img, sx, sy, sw, sh, x, y, w, h) {
        ctx.drawImage(img, sx, sy, sw, sh, ...snap(ctx, x, y, w, h));
    }

    return { snap, rect, image };
})();
