/**
 * 온라인 경기 하나.
 * 규칙은 js/game-rules.js를 그대로 쓰고, 여기서는 입력을 제때 넣고 장면을 보내는 일만 합니다.
 */
const GameRules = require('../../js/game-rules.js');

const ACTIONS = new Set(['up', 'down', 'release']);
const SNAPSHOT_EVERY = 6;      // 입력이 없을 때 장면을 보내는 간격(틱)
const MAX_FUTURE_TICKS = 30;   // 입력을 미리 받아 둘 수 있는 한계
const MAX_WAITING_INPUTS = 40; // 한 사람이 쌓아 둘 수 있는 입력 수

class GameSession {
    /** chars: { p1, p2 } 고른 공룡, onSnapshot({ match, ack }), onFinish(match) */
    constructor({ chars, onSnapshot, onFinish }) {
        this.match = GameRules.createMatch(chars);
        this.waiting = { p1: [], p2: [] };
        this.ack = { p1: 0, p2: 0 };
        this.onSnapshot = onSnapshot;
        this.onFinish = onFinish;
        this.finished = false;
    }

    /** 믿을 수 없는 값이 들어오므로 모양을 모두 확인합니다. */
    input(player, data) {
        const { action, tick, seq } = data || {};
        if (this.finished || !ACTIONS.has(action) || !Number.isInteger(tick) || !Number.isInteger(seq)) return;
        const queue = this.waiting[player];
        const last = queue.length ? queue[queue.length - 1] : { seq: this.ack[player], tick: 0 };
        if (seq <= last.seq || queue.length >= MAX_WAITING_INPUTS) return;
        // 순서가 바뀌지 않도록 앞 입력보다 이르게는 적용하지 않습니다
        const due = Math.max(last.tick, Math.min(tick, this.match.tick + MAX_FUTURE_TICKS));
        queue.push({ action, seq, tick: due });
    }

    tick() {
        if (this.finished) return;
        const match = this.match;
        const phase = match.phase;
        let changed = false;
        for (const player of ['p1', 'p2']) {
            const queue = this.waiting[player];
            while (queue.length && queue[0].tick <= match.tick) {
                const input = queue.shift();
                GameRules.input(match, player, input.action);
                this.ack[player] = input.seq;
                changed = true;
            }
        }
        GameRules.step(match);
        if (changed || match.phase !== phase || match.tick % SNAPSHOT_EVERY === 0) this.sendSnapshot();
        if (match.phase === 'finished') this.finish();
    }

    forfeit(player) {
        if (this.finished) return;
        GameRules.forfeit(this.match, player);
        this.sendSnapshot();
        this.finish();
    }

    sendSnapshot() {
        this.onSnapshot({ match: this.match, ack: this.ack });
    }

    finish() {
        this.finished = true;
        this.onFinish(this.match);
    }
}

module.exports = GameSession;
