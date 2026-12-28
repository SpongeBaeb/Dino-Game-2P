/**
 * 공룡마다 공격 성능을 다르게 하면 공평한지 봇으로 시험합니다. 게임은 이 파일을 쓰지 않습니다.
 *
 *   node tools/try-traits.js <후보 이름> [판 수]     후보는 tools/traits.json에 있습니다. 적지 않은 숫자는 지금 규칙 그대로입니다
 *
 * 성능은 공격할 때만 달라지므로, 공룡마다 "상대 주자가 얼마나 버티는지"를 재면 모든 대결의 승률이 나옵니다.
 * js/game-rules.js와 js/single-ai.js를 숫자만 바꿔 공룡 수만큼 따로 불러오기 때문에 규칙 코드는 게임과 똑같습니다.
 */
const fs = require('node:fs');
const path = require('node:path');
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');

const CANDIDATES = JSON.parse(fs.readFileSync(path.join(__dirname, 'traits.json'), 'utf8'));
const LEVELS = ['easy', 'normal', 'hard'];

/**
 * 공격 방식. 게임의 AI는 쉬엄쉬엄 공격해서 기력 소모의 차이가 드러나지 않으므로,
 * 몰아치거나 한 가지에 치우친 공격자도 넣어 공룡마다 가장 센 방식을 찾습니다.
 */
const STYLES = [{ name: 'AI 그대로' }];
for (const rest of [0, .4]) for (const fire of [.2, .5, .8]) for (const big of [0, .4, .8]) {
    STYLES.push({ name: `쉼 ${rest} 불 ${fire} 큰벽 ${big}`, rest, fire, big });
}

function load(file, changes, imports) {
    let code = fs.readFileSync(path.join(__dirname, '../js', file), 'utf8');
    for (const [from, to] of changes) {
        if (!from.test(code)) throw new Error(`${file}에서 ${from}을 찾지 못했습니다`);
        code = code.replace(from, to);
    }
    const module = { exports: {} };
    new Function('module', 'require', code)(module, () => imports);
    return module.exports;
}

function game(trait) {
    const rules = load('game-rules.js', Object.entries(trait).map(([key, value]) => [new RegExp(`(\\b${key}: )[\\d.]+`), `$1${value}`]));
    const ai = load('single-ai.js', [[/rng\(\) < 0\.55 \?/, 'rng() < (level.fire ?? 0.55) ?']], rules);
    return { rules, ai };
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
function survive({ rules, ai }, levelName, style, seed) {
    const level = ai.LEVELS[levelName];
    const attackLevel = style.rest === undefined ? level
        : { ...level, rest: level.rest.map(t => t * style.rest), combo: Math.max(.4, level.combo), bigWall: style.big, fire: style.fire };
    const match = rules.createMatch();
    const runner = ai.create(level, { player: 'p1', rng: seeded(seed) });
    const attacker = ai.create(attackLevel, { player: 'p2', rng: seeded(seed + 5e8) });
    while (match.phase !== 'roundOver') {
        for (const a of runner.think(match)) rules.input(match, 'p1', a);
        for (const a of attacker.think(match)) rules.input(match, 'p2', a);
        rules.step(match);
    }
    return match.scores.p1;
}

/** a로 공격한 쪽의 승률(비긴 판은 뺌). 상대가 덜 버틸수록 이깁니다. */
function winRate(a, b) {
    const count = list => { const n = new Array(602).fill(0); for (const s of list) n[s]++; return n; };
    const na = count(a), nb = count(b);
    let win = 0, lose = 0, below = 0;
    for (let s = 0; s < 602; s++) { lose += na[s] * below; below += nb[s]; }
    below = 0;
    for (let s = 0; s < 602; s++) { win += nb[s] * below; below += na[s]; }
    return win / (win + lose);
}
const mean = list => list.reduce((a, b) => a + b, 0) / list.length;

if (!isMainThread) {
    const { trait, level, rounds } = workerData, play = game(trait);
    // 가장 센 방식을 고를 때 쓴 판과 승률을 재는 판은 겹치지 않게 합니다
    const tries = STYLES.map(style => mean(Array.from({ length: Math.min(400, rounds / 4) }, (_, i) => survive(play, level, style, 1e6 + i))));
    const best = STYLES[tries.indexOf(Math.min(...tries))];
    const run = style => Array.from({ length: rounds }, (_, i) => survive(play, level, style, i));
    parentPort.postMessage({ best: best.name, plain: run(STYLES[0]), strong: run(best) });
} else {
    (async () => {
        const name = process.argv[2], rounds = Number(process.argv[3]) || 3000, set = CANDIDATES[name];
        if (!set) throw new Error('후보: ' + Object.keys(CANDIDATES).join(', '));
        const dinos = Object.keys(set);
        const jobs = LEVELS.flatMap(level => dinos.map(dino => ({ level, dino }))), done = {};
        await Promise.all(Array.from({ length: 4 }, async () => {
            for (let job; (job = jobs.shift());) {
                const { level, dino } = job;
                done[level + dino] = await new Promise((resolve, reject) => {
                    const worker = new Worker(__filename, { workerData: { trait: set[dino], level, rounds }, argv: process.argv.slice(2) });
                    worker.once('message', resolve).once('error', reject);
                });
            }
        }));
        const percent = v => (v * 100).toFixed(1).padStart(6);
        console.log(`후보 ${name}, 공룡마다 ${rounds}판`);
        for (const level of LEVELS) for (const [kind, label] of [['plain', 'AI 그대로'], ['strong', '가장 센 방식']]) {
            console.log(`\n${level} / ${label}   (가로줄 공룡이 이길 확률, 마지막은 셋 평균과 상대가 버틴 점수)`);
            for (const a of dinos) {
                const rates = dinos.map(b => a === b ? null : winRate(done[level + a][kind], done[level + b][kind]));
                console.log(a.padEnd(6), rates.map(r => r === null ? '     -' : percent(r)).join(''), ' |', percent(mean(rates.filter(r => r !== null))),
                    mean(done[level + a][kind]).toFixed(0).padStart(4), kind === 'strong' ? done[level + a].best : '');
            }
        }
    })();
}
