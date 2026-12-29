/**
 * 랭크 튜토리얼의 수업. 경기 규칙은 game-rules.js를 그대로 쓰고, 여기서는 무엇을 연습할지와 언제 시간을 멈출지만 정합니다.
 *
 *   const course = Tutorial.create({ chars });   // { p1: 배우는 공룡, p2: 연습 상대 }
 *   view.play({ course, ... })   // game-view.js가 course.match를 그리고, 매 틱 step(), 입력마다 input()을 부릅니다
 *
 * 수업마다 처음 한 번은 눌러야 할 순간에 시간이 멈춰 기다립니다. 맞으면 같은 수업을 다시 하고, 다시 멈춰 줍니다.
 * chars.p2는 특수 공격을 피하는 수업마다 그 공격을 쓰는 공룡으로 바뀌었다가 돌아옵니다.
 *
 * 배우는 사람은 늘 p1입니다. 피하기는 1라운드(낮), 맞히기는 2라운드(밤)의 모습으로 합니다.
 * 화면과 시계를 쓰지 않습니다.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./game-rules.js'), require('./single-ai.js'));
    else root.Tutorial = factory(root.GameRules, root.SingleAI);
})(typeof self !== 'undefined' ? self : this, function (GameRules, SingleAI) {
    'use strict';

    const R = GameRules.RULES;

    /**
     * keys   안내판에 보여 줄 동작
     * goal   성공해야 하는 횟수
     * script 연습 상대의 공격. [틱, 입력]의 목록이고, 다 지나가면 처음부터 되풀이합니다
     * twice  두 번 누르는 시범,  chord  아래 키를 누른 채 위 키를 누르는 시범
     * made   맞히기 수업에서 성공으로 치는 공격
     */
    const SMALL_WALL = [[0, 'down'], [10, 'release']];
    const isWall = high => o => o.type === 'wall' && o.h === high;
    const LESSONS = [
        { id: 'jump', role: 'runner', keys: ['up'], word: '점프', goal: 2, script: SMALL_WALL },
        { id: 'double', role: 'runner', keys: ['up'], word: '2단 점프', how: '두 번 누르기', twice: true, goal: 2, script: [[0, 'down'], [R.BIG_WALL_CHARGE_TICKS + 4, 'release']] },
        { id: 'slide', role: 'runner', keys: ['down'], word: '슬라이드', how: '꾹 누르기', hold: true, goal: 2, script: [[0, 'up']] },
        // 불덩이는 벽을 넘고 0.5초 뒤에 닿습니다. 빨리 내려와 그대로 숙여야 여유가 있습니다
        { id: 'drop', role: 'runner', keys: ['down'], word: '빨리 낙하', how: '공중에서 꾹', hold: true, goal: 2, script: [...SMALL_WALL, [93, 'up']] },
        { id: 'fire', role: 'attacker', keys: ['up'], word: '불덩이', how: '톡 누르기', goal: 2, made: o => o.type === 'bullet' && !o.kind },
        { id: 'wall', role: 'attacker', keys: ['down'], word: '벽', how: '톡 누르기', goal: 2, made: isWall(R.SMALL_WALL_H) },
        { id: 'big', role: 'attacker', keys: ['down'], word: '큰 벽', how: '꾹 눌렀다 떼기', hold: true, goal: 2, made: isWall(R.BIG_WALL_H) },
        { id: 'hit', role: 'attacker', keys: ['up', 'down'], word: '맞혀라!', goal: 1 }
    ];

    const SPECIAL = [[0, 'down'], [1, 'up'], [2, 'release']];
    /** 상대 공룡 foe의 특수 공격을 피하는 수업. firstId는 튀는 마그마가 처음에 낮게, 다음에 높게 오게 합니다 */
    const dodge = (foe, how, more) => ({ id: `dodge-${foe}`, role: 'runner', foe, word: GameRules.OWN[foe].name, how, goal: 1, script: SPECIAL, ...more });
    /** 공룡마다 다른 도망자의 동작을 써 보는 수업 */
    const MOVE_LESSONS = {
        butt: { chord: true, how: '숙이기 키를 누른 채 점프 키', script: SMALL_WALL },
        kick: { chord: true, how: '숙이기 키를 누른 채 점프 키', script: [[0, 'up']] },
        mist: { chord: true, how: '숙이기 키를 누른 채 점프 키', script: [[0, 'up']] },
        glide: { twice: true, how: '2단 점프 뒤 한 번 더', script: SMALL_WALL }
    };
    /** char가 배우는 수업. 네 공룡의 특수 공격을 피하고, 자기 동작과 자기 특수 공격을 써 봅니다 */
    const lessonsOf = char => {
        const own = { id: 'special', role: 'attacker', keys: ['up'], chord: true, word: GameRules.OWN[char].name, how: '벽 키를 누른 채 불덩이 키', goal: 2, made: o => o.kind === GameRules.BY_CHAR[char] && !o.broken };
        return LESSONS.flatMap(lesson => lesson.id === 'drop' ? [
            lesson,
            dodge('tard', '꾹 숙이기', { keys: ['down'], hold: true }),
            dodge('vita', '뛰고, 공중에서 한 번 더', { keys: ['up'], twice: true }),
            dodge('mort', '낮으면 점프, 높으면 가만히', { keys: ['up'], goal: 2, firstId: 4 }),
            dodge('doux', '기다렸다가, 깨지면 점프', { keys: ['up'] }),
            { id: 'move', role: 'runner', keys: ['up'], word: GameRules.OWN_MOVE[char].name, goal: 2, ...MOVE_LESSONS[GameRules.MOVE_BY_CHAR[char]] }
        ] : lesson.id === 'big' ? [lesson, own] : [lesson]);
    };

    const GAP_TICKS = 35;    // 공격 하나를 피한 뒤 다음 공격까지
    const CHEER_TICKS = 70;  // 수업을 마친 뒤 칭찬을 보여 주는 시간
    const WIPE_TICKS = 28;   // 다음 수업으로 넘어가는 장막. 가운데에서 장면이 바뀝니다
    const DODGER = { reaction: 2, timingError: 0, lapse: 0, rest: [0, 0], combo: 0, bigWall: 0 }; // 다 피하는 상대
    const CLUMSY = { ...DODGER, reaction: 40, timingError: 8, lapse: .5 };                       // 곧잘 맞는 상대

    function create({ rng = Math.random, chars = { p1: 'mort', p2: 'doux' }, from } = {}) {
        const match = GameRules.createMatch(chars), lessons = lessonsOf(chars.p1), rival = chars.p2;
        let index = from ? lessons.findIndex(({ id }) => id === from) : 0, done = 0, assisted = true;
        let clock = 0;           // 시간이 멈춰도 흐르는 시계. 키캡이 눌리는 시범에 씁니다
        let at = 0;              // 이번 공격이 시작된 뒤의 틱. 음수면 쉬는 중
        let clean = true;        // 이번 공격을 가르친 방법으로 피하고 있는지
        let dropped = false;     // 이번 공격 중에 빨리 낙하를 썼는지
        let moved = false;       // 이번 공격을 자기 동작으로 막았는지
        let cheer = 0, wipe = 0, prompt = null, frozen = false, bot = null, seen = 0;

        const lesson = () => lessons[index];
        const learning = () => match.phase === 'playing' && !cheer && !wipe;

        /** 지금 수업의 첫 장면. tick은 이어서 흐르게 해 소리와 먼지가 새 경기로 착각하지 않게 합니다 */
        function load() {
            const { tick, held } = match, learner = lesson().role;
            chars.p2 = lesson().foe || rival;
            // 새 경기는 늘 p1이 피하므로, 맞히기 수업에서는 자리만 바꿔 만듭니다
            const fresh = GameRules.createMatch(learner === 'runner' ? chars : { p1: chars.p2, p2: chars.p1 });
            Object.assign(match, fresh, { chars: { ...chars }, tick, held, phase: 'playing', round: learner === 'runner' ? 1 : 2 });
            if (match.round === 1) match.runner.sliding = held.p1;
            else match.scores.p1 = Number.MAX_SAFE_INTEGER; // 2라운드 주자가 기록을 넘어 끝나는 일이 없게 합니다
            bot = lesson().role === 'attacker' ? SingleAI.create(lesson().made ? DODGER : CLUMSY, { player: 'p2', rng }) : null;
            if (lesson().firstId) match.nextObstacleId = lesson().firstId + done; // 맞고 다시 해도 이어지는 높이로 옵니다
            seen = 0;
            rest();
        }

        function rest() {
            at = -GAP_TICKS;
            clean = true;
            dropped = moved = false;
            if (lesson().id === 'move') match.moveWait = 0; // 연습에서는 기다리지 않고 바로 다시 씁니다
        }

        function succeed() {
            done++;
            assisted = false;
            if (done >= lesson().goal) cheer = CHEER_TICKS;
        }

        /** 눌러야 할 때면 누를 동작. 피하기에서는 이때 시간이 멈춥니다 */
        function ask() {
            if (!learning()) return null;
            const { id, role } = lesson();
            if (role === 'attacker') return lesson().made && !match.attacker.recoil && !match.attacker.released ? lesson().keys[0] : null;
            const next = match.obstacles.find(o => !o.passed);
            if (!assisted || !next) return null;
            const { runner } = match, speed = GameRules.obstacleSpeed(match, next);
            const over = (next.x + next.w / 2 - runner.x - R.BODY / 2) / speed; // 머리 위를 지날 때까지의 틱
            const front = (next.x - runner.x - R.BODY) / speed;                 // 몸에 닿을 때까지의 틱
            const grounded = runner.y <= R.GROUND_Y && runner.jumps === 0;
            if (id === 'move' && lesson().chord) {
                const from = GameRules.moveKind(match) === 'mist' ? 4 : 8; // 안개는 짧아서 더 가까이 왔을 때 씁니다
                if (match.act || !grounded || front > from || front <= 0) return null;
                return match.held.p1 ? 'up' : 'down';
            }
            if (id === 'move' && !grounded) return !match.act && (runner.jumps === 1 && runner.vy <= 2 || runner.jumps === 2 && runner.vy <= -1) ? 'up' : null;
            if (next.kind === 'puddle') {
                if (grounded) return front <= 8 && front > 2 ? 'up' : null;
                return runner.jumps === 1 && runner.vy <= -2 ? 'up' : null;
            }
            if (next.kind === 'bounce') return !GameRules.highBounce(next) && grounded && over <= 25 && over > 10 ? 'up' : null;
            if (next.kind === 'feint') return next.broken && grounded && front <= 12 && front > 2 ? 'up' : null;
            if (next.type === 'bullet') {
                if (runner.sliding) return null;
                if (id === 'drop' && !grounded) return 'down';
                return grounded && front <= 12 && front > 0 ? 'down' : null;
            }
            if (id === 'double') {
                if (grounded) return over <= 45 && over > 30 ? 'up' : null;
                return runner.jumps === 1 && runner.vy <= 2 && over > 8 ? 'up' : null;
            }
            return grounded && over <= 25 && over > 10 ? 'up' : null;
        }

        /** 아무것도 누르지 않아야 하는 공격이 다가오는 중인지 */
        function still() {
            if (!assisted || !learning() || lesson().role !== 'runner') return false;
            const next = match.obstacles.find(o => !o.passed);
            return Boolean(next) && match.runner.y <= R.GROUND_Y && next.x < R.WORLD_WIDTH * .6 && (next.kind === 'feint' && !next.broken || next.kind === 'bounce' && GameRules.highBounce(next));
        }

        function input(action) {
            if (frozen && action !== prompt && action !== 'release') return; // 멈춘 동안에는 가르치는 키만 듣습니다
            const airborne = match.runner.y > R.GROUND_Y;
            GameRules.input(match, 'p1', action);
            if (lesson().role === 'runner' && action === 'down' && airborne) dropped = true;
        }

        /** 한 틱. 시간이 멈춰 있었으면 false */
        function step() {
            clock++;
            if (match.phase === 'finished') return false;
            if (wipe) {
                wipe++;
                if (wipe === WIPE_TICKS / 2) {
                    if (done >= lesson().goal) {
                        index++;
                        done = 0;
                        assisted = true;
                        if (index === lessons.length) {
                            index--;
                            match.phase = 'finished';
                            return false;
                        }
                    }
                    load();
                } else if (wipe >= WIPE_TICKS) wipe = 0;
                prompt = null;
                return false;
            }
            prompt = ask();
            frozen = Boolean(prompt) && lesson().role === 'runner';
            if (frozen) return false;

            if (match.phase === 'playing') {
                if (bot) for (const action of bot.think(match)) GameRules.input(match, 'p2', action);
                else if (!cheer) attack();
            }
            GameRules.step(match);
            if (match.phase === 'roundOver') ended();
            else {
                watch();
                if (cheer && --cheer === 0) wipe = 1;
            }
            return true;
        }

        function attack() {
            for (const [tick, action] of lesson().script) if (tick === at) GameRules.input(match, 'p2', action);
            at++;
        }

        /** 맞았거나 시간이 다 됐습니다. 맞는 장면까지만 보여 주고 다시 합니다 */
        function ended() {
            if (match.phaseTick === 0) {
                if (match.endReason === 'hit' && lesson().id === 'hit') done = lesson().goal;
                if (match.round === 1) assisted = true;
                cheer = 0;
            }
            if (match.endReason !== 'hit' || match.phaseTick >= R.HIT_SHOW_TICKS - 1) wipe = 1;
        }

        function watch() {
            const { id, role, script, made } = lesson();
            if (role === 'attacker') {
                for (const o of match.obstacles) {
                    if (o.id <= seen) continue;
                    seen = o.id;
                    if (made && made(o) && !cheer) succeed();
                }
                return;
            }
            const { runner, obstacles } = match;
            if (match.act && (match.act.done || !['kick', 'butt'].includes(match.act.kind))) moved = true;
            const above = o => o.type === 'bullet' && (!o.kind || o.kind === 'swoop') && o.x < runner.x + R.BODY && o.x + o.w > runner.x;
            if (id !== 'move' && obstacles.some(above) && !runner.sliding) clean = false; // 뛰어넘은 불덩이는 치지 않습니다
            if (cheer || at <= script[script.length - 1][0] || obstacles.some(o => !o.passed)) return;
            if (clean && (id !== 'drop' || dropped) && (id !== 'move' || moved)) succeed();
            else assisted = true;
            rest();
        }

        load();
        return {
            match, input, step,
            /** 그리는 데 필요한 값 */
            look: () => ({
                lesson: lesson(), index, count: lessons.length, done, clock, prompt, frozen: frozen && !wipe, still: still(),
                holding: assisted && learning() && lesson().role === 'runner' && match.runner.sliding && match.obstacles.some(o => !o.passed),
                // 칭찬은 수업을 마친 뒤부터 장막이 덮을 때까지
                cheer: done >= lesson().goal ? (cheer ? CHEER_TICKS - cheer : CHEER_TICKS) : -1,
                wipe: wipe / WIPE_TICKS
            })
        };
    }

    return { create, lessonsOf };
});
