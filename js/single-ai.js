/**
 * 싱글 플레이의 AI 상대
 *
 * AI는 경기를 직접 바꾸지 않고, 사람과 똑같은 입력('up' | 'down' | 'release')만 돌려준다.
 * 스태미나, 쿨다운, 점프 횟수 같은 제한도 GameRules가 사람과 똑같이 적용한다.
 *
 *   const ai = SingleAI.create('normal');
 *   // GameRules.step(match)를 부르기 전에 매번
 *   for (const action of ai.think(match)) GameRules.input(match, 'p2', action);
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./game-rules.js'));
    else root.SingleAI = factory(root.GameRules);
})(typeof self !== 'undefined' ? self : this, function (GameRules) {
    'use strict';

    const R = GameRules.RULES;

    /**
     * 난이도. 시간 단위는 1/60초.
     *  reaction    장애물이 나온 뒤 알아차리기까지 걸리는 시간
     *  timingError 거리를 잘못 재는 정도 (표준편차)
     *  lapse       장애물 하나를 한참 늦게 알아차릴 확률
     *  rest        공격과 공격 사이에 쉬는 시간 [최소, 최대]
     *  hurry       라운드가 끝날 때쯤 쉬는 시간이 줄어드는 비율
     *  combo       연속 공격을 고를 확률
     *  fire        벽 대신 불덩이를 고를 확률 (없으면 0.55)
     *  bigWall     2단 점프가 필요한 큰 벽을 고를 확률
     *  special     불덩이를 쏠 때 특수 공격을 대신 쓸 확률 (없으면 0)
     *  move        막을 수 있는 공격을 도망자의 동작으로 막을 확률 (없으면 0)
     */
    const LEVELS = {
        easy: { reaction: 20, timingError: 3, lapse: 0.09, rest: [75, 130], hurry: 0.35, combo: 0, bigWall: 0, special: 0.25, move: 0.4 },
        normal: { reaction: 16, timingError: 2, lapse: 0.04, rest: [50, 95], hurry: 0, combo: 0.35, bigWall: 0.2, special: 0.4, move: 0.7 },
        hard: { reaction: 12, timingError: 1.2, lapse: 0.012, rest: [50, 85], hurry: 0, combo: 0.6, bigWall: 0.35, special: 0.5, move: 0.85 }
    };

    const HORIZON = 70;             // 몇 칸 앞까지 내다볼지
    const SPECIAL_HORIZON = 90;     // 특수 공격은 더 멀리 봅니다. 긴 독 웅덩이를 끝까지 봐야 합니다
    const ACT_WITHIN = 15;          // 부딪히기 몇 칸 전에 움직일지
    const PLAN_WITHIN = 28;         // 2단 점프가 필요하면 이만큼 일찍 뛴다
    const HOLD_SLIDE = 8;           // 위험이 지나간 뒤에도 잠깐 더 숙인다
    const CHORD = ['down', 'up', 'release']; // 아래 키를 누른 채 위 키: 공격자의 특수 공격, 도망자의 동작
    const SECOND_JUMPS = [8, 12, 16, 20, 24];

    function gaussian(rng) {
        return Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
    }

    /** 특수 공격이 앞으로 지나갈 자리들. [n]은 n + 1틱 뒤. 거리를 잘못 재면(error) 휘는 공격의 높이도 그만큼 이르거나 늦게 봅니다 */
    function foresee(match, o, error, ticks = SPECIAL_HORIZON) {
        const speed = GameRules.obstacleSpeed(match, o), copy = { ...o, x: o.x + speed * error }, path = [];
        const plain = o.kind === 'feint' && !o.broken; // 깨지기 전의 얼음은 보통 얼음인 줄 압니다
        for (let t = 0; t < ticks; t++) {
            if (plain || !o.kind) copy.x -= speed; else GameRules.moveSpecial(copy, speed);
            path.push({ x: copy.x, y: copy.y, w: copy.w, h: copy.h });
        }
        return path;
    }

    /** move를 하면 몇 칸 뒤에 부딪히는지. 안 부딪히면 Infinity. */
    function timeToHit(runner, obstacles, move) {
        const N = GameRules.numbersOf(runner);
        const { jump = false, secondJumpAt = 0, sliding = runner.sliding } = move;
        const h = R.BODY - (sliding ? R.SLIDE_SHRINK : 0);
        let y = runner.y;
        let vy = runner.vy;
        if (jump) vy = N.JUMP_SPEED;
        else if (sliding && !runner.sliding && y > R.GROUND_Y) vy = N.FAST_FALL_SPEED;

        for (let t = 1; t <= SPECIAL_HORIZON; t++) {
            if (t > HORIZON && !obstacles.some(o => o.path)) break;
            if (secondJumpAt && t === secondJumpAt + 1) vy = N.JUMP_SPEED;
            if (y > R.GROUND_Y || vy !== 0) {
                vy -= N.GRAVITY;
                y += vy;
                if (y <= R.GROUND_Y) { y = R.GROUND_Y; vy = 0; }
            }
            for (const o of obstacles) {
                if (o.path) {
                    const at = o.path[t - 1];
                    if ((t <= HORIZON || o.puddle) && runner.x < at.x + at.w && runner.x + R.BODY > at.x && y < at.y + at.h && y + h > at.y) return t;
                    continue;
                }
                if (t > HORIZON) continue;
                const x = o.x - o.speed * t;
                if (runner.x < x + o.w && runner.x + R.BODY > x && y < o.y + o.h && y + h > o.y) return t;
            }
        }
        return Infinity;
    }

    function createRunner(level, rng) {
        const seen = new Map();     // 장애물 id -> { noticeAt, error }
        let tick = 0;
        let secondJumpTick = 0;
        let standAt = 0;

        /** 이미 알아차린 장애물만, 거리를 조금 잘못 잰 채로 돌려준다 */
        function perceive(match) {
            const known = [];
            for (const o of match.obstacles) {
                if (!seen.has(o.id)) {
                    const lapse = rng() < level.lapse ? 25 + rng() * 25 : 0;
                    seen.set(o.id, {
                        noticeAt: tick + level.reaction * (0.8 + rng() * 0.4) + lapse,
                        error: gaussian(rng) * level.timingError
                    });
                }
                const memory = seen.get(o.id);
                if (tick < memory.noticeAt) continue;
                if (o.kind) {
                    known.push({ path: foresee(match, o, memory.error), puddle: o.kind === 'puddle' });
                    continue;
                }
                const speed = GameRules.obstacleSpeed(match, o);
                known.push({ x: o.x + speed * memory.error, y: o.y, w: o.w, h: o.h, speed });
            }
            return known;
        }

        return function think(match) {
            tick++;
            const me = match.runner;
            const obstacles = perceive(match);
            const actions = [];

            if (me.sliding) {
                const standing = timeToHit(me, obstacles, { sliding: false });
                if (standing > ACT_WITHIN) {
                    if (!standAt) standAt = tick + HOLD_SLIDE;
                    if (tick < standAt) return [];
                    standAt = 0;
                    return ['release'];
                }
                standAt = 0;
                if (timeToHit(me, obstacles, {}) > ACT_WITHIN) return [];
                actions.push('release');    // 숙여서는 못 피한다. 일어나서 다시 고른다
            }
            const upright = { ...me, sliding: false };

            if (secondJumpTick && tick >= secondJumpTick) {
                secondJumpTick = 0;
                if (me.jumps === 1) return [...actions, 'up'];
            }

            const stay = timeToHit(upright, obstacles, {});
            if (stay > PLAN_WITHIN) return actions;

            // 발밑의 웅덩이는 눈에 보이므로, 거리를 잘못 쟀어도 그 위로 급히 내려가지는 않습니다
            const above = me.y > R.GROUND_Y && match.obstacles.some(o => o.kind === 'puddle' && o.x < me.x + R.BODY && o.x + o.w > me.x);
            const slide = above ? 0 : timeToHit(upright, obstacles, { sliding: true });
            const jump = me.jumps < R.MAX_JUMPS ? timeToHit(upright, obstacles, { jump: true }) : 0;
            if (stay > ACT_WITHIN && (slide === Infinity || jump === Infinity)) return actions;

            let best = { time: stay, actions: [] };
            if (slide > best.time) best = { time: slide, actions: ['down'] };
            if (jump > best.time) best = { time: jump, actions: ['up'] };
            if (best.time < HORIZON && me.jumps === 0) {
                const plans = SECOND_JUMPS.map(secondJumpAt => ({ time: timeToHit(upright, obstacles, { jump: true, secondJumpAt }), actions: ['up'], secondJumpAt }));
                const longest = Math.max(...plans.map(plan => plan.time)), fit = plans.filter(plan => plan.time === longest);
                // 긴 웅덩이는 겨우 스치는 박자가 아니라 가운데 박자로 넘습니다
                if (longest > best.time) best = fit[obstacles.some(o => o.path) ? Math.floor(fit.length / 2) : 0];
            }
            // 아직 여유가 있으면 확실한 2단 점프일 때만 미리 뛴다
            if (stay > ACT_WITHIN && !(best.secondJumpAt && best.time === Infinity)) return actions;
            if (best.actions.length) secondJumpTick = best.secondJumpAt ? tick + best.secondJumpAt : 0;
            return actions.concat(best.actions);
        };
    }

    const PRESS_AT = { kick: 4, butt: 6 };  // 닿기 몇 틱 전에 차거나 받는지
    const COMMIT = 32;                      // 닿기 몇 틱 전에 막기로 정하는지

    const height = r => R.BODY - (r.sliding ? R.SLIDE_SHRINK : 0);

    /** 그대로 두면 몇 틱 뒤에 땅에 서는지 */
    function landsIn(runner) {
        const me = { ...runner };
        let ticks = 0;
        while (me.y > R.GROUND_Y || me.vy !== 0) { GameRules.fall(me); ticks++; }
        return ticks;
    }

    /** 이대로 떨어지면 ticks틱 안에 그 길(path)에 부딪히는지 */
    function fallsOnto(runner, path) {
        const me = { ...runner };
        return path.some(at => { GameRules.fall(me); return GameRules.overlaps({ x: me.x, y: me.y, w: R.BODY, h: height(me) }, at); });
    }

    /** 2단 점프 뒤에 활공을 하거나 하지 않으면 내려앉을 때까지 안 맞는지 */
    function landsSafely(runner, paths, gliding) {
        const { active, land } = GameRules.MOVES.glide, me = { ...runner }, pull = GameRules.numbersOf(runner).GRAVITY;
        for (let t = 1, landed = 0; t <= SPECIAL_HORIZON; t++) {
            if (gliding && t <= active) me.vy = Math.max(me.vy, pull - GameRules.GLIDE_FALL);
            GameRules.fall(me);
            if (paths.some(path => GameRules.overlaps({ x: me.x, y: me.y, w: R.BODY, h: R.BODY }, path[t - 1]))) return false;
            if (me.y <= R.GROUND_Y && (!gliding || ++landed > land)) return true;
        }
        return true;
    }

    /**
     * 주자(mind)의 판단에, 알아차린 공격을 자기 동작(GameRules.MOVES)으로 막을지를 더합니다.
     * 늦게 알아차리고 거리를 잘못 재는 것은 똑같습니다. 승률을 재는 도구(tools/simulate-chars.js)도 함께 씁니다.
     */
    function withMove(mind, level, rng) {
        const memory = new Map();
        let tick = 0;
        return function think(match) {
            tick++;
            const move = GameRules.moveKind(match), r = match.runner;
            if (!move || !level.move) return mind(match);
            const seen = [];
            for (const o of match.obstacles) {
                if (o.x + o.w < R.RUNNER_X) continue;
                if (!memory.has(o.id)) memory.set(o.id, {
                    at: tick + level.reaction * (0.8 + rng() * 0.4) + (rng() < level.lapse ? 25 + rng() * 25 : 0),
                    error: gaussian(rng) * level.timingError, use: rng() < level.move
                });
                const { at, error, use } = memory.get(o.id);
                if (tick >= at) seen.push({ o, error, use, eta: GameRules.ticksAway(match, o) + error });
            }
            seen.sort((a, b) => a.eta - b.eta);
            const [first, second] = seen;
            // 막기로 했으면 끝날 때까지 mind에게는 아무것도 안 보여, 피하려는 움직임과 섞이지 않게 합니다
            const chosen = first && move in PRESS_AT && !match.act && first.use && match.moveWait <= first.eta && first.eta <= COMMIT && first.eta > -2 && GameRules.canStop(move, first.o)
                && !(first.o.kind === 'bounce' && GameRules.highBounce(first.o)) // 머리 위로 지나갈 공
                && !(second && second.eta < first.eta + 16) && landsIn(r) < first.eta - 1;
            const actions = mind(chosen ? { ...match, obstacles: [] } : match);
            if (GameRules.busy(match)) return [];
            if (chosen && r.y <= R.GROUND_Y && first.eta <= PRESS_AT[move] && !match.moveWait) return CHORD;
            const paths = ticks => seen.map(({ o, error }) => foresee(match, o, error, ticks));
            if (move === 'glide' && r.vy <= 0 && seen.every(({ use }) => use) && GameRules.canMove(match, false)) {
                const all = paths(SPECIAL_HORIZON);
                if (!landsSafely(r, all, false) && landsSafely(r, all, true)) return ['up'];
            }
            // 이대로면 곧 맞을 때만 쓰는 비상구
            if (move === 'mist' && !actions.includes('up') && GameRules.canMove(match, true) && seen.some(({ o, error, use }) => use && GameRules.canStop(move, o)
                && foresee(match, o, error, 4).some(at => GameRules.overlaps({ x: r.x, y: r.y, w: R.BODY, h: height(r) }, at)))) return CHORD;
            // 벽 위로 떨어질 때
            if (move === 'butt' && r.y > R.GROUND_Y && first && first.use && first.eta < 7 && GameRules.canMove(match, true) && fallsOnto(r, foresee(match, first.o, first.error, 20))) return CHORD;
            return actions;
        };
    }

    function createAttacker(level, rng) {
        let tick = 0;
        let queue = [];             // [{ type, charge, arriveAt }] 주자에게 닿을 시각을 정해 둔 공격들
        let nextPlanAt = 45;        // 시작하자마자 쏘지 않는다
        let releaseAt = 0;

        const between = (min, max) => min + rng() * (max - min);

        function travelTicks(match, type) {
            const width = type === 'bullet' ? R.FIRE_W : R.WALL_W;
            return (R.ATTACKER_X - width - R.RUNNER_X - R.BODY) / GameRules.obstacleSpeed(match, { type });
        }

        /** 작은 벽도 잠깐은 충전 동작을 보여 줘서, 사람이 미리 알아챌 수 있게 한다 */
        function pickWall(match, big) {
            const ready = big ? GameRules.numbersOf(match.attacker).BIG_WALL_CHARGE_TICKS : R.BIG_WALL_CHARGE_TICKS;
            return {
                type: 'wall', big,
                charge: Math.round(big ? between(ready + 2, ready + 12) : between(ready * 0.4, ready * 0.75))
            };
        }

        function plan(match) {
            const first = rng() < (level.fire ?? 0.55) ? { type: 'bullet', charge: 0 } : pickWall(match, rng() < level.bigWall);
            first.arriveAt = tick + first.charge + 1 + travelTicks(match, first.type);
            queue = [first];
            if (rng() < level.combo) {
                // 착지하는 순간을 노린다. 가끔은 벽과 불덩이를 거의 동시에 보낸다
                const together = first.type === 'wall' && !first.big && rng() < 0.35;
                const second = together || rng() < 0.6 ? { type: 'bullet', charge: 0 } : pickWall(match, false);
                second.arriveAt = first.arriveAt + (together ? between(4, 12) : between(40, 60));
                queue.push(second);
            }
        }

        return function think(match) {
            tick++;
            const me = match.attacker;
            if (me.charging) return !me.released && tick >= releaseAt ? ['release'] : [];

            if (!queue.length) {
                if (tick < nextPlanAt) return [];
                plan(match);
            }

            const next = queue[0];
            const N = GameRules.numbersOf(me);
            const cost = next.type === 'bullet' ? N.FIRE_COST : next.big ? N.BIG_WALL_COST : N.SMALL_WALL_COST;
            const cooldown = next.type === 'bullet' ? me.fireCooldown : me.wallCooldown;
            const lead = travelTicks(match, next.type) + next.charge;
            if (tick + lead < next.arriveAt || cooldown > next.charge || me.stamina < cost) return [];

            queue.shift();
            if (!queue.length) {
                // 뒤로 갈수록 쉬는 시간이 짧아진다 (hurry가 0이면 그대로)
                const progress = match.roundTick / R.ROUND_TICKS;
                nextPlanAt = tick + next.charge + between(level.rest[0], level.rest[1]) * (1 - level.hurry * progress);
            }
            if (next.type === 'bullet') return GameRules.canSpecial(match) && rng() < (level.special || 0) ? CHORD : ['up'];
            releaseAt = tick + next.charge;
            return ['down'];
        };
    }

    /**
     * options.player AI가 맡는 자리 (기본 'p2')
     * options.rng    0~1 난수 함수. 같은 난수를 주면 똑같이 움직인다
     */
    function create(levelName, options = {}) {
        const level = typeof levelName === 'string' ? LEVELS[levelName] : levelName;
        if (!level) throw new Error('알 수 없는 난이도: ' + levelName);
        const player = options.player || 'p2';
        const rng = options.rng || Math.random;
        const runner = withMove(createRunner(level, rng), level, rng);
        const attacker = createAttacker(level, rng);
        return {
            think(match) {
                if (match.phase !== 'playing') return [];
                return GameRules.roleOf(match, player) === 'runner' ? runner(match) : attacker(match);
            }
        };
    }

    return { create, LEVELS, SPECIAL: CHORD, foresee, withMove };
});
