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
 *   Scenery.backlight(match)              공룡 뒤 후광. 겹쳐 그릴 [빛 이름, 세기 0~1, 광원 { x, y }]의 목록입니다
 *   Scenery.busy(match)                   폭발이 화면 위쪽을 쓰는 동안 true. 시계를 잠깐 비켜 줍니다
 *   Scenery.shake                         공수가 바뀔 때 흔들 것: 'volcano'(화산만), 'screen'(화면 전체), 'none'
 *   Scenery.screenShake(match)            화면 전체를 흔들 때 옮길 거리 { x, y }. 'screen'이 아니면 0입니다
 *   Scenery.loaded                        그림을 다 불러오면 끝나는 Promise
 *
 * 그림은 tools/scenery-blender의 블렌더 모델로 만듭니다 (build_scenery.py → compose_scenery.py).
 */
const Scenery = (() => {
    'use strict';

    const R = GameRules.RULES;
    const W = R.WORLD_WIDTH, H = 450;
    const PICTURE = { x: -40, y: -14, w: 880, h: 440 };
    const HILL_W = PICTURE.w * (3240 / 1760);
    const HILL_H = PICTURE.h * (423 / 880);
    const HILL_Y = PICTURE.y + PICTURE.h - HILL_H;
    const CRATER = { x: 405, y: 118 };
    // 공룡을 비추는 광원의 자리. 노을의 해는 그림에 없고, 언덕의 명암처럼 화면 밖 오른쪽 위에서 비춥니다
    const LIGHTS = { dusk: { x: 1400, y: -60 }, eruption: { x: CRATER.x, y: CRATER.y - 28 }, night: { x: 585, y: 96 } };
    // 분화구 앞쪽 테두리. 연기와 불기둥은 이 선 위로만 보여서 화산 뒤에서 솟는 것처럼 보입니다
    const RIM = [[337, 114], [340, 111], [345, 109], [352, 110], [360, 116], [370, 124], [381, 124], [393, 126], [405, 123], [417, 114], [429, 116], [440, 123], [450, 123], [458, 118], [465, 112], [471, 106]];
    // 화산과 언덕의 윗선. 0부터 20px 간격이고, 메테오는 이 선 너머로 떨어집니다 (compose_scenery.py가 출력)
    const SKYLINE = [260, 262, 262, 262, 264, 268, 268, 268, 263, 255, 246, 230, 205, 188, 172, 150, 132, 112, 92, 96, 98,
        92, 92, 108, 115, 134, 152, 172, 196, 212, 230, 246, 262, 274, 274, 270, 268, 270, 274, 273, 271];
    // 메테오: 폭발 뒤 나타나는 틱, 떨어지는 자리 x, 크기. 양옆에 번갈아 하나씩만 보이게 합니다
    const METEORS = [[44, 118, 1], [72, 716, .8], [100, 52, .7], [122, 662, 1], [152, 142, .75], [178, 742, .9]];
    const METEOR_TICKS = 58;
    const TINT = { day: [255, 255, 255], dusk: [255, 222, 190], eruption: [222, 150, 150], night: [146, 160, 214] };

    const SKY = '#3f9df5';

    // 1라운드가 끝나 공수가 바뀌며 화산이 터질 때 무엇을 얼마나(게임 좌표 px) 흔들지 정합니다
    const SHAKE = 'volcano'; // 'volcano' | 'screen' | 'none'
    const SHAKE_SIZE = { volcano: 4, screen: 4 };

    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const images = {};
    const SCENE_NAMES = ['day', 'dusk', 'eruption', 'night'];
    const ASSET_KEYS = [
        ...SCENE_NAMES.map(name => `sky-${name}`),
        ...SCENE_NAMES.map(name => `hills-${name}`),
        'lava'
    ];
    const loaded = Promise.all(ASSET_KEYS.map(name => new Promise(done => {
        const img = images[name] = new Image();
        img.onload = img.onerror = done;
        img.src = `assets/scenery/${name}.webp`;
    })));
    const ready = img => img && img.complete && img.naturalWidth > 0;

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
            return match.phase === 'roundOver' ? [['night', 1], ['eruption', .5 * burstPower(match)]] : [['night', 1]];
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

    /** 지금 터지는 세기. match.puffAt은 결과 화면에서 모닥불의 불똥을 쏘려고 화산이 작게 한 번 솟는 phaseTick입니다. */
    function burstPower(match) {
        const puff = match.phaseTick - match.puffAt; // puffAt이 없으면 NaN이라 아래 조건에 걸리지 않습니다
        return Math.max(power(sinceBlast(match)), puff > 0 ? .7 * ease(puff / 9) * (1 - ease((puff - 22) / 50)) : 0);
    }

    /** 공수가 바뀔 때의 흔들림. 폭발과 함께 커졌다가 2라운드 카운트다운 전에 멎습니다. y는 아래로만 가서 땅 밑이 비지 않습니다. */
    function tremor(match, mode) {
        const since = sinceEruption(match);
        const size = api.shake !== mode || !Settings.shake || calm.matches || since < 0 ? 0 : SHAKE_SIZE[mode] * power(since) * (1 - ease((since - 80) / 60));
        return size ? { x: size * Math.sin(since * 1.15), y: size * (.5 - .5 * Math.cos(since * .93)) } : { x: 0, y: 0 };
    }

    /** 그림을 화면 픽셀 크기로 미리 줄여 둡니다. 매 장면 큰 그림을 다시 줄이는 것이 렉의 가장 큰 원인이었습니다. */
    const scaled = {};
    function atScreenSize(name, scale) {
        const w = Math.round(PICTURE.w * scale), h = Math.round(PICTURE.h * scale);
        const old = scaled[name];
        if (old && old.width === w && old.height === h) return old;
        const canvas = scaled[name] = old || document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const c = canvas.getContext('2d');
        c.imageSmoothingQuality = 'high';
        c.drawImage(images[name], 0, 0, w, h);
        return canvas;
    }

    /** 하늘을 한 장으로 합쳐 두고, 노을이 눈에 띄게 달라질 때만 다시 합칩니다. */
    const sky = document.createElement('canvas');
    let skyKey = '';
    function mixedSky(match, scale) {
        let list = layers(match).map(([name, alpha]) => [name, Math.round(alpha * 128) / 128])
            .filter(([name, alpha]) => alpha > 0 && ready(images[`sky-${name}`]));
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
            c.drawImage(atScreenSize(`sky-${name}`, scale), 0, 0);
        }
        return sky;
    }

    const SEAM = 4; // 띠 오른쪽에 왼쪽 끝을 조금 더 이어 그려, 이어지는 자리에 세로선이 비치지 않게 합니다
    /** 언덕 띠도 시간대 알파가 달라질 때만 한 장으로 합쳐 두고 반복해 그립니다. */
    const hillsCanvas = document.createElement('canvas');
    let hillsKey = '';
    function mixedHills(match, scale) {
        const hScale = Math.min(scale, 2);
        let list = layers(match).map(([name, alpha]) => [name, Math.round(alpha * 128) / 128])
            .filter(([name, alpha]) => alpha > 0 && ready(images[`hills-${name}`]));
        list = list.slice(Math.max(0, list.findLastIndex(([, alpha]) => alpha === 1)));
        const key = `${hScale} ${list}`;
        if (key === hillsKey) return hillsCanvas;
        hillsKey = key;
        const w = Math.round(HILL_W * hScale), h = Math.round(HILL_H * hScale);
        if (hillsCanvas.width !== w + SEAM || hillsCanvas.height !== h) { hillsCanvas.width = w + SEAM; hillsCanvas.height = h; }
        const c = hillsCanvas.getContext('2d');
        c.clearRect(0, 0, w + SEAM, h);
        for (const [name, alpha] of list) {
            c.globalAlpha = alpha;
            c.drawImage(images[`hills-${name}`], 0, 0, w, h);
            c.drawImage(images[`hills-${name}`], w, 0, w, h);
        }
        c.globalAlpha = 1;
        return hillsCanvas;
    }

    /** 먼 언덕 패럴랙스 스크롤 (차분한 원경감 0.045x 속도). */
    function hills(ctx, match, travelled) {
        const scale = ctx.canvas.width / W;
        const strip = mixedHills(match, scale);
        if (!strip.width) return;
        const scroll = (calm.matches ? 0 : travelled * 0.045) * (match.round === 1 ? 1 : -1);
        const start = PICTURE.x - (((scroll % HILL_W) + HILL_W) % HILL_W) - HILL_W;
        for (let x = start; x < W + HILL_W; x += HILL_W) {
            ctx.drawImage(strip, x, HILL_Y, HILL_W * strip.width / (strip.width - SEAM), HILL_H);
        }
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
        // 확대하면 화면 밖이 조금 보이므로, 양옆에 뒤집은 그림을 이어 붙입니다. 1px 겹쳐 두어 이음새에 하늘색 선이 비치지 않습니다
        for (const edge of [PICTURE.x, PICTURE.x + PICTURE.w]) {
            ctx.save();
            ctx.translate(edge === PICTURE.x ? edge + 1 : edge - 1, 0);
            ctx.scale(-1, 1);
            ctx.drawImage(picture, edge === PICTURE.x ? 0 : -PICTURE.w, PICTURE.y, PICTURE.w, PICTURE.h);
            ctx.restore();
        }
        ctx.drawImage(picture, PICTURE.x, PICTURE.y, PICTURE.w, PICTURE.h);
    }

    /**
     * 화산만 옮겨 그립니다. 화산은 하늘과 한 장이라, 윗선보다 조금 넓은 모양부터 차례로 좁히며
     * 조금씩 더 옮긴 그림을 겹칩니다. 그래서 화산은 통째로 움직이고 둘레의 하늘에는 이음새가 없습니다.
     */
    function shakeVolcano(ctx, match, by) {
        if (!by.x && !by.y) return;
        const picture = mixedSky(match, ctx.canvas.width / W);
        const STEPS = 6;
        for (let i = 1; i <= STEPS; i++) {
            const wide = 4 + (STEPS - i) * 4, part = i / STEPS;
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(-wide, H);
            SKYLINE.forEach((y, k) => ctx.lineTo(k * 20 + (k * 20 < CRATER.x ? -wide : wide), y - wide));
            ctx.lineTo(W + wide, H);
            ctx.clip();
            ctx.drawImage(picture, PICTURE.x + by.x * part, PICTURE.y + by.y * part, PICTURE.w, PICTURE.h);
            ctx.restore();
        }
    }

    function lava(ctx, match, since) {
        if (since <= 8 || !ready(images.lava)) return;
        // 분화구에서 아래로 흘러내립니다
        const reach = 235 * (1 - Math.pow(1 - clamp((since - 8) / 210), 1.7));
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(CRATER.x, CRATER.y - 12, reach * 1.1, reach, 0, 0, 7);
        ctx.clip();
        const cooled = 1 - .22 * ease((since - 200) / 200);
        ctx.globalAlpha = cooled * (calm.matches ? 1 : .94 + .06 * Math.sin(match.tick / 38));
        ctx.drawImage(atScreenSize('lava', ctx.canvas.width / W), PICTURE.x, PICTURE.y, PICTURE.w, PICTURE.h);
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
            const rise = (40 + 127 * strong) * (1 - Math.pow(1 - t, 1.6));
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

    function draw(ctx, match, travelled = 0) {
        const since = sinceEruption(match);
        const blast = sinceBlast(match);
        const strength = burstPower(match);
        const warm = match.round === 1 ? ease((roundProgress(match) - .55) / .45) : 1; // 폭발 전에 분화구가 달아오른 정도
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        backdrop(ctx, match);
        const by = tremor(match, 'volcano');
        shakeVolcano(ctx, match, by);
        ctx.save();
        ctx.translate(by.x, by.y); // 용암과 분화구의 빛은 화산에 붙어 움직입니다
        lava(ctx, match, since);
        glow(ctx, Math.max(strength, since < 0 ? warm * .3 : .35));
        ctx.restore();
        if (!calm.matches) {
            meteors(ctx, blast);
            ctx.save();
            ctx.translate(by.x, by.y);
            aboveRim(ctx);
            smoke(ctx, match.tick, blast, warm);
            jet(ctx, match.tick, strength);
            ctx.restore();
        }
        hills(ctx, match, travelled);
        if (!calm.matches) shards(ctx, match.tick, blast);
        ctx.restore();
    }

    function groundLight(match) {
        let light = [255, 255, 255];
        for (const [name, alpha] of layers(match)) light = light.map((v, i) => v + (TINT[name][i] - v) * alpha);
        return `rgb(${light.map(Math.round).join()})`;
    }

    /**
     * 공룡 뒤 후광의 색은 상황을 따라갑니다. 낮에는 없고, 노을이 지면 주황, 화산이 터지면 빨강,
     * 밤이 오면 달빛으로 바뀝니다. 2라운드 끝에 다시 터지면 그동안 다시 빨갛게 물듭니다.
     */
    function backlight(match) {
        const since = sinceEruption(match);
        const dusk = match.round === 1 ? .7 * ease((roundProgress(match) - .35) / .5) : 0;
        let red = ease(since / 18), moon = 0;
        if (match.round === 2) {
            moon = ease((since - R.ROUND_OVER_TICKS) / 165);
            if (match.phase === 'roundOver') moon *= 1 - Math.min(1, power(sinceBlast(match)));
            red = 1 - moon;
        }
        const sway = calm.matches ? 1 : .95 + .05 * Math.sin(match.tick / 38);
        return [['dusk', dusk * (1 - red)], ['eruption', red], ['night', moon]]
            .filter(([, strength]) => strength > .01).map(([name, strength]) => [name, strength * sway, LIGHTS[name]]);
    }

    function busy(match) {
        const since = sinceBlast(match);
        return since >= 0 && since < R.ROUND_OVER_TICKS + 110;
    }

    const api = { draw, groundLight, backlight, busy, loaded, shake: SHAKE, screenShake: match => tremor(match, 'screen') };
    return api;
})();
