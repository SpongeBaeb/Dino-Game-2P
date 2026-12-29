/**
 * 공룡 넷의 승률. 능력치, 특수 공격, 도망자 동작을 모두 함께 셉니다. 세는 법은 try-traits.js와 같습니다.
 *   node tools/simulate-chars.js [판 수] [none|quick]     none이면 도망자 동작 없이, quick이면 평소 공격만 잽니다
 * '평소 공격'은 게임의 AI에 특수 공격을 섞은 것, '가장 센 공격'은 상대마다 가장 잘 통하는 공격 방식입니다. 피하는 쪽은 careful-runner.js입니다.
 */
'use strict';
const { Worker, isMainThread, parentPort } = require('node:worker_threads');
const G = require('../js/game-rules.js');
const SingleAI = require('../js/single-ai.js');
const Careful = require('./careful-runner.js');

/** 0~1 난수. 같은 seed면 늘 같은 경기입니다 */
function random(seed) {
    return () => {
        seed = (seed + 0x6D2B79F5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const DINOS = Object.keys(G.BY_CHAR), LEVELS = ['normal', 'hard'];
const STYLES = [{ special: .5 }];
for (const rest of [0, .4]) for (const fire of [.3, .7]) for (const big of [0, .5]) for (const special of [.3, .8]) STYLES.push({ rest, fire, big, special });

/** 한 라운드에서 주자가 버틴 점수 */
function survive({ runner, attacker, level: name, style, move }, seed) {
    const level = SingleAI.LEVELS[name], way = STYLES[style];
    const attack = style ? { ...level, rest: level.rest.map(t => t * way.rest), combo: Math.max(.4, level.combo), bigWall: way.big, fire: way.fire } : level;
    const m = G.createMatch({ p1: runner, p2: attacker });
    while (m.phase !== 'playing') G.step(m);
    const careful = Careful.create(level, random(seed)), runs = move ? SingleAI.withMove(careful, { ...level, move: .85 }, random(seed + 3e8)) : careful;
    const rng = random(seed + 5e8), attacks = SingleAI.create({ ...attack, special: 0 }, { player: 'p2', rng });
    while (m.phase === 'playing') {
        for (const a of runs(m)) G.input(m, 'p1', a);
        const now = attacks.think(m);
        for (const a of now[0] === 'up' && rng() < way.special && G.canSpecial(m) ? SingleAI.SPECIAL : now) G.input(m, 'p2', a);
        G.step(m);
    }
    return m.scores.p1;
}
const mean = list => list.reduce((a, b) => a + b, 0) / list.length;
function winRate(a, b) {
    let win = 0, lose = 0;
    for (const x of a) for (const y of b) if (x > y) win++; else if (x < y) lose++;
    return win / (win + lose);
}

if (!isMainThread) parentPort.on('message', job => parentPort.postMessage(Array.from({ length: job.rounds }, (_, i) => survive(job, job.from + i))));
else if (require.main === module) (async () => {
    const rounds = Number(process.argv[2]) || 200, move = process.argv[3] !== 'none', quick = process.argv[3] === 'quick';
    const workers = Array.from({ length: 16 }, () => new Worker(__filename)), idle = [...workers], queue = [];
    const next = () => { while (idle.length && queue.length) { const w = idle.pop(), { job, done } = queue.shift(); w.once('message', out => { idle.push(w); done(out); next(); }); w.postMessage(job); } };
    const run = job => new Promise(done => { queue.push({ job, done }); next(); });
    const many = async job => (await Promise.all(Array.from({ length: Math.ceil(rounds / 50) }, (_, i) => run({ ...job, rounds: 50, from: i * 50 })))).flat();
    const plain = {}, strong = {};
    // 40판으로 고르면 우연히 짧게 나온 방식이 뽑혀 한쪽이 유리해 보입니다
    await Promise.all(LEVELS.flatMap(level => DINOS.flatMap(runner => DINOS.filter(d => d !== runner).map(async attacker => {
        const pair = { level, runner, attacker, move }, key = level + runner + attacker;
        if (quick) { plain[key] = await many({ ...pair, style: 0 }); return; }
        const tries = (await Promise.all(STYLES.map((_, style) => run({ ...pair, style, rounds: 200, from: 1e6 })))).map(mean);
        [plain[key], strong[key]] = await Promise.all([0, tries.indexOf(Math.min(...tries))].map(style => many({ ...pair, style })));
    }))));
    workers.forEach(w => w.terminate());
    for (const [label, scores] of [['평소 공격', plain], ['가장 센 공격', strong]].slice(0, quick ? 1 : 2)) for (const level of LEVELS) {
        console.log(`\n${label} / ${level}   칸: ${DINOS.join(' ')} 상대 승률 | 평균 승률 | 피할 때 버틴 초, 공격할 때 상대가 버틴 초`);
        for (const a of DINOS) {
            const others = DINOS.filter(b => b !== a), rate = b => winRate(scores[level + a + b], scores[level + b + a]) * 100;
            console.log(a, DINOS.map(b => a === b ? '  -' : rate(b).toFixed(0).padStart(3)).join(' '), '|', mean(others.map(rate)).toFixed(1), '|', mean(others.map(b => mean(scores[level + a + b]))) / 10 | 0, mean(others.map(b => mean(scores[level + b + a]))) / 10 | 0);
        }
    }
})();
module.exports = { survive };
