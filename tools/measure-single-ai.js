/**
 * 싱글 AI의 난이도를 봇으로 잽니다. 게임은 이 파일을 쓰지 않습니다.
 *
 *   node tools/measure-single-ai.js                       지금 코드
 *   node tools/measure-single-ai.js --rules '{"REGEN_PER_TICK":5,"REGEN_WAIT_TICKS":60}'   규칙 숫자만 바꿔서
 *   node tools/measure-single-ai.js --levels '{"hard":{"rest":[40,80]}}'                   AI 숫자만 바꿔서
 *   node tools/measure-single-ai.js --ref origin/claude/merge-pc-work                      다른 브랜치의 코드
 *   --dinos         능력치와 특수 공격이 있는 진짜 공룡 열여섯 조합으로. 없으면 능력치 없는 경기
 *   --rounds 3000   조건마다 돌릴 라운드 수 (기본 2000)
 *
 * 사람 대신 쓰는 봇은 아래 숫자로 고정해 둡니다. AI를 고쳐도 봇은 그대로라 앞뒤를 비교할 수 있습니다.
 * 단, 봇의 피하는 계산은 single-ai.js의 것을 같이 씁니다. 사람이 느끼는 난이도와는 다를 수 있습니다.
 */
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');

const LEVELS = ['easy', 'normal', 'hard'];

/** 사람 대신 피하는 봇 */
const RUNNERS = {
    '초보': { reaction: 20, timingError: 3, lapse: 0.09 },
    '보통': { reaction: 16, timingError: 2, lapse: 0.04 },
    '고수': { reaction: 12, timingError: 1.2, lapse: 0.012 }
};
/**
 * 사람 대신 공격하는 봇. rest가 있으면 쉬엄쉬엄 섞어 쏘고,
 * combo가 있으면 한 묶음을 쏠 기력이 모일 때마다 바로 쏩니다. gap은 앞 공격이 닿고 몇 틱 뒤에 닿을지.
 */
const ATTACKERS = {
    '쉬엄쉬엄': { rest: [50, 95], combo: 0.35, bigWall: 0.2, feint: 0, hurry: 0.35 },
    '큰벽+불 몰아치기': { chain: ['big', 'fire'], gap: [20, 50] },
    '작은벽+불 몰아치기': { chain: ['small', 'fire'], gap: [12, 28] },
    '불만 몰아치기': { chain: ['fire'], gap: [0, 0] }
};

