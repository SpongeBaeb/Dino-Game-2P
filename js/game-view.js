/**
 * DinoJam 공통 경기 화면
 *
 * GameRules의 match를 그대로 받아 그립니다. 규칙은 전혀 바꾸지 않습니다.
 *
 *   const view = GameView.mount(element);            // 무대(캔버스와 겹침 화면)를 만든다
 *   const picker = view.pickCharacters({ ... });     // 캐릭터 선택
 *   const game = view.play({ ... });                 // 한 컴퓨터에서 하는 경기(로컬, 싱글)
 *   view.draw(match, { chars, skins, names, keys, you });   // 한 장면만 그리기(온라인). you는 내 쪽 표시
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
    // 고기가 넘어가는 장면(맞는 장면이 끝난 뒤의 틱): 화산이 터져 놀라고, 놓치고, 알아채고, 새 주인이 물고, 돌아서 달아납니다
    const BOOM_AT = 14, DROP_AT = 20, NOTICE_AT = 50, SNATCH_AT = 80, FLEE_AT = 90, HOME_AT = 124;
    /** assets/faces.png의 줄. 칸은 공룡 넷 x 서 있는 동작 4칸입니다 */
    const FACE = { smug: 0, shock: 1, angry: 2, hungry: 3 };
    const FACE_ORDER = ['mort', 'doux', 'tard', 'vita'];
    // 맞는 순간: 잠깐 멈췄다가(HIT_STOP) SLOW_END까지 느리게 보여 주고, HIT_SHOW_TICKS에 원래 속도로 돌아옵니다
    const HIT_STOP_TICKS = 6, SLOW_END = 62, SLOW_SPEED = .16, FADE_TICKS = 24;
    const COLORS = { p1: '#1c6fd1', p2: '#c93a26', ink: '#14283f' };
    const DISPLAY = "'Supply Center', 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', sans-serif";
    const BODY = "'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', sans-serif";

    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

    function loadImage(name) {
        const img = new Image();
        img.src = `assets/${name}.png`;
        return img;
    }
    const images = {};
    for (const name of [...CHARACTERS, 'explosion', 'faces']) images[name] = loadImage(name);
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
        return { tile, px, width: cols * px };
    }

    /** 라운드 시작부터 땅이 지나간 거리. 속도가 일정하게 빨라지는 것을 그대로 더한 값입니다. */
    function distance(match) {
        const t = match.roundTick;
        return R.MIN_SPEED * t + (R.MAX_SPEED - R.MIN_SPEED) * t * t / (2 * R.ROUND_TICKS);
    }

    function mount(host) {
        host.classList.add('stage');
        const canvas = el('canvas');
        const overlay = el('div', 'overlay');
        overlay.hidden = true;
        host.append(canvas, overlay);
        const ctx = canvas.getContext('2d');
        const ground = makeGround();

        let effects = [];
        let previous = null;

        function resize() {
            const box = host.getBoundingClientRect();
            const ratio = window.devicePixelRatio || 1;
            const w = Math.max(1, Math.round(box.width * ratio));
            if (canvas.width === w) return;
            canvas.width = w;
            canvas.height = Math.round(w * H / W);
        }

        // ---------- 그리기 도구 (y는 아래에서 위로) ----------

        function text(value, x, y, size, options) {
            const o = options || {};
            ctx.font = `700 ${size}px ${o.font || BODY}`;
            if (o.maxWidth && ctx.measureText(value).width > o.maxWidth) { // 칸을 넘으면 글자를 줄입니다
                size *= o.maxWidth / ctx.measureText(value).width;
                ctx.font = `700 ${size}px ${o.font || BODY}`;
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
            ctx.fillText(value, x, y);
        }

        function box(x, y, w, h, radius, color) {
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.roundRect(x, y, w, h, radius);
            ctx.fill();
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

        function drawScenery(match) {
            Scenery.draw(ctx, match);
            const scroll = distance(match) * (match.round === 1 ? 1 : -1);
            const start = -ground.width - (((scroll % ground.width) + ground.width) % ground.width);
            ctx.imageSmoothingEnabled = false;
            for (let x = start; x < W + ground.width; x += ground.width) {
                ctx.drawImage(ground.tile, Math.round(x), H - R.GROUND_Y, ground.width, R.GROUND_Y);
            }
            Scenery.tintGround(ctx, match, H - R.GROUND_Y, R.GROUND_Y);
        }

        /**
         * 공룡 뒤로 번지는 화산빛. 언덕이 어두워진 만큼 공룡이 도드라지게 합니다.
         * 장애물보다 먼저 그리므로 불덩이나 벽을 가리지 않습니다.
         */
        function halo(cx, bottom, strength) {
            const y = H - bottom - 30, radius = 60;
            const light = ctx.createRadialGradient(cx, y, 8, cx, y, radius);
            for (const [at, alpha] of [[0, .52], [.4, .43], [.7, .17], [1, 0]]) light.addColorStop(at, `rgba(255,190,112,${alpha * strength})`);
            ctx.fillStyle = light;
            ctx.fillRect(cx - radius, y - radius, radius * 2, Math.min(radius * 2, H - R.GROUND_Y - y + radius));
        }

        /** light를 주면 공룡 대신 그 자리의 후광만 그립니다 */
        function drawDinos(match, info, light = 0) {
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
            } else if (!over && r.y > R.GROUND_Y) {
                frame = r.vy > 0 ? 12 : 8;
                angle = -r.vy * 2 * Math.PI / 180;
            } else if (!over && r.sliding) {
                frame = 18 + Math.floor(distance(match) / 30) % 6;
                flat = true; // 그림이 판정보다 커서, 납작하게 그려야 머리 위로 지나가는 불덩이와 겹치지 않습니다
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
            if (light) halo(runnerX, runnerY - 10, light);
            else if (scene && scene.runner) actor(info.chars[GameRules.runnerId(match)], scene.runner, frame, runnerX, runnerY - 10, runnerFlip);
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
            if (light) return halo(attackerX, attackerY - 10, light);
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

        /** 맞은 공룡으로 다가갔다가 돌아오는 카메라 */
        function camera(match) {
            const still = { scale: 1, x: W / 2, y: H / 2 };
            if (match.phase !== 'roundOver' || match.endReason !== 'hit' || match.phaseTick >= R.HIT_SHOW_TICKS || calm.matches) return still;
            const t = match.phaseTick;
            const enter = 1 - Math.pow(1 - Math.min(1, t / 10), 3);
            const leave = Math.max(0, Math.min(1, (t - SLOW_END) / (R.HIT_SHOW_TICKS - SLOW_END)));
            const near = enter * (1 - leave * leave * (3 - 2 * leave));
            const scale = 1 + 1.4 * near;
            const blow = knockback(match);
            const dino = GameRules.screenX(match, match.runner.x, R.BODY) + R.BODY / 2 + (match.round === 1 ? -blow.back : blow.back);
            const shake = Math.max(0, 1 - t / 16) * 5;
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
                Fireball.burst(ctx, s * 1.2, GameRules.screenX(match, match.runner.x, R.BODY) + R.BODY / 2 - toward * 16, H - o.y - o.h / 2);
                return;
            }
            const alpha = Math.max(0, Math.min(1, (R.HIT_SHOW_TICKS - match.phaseTick) / 14));
            Walls.shatter(ctx, skinsOf(info, GameRules.attackerId(match)).wall,
                { x, base: H - o.y, w: o.w, h: o.h, flip: match.round === 2 }, s, toward, alpha);
        }

        // ---------- 고기가 넘어가는 장면 ----------
        // 화산이 터지는 소리에 도망가던 공룡이 펄쩍 뛰며 고기를 놓치고, 쫓던 공룡이 달려와 낚아채 제자리로 달아납니다.
        // 화면은 흔들지 않고, 공룡이 놀라 뛰고 떠는 모습으로만 땅울림을 보여 줍니다. 고기를 지켜 냈으면 터지지 않고 웃습니다.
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
                text('!', x, H - y - 66, size, { color: '#ffd23f', outline: COLORS.ink, outlineWidth: 5 });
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
                    Fireball.draw(ctx, match.tick, flip ? x + o.w : x, H - o.y, flip);
                    continue;
                }
                // 솟은 뒤 지난 시간을 움직인 거리로 셈해, 온라인에서 장면이 건너뛰어도 이어집니다
                const age = calm.matches ? 99 : (R.ATTACKER_X - o.w - o.x) / GameRules.obstacleSpeed(match, o);
                Walls.draw(ctx, skinsOf(info, GameRules.attackerId(match)).wall, { x, base: H - o.y, w: o.w, h: o.h, age, flip: match.round === 2 });
            }
        }

        /** 상태가 바뀐 순간을 보고 효과를 붙입니다. 온라인에서 장면이 건너뛰어도 안전합니다. */
        function updateEffects(match) {
            const now = { round: match.round, phase: match.phase, jumps: match.runner.jumps };
            if (previous && previous.round === now.round) {
                const x = GameRules.screenX(match, match.runner.x, R.BODY) + R.BODY / 2;
                if (previous.jumps === 1 && now.jumps === 2) effects.push({ x, y: match.runner.y - 26, size: 48, tick: match.tick });
            } else {
                effects = [];
            }
            previous = now;
            effects = effects.filter(e => match.tick >= e.tick && match.tick - e.tick < 27);
            for (const e of effects) sprite(images.explosion, Math.floor((match.tick - e.tick) / 3), e.size, e.x, e.y, false, 0);
            const a = match.attacker;
            if (match.phase === 'playing' && a.recoil > 0) {
                const flip = match.round === 2;
                const mouth = GameRules.screenX(match, a.x, R.BODY) + (flip ? R.BODY + 18 : -18);
                Fireball.launch(ctx, R.RECOIL_TICKS - a.recoil, mouth, H - R.FIRE_Y - R.FIRE_H, flip);
            }
        }

        function drawStamina(match) {
            if (match.phase !== 'playing') return;
            const a = match.attacker;
            const big = GameRules.bigWallReady(match);
            const width = 72;
            const x = GameRules.screenX(match, a.x, R.BODY) + R.BODY / 2 - width / 2;
            const y = H - a.y - 62;
            box(x - 2, y - 2, width + 4, 12, 6, COLORS.ink);
            const low = a.stamina < R.FIRE_COST;
            if (a.stamina > 0) box(x, y, Math.max(8, width * a.stamina / R.MAX_STAMINA), 8, 4, big ? '#ffffff' : low ? '#ff6a4d' : '#ffd23f');
            if (a.charging) {
                text(big ? '큰 벽!' : '벽 충전', x + width / 2, y - 16, 14, { color: big ? '#ffd23f' : '#fff', outline: COLORS.ink });
            }
        }

        function drawHud(match, info) {
            const running = GameRules.runnerId(match);
            for (const id of ['p1', 'p2']) {
                const left = id === 'p1';
                const x = left ? 16 : W - 16 - 230;
                const edge = left ? x + 14 : x + 216;
                const other = left ? x + 216 : x + 14;
                box(x, 14, 230, 50, 12, COLORS[id]);
                let name = info.names[id];
                ctx.font = `700 15px ${BODY}`;
                while (name.length > 1 && ctx.measureText(name).width > 110) name = name.slice(0, -1);
                if (name !== info.names[id]) name += '…';
                text(name, edge, 30, 15, { color: '#fff', align: left ? 'left' : 'right' });
                text((running === id ? '추격' : '도망') + (info.you === id ? ' (나)' : ''), edge, 49, 13, { color: '#fff', align: left ? 'left' : 'right' });
                text(String(match.scores[id]), other, 40, 28, { color: '#fff', font: DISPLAY, align: left ? 'right' : 'left' });
            }
            if (Scenery.busy(match)) return; // 화산이 솟는 자리라 시계를 잠깐 숨깁니다
            const seconds = GameRules.secondsLeft(match);
            const hurry = match.phase === 'playing' && seconds <= 10;
            text(String(seconds), W / 2, 34, 40, { font: DISPLAY, color: hurry ? '#ffd23f' : '#fff', outline: COLORS.ink });
            text(`라운드 ${match.round} / 2`, W / 2, 68, 13, { color: '#fff', outline: COLORS.ink, outlineWidth: 4 });
        }

        function drawCountdown(match, info) {
            const left = Math.ceil((R.COUNTDOWN_TICKS - match.phaseTick) / R.TICKS_PER_SECOND);
            text(String(Math.max(1, left)), W / 2, 205, 96, { font: DISPLAY, color: '#ffd23f', outline: COLORS.ink, outlineWidth: 14 });
            for (const id of ['p1', 'p2']) {
                const runner = GameRules.roleOf(match, id) === 'runner';
                const onLeft = runner === (match.round === 1);
                const x = onLeft ? 24 : W - 24 - 250;
                const keys = info.keys && info.keys[id];
                box(x, 150, 250, keys ? 128 : 74, 14, 'rgba(255,255,255,.94)');
                text(info.names[id] + (info.you === id ? ' (나)' : ''), x + 125, 171, 15, { color: COLORS[id], maxWidth: 226 });
                text(runner ? '고기를 쫓아라!' : '고기 물고 도망!', x + 125, 199, 24);
                if (!keys) continue;
                const lines = runner
                    ? [`${keys.up}  점프, 두 번 누르면 2단 점프`, `${keys.down}  누르고 있으면 슬라이드`]
                    : [`${keys.up}  파이어볼`, `${keys.down}  벽, 길게 누르면 큰 벽`];
                lines.forEach((line, i) => text(line, x + 125, 231 + i * 25, 14, { maxWidth: 226 }));
            }
        }

        function drawRoundOver(match, info) {
            const id = GameRules.runnerId(match);
            // 위로는 분화구, 아래로는 날아가는 고기를 가리지 않는 자리입니다
            box(W / 2 - 190, 180, 380, 82, 16, 'rgba(255,255,255,.95)');
            text(match.endReason === 'hit' ? '맞았다!' : '60초를 버텼다!', W / 2, 205, 26, { color: match.endReason === 'hit' ? COLORS.p2 : COLORS.p1 });
            text(`${info.names[id]}  ${match.scores[id]}점`, W / 2, 237, 18, { maxWidth: 350 });
        }

        function draw(match, info) {
            resize();
            ctx.setTransform(canvas.width / W, 0, 0, canvas.width / W, 0, 0);
            const view = camera(match);
            ctx.save();
            ctx.translate(W / 2, H / 2);
            ctx.scale(view.scale, view.scale);
            ctx.translate(-view.x, -view.y);
            drawScenery(match);
            const lavaLight = Scenery.lavaLight(match);
            if (lavaLight > 0) drawDinos(match, info, lavaLight);
            // 라운드가 끝나면 장애물은 고기가 날아가기 전에 사라집니다
            const fade = match.phase === 'roundOver' ? 1 - match.phaseTick / FADE_TICKS : match.phase === 'finished' ? 0 : 1;
            if (fade > 0) {
                ctx.globalAlpha = fade;
                drawObstacles(match, info);
                ctx.globalAlpha = 1;
            }
            drawDinos(match, info);
            drawImpact(match, info);
            updateEffects(match);
            drawStamina(match);
            ctx.restore();
            drawHud(match, info);
            if (match.phase === 'countdown') drawCountdown(match, info);
            if (match.phase === 'roundOver' && afterShow(match) >= 0) drawRoundOver(match, info);
        }

        // ---------- 겹침 화면 ----------

        function hideOverlay() {
            overlay.hidden = true;
            overlay.className = 'overlay';
            overlay.replaceChildren();
        }

        function showOverlay(className, ...nodes) {
            overlay.className = `overlay ${className}`.trim();
            overlay.replaceChildren(...nodes);
            overlay.hidden = false;
        }

        /** 안내 창. buttons: [{ label, onClick, primary }] */
        function showPanel({ title, lines = [], buttons = [] }) {
            const panel = el('div', 'panel');
            panel.append(el('h1', '', title), ...lines.map(line => el('p', '', line)));
            const row = el('div', 'buttons');
            for (const b of buttons) {
                const button = el('button', b.primary ? 'primary' : '', b.label);
                button.type = 'button';
                button.addEventListener('click', b.onClick);
                row.append(button);
            }
            if (buttons.length) panel.append(row);
            showOverlay('', panel);
            const first = row.querySelector('.primary');
            if (first) first.focus();
        }

        /**
         * 캐릭터 선택.
         * players: [{ id: 'p1', label: 'P1', keys: { left, right, ok, wall, meat }, hint: '설명', slot: 'p1' }]
         *          keys가 없는 사람은 다른 컴퓨터에 있거나 AI입니다.
         *          keys.wall, keys.meat는 스킨을 다음 것으로 바꾸는 키이고, slot은 고른 스킨을 저장할 자리입니다(없으면 id).
         * onSkins(id, skins): 스킨을 바꿀 때마다 부릅니다.
         * canPick(id, char): false를 돌려주면 확정을 보류합니다. 서버 응답 뒤 setReady로 확정합니다.
         * 모두 고르기 전에는 자기 카드를 다시 누르거나 결정 키를 다시 눌러 취소할 수 있습니다.
         * canCancel(id): false를 돌려주면 취소를 보류합니다. 서버 응답 뒤 setUnready로 취소합니다.
         * onDone(chars, skins): 모두 고르면 { p1: 'mort', p2: 'doux' }, { p1: { wall, meat } } 모양으로 부릅니다.
         */
        function pickCharacters({ title = '캐릭터를 골라 주세요', players, canPick, canCancel, onSkins, onDone }) {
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
            const skins = {}, skinRow = el('div', 'skins'), nextSkin = {};
            for (const p of locals) {
                const slot = p.slot || p.id;
                skins[p.id] = Skins.load(slot);
                const group = el('div', `skin-group ${p.id}`);
                if (locals.length > 1) group.append(el('b', '', p.label));
                nextSkin[p.id] = {};
                for (const kind in Skins.KINDS) {
                    const { label, art } = Skins.KINDS[kind];
                    const button = el('button', `skin ${kind}`);
                    button.type = 'button';
                    button.tabIndex = -1;
                    const picture = el('canvas'), name = el('strong');
                    const words = el('span', 'words'), top = el('span', 'kind', label);
                    if (p.keys[`${kind}Label`]) top.append(el('kbd', '', p.keys[`${kind}Label`]));
                    words.append(top, name);
                    button.append(picture, words);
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
                        if (onSkins) onSkins(p.id, { ...skins[p.id] });
                    };
                    button.addEventListener('click', () => { button.blur(); nextSkin[p.id][kind](); });
                    show();
                    group.append(button);
                }
                skinRow.append(group);
                if (onSkins) onSkins(p.id, { ...skins[p.id] });
            }
            const hints = el('div', 'hints');
            players.filter(p => p.hint).forEach(p => hints.append(el('p', '', p.hint)));

            const takenBy = (index, except) => players.find(p => p.id !== except && state[p.id].ready && state[p.id].index === index);

            function render() {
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
                if (takenBy(state[id].index, id)) return bounce(nodes[state[id].index].face, REFUSE, 260);
                if (canPick && canPick(id, CHARACTERS[state[id].index]) === false) return;
                setReady(id, CHARACTERS[state[id].index]);
            }

            function setReady(id, char) {
                state[id].index = CHARACTERS.indexOf(char);
                state[id].ready = true;
                render();
                const { face, body } = nodes[state[id].index];
                bounce(body, LEAP, 620);
                bounce(face, THUMP, 620);
                burst(body, [COLORS[id], '#ffd23f', '#ffffff']);
                if (!allReady()) return;
                window.removeEventListener('keydown', onKey);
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
                render();
                bounce(nodes[state[id].index].face, REFUSE, 260);
            }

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
                    if (move) state[p.id].index = (state[p.id].index + move + CHARACTERS.length) % CHARACTERS.length;
                    else if ([].concat(p.keys.ok).includes(e.code)) { if (!e.repeat) confirm(p.id); }
                    else continue;
                    e.preventDefault();
                    render();
                }
            }

            let closed = false;
            function close() {
                if (closed) return;
                closed = true;
                window.removeEventListener('keydown', onKey);
                hideOverlay();
            }

            window.addEventListener('keydown', onKey);
            showOverlay('picker', heading, cards, skinRow, hints);
            render();
            return { setReady, setUnready, close, setTitle(value) { heading.textContent = value; } };
        }

        /**
         * 한 컴퓨터에서 하는 경기.
         * controls: { KeyW: ['p1', 'up'], KeyS: ['p1', 'down'], ... } (KeyboardEvent.code 기준이라 한글 입력 상태에서도 됩니다)
         * beforeTick(match): 매 틱 직전에 부릅니다. AI가 여기서 GameRules.input을 넣습니다.
         * onFinish(match): 두 라운드가 끝나면 부릅니다.
         * pauseButtons: 일시정지 창에 더할 버튼들
         */
        function play({ chars, skins, names, keys, controls, beforeTick, onFinish, pauseButtons = [] }) {
            const match = GameRules.createMatch();
            const info = { chars, skins, names, keys };
            previous = null;
            effects = [];
            hideOverlay();

            const unbind = bindControls(controls, (player, action) => { if (!loop.paused()) GameRules.input(match, player, action); });
            const loop = createLoop({
                tick() {
                    if (beforeTick) beforeTick(match);
                    GameRules.step(match);
                },
                frame() {
                    draw(match, info);
                    if (match.phase !== 'finished') return;
                    stop();
                    if (onFinish) onFinish(match);
                }
            });

            function pause() {
                if (loop.paused() || match.phase === 'finished') return;
                loop.pause();
                showPanel({
                    title: '잠깐 멈춤',
                    lines: ['Esc를 누르거나 계속하기를 누르면 이어서 합니다.'],
                    buttons: [{ label: '계속하기', primary: true, onClick: resume }, ...pauseButtons]
                });
            }
            function resume() {
                if (!loop.paused()) return;
                hideOverlay();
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

        /** 경기 뒤에 비칠 배경만 그립니다(로비, 캐릭터 선택). */
        function drawBackdrop() {
            const paint = () => {
                resize();
                ctx.setTransform(canvas.width / W, 0, 0, canvas.width / W, 0, 0);
                drawScenery(GameRules.createMatch());
            };
            paint();
            Scenery.loaded.then(() => { if (!overlay.hidden) paint(); }); // 그사이 경기가 시작됐으면 건드리지 않습니다
        }

        return { draw, drawBackdrop, pickCharacters, play, showPanel, showOverlay, hideOverlay, resetEffects() { previous = null; effects = []; } };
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

    /** 화면 주사율과 상관없이 1초에 60번 tick을 부릅니다. */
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
            frame();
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

    return { mount, bindControls, createLoop, CHARACTERS, PICK_SHOW_MS };
})();
