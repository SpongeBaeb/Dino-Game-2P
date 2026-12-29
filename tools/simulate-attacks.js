/**
 * 새 공격 체험판의 공정성 계산. 화면 없이 규칙만 돌립니다. 실행: node tools/simulate-attacks.js [none|mort|doux|tard|vita|swoop|bounce|feint]
 *
 * 1. 못 피하는 공격이 있는지: 공격을 잇달아 넣은 뒤, 주자가 할 수 있는 모든 움직임을 다 따라가 살아남는 길이 있는지 봅니다.
 *    slack은 여유입니다. 2면 장애물이 2틱 일찍, 2틱 늦게까지 있다고 쳐도 살아남는 길이 있어야 합니다.
 * 2. 한 가지만 쓰는 것이 가장 좋은지: 사람처럼 늦고 틀리는 가상 주자(single-ai.js의 난이도)에게 작전별로 공격해 평균 버틴 시간을 잽니다.
 */
'use strict';
const G = require('../js/trial/attack-trial-rules.js');
const AI = require('../js/trial/attack-trial-ai.js');
const SingleAI = require('../js/single-ai.js');
const R = G.RULES;

function random(seed) {
    return () => {
        seed = (seed + 0x6D2B79F5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** runner: 피하는 공룡. 적지 않으면 공격하는 공룡과 같습니다 */
function begin(special, roundTick = 0, runner = special) {
    const match = G.createMatch(G.BY_CHAR[special] ? { p1: runner, p2: special } : undefined);
    match.special = G.BY_CHAR[special] ? 'chars' : special; // 공룡 이름이면 그 공룡이 공격하는 'chars' 모드
    while (match.phase !== 'playing') G.step(match);
    match.roundTick = roundTick;
    return match;
}

// ---------- 공격자의 손: 할 일을 차례로 하되, 스태미나와 쿨다운이 될 때까지 기다립니다 ----------

function hand(plan) { // plan(): 다음 공격 { type, wait }
    let next = null, wait = 0, release = -1, tick = 0;
    return match => {
        tick++;
        const a = match.attacker;
        if (release >= 0) {
            if (tick < release) return [];
            release = -1;
            next = null;
            return ['release'];
        }
        if (!next) { next = plan(match); if (!next) return []; wait = tick + next.wait; }
        if (tick < wait || a.charging) return [];
        const { type } = next, N = G.numbersOf(a);
        if (type === 'small' || type === 'big') {
            const hold = type === 'small' ? 2 : N.BIG_WALL_CHARGE_TICKS + 1;
            if (a.wallCooldown > hold || a.stamina < (type === 'small' ? N.SMALL_WALL_COST : N.BIG_WALL_COST)) return [];
            release = tick + hold;
            return ['down'];
        }
        if (type === 'special' ? !G.canSpecial(match) : a.fireCooldown > 0 || a.stamina < N.FIRE_COST) return [];
        next = null;
        return type === 'fire' ? ['up'] : AI.SPECIAL;
    };
}

// ---------- 1. 살아남는 길 찾기 ----------

/** 공격을 다 넣은 경기를 끝까지 돌려, 틱마다 주자 근처에 있는 장애물 상자를 적습니다 */
function record(special, roundTick, plan, ticks, runner) {
    const match = begin(special, roundTick, runner), think = hand(plan), frames = [];
    for (let t = 0; t < ticks; t++) {
        for (const action of think(match)) G.input(match, 'p2', action);
        G.step(match, { judge: false });
        frames.push(match.obstacles.filter(o => o.x < R.RUNNER_X + R.BODY && o.x + o.w > R.RUNNER_X).map(o => [o.y, o.y + o.h]));
    }
    return frames;
}

/**
 * 살아남는 길이 없으면 막힌 틱, 있으면 -1.
 * 주자의 높이와 속도는 늘 0.01의 배수라서, 100을 곱한 정수로 바꿔 정확히 따라갑니다.
 * 거의 같은 상태(높이 0.5, 속도 0.2 안쪽)는 하나만 따라가므로, 길이 없다고 잘못 볼 수는 있어도 있다고 잘못 보지는 않습니다.
 */
const SLOWEST = -2400, SPEEDS = 4000, SIZE = 600 * 200 * 6; // 높이 300, 속도 -24 ~ 16까지
const stuckAt = (frames, slack, char) => findPath(frames, slack, char).stuck;
/** start에서 끝까지 살아남는 길. { stuck: 막힌 틱 또는 -1, moves: 틱마다 0 가만히 1 점프 2 아래 키 누르거나 떼기 } */
function findPath(frames, slack, char = null, start = -SLOWEST * 6) {
    const N = G.numbersOf({ char }), UP = Math.round(N.JUMP_SPEED * 100), PULL = Math.round(N.GRAVITY * 100), FAST = N.FAST_FALL_SPEED * 100;
    // 길 하나만 있으면 되므로 깊이 우선으로 찾습니다. 한 번 막힌 (틱, 상태)는 다시 가지 않습니다
    const tried = new Set(), stack = [[0, start, null, 0]];
    const danger = frames.map((_, t) => {
        const near = [];
        for (let d = -slack; d <= slack; d++) if (frames[t + d]) near.push(...frames[t + d]);
        return near;
    });
    let furthest = 0;
    while (stack.length) {
        const node = stack.pop(), [t, s] = node; // s = ((높이 * SPEEDS + 속도) * 3 + 뛴 횟수) * 2 + 숙임
        if (t === frames.length) {
            const moves = [];
            for (let at = node; at[2]; at = at[2]) moves.unshift(at[3]);
            return { stuck: -1, moves };
        }
        furthest = Math.max(furthest, t);
        if (t < furthest - 120) return { stuck: furthest }; // 2초 전부터 다르게 움직여도 막히면 못 피하는 것으로 칩니다
        const sliding0 = s % 2, jumps0 = (s >> 1) % 3, rest = Math.floor(s / 6), vy0 = rest % SPEEDS + SLOWEST, y0 = Math.floor(rest / SPEEDS);
        for (let action = 2; action >= 0; action--) { // 아래 키 누르거나 떼기, 점프, 가만히. 나중에 넣은 것을 먼저 봅니다
            let y = y0, vy = vy0, jumps = jumps0, sliding = sliding0;
            if (action === 1) { if (jumps >= R.MAX_JUMPS) continue; vy = UP; jumps++; }
            if (action === 2) { sliding = 1 - sliding; if (sliding && y > 0) vy = FAST; }
            if (y > 0 || vy !== 0) { vy -= PULL; y += vy; if (y <= 0) { y = 0; vy = 0; jumps = 0; } }
            const low = R.GROUND_Y + y / 100, top = low + R.BODY - (sliding ? R.SLIDE_SHRINK : 0);
            if (danger[t].some(([from, to]) => low < to && top > from)) continue;
            const key = ((y * SPEEDS + vy - SLOWEST) * 3 + jumps) * 2 + sliding, id = (t + 1) * SIZE + ((Math.floor(y / 50) * 200 + Math.floor((vy - SLOWEST) / 20)) * 3 + jumps) * 2 + sliding;
            if (tried.has(id)) continue;
            tried.add(id);
            if (tried.size > 2e6) throw new Error('갈래가 너무 많습니다');
            stack.push([t + 1, key, node, action]);
        }
    }
    return { stuck: furthest };
}

/** 앞뒤의 조용한 시간을 잘라 냅니다. 땅에 서서 70틱 전부터 준비하는 주자만 보므로 더 엄격한 쪽입니다 */
function busyPart(frames) {
    const first = frames.findIndex(f => f.length);
    let last = frames.length;
    while (last > 0 && !frames[last - 1].length) last--;
    return first < 0 ? [] : frames.slice(Math.max(0, first - 70), last + 3);
}

const TIMES = [0, 900, 1800, 2700, 3400];
function pairs(special, slack, runner = special, times = TIMES) {
    const kinds = ['fire', 'small', 'big', ...(special ? ['special'] : [])], bad = {};
    let total = 0;
    for (const roundTick of times) for (const a of kinds) for (const b of kinds) {
        if (special && !G.BY_CHAR[special] && a !== 'special' && b !== 'special') continue;
        for (let wait = 0; wait <= 60; wait += 3) {
            const list = [{ type: a, wait: 0 }, { type: b, wait }];
            total++;
            if (stuckAt(busyPart(record(special, roundTick, () => list.shift(), 260, runner)), slack, runner) >= 0) bad[`${a}>${b}`] = (bad[`${a}>${b}`] || 0) + 1;
        }
    }
    return { total, bad };
}

function storms(special, slack, count, runner = special) { // 스태미나가 되는 대로 60초 동안 아무 공격이나 퍼붓기
    const kinds = ['fire', 'small', 'big', ...(special ? ['special', 'special'] : [])];
    let stuck = 0;
    for (let i = 0; i < count; i++) {
        const rng = random(100 + i);
        const plan = () => ({ type: kinds[Math.floor(rng() * kinds.length)], wait: rng() < .5 ? 0 : Math.floor(rng() * 50) });
        if (stuckAt(record(special, 0, plan, R.ROUND_TICKS, runner), slack, runner) >= 0) stuck++;
    }
    return stuck;
}

// ---------- 2. 작전 비교 ----------

/** 공격이 주자에게 닿는 시간 간격(gap)을 맞춰 순서대로 되풀이합니다 */
const STRATEGIES = special => {
    const loop = (...list) => () => { let i = 0; return () => list[i++ % list.length]; };
    const s = type => (wait = 0) => ({ type, wait });
    const fire = s('fire'), small = s('small'), big = s('big'), sp = s('special');
    const base = { '불덩이만': loop(fire()), '작은 벽만': loop(small()), '큰 벽만': loop(big()), '큰 벽+불덩이': loop(big(), fire(4)), '작은 벽+불덩이': loop(small(), fire(4)) };
    const mix = kinds => rng => () => ({ type: kinds[Math.floor(rng() * kinds.length)], wait: Math.floor(rng() * 25) });
    base['기존 공격 섞기'] = mix(['fire', 'small', 'big']);
    if (!special) return base;
    return { ...base, '새 공격만': loop(sp()), '큰 벽+새 공격': loop(big(), sp(4)), '새 공격+불덩이': loop(sp(), fire()), '새 공격+작은 벽': loop(sp(), small(4)), '모두 섞기': mix(['fire', 'small', 'big', 'special']) };
};

/**
 * 해법을 아는 주자. 장애물을 늦게 알아차리고 거리를 조금 잘못 재는 것은 같지만, 알아차린 것은 모두 넘는 길을 찾아 움직입니다.
 * single-ai.js의 주자는 앞의 하나만 피하고 다음 것에 걸릴 때가 많아, 배우면 피할 수 있는 연속 공격도 세게 나옵니다.
 */
function createLearner(level, rng) {
    const memory = new Map();
    const gauss = () => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
    let tick = 0, known = '', moves = [];
    return match => {
        tick++;
        const seen = [];
        for (const o of match.obstacles) {
            if (o.x + o.w < R.RUNNER_X) continue;
            if (!memory.has(o.id)) memory.set(o.id, { at: tick + level.reaction * (.8 + rng() * .4) + (rng() < level.lapse ? 25 + rng() * 25 : 0), error: gauss() * level.timingError });
            if (tick >= memory.get(o.id).at) seen.push({ o, error: memory.get(o.id).error });
        }
        const now = seen.map(({ o }) => o.id).join();
        if (now !== known) {
            known = now;
            const frames = AI.foresee(match, seen, 130).map(list => list.filter(o => o.x < R.RUNNER_X + R.BODY && o.x + o.w > R.RUNNER_X).map(o => [o.y, o.y + o.h]));
            while (frames.length && !frames[frames.length - 1].length) frames.pop();
            const r = match.runner, start = ((Math.round((r.y - R.GROUND_Y) * 100) * SPEEDS + Math.round(r.vy * 100) - SLOWEST) * 3 + r.jumps) * 2 + (r.sliding ? 1 : 0);
            let found = { stuck: 0 };
            for (const slack of [4, 2, 1, 0]) if ((found = findPath(frames, slack, r.char, start)).stuck < 0) break;
            moves = found.moves || [];
        }
        // 머리 위를 지나는 중인 것은 눈에 보이므로, 거리를 잘못 쟀어도 그 밑에서 일어서지는 않습니다
        const above = match.runner.sliding && match.obstacles.some(o => o.x < R.RUNNER_X + R.BODY + 20 && o.x + o.w > R.RUNNER_X - 10 && o.y >= R.FIRE_Y - 1 && o.y < R.FIRE_Y + 60);
        if (above && (moves[0] === 2 || !moves.length)) return [];
        const move = moves.shift();
        if (move === undefined && match.runner.sliding) return ['release'];
        return move === 1 ? ['up'] : move === 2 ? [match.runner.sliding ? 'release' : 'down'] : [];
    };
}

function survival(special, make, level, games, mind = AI.createRunner, dodger = special) {
    let sum = 0, shots = 0;
    for (let i = 0; i < games; i++) {
        const rng = random(i * 7 + 1), match = begin(special, 0, dodger);
        const runner = mind(SingleAI.LEVELS[level], rng), think = hand(make(rng));
        while (match.phase === 'playing') {
            for (const action of think(match)) G.input(match, 'p2', action);
            for (const action of runner(match)) G.input(match, 'p1', action);
            G.step(match);
        }
        sum += match.roundTick / R.TICKS_PER_SECOND;
        shots += match.nextObstacleId - 1;
    }
    return { seconds: sum / games, dodge: 1 - Math.min(1, games / shots) };
}

const LEVELS = ['easy', 'normal', 'hard'];
const STORMS = 20;

if (require.main === module) {
    const wanted = process.argv[2] ? [process.argv[2]] : ['none', ...Object.keys(G.BY_CHAR)];
    const games = Number(process.argv[3]) || 60;
    for (const name of wanted) {
        const special = name === 'none' ? null : name;
        console.log(`\n== ${special ? `${G.BY_CHAR[special] ? special + ' ' : ''}${G.SPECIALS[G.BY_CHAR[special] || special].name}` : '지금 게임'}`);
        for (const slack of [0, 1]) {
            const { total, bad } = pairs(special, slack);
            console.log(`여유 ${slack}틱: 두 공격 잇기 ${total}가지 중 못 피함 ${JSON.stringify(bad)}`);
        }
        console.log(`60초 퍼붓기 ${STORMS}판 중 못 피함 ${storms(special, 0, STORMS)}`);
        for (const [plan, make] of Object.entries(STRATEGIES(special))) {
            const learned = survival(special, make, 'normal', Math.min(games, 20), createLearner).seconds.toFixed(1);
            console.log(plan.padEnd(12), `해법을 아는 주자 ${learned}초 / 쉬움, 보통, 어려움:`, LEVELS.map(level => survival(special, make, level, games).seconds.toFixed(1) + '초').join('  '));
        }
    }
}
module.exports = { random, hand, createLearner, record, busyPart, stuckAt, pairs, storms, survival, STRATEGIES };
