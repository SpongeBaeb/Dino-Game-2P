/**
 * DinoJam 공통 경기 화면
 *
 * GameRules의 match를 그대로 받아 그립니다. 규칙은 전혀 바꾸지 않습니다.
 *
 *   const view = GameView.mount(element);            // 무대(캔버스와 겹침 화면)를 만든다
 *   const picker = view.pickCharacters({ ... });     // 캐릭터 선택
 *   const game = view.play({ ... });                 // 한 컴퓨터에서 하는 경기(로컬, 싱글)
 *   view.draw(match, { chars, skins, names, keys, you }, part);   // 한 장면만 그리기(온라인). keys는 Settings.labels(), you는 내 쪽 표시
 */
const GameView = (() => {
    'use strict';

    const R = GameRules.RULES;
    const W = R.WORLD_WIDTH;
    const H = 450;
    const TICK_MS = 1000 / R.TICKS_PER_SECOND;
    const CHARACTERS = ['mort', 'doux', 'tard', 'vita'];
    const PICK_SHOW_MS = 750; // 마지막 사람이 고른 뒤 움직임을 보여 주는 시간
    const KNOCK_BACK = 30; // 맞은 공룡이 밀려나는 거리
    const DOT = 64 / 24; // 공룡 그림의 도트 한 칸
    const TAIL = 16; // 공룡 가운데에서 꽁무니까지
    // 고기가 넘어가는 장면(맞는 장면이 끝난 뒤의 틱): 화산이 터져 놀라고, 놓치고, 알아채고, 새 주인이 물고, 돌아서 달아납니다
    const BOOM_AT = 14, DROP_AT = 20, NOTICE_AT = 50, SNATCH_AT = 80, FLEE_AT = 90, HOME_AT = 124;
    /** assets/faces.png의 줄. 칸은 공룡 넷 x 서 있는 동작 4칸입니다 */
    const FACE = { smug: 0, shock: 1, angry: 2, hungry: 3 };
    const FACE_ORDER = ['mort', 'doux', 'tard', 'vita'];
    // 맞는 순간: 잠깐 멈췄다가(HIT_STOP) SLOW_END까지 느리게 보여 주고, HIT_SHOW_TICKS에 원래 속도로 돌아옵니다
    const HIT_STOP_TICKS = 6, SLOW_END = 62, SLOW_SPEED = .16, FADE_TICKS = 24;
    const FULL_SCORE = R.SURVIVE_POINTS_PER_SECOND * R.ROUND_TICKS / R.TICKS_PER_SECOND; // 한 라운드에서 얻을 수 있는 가장 높은 점수
    const COLORS = { p1: '#1c6fd1', p2: '#c93a26', ink: '#14283f' };
    const DISPLAY = "'Supply Center', 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', sans-serif";
    const PIXEL = "Galmuri, 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', sans-serif";
    const PIXEL_TITLE = `'Galmuri Title', ${PIXEL}`;
    const YELLOW = '#ffd23f', CREAM = '#fff6dc';
    const SMUG = 0; // faces.png에서 의기양양한 표정의 줄

    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

    function loadImage(name) {
        const img = new Image();
        img.src = `assets/${name}.png`;
        return img;
    }
    const images = {};
    for (const name of [...CHARACTERS, 'faces']) images[name] = loadImage(name);
    const ready = img => img.complete && img.naturalWidth > 0;

    /** 잠깐 재생하는 움직임. 움직임 줄이기 설정에서는 재생하지 않습니다. */
    function bounce(node, frames, duration) {
        if (calm.matches) return;
        node.getAnimations().forEach(a => { if (a.id === 'bounce') a.cancel(); });
        node.animate(frames, { duration, id: 'bounce' });
    }
    const pose = (y, sx, sy, offset, easing = 'ease-in-out') => ({ transform: `translateY(${y}cqw) scale(${sx}, ${sy})`, offset, easing });

    // 웅크렸다가 폴짝 뛰고, 내려앉으며 한 번 출렁입니다
    const HOP = [pose(0, 1, 1, 0), pose(0, 1.18, .8, .18, 'ease-out'), pose(-1.3, .88, 1.15, .45, 'ease-in'),
        pose(0, 1.14, .86, .7), pose(0, .96, 1.05, .86), pose(0, 1, 1, 1)];
    const LEAP = [pose(0, 1, 1, 0), pose(0, 1.35, .6, .16, 'cubic-bezier(.1, .7, .3, 1)'), pose(-2.4, .8, 1.25, .42, 'cubic-bezier(.6, 0, .9, .4)'),
        pose(0, 1.32, .66, .64), pose(0, .9, 1.12, .8), pose(0, 1.04, .97, .91), pose(0, 1, 1, 1)];
    const THUMP = [pose(-1, 1.05, 1.05, 0), pose(.3, 1.08, .9, .16), pose(-.8, .97, 1.06, .42), pose(.3, 1.07, .91, .66), pose(0, .98, 1.03, .84), pose(0, 1, 1, 1)];
    const REFUSE = [0, -.9, .8, -.6, .4, 0].map(x => ({ transform: `translateX(${x}cqw)` }));

    /** 고른 순간 발밑에서 튀는 도트 조각 */
    function burst(host, colors) {
        if (calm.matches) return;
        for (let i = 0; i < 12; i++) {
            const bit = el('i', 'bit');
            bit.style.background = colors[i % colors.length];
            host.append(bit);
            const angle = Math.PI * (1 + (i + .5) / 12);
            const far = i % 2 ? 6.5 : 4.5;
            const x = Math.cos(angle) * far, y = Math.sin(angle) * far * .8;
            bit.animate([
                { transform: 'translate(0, 0) scale(1.2)', easing: 'cubic-bezier(.1, .8, .4, 1)' },
                { transform: `translate(${x}cqw, ${y}cqw) scale(1)`, offset: .5, easing: 'ease-in' },
                { transform: `translate(${x * 1.15}cqw, ${y + 3}cqw) scale(0)` }
            ], { duration: 520, delay: 90, fill: 'both' }).onfinish = () => bit.remove();
        }
    }

    const listed = codes => [].concat(codes || []).filter(code => code !== 'NumpadEnter'); // 엔터와 같은 이름이라 한 번만 보여 줍니다

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    /** 잔디와 흙 도트 타일. 160px마다 반복됩니다. */
    function makeGround() {
        const px = 4, cols = 40, rows = R.GROUND_Y / px;
        const tile = el('canvas');
        tile.width = cols;
        tile.height = rows;
        const g = tile.getContext('2d');
        let seed = 7;
        const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        for (let x = 0; x < cols; x++) {
            const depth = 3 + Math.floor(random() * 2);
            for (let y = 0; y < rows; y++) {
                const r = random();
                g.fillStyle = y === 0 ? '#8fdc4f'
                    : y < depth ? (r < .2 ? '#6cc23a' : '#58ad30')
                    : y === depth ? '#5a3a20'
                    : (r < .1 ? '#a8733f' : r < .2 ? '#6e4726' : '#8a5a32');
                g.fillRect(x, y, 1, 1);
            }
        }
        // 시간대의 빛은 타일에 미리 입혀 두고, 빛이 바뀔 때만 다시 입힙니다
        const lit = el('canvas');
        lit.width = cols;
        lit.height = rows;
        const l = lit.getContext('2d');
        let light = '';
        function tinted(color) {
            if (color === light) return lit;
            light = color;
            l.globalCompositeOperation = 'copy';
            l.drawImage(tile, 0, 0);
            l.globalCompositeOperation = 'multiply';
            l.fillStyle = color;
            l.fillRect(0, 0, cols, rows);
            return lit;
        }
        return { tinted, width: cols * px };
    }

    /**
     * 캔버스의 가로 픽셀 수 한계. 4K 화면에서도 1920이면 충분히 또렷합니다.
     * 그래도 화면이 끊기는 컴퓨터에서는 한 단계씩 낮추고, 낮춰도 빨라지지 않으면 되돌립니다.
     */
    function makeSharpness() {
        const STEPS = [1920, 1440, 1080, 800], SAMPLE = 60, SLOW_MS = 21;
        let step = 0, last = 0, times = [], before = 0, settled = false;
        return {
            width: () => STEPS[step],
            /** 경기 장면을 그릴 때마다 부릅니다. actual은 지금 캔버스의 가로 픽셀 수 */
            measure(now, actual) {
                const took = now - last;
                last = now;
                if (settled || took > 250) return; // 멈췄다 돌아온 시간은 세지 않습니다
                times.push(took);
                if (times.length < SAMPLE) return;
                const typical = times.sort((a, b) => a - b)[SAMPLE >> 1];
                times = [];
                if (before && typical > before * .9) { // 화면 크기 탓이 아닙니다(30Hz 화면, 절전 모드)
                    step--;
                    settled = true;
                    return;
                }
                before = 0;
                if (typical <= SLOW_MS) return;
                while (step < STEPS.length - 1 && STEPS[step] >= actual) step++;
                if (STEPS[step] < actual) before = typical;
                else settled = true;
            }
        };
    }

    /**
     * 틱과 틱 사이의 장면. 144Hz처럼 1초에 60번보다 자주 그리는 화면에서 움직임이 고르게 보입니다.
     * part는 다음 틱까지 지난 비율(0~1). 그림에만 쓰고 규칙과 판정에는 쓰지 않습니다.
     */
    function between(match, part) {
        if (!(part > 0) || match.phase === 'finished') return match;
        const playing = match.phase === 'playing';
        const float = body => body.y <= R.GROUND_Y && body.vy === 0 ? body
            : { ...body, y: Math.max(R.GROUND_Y, body.y + (body.vy - R.GRAVITY) * part) };
        return {
            ...match,
            tick: match.tick + part,
            phaseTick: match.phaseTick + part,
            roundTick: match.roundTick + (playing ? part : 0),
            runner: playing ? float(match.runner) : match.runner,
            attacker: playing ? float(match.attacker) : match.attacker,
            obstacles: playing ? match.obstacles.map(o => ({ ...o, x: o.x - GameRules.obstacleSpeed(match, o) * part })) : match.obstacles
        };
    }

    /** 라운드 시작부터 땅이 지나간 거리. 속도가 일정하게 빨라지는 것을 그대로 더한 값입니다. */
    function distance(match) {
        const t = match.roundTick;
        return R.MIN_SPEED * t + (R.MAX_SPEED - R.MIN_SPEED) * t * t / (2 * R.ROUND_TICKS);
    }

    const BEST_KEY = 'dinoRunBest';
    function loadBest() { try { return Number(localStorage.getItem(BEST_KEY)) || 0; } catch (error) { return 0; } }
    function saveBest(value) { try { localStorage.setItem(BEST_KEY, value); } catch (error) { /* 저장이 막힌 브라우저에서는 이번 기록만 보입니다 */ } }

    function mount(host) {
        host.classList.add('stage');
        const canvas = el('canvas');
        const overlay = el('div', 'overlay');
        overlay.hidden = true;
        // 음악 버튼까지 두면 대결 화면의 큰 공룡에 닿습니다. 음악은 N 키나 설정 창에서 끕니다
        host.append(canvas, overlay, Sound.buttons(['effects']));
        Music.play('menu');
        const ctx = canvas.getContext('2d', { alpha: false });
        const sharpness = makeSharpness();
        const ground = makeGround();

        let effects = [];
        let previous = null;

        function resize() {
            const box = host.getBoundingClientRect();
            const ratio = window.devicePixelRatio || 1;
            const w = Math.max(1, Math.round(Math.min(box.width * ratio, sharpness.width())));
            if (canvas.width === w) return;
            canvas.width = w;
            canvas.height = Math.round(w * H / W);
        }

        // ---------- 그리기 도구 (y는 아래에서 위로) ----------

        function text(value, x, y, size, options) {
            const o = options || {};
            ctx.font = `700 ${size}px ${o.font || PIXEL}`;
            if (o.maxWidth && ctx.measureText(value).width > o.maxWidth) { // 칸을 넘으면 글자를 줄입니다
                size *= o.maxWidth / ctx.measureText(value).width;
                ctx.font = `700 ${size}px ${o.font || PIXEL}`;
            }
            ctx.textAlign = o.align || 'center';
            ctx.textBaseline = 'middle';
            if (o.outline) {
                ctx.lineJoin = 'round';
                ctx.lineWidth = o.outlineWidth || size / 5;
                ctx.strokeStyle = o.outline;
                ctx.strokeText(value, x, y);
            }
            ctx.fillStyle = o.color || COLORS.ink;
            if (!o.font) { // Galmuri 14는 가늘어서 같은 색 테두리로 굵게 합니다
                ctx.lineJoin = 'miter';
                ctx.lineWidth = size * .05;
                ctx.strokeStyle = ctx.fillStyle;
                ctx.strokeText(value, x, y);
            }
            ctx.fillText(value, x, y);
        }

        /** 칸에 맞는 이름 크기. 12보다 작아져야 하면 shorten으로 뒤를 줄입니다 */
        function nameSize(name, size, maxWidth) {
            ctx.font = `700 ${size}px ${PIXEL}`;
            return Math.max(12, Math.min(size, size * maxWidth / ctx.measureText(name).width));
        }

        /** 칸을 넘는 이름은 뒤를 줄여 적습니다 */
        function shorten(name, size, maxWidth) {
            ctx.font = `700 ${size}px ${PIXEL}`;
            if (ctx.measureText(name).width <= maxWidth) return name;
            while (name.length > 1 && ctx.measureText(name + '…').width > maxWidth) name = name.slice(0, -1);
            return name + '…';
        }

        /** 모서리를 한 도트 깎은 판. 테두리는 x, y, w, h의 바깥에 그립니다. */
        function plate(x, y, w, h, color, edge = COLORS.ink, dot = 3) {
            ctx.fillStyle = edge;
            ctx.fillRect(x, y - dot, w, h + dot * 2);
            ctx.fillRect(x - dot, y, w + dot * 2, h);
            ctx.fillStyle = color;
            ctx.fillRect(x, y, w, h);
        }

        /** 공룡의 얼굴 쪽 16x16칸을 잘라 그린 초상화. row는 faces.png의 표정, 없으면 원래 그림의 frame번째 칸 */
        function portrait(char, x, y, dot, { row = -1, frame = 0, flip = false } = {}) {
            const img = row < 0 ? images[char] : images.faces;
            if (!ready(img)) return;
            const cell = row < 0 ? frame * 24 : CHARACTERS.indexOf(char) * 96;
            ctx.save();
            ctx.imageSmoothingEnabled = false;
            ctx.translate(x + 8 * dot, y);
            if (flip) ctx.scale(-1, 1);
            ctx.drawImage(img, cell + 6, Math.max(0, row) * 24 + 3, 16, 16, -8 * dot, 0, 16 * dot, 16 * dot);
            ctx.restore();
        }

        function sprite(img, frame, size, cx, bottom, flip, angle, squash = 1) {
            if (!ready(img)) return;
            const cell = img.naturalHeight;
            ctx.save();
            ctx.imageSmoothingEnabled = false;
            ctx.translate(cx, H - bottom - size * squash / 2);
            if (squash !== 1) ctx.scale(1, squash);
            if (flip) ctx.scale(-1, 1);
            if (angle) ctx.rotate(angle);
            ctx.drawImage(img, frame * cell, 0, cell, cell, -size / 2, -size / 2, size, size);
            ctx.restore();
        }

        // ---------- 장면 ----------

        function drawScenery(match, travelled = distance(match)) {
            Scenery.draw(ctx, match);
            const tile = ground.tinted(Scenery.groundLight(match));
            const dots = canvas.width / W;
            const scroll = travelled * (match.round === 1 ? 1 : -1);
            const start = -ground.width - (((scroll % ground.width) + ground.width) % ground.width);
            ctx.imageSmoothingEnabled = false;
            for (let x = start; x < W + ground.width; x += ground.width) {
                const left = Math.round(x * dots) / dots, right = Math.round((x + ground.width) * dots) / dots; // 타일 사이에 틈이 보이지 않게
                ctx.drawImage(tile, left, H - R.GROUND_Y, right - left, R.GROUND_Y);
            }
        }

        function drawDinos(match, info) {
            const mirrored = match.round === 2;
            const running = match.phase === 'playing';
            const runFrame = 4 + Math.floor(distance(match) / 30) % 6;
            const idleFrame = Math.floor(match.tick / 10) % 4;
            const center = body => GameRules.screenX(match, body.x, R.BODY) + R.BODY / 2;

            const over = match.phase === 'roundOver' || match.phase === 'finished';
            const after = afterShow(match);
            const blow = match.endReason === 'hit' && match.phase === 'roundOver' ? knockback(match) : null;

            const r = match.runner;
            const scene = match.phase === 'roundOver' && after >= 0 ? handover(match, after) : null;
            let frame = running ? runFrame : idleFrame;
            let angle = 0;
            let flat = false;
            let runnerX = center(r);
            // 라운드가 끝난 뒤에는 공중에 멈추지 않고 땅에 내려앉습니다
            let runnerY = over ? R.GROUND_Y : r.y;
            if (blow) {
                runnerX += (mirrored ? blow.back : -blow.back);
                runnerY = blow.y;
                angle = blow.angle;
                if (match.phaseTick < HIT_STOP_TICKS) frame = 15; // 하얗게 번쩍
                else frame = blow.landed ? 14 : 16;
            } else if (match.phase === 'roundOver') {
                runnerY = settle(r.y, match.phaseTick);
            } else if (!over) {
                const look = stride(r, distance(match));
                if (look.flat || r.y > R.GROUND_Y) ({ frame, angle, flat } = look);
            }
            let runnerFlip = mirrored;
            if (scene && scene.runner) {
                const act = scene.runner;
                runnerX = onScreen(match, act.x);
                runnerY = R.GROUND_Y + act.hop;
                runnerFlip = act.left !== mirrored;
                frame = act.running ? 4 + Math.floor(after / 3) % 6 : idleFrame;
                angle = 0;
            }
            if (scene && scene.runner) actor(info.chars[GameRules.runnerId(match)], scene.runner, frame, runnerX, runnerY - 10, runnerFlip);
            else sprite(images[info.chars[GameRules.runnerId(match)]], frame, 64, runnerX, runnerY - (flat ? 8 : 10), runnerFlip, angle, flat ? .78 : 1);

            // 공격자는 앞서 달리다가, 공격할 때만 주자를 돌아봅니다
            const a = match.attacker;
            const facingRunner = a.recoil > 0 || a.charging || !running;
            const shake = a.charging && !calm.matches ? Math.sin(match.tick * 1.6) * 1.5 : 0;
            const act = scene && scene.attacker;
            const attackerX = act ? onScreen(match, act.x) : center(a) + shake;
            const attackerY = (act ? act.hop : 0) + (!over ? a.y : match.phase === 'finished' ? R.GROUND_Y : settle(a.y, blow ? slowTicks(match) : match.phaseTick));
            const attackerFrame = running ? runFrame : act && act.running ? 4 + Math.floor(after / 3) % 6 : idleFrame;
            const attackerFlip = act ? act.left !== mirrored : facingRunner !== mirrored;
            const attackerId = info.chars[GameRules.attackerId(match)];
            if (act) actor(attackerId, act, attackerFrame, attackerX, attackerY - 10, attackerFlip);
            else sprite(images[attackerId], attackerFrame, 64, attackerX, attackerY - 10, attackerFlip, 0);

            // 빼앗은 고기는 라운드가 끝날 때까지 빼앗긴 쪽의 고기 그대로입니다
            const meat = skinsOf(info, GameRules.attackerId(match)).meat;
            drawMeat(match,
                { img: images[attackerId], x: attackerX, y: attackerY, frame: attackerFrame, flip: attackerFlip, meat },
                { img: images[info.chars[GameRules.runnerId(match)]], x: runnerX, y: runnerY, frame, flip: runnerFlip, bend: scene && scene.runner ? scene.runner.bend : 0, meat });
            if (scene) drawFeelings(scene, after, attackerX, attackerY, runnerX, runnerY);
        }

        /**
         * 고기가 넘어가는 장면의 공룡. 원래 도트를 그대로 쓰고 발을 땅에 둔 채 기울이거나 눌러 줍니다.
         * face는 표정 그림의 줄 이름(서 있을 때만), bend는 고개를 숙인 도트 칸 수입니다.
         */
        function actor(id, act, frame, cx, bottom, flip) {
            const face = act.face && ready(images.faces);
            const img = face ? images.faces : images[id];
            if (!ready(img)) return;
            const sx = (face ? FACE_ORDER.indexOf(id) * 4 + frame : frame) * 24;
            const sy = face ? FACE[act.face] * 24 : 0;
            const NECK = 13;
            const bend = Math.round(act.bend);
            ctx.save();
            ctx.imageSmoothingEnabled = false;
            ctx.translate(cx, H - bottom - 3 * DOT);
            ctx.scale(flip ? -DOT : DOT, DOT);
            ctx.rotate(act.angle);
            ctx.scale(1, act.squash);
            ctx.translate(-12, -21);
            if (bend) {
                ctx.drawImage(img, sx, sy + NECK, 24, 24 - NECK, 0, NECK, 24, 24 - NECK);
                ctx.drawImage(img, sx, sy, 24, NECK, bend / 3, bend, 24, NECK);
            } else ctx.drawImage(img, sx, sy, 24, 24, 0, 0, 24, 24);
            ctx.restore();
        }

        /** 달리고 뛰고 미끄러지는 주자의 그림 칸 */
        function stride(r, travelled) {
            const step = Math.floor(travelled / 30) % 6;
            if (r.y > R.GROUND_Y) return { frame: r.vy > 0 ? 12 : 8, angle: -r.vy * 2 * Math.PI / 180, flat: false };
            // 그림이 판정보다 커서, 납작하게 그려야 머리 위로 지나가는 불덩이와 겹치지 않습니다
            return r.sliding ? { frame: 18 + step, angle: 0, flat: true } : { frame: 4 + step, angle: 0, flat: false };
        }

        /** 끝난 순간의 높이에서 땅까지 내려오는 높이 */
        function settle(y, ticks) { return Math.max(R.GROUND_Y, y - .2 * ticks * ticks); }

        // ---------- 맞는 순간 ----------
        // 규칙에서는 맞는 즉시 라운드가 끝나고, 아래는 끝난 뒤의 시간을 느리게 풀어 보여 주는 그림일 뿐입니다.
        // 지난 틱만으로 계산하므로 온라인에서 장면이 건너뛰어도 이어집니다.

        /** 맞는 장면이 끝난 뒤로 지난 틱. 맞지 않고 끝났으면 라운드가 끝난 뒤로 지난 틱 */
        function afterShow(match) {
            return match.phaseTick - (match.endReason === 'hit' ? R.HIT_SHOW_TICKS : 0);
        }

        /** 맞은 뒤 화면 속에서 흐른 시간. 잠깐 멈췄다가 느리게 흐르고, 끝에 원래 속도로 돌아옵니다. */
        function slowTicks(match) {
            const t = Math.max(0, match.phaseTick - HIT_STOP_TICKS);
            const slow = SLOW_END - HIT_STOP_TICKS, ramp = R.HIT_SHOW_TICKS - SLOW_END;
            const u = Math.max(0, Math.min(t - slow, ramp));
            return SLOW_SPEED * Math.min(t, slow) + SLOW_SPEED * u + (1 - SLOW_SPEED) * u * u / (2 * ramp) + Math.max(0, t - slow - ramp);
        }

        /** 맞은 공룡이 뒤로 한 바퀴 돌며 날아가 쓰러집니다. */
        function knockback(match) {
            const s = slowTicks(match);
            const from = match.runner.y - R.GROUND_Y;
            const land = (4.2 + Math.sqrt(4.2 * 4.2 + .6 * from)) / .3;
            const p = Math.min(1, s / land);
            return {
                y: Math.max(R.GROUND_Y, match.runner.y + 4.2 * s - .15 * s * s),
                back: KNOCK_BACK * (1 - (1 - p) * (1 - p)),
                angle: calm.matches ? 0 : -Math.PI * 2 * p,
                landed: p === 1
            };
        }

        /**
         * 화산이 터질 때의 땅울림 0~1. 솟는 순간 세게 한 번, 가장 크게 터질 때 약하게 한 번 흔들립니다.
         * 조작할 수 없는 라운드 사이에만 흔들고, 점수와 안내 상자는 흔들지 않습니다.
         */
        function rumble(match) {
            if (match.phase !== 'roundOver' || calm.matches || !Settings.shake || !Scenery.busy(match)) return 0;
            const t = afterShow(match);
            const jolt = (from, length) => t < from ? 0 : Math.min(1, (t - from) / 4) * Math.pow(Math.max(0, 1 - (t - from) / length), 1.5);
            return Math.max(jolt(2, 44), .6 * jolt(52, 44));
        }

        /** 맞은 공룡으로 다가갔다가 돌아오는 카메라. 화산이 터지면 흔들립니다. */
        function camera(match) {
            const power = rumble(match);
            const still = { // 흔들려도 화면 끝이 비지 않을 만큼만 다가갑니다
                scale: 1 + .036 * power,
                x: W / 2 + Math.sin(match.phaseTick * 1.9) * 9 * power,
                y: H / 2 + Math.sin(match.phaseTick * 2.6 + 1) * 7 * power
            };
            if (match.phase !== 'roundOver' || match.endReason !== 'hit' || match.phaseTick >= R.HIT_SHOW_TICKS || calm.matches) return still;
            const t = match.phaseTick;
            const enter = 1 - Math.pow(1 - Math.min(1, t / 10), 3);
            const leave = Math.max(0, Math.min(1, (t - SLOW_END) / (R.HIT_SHOW_TICKS - SLOW_END)));
            const near = enter * (1 - leave * leave * (3 - 2 * leave));
            const scale = 1 + 1.4 * near;
            const blow = knockback(match);
            const dino = GameRules.screenX(match, match.runner.x, R.BODY) + R.BODY / 2 + (match.round === 1 ? -blow.back : blow.back);
            const shake = Settings.shake ? Math.max(0, 1 - t / 16) * 5 : 0;
            return {
                scale,
                x: W / 2 + (dino - W / 2) * near + Math.sin(t * 2.9) * shake,
                y: Math.min(H - H / 2 / scale, H / 2 + (H - blow.y - 22 - H / 2) * near + Math.cos(t * 2.3) * shake)
            };
        }

        /** 부딪힌 장애물이 터지는 모습. 불덩이는 폭발하고 벽은 벽돌 조각으로 부서집니다. */
        function drawImpact(match, info) {
            if (match.phase !== 'roundOver' || match.endReason !== 'hit' || match.phaseTick >= R.HIT_SHOW_TICKS) return;
            const s = slowTicks(match);
            const o = struck(match);
            if (!o) return;
            const toward = match.round === 1 ? -1 : 1; // 장애물이 날아가던 방향
            const x = GameRules.screenX(match, o.x, o.w);
            if (o.type === 'bullet') {
                Fireball.burst(ctx, info.chars[GameRules.attackerId(match)], s * 1.2, GameRules.screenX(match, match.runner.x, R.BODY) + R.BODY / 2 - toward * 16, H - o.y - o.h / 2);
                return;
            }
            const alpha = Math.max(0, Math.min(1, (R.HIT_SHOW_TICKS - match.phaseTick) / 14));
            Walls.shatter(ctx, info.chars[GameRules.attackerId(match)],
                { x, base: H - o.y, w: o.w, h: o.h, flip: match.round === 2 }, s, toward, alpha);
        }

        // ---------- 고기가 넘어가는 장면 ----------
        // 화산이 터지는 소리에 도망가던 공룡이 펄쩍 뛰며 고기를 놓치고, 쫓던 공룡이 달려와 낚아채 제자리로 달아납니다.
        // 땅울림은 rumble이 화면을 짧게 흔들어 보여 줍니다. 고기를 지켜 냈으면 터지지 않고 웃습니다.
        // 여기서 x는 주자가 왼쪽인 규칙 좌표이고, 화면에 그릴 때만 라운드에 맞춰 뒤집습니다.

        function onScreen(match, x) { return match.round === 2 ? W - x : x; }

        /** 떨어진 고기가 멈추는 자리 */
        const DROP_SPOT = W / 2;

        function handover(match, t) {
            const owner = meatOwner(match);
            const stolen = owner === GameRules.runnerId(match);
            const kept = owner === GameRules.attackerId(match);
            const hit = match.endReason === 'hit';
            const lively = calm.matches ? 0 : 1;
            const jump = (since, power, pull) => since < 0 ? 0 : Math.max(0, power * since - pull * since * since) * lively;
            const startle = jump(t - BOOM_AT, 3.6, .3);

            const pose = more => ({ hop: 0, squash: 1, angle: 0, bend: 0, face: null, left: false, running: false, ...more });
            const attacker = holderAct();
            attacker.x = R.ATTACKER_X + R.BODY / 2 - (attacker.ahead || 0);
            const runner = chaserAct();
            return { attacker, runner, stolen, kept };

            /** 고기를 물고 있던 공룡. 왼쪽을 보고 섭니다 */
            function holderAct() {
                const act = more => pose({ left: true, ...more });
                if (kept) return act({ hop: Math.abs(Math.sin(t * .3)) * 12 * lively });
                if (t < DROP_AT) return act({ hop: startle });
                if (startle) return act({ hop: startle, face: 'shock', angle: -.16 * lively });
                if (t < 38) { // 비틀비틀 뒷걸음
                    const sway = Math.sin((t - 26) * .55) * lively;
                    return act({ face: 'shock', angle: sway * .2, ahead: -8 * ease((t - 26) / 12), squash: 1 - .08 * lively });
                }
                if (t < NOTICE_AT) return act({ face: 'shock', ahead: -8, left: Math.floor((t - 38) / 4) % 2 === 1, squash: 1 - (.08 + .04 * Math.sin(t * 1.3)) * lively }); // 두리번두리번
                if (!stolen) return act({ face: t < 80 ? 'shock' : 'hungry', ahead: -8, hop: jump(t - NOTICE_AT, 3.2, .3) });
                if (t < SNATCH_AT) return act({ running: true, ahead: -8 + 128 * ((t - NOTICE_AT) / (SNATCH_AT - NOTICE_AT)) ** 2 }); // 고기로 허둥지둥
                if (t < 98) { // 한발 늦어 미끄러지며 멈춤
                    const p = ease((t - SNATCH_AT) / 12);
                    return act({ face: 'shock', ahead: 120 + 22 * p, angle: -.24 * (1 - p) * lively });
                }
                if (t < 137) { // 분해서 발을 쿵쿵 구르며 물러섬
                    const since = t - 98, beat = since % 13;
                    const hop = jump(beat, 2.9, .24);
                    return act({ face: 'angry', ahead: 142 * (1 - since / 39), hop, squash: hop ? 1 : 1 - .14 * lively });
                }
                return act({ running: true, angle: .1 * lively }); // 이제는 이쪽이 쫓습니다
            }

            /** 쫓던 공룡. null이면 라운드가 끝난 그 자리에 그대로 있습니다 */
            function chaserAct() {
                const home = R.RUNNER_X + R.BODY / 2;
                const start = hit ? home - KNOCK_BACK : home;
                const reach = DROP_SPOT - 10.5 * DOT; // 고개를 숙이면 입이 고기에 닿는 자리
                const at = (x, more) => pose({ x, ...more });
                if (!hit && kept) return at(start, { face: 'hungry' });
                if (!hit && t >= BOOM_AT && t < 38) return at(start, { face: 'shock', hop: startle, squash: startle ? 1 : 1 - (.08 + .04 * Math.sin(t * 1.3)) * lively });
                if (t < 38) return null;
                if (!stolen) return at(start + (home - start) * ease((t - 44) / 30), { face: t < 44 || t >= 74 ? 'hungry' : null, running: hit && t >= 44 && t < 74 });
                if (t < NOTICE_AT) return at(start, { face: 'hungry', hop: jump(t - 38, 3, .25) }); // 벌떡 일어나 고기를 발견
                if (t < SNATCH_AT) return at(start + (reach - start) * (t - NOTICE_AT) / (SNATCH_AT - NOTICE_AT), {
                    running: true, angle: .08 * lively, bend: 6 * ease((t - SNATCH_AT + 8) / 8)
                });
                if (t < FLEE_AT) return at(reach, { bend: 6 * (1 - ease((t - SNATCH_AT - 2) / 5)), left: t >= SNATCH_AT + 8 });
                if (t < HOME_AT) { // 고기를 물고 껑충껑충 달아남
                    const p = (t - FLEE_AT) / (HOME_AT - FLEE_AT);
                    return at(reach + (home - reach) * p, { left: true, running: true, hop: Math.abs(Math.sin(p * Math.PI * 3)) * 16 * lively });
                }
                if (t < 137) return at(home, { hop: jump((t - HOME_AT) % 7, 2.4, .36) }); // 돌아보며 약 올리기
                return at(home, { left: true, running: true });
            }
        }

        function ease(p) { p = Math.max(0, Math.min(1, p)); return p * p * (3 - 2 * p); }

        /** 공룡 머리 위의 말과 땀방울 */
        function drawFeelings(scene, t, attackerX, attackerY, runnerX, runnerY) {
            const alarm = (from, x, y) => {
                if (t < from || t >= from + 20) return;
                const size = 26 * (calm.matches ? 1 : Math.min(1, .5 + (t - from) / 8));
                text('!', x, H - y - 66, size, { color: YELLOW, font: PIXEL_TITLE, outline: COLORS.ink, outlineWidth: 6 });
            };
            if (scene.kept) return;
            alarm(BOOM_AT, attackerX, attackerY);
            if (!scene.stolen) return;
            alarm(38, runnerX, runnerY);
            alarm(SNATCH_AT, attackerX, attackerY);
        }

        /** 떨어뜨린 고기: 입에서 튀어나와 두 번 튕기고 멈춥니다. x는 0(입)에서 1(멈춘 자리)까지입니다. */
        function tumble(t, mouthHeight) {
            const p = Math.max(0, Math.min(1, (t - DROP_AT) / 30));
            const floor = R.GROUND_Y + 9;
            const arc = (a, b, h) => { const u = (p - a) / (b - a); return 4 * h * u * (1 - u); };
            const y = p < .5 ? mouthHeight + (floor - mouthHeight) * (p / .5) + arc(0, .5, 34)
                : floor + (p < .82 ? arc(.5, .82, 24) : p < 1 ? arc(.82, 1, 8) : 0);
            return { p: 1 - (1 - p) * (1 - p), y };
        }

        /** 문 고기의 가운데 자리. 도트 24칸짜리 공룡 그림에서 가로 20.5, 세로 10.5칸입니다. */
        function mouth(dino) {
            return {
                x: dino.x + (dino.flip ? -8.5 : 8.5) * DOT,
                y: dino.y - 10 + (13.5 - headDrop(dino.frame)) * DOT
            };
        }

        /** 달리거나 숨 쉬는 그림 중 이 칸들에서는 머리가 한 도트 내려갑니다 */
        function headDrop(frame) { return [2, 5, 8].includes(frame) ? 1 : 0; }

        /**
         * 입을 벌려 고기를 문 모습. 공룡 그림에는 입이 없어서 주둥이 위에 덧그립니다.
         * 색은 그 공룡 그림에서 가져오므로 모든 공룡에 그대로 맞습니다. 숫자는 모두 도트 칸입니다.
         */
        function drawBite(dino) {
            const { img, frame } = dino;
            const bend = Math.round(dino.bend || 0);
            const meat = Meats.image(dino.meat);
            if (!ready(img)) return;
            const drop = headDrop(frame);
            const copy = (sx, sy, sw, sh, x, y, w = sw, h = sh) =>
                ctx.drawImage(img, frame * 24 + sx, sy + drop, sw, sh, x, y, w, h);
            const outline = (x, y, w, h) => copy(13, 4, 1, 1, x, y, w, h);
            ctx.save();
            ctx.imageSmoothingEnabled = false;
            ctx.translate(dino.x, H - dino.y + 10);
            ctx.scale(dino.flip ? -DOT : DOT, DOT);
            ctx.translate(-12 + bend / 3, -24 + drop + bend);
            ctx.fillStyle = '#601a26';
            ctx.fillRect(13, 9, 5, 3);
            ctx.drawImage(meat, 15, 10.5 - meat.height / 2);
            copy(12, 4, 7, 4, 12, 4); // 고기 앞을 덮는 윗주둥이
            outline(13, 8, 6, 1);
            copy(15, 9, 1, 1, 12, 12, 5, 1); // 아래턱
            outline(17, 12, 1, 1);
            outline(13, 13, 4, 1);
            ctx.restore();
        }

        /**
         * 고기는 앞에서 도망가는 공격자가 물고 있습니다. 라운드가 끝나면 떨어뜨리고 새 주인이 물어 가며,
         * 그래서 다음 라운드에 쫓는 쪽과 쫓기는 쪽이 바뀝니다. 규칙과 점수에는 영향이 없습니다.
         */
        function drawMeat(match, attacker, runner) {
            const owner = meatOwner(match);
            const ended = match.phase === 'finished';
            const t = ended ? Infinity : match.phase === 'roundOver' ? afterShow(match) : -1;
            if (t < DROP_AT || owner === GameRules.attackerId(match)) return drawBite(attacker);
            if (owner && t >= SNATCH_AT) return drawBite(runner);
            // 놓친 순간의 입 자리에서 떨어집니다. 그 뒤에 공룡이 비틀거려도 고기는 따라가지 않습니다
            const from = mouth({ x: onScreen(match, R.ATTACKER_X + R.BODY / 2), y: R.GROUND_Y + (calm.matches ? 0 : 10), flip: match.round === 1, frame: 0 });
            const fall = tumble(t, from.y);
            const x = from.x + (onScreen(match, DROP_SPOT) - from.x) * fall.p;
            const y = fall.y;
            const angle = calm.matches ? 0 : Math.round(fall.p * 24) * Math.PI / 6 * (match.round === 2 ? 1 : -1);
            Meats.draw(ctx, attacker.meat, x, H - y, angle);
        }

        /** 라운드가 끝났을 때 고기를 갖는 쪽. 비기면 null(땅에 떨어짐) */
        function meatOwner(match) {
            if (match.forfeitedBy) return match.forfeitedBy === 'p1' ? 'p2' : 'p1';
            if (match.round === 1) return GameRules.runnerId(match);
            const { p1, p2 } = match.scores;
            return p1 === p2 ? null : p1 > p2 ? 'p1' : 'p2';
        }

        /** 주자가 부딪힌 장애물. 터지는 모습으로 바뀌므로 그대로 그리지 않습니다. */
        function struck(match) {
            if (match.phase !== 'roundOver' || match.endReason !== 'hit') return null;
            const body = GameRules.runnerBox(match);
            return match.obstacles.find(o => GameRules.overlaps(body, o)) || null;
        }

        function skinsOf(info, player) { return Skins.clean(info.skins && info.skins[player]); }

        function drawObstacles(match, info) {
            const spent = struck(match);
            const drift = spent ? slowTicks(match) : 0;
            for (const o of match.obstacles) {
                if (o === spent) continue;
                const x = GameRules.screenX(match, o.x - GameRules.obstacleSpeed(match, o) * drift, o.w);
                if (o.type === 'bullet') {
                    const flip = match.round === 2;
                    Fireball.draw(ctx, info.chars[GameRules.attackerId(match)], match.tick, flip ? x + o.w : x, H - o.y, flip);
                    continue;
                }
                // 솟은 뒤 지난 시간을 움직인 거리로 셈해, 온라인에서 장면이 건너뛰어도 이어집니다
                const age = calm.matches ? 99 : (R.ATTACKER_X - o.w - o.x) / GameRules.obstacleSpeed(match, o);
                Walls.draw(ctx, info.chars[GameRules.attackerId(match)], { x, base: H - o.y, w: o.w, h: o.h, age, flip: match.round === 2 });
            }
        }

        /** 상태가 바뀐 순간을 보고 효과를 붙입니다. 온라인에서 장면이 건너뛰어도 안전합니다. */
        function updateEffects(match, info) {
            const now = { round: match.round, phase: match.phase, jumps: match.runner.jumps };
            if (previous && previous.round === now.round) {
                const x = GameRules.screenX(match, match.runner.x, R.BODY) + R.BODY / 2;
                if (previous.jumps === 1 && now.jumps === 2) effects.push({ x: x + (match.round === 2 ? TAIL : -TAIL), y: H - match.runner.y - 8, flip: match.round === 2, tick: match.tick });
            } else {
                effects = [];
            }
            previous = now;
            effects = effects.filter(e => match.tick >= e.tick && match.tick - e.tick < Puff.TICKS);
            for (const e of effects) Puff.draw(ctx, match.tick - e.tick, e.x, e.y, e.flip);
            const a = match.attacker;
            if (match.phase === 'playing' && a.recoil > 0) {
                const flip = match.round === 2;
                const mouth = GameRules.screenX(match, a.x, R.BODY) + (flip ? R.BODY + 18 : -18);
                Fireball.launch(ctx, info.chars[GameRules.attackerId(match)], R.RECOIL_TICKS - a.recoil, mouth, H - R.FIRE_Y - R.FIRE_H, flip);
            }
        }

        function drawStamina(match) {
            if (match.phase !== 'playing') return;
            const a = match.attacker;
            const big = GameRules.bigWallReady(match);
            const width = 72;
            const x = GameRules.screenX(match, a.x, R.BODY) + R.BODY / 2 - width / 2;
            const y = H - a.y - 62;
            plate(x, y, width, 8, COLORS.ink, COLORS.ink, 2);
            const low = a.stamina < R.FIRE_COST;
            if (a.stamina > 0) {
                const filled = Math.max(4, Math.round(width * a.stamina / R.MAX_STAMINA));
                ctx.fillStyle = big ? '#ffffff' : low ? '#ff6a4d' : YELLOW;
                ctx.fillRect(x, y, filled, 8);
                ctx.fillStyle = 'rgba(20,40,63,.28)';
                ctx.fillRect(x, y + 5, filled, 3);
            }
            if (a.charging) {
                text(big ? '큰 벽!' : '벽 충전', x + width / 2, y - 16, 15, { font: PIXEL_TITLE, color: big ? YELLOW : '#fff', outline: COLORS.ink, outlineWidth: 4 });
            }
        }

        function drawHud(match, info) {
            const running = GameRules.runnerId(match);
            for (const id of ['p1', 'p2']) {
                const left = id === 'p1';
                const x = left ? 19 : W - 19 - 224;
                const face = left ? x : x + 224 - 48; // 얼굴은 바깥쪽, 점수는 안쪽
                const edge = left ? x + 58 : x + 224 - 58;
                const other = left ? x + 212 : x + 12;
                const align = left ? 'left' : 'right';
                plate(x, 17, 224, 48, COLORS[id]);
                ctx.fillStyle = 'rgba(10,20,50,.28)';
                ctx.fillRect(face, 17, 48, 48);
                portrait(info.chars[id], face, 17, 3, { flip: !left });
                const size = nameSize(info.names[id], 16, 72);
                text(shorten(info.names[id], size, 73), edge, 32, size, { color: '#fff', align });
                text((running === id ? '피하기' : '맞히기') + (info.you === id ? ' (나)' : ''), edge, 51, 14, { color: CREAM, align });
                if (!(running === id && scoreFlight(match) > 0)) text(String(match.scores[id]), other, 42, HUD_SCORE, { color: '#fff', font: DISPLAY, align: left ? 'right' : 'left' });
            }
            drawClock(match);
        }

        /** 남은 시간. 카운트다운 숫자가 이 자리에서 나왔다가 돌아오고, 화산이 솟는 동안에는 위로 비켜납니다. */
        function drawClock(match) {
            if (match.phase === 'countdown') return;
            const busy = Scenery.busy(match);
            const away = !busy ? 0 : match.phase === 'roundOver' && !calm.matches ? ease(afterShow(match) / 12) : 1;
            if (away === 1) return;
            const seconds = GameRules.secondsLeft(match);
            const hurry = match.phase === 'playing' && seconds <= 10;
            // 2라운드에는 라운드 번호 대신 넘어야 할 기록을 보여 줍니다. 더 아래에 두면 분화구를 가립니다
            const chasing = match.round === 2 && match.phase === 'playing';
            const goal = !chasing ? `라운드 ${match.round} / 2`
                : match.scores.p1 < FULL_SCORE ? `${match.scores.p1}점 넘으면 역전!` : '끝까지 버티면 무승부!';
            const land = match.phase === 'playing' && !calm.matches ? 1 + .15 * (1 - ease(match.phaseTick / 14)) : 1; // 내려앉는 순간 한 번 커집니다
            ctx.save();
            ctx.translate(0, -100 * away);
            text(String(seconds), W / 2, 34, 40 * land, { font: DISPLAY, color: hurry ? '#ffd23f' : '#fff', outline: COLORS.ink });
            text(goal, W / 2, chasing ? 70 : 68, chasing ? 18 : 14, { color: chasing ? YELLOW : '#fff', outline: COLORS.ink, outlineWidth: chasing ? 6 : 5 });
            ctx.restore();
        }

        function drawCountdown(match, info) {
            const image = id => images[info.chars[id]];
            const meat = id => skinsOf(info, id).meat;
            const flip = id => id === 'p2'; // 서로 마주 봅니다
            const scaled = (x, y, scale, paint) => {
                ctx.save();
                ctx.translate(x, y);
                ctx.scale(scale, scale);
                paint();
                ctx.restore();
            };
            Versus.draw(ctx, match, info, {
                dino: (id, x, floor, scale, frame, bite) => scaled(x, floor, scale, () => {
                    sprite(image(id), frame, 64, 0, H - 10, flip(id));
                    if (bite) drawBite({ img: image(id), x: 0, y: H, frame, flip: flip(id), meat: meat(id) });
                }),
                meat: (id, x, y, scale, angle) => scaled(x, y, scale, () => Meats.draw(ctx, meat(id), 0, 0, angle)),
                mouth(id, frame) {
                    const at = mouth({ x: 0, y: H, frame, flip: flip(id) });
                    return { x: at.x, y: H - at.y };
                }
            });
        }

        const HUD_SCORE = 26, BOX_SCORE = 42, FLY_TICKS = 20; // 점수 글자의 크기와 점수가 오가는 시간

        /** 점수가 점수판(0)에서 안내 상자(1)로 내려왔다가 돌아가는 정도 */
        function scoreFlight(match) {
            if (match.phase !== 'roundOver') return 0;
            const t = afterShow(match);
            if (t < 0) return 0;
            return calm.matches ? 1 : Math.min(ease(t / FLY_TICKS), ease((R.ROUND_OVER_TICKS - t) / FLY_TICKS));
        }

        /** 라운드가 끝난 이유와 점수만 알립니다. 고기에 얽힌 이야기는 글 대신 공룡들의 움직임으로 보여 줍니다. */
        function drawRoundOver(match, info) {
            const id = GameRules.runnerId(match);
            const hit = match.endReason === 'hit';
            // 위로는 분화구, 아래로는 날아가는 고기를 가리지 않는 자리입니다
            const w = 456, h = 64, x = (W - w) / 2, y = 190;
            const t = calm.matches ? 99 : afterShow(match);
            const flight = scoreFlight(match);
            // 점수가 다가올 때 가운데에서 펼쳐지며 한 번 출렁이고, 점수가 돌아가면 접힙니다
            const grow = calm.matches ? 1 : Math.min(1 - Math.pow(1 - Math.min(1, t / 14), 3), ease((R.ROUND_OVER_TICKS - 4 - t) / 12));
            ctx.save();
            ctx.translate(W / 2, y + h / 2);
            ctx.scale(1, grow + (t < 20 ? .16 * Math.sin(Math.PI * grow) : 0));
            ctx.translate(-W / 2, -y - h / 2);
            plate(x, y, w, h, COLORS.ink, CREAM, 5);
            ctx.fillStyle = COLORS[id];
            ctx.fillRect(x, y, h, h);
            portrait(info.chars[id], x, y, 4, hit ? { frame: 14 + Math.floor(t / 8) % 2 * 2 } : { row: SMUG });
            text({ hit: '맞았다!', passed: '역전!' }[match.endReason] || '60초 버텼다!', x + h + 16, y + h / 2 + 1, 34, { color: YELLOW, font: PIXEL_TITLE, align: 'left' });
            ctx.restore();

            const score = String(match.scores[id]), size = HUD_SCORE + (BOX_SCORE - HUD_SCORE) * flight;
            ctx.font = `700 ${HUD_SCORE}px ${DISPLAY}`;
            const half = ctx.measureText(score).width / 2;
            const from = id === 'p1' ? 231 - half : W - 231 + half; // 점수판에 적힌 점수의 가운데
            const to = x + w - 14 - half * BOX_SCORE / HUD_SCORE;
            const moving = flight > 0 && flight < 1;
            text(score, from + (to - from) * flight, 42 + (y + h / 2 + 2 - 42) * flight, size,
                { color: '#fff', font: DISPLAY, outline: moving ? COLORS.ink : null, outlineWidth: 8 });
        }

        function draw(match, info, part = 0) {
            MatchSound.follow(match, { owner: meatOwner(match), boom: BOOM_AT, drop: DROP_AT, snatch: SNATCH_AT });
            sharpness.measure(performance.now(), canvas.width);
            match = between(match, part);
            resize();
            ctx.setTransform(canvas.width / W, 0, 0, canvas.width / W, 0, 0);
            const view = camera(match);
            ctx.save();
            ctx.translate(W / 2, H / 2);
            ctx.scale(view.scale, view.scale);
            ctx.translate(-view.x, -view.y);
            drawScenery(match);
            // 라운드가 끝나면 장애물은 고기가 날아가기 전에 사라집니다
            const fade = match.phase === 'roundOver' ? 1 - match.phaseTick / FADE_TICKS : match.phase === 'finished' ? 0 : 1;
            if (fade > 0) {
                ctx.globalAlpha = fade;
                drawObstacles(match, info);
                ctx.globalAlpha = 1;
            }
            drawDinos(match, info);
            drawImpact(match, info);
            updateEffects(match, info);
            drawStamina(match);
            ctx.restore();
            drawHud(match, info);
            if (match.phase === 'countdown') drawCountdown(match, info);
            if (match.phase === 'roundOver' && afterShow(match) >= 0) drawRoundOver(match, info);
        }

        // ---------- 겹침 화면 ----------

        let stopRun = null; // 연결이 끊긴 동안의 달리기를 멈추는 함수
        let sceneId = 0; // 결과 창과 안내 창 뒤에서 움직이는 장면

        /** 창 뒤의 장면을 창이 닫히거나 바뀔 때까지 그립니다. paint(t)의 t는 지난 시간(1/60초) */
        function playScene(paint) {
            const from = performance.now();
            const frame = now => {
                sceneId = requestAnimationFrame(frame);
                sharpness.measure(now, canvas.width);
                resize();
                ctx.setTransform(canvas.width / W, 0, 0, canvas.width / W, 0, 0);
                paint(Math.max(0, now - from) / TICK_MS);
            };
            sceneId = requestAnimationFrame(frame);
        }

        /** 장면을 멈추고, 다음 화면 뒤에 공룡이 남지 않게 배경만 다시 그립니다 */
        function endScene() {
            if (stopRun) stopRun();
            if (!sceneId) return;
            cancelAnimationFrame(sceneId);
            sceneId = 0;
            paintBackdrop();
        }

        function hideOverlay() {
            endScene();
            overlay.hidden = true;
            overlay.className = 'overlay';
            overlay.replaceChildren();
        }

        function showOverlay(className, ...nodes) {
            endScene();
            overlay.className = `overlay ${className}`.trim();
            overlay.replaceChildren(...nodes);
            overlay.hidden = false;
        }

        /** 도트 버튼 묶음. buttons: [{ label, onClick, primary }]이고, 만들어 둔 버튼을 넣어도 됩니다 */
        function dotButtons(buttons) {
            const row = el('div', 'dot-buttons');
            for (const b of buttons) {
                if (b instanceof HTMLElement) { row.append(b); continue; }
                const button = el('button', b.primary ? 'dot-button go' : 'dot-button', b.label);
                button.type = 'button';
                button.addEventListener('click', b.onClick);
                row.append(button);
            }
            return row;
        }

        /** 일시정지 창. 배경을 어둡게 하지 않고 두 공룡이 없는 가운데 위쪽에만 뜹니다. */
        function showPause(buttons) {
            const panel = el('div', 'pause-panel');
            panel.append(el('h1', 'dot-title', '일시정지'), dotButtons(buttons));
            Sound.hush();
            Music.pause();
            Sound.play('pause');
            showOverlay('pause', panel);
            panel.querySelector('.go').focus();
        }

        /**
         * 결과 창. 밤의 모닥불 장면 왼쪽에 이긴 쪽 색의 판을 세우고 점수와 메뉴를 놓습니다.
         * winner: 'p1' | 'p2' | 'draw', notes: 점수 아래에 붙일 말들
         * 창이 열린 채로 말과 버튼을 바꾸는 update({ notes, buttons })를 돌려줍니다
         * you: 이 컴퓨터의 사람이 한 명이면 그쪽('p1' | 'p2'). 졌을 때 이긴 음악이 나오지 않게 합니다
         */
        function showResult({ winner, you, title, notes = [], chars, skins, names, scores, buttons }) {
            const card = el('div', 'result-card');
            const time = id => `${(scores[id] / R.SURVIVE_POINTS_PER_SECOND).toFixed(1)}초 버팀`;
            const line = (className, id) => {
                const row = el('div', `result-line ${className}`);
                row.append(el('span', 'name', names[id]), el('span', 'score', String(scores[id])), el('span', 'time', time(id)));
                return row;
            };
            card.append(el('h1', 'dot-title', title));
            if (winner === 'draw') {
                card.append(line('p1', 'p1'), line('p2', 'p2'));
            } else {
                const best = el('div', 'result-best');
                const who = el('div', 'who');
                who.append(el('span', 'name', names[winner]), el('span', 'time', time(winner)));
                best.append(who, el('span', 'score', String(scores[winner])));
                card.append(best, line('', winner === 'p1' ? 'p2' : 'p1'));
            }

            const night = Object.assign(GameRules.createMatch(), { round: 2, phase: 'finished', roundTick: R.ROUND_TICKS });
            const meat = skinsOf({ skins }, GameRules.attackerId(night)).meat; // 마지막까지 다툰 고기
            const menu = el('div', 'result-menu');
            const itemFor = b => { // 고기가 고른 줄을 가리킵니다. 마우스를 올리거나 위아래 키로 옮깁니다
                const item = el('button', b.primary ? 'go' : '');
                item.type = 'button';
                const icon = el('canvas');
                Meats.paint(icon, meat);
                item.append(icon, b.label);
                item.addEventListener('click', b.onClick);
                item.addEventListener('pointerenter', () => item.focus());
                return item;
            };
            function update({ notes, buttons }) {
                const focused = [...menu.children].indexOf(document.activeElement); // 고르던 줄을 그대로 가리킵니다
                card.querySelectorAll('.result-note').forEach(note => note.remove());
                menu.before(...notes.map(note => el('p', 'result-note', note)));
                menu.replaceChildren(...buttons.map(itemFor));
                if (focused >= 0) menu.children[Math.min(focused, buttons.length - 1)].focus();
            }
            menu.addEventListener('keydown', e => {
                const step = { ArrowUp: -1, ArrowDown: 1 }[e.code];
                if (!step) return;
                e.preventDefault();
                const items = [...menu.children];
                items[(items.indexOf(document.activeElement) + step + items.length) % items.length].focus();
            });
            card.append(menu);
            update({ notes, buttons });
            Sound.play(winner === 'draw' ? 'draw' : you && winner !== you ? 'lose' : 'win');
            Music.play('menu', { after: 2.4 }); // 결과 음악이 끝난 뒤에
            showOverlay('result', card);
            menu.querySelector('.go').focus();

            const from = performance.now();
            const paint = now => {
                sceneId = requestAnimationFrame(paint);
                sharpness.measure(now, canvas.width);
                resize();
                night.tick = Math.max(0, now - from) / TICK_MS;
                ctx.setTransform(canvas.width / W, 0, 0, canvas.width / W, 0, 0);
                drawScenery(night);
                ctx.setTransform(canvas.width / 1280, 0, 0, canvas.width / 1280, 0, 0);
                Campfire.draw(ctx, night.tick, { winner, chars, meat });
                Campfire.drawPanel(ctx, night.tick, winner);
            };
            sceneId = requestAnimationFrame(paint);
            return { update };
        }

        /**
         * 안내 창. 아래 빈 땅에서 공룡이 움직입니다.
         * busy: true면 기다리는 중이라 고기 추격전을, 아니면 혼자 두리번거리는 공룡을 보여 줍니다.
         * buttons: [{ label, onClick, primary }]
         */
        function showPanel({ title, lines = [], buttons = [], busy = false }) {
            const panel = el('div', 'notice-panel');
            panel.setAttribute('role', 'status');
            panel.append(el('h1', 'dot-title', title), ...lines.map(line => el('p', '', line)));
            if (buttons.length) panel.append(dotButtons(buttons));
            showOverlay('notice', panel);
            const first = panel.querySelector('.go');
            if (first) first.focus();
            const day = GameRules.createMatch();
            playScene(t => {
                day.tick = t;
                drawScenery(day, busy && !calm.matches ? t * 5 : 0);
                if (busy) drawChase(t);
                else drawLost(t);
            });
        }

        function drawChase(t) {
            const frame = calm.matches ? 0 : 4 + Math.floor(t / 5) % 6;
            const gap = calm.matches ? 0 : Math.sin(t / 34) * 14; // 잡힐 듯 말 듯
            sprite(images.mort, frame, 64, 325 + gap, R.GROUND_Y - 10, false, 0);
            const blue = { img: images.doux, x: 475 - gap / 2, y: R.GROUND_Y, frame, flip: false, meat: Meats.SKINS[0].id };
            sprite(blue.img, frame, 64, blue.x, blue.y - 10, false, 0);
            drawBite(blue);
        }

        function drawLost(t) {
            const WALK = 100, LOOK = 70, HALF = WALK + LOOK;
            const at = calm.matches ? WALK : t % (HALF * 2);
            const back = at >= HALF, step = at % HALF, walking = step < WALK;
            const p = Math.min(1, step / WALK);
            const x = 400 + (back ? 1 - 2 * p : 2 * p - 1) * 80;
            const flip = walking ? back : back !== (Math.floor((step - WALK) / 24) % 2 === 1);
            sprite(images.mort, walking ? 4 + Math.floor(t / 7) % 6 : Math.floor(t / 10) % 4, 64, x, R.GROUND_Y - 10, flip, 0);
            if (!walking) text('?', x, H - R.GROUND_Y - 66, 24, { color: YELLOW, font: PIXEL_TITLE, outline: COLORS.ink, outlineWidth: 6 });
        }

        /**
         * 연결이 끊긴 동안 보여 주는 안내와 달리기 게임. 다른 화면을 열면 저절로 멈춥니다.
         * 돌려주는 객체:
         *   lost(title)    다시 끊겼을 때. 하던 판은 그대로 두고 안내만 바꿉니다
         *   back(onReady)  다시 연결됐을 때. 달리는 중이면 그 판이 끝난 뒤에 onReady를 부릅니다
         */
        function showOffline({ title, lines = [], buttons = [] }) {
            const panel = el('div', 'notice-panel offline');
            const heading = el('h1', 'dot-title', title), note = el('p', '', lines.join(' '));
            panel.setAttribute('role', 'status');
            panel.append(heading, note, dotButtons(buttons));
            showOverlay('notice', panel);

            const OVER_TICKS = 36; // 부딪힌 순간에 누르고 있던 키로 바로 다시 시작하지 않게 합니다
            const wallOf = CHARACTERS[Math.floor(Math.random() * CHARACTERS.length)]; // 판마다 누구의 벽이 나올지
            const scene = GameRules.createMatch();
            let run = DinoRun.create(), running = false, since = 0, best = loadBest(), record = false, onReady = null, puff = null;

            function press(action) {
                if (action !== 'up') return running && DinoRun.input(run, action);
                if (!running) {
                    if (run.over && (since < OVER_TICKS || onReady)) return;
                    run = DinoRun.create();
                    running = true;
                    record = false;
                }
                const before = run.runner.jumps;
                DinoRun.input(run, 'up');
                if (before === 1 && run.runner.jumps === 2) puff = { y: H - run.runner.y - 8, tick: scene.tick };
            }
            const controls = { Space: ['me', 'up'], ...Settings.controls({ me: ['p1', 'p2'] }) };
            const unbind = bindControls(controls, (who, action) => press(action));
            // 터치: 오른쪽은 점프, 왼쪽은 누르는 동안 숙이기. 마우스는 어디를 눌러도 점프
            const onPointer = e => {
                if (e.target.closest('button')) return;
                const box = host.getBoundingClientRect();
                const duck = running && e.pointerType !== 'mouse' && e.clientX < box.left + box.width / 2;
                press(duck ? 'down' : 'up');
            };
            const onLift = () => press('release');
            overlay.addEventListener('pointerdown', onPointer);
            window.addEventListener('pointerup', onLift);
            window.addEventListener('pointercancel', onLift);

            const loop = createLoop({
                tick() {
                    scene.tick++;
                    since++;
                    if (running) {
                        DinoRun.step(run);
                        if (run.over) {
                            running = false;
                            since = 0;
                            record = DinoRun.score(run) > best;
                            if (record) saveBest(best = DinoRun.score(run));
                        }
                    }
                },
                frame(part) {
                    if (onReady && !running && since > 70) return onReady();
                    sharpness.measure(performance.now(), canvas.width);
                    resize();
                    ctx.setTransform(canvas.width / W, 0, 0, canvas.width / W, 0, 0);
                    drawRun(part);
                }
            });
            stopRun = () => {
                stopRun = null;
                loop.stop();
                unbind();
                overlay.removeEventListener('pointerdown', onPointer);
                window.removeEventListener('pointerup', onLift);
                window.removeEventListener('pointercancel', onLift);
                paintBackdrop();
            };
            loop.start();

            function drawRun(part) {
                const ahead = running ? part : 0; // 틱 사이의 움직임
                const travelled = run.travelled + run.speed * ahead;
                scene.roundTick = R.ROUND_TICKS * .9 * (.5 - .5 * Math.cos(travelled / 18000 * Math.PI)); // 달릴수록 낮과 노을이 바뀝니다
                drawScenery(scene, travelled);
                for (const o of run.obstacles) {
                    const x = o.x - (run.speed + o.extra) * ahead;
                    if (o.type === 'bird') Pterosaur.draw(ctx, run.over ? 0 : scene.tick, x, H - o.y - o.h);
                    else Walls.draw(ctx, wallOf, { x, base: H - o.y, w: o.w, h: o.h, age: 99, flip: false });
                }
                const r = run.runner, x = r.x + R.BODY / 2;
                if (puff) Puff.draw(ctx, scene.tick - puff.tick, x - TAIL, puff.y, false);
                if (running) {
                    const { frame, angle, flat } = stride(r, travelled);
                    const y = r.y > R.GROUND_Y ? Math.max(R.GROUND_Y, r.y + (r.vy - R.GRAVITY) * ahead) : r.y;
                    sprite(images.mort, frame, 64, x, y - (flat ? 8 : 10), false, angle, flat ? .78 : 1);
                } else {
                    sprite(images.mort, run.over ? 14 : Math.floor(scene.tick / 10) % 4, 64, x, (run.over ? settle(r.y, since) : r.y) - 10, false, 0);
                }

                const label = (value, y, size, color = '#fff', at = W / 2) => text(value, at, y, size,
                    { color, font: size > 20 ? PIXEL_TITLE : null, outline: COLORS.ink, outlineWidth: size > 20 ? 9 : 5 });
                text(String(DinoRun.score(run)), W - 24, 40, 34, { color: '#fff', font: DISPLAY, align: 'right', outline: COLORS.ink, outlineWidth: 8 });
                text(`최고 ${best}`, W - 24, 70, 15, { color: YELLOW, align: 'right', outline: COLORS.ink, outlineWidth: 5 });
                if (running || onReady) return;
                const touch = window.matchMedia('(pointer: coarse)').matches;
                label(run.over ? (record ? '신기록!' : '꽈당!') : '기다리는 동안 달려요', 192, 32, YELLOW);
                if (run.over && since < OVER_TICKS) return;
                label(touch ? '화면을 누르면 출발' : `스페이스로 ${run.over ? '다시 ' : ''}출발`, 228, 18);
                label(touch ? '오른쪽 점프, 두 번은 높이  /  왼쪽 숙이기' : '↑ 점프, 두 번은 높이  /  ↓ 숙이기', 254, 16, CREAM);
            }

            return {
                lost(value) {
                    onReady = null;
                    heading.textContent = value;
                    note.textContent = lines.join(' ');
                },
                back(ready) {
                    if (!running) return ready();
                    onReady = ready;
                    heading.textContent = '다시 연결됐습니다';
                    note.textContent = '이번 판이 끝나면 로비로 갑니다.';
                }
            };
        }

        /**
         * 캐릭터 선택.
         * players: [{ id: 'p1', label: 'P1', keys: { left, right, ok, meat }, note: '덧붙일 말', slot: 'p1' }]
         *          keys가 없는 사람은 다른 컴퓨터에 있거나 AI입니다. 조작 안내의 키캡은 keys를 보고 저절로 만듭니다.
         *          keys.meat는 고기 스킨을 다음 것으로 바꾸는 키이고, slot은 고른 스킨을 저장할 자리입니다(없으면 id).
         * onSkins(id, skins): 스킨을 바꿀 때마다 부릅니다.
         * canPick(id, char): false를 돌려주면 확정을 보류합니다. 서버 응답 뒤 setReady로 확정합니다.
         * 모두 고르기 전에는 자기 카드를 다시 누르거나 결정 키를 다시 눌러 취소할 수 있습니다.
         * canCancel(id): false를 돌려주면 취소를 보류합니다. 서버 응답 뒤 setUnready로 취소합니다.
         * onDone(chars, skins): 모두 고르면 { p1: 'mort', p2: 'doux' }, { p1: { meat } } 모양으로 부릅니다.
         */
        function pickCharacters({ title = '캐릭터를 골라 주세요', players, canPick, canCancel, onSkins, onDone, back }) {
            const state = {};
            players.forEach((p, i) => { state[p.id] = { index: i, ready: false }; });
            const heading = el('h1', '', title);
            const cards = el('div', 'cards');
            // 이 컴퓨터에서 고르는 사람이 한 명이면 마우스를 올린 카드가 곧 고르고 있는 카드입니다
            const locals = players.filter(p => p.keys);
            let hovered = -1;
            const nodes = CHARACTERS.map((char, index) => {
                const card = el('button', 'picker-card');
                card.type = 'button';
                card.tabIndex = -1;
                card.dataset.char = char;
                const face = el('div', 'face');
                const body = el('div', 'body');
                const dino = el('div', 'dino');
                dino.style.backgroundImage = `url('assets/${char}.png')`;
                const tags = el('div', 'tags');
                body.append(dino);
                face.append(body, el('span', '', char.toUpperCase()), tags);
                card.append(face);
                card.addEventListener('pointerenter', e => {
                    if (e.pointerType === 'touch') return;
                    Sound.play('move');
                    hovered = index;
                    if (locals.length === 1 && !state[locals[0].id].ready) state[locals[0].id].index = index;
                    render();
                });
                card.addEventListener('pointerleave', () => {
                    if (hovered === index) hovered = -1;
                    render();
                });
                card.addEventListener('click', e => {
                    const mine = locals.find(q => state[q.id].ready && state[q.id].index === index);
                    if (mine) {
                        if (e.detail < 2) cancel(mine.id); // 두 번 빠르게 눌러 고르자마자 취소되지 않게 합니다
                        return;
                    }
                    const p = locals.find(q => !state[q.id].ready);
                    if (!p) return;
                    state[p.id].index = index;
                    render();
                    confirm(p.id);
                });
                cards.append(card);
                return { card, face, body, tags, active: false, shown: null };
            });
            // 스킨은 준비를 마친 뒤에도 경기가 시작되기 전까지 바꿀 수 있습니다
            const skins = {}, pads = el('div', 'pads'), nextSkin = {}, guides = {}, attacks = {};
            for (const p of locals) {
                const slot = p.slot || p.id;
                skins[p.id] = Skins.load(slot);
                const pad = el('div', `pad ${p.id}`), group = el('div', 'skins');
                const pick = el('span', 'step'), decide = el('span', 'step'), decideWord = el('b', 'decide');
                listed(p.keys.left).forEach((code, i) => {
                    const pair = el('span', 'pair');
                    pair.append(Keycap.node(code), Keycap.node(listed(p.keys.right)[i]));
                    pick.append(pair);
                });
                pick.append(el('b', '', '고르기'));
                decide.append(...listed(p.keys.ok).map(Keycap.node), decideWord);
                guides[p.id] = { pick, decideWord };
                const steps = el('div', 'steps');
                if (locals.length > 1) steps.append(el('span', 'who', p.label));
                steps.append(pick, decide);
                pad.append(steps, group);
                // 벽과 불은 고르는 것이 아니라 공룡을 따라갑니다
                const attack = el('div', 'attack'), wall = el('canvas', 'wall'), fire = el('canvas', 'fire');
                const wallName = el('strong'), fireName = el('strong'), attackWords = el('span', 'words');
                attackWords.append(wallName, fireName);
                attack.append(wall, fire, attackWords);
                group.append(attack);
                attacks[p.id] = { wall, fire, wallName, fireName, shown: null };
                nextSkin[p.id] = {};
                for (const kind in Skins.KINDS) {
                    const { label, art } = Skins.KINDS[kind];
                    const button = el('button', `skin ${kind}`);
                    button.type = 'button';
                    button.tabIndex = -1;
                    const picture = el('canvas'), name = el('strong');
                    const words = el('span', 'words'), frame = el('span', 'picture');
                    words.append(el('span', 'kind', label), name);
                    frame.append(picture);
                    button.append(...listed(p.keys[kind]).map(Keycap.node), frame, words);
                    const show = () => {
                        const id = skins[p.id][kind];
                        art.paint(picture, id);
                        name.textContent = art.SKINS.find(s => s.id === id).name;
                    };
                    nextSkin[p.id][kind] = () => {
                        skins[p.id][kind] = Skins.next(kind, skins[p.id][kind]);
                        Skins.save(slot, skins[p.id]);
                        show();
                        bounce(picture, HOP, 420);
                        Sound.play('skin');
                        if (onSkins) onSkins(p.id, { ...skins[p.id] });
                    };
                    button.addEventListener('click', () => { button.blur(); nextSkin[p.id][kind](); });
                    show();
                    group.append(button);
                }
                pads.append(pad);
                if (onSkins) onSkins(p.id, { ...skins[p.id] });
            }
            const notes = players.filter(p => p.note).map(p => el('p', 'note', p.note));

            function showAttack(attack, char) {
                if (attack.shown === char) return;
                const { wall, fire, wallName, fireName } = attack;
                Walls.paint(wall, char);
                Fireball.paint(fire, char);
                wallName.textContent = Walls.NAMES[char];
                fireName.textContent = Fireball.NAMES[char];
                if (attack.shown) [wall, fire].forEach(picture => bounce(picture, HOP, 420));
                attack.shown = char;
            }

            const takenBy = (index, except) => players.find(p => p.id !== except && state[p.id].ready && state[p.id].index === index);

            function render() {
                for (const p of locals) {
                    const { pick, decideWord } = guides[p.id];
                    pick.classList.toggle('off', state[p.id].ready);
                    decideWord.textContent = !state[p.id].ready ? '결정' : allReady() ? '준비!' : '취소';
                    showAttack(attacks[p.id], CHARACTERS[state[p.id].index]);
                }
                nodes.forEach((node, index) => {
                    const { card, body, tags } = node;
                    const taken = takenBy(index);
                    for (const p of players) {
                        const here = state[p.id].index === index;
                        card.classList.toggle(`sel-${p.id}`, Boolean(p.keys) && here && !state[p.id].ready);
                        card.classList.toggle(`ready-${p.id}`, here && state[p.id].ready);
                    }
                    const active = !taken && (hovered === index || locals.some(p => state[p.id].index === index));
                    card.classList.toggle('active', active);
                    if (active && !node.active) bounce(body, HOP, 420);
                    node.active = active;

                    const here = players.filter(p => state[p.id].index === index && (p.keys || state[p.id].ready));
                    const shown = here.map(p => p.id + state[p.id].ready).join();
                    if (shown === node.shown) return;
                    node.shown = shown;
                    tags.replaceChildren(...here.map(p => el('span', `tag ${p.id}`, state[p.id].ready ? `${p.label} 준비` : p.label)));
                });
            }

            function confirm(id) {
                if (state[id].ready) return;
                if (takenBy(state[id].index, id)) {
                    Sound.play('refuse');
                    return bounce(nodes[state[id].index].face, REFUSE, 260);
                }
                if (canPick && canPick(id, CHARACTERS[state[id].index]) === false) return;
                setReady(id, CHARACTERS[state[id].index]);
            }

            function setReady(id, char) {
                state[id].index = CHARACTERS.indexOf(char);
                state[id].ready = true;
                Sound.play('pick');
                render();
                const { face, body } = nodes[state[id].index];
                bounce(body, LEAP, 620);
                bounce(face, THUMP, 620);
                burst(body, [COLORS[id], '#ffd23f', '#ffffff']);
                if (!allReady()) return;
                window.removeEventListener('keydown', onKey);
                if (leave) leave.remove(); // 경기가 곧 시작됩니다
                const chars = {};
                for (const p of players) chars[p.id] = CHARACTERS[state[p.id].index];
                if (onDone) setTimeout(() => { if (!closed) { close(); onDone(chars, skins); } }, PICK_SHOW_MS);
            }

            const allReady = () => players.every(p => state[p.id].ready);

            function cancel(id) {
                if (closed || !state[id].ready || allReady()) return;
                if (canCancel && canCancel(id) === false) return;
                setUnready(id);
            }

            function setUnready(id) {
                state[id].ready = false;
                Sound.play('cancel');
                render();
                bounce(nodes[state[id].index].face, REFUSE, 260);
            }

            /** 누른 키의 키캡이 화면에서도 눌립니다 */
            function press(e) {
                const code = e.code === 'NumpadEnter' ? 'Enter' : e.code;
                for (const cap of pads.querySelectorAll('.cap')) if (cap.dataset.code === code) cap.classList.toggle('down', e.type === 'keydown');
            }
            function releaseAll() { pads.querySelectorAll('.down').forEach(cap => cap.classList.remove('down')); }

            function onKey(e) {
                for (const p of players) {
                    if (!p.keys) continue;
                    const kind = Object.keys(Skins.KINDS).find(k => [].concat(p.keys[k] || []).includes(e.code));
                    if (kind) {
                        e.preventDefault();
                        if (!e.repeat) nextSkin[p.id][kind]();
                        continue;
                    }
                    if (state[p.id].ready) {
                        if (![].concat(p.keys.ok).includes(e.code)) continue;
                        e.preventDefault();
                        if (!e.repeat) cancel(p.id);
                        continue;
                    }
                    const move = [].concat(p.keys.left).includes(e.code) ? -1 : [].concat(p.keys.right).includes(e.code) ? 1 : 0;
                    if (move) {
                        state[p.id].index = (state[p.id].index + move + CHARACTERS.length) % CHARACTERS.length;
                        Sound.play('move');
                    } else if ([].concat(p.keys.ok).includes(e.code)) { if (!e.repeat) confirm(p.id); }
                    else continue;
                    e.preventDefault();
                    render();
                }
            }

            const leave = back && backButton(back.label, () => { close(); back.onClick(); });
            let closed = false;
            function close() {
                if (closed) return;
                closed = true;
                window.removeEventListener('keydown', onKey);
                window.removeEventListener('keydown', press);
                window.removeEventListener('keyup', press);
                window.removeEventListener('blur', releaseAll);
                if (leave) leave.remove();
                hideOverlay();
            }

            window.addEventListener('keydown', onKey);
            window.addEventListener('keydown', press);
            window.addEventListener('keyup', press);
            window.addEventListener('blur', releaseAll);
            showOverlay('picker', heading, cards, pads, ...notes, ...(leave ? [leave.node] : []));
            render();
            return { setReady, setUnready, close, setTitle(value) { heading.textContent = value; } };
        }

        /**
         * 한 컴퓨터에서 하는 경기.
         * hands: 누가 어느 자리의 키를 쓰는지. { p1: ['p1'], p2: ['p2'] }이면 둘이 나눠 쓰고, { p1: ['p1', 'p2'] }면 한 사람이 다 씁니다
         * beforeTick(match): 매 틱 직전에 부릅니다. AI가 여기서 GameRules.input을 넣습니다.
         * onFinish(match): 두 라운드가 끝나면 부릅니다.
         * pauseButtons: 일시정지 창에 더할 버튼들
         */
        function play({ chars, skins, names, hands, beforeTick, onFinish, pauseButtons = [] }) {
            const match = GameRules.createMatch();
            const info = { chars, skins, names };
            previous = null;
            effects = [];
            hideOverlay();

            // 멈춘 동안 뗀 키도 알려야 이어 할 때 계속 누른 것으로 남지 않습니다
            const onInput = (player, action) => { if (!loop.paused() || action === 'release') GameRules.input(match, player, action); };
            let unbind = () => {};
            /** 설정에서 고른 키를 경기와 화면의 안내에 적용합니다 */
            function useKeys() {
                unbind();
                unbind = bindControls(Settings.controls(hands), onInput);
                info.keys = Settings.labels(hands);
            }
            useKeys();
            const loop = createLoop({
                tick() {
                    if (beforeTick) beforeTick(match);
                    GameRules.step(match);
                },
                frame(part) {
                    draw(match, info, part);
                    if (match.phase !== 'finished') return;
                    stop();
                    if (onFinish) onFinish(match);
                }
            });

            function pause() {
                if (loop.paused() || match.phase === 'finished') return;
                loop.pause();
                const gear = SettingsWindow.button(host, {
                    onOpen: () => paintScenery(match), // 설정 창이 공룡과 점수판을 반만 가리지 않게 배경만 남깁니다
                    onClose() {
                        for (const player in hands) GameRules.input(match, player, 'release'); // 키가 바뀌면 뗀 것을 알 수 없습니다
                        useKeys();
                        draw(match, info);
                    }
                });
                showPause([{ label: '계속하기', primary: true, onClick: resume }, ...pauseButtons, gear]);
            }
            function resume() {
                if (!loop.paused()) return;
                hideOverlay();
                Music.resume();
                loop.resume();
            }
            function onKey(e) {
                if (e.code !== 'Escape' || e.repeat) return;
                if (loop.paused()) resume(); else pause();
            }
            function onHide() { if (document.hidden) pause(); }
            function stop() {
                loop.stop();
                unbind();
                window.removeEventListener('keydown', onKey);
                window.removeEventListener('blur', pause);
                document.removeEventListener('visibilitychange', onHide);
            }
            window.addEventListener('keydown', onKey);
            window.addEventListener('blur', pause);
            document.addEventListener('visibilitychange', onHide);
            loop.start();
            return { match, pause, resume, stop };
        }

        function paintScenery(match) {
            resize();
            ctx.setTransform(canvas.width / W, 0, 0, canvas.width / W, 0, 0);
            drawScenery(match);
        }
        function paintBackdrop() { paintScenery(GameRules.createMatch()); }

        /** 경기 뒤에 비칠 배경만 그립니다(로비, 캐릭터 선택). */
        function drawBackdrop() {
            paintBackdrop();
            Scenery.loaded.then(() => { if (!overlay.hidden && !sceneId) paintBackdrop(); }); // 그사이 경기가 시작됐으면 건드리지 않습니다
        }

        return { draw, drawBackdrop, pickCharacters, play, showPanel, showOffline, showResult, showOverlay, hideOverlay, resetEffects() { previous = null; effects = []; } };
    }

    /** 화면 구석의 돌아가기 버튼. Esc를 눌러도 됩니다. 화면을 닫을 때 remove()를 부릅니다. */
    function backButton(label, onClick) {
        const node = document.createElement('button');
        node.type = 'button';
        node.className = 'dot-button back';
        node.textContent = label;
        node.addEventListener('click', onClick);
        const onKey = e => {
            if (e.code !== 'Escape' || e.repeat) return;
            e.preventDefault();
            Sound.play('cancel');
            onClick();
        };
        window.addEventListener('keydown', onKey);
        return { node, remove() { window.removeEventListener('keydown', onKey); node.remove(); } };
    }

    /** 키보드를 up / down / release 입력으로 바꿉니다. 돌려준 함수를 부르면 연결을 끊습니다. */
    function bindControls(controls, onInput) {
        const down = new Set();
        const release = code => {
            if (!down.delete(code)) return;
            const [player, action] = controls[code];
            const stillHeld = [...down].some(c => controls[c][0] === player && controls[c][1] === 'down');
            if (action === 'down' && !stillHeld) onInput(player, 'release');
        };
        const onDown = e => {
            const control = controls[e.code];
            if (!control || e.ctrlKey || e.metaKey || e.altKey) return;
            if (e.target instanceof HTMLButtonElement) e.target.blur();
            e.preventDefault();
            if (down.has(e.code)) return;
            down.add(e.code);
            onInput(control[0], control[1]);
        };
        const onUp = e => release(e.code);
        const onBlur = () => [...down].forEach(release);
        window.addEventListener('keydown', onDown);
        window.addEventListener('keyup', onUp);
        window.addEventListener('blur', onBlur);
        return () => {
            window.removeEventListener('keydown', onDown);
            window.removeEventListener('keyup', onUp);
            window.removeEventListener('blur', onBlur);
        };
    }

    /** 화면 주사율과 상관없이 1초에 60번 tick을 부릅니다. frame에는 다음 틱까지 지난 비율을 넘깁니다. */
    function createLoop({ tick, frame }) {
        let id = 0, last = 0, owed = 0, paused = false;
        function run(now) {
            id = requestAnimationFrame(run);
            let elapsed = now - last;
            last = now;
            // 60Hz 화면에서는 한 장면에 정확히 한 틱씩 진행해 떨림을 없앱니다
            if (Math.abs(elapsed - TICK_MS) < 2) elapsed = TICK_MS;
            owed = Math.min(owed + elapsed, TICK_MS * 6);
            while (owed >= TICK_MS - 0.01) {
                owed -= TICK_MS;
                tick();
            }
            frame(owed / TICK_MS);
        }
        function start() {
            last = performance.now();
            owed = 0;
            id = requestAnimationFrame(run);
        }
        return {
            start,
            stop() { cancelAnimationFrame(id); },
            pause() { paused = true; cancelAnimationFrame(id); },
            resume() { paused = false; start(); },
            paused: () => paused
        };
    }

    return { mount, backButton, bindControls, createLoop, CHARACTERS, PICK_SHOW_MS };
})();
