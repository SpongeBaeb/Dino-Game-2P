/**
 * 고기 스킨
 *
 * 모든 고기는 같은 크기(11x7 도트)이고 왼쪽 3칸이 입에 무는 손잡이입니다. 규칙에는 영향이 없습니다.
 *
 *   Meats.SKINS                  [{ id, name }]. 고를 수 있는 스킨. 첫 번째가 기본값
 *   Meats.known(id)              아는 id면 그대로, 아니면 기본값
 *   Meats.image(id)              11x7 캔버스
 *   Meats.draw(ctx, id, x, y, angle)   가운데가 (x, y)인 고기
 *   Meats.paint(canvas, id)      미리보기. 캔버스 크기는 도트 수에 맞게 바뀝니다
 */
const Meats = (() => {
    'use strict';

    const DOT = 64 / 24;
    const COLORS = {
        o: '#2b181c', w: '#fff4dc',
        r: '#c45434', h: '#f09660', d: '#923628', // 구운 고기
        a: '#d98a35', b: '#ffc766', c: '#a85a20', // 튀긴 닭
        s: '#e04f5f', f: '#ffc9c4', t: '#a82c44', // 생고기
        g: '#7ac943', G: '#4b8f2c', k: '#e8c48a',
        l: '#d9f1ff', m: '#5aa9dc', n: '#2f6ea6'
    };
    const DRAWINGS = {
        classic: ['통고기', [
            '...ooooo...',
            'ooorhrrrooo',
            'oworhrrrowo',
            'owwrrrrdwwo',
            'oworrrddowo',
            'ooorrdddooo',
            '...ooooo...']],
        chicken: ['닭다리', [
            '.....oooo..',
            'oo..obbaao.',
            'owoobbaaaco',
            '.owwwaaaaco',
            'owooaaaacco',
            'oo..oaacco.',
            '.....oooo..']],
        steak: ['스테이크', [
            '....ooooo..',
            'ooosffsssoo',
            'owossswssfo',
            'owwwwwwssfo',
            'owossswssfo',
            'ooosssstto.',
            '....ooooo..']],
        skewer: ['꼬치', [
            '...ooo.ooo.',
            '..orhrogGgo',
            '..orrroggGo',
            'kkkrrdkgGGk',
            '..orddogGGo',
            '..odddoGGGo',
            '...ooo.ooo.']],
        fish: ['생선', [
            'oo...oooo..',
            'ono.onnnno.',
            'omnonmmmono',
            '.ommmmmmmmo',
            'omnolmmllmo',
            'ono.ollllo.',
            'oo...oooo..']]
    };

    const ART = {};
    for (const [id, [, rows]] of Object.entries(DRAWINGS)) {
        const canvas = ART[id] = document.createElement('canvas');
        canvas.width = 11;
        canvas.height = 7;
        const c = canvas.getContext('2d');
        rows.forEach((row, y) => [...row].forEach((key, x) => {
            if (key === '.') return;
            c.fillStyle = COLORS[key];
            c.fillRect(x, y, 1, 1);
        }));
    }
    const SKINS = Object.entries(DRAWINGS).map(([id, [name]]) => ({ id, name }));
    const known = id => SKINS.some(s => s.id === id) ? id : SKINS[0].id;

    function draw(ctx, id, x, y, angle = 0) {
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(x, y);
        ctx.rotate(angle);
        ctx.scale(DOT, DOT);
        ctx.drawImage(ART[known(id)], -5.5, -3.5);
        ctx.restore();
    }

    function paint(canvas, id) {
        canvas.width = 11;
        canvas.height = 7;
        canvas.getContext('2d').drawImage(ART[known(id)], 0, 0);
    }

    return { SKINS, known, image: id => ART[known(id)], draw, paint };
})();
