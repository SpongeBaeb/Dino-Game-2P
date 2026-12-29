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
     */
    const LEVELS = {
        easy: { reaction: 20, timingError: 3, lapse: 0.09, rest: [75, 130], hurry: 0.35, combo: 0, bigWall: 0 },
        normal: { reaction: 16, timingError: 2, lapse: 0.04, rest: [50, 95], hurry: 0, combo: 0.35, bigWall: 0.2 },
        hard: { reaction: 12, timingError: 1.2, lapse: 0.012, rest: [50, 85], hurry: 0, combo: 0.6, bigWall: 0.35 }
    };

    const HORIZON = 70;             // 몇 칸 앞까지 내다볼지
    const ACT_WITHIN = 15;          // 부딪히기 몇 칸 전에 움직일지
    const PLAN_WITHIN = 28;         // 2단 점프가 필요하면 이만큼 일찍 뛴다
    const HOLD_SLIDE = 8;           // 위험이 지나간 뒤에도 잠깐 더 숙인다
    const SECOND_JUMPS = [8, 12, 16, 20, 24];

    function gaussian(rng) {
        return Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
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

        for (let t = 1; t <= HORIZON; t++) {
            if (secondJumpAt && t === secondJumpAt + 1) vy = N.JUMP_SPEED;
            if (y > R.GROUND_Y || vy !== 0) {
                vy -= N.GRAVITY;
                y += vy;
                if (y <= R.GROUND_Y) { y = R.GROUND_Y; vy = 0; }
            }
            for (const o of obstacles) {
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

            const slide = timeToHit(upright, obstacles, { sliding: true });
            const jump = me.jumps < R.MAX_JUMPS ? timeToHit(upright, obstacles, { jump: true }) : 0;
            if (stay > ACT_WITHIN && (slide === Infinity || jump === Infinity)) return actions;

            let best = { time: stay, actions: [] };
            if (slide > best.time) best = { time: slide, actions: ['down'] };
            if (jump > best.time) best = { time: jump, actions: ['up'] };
            if (best.time < HORIZON && me.jumps === 0) {
                for (const secondJumpAt of SECOND_JUMPS) {
                    const time = timeToHit(upright, obstacles, { jump: true, secondJumpAt });
                    if (time > best.time) best = { time, actions: ['up'], secondJumpAt };
                }
            }
            // 아직 여유가 있으면 확실한 2단 점프일 때만 미리 뛴다
            if (stay > ACT_WITHIN && !(best.secondJumpAt && best.time === Infinity)) return actions;
            if (best.actions.length) secondJumpTick = best.secondJumpAt ? tick + best.secondJumpAt : 0;
            return actions.concat(best.actions);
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
            if (next.type === 'bullet') return ['up'];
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
        const runner = createRunner(level, rng);
        const attacker = createAttacker(level, rng);
        return {
            think(match) {
                if (match.phase !== 'playing') return [];
                return GameRules.roleOf(match, player) === 'runner' ? runner(match) : attacker(match);
            }
        };
    }

    return { create, LEVELS };
});