function seeded(seed) {
    return () => {
        seed = (seed + 0x6D2B79F5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function source(ref, file) {
    const root = path.join(__dirname, '..');
    return ref ? execFileSync('git', ['show', `${ref}:js/${file}`], { cwd: root, encoding: 'utf8' })
        : fs.readFileSync(path.join(root, 'js', file), 'utf8');
}

function load({ ref, rules: changes, levels, dinos }) {
    const run = (code, imports) => {
        const module = { exports: {} };
        new Function('module', 'require', code)(module, () => imports);
        return module.exports;
    };
    let code = source(ref, 'game-rules.js');
    for (const [key, value] of Object.entries(changes)) {
        const pattern = new RegExp(`(\\b${key}: )[\\d.]+`);
        if (!pattern.test(code)) throw new Error('규칙에 없는 숫자: ' + key);
        code = code.replace(pattern, '$1' + value);
    }
    const rules = run(code);
    const ai = run(source(ref, 'single-ai.js'), rules);
    for (const name of Object.keys(levels)) Object.assign(ai.LEVELS[name], levels[name]);
    return { rules, ai, dinos };
}

/** 기력이 모이는 대로 정해진 묶음을 쏘는 봇 */
function chainAttacker(rules, { chain, gap }, rng) {
    const R = rules.RULES;
    let tick = 0, index = 0, dueAt = 0, releaseAt = 0;
    const travel = (match, kind) =>
        (R.ATTACKER_X - (kind === 'fire' ? R.FIRE_W : R.WALL_W) - R.RUNNER_X - R.BODY)
        / rules.obstacleSpeed(match, { type: kind === 'fire' ? 'bullet' : 'wall' });
    return match => {
        tick++;
        const me = match.attacker;
        if (me.charging) return !me.released && tick >= releaseAt ? ['release'] : [];
        const N = rules.numbersOf(me), kind = chain[index];
        const COST = { big: N.BIG_WALL_COST, small: N.SMALL_WALL_COST, fire: N.FIRE_COST };
        const CHARGE = { big: N.BIG_WALL_CHARGE_TICKS + 3, small: 8, fire: 0 };
        const total = chain.reduce((sum, kind) => sum + COST[kind], 0);
        const lead = travel(match, kind) + CHARGE[kind];
        if (tick < 45 || me.stamina < (index ? COST[kind] : total)) return [];
        if ((kind === 'fire' ? me.fireCooldown : me.wallCooldown) > CHARGE[kind]) return [];
        if (index && tick + lead < dueAt) return [];
        dueAt = tick + lead + gap[0] + rng() * (gap[1] - gap[0]);
        index = (index + 1) % chain.length;
        if (kind === 'fire') return ['up'];
        releaseAt = tick + CHARGE[kind];
        return ['down'];
    };
}

/** 1라운드만 끝까지 하고 버틴 점수와 공격 횟수를 돌려준다 */
function playRound({ rules, ai, dinos }, runnerLevel, attack, seed) {
    // 나중에 LEVELS에 새 숫자가 생겨도 봇이 멈추지 않게, 봇에 없는 숫자는 보통 AI의 것을 쓴다
    const base = ai.LEVELS.normal;
    const names = Object.keys(rules.TRAITS);
    const match = rules.createMatch(dinos ? { p1: names[seed % 4], p2: names[(seed >> 2) % 4] } : undefined);
    const runner = ai.create({ ...base, ...runnerLevel }, { player: 'p1', rng: seeded(seed) });
    const rng = seeded(seed + 5e8);
    const chain = attack.chain && chainAttacker(rules, attack, rng);
    const attacker = chain ? { think: m => m.phase === 'playing' ? chain(m) : [] }
        : ai.create({ ...base, ...attack }, { player: 'p2', rng });
    while (match.phase !== 'roundOver') {
        for (const a of runner.think(match)) rules.input(match, 'p1', a);
        for (const a of attacker.think(match)) rules.input(match, 'p2', a);
        rules.step(match);
    }
    return { score: match.scores.p1, ticks: match.roundTick, shots: match.nextObstacleId - 1 };
}

/** 두 점수 목록을 모든 짝으로 견준 승률. 한 판씩 붙이는 것보다 덜 흔들린다 */
function compare(mine, theirs) {
    const count = {};
    for (const r of theirs) count[r.score] = (count[r.score] || 0) + 1;
    let win = 0, draw = 0;
    for (const { score } of mine) {
        for (const key in count) {
            if (+key < score) win += count[key];
            else if (+key === score) draw += count[key];
        }
    }
    const all = mine.length * theirs.length;
    return { win: 100 * win / all, draw: 100 * draw / all };
}

const mean = list => list.reduce((sum, n) => sum + n, 0) / list.length;
const median = list => list.slice().sort((a, b) => a - b)[list.length >> 1];

async function main() {
    const { values } = require('node:util').parseArgs({ options: {
        rules: { type: 'string', default: '{}' }, levels: { type: 'string', default: '{}' },
        ref: { type: 'string' }, dinos: { type: 'boolean', default: false }, rounds: { type: 'string', default: '2000' }
    } });
    const setup = { ref: values.ref, dinos: values.dinos, rules: JSON.parse(values.rules), levels: JSON.parse(values.levels) };
    const { ai } = load(setup);
    const rounds = Number(values.rounds);

    const jobs = [];
    const add = (key, runner, attack) => {
        const size = Math.ceil(rounds / 4);
        for (let from = 1; from <= rounds; from += size) {
            jobs.push({ key, runner, attack, from, to: Math.min(rounds, from + size - 1) });
        }
    };
    for (const level of LEVELS) {
        for (const [name, runner] of Object.entries(RUNNERS)) add(`공격/${level}/${name}`, runner, ai.LEVELS[level]);
        for (const [name, attack] of Object.entries(ATTACKERS)) add(`수비/${level}/${name}`, ai.LEVELS[level], attack);
    }

    const result = {};
    await Promise.all(Array.from({ length: Math.min(4, os.cpus().length) }, () => new Promise((resolve, reject) => {
        const worker = new Worker(__filename, { workerData: setup });
        const next = () => jobs.length ? worker.postMessage(jobs.shift()) : (worker.terminate(), resolve());
        worker.on('message', ({ key, list }) => { (result[key] ||= []).push(...list); next(); });
        worker.on('error', reject);
        next();
    })));

    const seconds = list => `${mean(list.map(r => r.score / 10)).toFixed(1)}초`;
    for (const level of LEVELS) {
        console.log(`\n[${level}]`);
        console.log('  AI가 공격할 때 사람 봇이 버틴 시간');
        for (const name of Object.keys(RUNNERS)) {
            const list = result[`공격/${level}/${name}`];
            const pace = 600 * list.reduce((n, r) => n + r.shots, 0) / list.reduce((n, r) => n + r.ticks, 0);
            console.log(`    ${name}: 평균 ${seconds(list)}, 중앙값 ${(median(list.map(r => r.score)) / 10).toFixed(1)}초, 10초에 ${pace.toFixed(1)}번 공격받음`);
        }
        console.log('  AI가 피할 때 버틴 시간, 그렇게 공격하는 사람 봇의 승률 (초보/보통/고수, 괄호는 무승부)');
        for (const name of Object.keys(ATTACKERS)) {
            const list = result[`수비/${level}/${name}`];
            const rates = Object.keys(RUNNERS).map(runner => {
                const { win, draw } = compare(result[`공격/${level}/${runner}`], list);
                return `${win.toFixed(0)}(${draw.toFixed(0)})`;
            });
            console.log(`    ${name}: 평균 ${seconds(list)}, 승률 ${rates.join(' / ')}`);
        }
    }
}

if (require.main === module && isMainThread) main();
else if (isMainThread) module.exports = { load, playRound, RUNNERS, ATTACKERS };
else {
    const game = load(workerData);
    parentPort.on('message', ({ key, runner, attack, from, to }) => {
        const list = [];
        for (let seed = from; seed <= to; seed++) list.push(playRound(game, runner, attack, seed));
        parentPort.postMessage({ key, list });
    });
}
