/**
 * 경기 시작 전 대결 화면. 카운트다운 3초 동안 두 선수의 역할과 조작 키를 보여 줍니다.
 *
 *   Versus.draw(ctx, match, info, stage)   게임 좌표(800x450)로 화면 전체에 그립니다
 *     info   { names, keys, you }. keys가 없는 쪽(온라인 상대, AI)은 역할과 공룡만 크게 나옵니다.
 *            키가 여러 개면 'W, ↑'처럼 쉼표로 적습니다
 *     stage  { dino(id, x, floor, scale, frame, bite), meat(id, x, y, scale, angle), mouth(id, frame) }
 *            공룡과 고기를 그리는 도구. mouth는 발밑에서 잰 입의 자리
 *
 * 왼쪽은 항상 P1, 오른쪽은 항상 P2입니다. match만 보고 그리므로 온라인에서 장면이 건너뛰어도 이어집니다.
 * 키캡 그림은 tools/bake-guide.py가 만듭니다.
 */
const Versus = (() => {
    'use strict';

    const R = GameRules.RULES;
    const W = R.WORLD_WIDTH, H = 450, DOT = 64 / 24;
    const INK = '#14283f', YELLOW = '#ffd23f', CREAM = '#fff6dc';
    const SIDE = { p1: '#1c6fd1', p2: '#c93a26' };
    const NUMBER = "400 96px 'Supply Center', 'Malgun Gothic', sans-serif";
    const FONT = "Galmuri, 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', sans-serif";
    const TITLE = `'Galmuri Title', ${FONT}`;
    const SEAM = [[448, -10], [410, 118], [426, 124], [386, 262], [402, 268], [352, 460]];
    const ENTER = 13, LEAVE = 154, LEAVE_TICKS = 16;
    const THROW_AT = 22, FLY_TICKS = 30; // 2라운드에 고기가 새 주인에게 날아가는 때
    const LOOP = 90; // 키를 누르는 시범이 되풀이되는 간격
    const KEY_ORDER = ['W', 'S', '↑', '↓', 'A', 'D', '←', '→']; // keys.png의 칸 순서. 마지막 칸은 빈 키

    const ACTIONS = {
        runner: [
            { key: 'up', word: '점프', more: '두 번: 2단', pressed: [[8, 16], [30, 38]] },
            { key: 'down', word: '슬라이드', more: '꾹 누르기', extra: '공중에서: 빨리 낙하', pressed: [[14, 70]] }
        ],
        attacker: [
            { key: 'up', word: '불덩이', more: '톡 누르기', pressed: [[10, 20]] },
            { key: 'down', word: '벽', more: '꾹: 큰 벽', pressed: [[6, 14], [40, 72]] }
        ]
    };

    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const caps = new Image();
    caps.src = 'assets/guide/keys.png';
    for (const font of [FONT, TITLE]) document.fonts.load(`700 20px ${font}`, '가'); // 캔버스 글자는 글꼴을 스스로 불러오지 않습니다

    const smooth = v => { v = Math.min(1, Math.max(0, v)); return v * v * (3 - 2 * v); };

    function text(ctx, value, x, y, size, color, { align = 'center', outline = 0, maxWidth } = {}) {
        ctx.font = `700 ${size}px ${outline ? TITLE : FONT}`;
        const width = maxWidth ? ctx.measureText(value).width : 0;
        if (width > maxWidth) ctx.font = `700 ${size * maxWidth / width}px ${FONT}`;
        ctx.textAlign = align;
        ctx.textBaseline = 'middle';
        if (outline) {
            ctx.lineJoin = 'round';
            ctx.lineWidth = outline;
            ctx.strokeStyle = INK;
            ctx.strokeText(value, x, y);
        }
        ctx.fillStyle = ctx.strokeStyle = color;
        if (!outline) { // 글꼴이 가늘어서 같은 색 테두리로 굵게 합니다
            ctx.lineJoin = 'miter';
            ctx.lineWidth = size * .05;
            ctx.strokeText(value, x, y);
        }
        ctx.fillText(value, x, y);
    }

    const CAP_W = 15 * DOT * 1.12, CAP_H = 16 * DOT * 1.12;
    const TOUCH_KEYS = { up: '화면 왼쪽', down: '화면 오른쪽' }; // 터치로 할 때 keys 대신 넣으면 휴대폰 그림이 나옵니다

    /** 누를 쪽 절반이 노란 휴대폰 */
    function phone(ctx, right, x, y, down) {
        const w = CAP_W + 8, h = 32;
        x -= 8;
        y += 6;
        ctx.fillStyle = INK;
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = CREAM;
        ctx.fillRect(x + 3, y + 3, w - 6, h - 6);
        ctx.fillStyle = down ? '#ff9d1f' : YELLOW;
        ctx.fillRect(right ? x + w / 2 : x + 3, y + 3, w / 2 - 3, h - 6);
        ctx.fillStyle = INK;
        ctx.fillRect(x + w / 2 - 1.5, y, 3, h);
        const dot = down ? 12 : 8;
        ctx.fillRect(x + w * (right ? .74 : .26) - dot / 2, y + h / 2 - dot / 2, dot, dot);
    }

    function cap(ctx, label, x, y, down) {
        if (label === TOUCH_KEYS.up || label === TOUCH_KEYS.down) return phone(ctx, label === TOUCH_KEYS.down, x, y, down);
        const known = KEY_ORDER.indexOf(label);
        ctx.imageSmoothingEnabled = false;
        if (caps.complete && caps.naturalWidth) {
            ctx.drawImage(caps, (known < 0 ? KEY_ORDER.length : known) * 15, down ? 16 : 0, 15, 16, x, y, CAP_W, CAP_H);
        }
        if (known < 0) text(ctx, label, x + CAP_W / 2, y + CAP_H * (down ? .55 : .4), 16, INK, { maxWidth: CAP_W - 12 });
    }

    function actions(ctx, list, keys, cx, tick) {
        const labels = list.map(action => keys[action.key].split(',').map(label => label.trim()));
        const capsWidth = Math.max(...labels.map(row => row.length)) * (CAP_W + 6);
        const left = cx - (capsWidth + 104) / 2;
        list.forEach((action, i) => {
            const y = 122 + i * 56;
            const down = !calm.matches && action.pressed.some(([from, to]) => tick >= from && tick < to);
            labels[i].forEach((label, n) => cap(ctx, label, left + n * (CAP_W + 6), y, down));
            text(ctx, action.word, left + capsWidth + 8, y + 14, 22, '#fff', { align: 'left' });
            text(ctx, action.more, left + capsWidth + 8, y + 37, 15, CREAM, { align: 'left' });
            if (action.extra) text(ctx, action.extra, left + capsWidth + 8, y + 56, 15, YELLOW, { align: 'left' });
        });
    }

    function panel(ctx, id) {
        const far = id === 'p1' ? -W : W * 2;
        ctx.save();
        ctx.beginPath();
        for (const [x, y] of SEAM) ctx.lineTo(x, y);
        ctx.lineTo(far, H + 10);
        ctx.lineTo(far, -10);
        ctx.clip();
        ctx.fillStyle = SIDE[id];
        ctx.fillRect(-W, 0, W * 3, H);
        ctx.fillStyle = 'rgba(10,20,50,.2)'; // 아래로 갈수록 촘촘해지는 도트 무늬
        for (let row = 0; row < 14; row++) for (let column = 0; column < 50; column++) {
            const size = 3 + row * .8;
            ctx.fillRect(column * 16 + (row % 2) * 8, 232 + row * 16, size, size);
        }
        ctx.restore();
    }

    function seam(ctx, alpha) {
        if (alpha <= 0) return;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        for (const [x, y] of SEAM) ctx.lineTo(x, y);
        ctx.strokeStyle = CREAM;
        ctx.lineWidth = 9;
        ctx.stroke();
        ctx.restore();
    }

    function count(ctx, tick) {
        const left = Math.max(1, Math.ceil((R.COUNTDOWN_TICKS - tick) / R.TICKS_PER_SECOND));
        const size = calm.matches ? 1 : 1 + .28 * (1 - smooth(tick % R.TICKS_PER_SECOND / 9));
        ctx.save();
        ctx.translate(W / 2, 200);
        ctx.scale(size, size);
        ctx.font = NUMBER;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 14;
        ctx.strokeStyle = INK;
        ctx.strokeText(String(left), 0, 0);
        ctx.fillStyle = YELLOW;
        ctx.fillText(String(left), 0, 0);
        ctx.restore();
    }

    function draw(ctx, match, info, stage) {
        const tick = match.phaseTick;
        const away = calm.matches ? 0 : 1 - smooth(tick / ENTER) + smooth((tick - LEAVE) / LEAVE_TICKS);
        const holder = GameRules.attackerId(match), chaser = GameRules.runnerId(match);
        const flight = match.round === 1 || calm.matches ? 1 : smooth((tick - THROW_AT) / FLY_TICKS);
        const frame = calm.matches ? 0 : 4 + Math.floor(tick / 6) % 6;
        const place = id => ({ x: id === 'p1' ? 150 : W - 150, floor: 432, scale: info.keys && info.keys[id] ? 3 : 4.5 });

        for (const id of ['p1', 'p2']) {
            const cx = id === 'p1' ? 186 : W - 186;
            const at = place(id);
            ctx.save();
            ctx.translate((id === 'p1' ? -520 : 520) * away, 0);
            panel(ctx, id);
            text(ctx, info.names[id] + (info.you === id ? ' (나)' : ''), cx, 36, 20, '#fff', { maxWidth: 280 });
            text(ctx, id === chaser ? '쫓아라!' : '도망쳐!', cx, 82, 46, YELLOW, { outline: 13 });
            if (info.keys && info.keys[id]) actions(ctx, ACTIONS[GameRules.roleOf(match, id)], info.keys[id], cx, tick % LOOP);
            stage.dino(id, at.x, at.floor, at.scale, frame, flight === 1 ? id === holder : flight === 0 && id === chaser);
            ctx.restore();
        }
        seam(ctx, 1 - away * 20); // 두 판이 맞닿았을 때만
        if (flight > 0 && flight < 1) {
            const [from, to] = [chaser, holder].map(id => {
                const at = place(id), mouth = stage.mouth(id, frame);
                return { x: at.x + mouth.x * at.scale, y: at.floor + mouth.y * at.scale, scale: at.scale };
            });
            const mix = (a, b) => a + (b - a) * flight;
            stage.meat(chaser, mix(from.x, to.x), mix(from.y, to.y) - 130 * flight * (1 - flight), mix(from.scale, to.scale),
                -(4 + Math.round(flight * 4)) * Math.PI / 4); // 왼쪽을 보고 문 방향에서 오른쪽을 보고 문 방향으로 반 바퀴
        }
        count(ctx, tick);
    }

    return { draw, TOUCH_KEYS };
})();
