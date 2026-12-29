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

    const R = RULES;

    /**
     * 공룡마다 다른 숫자. 적지 않은 것은 RULES와 같습니다.
     * 고칠 때는 tools/try-traits.js로 네 공룡의 승률을 다시 재야 합니다.
     */
    const TRAITS = {
        // 용암: 묵직해서 빨리 떨어지고 큰 벽을 금방 세운다. 불덩이는 기력이 더 든다
        mort: { GRAVITY: 0.47, JUMP_SPEED: 10.6, BIG_WALL_CHARGE_TICKS: 18, SMALL_WALL_COST: 29, FIRE_COST: 22 },
        // 얼음: 공중에 오래 떠 있고 얼음을 싸게 쏜다. 작은 벽은 기력이 조금 더 든다
        doux: { GRAVITY: 0.33, JUMP_SPEED: 9.5, FIRE_COST: 17, SMALL_WALL_COST: 31 },
        // 번개: 아래 키로 순식간에 내려오고 기력이 빨리 찬다. 담아 둘 수 있는 기력은 적다
        tard: { JUMP_SPEED: 10.2, FAST_FALL_SPEED: -10, REGEN_PER_TICK: 0.66, MAX_STAMINA: 80, FIRE_COST: 22 },
        // 선인장: 한 번만 뛰어도 큰 벽을 넘을 만큼 높이 뛰고 큰 벽을 싸게 세운다. 독은 기력이 더 든다
        vita: { GRAVITY: 0.41, JUMP_SPEED: 11.1, BIG_WALL_COST: 50, FIRE_COST: 22 }
    };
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
            ? runnerInput(match.runner, action)
            : attackerInput(match, action);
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
        if (action === 'up') {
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
        if (action === 'down') {
            if (a.charging || a.stamina < N.SMALL_WALL_COST) {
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
        if (runner.earlyJump > 0) {
            if (runner.jumps < R.MAX_JUMPS) runnerInput(runner, 'up');
            else runner.earlyJump--;
        }
        if (attacker.earlyFire > 0) {
            if (attacker.fireCooldown <= 0 && attacker.stamina >= N.FIRE_COST) attackerInput(match, 'up');
            else attacker.earlyFire--;
        }
        // 누르고 있는 벽은 큰 벽을 낼 수 있을 때까지 기다립니다. 충전을 시작하면 스태미나가 더 차지 않습니다
        if (attacker.wallWaiting && !attacker.charging && attacker.stamina >= N.BIG_WALL_COST) startCharge(attacker);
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
    }

    function obstacleSpeed(match, obstacle) {
        return speed(match) + (obstacle.type === 'bullet' ? numbersOf(match.attacker).FIRE_EXTRA_SPEED : 0);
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

        fall(match.runner);
        fall(a);

        const box = runnerBox(match);
        let hit = false;
        for (const o of match.obstacles) {
            o.x -= obstacleSpeed(match, o);
            if (overlaps(box, o)) hit = true;
            else if (!o.passed && o.x + o.w < box.x) {
                o.passed = true;
                match.dodged++;
            }
        }
        match.obstacles = match.obstacles.filter(o => o.x > -100);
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
        secondsLeft, bigWallReady, runnerInput, fall, runnerBox, overlaps, screenX
    };
});
