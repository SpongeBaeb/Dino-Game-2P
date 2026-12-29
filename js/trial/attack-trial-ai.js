/**
 * 새 공격 체험판의 AI와, tools/simulate-attacks.js가 쓰는 가상 플레이어. 규칙은 사람과 똑같이 적용됩니다.
 *
 * 주자는 single-ai.js의 주자와 같은 방식(늦게 알아차리고, 거리를 조금 잘못 잼)이고, 휘어지는 새 공격의 앞날도 내다봅니다.
 * 속임수는 진짜 불덩이로 알고 피합니다. 공격자는 single-ai.js의 공격자가 쏘는 불덩이의 일부를 새 공격으로 바꿉니다.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./attack-trial-rules.js'), require('../single-ai.js'));
    else root.TrialAI = factory(root.GameRules, root.SingleAI);
})(typeof self !== 'undefined' ? self : this, function (G, SingleAI) {
    'use strict';

    const R = G.RULES;
    const HORIZON = 70, PUDDLE_HORIZON = 90; // 몇 틱 앞까지 보는지. 웅덩이는 길어서 끝까지 보려면 더 멀리 봐야 합니다
    const ACT_WITHIN = 15, PLAN_WITHIN = 28, HOLD_SLIDE = 8;
    const SECOND_JUMPS = [8, 12, 16, 20, 24];

    const gaussian = rng => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());

    /** 장애물이 앞으로 지나갈 자리들. [틱][장애물] */
    function foresee(match, seen, ticks = PUDDLE_HORIZON) {
        const now = seen.map(({ o, error }) => {
            const speed = G.obstacleSpeed(match, o);
            const copy = { ...o, kind: o.kind === 'feint' ? null : o.kind }; // 속임수인 줄 모릅니다
            copy.x += speed * error; // 거리를 잘못 재면 휘는 공격의 높이도 그만큼 이르거나 늦게 봅니다
            return { copy, speed };
        });
        const path = [];
        for (let t = 0; t < ticks; t++) path.push(now.map(({ copy, speed }) => {
            if (copy.kind) G.moveSpecial(copy, speed); else copy.x -= speed;
            return { x: copy.x, y: copy.y, w: copy.w, h: copy.h, kind: copy.kind };
        }));
        return path;
    }

    function timeToHit(runner, path, { jump = false, secondJumpAt = 0, sliding = runner.sliding }) {
        const h = R.BODY - (sliding ? R.SLIDE_SHRINK : 0);
        let { y, vy } = runner;
        if (jump) vy = R.JUMP_SPEED;
        else if (sliding && !runner.sliding && y > R.GROUND_Y) vy = R.FAST_FALL_SPEED;
        for (let t = 1; t <= PUDDLE_HORIZON; t++) {
            if (secondJumpAt && t === secondJumpAt + 1) vy = R.JUMP_SPEED;
            if (y > R.GROUND_Y || vy !== 0) {
                vy -= R.GRAVITY;
                y += vy;
                if (y <= R.GROUND_Y) { y = R.GROUND_Y; vy = 0; }
            }
            for (const o of path[t - 1]) if ((t <= HORIZON || o.kind === 'puddle') && G.overlaps({ x: runner.x, y, w: R.BODY, h }, o)) return t;
        }
        return Infinity;
    }

    function createRunner(level, rng) {
        const memory = new Map();
        let tick = 0, secondJumpTick = 0, standAt = 0;
        return function think(match) {
            tick++;
            const me = match.runner, actions = [];
            const seen = [];
            for (const o of match.obstacles) {
                if (o.fizzled) continue;
                if (!memory.has(o.id)) {
                    const lapse = rng() < level.lapse ? 25 + rng() * 25 : 0;
                    memory.set(o.id, { noticeAt: tick + level.reaction * (.8 + rng() * .4) + lapse, error: gaussian(rng) * level.timingError });
                }
                const m = memory.get(o.id);
                if (tick >= m.noticeAt) seen.push({ o, error: m.error });
            }
            const path = foresee(match, seen);

            if (me.sliding) {
                if (timeToHit(me, path, { sliding: false }) > ACT_WITHIN) {
                    if (!standAt) standAt = tick + HOLD_SLIDE;
                    if (tick < standAt) return [];
                    standAt = 0;
                    return ['release'];
                }
                standAt = 0;
                if (timeToHit(me, path, {}) > ACT_WITHIN) return [];
                actions.push('release');
            }
            const upright = { ...me, sliding: false };
            if (secondJumpTick && tick >= secondJumpTick) {
                secondJumpTick = 0;
                if (me.jumps === 1) return [...actions, 'up'];
            }
            const stay = timeToHit(upright, path, {});
            if (stay > PLAN_WITHIN) return actions;
            // 발밑의 웅덩이는 눈에 보이므로, 거리를 잘못 쟀어도 그 위로 급히 내려가지는 않습니다
            const above = me.y > R.GROUND_Y && match.obstacles.some(o => o.kind === 'puddle' && o.x < me.x + R.BODY && o.x + o.w > me.x);
            const slide = above ? 0 : timeToHit(upright, path, { sliding: true });
            const jump = me.jumps < R.MAX_JUMPS ? timeToHit(upright, path, { jump: true }) : 0;
            if (stay > ACT_WITHIN && (slide === Infinity || jump === Infinity)) return actions;
            let best = { time: stay, actions: [] };
            if (slide > best.time) best = { time: slide, actions: ['down'] };
            if (jump > best.time) best = { time: jump, actions: ['up'] };
            if (best.time < HORIZON && me.jumps === 0) for (const secondJumpAt of SECOND_JUMPS) {
                const time = timeToHit(upright, path, { jump: true, secondJumpAt });
                if (time > best.time) best = { time, actions: ['up'], secondJumpAt };
            }
            if (stay > ACT_WITHIN && !(best.secondJumpAt && best.time === Infinity)) return actions;
            if (best.actions.length) secondJumpTick = best.secondJumpAt ? tick + best.secondJumpAt : 0;
            return actions.concat(best.actions);
        };
    }

    /** 새 공격을 쓰는 입력. 아래 키를 누른 채 위 키를 누릅니다 */
    const SPECIAL = ['down', 'up', 'release'];

    function create(levelName, { player = 'p2', rng = Math.random, specialRate = .5 } = {}) {
        const level = SingleAI.LEVELS[levelName];
        const runner = createRunner(level, rng);
        const attacker = SingleAI.create(levelName, { player, rng });
        let charging = 0; // 익룡을 부르려고 벽 키를 누르고 있는 틱
        /** 셋 중 하나를 골라 씁니다 */
        function mixed(match) {
            const pick = rng(), { stamina } = match.attacker;
            if (pick < .4 && stamina >= R.SMALL_WALL_COST) { charging = 1; return ['down']; }
            if (pick < .75 && stamina >= R.SMALL_WALL_COST) return SPECIAL;
            return ['up', 'fake'];
        }
        return {
            think(match) {
                if (match.phase !== 'playing' || G.roleOf(match, player) === 'runner') charging = 0;
                if (charging) {
                    if (charging++ <= R.BIG_WALL_CHARGE_TICKS + 1) return [];
                    if (!G.canSpecial(match, 'swoop') && charging < 90) return [];
                    charging = 0;
                    return ['up', 'release'];
                }
                if (match.phase !== 'playing') return [];
                if (G.roleOf(match, player) === 'runner') return runner(match);
                const actions = attacker.think(match);
                if (actions[0] !== 'up' || !match.special || rng() >= specialRate) return actions;
                if (match.special === 'all') return mixed(match);
                return match.attacker.stamina >= G.SPECIALS[G.kindNow(match)].cost ? SPECIAL : actions;
            }
        };
    }

    return { create, createRunner, foresee, SPECIAL };
});
