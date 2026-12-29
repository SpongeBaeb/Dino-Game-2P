/**
 * 새 공격 체험판의 규칙. attack-trial.html에서만 씁니다. 실제 경기와 온라인 서버는 game-rules.js만 쓰므로 바뀌지 않습니다.
 *
 * game-rules.js를 그대로 두고 겉에서 감싸, 공격자의 새 입력 하나와 새 장애물 넷만 더합니다.
 *   조작: 아래 키를 누른 채 위 키 (터치는 오른쪽을 누른 채 왼쪽을 톡). 충전하던 벽은 취소되고 새 공격이 나갑니다.
 *   swoop  익룡 급습    하늘에서 머리 높이로 내려옵니다. 한 번 뛰면 맞고, 숙이면 지나갑니다
 *   bounce 튀는 불덩이  땅에서 통통 튑니다. 높이 떴을 때는 밑으로 지나가고, 낮을 때는 뛰어넘습니다
 *   feint  속임수       진짜와 똑같은 불덩이가 날아오다 코앞에서 꺼집니다. 맞지 않습니다
 *   puddle 독 웅덩이    낮고 긴 웅덩이가 흘러옵니다. 한 번 뛰어서는 못 건너고, 공중에서 한 번 더 뛰면 건넙니다
 *
 * match.special이 'chars'이면 공룡마다 하나씩 씁니다(BY_CHAR). 공룡은 match.chars = { p1, p2 }에서 봅니다.
 *
 * match.special이 'all'이면 한 경기에서 셋을 모두 씁니다.
 *   벽 키를 짧게 누른 채 위 키: 튀는 불덩이   큰 벽이 될 만큼 누른 채 위 키: 익룡 급습
 *   위 키를 꾹 누르기: 방금 쏜 불덩이가 속임수로 바뀌고 스태미나를 돌려받습니다(화면이 'fake'를 보냅니다)
 *
 * 어떤 공격을 쓸지는 match.special에 적습니다. 값이 없으면 game-rules.js와 똑같이 움직입니다.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('../game-rules.js'));
    else root.GameRules = factory(root.GameRules);
})(typeof self !== 'undefined' ? self : this, function (Base) {
    'use strict';

    const R = Base.RULES;
    // afterWall, afterBigWall: 벽을 쏜 뒤 이 공격까지 기다리는 틱.  wallWait, fireWait: 이 공격을 쓴 뒤 벽과 불덩이까지 기다리는 틱
    const SPECIALS = Object.freeze({
        swoop: { name: '익룡 급습', cost: 30, extraSpeed: 2, afterWall: 30 },
        bounce: { name: '튀는 불덩이', cost: 30, extraSpeed: 1, afterWall: 75, wallWait: 40 },
        feint: { name: '속임수', cost: 10, extraSpeed: R.FIRE_EXTRA_SPEED, afterWall: 60 },
        puddle: { name: '독 웅덩이', cost: 45, extraSpeed: 0, afterWall: 60, afterBigWall: 70, wallWait: 130, fireWait: 120 }
    });
    const BY_CHAR = Object.freeze({ mort: 'bounce', doux: 'feint', tard: 'swoop', vita: 'puddle' });
    // 'all'과 'chars'에서만: 벽을 쏜 뒤 불덩이까지 기다리는 틱. 두 키를 바로 이어 누르기만 해도 되던 연속 공격이, 때를 재야 통하게 됩니다
    const TUNE = { fireAfterBig: 30, fireAfterSmall: 30 };
    const FAKE_WITHIN = 24; // 쏜 지 이 틱 안에만 속임수로 바꿀 수 있습니다
    const SWOOP_LOW_X = R.RUNNER_X - 15;       // 여기까지 내려온 뒤, 주자를 지날 때까지 머리 높이로 납니다
    const SWOOP_RISE = 185, SWOOP_CURVE = 75;  // 하늘의 높이와 내려오는 가파르기. 작을수록 코앞에서 확 내려옵니다
    // 튀는 불덩이: 튀는 높이와 폭. 주자의 자리에서 꼭대기(high)이거나 땅에 닿게(low) 폭을 맞춰, 애매한 높이로 오지 않습니다
    const BOUNCE_H = 97, BOUNCE_AT = R.RUNNER_X + (R.BODY - R.FIRE_W) / 2;
    const HIGH = { width: 252, turn: 0 }, LOW = { width: 291.6, turn: .5 };
    const BOUNCES = [HIGH, LOW, LOW, HIGH, LOW, HIGH, HIGH, LOW]; // 쏠 때마다 차례로 바뀝니다
    const PUDDLE_H = 14, PUDDLE_TICKS = 50;    // 웅덩이가 주자의 발밑을 지나는 시간. 한 번 뛰어 떠 있는 시간보다 조금 깁니다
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
        if (o.kind === 'puddle') o.w = Math.min(o.full, R.ATTACKER_X - o.x); // 입에서 흘러나오며 길어집니다
        else if (o.kind !== 'feint') {
            o.y = o.kind === 'swoop' ? swoopY(o.x) : bounceY(o);
            o.vy = o.y - before;
        } else if (o.x - R.RUNNER_X - R.BODY < speed * FIZZLE_TICKS_AWAY) o.fizzled = 1;
    }

    /** 벽 바로 다음의 공격을 늦추는 모드인지 */
    const mixes = match => match.special === 'all' || match.special === 'chars';

    /** 지금 벽 키를 누른 채 위 키를 누르면 나갈 공격 */
    function kindNow(match) {
        if (match.special === 'chars') return BY_CHAR[match.chars[Base.attackerId(match)]];
        if (match.special !== 'all') return match.special;
        const a = match.attacker;
        return a.charging && a.chargeTicks >= R.BIG_WALL_CHARGE_TICKS ? 'swoop' : 'bounce';
    }

    function spawnSpecial(match, kind) {
        const a = match.attacker, x = R.ATTACKER_X - R.FIRE_W;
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
        const { wallWait = 0, fireWait = 0 } = SPECIALS[kind];
        if (mixes(match)) {
            a.wallCooldown = Math.max(a.wallCooldown, wallWait);
            a.fireCooldown = Math.max(a.fireCooldown, fireWait);
        }
        if (kind === 'puddle') Object.assign(o, { x: R.ATTACKER_X - 1, y: R.GROUND_Y, w: 1, h: PUDDLE_H, full: Math.round(Base.speed(match) * PUDDLE_TICKS) - R.BODY });
        match.obstacles.push(o);
    }

    /** 벽을 쏜 뒤 afterWall틱 동안은 새 공격을 쓸 수 없습니다. 벽을 뛰어넘고 내려오는 자리를 노리는 연속 공격이 너무 세지지 않게 합니다 */
    function canSpecial(match, kind = kindNow(match)) {
        const { cost, afterWall, afterBigWall = afterWall } = SPECIALS[kind];
        return match.attacker.fireCooldown <= 0 && match.attacker.stamina >= cost && match.roundTick >= (match.wallAt || 0) + (match.wallBig ? afterBigWall : afterWall);
    }

    /** 방금 쏜 불덩이를 속임수로 바꿉니다. 겉모습과 속도는 그대로입니다 */
    function fake(match) {
        const shot = match.obstacles[match.obstacles.length - 1] && match.obstacles.reduce((a, b) => a.id > b.id ? a : b);
        if (!shot || shot.type !== 'bullet' || shot.kind || shot.passed) return false;
        if ((R.ATTACKER_X - shot.w - shot.x) / obstacleSpeed(match, shot) > FAKE_WITHIN) return false;
        shot.kind = 'feint';
        shot.vy = 0;
        match.attacker.stamina = Math.min(R.MAX_STAMINA, match.attacker.stamina + R.FIRE_COST - SPECIALS.feint.cost);
        return true;
    }

    function input(match, player, action) {
        if (action === 'fake') return match.special === 'all' && match.phase === 'playing' && Base.roleOf(match, player) === 'attacker' && fake(match);
        const special = match.special && match.phase === 'playing' && action === 'up'
            && match.held[player] && Base.roleOf(match, player) === 'attacker';
        if (!special) return Base.input(match, player, action);
        const kind = kindNow(match);
        if (!canSpecial(match, kind)) {
            match.earlySpecial = R.EARLY_PRESS_TICKS;
            match.earlyKind = kind;
            return false;
        }
        spawnSpecial(match, kind);
        return true;
    }

    function step(match, options) {
        if (!match.special || match.phase !== 'playing') {
            match.wallAt = -999;
            match.wallBig = false;
            match.lastWall = 0;
            return Base.step(match, options);
        }
        const judge = !options || options.judge !== false;
        const specials = match.obstacles.filter(o => o.kind);
        match.obstacles = match.obstacles.filter(o => !o.kind);
        Base.step(match, options);

        const wall = match.obstacles.find(o => o.type === 'wall' && o.id > (match.lastWall || 0));
        if (wall) { // 방금 나온 벽
            if (mixes(match)) {
                const a = match.attacker;
                a.fireCooldown = Math.max(a.fireCooldown, wall.h > R.SMALL_WALL_H ? TUNE.fireAfterBig : TUNE.fireAfterSmall);
            }
            match.lastWall = match.nextObstacleId - 1;
            match.wallAt = match.roundTick;
            match.wallBig = wall.h > R.SMALL_WALL_H;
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
        match.obstacles = match.obstacles.concat(specials.filter(o => o.x + o.w > -100 && !(o.fizzled > FIZZLE_SHOW_TICKS)));
        if (judge && hit && (match.phase === 'playing' || match.endReason === 'time')) {
            match.phase = 'roundOver';
            match.phaseTick = 0;
            match.endReason = 'hit';
            match.attacker.charging = false;
        }
        if (match.phase === 'playing' && match.earlySpecial > 0) {
            if (canSpecial(match, match.earlyKind)) spawnSpecial(match, match.earlyKind);
            else match.earlySpecial--;
        } else match.earlySpecial = 0;
        return match;
    }

    return { ...Base, input, step, obstacleSpeed, moveSpecial, SPECIALS, BY_CHAR, TUNE, canSpecial, kindNow };
});
