/**
 * 도트 키캡. 그림은 tools/bake-guide.py가 굽습니다.
 *
 *   Keycap.node('KeyW')                          // 화면에 놓는 키캡(css/settings.css). 크기는 --dot으로 정합니다
 *   Keycap.draw(ctx, 'W', x, y, dot, down, write) // 캔버스에 그리는 키캡. 긴 키의 글자는 write(이름, 가운데 x, 가운데 y, 너비)로 씁니다
 */
const Keycap = (() => {
    'use strict';

    const DRAWN = ['W', 'S', '↑', '↓', 'A', 'D', '←', '→']; // keys.png의 칸 순서. 마지막 칸은 빈 키
    const WIDE = 24; // 캔버스에 그리는 긴 키의 도트 수
    const sheet = new Image();
    sheet.src = 'assets/guide/keys.png';

    function node(code) {
        const name = Settings.keyName(code), at = DRAWN.indexOf(name);
        const cap = document.createElement('kbd');
        cap.className = at >= 0 ? 'cap' : name.length > 1 ? 'cap wide' : 'cap blank';
        cap.textContent = name;
        cap.dataset.code = code;
        if (at >= 0) cap.style.setProperty('--at', at);
        return cap;
    }

    const width = (name, dot) => (name.length > 1 ? WIDE : 15) * dot;

    function draw(ctx, name, x, y, dot, down, write) {
        const at = DRAWN.indexOf(name), w = width(name, dot);
        if (sheet.naturalWidth) {
            const sx = (at < 0 ? DRAWN.length : at) * 15, sy = down ? 16 : 0;
            const piece = (from, count, to, size) => ctx.drawImage(sheet, sx + from, sy, count, 16, x + to, y, size, 16 * dot);
            ctx.imageSmoothingEnabled = false;
            if (name.length > 1) { // 양 끝은 그대로 두고 가운데만 늘립니다
                piece(7, 1, 6 * dot, w - 12 * dot);
                piece(0, 7, 0, 7 * dot);
                piece(8, 7, w - 7 * dot, 7 * dot);
            } else piece(0, 15, 0, w);
        }
        const middle = y + dot * (down ? 9.5 : 6.5);
        if (name.length > 1) write(name, x + w / 2, middle, w - 4 * dot);
        else if (at < 0) { // 그림으로 된 글자와 같은 높이
            ctx.font = `700 ${9.4 * dot}px 'Galmuri Title', sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#14283f';
            ctx.fillText(name, x + w / 2, middle);
        }
    }

    return { node, draw, width };
})();
