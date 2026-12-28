/**
 * 가짜 플레이어들로 랭크 경기를 많이 돌려 MMR이 어떻게 퍼지는지 봅니다. js/tiers.js의 등급 기준을 정할 때 씁니다.
 *
 *   node tools/simulate-mmr.js
 *
 * 실제 플레이어의 실력 차이(spread)는 아직 모르므로 세 가지로 돌립니다. 실제 기록이 쌓이면 그 분포로 다시 정하세요.
 */
const { nextRatings, PLACEMENT_GAMES } = require('../server/multiplayer/mmr.js');
const { TIERS, tierOf } = require('../js/tiers.js');

const PLAYERS = 1000, SEEDS = 5, START = 1000;

function randomizer(seed) { // mulberry32
    return () => {
        seed = seed + 0x6D2B79F5 | 0;
        let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}

/** typical: 보통 사람이 하는 판 수. 많이 하는 사람은 훨씬 많이 합니다. */
function season(spread, typical, seed) {
    const random = randomizer(seed);
    const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
    const players = Array.from({ length: PLAYERS }, () => ({
        mmr: START, games: 0, skill: normal() * spread, left: Math.round(typical * Math.exp(normal()))
    }));
    let active = players.filter(p => p.left > 0);
    while (active.length > 20) {
        const a = active[Math.floor(random() * active.length)];
        let b = null;
        for (let i = 0; i < 8; i++) { // 그때 줄을 선 여덟 명 가운데 MMR이 가장 가까운 사람
            const c = active[Math.floor(random() * active.length)];
            if (c !== a && (!b || Math.abs(c.mmr - a.mmr) < Math.abs(b.mmr - a.mmr))) b = c;
        }
        if (!b) continue;
        const wins = 1 / (1 + Math.pow(10, (b.skill - a.skill) / 400));
        const score = random() < .02 ? .5 : random() < wins ? 1 : 0;
        [a.mmr, b.mmr] = nextRatings(a, b, score);
        for (const p of [a, b]) { p.games++; p.left--; }
        if (!a.left || !b.left) active = active.filter(p => p.left > 0);
    }
    return players.filter(p => p.games >= PLACEMENT_GAMES).map(p => p.mmr);
}

const LOW_FIRST = [...TIERS].reverse();
const CUTS = [5, 20, 50, 75, 90, 97];
console.log(`실력 차이  보통 판 수   평균   백분위 ${CUTS.join('/')}%   등급별 비율(${LOW_FIRST.map(t => t.ko).join('/')})`);
for (const spread of [150, 250, 350]) for (const typical of [20, 60]) {
    const all = Array.from({ length: SEEDS }, (_, i) => season(spread, typical, i + 1)).flat().sort((x, y) => x - y);
    const mean = Math.round(all.reduce((sum, x) => sum + x, 0) / all.length);
    const share = LOW_FIRST.map(t => (all.filter(x => tierOf(x) === t).length / all.length * 100).toFixed(0) + '%').join('/');
    console.log(`${spread}  ${typical}  ${mean}  ${CUTS.map(p => all[Math.floor(all.length * p / 100)]).join('/')}  ${share}`);
}
