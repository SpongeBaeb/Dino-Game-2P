/**
 * 능력치를 시험할 때만 쓰는 주자. 게임은 이 파일을 쓰지 않습니다.
 *
 * 게임의 AI는 "처음 찾은 안 부딪히는 길"을 고르기 때문에 점프가 0.1만 달라도 버티는 시간이 크게 튑니다.
 * 이 주자는 여러 길을 견주어 앞뒤로 여유가 가장 많은 길을 고릅니다. 알아차리는 시간과 거리를 잘못 재는 정도는 AI의 난이도와 같습니다.
 */
const GameRules = require('../js/game-rules.js');

const R = GameRules.RULES;
const HORIZON = 75, LOOK = 30;             // 몇 틱 앞까지 보고, 부딪히기 몇 틱 전부터 움직일지
const LONG = 100;                          // 특수 공격이 있을 때. 긴 웅덩이를 끝까지 봅니다
const SPARES = [5, 3, 1.5, 0];             // 장애물 앞뒤로 남길 여유(틱). 큰 것부터 찾습니다
const WAITS = [0, 3, 6, 9, 12, 16];
const SECONDS = [0, 6, 10, 14, 18, 22, 26, 30];
const DROPS = [0, 12, 20, 28];             // 마지막 점프 뒤 아래 키로 내려오기까지

function gaussian(rng) { return Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng()); }

/** 행동 순서를 [몇 틱 뒤, 행동]으로 만든 길들. 짧고 쉬운 것부터 */
function routes(jumps) {
    const list = [[]];
    for (const wait of WAITS) list.push([[wait, 'down']]);
    for (const second of jumps ? [0] : SECONDS) for (const drop of DROPS) for (const wait of WAITS) {
        if (jumps >= R.MAX_JUMPS) continue;
        const last = wait + second, route = [[wait, 'up']];
        if (second) route.push([last, 'up']);
        if (drop) route.push([last + drop, 'down'], [last + drop + 1, 'release']);
        list.push(route);
    }
    for (const wait of WAITS) for (const hold of [1, 14, 24]) list.push([[wait, 'down'], [wait + hold, 'release']]);
    if (jumps < R.MAX_JUMPS) for (const hold of [10, 18, 26, 34]) for (const wait of [0, 6]) list.push([[0, 'down'], [hold, 'release'], [hold + wait, 'up']]);
    return list;
}
const ROUTES = [0, 1, 2].map(routes);

/** 이 길로 가면 몇 틱 뒤에 부딪히는지 */
function survives(runner, route, threats, spare) {
    const me = { ...runner };
    for (let t = 0, next = 0; t < (threats.horizon || HORIZON); t++) {
        while (next < route.length && route[next][0] === t) GameRules.runnerInput(me, route[next++][1]);
        GameRules.fall(me);
        const top = me.y + R.BODY - (me.sliding ? R.SLIDE_SHRINK : 0);
        for (const { boxes } of threats) {
            // 휘거나 튀는 공격은 틱마다의 자리(boxes)를 봅니다. spare만큼 이르거나 늦어도 안 부딪혀야 합니다
            if (boxes) for (let at = Math.max(0, Math.ceil(t - spare)); at <= t + spare && at < boxes.length; at++) {
                const o = boxes[at];
                if (o.x < me.x + R.BODY && o.x + o.w > me.x && me.y < o.y + o.h && top > o.y) return t;
            }
        }
        for (const o of threats) if (t + 1 > o.from - spare && t + 1 < o.to + spare && me.y < o.top && top > o.y) return t;
    }
    return Infinity;
}

/** foresee: 특수 공격(o.kind)이 앞으로 지나갈 자리를 알려 주는 함수. 체험판의 계산에서만 넘깁니다 */
function create(level, rng, foresee) {
    const seen = new Map();
    let tick = 0, plan = [], startedAt = 0, known = 0;

    return function think(match) {
        tick++;
        const me = match.runner, threats = [];
        let noticed = 0;
        for (const o of match.obstacles) {
            if (!seen.has(o.id)) {
                const lapse = rng() < level.lapse ? 25 + rng() * 25 : 0;
                seen.set(o.id, { at: tick + level.reaction * (.8 + rng() * .4) + lapse, error: gaussian(rng) * level.timingError });
            }
            const memory = seen.get(o.id);
            if (tick < memory.at) continue;
            noticed = Math.max(noticed, o.id);
            if (o.kind) {
                threats.push({ boxes: foresee(match, [{ o, error: memory.error }], LONG).map(list => list[0]) });
                threats.horizon = LONG;
                continue;
            }
            const speed = GameRules.obstacleSpeed(match, o);
            threats.push({ from: (o.x - me.x - R.BODY) / speed + memory.error, to: (o.x + o.w - me.x) / speed + memory.error, y: o.y, top: o.y + o.h });
        }
        const fresh = noticed > known;
        known = Math.max(known, noticed);
        const act = () => {
            const now = [];
            while (plan.length && startedAt + plan[0][0] <= tick) now.push(plan.shift()[1]);
            return now;
        };
        if (plan.length && !fresh) return act();

        // 머리 위를 지나는 특수 공격은 눈에 보이므로, 거리를 잘못 쟀어도 그 밑에서 일어서지는 않습니다
        if (me.sliding && match.obstacles.some(o => o.kind && o.x < me.x + R.BODY + 20 && o.x + o.w > me.x - 10 && o.y >= me.y + R.BODY - R.SLIDE_SHRINK && o.y < me.y + R.BODY + 40)) return [];

        const base = { ...me, sliding: false }, before = me.sliding ? ['release'] : [];
        if (me.sliding && survives(base, [], threats, 3) > LOOK) { plan = []; return before; }
        if (me.sliding && survives(me, [], threats, 1) === Infinity) { plan = []; return []; } // 숙인 채로 다 지나갑니다
        if (me.sliding && !fresh) return [];
        if (survives(base, [], threats, 2) > LOOK) { plan = []; return before; }
        let best = null, longest = -1;
        const list = ROUTES[Math.min(me.jumps, 2)];
        for (const spare of SPARES) {
            for (const route of list) {
                const time = survives(base, route, threats, spare);
                if (time === Infinity) { best = route; break; }
                if (spare === 0 && time > longest) { longest = time; best = route; }
            }
            if (best) break;
        }
        plan = best.map(step => [...step]);
        startedAt = tick;
        return [...before, ...act()];
    };
}

module.exports = { create };
