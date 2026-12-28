/**
 * DinoJam 경기 배경: 낮, 노을, 화산 폭발, 밤
 *
 * match만 보고 그 순간의 배경을 그립니다. 따로 기억하는 상태가 없어서, 온라인에서 장면이
 * 건너뛰거나 되돌아가도 어긋나지 않습니다. 규칙과 판정에는 영향을 주지 않습니다.
 *
 * 1라운드 동안 서서히 노을이 지고, 라운드가 끝나 고기가 새 주인에게 넘어갈 때 화산이 터지고,
 * 2라운드는 밤입니다. 맞고 끝난 라운드는 맞는 장면(HIT_SHOW_TICKS)이 지나간 뒤에 터집니다.
 * 고기를 놓치는 까닭이 폭발이므로, 2라운드도 고기의 주인이 바뀌며 끝나면 한 번 더 터집니다.
 *
 *   Scenery.draw(ctx, match)              하늘, 화산, 언덕. 게임 좌표(800x450)로 그립니다.
 *                                         화면을 확대할 때를 위해 양옆으로 조금 넘치게 그립니다
 *   Scenery.groundLight(match)            땅에 곱해 입힐 그 시간대의 빛 색
 *   Scenery.lavaLight(match)              화산이 공룡을 비추는 세기 0~1. 공룡 뒤 후광에 씁니다
 *   Scenery.busy(match)                   폭발이 화면 위쪽을 쓰는 동안 true. 시계를 잠깐 비켜 줍니다
 *   Scenery.loaded                        그림을 다 불러오면 끝나는 Promise
 *
 * 그림은 tools/draw-scenery.py가 그립니다. 그림 한 칸이 도트 하나이고, 공룡의 도트와 크기가 같습니다.
 * 연기, 불기둥, 메테오도 같은 칸에 그린 뒤 한 번에 키워서 배경과 같은 도트로 보입니다.
 */
