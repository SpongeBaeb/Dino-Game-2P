/**
 * 온라인 경기의 화면 쪽 계산
 *
 * 판정은 서버만 합니다. 이 파일은 서버가 보낸 마지막 장면에서 같은 규칙(GameRules)으로
 * 조금 앞까지 진행해, 내 키가 통신 시간을 기다리지 않고 바로 화면에 나타나게 합니다.
 *
 * 입력에는 "몇 번째 틱에 눌렀는지"를 붙여 보냅니다. 화면이 서버보다 (두 사람 중 느린 쪽의) 통신 왕복 시간만큼 앞서 있으므로
 * 서버는 입력을 제때 받아 같은 틱에 적용하고, 화면과 서버의 결과가 어긋나지 않습니다.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./game-rules.js'));
    else root.NetMatch = factory(root.GameRules);
})(typeof self !== 'undefined' ? self : this, function (GameRules) {
    'use strict';

    const TICK_MS = 1000 / GameRules.RULES.TICKS_PER_SECOND;
    const SAFETY_TICKS = 2;   // 통신이 조금 흔들려도 입력이 제때 도착하도록 두는 여유
    const MAX_LEAD_TICKS = 24; // 이보다 느린 연결에서는 입력이 조금 늦게 반영됩니다
    const MAX_STALL_TICKS = 40; // 서버 소식이 끊기면 여기서 화면을 멈춥니다

    /** send({ action, tick, seq })로 서버에 입력을 보냅니다. */
    function create({ player, send }) {
        let snapshot = null;
        let offsets = [];   // (서버 틱 - 내 시계) 표본. 가장 빨리 도착한 것이 가장 정확합니다
        let rtt = 100;
        let clock = null;   // 지금 화면에 보여 줄 틱
        let clockAt = 0;
        let pending = [];
        let seq = 0;

        function receive(next, now) {
            if (snapshot && next.match.tick < snapshot.match.tick) return;
            snapshot = next;
            offsets.push(next.match.tick - now / TICK_MS);
            if (offsets.length > 60) offsets.shift();
            pending = pending.filter(p => p.seq > next.ack[player]);
        }

        /**
         * 두 사람 중 느린 쪽의 왕복 시간(ms). 서버가 재서 두 사람에게 같은 값을 보냅니다.
         * 둘이 같은 만큼 앞서 그려야 상대의 공격이 두 사람에게 똑같이 일찍 보입니다.
         */
        function setRtt(ms) { rtt = ms; }

        function targetTick(now) {
            const lead = Math.min(MAX_LEAD_TICKS, rtt / TICK_MS + SAFETY_TICKS);
            return now / TICK_MS + Math.max(...offsets) + lead;
        }

        function advance(now) {
            const target = targetTick(now);
            if (clock === null || Math.abs(target - clock) > 30) {
                clock = target;
            } else {
                const elapsed = (now - clockAt) / TICK_MS;
                clock += elapsed;
                // 어긋난 만큼은 눈에 띄지 않게 최대 5%씩 따라잡습니다
                const limit = elapsed * 0.05;
                clock += Math.max(-limit, Math.min(limit, target - clock));
            }
            clockAt = now;
            return Math.min(Math.floor(clock), snapshot.match.tick + MAX_STALL_TICKS);
        }

        function press(action, now) {
            if (!snapshot) return;
            const input = { action, tick: advance(now), seq: ++seq };
            pending.push(input);
            send(input);
        }

        /** 지금 그릴 장면 */
        function view(now) {
            if (!snapshot) return null;
            const until = advance(now);
            const match = GameRules.clone(snapshot.match);
            let i = 0;
            const applyDue = () => {
                while (i < pending.length && pending[i].tick <= match.tick) GameRules.input(match, player, pending[i++].action);
            };
            while (match.tick < until && match.phase !== 'finished') {
                applyDue();
                GameRules.step(match, { judge: false });
            }
            applyDue();
            return match;
        }

        /** view가 돌려준 장면에서 다음 틱까지 지난 비율(0~1). 서버 소식이 끊겨 멈춰 있으면 0 */
        function part() {
            if (!snapshot || clock === null || clock >= snapshot.match.tick + MAX_STALL_TICKS) return 0;
            return clock - Math.floor(clock);
        }

        return { receive, setRtt, press, view, part };
    }

    return { create };
});
