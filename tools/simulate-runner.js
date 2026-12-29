/**
 * 도망자 새 동작의 균형 계산. 실행: node tools/simulate-runner.js [공룡|all] [판 수] [normal|learner]
 * 같은 난수의 같은 공격에 새 동작이 없을 때와 있을 때 평균 몇 초를 버티는지 잽니다.
 */
'use strict';
const G = require('../js/trial/runner-trial-rules.js');
const RunnerAI = require('../js/trial/runner-trial-ai.js');
const TrialAI = require('../js/trial/attack-trial-ai.js');
const SingleAI = require('../js/single-ai.js');
const { random, hand, createLearner, STRATEGIES } = require('./simulate-attacks.js');

function survival({ char, move, make, level, games, mind }) {
    let ticks = 0, used = 0, worked = 0;
    for (let i = 0; i < games; i++) {
        const rng = random(i * 7 + 1), match = G.createMatch();
        Object.assign(match, { special: 'chars', chars: { p1: char, p2: char }, runnerMove: move });
        while (match.phase !== 'playing') G.step(match);
        const runner = RunnerAI.createRunner(SingleAI.LEVELS[level], random(i * 13 + 5), mind(SingleAI.LEVELS[level], rng)), think = hand(make(rng));
        let last = null, counted = false;
        while (match.phase === 'playing') {
            for (const action of think(match)) G.input(match, 'p2', action);
            for (const action of runner(match)) G.input(match, 'p1', action);
            G.step(match);
            if (match.act && match.act !== last) { used++; counted = false; }
            if (match.act && match.act.done && !counted) { worked++; counted = true; }
            last = match.act;
        }
        ticks += match.roundTick;
    }
    return { seconds: ticks / games / 60, used: used / games, worked: worked / games };
}

if (require.main === module) {
    const chars = !process.argv[2] || process.argv[2] === 'all' ? Object.keys(G.BY_CHAR) : [process.argv[2]];
    const games = Number(process.argv[3]) || 60, moves = [null, ...Object.keys(G.MOVES)];
    for (const [who, level, mind, n] of [['보통 주자', 'normal', TrialAI.createRunner, games], ['해법을 아는 주자', 'normal', createLearner, Math.min(games, 20)]].filter(([, , mind]) => !process.argv[4] || (process.argv[4] === 'learner') === (mind === createLearner))) for (const char of chars) {
        console.log(`\n== ${who}, 상대 ${char} (${moves.map(m => m ? G.MOVES[m].name : '없이').join(' / ')})`);
        for (const [plan, make] of Object.entries(STRATEGIES(char))) {
            console.log(plan.padEnd(12), moves.map(move => {
                const s = survival({ char, move, make, level, games: n, mind });
                return `${s.seconds.toFixed(1)}초${move ? `(${s.used.toFixed(1)}번)` : ''}`;
            }).join('  '));
        }
    }
}
module.exports = { survival };
