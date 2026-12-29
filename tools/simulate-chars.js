/**
 * 공룡 넷의 세기 비교. 특수 공격과 도망자 동작을 함께 셉니다. 실행: node tools/simulate-chars.js [판 수] [normal|hard|easy]
 * 표: 줄의 공룡이 도망가고 칸의 공룡이 공격할 때 버틴 시간. 점수 = 도망칠 때 버틴 평균 - 공격할 때 상대가 버틴 평균 (0에 가까울수록 고르다)
 */
'use strict';
const G = require('../js/trial/runner-trial-rules.js');
const RunnerAI = require('../js/trial/runner-trial-ai.js');
const SingleAI = require('../js/single-ai.js');
const { random, hand, STRATEGIES } = require('./simulate-attacks.js');

/** 공격자의 작전마다 games판씩 해 평균 버틴 초 */
function duel(runnerChar, attackerChar, games, level = 'normal', move = 'chars', plans = ['모두 섞기', '새 공격+작은 벽', '큰 벽+새 공격', '새 공격+불덩이', '큰 벽+불덩이', '기존 공격 섞기']) {
    const makes = STRATEGIES(attackerChar);
    return plans.map(plan => {
        let ticks = 0;
        for (let i = 0; i < games; i++) {
            const m = G.createMatch();
            Object.assign(m, { special: 'chars', chars: { p1: runnerChar, p2: attackerChar }, runnerMove: move });
            while (m.phase !== 'playing') G.step(m);
            const runner = RunnerAI.createRunner(SingleAI.LEVELS[level], random(i * 13 + 5)), think = hand(makes[plan](random(i * 7 + 1)));
            while (m.phase === 'playing') {
                for (const a of think(m)) G.input(m, 'p2', a);
                for (const a of runner(m)) G.input(m, 'p1', a);
                G.step(m);
            }
            ticks += m.roundTick;
        }
        return ticks / games / 60;
    });
}
/** 공격자 둘씩 짝지은 표를 프로세스 여럿으로 나눠 셉니다 */
async function main() {
    const { execFile } = require('node:child_process');
    const [games = '40', level = 'normal', runner, attacker, move] = process.argv.slice(2), chars = Object.keys(G.BY_CHAR);
    if (attacker) return console.log(JSON.stringify(duel(runner, attacker, Number(games), level, move === 'none' ? null : move)));
    const ask = (...args) => new Promise((done, fail) => execFile(process.execPath, [__filename, games, level, ...args], (error, out) => error ? fail(error) : done(JSON.parse(out))));
    const mean = l => l.reduce((a, b) => a + b, 0) / l.length;
    // 동작이 없으면 도망자가 누구든 같으므로 한 줄만 셉니다
    const [none, ...rows] = await Promise.all([['mort', 'none'], ...chars.map(c => [c, 'chars'])].map(([r, move]) => Promise.all(chars.map(a => ask(r, a, move)))));
    for (const [what, pick] of [['모두 섞기', l => l[0]], ['여섯 작전 평균', mean]]) {
        console.log(`\n== ${what} (칸: ${chars.join(', ')}의 공격)`);
        const line = (name, list, more = '') => console.log(name.padEnd(9), list.map(v => pick(v).toFixed(1).padStart(5)).join(' '), more);
        line('동작 없이', none);
        chars.forEach((c, i) => line(`${c} ${G.MOVES[G.MOVE_BY_CHAR[c]].name}`, rows[i], `점수 ${(mean(rows[i].map(pick)) - mean(rows.map(row => pick(row[i])))).toFixed(1)}`));
    }
}
if (require.main === module) main();
module.exports = { duel };
