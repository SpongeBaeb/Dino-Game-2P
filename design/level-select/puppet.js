/**
 * 난이도에 따라 표정과 몸이 달라지는 공룡
 *
 * 원래 공룡 그림(assets/<이름>.png)의 첫 장면을 가져와 눈, 입, 배만 도트 단위로 고칩니다.
 * 그래서 네 공룡 모두 새 그림 없이 같은 표정을 지을 수 있습니다.
 *
 *   Puppet.draw(ctx, 이름, 표정, { x, floor, dot, flip, sx, sy, extra })
 *     표정: { eyes: 'open'|'half'|'shut'|'crazy0'~'crazy3', mouth: 'shut'|'gape', belly: -1~4 }
 *     extra(ctx): 공룡의 도트 좌표(24x24)로 덧그릴 것
 */
const Puppet = (() => {
    'use strict';

    const HEAD = { mort: [10, 7], doux: [8, 6], tard: [8, 7], vita: [8, 7] }; // 눈의 왼쪽 위
    const MOUTH = '#601a26';
    const SPIRAL = ['waaaa', 'wwwwa', 'waawa', 'wawwa', 'waaaa'];
    const images = {};
    const cache = new Map();
    for (const name of Object.keys(HEAD)) {
        images[name] = new Image();
        images[name].src = `assets/${name}.png`;
    }

    function build(name, { eyes, mouth, belly }) {
        const canvas = document.createElement('canvas');
        canvas.width = 32;
        canvas.height = 24;
        const c = canvas.getContext('2d', { willReadFrequently: true });
        const [ex, ey] = HEAD[name];
        c.drawImage(images[name], 0, 0, 24, 24, 0, 0, 24, 24);
        const at = (x, y) => { const p = c.getImageData(x, y, 1, 1).data; return p[3] ? `rgb(${p[0]},${p[1]},${p[2]})` : null; };
        const dot = (x, y, color, w = 1, h = 1) => { c.clearRect(x, y, w, h); if (color) { c.fillStyle = color; c.fillRect(x, y, w, h); } };
        const ink = at(ex + 1, ey + 1), skin = at(ex + 3, ey + 1), light = at(ex + 5, ey + 2);

        // 배: 가운데 세로줄을 늘리거나 줄입니다
        if (belly) {
            for (let y = 13; y <= 17; y++) {
                const row = Array.from({ length: 24 }, (_, x) => at(x, y));
                const grow = belly < 0 ? belly : y === 13 ? belly - 1 : belly;
                for (let x = 13; x < 32; x++) dot(x, y, x < 13 + grow ? row[12] : row[x - grow] || null);
            }
            if (belly < 0) for (const y of [14, 16]) dot(11, y, at(10, y), 2, 1); // 갈비뼈
        }
        if (mouth === 'gape') {
            const mx = ex + 3;
            dot(mx + 1, 8, ink, 7);
            for (let y = 9; y <= 11; y++) { dot(mx, y, MOUTH, 4); dot(mx + 4, y, null, 5); }
            dot(mx - 3, 12, light, 8);
            dot(mx + 5, 12, ink);
            dot(mx + 1, 13, ink, 4);
            dot(mx + 3, 9, '#ffffff'); // 이빨
            dot(mx + 3, 11, '#ffffff');
        }
        if (eyes === 'shut') {
            dot(ex, ey, skin, 3, 3);
            dot(ex, ey + 1, ink, 3);
        } else if (eyes === 'half') {
            dot(ex, ey, skin, 3);
            dot(ex, ey + 1, ink, 3);
        } else if (eyes.startsWith('crazy')) {
            const turn = Number(eyes[5]);
            for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) {
                const [u, v] = [[x, y], [y, 4 - x], [4 - x, 4 - y], [4 - y, x]][turn];
                dot(ex - 1 + x, ey - 1 + y, SPIRAL[v][u] === 'a' ? '#c3122f' : '#ffffff');
            }
        }
        return canvas;
    }

    function draw(ctx, name, face, { x, floor, dot, flip = false, sx = 1, sy = 1, extra }) {
        if (!images[name].naturalWidth) return;
        const key = [name, face.eyes, face.mouth, face.belly].join();
        if (!cache.has(key)) cache.set(key, build(name, face));
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(x, floor);
        ctx.scale(dot * sx * (flip ? -1 : 1), dot * sy);
        ctx.translate(-12, -21);
        ctx.drawImage(cache.get(key), 0, 0);
        if (extra) extra(ctx, HEAD[name][0]);
        ctx.restore();
    }

    return { draw, loaded: Promise.all(Object.values(images).map(i => i.decode())) };
})();
