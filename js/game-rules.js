/**
 * DinoJam 공통 게임 규칙
 *
 * 로컬 2인, 싱글, 온라인 서버가 모두 이 파일 하나로 경기를 진행합니다.
 * 화면, 시계, 난수를 쓰지 않으므로 같은 입력을 넣으면 항상 같은 결과가 나옵니다.
 * match는 숫자와 문자열만 담은 객체라 JSON으로 그대로 보내거나 복사할 수 있습니다.
 *
 * 좌표: 주자는 항상 왼쪽(RUNNER_X), 공격자는 항상 오른쪽(ATTACKER_X)에 있는 것으로 계산합니다.
 * 2라운드에는 화면만 좌우로 뒤집습니다(screenX). 그래서 두 라운드의 조건이 똑같습니다.
 * y는 화면 아래에서 위로 잰 높이입니다.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.GameRules = factory();
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const RULES = Object.freeze({
        TICKS_PER_SECOND: 60,
        WORLD_WIDTH: 800,
        GROUND_Y: 40,
        BODY: 32,
        RUNNER_X: 60,
        ATTACKER_X: 708,

        COUNTDOWN_TICKS: 180,
        ROUND_TICKS: 3600,
        ROUND_OVER_TICKS: 150,
        HIT_SHOW_TICKS: 90, // 맞고 끝난 라운드는 맞는 장면을 느리게 보여 주는 만큼 더 깁니다

        // 주자
        GRAVITY: 0.4,
        JUMP_SPEED: 10,
        MAX_JUMPS: 2,
        FAST_FALL_SPEED: -6,
        SLIDE_SHRINK: 6,

        // 라운드가 진행될수록 장애물은 빨라지고 공격 간격은 짧아집니다
        MIN_SPEED: 5,
        MAX_SPEED: 10,
        MAX_COOLDOWN_TICKS: 60,
        MIN_COOLDOWN_TICKS: 12,

        // 공격자: 대기 없이 매 틱 서서히 회복 (초당 36)
        MAX_STAMINA: 100,
        REGEN_PER_TICK: 0.6,
        REGEN_WAIT_TICKS: 0,
        FIRE_COST: 20,
        FIRE_EXTRA_SPEED: 3,
        FIRE_Y: 70,
        FIRE_W: 48,
        FIRE_H: 12,
        RECOIL_JUMP_SPEED: 5,
        RECOIL_TICKS: 20,

        // 벽: 짧게 누르면 작은 벽(점프 한 번), 길게 누르면 큰 벽(2단 점프).
        // 중간 높이는 점프 한 번으로 될 듯 말 듯해서 실력과 상관없이 맞기 때문에 두지 않습니다.
        WALL_W: 20,
        SMALL_WALL_H: 40,
        SMALL_WALL_COST: 30,
        BIG_WALL_H: 140,
        BIG_WALL_COST: 55,
        BIG_WALL_CHARGE_TICKS: 24,

        // 조금 일찍 누른 점프와 파이어볼은 이만큼 기억했다가, 할 수 있게 되는 순간 합니다
        EARLY_PRESS_TICKS: 6,

        // 점수는 버틴 시간만 셉니다. 회피에도 점수를 주면 1라운드에 만점을 넘긴 P1이
        // 2라운드에 공격하지 않기만 해도 이겨서, 먼저 뛰는 쪽이 유리해집니다.
        SURVIVE_POINTS_PER_SECOND: 10
    });

    /** 온라인에서 화면과 서버의 규칙이 같은지 견줍니다. 옛 화면이 장면을 이어 그릴 수 없게 규칙을 바꾸면 올립니다 */
    const VERSION = 3;

    const R = RULES;

    /**
     * 공룡마다 다른 숫자. 적지 않은 것은 RULES와 같습니다.
     * 고칠 때는 tools/simulate-chars.js로 네 공룡의 승률을 다시 재야 합니다.
     */
    const TRAITS = {
        // 용암: 묵직해서 빨리 떨어지고 큰 벽을 금방 세운다. 불덩이는 기력이 더 든다
        mort: { GRAVITY: 0.49, JUMP_SPEED: 10.8, REGEN_PER_TICK: 0.62, BIG_WALL_CHARGE_TICKS: 17, FIRE_COST: 22 },
        // 얼음: 공중에 오래 떠 있고 얼음을 싸게 쏜다. 대신 발차기가 막아 주는 시간이 짧다(MOVES)
        doux: { GRAVITY: 0.37, JUMP_SPEED: 10, FIRE_COST: 17, SMALL_WALL_COST: 29 },
        // 번개: 아래 키로 순식간에 내려오고 기력이 빨리 찬다. 담아 둘 수 있는 기력은 적다
        tard: { JUMP_SPEED: 10.2, FAST_FALL_SPEED: -10, REGEN_PER_TICK: 0.66, MAX_STAMINA: 80, SMALL_WALL_COST: 32, FIRE_COST: 22 },
        // 선인장: 한 번만 뛰어도 큰 벽을 넘을 만큼 높이 뛰고 벽을 싸게 세운다. 독은 기력이 더 든다
        vita: { GRAVITY: 0.41, JUMP_SPEED: 11.1, SMALL_WALL_COST: 28, BIG_WALL_COST: 50, FIRE_COST: 22 }
    };
    /**
     * 공룡마다 하나씩 있는 특수 공격. 벽 키를 누른 채 불덩이 키를 누르면, 충전하던 벽 대신 나갑니다.
     *   bounce 튀는 마그마  땅에서 통통 튑니다. 높이 떴을 때는 밑으로 지나가고, 낮을 때는 뛰어넘습니다
     *   feint  깨지는 얼음  보통 얼음과 똑같이 날아오다 코앞에서 깨지고, 조각이 땅을 쓸고 옵니다. 깨진 뒤에 뛰면 넘습니다
     *   swoop  번개 익룡    하늘에서 머리 높이로 내려옵니다. 숙이면 지나갑니다
     *   puddle 독 웅덩이    낮고 긴 웅덩이가 흘러옵니다. 공중에서 한 번 더 뛰어야 건넙니다
     * afterWall, afterBigWall: 벽을 쏜 뒤 이 공격까지 기다리는 틱.  wallWait, fireWait: 이 공격을 쓴 뒤 벽과 불덩이까지 기다리는 틱
     * 고칠 때는 tools/simulate-attacks.js로 못 피하는 연속 공격이 없는지, tools/simulate-chars.js로 승률을 다시 재야 합니다.
     */
    const SPECIALS = Object.freeze({
        bounce: { cost: 30, extraSpeed: 2, afterWall: 75, afterBigWall: 75, wallWait: 40, fireWait: 0 },
        feint: { cost: 40, extraSpeed: RULES.FIRE_EXTRA_SPEED, afterWall: 80, afterBigWall: 95, wallWait: 70, fireWait: 40 },
        swoop: { cost: 30, extraSpeed: 2.4, afterWall: 30, afterBigWall: 30, wallWait: 0, fireWait: 0 },
        puddle: { cost: 45, extraSpeed: -.5, afterWall: 60, afterBigWall: 70, wallWait: 130, fireWait: 120 }
    });
    const BY_CHAR = Object.freeze({ mort: 'bounce', doux: 'feint', tard: 'swoop', vita: 'puddle' });
    /** 공룡마다 다른 특수 공격의 이름과 피하는 법 */
    const OWN = Object.freeze({
        mort: { name: '튀는 마그마', dodge: '높으면 가만히, 낮으면 점프' },
        doux: { name: '깨지는 얼음', dodge: '기다렸다가, 깨지면 점프' },
        tard: { name: '번개 익룡', dodge: '숙이기' },
        vita: { name: '독 웅덩이', dodge: '뛰고, 공중에서 한 번 더' }
    });
    const FIRE_AFTER_WALL = 30; // 특수 공격이 있는 공룡은 벽을 쏜 뒤 불덩이까지 이만큼 기다립니다. 때를 재야 연속 공격이 통합니다
    const SWOOP_LOW_X = R.RUNNER_X - 15;       // 여기까지 내려온 뒤, 주자를 지날 때까지 머리 높이로 납니다
    const SWOOP_RISE = 185, SWOOP_CURVE = 75;  // 하늘의 높이와 내려오는 가파르기. 작을수록 코앞에서 확 내려옵니다
    // 튀는 불덩이: 튀는 높이와 폭. 주자의 자리에서 꼭대기(high)이거나 땅에 닿게(low) 폭을 맞춰, 애매한 높이로 오지 않습니다
    const BOUNCE_H = 97, BOUNCE_AT = R.RUNNER_X + (R.BODY - R.FIRE_W) / 2;
    const HIGH = { width: 252, turn: 0 }, LOW = { width: 291.6, turn: .5 };
    const BOUNCES = [HIGH, LOW, LOW, HIGH, LOW, HIGH, HIGH, LOW]; // 쏠 때마다 차례로 바뀝니다
    const PUDDLE_H = 14, PUDDLE_TICKS = 52;    // 웅덩이가 주자의 발밑을 지나는 시간. 오래 뜨는 공룡(doux, vita)도 한 번 뛰어서는 거의 못 건넙니다
    const BREAK_TICKS_AWAY = 22;               // 주자에게 닿기 몇 틱 전에 얼음이 깨지는지
    const FALL_TICKS = 16;                      // 깨진 조각이 멈칫했다가 땅으로 떨어지는 시간. 보고 뛸 틈이 되고, 그 뒤 땅을 쓸고 옵니다
    const SHARDS = { w: 44, h: 24 };

    /**
     * 공룡마다 하나씩 있는 도망자의 동작. 숙이는 키를 누른 채 점프 키를 누르면 나갑니다(공격자의 특수 공격과 같은 손동작).
     *   butt  박치기    벽을 부숩니다. 불덩이에는 그대로 맞습니다
     *   kick  발차기    날아오는 공격을 걷어차 되돌립니다. 맞은 공격자는 스태미나를 잃고 잠깐 어지럽습니다. 얼음은 깨진 뒤에 차야 합니다
     *   glide 활공      2단 점프 뒤 공중에서 점프 키를 한 번 더 누르면 천천히 내려옵니다. 숙이는 키를 누르면 바로 내려옵니다
     *   mist  독 안개   아주 잠깐 안개로 흩어져 무엇이든 통과합니다. 긴 웅덩이는 다 건너지 못합니다
     * 가장 먼저 닿을 것이 그 동작으로 막을 수 없는 공격이면 그냥 뜁니다.
     * active: 막아 내는 틱   miss, done: 헛쳤을 때와 해냈을 때 그 뒤로 못 움직이는 틱   land: 활공으로 내려앉은 뒤 못 움직이는 틱   wait: 다시 쓸 때까지의 틱
     * 고칠 때는 tools/simulate-chars.js로 승률을 다시 재야 합니다.
     */
    const MOVES = Object.freeze({
        butt: { active: 11, miss: 22, done: 4, wait: 180 },
        kick: { active: 8, miss: 22, done: 5, wait: 200 },
        glide: { active: 24, land: 24, wait: 600 },
        mist: { active: 12, miss: 22, wait: 600 }
    });
    const MOVE_BY_CHAR = Object.freeze({ mort: 'butt', doux: 'kick', tard: 'glide', vita: 'mist' });
    /** 공룡마다 다른 도망자 동작의 이름과 쓰임 */
    const OWN_MOVE = Object.freeze({
        mort: { name: '박치기', use: '벽 부수기' },
        doux: { name: '발차기', use: '투사체 되돌리기' },
        tard: { name: '활공', use: '2단 점프 뒤 천천히 내려오기' },
        vita: { name: '독 안개', use: '잠깐 모든 공격 통과하기' }
    });
    const REACH = 24, REACH_UP = 14;            // 몸 앞과 위로 발이나 머리가 닿는 거리
    const REACH_SWOOP = 60;                     // 익룡은 코앞에서 가파르게 내려오므로 더 높이까지 걷어찹니다
    const RETURN_SPEED = 16, STEAL = 30, DIZZY_TICKS = 50;
    const GLIDE_FALL = 3, GLIDE_MIN_Y = R.GROUND_Y + 30; // 땅에 가까우면 활공 대신 '조금 일찍 누른 점프'로 봅니다
    const AIR_BUTT_TICKS = 12;                  // 공중 박치기는 벽이 닿기 몇 틱 전부터 되는지
    const LOOK_AHEAD = 45;                      // 몇 틱 안에 닿을 것까지 보고 동작할지 뛸지 정하는지
    const SHOW_TICKS = 40;                      // 부서진 벽을 보여 주는 틱
    const NUMBERS = {};
    for (const char in TRAITS) NUMBERS[char] = Object.freeze({ ...RULES, ...TRAITS[char] });

    /** 주자나 공격자 한 명에게 적용되는 숫자. 공룡을 정하지 않았으면 RULES 그대로입니다. */
    function numbersOf(body) { return NUMBERS[body.char] || R; }

    /** chars: { p1: 'mort', p2: 'doux' }. 없으면 두 사람 모두 기본 숫자로 겨룹니다. */
    function createMatch(chars) {
        const match = {
            chars: { p1: (chars && chars.p1) || null, p2: (chars && chars.p2) || null },
            tick: 0,
            phase: 'countdown', // countdown → playing → roundOver → (2라운드) → finished
            phaseTick: 0,
            round: 1,
            roundTick: 0, // 이번 라운드에서 실제로 플레이한 시간
            scores: { p1: 0, p2: 0 },
            held: { p1: false, p2: false }, // 아래 키를 누르고 있는지
            endReason: null, // 'hit' | 'time' | 'passed'(2라운드 주자가 1라운드 기록을 넘음) | 'forfeit'
            forfeitedBy: null
        };
        resetRound(match);
        return match;
    }

    function resetRound(match) {
        match.dodged = 0;
        match.nextObstacleId = 1;
        match.obstacles = [];
        match.act = null;      // 하고 있는 도망자의 동작 { kind, t, done, early }
        match.moveWait = 0;    // 동작을 다시 쓸 수 있을 때까지 남은 틱
        match.returned = null; // 걷어차여 공격자에게 돌아가는 공격
        match.broken = null;   // 박치기로 부순 벽
        match.dizzy = 0;       // 공격자가 어지러운 틱
        match.runner = { char: match.chars[runnerId(match)], x: R.RUNNER_X, y: R.GROUND_Y, vy: 0, jumps: 0, sliding: false, earlyJump: 0 };
        match.attacker = {
            char: match.chars[attackerId(match)],
            x: R.ATTACKER_X, y: R.GROUND_Y, vy: 0, recoil: 0,
            stamina: numbersOf({ char: match.chars[attackerId(match)] }).MAX_STAMINA,
            idleTicks: R.REGEN_WAIT_TICKS,
            fireCooldown: 0,
            wallCooldown: 0,
            charging: false,
            chargeTicks: 0,
            released: false,
            earlyFire: 0,
            specialCooldown: 0, // 벽을 쏜 뒤 특수 공격까지 남은 틱
            earlySpecial: 0,
            wallWaiting: false // 아직 충전할 수 없을 때 누른 아래 키를 계속 누르고 있는지
        };
    }

    function runnerId(match) { return match.round === 1 ? 'p1' : 'p2'; }
    function attackerId(match) { return match.round === 1 ? 'p2' : 'p1'; }
    function roleOf(match, player) { return runnerId(match) === player ? 'runner' : 'attacker'; }

    function progress(match) {
        return Math.min(1, match.roundTick / R.ROUND_TICKS);
    }
    function speed(match) {
        return R.MIN_SPEED + progress(match) * (R.MAX_SPEED - R.MIN_SPEED);
    }
    function cooldownTicks(match) {
        return Math.round(R.MAX_COOLDOWN_TICKS - progress(match) * (R.MAX_COOLDOWN_TICKS - R.MIN_COOLDOWN_TICKS));
    }
    /** 라운드가 끝난 뒤 다음으로 넘어가기까지의 틱 */
    function roundOverTicks(match) {
        return R.ROUND_OVER_TICKS + (match.endReason === 'hit' ? R.HIT_SHOW_TICKS : 0);
    }
    function secondsLeft(match) {
        return Math.max(0, Math.ceil((R.ROUND_TICKS - match.roundTick) / R.TICKS_PER_SECOND));
    }
    /** 지금 아래 키를 떼면 큰 벽이 나가는지 */
    function bigWallReady(match) {
        const a = match.attacker, N = numbersOf(a);
        return a.charging && a.chargeTicks >= N.BIG_WALL_CHARGE_TICKS && a.stamina >= N.BIG_WALL_COST;
    }

    /**
     * 입력. 모든 플레이어는 버튼이 두 개뿐이고, 역할에 따라 뜻이 달라집니다.
     *   'up'      주자: 점프, 2단 점프        공격자: 파이어볼
     *   'down'    주자: 슬라이드, 빠른 낙하   공격자: 벽 충전 시작
     *   'release' 아래 키를 뗌: 슬라이드 끝 / 벽 발사
     * 바로 반영됐으면 true를 돌려줍니다. 조금 일찍 눌러 기억해 둔 입력은 false입니다.
     */
    function input(match, player, action) {
        if (player !== 'p1' && player !== 'p2') return false;
        if (action === 'down') match.held[player] = true;
        else if (action === 'release') match.held[player] = false;
        if (match.phase !== 'playing') return false;
        return roleOf(match, player) === 'runner'
            ? moveInput(match, player, action)
            : attackerInput(match, action);
    }

    /** 지금 도망자의 동작. 공룡을 정하지 않은 경기에는 없습니다 */
    function moveKind(match) { return MOVE_BY_CHAR[match.runner.char]; }

    function canStop(kind, o) {
        if (o.kind === 'puddle') return false;
        return kind === 'mist' || (kind === 'butt') === (o.type === 'wall');
    }

    /** 장애물이 주자에게 닿을 때까지의 틱. 깨진 얼음이 땅에 떨어질 때까지 멈춰 있는 시간도 셉니다 */
    function ticksAway(match, o) {
        const speed = obstacleSpeed(match, o);
        const still = o.hanging ? FALL_TICKS - o.broken : 0;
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

    /** 지금 점프 키를 누르면 동작이 나가는지. held: 숙이는 키를 누르고 있는지 */
    function canMove(match, held) {
        const kind = moveKind(match), r = match.runner;
        if (!kind || match.phase !== 'playing' || match.act || match.moveWait > 0) return false;
        if (kind === 'glide') return r.jumps >= R.MAX_JUMPS && r.y > GLIDE_MIN_Y;
        if (!held) return false;
        const first = nearest(match);
        // 박치기만 공중에서도 됩니다. 벽이 코앞일 때만이라, 빨리 내려오다 다시 뛰는 움직임은 그대로 할 수 있습니다
        if (r.y > R.GROUND_Y || r.vy !== 0) return kind === 'butt' && Boolean(first) && canStop(kind, first) && ticksAway(match, first) < AIR_BUTT_TICKS;
        return !first || canStop(kind, first);
    }

    /** 동작을 하느라 못 뛰고 못 숙이는지. 활공은 내려앉은 뒤에만 그렇습니다 */
    function busy(match) { return Boolean(match.act) && (match.act.kind !== 'glide' || Boolean(match.act.landed)); }

    function moveInput(match, player, action) {
        if (busy(match)) {
            if (action === 'up') match.act.early = R.EARLY_PRESS_TICKS;
            return false;
        }
        if (action === 'up' && canMove(match, match.held[player])) {
            const kind = moveKind(match);
            match.act = { kind, t: 0, done: 0, early: 0, landed: 0 };
            match.moveWait = MOVES[kind].wait;
            match.runner.earlyJump = 0;
            if (kind !== 'glide') match.runner.sliding = false;
            return true;
        }
        if (action === 'down') match.act = null; // 활공을 접고 떨어집니다
        return runnerInput(match.runner, action);
    }

    /** 이번 틱에 발이나 머리에 닿을 장애물을 막아 냅니다. 몸에 닿기 전에 봅니다 */
    function strike(match) {
        const r = match.runner, { act } = match;
        for (const o of match.obstacles) {
            if (!canStop(act.kind, o)) continue;
            const next = { ...o }, speed = obstacleSpeed(match, o);
            if (o.kind) moveSpecial(next, speed); else next.x -= speed;
            const reach = { x: r.x, y: r.y, w: R.BODY + REACH, h: R.BODY + (o.kind === 'swoop' ? REACH_SWOOP : REACH_UP) };
            if (!overlaps(reach, next)) continue;
            match.obstacles = match.obstacles.filter(other => other !== o);
            match.dodged++;
            act.done = act.t;
            act.high = next.y + next.h / 2 - r.y; // 맞힌 높이. 번쩍임을 그 자리에 그립니다
            if (act.kind === 'kick') match.returned = { x: next.x, y: next.y, w: o.w, h: o.h, kind: o.kind || '', id: o.id, t: 0 };
            else match.broken = { x: next.x, y: o.y, w: o.w, h: o.h, t: 0 };
            return;
        }
    }

    function stepAct(match) {
        const act = match.act, move = MOVES[act.kind], r = match.runner;
        act.t++;
        if (act.early > 0) act.early--;
        if (act.kind === 'glide') {
            if (!act.landed && act.t <= move.active) r.vy = Math.max(r.vy, numbersOf(r).GRAVITY - GLIDE_FALL);
            if (act.landed && act.t >= act.landed + move.land) finishAct(match);
            return;
        }
        if (act.kind !== 'mist' && !act.done && act.t <= move.active) strike(match);
        if (act.t >= (act.done ? act.done + move.done : move.active + move.miss)) finishAct(match);
    }

    function finishAct(match) {
        const { early } = match.act, player = runnerId(match);
        match.act = null;
        match.runner.sliding = match.held[player];
        if (early > 0) moveInput(match, player, 'up');
    }

    /** 걷어찬 공격이 공격자에게 돌아갑니다 */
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
        a.wallWaiting = match.held[attackerId(match)];
        a.chargeTicks = a.earlyFire = a.earlySpecial = a.recoil = 0;
        a.fireCooldown = Math.max(a.fireCooldown, DIZZY_TICKS);
        a.wallCooldown = Math.max(a.wallCooldown, DIZZY_TICKS);
    }

    function runnerInput(runner, action) {
        const N = numbersOf(runner);
        if (action === 'up') {
            if (runner.jumps >= R.MAX_JUMPS) {
                runner.earlyJump = R.EARLY_PRESS_TICKS;
                return false;
            }
            runner.earlyJump = 0;
            runner.vy = N.JUMP_SPEED;
            runner.jumps++;
            return true;
        }
        if (action === 'down') {
            runner.sliding = true;
            runner.earlyJump = 0; // 나중에 누른 키를 따릅니다
            if (runner.y > R.GROUND_Y) runner.vy = N.FAST_FALL_SPEED;
            return true;
        }
        if (action === 'release') {
            runner.sliding = false;
            return true;
        }
        return false;
    }

    function attackerInput(match, action) {
        const a = match.attacker, N = numbersOf(a);
        if (match.dizzy > 0) { // 어지러운 동안은 벽 키를 누르고 있는지만 기억합니다
            if (action !== 'up') a.wallWaiting = action === 'down';
            return false;
        }
        if (action === 'up') return match.held[attackerId(match)] && kindNow(match) ? pressSpecial(match) : pressFire(match);
        if (action === 'down') {
            // 큰 벽을 낼 기력이 없으면 충전하지 않고 기력부터 채웁니다. 그 전에 떼면 작은 벽입니다
            if (a.charging || a.stamina < N.BIG_WALL_COST) {
                a.wallWaiting = true;
                return false;
            }
            startCharge(a);
            return true;
        }
        if (action === 'release') {
            if (a.wallWaiting) {
                a.wallWaiting = false;
                if (a.charging || a.stamina < N.SMALL_WALL_COST) return false;
                startCharge(a);
            }
            if (!a.charging) return false;
            a.released = true; // 쿨다운이 남아 있으면 끝나는 순간 나갑니다
            if (a.wallCooldown <= 0) spawnWall(match);
            return true;
        }
        return false;
    }

    function pressFire(match) {
        const a = match.attacker, N = numbersOf(a);
        if (a.fireCooldown > 0 || a.stamina < N.FIRE_COST) {
            a.earlyFire = R.EARLY_PRESS_TICKS;
            return false;
        }
        a.earlyFire = 0;
        a.stamina -= N.FIRE_COST;
        a.fireCooldown = cooldownTicks(match);
        a.idleTicks = 0;
        a.vy = R.RECOIL_JUMP_SPEED;
        a.recoil = R.RECOIL_TICKS;
        addObstacle(match, 'bullet', R.FIRE_Y, R.FIRE_W, R.FIRE_H);
        return true;
    }

    /** 지금 공격자의 특수 공격. 공룡을 정하지 않은 경기에는 없습니다 */
    function kindNow(match) { return BY_CHAR[match.attacker.char]; }

    function canSpecial(match) {
        const a = match.attacker, kind = kindNow(match);
        return Boolean(kind) && a.fireCooldown <= 0 && a.specialCooldown <= 0 && a.stamina >= SPECIALS[kind].cost;
    }

    function pressSpecial(match) {
        const a = match.attacker;
        if (!canSpecial(match)) {
            a.earlySpecial = R.EARLY_PRESS_TICKS;
            return false;
        }
        const kind = kindNow(match), { cost, wallWait, fireWait } = SPECIALS[kind];
        a.stamina -= cost;
        a.fireCooldown = Math.max(cooldownTicks(match), fireWait);
        a.wallCooldown = Math.max(a.wallCooldown, wallWait);
        a.idleTicks = 0;
        a.vy = R.RECOIL_JUMP_SPEED;
        if (kind !== 'swoop') a.recoil = R.RECOIL_TICKS; // 익룡은 입이 아니라 하늘에서 나옵니다
        a.charging = a.released = a.wallWaiting = false;
        a.chargeTicks = a.earlyFire = a.earlySpecial = 0;
        addObstacle(match, 'bullet', R.FIRE_Y, R.FIRE_W, R.FIRE_H);
        const o = match.obstacles[match.obstacles.length - 1];
        Object.assign(o, { kind, vy: 0 });
        if (kind === 'swoop') o.y = swoopY(o.x);
        if (kind === 'bounce') o.y = bounceY(o);
        if (kind === 'puddle') Object.assign(o, { x: R.ATTACKER_X - 1, y: R.GROUND_Y, w: 1, h: PUDDLE_H, full: Math.round(obstacleSpeed(match, o) * PUDDLE_TICKS) - R.BODY });
        return true;
    }

    function startCharge(a) {
        a.charging = true;
        a.chargeTicks = 0;
        a.released = false;
        a.wallWaiting = false;
    }

    /**
     * 조금 일찍 눌러 기억해 둔 입력을 할 수 있게 됐으면 합니다.
     * 한 틱이 다 끝난 뒤에 하므로, 할 수 있게 된 바로 그 순간에 정확히 누른 것과 똑같습니다.
     * 그래서 새로 가능해지는 공격이나 회피는 없습니다.
     */
    function applyEarlyInputs(match) {
        const { runner, attacker } = match, N = numbersOf(attacker);
        if (runner.earlyJump > 0 && !busy(match)) {
            if (runner.jumps < R.MAX_JUMPS) runnerInput(runner, 'up');
            else runner.earlyJump--;
        }
        if (attacker.earlyFire > 0) {
            if (attacker.fireCooldown <= 0 && attacker.stamina >= N.FIRE_COST) pressFire(match);
            else attacker.earlyFire--;
        }
        if (attacker.earlySpecial > 0) {
            if (canSpecial(match)) pressSpecial(match);
            else attacker.earlySpecial--;
        }
        // 누르고 있는 벽은 큰 벽을 낼 수 있을 때까지 기다립니다. 충전을 시작하면 스태미나가 더 차지 않습니다
        if (attacker.wallWaiting && !attacker.charging && match.dizzy <= 0 && attacker.stamina >= N.BIG_WALL_COST) startCharge(attacker);
    }

    function addObstacle(match, type, y, w, h) {
        match.obstacles.push({
            id: match.nextObstacleId++, type, x: R.ATTACKER_X - w, y, w, h, passed: false
        });
    }

    function spawnWall(match) {
        const a = match.attacker, N = numbersOf(a);
        const big = bigWallReady(match);
        const cost = big ? N.BIG_WALL_COST : N.SMALL_WALL_COST;
        a.charging = false;
        a.released = false;
        a.chargeTicks = 0;
        if (a.stamina < cost) return; // 충전 중에 파이어볼로 스태미나를 다 쓴 경우
        addObstacle(match, 'wall', R.GROUND_Y, R.WALL_W, big ? R.BIG_WALL_H : R.SMALL_WALL_H);
        a.stamina -= cost;
        a.wallCooldown = cooldownTicks(match);
        a.idleTicks = 0;
        const special = SPECIALS[kindNow(match)];
        if (!special) return;
        a.specialCooldown = big ? special.afterBigWall : special.afterWall;
        a.fireCooldown = Math.max(a.fireCooldown, FIRE_AFTER_WALL);
    }

    function obstacleSpeed(match, obstacle) {
        if (obstacle.kind) return speed(match) + SPECIALS[obstacle.kind].extraSpeed;
        return speed(match) + (obstacle.type === 'bullet' ? numbersOf(match.attacker).FIRE_EXTRA_SPEED : 0);
    }

    function swoopY(x) {
        const ahead = x - SWOOP_LOW_X, behind = R.RUNNER_X - R.FIRE_W - x;
        return R.FIRE_Y + (ahead > 0 ? SWOOP_RISE * (1 - Math.exp(-ahead / SWOOP_CURVE)) : Math.max(0, behind) * 1.2);
    }

    function bounceY(o) {
        const { width, turn } = BOUNCES[o.id % BOUNCES.length];
        const p = (o.x - BOUNCE_AT) / width + turn, away = (p - Math.round(p)) * 2; // 꼭대기 0, 땅 ±1
        return R.GROUND_Y + BOUNCE_H * (1 - away * away);
    }

    /** 주자에게 닿을 때 높이 떠 있는 마그마인지 */
    function highBounce(o) { return BOUNCES[o.id % BOUNCES.length] === HIGH; }

    /** 특수 공격(o.kind)을 한 틱 움직입니다. AI가 앞날을 내다볼 때도 씁니다 */
    function moveSpecial(o, speed) {
        const before = o.y;
        if (o.broken) {
            const fallen = Math.min(1, ++o.broken / FALL_TICKS);
            o.y = R.FIRE_Y + (R.GROUND_Y - R.FIRE_Y) * fallen * fallen;
            o.vy = 0;
            o.hanging = o.broken < FALL_TICKS; // 다음 틱에도 제자리인지
            if (o.broken > FALL_TICKS) o.x -= speed;
            return;
        }
        o.x -= speed;
        if (o.kind === 'puddle') o.w = Math.min(o.full, R.ATTACKER_X - o.x); // 입에서 흘러나오며 길어집니다
        else if (o.kind !== 'feint') {
            o.y = o.kind === 'swoop' ? swoopY(o.x) : bounceY(o);
            o.vy = o.y - before;
        } else if (o.x - R.RUNNER_X - R.BODY < speed * BREAK_TICKS_AWAY) Object.assign(o, SHARDS, { broken: 1, brokeAt: o.x, hanging: true });
    }

    function runnerBox(match) {
        const r = match.runner;
        return { x: r.x, y: r.y, w: R.BODY, h: R.BODY - (r.sliding ? R.SLIDE_SHRINK : 0) };
    }

    function overlaps(a, b) {
        return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    }

    function fall(body) {
        if (body.y <= R.GROUND_Y && body.vy === 0) return;
        body.vy -= numbersOf(body).GRAVITY;
        body.y += body.vy;
        if (body.y <= R.GROUND_Y) {
            body.y = R.GROUND_Y;
            body.vy = 0;
            if (body.jumps) body.jumps = 0;
        }
    }

    /** 안개로 흩어져 아무것에도 맞지 않는 순간인지 */
    function misty(match) { return Boolean(match.act) && match.act.kind === 'mist' && match.act.t <= MOVES.mist.active; }

    /**
     * 경기를 1/60초 진행합니다.
     * options.judge === false 이면 충돌과 시간 종료를 판정하지 않습니다.
     * 온라인 화면이 서버보다 앞서 그릴 때 씁니다. 판정은 서버만 합니다.
     */
    function step(match, options) {
        if (match.phase === 'finished') return match;
        const judge = !options || options.judge !== false;
        match.tick++;
        match.phaseTick++;

        if (match.phase === 'countdown') {
            if (match.phaseTick >= R.COUNTDOWN_TICKS) {
                setPhase(match, 'playing');
                match.runner.sliding = match.held[runnerId(match)];
            }
        } else if (match.phase === 'roundOver') {
            if (match.phaseTick >= roundOverTicks(match)) {
                if (match.round === 1) {
                    match.round = 2;
                    match.endReason = null;
                    match.roundTick = 0;
                    resetRound(match);
                    setPhase(match, 'countdown');
                } else {
                    setPhase(match, 'finished');
                }
            }
        } else {
            stepPlaying(match, judge);
        }
        return match;
    }

    function stepPlaying(match, judge) {
        const a = match.attacker;
        match.roundTick++;

        if (a.fireCooldown > 0) a.fireCooldown--;
        if (a.wallCooldown > 0) a.wallCooldown--;
        if (a.specialCooldown > 0) a.specialCooldown--;
        if (a.recoil > 0) a.recoil--;

        if (a.charging) {
            if (!a.released) a.chargeTicks++;
            if (a.released && a.wallCooldown <= 0) spawnWall(match);
        } else if (a.idleTicks < R.REGEN_WAIT_TICKS) {
            a.idleTicks++;
        } else {
            const N = numbersOf(a);
            a.stamina = Math.min(N.MAX_STAMINA, a.stamina + N.REGEN_PER_TICK);
        }

        if (match.moveWait > 0) match.moveWait--;
        if (match.dizzy > 0) match.dizzy--;
        if (match.broken && ++match.broken.t > SHOW_TICKS) match.broken = null;
        if (match.returned) stepReturned(match);
        if (match.act) stepAct(match);

        fall(match.runner);
        fall(a);
        const { act, runner } = match;
        if (act && act.kind === 'glide' && !act.landed && runner.y <= R.GROUND_Y) {
            act.landed = act.t;
            act.early = runner.earlyJump; // 내려앉기 직전에 누른 점프는 잎을 다 접은 뒤로 미룹니다
            runner.earlyJump = 0;
        }

        const box = runnerBox(match), gone = misty(match);
        let hit = false;
        for (const o of match.obstacles) {
            if (o.kind) moveSpecial(o, obstacleSpeed(match, o));
            else o.x -= obstacleSpeed(match, o);
            if (o.broken === 1) o.id = match.nextObstacleId++; // 깨진 조각은 새 장애물입니다. AI도 다시 알아차려야 합니다
            if (overlaps(box, o)) hit = hit || !gone;
            else if (!o.passed && o.x + o.w < box.x) {
                o.passed = true;
                match.dodged++;
            }
        }
        match.obstacles = match.obstacles.filter(o => o.x + (o.kind === 'puddle' ? o.w : 0) > -100);
        match.scores[runnerId(match)] =
            Math.floor(match.roundTick * R.SURVIVE_POINTS_PER_SECOND / R.TICKS_PER_SECOND);

        if (judge) {
            // 2라운드 주자가 1라운드 기록을 넘으면 승부가 뒤집힐 수 없으므로 바로 끝냅니다
            if (match.round === 2 && match.scores.p2 > match.scores.p1) return endRound(match, 'passed');
            if (hit) return endRound(match, 'hit');
            if (match.roundTick >= R.ROUND_TICKS) return endRound(match, 'time');
        }
        applyEarlyInputs(match);
    }

    function setPhase(match, phase) {
        match.phase = phase;
        match.phaseTick = 0;
    }

    function endRound(match, reason) {
        match.endReason = reason;
        match.attacker.charging = false;
        setPhase(match, 'roundOver');
    }

    /** 한쪽이 나갔을 때 경기를 바로 끝냅니다. 나간 쪽이 집니다. 두 라운드가 다 끝난 뒤의 장면에서 나가면 이미 정해진 결과대로 끝냅니다. */
    function forfeit(match, player) {
        if (match.phase === 'finished') return;
        if (match.round === 2 && match.phase === 'roundOver') return setPhase(match, 'finished');
        match.forfeitedBy = player;
        match.endReason = 'forfeit';
        setPhase(match, 'finished');
    }

    /** 'p1' | 'p2' | 'draw', 아직 안 끝났으면 null */
    function winner(match) {
        if (match.phase !== 'finished') return null;
        if (match.forfeitedBy) return match.forfeitedBy === 'p1' ? 'p2' : 'p1';
        const { p1, p2 } = match.scores;
        return p1 === p2 ? 'draw' : p1 > p2 ? 'p1' : 'p2';
    }

    /** 계산용 x(왼쪽 끝)를 화면의 x로 바꿉니다. 2라운드에는 좌우가 뒤집힙니다. */
    function screenX(match, x, w) {
        return match.round === 1 ? x : R.WORLD_WIDTH - x - w;
    }

    function clone(match) {
        return JSON.parse(JSON.stringify(match));
    }

    return {
        RULES, TRAITS, NUMBERS, numbersOf, createMatch, input, step, forfeit, winner, clone,
        runnerId, attackerId, roleOf, speed, obstacleSpeed, cooldownTicks,
        secondsLeft, bigWallReady, runnerInput, fall, runnerBox, overlaps, screenX,
        VERSION, SPECIALS, BY_CHAR, OWN, kindNow, canSpecial, moveSpecial, swoopY, bounceY, highBounce,
        MOVES, MOVE_BY_CHAR, OWN_MOVE, moveKind, canMove, canStop, ticksAway, misty, busy, GLIDE_FALL, DIZZY_TICKS, SHOW_TICKS
    };
});
