/**
 * 도망자 새 동작을 쓰는 가상 주자. 체험판의 AI와 tools/simulate-runner.js가 함께 씁니다.
 * 원래 주자(mind)의 판단에, 알아차린 공격을 새 동작으로 막을지를 더합니다. 늦게 알아차리고 거리를 잘못 재는 것은 똑같습니다.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./runner-trial-rules.js'), require('./attack-trial-ai.js'), require('../single-ai.js'));
    else root.RunnerAI = factory(root.GameRules, root.TrialAI, root.SingleAI);
})(typeof self !== 'undefined' ? self : this, function (G, TrialAI, SingleAI) {
    'use strict';

    const R = G.RULES;
    const PRESS_AT = { kick: 4, butt: 6 }; // 닿기 몇 틱 전에 누르는지
    const COMMIT = 32;                     // 닿기 몇 틱 전에 막기로 정하는지
    const USE = .85;                       // 쓸 수 있을 때 쓰는 비율
    const CHORD = ['down', 'up', 'release'];

    /** 그대로 두면 몇 틱 뒤에 땅에 서는지 */
    function landsIn(runner) {
        const me = { ...runner };
        let ticks = 0;
        while (me.y > R.GROUND_Y || me.vy !== 0) { G.fall(me); ticks++; }
        return ticks;
    }

    /** 활공을 하거나 하지 않으면 몇 틱 뒤에 맞는지 */
    function fallsInto(match, path, gliding) {
        let { y, vy } = match.runner, landed = 0;
        const pull = G.numbersOf(match.runner).GRAVITY;
        for (let t = 1; t <= path.length; t++) {
            if (gliding && t <= G.MOVES.glide.active) vy = Math.max(vy, pull - G.GLIDE_FALL);
            if (y > R.GROUND_Y || vy !== 0) { vy -= pull; y += vy; if (y <= R.GROUND_Y) { y = R.GROUND_Y; vy = 0; } }
            if (path[t - 1].some(o => G.overlaps({ x: R.RUNNER_X, y, w: R.BODY, h: R.BODY }, o))) return t;
            if (y <= R.GROUND_Y && (!gliding || ++landed > G.MOVES.glide.land)) return Infinity;
        }
        return Infinity;
    }

    function createRunner(level, rng, mind = TrialAI.createRunner(level, rng)) {
        const memory = new Map();
        const gauss = () => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
        let tick = 0;
        return match => {
            tick++;
            const move = G.moveKind(match), r = match.runner;
            if (!move) return mind(match);
            const seen = [];
            for (const o of match.obstacles) {
                if (o.x + o.w < R.RUNNER_X) continue;
                if (!memory.has(o.id)) memory.set(o.id, { at: tick + level.reaction * (.8 + rng() * .4) + (rng() < level.lapse ? 25 + rng() * 25 : 0), error: gauss() * level.timingError, use: rng() < USE });
                const m = memory.get(o.id);
                if (tick < m.at) continue;
                seen.push({ o, error: m.error, use: m.use, eta: G.ticksAway(match, o) + m.error });
            }
            // 막기로 했으면 끝날 때까지 원래 주자에게는 아무것도 안 보여, 피하려는 움직임과 섞이지 않게 합니다
            const byTime = seen.slice().sort((a, b) => a.eta - b.eta), [first, second] = byTime;
            const chosen = first && move in PRESS_AT && !match.act && first.use && match.moveWait <= first.eta && first.eta <= COMMIT && first.eta > -2 && G.canStop(move, first.o)
                && !(first.o.kind === 'bounce' && G.bounceY({ id: first.o.id, x: R.RUNNER_X + R.BODY }) > 75) // 머리 위로 지나갈 공
                && !(second && second.eta < first.eta + 16) && landsIn(r) < first.eta - 1;
            const actions = mind(chosen ? { ...match, obstacles: [] } : match);
            if (match.act && (move !== 'glide' || match.act.landed)) return [];
            if (move === 'glide') {
                if (r.vy > 0 || !G.canMove(match, false)) return actions;
                const path = TrialAI.foresee(match, seen);
                if (seen.some(({ o, use }) => !use && o.x > R.RUNNER_X)) return actions; // 다른 동작처럼 가끔은 놓칩니다
                return fallsInto(match, path, false) < Infinity && fallsInto(match, path, true) === Infinity ? ['up'] : actions;
            }
            if (move === 'mist') { // 이대로면 곧 맞을 때만 쓰는 비상구
                if (!G.canMove(match, true)) return actions;
                const body = { x: r.x, y: r.y, w: R.BODY, h: R.BODY - (r.sliding ? R.SLIDE_SHRINK : 0) };
                return TrialAI.foresee(match, seen, 4).some(list => list.some(o => o.kind !== 'puddle' && G.overlaps(body, o))) && !actions.includes('up') ? CHORD : actions;
            }
            if (move === 'butt' && r.y > R.GROUND_Y && first && first.use && first.eta < 7 && G.canMove(match, true)) { // 벽 위로 떨어질 때
                const path = TrialAI.foresee(match, [first], 20), me = { ...r };
                if (path.some(([o]) => { G.fall(me); return G.overlaps({ x: me.x, y: me.y, w: R.BODY, h: R.BODY - (me.sliding ? R.SLIDE_SHRINK : 0) }, o); })) return CHORD;
            }
            if (!chosen || first.eta > PRESS_AT[move] || match.moveWait > 0 || r.y > R.GROUND_Y) return actions;
            return CHORD;
        };
    }

    function create(levelName, { player, rng = Math.random } = {}) {
        const runner = createRunner(SingleAI.LEVELS[levelName], rng), other = TrialAI.create(levelName, { player, rng });
        return { think: match => match.phase !== 'playing' ? [] : G.roleOf(match, player) === 'runner' ? runner(match) : other.think(match) };
    }

    return { create, createRunner };
});
