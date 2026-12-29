/**
 * 도망자 새 동작 체험판의 규칙. runner-trial.html에서만 씁니다. 실제 경기와 온라인 서버는 바뀌지 않습니다.
 *
 * attack-trial-rules.js(공룡마다 다른 특수 공격)를 겉에서 감싸 주자의 동작 하나를 더합니다. 어떤 동작인지는 match.runnerMove에 적습니다.
 *   kick   발차기  날아오는 공격을 걷어차 되돌립니다. 되돌아간 공격에 맞은 공격자는 스태미나를 잃고 잠깐 어지럽습니다
 *                  깨지는 얼음은 깨진 뒤에 땅을 쓸고 오는 조각을 찹니다. 깨지기 전에 차면 헛칩니다
 *   butt   박치기  벽을 땅에 선 채로 부숩니다. 불덩이에는 그대로 맞습니다
 *   glide  활공    2단 점프 뒤에 천천히 내려와 내려앉을 때를 고릅니다
 *   mist   독 안개  아주 잠깐 안개로 흩어져 무엇이든 통과합니다. 긴 웅덩이는 다 건너지 못합니다
 *
 * match.runnerMove가 'chars'이면 공룡마다 하나씩 씁니다(MOVE_BY_CHAR).
 *
 * 조작은 지금 있는 두 버튼(up, down, release)뿐이라 휴대폰과 온라인의 입력 방식도 그대로입니다.
 *   kick, butt, mist  숙이는 키를 누른 채 점프 키 (공격자의 특수 공격과 같은 손동작)
 *   glide       공중에서 점프 키를 한 번 더. 숙이는 키를 누르면 바로 내려옵니다
 * 가장 먼저 닿을 것이 그 동작으로 막을 수 없는 공격이면 지금처럼 그냥 뜁니다.
 * 상태는 모두 match 안의 숫자와 문자열이라 JSON으로 복사해도 이어집니다. runnerMove가 없으면 원래와 똑같습니다.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./attack-trial-rules.js'));
    else root.GameRules = factory(root.GameRules);
})(typeof self !== 'undefined' ? self : this, function (Base) {
    'use strict';

    const R = Base.RULES;
    // active: 막아 내는 틱   land: 활공으로 내려앉은 뒤 못 움직이는 틱   miss, done: 헛쳤을 때와 해냈을 때 그 뒤로 못 움직이는 틱   wait: 다시 쓸 수 있을 때까지의 틱
    const MOVES = Object.freeze({
        kick: { name: '발차기', active: 9, miss: 22, done: 5, wait: 300 },
        butt: { name: '박치기', active: 11, miss: 22, done: 4, wait: 180 },
        glide: { name: '활공', active: 24, miss: 0, done: 0, land: 24, wait: 600 },
        mist: { name: '독 안개', active: 16, miss: 22, done: 0, wait: 600 }
    });
    const MOVE_BY_CHAR = Object.freeze({ mort: 'butt', doux: 'kick', tard: 'glide', vita: 'mist' });
    const REACH = 24, REACH_UP = 14;            // 몸 앞과 위로 발이나 머리가 닿는 거리
    const REACH_SWOOP = 60;                     // 익룡은 코앞에서 가파르게 내려오므로 더 높이까지 걷어찹니다
    const RETURN_SPEED = 16, STEAL = 30, DIZZY_TICKS = 50;
    const GLIDE_FALL = 3, GLIDE_MIN_Y = R.GROUND_Y + 30; // 땅에 가까우면 활공 대신 '조금 일찍 누른 점프'로 봅니다
    const AIR_BUTT_TICKS = 12;                  // 공중 박치기는 벽이 닿기 몇 틱 전부터 되는지
    const LOOK_AHEAD = 45;                      // 몇 틱 안에 닿을 것까지 보고 동작할지 뛸지 정하는지
    const SHOW_TICKS = 40;                      // 부서진 벽을 보여 주는 틱

    const clear = () => ({ act: null, moveWait: 0, returned: null, broken: null, dizzy: 0 });
    function createMatch(...args) { return Object.assign(Base.createMatch(...args), clear()); }

    /** 지금 도망자가 쓰는 동작 */
    const moveKind = match => match.runnerMove === 'chars' ? MOVE_BY_CHAR[match.chars[Base.runnerId(match)]] : match.runnerMove;

    const canStop = (kind, o) => kind === 'mist' ? o.kind !== 'puddle' : kind === 'butt' ? o.type === 'wall' : o.type === 'bullet' && o.kind !== 'puddle';

    /** 장애물이 주자에게 닿을 때까지의 틱. 깨진 얼음은 땅에 떨어질 때까지 멈춰 있는 시간도 셉니다 */
    function ticksAway(match, o) {
        const speed = Base.obstacleSpeed(match, o), copy = { ...o };
        let still = 0;
        while (copy.hanging && still < LOOK_AHEAD) { Base.moveSpecial(copy, speed); if (copy.x === o.x) still++; }
        return still + (o.x - R.RUNNER_X - R.BODY) / speed;
    }

    /** 가장 먼저 주자에게 닿을 장애물 */
    function nearest(match) {
        let best = null, soonest = LOOK_AHEAD;
        for (const o of match.obstacles) {
            if (o.x + o.w < R.RUNNER_X) continue;
            const ticks = ticksAway(match, o);
            if (ticks < soonest) { soonest = ticks; best = o; }
        }
        return best;
    }

    /** 지금 점프 키를 누르면 새 동작이 나가는지. 숙이는 키를 누르고 있는지는 held로 받습니다 */
    function canMove(match, held) {
        const kind = moveKind(match), r = match.runner;
        if (!kind || match.phase !== 'playing' || match.act || match.moveWait > 0) return false;
        if (kind === 'glide') return r.jumps >= R.MAX_JUMPS && r.y > GLIDE_MIN_Y;
        if (!held) return false;
        const first = nearest(match), flying = r.y > R.GROUND_Y || r.vy !== 0;
        // 박치기만 공중에서도 됩니다. 벽이 코앞일 때만이라, 빨리 내려오다 다시 뛰는 움직임은 그대로 할 수 있습니다
        if (flying) return kind === 'butt' && Boolean(first) && canStop(kind, first) && ticksAway(match, first) < AIR_BUTT_TICKS;
        return !first || canStop(kind, first);
    }

    const busy = match => Boolean(match.act && (match.act.kind !== 'glide' || match.act.landed));

    function input(match, player, action) {
        if (!match.runnerMove || match.phase !== 'playing' || (player !== 'p1' && player !== 'p2')) return Base.input(match, player, action);
        if (Base.roleOf(match, player) === 'attacker') {
            if (match.dizzy <= 0) return Base.input(match, player, action);
            if (action !== 'up') match.held[player] = match.attacker.wallWaiting = action === 'down'; // 어지러운 동안은 누른 것만 기억합니다
            return false;
        }
        if (busy(match)) { // 동작이 끝날 때까지는 못 뛰고 못 숙입니다
            if (action === 'up') match.act.early = R.EARLY_PRESS_TICKS;
            else match.held[player] = action === 'down';
            return false;
        }
        if (action === 'up' && canMove(match, match.held[player])) {
            const kind = moveKind(match);
            match.act = { kind, t: 0, done: 0, early: 0 };
            match.moveWait = MOVES[kind].wait;
            match.runner.earlyJump = 0;
            if (kind !== 'glide') match.runner.sliding = false;
            return true;
        }
        if (action === 'down' && match.act) match.act = null; // 활공을 접고 떨어집니다
        return Base.input(match, player, action);
    }

    /** 이번 틱에 발이나 머리에 닿을 장애물을 막아 냅니다. 몸에 닿기 전에 봅니다 */
    function strike(match) {
        const r = match.runner, { kind } = match.act;
        for (const o of match.obstacles) {
            if (!canStop(kind, o)) continue;
            const next = { ...o }, speed = Base.obstacleSpeed(match, o);
            if (o.kind) Base.moveSpecial(next, speed); else next.x -= speed;
            const reach = { x: r.x, y: r.y, w: R.BODY + REACH, h: R.BODY + (o.kind === 'swoop' ? REACH_SWOOP : REACH_UP) };
            if (!Base.overlaps(reach, next)) continue;
            match.obstacles = match.obstacles.filter(other => other !== o);
            match.dodged++;
            match.act.done = match.act.t;
            match.act.high = next.y + next.h / 2 - r.y; // 맞힌 높이. 번쩍임을 그 자리에 그립니다
            if (kind === 'kick') match.returned = { x: next.x, y: next.y, w: o.w, h: o.h, kind: o.kind || '', id: o.id, t: 0 };
            else match.broken = { x: next.x, y: o.y, w: o.w, h: o.h, t: 0 };
            return;
        }
    }

    function stepAct(match) {
        const act = match.act, move = MOVES[act.kind], r = match.runner;
        act.t++;
        if (act.kind === 'glide') {
            if (act.landed) { // 잎을 접느라 잠깐 못 움직입니다. 숙이는 키로 먼저 내려오면 이 틈이 없습니다
                if (act.t >= act.landed + move.land) return finish(match);
                if (act.early > 0) act.early--;
            } else if (act.t <= move.active) r.vy = Math.max(r.vy, Base.numbersOf(r).GRAVITY - GLIDE_FALL);
            return;
        }
        if (act.kind !== 'mist' && !act.done && act.t <= move.active) strike(match);
        if (act.t < (act.done ? act.done + move.done : move.active + move.miss)) {
            if (act.early > 0) act.early--;
            return;
        }
        finish(match);
    }

    function finish(match) {
        const { early } = match.act, player = Base.runnerId(match);
        match.act = null;
        match.runner.sliding = match.held[player];
        if (early > 0) Base.input(match, player, 'up');
    }

    function stepReturned(match) {
        const back = match.returned, a = match.attacker;
        back.t++;
        back.x += RETURN_SPEED;
        back.y += (a.y + 10 - back.y) * .06;
        if (back.x + back.w < a.x) return;
        match.returned = null;
        match.dizzy = DIZZY_TICKS;
        a.stamina = Math.max(0, a.stamina - STEAL);
        a.charging = a.released = false;
        a.chargeTicks = a.earlyFire = a.recoil = 0;
        a.fireCooldown = Math.max(a.fireCooldown, DIZZY_TICKS);
        a.wallCooldown = Math.max(a.wallCooldown, DIZZY_TICKS);
        match.earlySpecial = 0;
    }

    function step(match, options) {
        if (!match.runnerMove) return Base.step(match, options);
        if (match.phase !== 'playing') {
            if (match.phase === 'countdown') Object.assign(match, clear());
            return Base.step(match, options);
        }
        if (match.moveWait > 0) match.moveWait--;
        if (match.dizzy > 0) match.dizzy--;
        if (match.broken && ++match.broken.t > SHOW_TICKS) match.broken = null;
        if (match.returned) stepReturned(match);
        if (match.act) stepAct(match);
        // 안개가 된 동안은 어디에도 없는 것으로 두고 판정합니다
        const gone = match.act && match.act.kind === 'mist' && match.act.t <= MOVES.mist.active, { runner } = match, { x } = runner;
        if (gone) runner.x = -1000;
        Base.step(match, options);
        runner.x = x;
        if (match.act && match.act.kind === 'glide' && !match.act.landed && match.runner.y <= R.GROUND_Y) match.act.landed = match.act.t;
        return match;
    }

    return { ...Base, createMatch, input, step, MOVES, MOVE_BY_CHAR, moveKind, GLIDE_FALL, canMove, canStop, ticksAway, DIZZY_TICKS, SHOW_TICKS };
});
