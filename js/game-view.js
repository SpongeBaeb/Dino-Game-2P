/**
 * DinoJam 공통 경기 화면
 *
 * GameRules의 match를 그대로 받아 그립니다. 규칙은 전혀 바꾸지 않습니다.
 *
 *   const view = GameView.mount(element);            // 무대(캔버스와 겹침 화면)를 만든다
 *   const picker = view.pickCharacters({ ... });     // 캐릭터 선택
 *   const game = view.play({ ... });                 // 한 컴퓨터에서 하는 경기(로컬, 싱글)
 *   view.draw(match, { chars, names, keys, you });   // 한 장면만 그리기(온라인). you는 내 쪽 표시
 */
const GameView = (() => {
    'use strict';

    const R = GameRules.RULES;
    const W = R.WORLD_WIDTH;
    const H = 450;
    const TICK_MS = 1000 / R.TICKS_PER_SECOND;
    const CHARACTERS = ['mort', 'doux', 'tard', 'vita'];
    const PICK_SHOW_MS = 750; // 마지막 사람이 고른 뒤 움직임을 보여 주는 시간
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
    for (const name of [...CHARACTERS, 'background', 'explosion', 'wall']) images[name] = loadImage(name);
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
            ctx.fillStyle = '#3f9df5';
            ctx.fillRect(0, 0, W, H);
            const bg = images.background;
            if (ready(bg)) {
                const h = 440, w = h * bg.naturalWidth / bg.naturalHeight;
                ctx.imageSmoothingEnabled = true;
                ctx.drawImage(bg, (W - w) / 2, H - R.GROUND_Y - h + 16, w, h);
            }
            const scroll = distance(match) * (match.round === 1 ? 1 : -1);
            const start = -(((scroll % ground.width) + ground.width) % ground.width);
            ctx.imageSmoothingEnabled = false;
            for (let x = start; x < W; x += ground.width) {
                ctx.drawImage(ground.tile, Math.round(x), H - R.GROUND_Y, ground.width, R.GROUND_Y);
            }
        }

        function drawDinos(match, info) {
            const mirrored = match.round === 2;
            const running = match.phase === 'playing';
            const runFrame = 4 + Math.floor(distance(match) / 30) % 6;
            const idleFrame = Math.floor(match.tick / 10) % 4;
            const center = body => GameRules.screenX(match, body.x, R.BODY) + R.BODY / 2;

            const r = match.runner;
            let frame = running ? runFrame : idleFrame;
            let angle = 0;
            let flat = false;
            if (match.phase === 'roundOver' && match.endReason === 'hit') frame = 14 + Math.floor(match.phaseTick / 6) % 3;
            else if (r.y > R.GROUND_Y) {
                frame = r.vy > 0 ? 12 : 8;
                angle = -r.vy * 2 * Math.PI / 180;
            } else if (r.sliding) {
                frame = 18 + Math.floor(distance(match) / 30) % 6;
                flat = true; // 그림이 판정보다 커서, 납작하게 그려야 머리 위로 지나가는 불덩이와 겹치지 않습니다
            }
            sprite(images[info.chars[GameRules.runnerId(match)]], frame, 64, center(r), r.y - (flat ? 8 : 10), mirrored, angle, flat ? .78 : 1);

            // 공격자는 앞서 달리다가, 공격할 때만 주자를 돌아봅니다
            const a = match.attacker;
            const facingRunner = a.recoil > 0 || a.charging || !running;
            const shake = a.charging && !calm.matches ? Math.sin(match.tick * 1.6) * 1.5 : 0;
            sprite(images[info.chars[GameRules.attackerId(match)]], running ? runFrame : idleFrame, 64,
                center(a) + shake, a.y - 10, facingRunner !== mirrored, 0);
        }

        /** 주자를 맞힌 불덩이. 폭발로 바뀌므로 그리지 않습니다. */
        function hitBy(match) {
            if (match.phase !== 'roundOver' || match.endReason !== 'hit') return null;
            const body = GameRules.runnerBox(match);
            return match.obstacles.find(o => o.type === 'bullet' && GameRules.overlaps(body, o)) || null;
        }

        function drawObstacles(match) {
            const spent = hitBy(match);
            for (const o of match.obstacles) {
                if (o === spent) continue;
                const x = GameRules.screenX(match, o.x, o.w);
                if (o.type === 'bullet') {
                    const flip = match.round === 2;
                    Fireball.draw(ctx, match.tick, flip ? x + o.w : x, H - o.y, flip);
                    continue;
                }
                ctx.fillStyle = '#5a2f1e';
                ctx.fillRect(x, H - o.y - o.h, o.w, o.h);
                if (!ready(images.wall)) continue;
                ctx.imageSmoothingEnabled = false;
                for (let y = 0; y < o.h; y += 20) ctx.drawImage(images.wall, x, H - o.y - y - 20, o.w, 20);
            }
        }

        /** 상태가 바뀐 순간을 보고 효과를 붙입니다. 온라인에서 장면이 건너뛰어도 안전합니다. */
        function updateEffects(match) {
            const now = { round: match.round, phase: match.phase, jumps: match.runner.jumps };
            if (previous && previous.round === now.round) {
                const x = GameRules.screenX(match, match.runner.x, R.BODY) + R.BODY / 2;
                if (previous.jumps === 1 && now.jumps === 2) effects.push({ x, y: match.runner.y - 26, size: 48, tick: match.tick });
                if (previous.phase === 'playing' && now.phase === 'roundOver' && match.endReason === 'hit') {
                    const fire = hitBy(match);
                    const side = match.round === 1 ? 16 : -16; // 불덩이가 날아온 쪽
                    if (fire) effects.push({ x: x + side, y: fire.y + fire.h / 2, burst: true, tick: match.tick });
                    else effects.push({ x, y: match.runner.y - 32, size: 96, tick: match.tick });
                }
            } else {
                effects = [];
            }
            previous = now;
            effects = effects.filter(e => match.tick >= e.tick && match.tick - e.tick < (e.burst ? Fireball.BURST_TICKS : 27));
            for (const e of effects) {
                const age = match.tick - e.tick;
                if (e.burst) Fireball.burst(ctx, age, e.x, H - e.y);
                else sprite(images.explosion, Math.floor(age / 3), e.size, e.x, e.y, false, 0);
            }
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
                text((running === id ? '도망' : '공격') + (info.you === id ? ' (나)' : ''), edge, 49, 13, { color: '#fff', align: left ? 'left' : 'right' });
                text(String(match.scores[id]), other, 40, 28, { color: '#fff', font: DISPLAY, align: left ? 'right' : 'left' });
            }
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
                text(runner ? '도망치기' : '공격하기', x + 125, 199, 24);
                if (!keys) continue;
                const lines = runner
                    ? [`${keys.up}  점프, 두 번 누르면 2단 점프`, `${keys.down}  누르고 있으면 슬라이드`]
                    : [`${keys.up}  파이어볼`, `${keys.down}  벽, 길게 누르면 큰 벽`];
                lines.forEach((line, i) => text(line, x + 125, 231 + i * 25, 14, { maxWidth: 226 }));
            }
        }

        function drawRoundOver(match, info) {
            const id = GameRules.runnerId(match);
            box(W / 2 - 190, 140, 380, 128, 16, 'rgba(255,255,255,.95)');
            text(match.endReason === 'hit' ? '맞았다!' : '60초 생존!', W / 2, 172, 30, { color: match.endReason === 'hit' ? COLORS.p2 : COLORS.p1 });
            text(`${info.names[id]}  ${match.scores[id]}점`, W / 2, 210, 20, { maxWidth: 350 });
            text(match.round === 1 ? '이제 역할을 바꿉니다' : '결과를 확인합니다', W / 2, 243, 15);
        }

        function draw(match, info) {
            resize();
            ctx.setTransform(canvas.width / W, 0, 0, canvas.width / W, 0, 0);
            drawScenery(match);
            drawObstacles(match);
            drawDinos(match, info);
            updateEffects(match);
            drawStamina(match);
            drawHud(match, info);
            if (match.phase === 'countdown') drawCountdown(match, info);
            if (match.phase === 'roundOver') drawRoundOver(match, info);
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
         * players: [{ id: 'p1', label: 'P1', keys: { left, right, ok }, hint: '설명' }]
         *          keys가 없는 사람은 다른 컴퓨터에 있거나 AI입니다.
         * canPick(id, char): false를 돌려주면 확정을 보류합니다. 서버 응답 뒤 setReady로 확정합니다.
         * onDone(chars): 모두 고르면 { p1: 'mort', p2: 'doux' } 모양으로 부릅니다.
         */
        function pickCharacters({ title = '캐릭터를 골라 주세요', players, canPick, onDone }) {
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
                card.addEventListener('click', () => {
                    const p = locals.find(q => !state[q.id].ready);
                    if (!p) return;
                    state[p.id].index = index;
                    render();
                    confirm(p.id);
                });
                cards.append(card);
                return { card, face, body, tags, active: false, shown: null };
            });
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
                if (!players.every(p => state[p.id].ready)) return;
                window.removeEventListener('keydown', onKey);
                const chars = {};
                for (const p of players) chars[p.id] = CHARACTERS[state[p.id].index];
                if (onDone) setTimeout(() => { if (!closed) { close(); onDone(chars); } }, PICK_SHOW_MS);
            }

            function onKey(e) {
                for (const p of players) {
                    if (!p.keys || state[p.id].ready) continue;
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
            showOverlay('picker', heading, cards, hints);
            render();
            return { setReady, close, setTitle(value) { heading.textContent = value; } };
        }

        /**
         * 한 컴퓨터에서 하는 경기.
         * controls: { KeyW: ['p1', 'up'], KeyS: ['p1', 'down'], ... } (KeyboardEvent.code 기준이라 한글 입력 상태에서도 됩니다)
         * beforeTick(match): 매 틱 직전에 부릅니다. AI가 여기서 GameRules.input을 넣습니다.
         * onFinish(match): 두 라운드가 끝나면 부릅니다.
         * pauseButtons: 일시정지 창에 더할 버튼들
         */
        function play({ chars, names, keys, controls, beforeTick, onFinish, pauseButtons = [] }) {
            const match = GameRules.createMatch();
            const info = { chars, names, keys };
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
            if (!ready(images.background)) images.background.addEventListener('load', paint, { once: true });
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
