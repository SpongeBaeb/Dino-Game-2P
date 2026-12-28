/**
 * 공룡마다 다른 능력치(js/game-rules.js의 TRAITS)가 공평한지 봇으로 잽니다. 능력치를 고치면 다시 돌려 봅니다.
 *
 *   node tools/try-traits.js [판 수] [ai]     ai를 붙이면 피하는 쪽도 게임의 AI가 맡습니다. 보통은 careful-runner.js가 피합니다
 *
 * 한 경기에서 두 사람이 한 번씩 피하고 한 번씩 공격하므로, "X가 피하고 Y가 공격할 때 버틴 시간"을 모든 조합에서 재서
 * 두 라운드를 짝지으면 대결마다의 승률이 나옵니다. 비긴 판은 뺍니다.
 */
const { Worker, isMainThread, parentPort } = require('node:worker_threads');
const GameRules = require('../js/game-rules.js');
const SingleAI = require('../js/single-ai.js');
const CarefulRunner = require('./careful-runner.js');

const DINOS = Object.keys(GameRules.TRAITS), LEVELS = ['easy', 'normal', 'hard'];
const MAX = GameRules.RULES.ROUND_TICKS / GameRules.RULES.TICKS_PER_SECOND * GameRules.RULES.SURVIVE_POINTS_PER_SECOND;

/** 공격 방식. AI는 쉬엄쉬엄 공격하므로, 몰아치거나 한 가지에 치우친 공격자도 넣어 조합마다 가장 센 방식을 찾습니다. */
const STYLES = [{ name: 'AI 그대로' }];
for (const rest of [0, .4]) for (const fire of [0, .3, .7]) for (const big of [0, .5]) {
    STYLES.push({ name: `쉼 ${rest} 불 ${fire} 큰벽 ${big}`, rest, fire, big });
}

function seeded(seed) {
    return () => {
        seed = (seed + 0x6D2B79F5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** 한 라운드에서 주자의 점수 */
function survive({ runner, attacker, level: name, style, ai }, seed) {
    const level = SingleAI.LEVELS[name], way = STYLES[style];
    const attackLevel = style === 0 ? level
        : { ...level, rest: level.rest.map(t => t * way.rest), combo: Math.max(.4, level.combo), bigWall: way.big, fire: way.fire };
    const match = GameRules.createMatch({ p1: runner, p2: attacker });
    match.phase = 'playing';
    const rng = seeded(seed);
    const runs = ai ? SingleAI.create(level, { player: 'p1', rng }) : { think: CarefulRunner.create(level, rng) };
    const attacks = SingleAI.create(attackLevel, { player: 'p2', rng: seeded(seed + 5e8) });
    while (match.phase === 'playing') {
        for (const a of runs.think(match)) GameRules.input(match, 'p1', a);
        for (const a of attacks.think(match)) GameRules.input(match, 'p2', a);
        GameRules.step(match);
    }
    return match.scores.p1;
}

/** a가 b보다 오래 버틸 확률 */
function winRate(a, b) {
    const count = list => { const n = new Array(MAX + 1).fill(0); for (const s of list) n[s]++; return n; };
    const na = count(a), nb = count(b);
    let win = 0, lose = 0, belowA = 0, belowB = 0;
    for (let s = 0; s <= MAX; s++) {
        win += na[s] * belowB;
        lose += nb[s] * belowA;
        belowA += na[s];
        belowB += nb[s];
    }
    return win / (win + lose);
}
const mean = list => list.reduce((a, b) => a + b, 0) / list.length;

if (!isMainThread) {
    parentPort.on('message', job => parentPort.postMessage(Array.from({ length: job.rounds }, (_, i) => survive(job, job.from + i))));
} else {
    (async () => {
        const rounds = Number(process.argv[2]) || 2000, ai = process.argv[3] === 'ai', idle = [], waiting = [];
        const workers = Array.from({ length: 4 }, () => new Worker(__filename));
        idle.push(...workers);
        const run = async job => {
            const worker = idle.pop() || await new Promise(resolve => waiting.push(resolve));
            const scores = await new Promise((resolve, reject) => {
                worker.once('message', resolve);
                worker.once('error', reject);
                worker.postMessage(job);
            });
            worker.removeAllListeners('error');
            if (waiting.length) waiting.shift()(worker); else idle.push(worker);
            return scores;
        };
        const plain = {}, strong = {}, jobs = [];
        for (const level of LEVELS) for (const runner of DINOS) for (const attacker of DINOS) {
            if (runner === attacker) continue;
            const key = level + runner + attacker, pair = { level, runner, attacker, ai };
            jobs.push((async () => {
                // 가장 센 방식을 고를 때 쓴 판과 승률을 재는 판은 겹치지 않게 합니다
                const tries = await Promise.all(STYLES.map((_, style) => run({ ...pair, style, rounds: 250, from: 1e6 })));
                const means = tries.map(mean);
                const best = means.indexOf(Math.min(...means));
                [plain[key], strong[key]] = await Promise.all([0, best].map(style => run({ ...pair, style, rounds, from: 0 })));
            })());
        }
        await Promise.all(jobs);
        workers.forEach(worker => worker.terminate());
        const percent = v => (v * 100).toFixed(1).padStart(7);
        let worst = .5;
        for (const [label, scores] of [['AI 그대로', plain], ['상대마다 가장 센 공격', strong]]) for (const level of LEVELS) {
            console.log(`\n${label} / ${level}   (가로줄 공룡이 이길 확률, 마지막은 평균)`);
            console.log(' '.repeat(5) + DINOS.map(d => d.padStart(7)).join(''));
            for (const a of DINOS) {
                const rates = DINOS.map(b => a === b ? null : winRate(scores[level + a + b], scores[level + b + a]));
                for (const r of rates) if (r !== null && r > worst) worst = r;
                console.log(a.padEnd(5) + rates.map(r => r === null ? '      -' : percent(r)).join(''), ' |', percent(mean(rates.filter(r => r !== null))));
            }
        }
        console.log(`\n가장 기운 대결: ${percent(worst).trim()}%`);
    })();
}
