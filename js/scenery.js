/**
 * DinoJam 경기 배경: 낮, 노을, 화산 폭발, 밤
 *
 * match만 보고 그 순간의 배경을 그립니다. 따로 기억하는 상태가 없어서, 온라인에서 장면이
 * 건너뛰거나 되돌아가도 어긋나지 않습니다. 규칙과 판정에는 영향을 주지 않습니다.
 *
 * 1라운드 동안 서서히 노을이 지고, 라운드가 끝나 고기가 새 주인에게 넘어갈 때 화산이 터지고,
 * 2라운드는 밤입니다. 맞고 끝난 라운드는 맞는 장면(HIT_SHOW_TICKS)이 지나간 뒤에 터집니다.
 *
 *   Scenery.draw(ctx, match)              하늘, 화산, 언덕. 게임 좌표(800x450)로 그립니다.
 *                                         화면을 확대할 때를 위해 양옆으로 조금 넘치게 그립니다
 *   Scenery.tintGround(ctx, match, y, h)  땅을 그린 뒤 그 시간대의 빛을 입힙니다
 *   Scenery.darkness(match)               어두워진 정도 0~1. 벽과 공룡을 그만큼 또렷하게 그리는 데 씁니다
 *   Scenery.busy(match)                   폭발이 화면 위쪽을 쓰는 동안 true. 시계를 잠깐 비켜 줍니다
 *   Scenery.loaded                        그림을 다 불러오면 끝나는 Promise
 *
 * 그림은 tools/bake-scenery.py가 assets/background.png로 만듭니다.
 */
const Scenery = (() => {
    'use strict';

    const R = GameRules.RULES;
    const W = R.WORLD_WIDTH, H = 450;
    const PICTURE = { x: -40, y: -14, w: 880, h: 440 };
    const CRATER = { x: 405, y: 108 };
    // 분화구 윤곽. 연기와 불기둥은 이 선 위로만 보여서 화산 뒤에서 솟는 것처럼 보입니다
    const RIM = [[330, 120], [336, 108], [344, 102], [364, 101], [386, 102], [400, 104], [414, 106], [428, 101], [448, 99], [470, 101], [476, 110]];
    const TINT = { day: [255, 255, 255], dusk: [255, 222, 190], eruption: [222, 150, 150], night: [146, 160, 214] };

    const DARK = { day: 0, dusk: .8, eruption: 1, night: 1 };

    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const images = {};
    const loaded = Promise.all(['day', 'dusk', 'eruption', 'night', 'lava'].map(name => new Promise(done => {
        const img = images[name] = new Image();
        img.onload = img.onerror = done;
        img.src = `assets/scenery/${name}.webp`;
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

    /** 지금의 하늘. 겹쳐 그릴 [그림 이름, 진하기]를 아래부터 돌려줍니다. */
    function layers(match) {
        if (match.round === 2) {
            const night = ease((sinceEruption(match) - R.ROUND_OVER_TICKS) / 165);
            return night < 1 ? [['eruption', 1], ['night', night]] : [['night', 1]];
        }
        return [['day', 1], ['dusk', ease(roundProgress(match) * 1.05)], ['eruption', ease(sinceEruption(match) / 60)]];
    }

    function roundProgress(match) { return match.roundTick / R.ROUND_TICKS; }

    /** 폭발의 세기. 솟기 시작해 고기가 새 주인에게 닿을 때 가장 크고, 밤이 오면 잔불만 남습니다. */
    function power(since) {
        if (since < 0) return 0;
        return (.6 * ease(since / 22) + .4 * ease((since - 45) / 35)) * (1 - ease((since - 120) / 80));
    }

    function picture(ctx, name, alpha) {
        if (alpha <= 0 || !ready(images[name])) return;
        ctx.globalAlpha = alpha;
        ctx.drawImage(images[name], PICTURE.x, PICTURE.y, PICTURE.w, PICTURE.h);
        if (name !== 'lava') { // 확대하면 화면 밖이 조금 보이므로, 양옆에 뒤집은 그림을 이어 붙입니다
            for (const edge of [PICTURE.x, PICTURE.x + PICTURE.w]) {
                ctx.save();
                ctx.translate(edge, 0);
                ctx.scale(-1, 1);
                ctx.drawImage(images[name], edge === PICTURE.x ? 0 : -PICTURE.w, PICTURE.y, PICTURE.w, PICTURE.h);
                ctx.restore();
            }
        }
        ctx.globalAlpha = 1;
    }

    function lava(ctx, match, since) {
        if (since <= 8) return;
        // 분화구에서 아래로 흘러내립니다
        const reach = 235 * (1 - Math.pow(1 - clamp((since - 8) / 210), 1.7));
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(CRATER.x, CRATER.y - 12, reach * 1.1, reach, 0, 0, 7);
        ctx.clip();
        const cooled = 1 - .22 * ease((since - 200) / 200);
        picture(ctx, 'lava', cooled * (calm.matches ? 1 : .94 + .06 * Math.sin(match.tick / 38)));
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

    function draw(ctx, match) {
        const since = sinceEruption(match);
        const strength = power(since);
        const warm = match.round === 1 ? ease((roundProgress(match) - .55) / .45) : 1; // 폭발 전에 분화구가 달아오른 정도
        ctx.save();
        ctx.fillStyle = '#3f9df5';
        ctx.fillRect(-W, 0, W * 3, H);
        ctx.imageSmoothingEnabled = true;
        for (const [name, alpha] of layers(match)) picture(ctx, name, alpha);
        lava(ctx, match, since);
        glow(ctx, Math.max(strength, since < 0 ? warm * .3 : .35));
        if (!calm.matches) {
            ctx.save();
            aboveRim(ctx);
            smoke(ctx, match.tick, since, warm);
            jet(ctx, match.tick, strength);
            ctx.restore();
            shards(ctx, match.tick, since);
        }
        ctx.restore();
    }

    function tintGround(ctx, match, y, h) {
        let light = [255, 255, 255];
        for (const [name, alpha] of layers(match)) light = light.map((v, i) => v + (TINT[name][i] - v) * alpha);
        ctx.save();
        ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = `rgb(${light.map(Math.round).join()})`;
        ctx.fillRect(-W, y, W * 3, h);
        ctx.restore();
    }

    /**
     * 어두워진 정도(낮 0, 노을 끝 .8, 밤 1). 벽과 공룡을 이만큼 더 또렷하게 그려서
     * 낮에 피하는 사람과 밤에 피하는 사람의 조건을 맞춥니다.
     */
    function darkness(match) {
        return layers(match).reduce((v, [name, alpha]) => v + (DARK[name] - v) * alpha, 0);
    }

    function busy(match) {
        const since = sinceEruption(match);
        return since >= 0 && since < R.ROUND_OVER_TICKS + 110;
    }

    return { draw, tintGround, darkness, busy, loaded };
})();
