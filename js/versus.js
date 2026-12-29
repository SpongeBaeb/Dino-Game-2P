/**
 * 경기 시작 전 대결 화면. 카운트다운 3초 동안 두 선수의 역할과 조작 키를 보여 줍니다.
 *
 *   Versus.draw(ctx, match, info, stage)   게임 좌표(800x450)로 화면 전체에 그립니다
 *     info   { chars, names, keys, you, emblems }. emblems는 { p1: Image, p2: Image }이고 등급이 없는 쪽은 비웁니다.
 *            keys가 없는 쪽(온라인 상대, AI)은 역할과 공룡만 나옵니다.
 *            { p1: { up: ['W', '↑'], down: ['S', '↓'] } }처럼 이름의 배열이고 Settings.labels()가 만듭니다
 *     stage  { dino(id, x, floor, scale, frame, bite), meat(id, x, y, scale, angle), mouth(id, frame) }
 *            공룡과 고기를 그리는 도구. mouth는 발밑에서 잰 입의 자리
 *
 *            arrows는 화살표로 가리킬 사람들. 한 화면에 내 공룡이 하나면 [나], 둘이 하면 ['p1', 'p2']
 *
 *   Versus.arrow(ctx, info, id, x, y, tick, dot, turn)   (x, y)를 가리키며 둥둥 뜨는 작은 화살표. dot은 도트 한 칸의 크기, turn은 돌리는 각도
 *   Versus.keyRow(ctx, labels, x, y, down)   같은 키캡을 튜토리얼에서도 씁니다. 너비는 Versus.rowWidth(labels). down은 배열이면 키마다 따로입니다
 *   Versus.chord(keys)                       벽 키를 누른 채 불덩이 키를 누르는 특수 공격의 labels
 *
 * 왼쪽은 항상 P1, 오른쪽은 항상 P2입니다. match만 보고 그리므로 온라인에서 장면이 건너뛰어도 이어집니다.
 * 키캡은 js/keycap.js가 그립니다.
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
    const EMBLEM = 84;
    const LOOP = 90; // 키를 누르는 시범이 되풀이되는 간격

    // 공격의 이름은 공룡마다 달라서 names에서 찾습니다
    const ACTIONS = {
        runner: [
            { key: 'up', word: '점프', more: '두 번: 2단', pressed: [[8, 16], [30, 38]] },
            { key: 'down', word: '슬라이드', more: '꾹. 공중: 빨리 낙하', pressed: [[14, 70]] }
        ],
        attacker: [
            { key: 'up', names: Fireball.NAMES, more: '톡 누르기', pressed: [[10, 20]] },
            { key: 'down', names: Walls.NAMES, more: '꾹: 큰 벽', pressed: [[6, 14], [40, 72]] }
        ]
    };

    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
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

    const CAP = DOT * 1.12, CAP_GAP = 6;
    // 터치로 할 때 keys에 키 이름 대신 넣으면 휴대폰 그림이 나옵니다. 화면을 count칸으로 나눈 at번째(0부터) 칸을 누르라는 뜻입니다
    const touchLabel = (at, count) => `touch:${at}/${count}`;
    const isPhone = label => label.startsWith('touch:');
    const PHONE_W = 15 * CAP + 8;
    const PLUS = '+', PLUS_W = 16; // 함께 누르는 키 사이의 더하기
    const labelWidth = label => label === PLUS ? PLUS_W : isPhone(label) ? PHONE_W : Keycap.width(label, CAP);

    /** 누를 칸이 노란 휴대폰 */
    function phone(ctx, label, x, y, down) {
        const [at, count] = label.slice('touch:'.length).split('/').map(Number);
        const w = PHONE_W, h = 32, part = (w - 6) / count;
        y += 6;
        ctx.fillStyle = INK;
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = CREAM;
        ctx.fillRect(x + 3, y + 3, w - 6, h - 6);
        ctx.fillStyle = down ? '#ff9d1f' : YELLOW;
        ctx.fillRect(x + 3 + part * at, y + 3, part, h - 6);
        ctx.fillStyle = INK;
        for (let i = 1; i < count; i++) ctx.fillRect(x + 3 + part * i - 1.5, y, 3, h);
        const dot = (down ? 12 : 8) * (count > 2 ? .6 : 1);
        ctx.fillRect(x + 3 + part * (at + .5) - dot / 2, y + h / 2 - dot / 2, dot, dot);
    }

    const rowWidth = row => row.reduce((sum, label) => sum + labelWidth(label) + CAP_GAP, 0);

    /** 같은 동작을 하는 키캡(터치로 할 때는 휴대폰 그림)들을 한 줄로 그립니다. 너비는 rowWidth */
    function keyRow(ctx, labels, x, y, down) {
        labels.forEach((label, i) => {
            const pressed = Array.isArray(down) ? down[i] : down;
            if (label === PLUS) text(ctx, PLUS, x + PLUS_W / 2, y + 22, 26, '#fff');
            else if (isPhone(label)) phone(ctx, label, x, y, pressed);
            else Keycap.draw(ctx, label, x, y, CAP, pressed, (value, tx, ty, maxWidth) => text(ctx, value, tx, ty, 18, INK, { maxWidth }));
            x += labelWidth(label) + CAP_GAP;
        });
    }

    /** 키가 두 벌이면(W·S와 화살표) 한 손으로 누를 수 있게 마지막 벌만 보여 줍니다 */
    const chord = keys => [keys.down[keys.down.length - 1], PLUS, keys.up[keys.up.length - 1]];

    /** 공격자에게는 자기 특수 공격, 주자에게는 자기 동작의 키와 상대의 특수 공격을 피하는 법 */
    function special(ctx, match, info, id, cx, tick) {
        const attacker = GameRules.attackerId(match), { name, dodge } = GameRules.OWN[info.chars[attacker]];
        const y = 252;
        if (id !== attacker) {
            const glide = GameRules.moveKind(match) === 'glide', up = info.keys[id].up;
            combo(glide ? up.slice(-1) : chord(info.keys[id]), GameRules.OWN_MOVE[info.chars[id]].name, glide ? '2단 점프 뒤 한 번 더' : '누른 채 누르기', glide && [[8, 16, 28, 36, 48, 56].findIndex(t => tick < t) % 2 === 1]);
            text(ctx, `상대 ${name}: ${dodge}`, cx, y + 62, 15, '#fff', { maxWidth: 290 });
            return;
        }
        combo(chord(info.keys[id]), name, '누른 채 누르기');

        function combo(labels, title, more, down) {
            const width = rowWidth(labels), left = cx - (width + 110) / 2;
            keyRow(ctx, labels, left, y, calm.matches ? false : down || [tick >= 10 && tick < 70, false, tick >= 34 && tick < 54]);
            text(ctx, title, left + width + 2, y + 14, 20, YELLOW, { align: 'left', maxWidth: 125 });
            text(ctx, more, left + width + 2, y + 37, 15, CREAM, { align: 'left' });
        }
    }

    function actions(ctx, list, char, keys, cx, tick) {
        const labels = list.map(action => keys[action.key]);
        const capsWidth = Math.max(...labels.map(rowWidth));
        const left = cx - (capsWidth + 104) / 2;
        list.forEach((action, i) => {
            const y = 140 + i * 54;
            const down = !calm.matches && action.pressed.some(([from, to]) => tick >= from && tick < to);
            keyRow(ctx, labels[i], left + capsWidth - rowWidth(labels[i]), y, down); // 설명과 떨어지지 않게 오른쪽을 맞춥니다
            text(ctx, action.word || action.names[char], left + capsWidth + 8, y + 14, 22, '#fff', { align: 'left' });
            text(ctx, action.more, left + capsWidth + 8, y + 37, 15, CREAM, { align: 'left' });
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

    /** 카운트다운 숫자. 위쪽 시계 자리에서 내려오고, 끝나면 다시 올라가 시계가 됩니다. */
    function count(ctx, tick) {
        const second = R.TICKS_PER_SECOND, at = tick % second;
        const left = Math.max(1, Math.ceil((R.COUNTDOWN_TICKS - tick) / second));
        const CLOCK = 40 / 96; // 시계 글자와의 크기 비율
        let size = 1, y = 200, alpha = 1;
        if (!calm.matches) {
            const home = Math.min(smooth(tick / 16), smooth((R.COUNTDOWN_TICKS - tick) / 16)); // 0은 시계 자리
            y = 34 + 166 * home;
            size = CLOCK + (1 - CLOCK) * home;
            if (tick >= second && at < 10) { // 다음 숫자가 작게 나와 커졌다가 제자리로
                size *= .5 + .5 * smooth(at / 6) + .22 * Math.sin(Math.PI * at / 10);
                alpha = Math.min(1, .3 + at / 5);
            } else if (left > 1 && at > second - 8) { // 앞 숫자가 줄어들며 자리를 비킴
                const p = (at - second + 8) / 8;
                size *= 1 - .5 * p;
                alpha = 1 - .7 * p;
            }
        }
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(W / 2, y);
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

    /** 이기려면 해야 할 일. 2라운드에는 1라운드 점수가 기준이 됩니다. */
    function goal(match, running) {
        if (match.round === 1) return running ? '맞지 않고 오래 버티기' : '빨리 맞힐수록 유리';
        const record = match.scores.p1;
        if (record >= R.SURVIVE_POINTS_PER_SECOND * R.ROUND_TICKS / R.TICKS_PER_SECOND) return running ? '끝까지 버티면 무승부' : '맞히면 승리';
        return running ? `${record}점을 넘으면 승리` : `${record}점이 되기 전에 맞히면 승리`;
    }

    // 화살표 도트. #은 테두리, o는 몸, +는 밝은 쪽
    const ARROW = [
        '..#####..',
        '..#+oo#..',
        '..#+oo#..',
        '###+oo###',
        '#++ooooo#',
        '.#+oooo#.',
        '..#+oo#..',
        '...#o#...',
        '....#....'
    ];
    const ARROW_COLORS = { mine: [YELLOW, '#fff3b0'], p1: ['#4aa8ff', '#c4e4ff'], p2: ['#ff6b4d', '#ffd0c2'] };
    const arrows = {};
    function arrowImage(kind) { // 한 장으로 구워 두어야 크기를 바꿔 그려도 도트 사이에 금이 가지 않습니다
        if (arrows[kind]) return arrows[kind];
        const image = arrows[kind] = document.createElement('canvas');
        image.width = image.height = ARROW.length;
        const c = image.getContext('2d'), [body, light] = ARROW_COLORS[kind];
        ARROW.forEach((row, y) => [...row].forEach((dot, x) => {
            if (dot === '.') return;
            c.fillStyle = { '#': INK, o: body, '+': light }[dot];
            c.fillRect(x, y, 1, 1);
        }));
        return image;
    }

    /** 공룡을 가리키며 둥둥 뜨는 작은 화살표. 내 것은 노란색이고, 둘이 할 때는 P1 파랑, P2 빨강입니다 */
    function arrow(ctx, info, id, x, y, tick, dot, turn = 0) {
        const size = ARROW.length * dot, lift = calm.matches ? 0 : 5 + 5 * Math.sin(tick / 8);
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(x, y);
        ctx.rotate(turn);
        ctx.drawImage(arrowImage(info.arrows.length === 1 ? 'mine' : id), -size / 2, -size - lift, size, size);
        ctx.restore();
    }

    function draw(ctx, match, info, stage) {
        const tick = match.phaseTick;
        const away = calm.matches ? 0 : 1 - smooth(tick / ENTER) + smooth((tick - LEAVE) / LEAVE_TICKS);
        const holder = GameRules.attackerId(match), chaser = GameRules.runnerId(match);
        const flight = match.round === 1 || calm.matches ? 1 : smooth((tick - THROW_AT) / FLY_TICKS);
        const frame = calm.matches ? 0 : 4 + Math.floor(tick / 6) % 6;
        const touch = info.keys && Object.values(info.keys).some(keys => keys.up.some(isPhone));
        const floor = touch ? 412 : 432; // 터치 버튼이 발을 가리지 않는 높이
        // 상대만 크면 그쪽이 내 공룡처럼 보이므로 둘은 늘 같은 크기입니다. 특수 공격 안내가 한 줄 더 있으면 둘 다 조금 작게
        const place = id => ({ x: id === 'p1' ? 150 : W - 150, floor, scale: !GameRules.kindNow(match) ? 3 : touch ? 2 : 2.4 });

        for (const id of ['p1', 'p2']) {
            const cx = id === 'p1' ? 186 : W - 186;
            const at = place(id);
            ctx.save();
            ctx.translate((id === 'p1' ? -520 : 520) * away, 0);
            panel(ctx, id);
            const emblem = info.emblems && info.emblems[id];
            text(ctx, info.names[id] + (info.you === id && info.names[id] !== '나' ? ' (나)' : ''), cx, 36, 20, '#fff', { maxWidth: emblem ? 180 : 280 });
            if (emblem && emblem.complete && emblem.naturalWidth) {
                ctx.save();
                ctx.imageSmoothingEnabled = true; // 공룡과 달리 도트 그림이 아닙니다
                ctx.imageSmoothingQuality = 'high';
                ctx.drawImage(emblem, id === 'p1' ? 6 : W - 6 - EMBLEM, 8, EMBLEM, EMBLEM);
                ctx.restore();
            }
            text(ctx, id === chaser ? '피해라!' : '맞혀라!', cx, 80, 46, YELLOW, { outline: 13 });
            text(ctx, goal(match, id === chaser), cx, 121, 17, '#fff', { maxWidth: 270 });
            if (info.keys && info.keys[id]) actions(ctx, ACTIONS[GameRules.roleOf(match, id)], info.chars[id], info.keys[id], cx, tick % LOOP);
            if (GameRules.kindNow(match) && info.keys && info.keys[id]) special(ctx, match, info, id, cx, tick % LOOP);
            stage.dino(id, at.x, at.floor, at.scale, frame, flight === 1 ? id === holder : flight === 0 && id === chaser);
            if (info.arrows && info.arrows.includes(id)) {
                const back = id === 'p1' ? -1 : 1; // 특수 공격 안내가 있으면 머리 위가 좁아 등 뒤에서 가리킵니다
                if (GameRules.kindNow(match)) arrow(ctx, info, id, at.x + back * at.scale * 23, at.floor - at.scale * 20, match.tick, 3.5, back * Math.PI / 2);
                else arrow(ctx, info, id, at.x, at.floor - at.scale * 44, match.tick, 3.5);
            }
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

    return { draw, arrow, touchLabel, keyRow, chord, rowWidth };
})();