const Scenery = (() => {
    'use strict';

    const R = GameRules.RULES;
    const W = R.WORLD_WIDTH, H = 450;
    const PICTURE = { x: -40, y: -14, w: 880, h: 440 };
    const DOTS = { w: 330, h: 165 }, DOT = PICTURE.w / DOTS.w;
    const CRATER = { x: 405, y: 108 };
    // 분화구 윤곽. 연기와 불기둥은 이 선 위로만 보여서 화산 뒤에서 솟는 것처럼 보입니다
    const RIM = [[333, 117], [341, 101], [349, 101], [357, 103], [365, 111], [373, 109], [381, 109], [389, 114], [397, 114], [405, 111], [413, 111], [421, 114], [429, 111], [437, 109], [445, 109], [453, 106], [461, 103], [469, 98], [477, 122]];
    // 화산과 언덕의 윗선. 0부터 20px 간격이고, 메테오는 이 선 너머로 떨어집니다 (draw-scenery.py가 출력)
    const SKYLINE = [274, 274, 274, 271, 271, 269, 269, 266, 266, 266, 253, 234, 218, 202, 183, 157, 141, 103, 106, 109, 114,
        111, 109, 103, 125, 151, 167, 191, 213, 226, 245, 258, 271, 271, 269, 266, 266, 263, 261, 261, 258];
    // 메테오: 폭발 뒤 나타나는 틱, 떨어지는 자리 x, 크기. 양옆에 번갈아 하나씩만 보이게 합니다
    const METEORS = [[44, 118, 1], [72, 716, .8], [100, 52, .7], [122, 662, 1], [152, 142, .75], [178, 742, .9]];
    const METEOR_TICKS = 58;
    const TINT = { day: [255, 255, 255], dusk: [255, 222, 190], eruption: [222, 150, 150], night: [146, 160, 214] };

    const SKY = '#3a93ee';

    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const images = {};
    const loaded = Promise.all(['day', 'dusk', 'eruption', 'night', 'lava'].map(name => new Promise(done => {
        const img = images[name] = new Image();
        img.onload = img.onerror = done;
        img.src = `assets/scenery/${name}.png`;
    })));
    const ready = img => img.complete && img.naturalWidth > 0;

    const clamp = v => Math.min(1, Math.max(0, v));
    const ease = v => { v = clamp(v); return v * v * (3 - 2 * v); };
    const noise = n => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

    /** 폭발이 시작된 뒤 지난 틱. 아직이면 음수입니다. */
    function sinceEruption(match) {
        if (match.round === 1) {
            if (match.phase !== 'roundOver') return -1;
            return match.phaseTick - (match.endReason === 'hit' ? R.HIT_SHOW_TICKS : 0);
        }
        return R.ROUND_OVER_TICKS + (match.phase === 'countdown' ? match.phaseTick : R.COUNTDOWN_TICKS + match.roundTick);
    }

    /** 가장 가까운 폭발이 시작된 뒤 지난 틱. 2라운드 끝에 한 번 더 터지면 그때부터 다시 셉니다. */
    function sinceBlast(match) {
        if (match.round === 2 && match.phase === 'roundOver' && match.scores.p2 >= match.scores.p1) {
            const again = match.phaseTick - (match.endReason === 'hit' ? R.HIT_SHOW_TICKS : 0);
            if (again >= 0) return again;
        }
        return sinceEruption(match);
    }

    /** 지금의 하늘. 겹쳐 그릴 [그림 이름, 진하기]를 아래부터 돌려줍니다. */
    function layers(match) {
        if (match.round === 2) {
            const night = ease((sinceEruption(match) - R.ROUND_OVER_TICKS) / 165);
            if (night < 1) return [['eruption', 1], ['night', night]];
            return match.phase === 'roundOver' ? [['night', 1], ['eruption', .5 * power(sinceBlast(match))]] : [['night', 1]];
        }
        return [['day', 1], ['dusk', ease(roundProgress(match) * 1.05)], ['eruption', ease(sinceEruption(match) / 45)]];
    }

    function roundProgress(match) { return match.roundTick / R.ROUND_TICKS; }

    /** 폭발의 세기. 솟기 시작해 고기가 새 주인에게 닿을 때 가장 크고, 밤이 오면 잔불만 남습니다. */
    function power(since) {
        if (since < 0) return 0;
        // 첫 폭발은 공룡이 놀라기 전에 뚜렷이 보여야 해서 빠르게 솟았다가, 잠깐 잦아든 뒤 크게 터집니다
        return (.85 * ease(since / 11) - .25 * ease((since - 16) / 20) + .4 * ease((since - 45) / 35)) * (1 - ease((since - 120) / 80));
    }

    /** 그림을 화면 픽셀 크기로 미리 키워 둡니다. 정수배로 또렷하게 키운 뒤 맞는 크기로 줄여야 도트 크기가 들쭉날쭉하지 않습니다. */
    const scaled = {};
    function atScreenSize(name, scale) {
        const w = Math.round(PICTURE.w * scale), h = Math.round(PICTURE.h * scale);
        const old = scaled[name];
        if (old && old.width === w && old.height === h) return old;
        const canvas = scaled[name] = old || document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const times = Math.ceil(w / DOTS.w);
        const big = document.createElement('canvas');
        big.width = DOTS.w * times;
        big.height = DOTS.h * times;
        const b = big.getContext('2d');
        b.imageSmoothingEnabled = false;
        b.drawImage(images[name], 0, 0, big.width, big.height);
        const c = canvas.getContext('2d');
        c.imageSmoothingQuality = 'high';
        c.drawImage(big, 0, 0, w, h);
        return canvas;
    }

    /** 하늘을 한 장으로 합쳐 두고, 노을이 눈에 띄게 달라질 때만 다시 합칩니다. */
    const sky = document.createElement('canvas');
    let skyKey = '';
    function mixedSky(match, scale) {
        let list = layers(match).map(([name, alpha]) => [name, Math.round(alpha * 128) / 128])
            .filter(([name, alpha]) => alpha > 0 && ready(images[name]));
        list = list.slice(Math.max(0, list.findLastIndex(([, alpha]) => alpha === 1))); // 완전히 덮인 그림은 건너뜁니다
        const key = `${scale} ${list}`;
        if (key === skyKey) return sky;
        skyKey = key;
        const w = Math.round(PICTURE.w * scale), h = Math.round(PICTURE.h * scale);
        if (sky.width !== w || sky.height !== h) { sky.width = w; sky.height = h; }
        const c = sky.getContext('2d', { alpha: false });
        c.globalAlpha = 1;
        c.fillStyle = SKY;
        c.fillRect(0, 0, w, h);
        for (const [name, alpha] of list) {
            c.globalAlpha = alpha;
            c.drawImage(atScreenSize(name, scale), 0, 0);
        }
        return sky;
    }

    function backdrop(ctx, match) {
        const scale = ctx.canvas.width / W;
        const picture = mixedSky(match, scale);
        const now = ctx.getTransform();
        ctx.fillStyle = SKY;
        if (now.a === scale && now.e === 0 && now.f === 0) { // 확대하지 않을 때는 픽셀을 그대로 옮깁니다
            ctx.save();
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.drawImage(picture, Math.round(PICTURE.x * scale), Math.round(PICTURE.y * scale));
            ctx.restore();
            ctx.fillRect(0, PICTURE.y + PICTURE.h - 1, W, H - PICTURE.y - PICTURE.h + 1);
            return;
        }
        ctx.fillRect(-W, 0, W * 3, H);
        ctx.drawImage(picture, PICTURE.x, PICTURE.y, PICTURE.w, PICTURE.h);
        // 확대하면 화면 밖이 조금 보이므로, 양옆에 뒤집은 그림을 이어 붙입니다
        for (const edge of [PICTURE.x, PICTURE.x + PICTURE.w]) {
            ctx.save();
            ctx.translate(edge, 0);
            ctx.scale(-1, 1);
            ctx.drawImage(picture, edge === PICTURE.x ? 0 : -PICTURE.w, PICTURE.y, PICTURE.w, PICTURE.h);
            ctx.restore();
        }
    }

    function lava(ctx, since) {
        if (since <= 8 || !ready(images.lava)) return;
        // 분화구에서 아래로 흘러내립니다
        const reach = 235 * (1 - Math.pow(1 - clamp((since - 8) / 210), 1.7));
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(CRATER.x, CRATER.y - 12, reach * 1.1, reach, 0, 0, 7);
        ctx.clip();
        ctx.drawImage(images.lava, PICTURE.x, PICTURE.y, PICTURE.w, PICTURE.h);
        ctx.restore();
    }

    function aboveRim(ctx) {
        ctx.beginPath();
        ctx.moveTo(0, -60);
        ctx.lineTo(0, 120);
        for (const [x, y] of RIM) ctx.lineTo(x, y + 1);
        ctx.lineTo(W, 120);
        ctx.lineTo(W, -60);
        ctx.clip();
    }

    function glow(ctx, strength) {
        if (strength <= .01) return;
        const g = ctx.createRadialGradient(CRATER.x, CRATER.y, 6, CRATER.x, CRATER.y, 130);
        g.addColorStop(0, `rgba(255,96,70,${.75 * strength})`);
        g.addColorStop(.4, `rgba(236,52,62,${.32 * strength})`);
        g.addColorStop(1, 'rgba(236,52,62,0)');
        ctx.fillStyle = g;
        ctx.fillRect(CRATER.x - 130, CRATER.y - 130, 260, 260);
    }

    /** 배경 구름과 같은 둥근 덩어리 연기. 평소에는 시계에 닿기 전에 사라집니다. */
    function smoke(ctx, now, since, warm) {
        const EVERY = 5, LIFE = 115;
        const puffs = [];
        for (let k = Math.floor(now / EVERY); k * EVERY > now - LIFE; k--) {
            const age = now - k * EVERY;
            const strong = power(since - age);
            const s = Math.max(strong, since - age < 0 ? warm * .3 : .22);
            if (s < .05 || (strong < .1 && k % 4)) continue;
            const t = age / LIFE;
            const rise = (22 + 145 * strong) * (1 - Math.pow(1 - t, 1.6));
            puffs.push({
                x: CRATER.x + (noise(k) - .5) * (30 + 150 * strong * t) + Math.sin(k) * 5,
                y: CRATER.y + 4 - rise,
                r: (5 + 25 * s) * (.6 + .7 * t),
                a: Math.min(1, t * 8) * (1 - ease((t - .68) / .32)) * (strong > .1 ? 1 : .8),
                hot: strong * (1 - t)
            });
        }
        // 어두운 쪽을 모두 깐 뒤 밝은 쪽을 얹어야 낱개 공이 아니라 한 덩어리 구름이 됩니다
        for (const light of [false, true]) for (const p of puffs) {
            ctx.globalAlpha = p.a;
            ctx.fillStyle = light
                ? `rgb(${104 + 120 * p.hot},${54 + 36 * p.hot},${82 - 6 * p.hot})`
                : `rgb(${70 + 90 * p.hot},${34 + 16 * p.hot},${62 - 4 * p.hot})`;
            const shift = light ? p.r * .2 : 0;
            ctx.beginPath();
            ctx.arc(p.x - shift, p.y - shift, light ? p.r * .74 : p.r, 0, 7);
            ctx.fill();
        }
        ctx.globalAlpha = 1;
    }

    function jet(ctx, now, strength) {
        if (strength <= .02) return;
        const layers = [[38, 98, '#c81f3c'], [25, 82, '#f0443c'], [12, 60, '#ffb07a']];
        for (const [width, height, color] of layers) {
            const h = height * strength, steps = 7;
            const edge = (side, i) => {
                const t = i / steps;
                const w = width * (1 - t * .8) * (.75 + .25 * Math.sin(now / 5 + i * 2.1 + side));
                return [CRATER.x + side * w + Math.sin(now / 9 + i) * 3 * t, CRATER.y + 8 - h * t];
            };
            ctx.fillStyle = color;
            ctx.beginPath();
            for (let i = 0; i <= steps; i++) ctx.lineTo(...edge(-1, i));
            for (let i = steps; i >= 0; i--) ctx.lineTo(...edge(1, i));
            ctx.fill();
        }
    }

    /** 튀어 오르는 용암 조각. 화산 비탈에서 사라져 공룡이 달리는 곳까지 내려오지 않습니다. */
    function shards(ctx, now, since) {
        const EVERY = 2, LIFE = 84, G = .11;
        for (let k = Math.floor(now / EVERY); k * EVERY > now - LIFE; k--) {
            const age = now - k * EVERY;
            const s = power(since - age);
            if (s < .15) continue;
            const x = CRATER.x + (noise(k) - .5) * 3.2 * age;
            const y = CRATER.y - (2.6 + 1.9 * noise(k + 50)) * Math.sqrt(s) * age + G * age * age / 2;
            const size = (3 + 5 * noise(k + 90)) * (1 - age / LIFE * .6);
            const turn = age * .07 + k;
            ctx.globalAlpha = clamp((235 - y) / 40) * clamp((LIFE - age) / 14);
            ctx.fillStyle = age < 22 ? '#ffb07a' : age < 48 ? '#f5483d' : '#b51f3a';
            ctx.beginPath();
            for (let i = 0; i < 4; i++) {
                const reach = size * (i % 2 ? .65 : 1);
                ctx.lineTo(x + Math.cos(turn + i * 1.57) * reach, y + Math.sin(turn + i * 1.57) * reach);
            }
            ctx.fill();
        }
        ctx.globalAlpha = 1;
    }

    /**
     * 폭발에 튕겨 나간 돌이 먼 산 너머로 떨어지는 모습. 경기 중의 불덩이와 헷갈리지 않게
     * 작고 흐리게 그리고, 언덕 앞으로 나오지 않으며, 다음 라운드가 시작되기 전에 모두 사라집니다.
     */
    function meteors(ctx, since) {
        if (since < METEORS[0][0] || since > METEORS[METEORS.length - 1][0] + METEOR_TICKS + 30) return;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(0, -20);
        SKYLINE.forEach((y, i) => ctx.lineTo(i * 20, y + 2));
        ctx.lineTo(W, -20);
        ctx.clip();
        for (const [start, landX, size] of METEORS) {
            const age = since - start;
            if (age < 0 || age > METEOR_TICKS + 30) continue;
            const side = landX < CRATER.x ? -1 : 1;
            const landY = SKYLINE[Math.round(landX / 20)];
            if (age > METEOR_TICKS) { // 산 너머가 잠깐 은은하게 밝아집니다
                const t = (age - METEOR_TICKS) / 30, r = 26 * size;
                const g = ctx.createRadialGradient(landX, landY, 0, landX, landY, r);
                g.addColorStop(0, `rgba(255,170,120,${.4 * (1 - t) * (1 - t)})`);
                g.addColorStop(1, 'rgba(255,170,120,0)');
                ctx.fillStyle = g;
                ctx.fillRect(landX - r, landY - r, r * 2, r * 2);
                continue;
            }
            const t = age / METEOR_TICKS, left = 1 - t * (.7 + .3 * t); // 끝으로 갈수록 조금 빨라집니다
            const x = landX - side * 74 * left, y = landY + 4 - (landY - 74) * left;
            const slope = Math.hypot(74, landY - 74), ux = -side * 74 / slope, uy = -(landY - 74) / slope;
            const long = 34 * size * Math.min(1, t * 3), half = 1.9 * size;
            const fade = .75 * ease(t * 4);
            const tail = ctx.createLinearGradient(x, y, x + ux * long, y + uy * long);
            tail.addColorStop(0, `rgba(255,150,110,${.8 * fade})`);
            tail.addColorStop(1, 'rgba(255,120,100,0)');
            ctx.fillStyle = tail;
            ctx.beginPath();
            ctx.moveTo(x - uy * half, y + ux * half);
            ctx.lineTo(x + ux * long, y + uy * long);
            ctx.lineTo(x + uy * half, y - ux * half);
            ctx.fill();
            ctx.fillStyle = `rgba(255,205,165,${fade})`;
            ctx.beginPath();
            ctx.arc(x, y, half * 1.1, 0, 7);
            ctx.fill();
        }
        ctx.restore();
    }

    function draw(ctx, match) {
        const since = sinceEruption(match);
        const blast = sinceBlast(match);
        const strength = power(blast);
        const warm = match.round === 1 ? ease((roundProgress(match) - .55) / .45) : 1; // 폭발 전에 분화구가 달아오른 정도
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        backdrop(ctx, match);
        // 폭발하는 동안에는 하늘 전체, 잔불만 남으면 화산 둘레만 다시 그립니다
        const wide = blast >= 0 && blast < 290;
        const area = wide ? { x: 0, y: 0, w: DOTS.w, h: 122 } : { x: 112, y: 0, w: 110, h: 122 };
        inDots(ctx, area, g => {
            lava(g, since);
            glow(g, Math.max(strength, since < 0 ? warm * .3 : .16));
            if (calm.matches) return;
            meteors(g, blast);
            g.save();
            aboveRim(g);
            smoke(g, match.tick, blast, warm);
            jet(g, match.tick, strength);
            g.restore();
            shards(g, match.tick, blast);
        });
        ctx.restore();
    }

    /** 배경과 같은 칸에 그린 뒤 키웁니다. 흐린 곳은 몇 단계로 끊고 바둑판무늬로 섞어 도트처럼 보이게 합니다. */
    const WEAVE = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16);
    const small = document.createElement('canvas');
    small.width = DOTS.w;
    small.height = DOTS.h;
    const smallCtx = small.getContext('2d', { willReadFrequently: true });
    function inDots(ctx, area, paint) {
        const g = smallCtx, STEP = 255 / 6;
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, DOTS.w, DOTS.h);
        g.setTransform(1 / DOT, 0, 0, 1 / DOT, -PICTURE.x / DOT, -PICTURE.y / DOT);
        g.imageSmoothingEnabled = false;
        paint(g);
        const picture = g.getImageData(area.x, area.y, area.w, area.h);
        const data = picture.data;
        for (let i = 3; i < data.length; i += 4) {
            if (!data[i]) continue;
            const at = i >> 2, weave = WEAVE[(Math.floor(at / area.w) & 3) * 4 + (at % area.w & 3)];
            data[i] = Math.floor(data[i] / STEP + weave) * STEP;
        }
        g.putImageData(picture, area.x, area.y);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(small, area.x, area.y, area.w, area.h,
            PICTURE.x + area.x * DOT, PICTURE.y + area.y * DOT, area.w * DOT, area.h * DOT);
    }

    function groundLight(match) {
        let light = [255, 255, 255];
        for (const [name, alpha] of layers(match)) light = light.map((v, i) => v + (TINT[name][i] - v) * alpha);
        return `rgb(${light.map(Math.round).join()})`;
    }

    /** 화산이 공룡을 비추는 세기 0~1. 폭발과 함께 켜져 밤 내내 용암과 함께 은은하게 일렁입니다. */
    function lavaLight(match) {
        const glow = ease(sinceEruption(match) / 70);
        return calm.matches ? glow : glow * (.95 + .05 * Math.sin(match.tick / 38));
    }

    function busy(match) {
        const since = sinceBlast(match);
        return since >= 0 && since < R.ROUND_OVER_TICKS + 110;
    }

    return { draw, groundLight, lavaLight, busy, loaded };
})();
