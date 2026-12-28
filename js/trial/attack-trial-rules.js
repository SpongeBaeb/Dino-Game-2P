/**
 * 새 공격 체험판의 규칙. attack-trial.html에서만 씁니다. 실제 경기와 온라인 서버는 game-rules.js만 쓰므로 바뀌지 않습니다.
 *
 * game-rules.js를 그대로 두고 겉에서 감싸, 공격자의 새 입력 하나와 새 장애물 셋만 더합니다.
 *   조작: 아래 키를 누른 채 위 키 (터치는 오른쪽을 누른 채 왼쪽을 톡). 충전하던 벽은 취소되고 새 공격이 나갑니다.
 *   swoop  익룡 급습    하늘에서 머리 높이로 내려옵니다. 한 번 뛰면 맞고, 숙이면 지나갑니다
 *   bounce 튀는 불덩이  땅에서 통통 튑니다. 높이 떴을 때는 밑으로 지나가고, 낮을 때는 뛰어넘습니다
 *   feint  속임수       진짜와 똑같은 불덩이가 날아오다 코앞에서 꺼집니다. 맞지 않습니다
 *
 * 어떤 공격을 쓸지는 match.special에 적습니다. 값이 없으면 game-rules.js와 똑같이 움직입니다.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('../game-rules.js'));
    else root.GameRules = factory(root.GameRules);
})(typeof self !== 'undefined' ? self : this, function (Base) {
    'use strict';

    const R = Base.RULES;
    const SPECIALS = Object.freeze({
        swoop: { name: '익룡 급습', cost: 30, extraSpeed: 2, afterWall: 0 },
        bounce: { name: '튀는 불덩이', cost: 30, extraSpeed: 1, afterWall: 45 },
        feint: { name: '속임수', cost: 10, extraSpeed: R.FIRE_EXTRA_SPEED, afterWall: 60 }
    });
    const SWOOP_LOW_X = R.RUNNER_X - 15;       // 여기까지 내려온 뒤, 주자를 지날 때까지 머리 높이로 납니다
    const SWOOP_RISE = 185, SWOOP_CURVE = 75;  // 하늘의 높이와 내려오는 가파르기. 작을수록 코앞에서 확 내려옵니다
    // 튀는 불덩이: 튀는 높이와 폭. 주자의 자리에서 꼭대기(high)이거나 땅에 닿게(low) 폭을 맞춰, 애매한 높이로 오지 않습니다
    const BOUNCE_H = 97, BOUNCE_AT = R.RUNNER_X + (R.BODY - R.FIRE_W) / 2;
    const HIGH = { width: 252, turn: 0 }, LOW = { width: 291.6, turn: .5 };
    const BOUNCES = [HIGH, LOW, LOW, HIGH, LOW, HIGH, HIGH, LOW]; // 쏠 때마다 차례로 바뀝니다
    const FIZZLE_TICKS_AWAY = 13;              // 주자에게 닿기 몇 틱 전에 속임수가 꺼지는지
    const FIZZLE_SHOW_TICKS = 20;

    function swoopY(x) {
        const ahead = x - SWOOP_LOW_X, behind = R.RUNNER_X - R.FIRE_W - x;
        return R.FIRE_Y + (ahead > 0 ? SWOOP_RISE * (1 - Math.exp(-ahead / SWOOP_CURVE)) : Math.max(0, behind) * 1.2);
    }

    function bounceY(o) {
        const { width, turn } = BOUNCES[o.id % BOUNCES.length];
        const p = (o.x - BOUNCE_AT) / width + turn, away = (p - Math.round(p)) * 2; // 꼭대기 0, 땅 ±1
        return R.GROUND_Y + BOUNCE_H * (1 - away * away);
    }

    function obstacleSpeed(match, o) {
        if (o.fizzled) return 0;
        return o.kind ? Base.speed(match) + SPECIALS[o.kind].extraSpeed : Base.obstacleSpeed(match, o);
    }

    /** 새 장애물을 한 틱 움직입니다. 가상 플레이어가 앞날을 내다볼 때도 씁니다 */
    function moveSpecial(o, speed) {
        const before = o.y;
        if (o.fizzled) { o.fizzled++; return; }
        o.x -= speed;
        if (o.kind !== 'feint') {
            o.y = o.kind === 'swoop' ? swoopY(o.x) : bounceY(o);
            o.vy = o.y - before;
        } else if (o.x - R.RUNNER_X - R.BODY < speed * FIZZLE_TICKS_AWAY) o.fizzled = 1;
    }

    function spawnSpecial(match) {
        const a = match.attacker, kind = match.special, x = R.ATTACKER_X - R.FIRE_W;
        a.stamina -= SPECIALS[kind].cost;
        a.fireCooldown = Base.cooldownTicks(match);
        a.idleTicks = 0;
        a.vy = R.RECOIL_JUMP_SPEED;
        if (kind !== 'swoop') a.recoil = R.RECOIL_TICKS; // 입에서 불꽃이 나오는 동작
        a.charging = a.released = a.wallWaiting = false;
        a.chargeTicks = 0;
        a.earlyFire = 0;
        match.earlySpecial = 0;
        const o = { id: match.nextObstacleId++, type: 'bullet', kind, x, y: R.FIRE_Y, w: R.FIRE_W, h: R.FIRE_H, vy: 0, passed: false };
        if (kind === 'swoop') o.y = swoopY(x);
        if (kind === 'bounce') o.y = bounceY(o);
        match.obstacles.push(o);
    }

    /** 벽을 쏜 뒤 afterWall틱 동안은 새 공격을 쓸 수 없습니다. 벽을 뛰어넘고 내려오는 자리를 노리는 연속 공격이 너무 세지지 않게 합니다 */
    function canSpecial(match) {
        const { cost, afterWall } = SPECIALS[match.special];
        return match.attacker.fireCooldown <= 0 && match.attacker.stamina >= cost && match.roundTick >= (match.wallAt || 0) + afterWall;
    }

    function input(match, player, action) {
        const special = match.special && match.phase === 'playing' && action === 'up'
            && match.held[player] && Base.roleOf(match, player) === 'attacker';
        if (!special) return Base.input(match, player, action);
        if (!canSpecial(match)) {
            match.earlySpecial = R.EARLY_PRESS_TICKS;
            return false;
        }
        spawnSpecial(match);
        return true;
    }

    function step(match, options) {
        if (!match.special || match.phase !== 'playing') {
            match.wallAt = -999;
            match.lastWall = 0;
            return Base.step(match, options);
        }
        const judge = !options || options.judge !== false;
        const specials = match.obstacles.filter(o => o.kind);
        match.obstacles = match.obstacles.filter(o => !o.kind);
        Base.step(match, options);

        if (match.obstacles.some(o => o.type === 'wall' && o.id > (match.lastWall || 0))) { // 방금 나온 벽
            match.lastWall = match.nextObstacleId - 1;
            match.wallAt = match.roundTick;
        }
        const box = Base.runnerBox(match);
        let hit = false;
        for (const o of specials) {
            moveSpecial(o, obstacleSpeed(match, o));
            if (o.kind !== 'feint' && Base.overlaps(box, o)) hit = true;
            else if (o.kind !== 'feint' && !o.passed && o.x + o.w < box.x) {
                o.passed = true;
                match.dodged++;
            }
        }
        match.obstacles = match.obstacles.concat(specials.filter(o => o.x > -100 && !(o.fizzled > FIZZLE_SHOW_TICKS)));
        if (judge && hit && (match.phase === 'playing' || match.endReason === 'time')) {
            match.phase = 'roundOver';
            match.phaseTick = 0;
            match.endReason = 'hit';
            match.attacker.charging = false;
        }
        if (match.phase === 'playing' && match.earlySpecial > 0) {
            if (canSpecial(match)) spawnSpecial(match);
            else match.earlySpecial--;
        } else match.earlySpecial = 0;
        return match;
    }

    return { ...Base, input, step, obstacleSpeed, moveSpecial, SPECIALS, canSpecial };
});
