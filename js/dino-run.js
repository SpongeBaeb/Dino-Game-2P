/**
 * 서버와 연결이 끊겼을 때 혼자 하는 달리기. 화면과 시계를 쓰지 않는 규칙만 담습니다.
 *
 *   const run = DinoRun.create(random);   random은 Math.random처럼 0~1을 돌려주는 함수
 *   DinoRun.input(run, 'up' | 'down' | 'release');
 *   DinoRun.step(run);                    1/60초 진행. 부딪히면 run.over가 true
 *   DinoRun.score(run);
 *
 * 공룡의 몸, 점프, 장애물 크기는 경기 규칙(GameRules)과 같습니다.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./game-rules.js'));
    else root.DinoRun = factory(root.GameRules);
})(typeof self !== 'undefined' ? self : this, function (GameRules) {
    'use strict';

    const R = GameRules.RULES;
    const MIN_SPEED = 5.5, MAX_SPEED = 11, SPEED_UP = .0012;
    const LEAD = 160;           // 장애물은 주자에게 닿기 이만큼 전에 화면 밖에서 생깁니다
    const FLY_EXTRA_SPEED = 1.5;
    const POINT = 40;           // 이만큼 달릴 때마다 1점
    // from점부터 나오는 장애물. before는 앞 장애물에서 내려앉아 두 번 뛸 준비를 할 틱,
    // rest는 지나간 뒤 다음 것이 올 때까지의 최소 틱
    const KINDS = [
        { from: 0, type: 'wall', w: R.WALL_W, h: R.SMALL_WALL_H, rest: 62 },
        { from: 60, type: 'wall', w: R.WALL_W, h: R.SMALL_WALL_H, twin: true, rest: 66 },
        { from: 100, type: 'bird', w: 48, h: 12, y: 70, rest: 58 },                // 숙이기
        { from: 180, type: 'bird', w: 48, h: 12, y: 46, rest: 64 },                // 뛰어넘기
        { from: 180, type: 'bird', w: 48, h: 12, y: 116, rest: 58 },               // 그냥 밑으로 지나가기
        { from: 250, type: 'wall', w: R.WALL_W, h: R.BIG_WALL_H, before: 24, rest: 100 }
    ];

    function create(random = Math.random) {
        return {
            random, tick: 0, travelled: 0, speed: MIN_SPEED, over: false, nextAt: LEAD, nextId: 1,
            runner: { x: R.RUNNER_X, y: R.GROUND_Y, vy: 0, jumps: 0, sliding: false },
            obstacles: []
        };
    }

    const score = run => Math.floor(run.travelled / POINT);

    function input(run, action) {
        if (!run.over) GameRules.runnerInput(run.runner, action);
    }

    function spawn(run) {
        const kinds = KINDS.filter(kind => score(run) >= kind.from);
        const kind = kinds[Math.floor(run.random() * kinds.length)];
        const extra = kind.type === 'bird' ? FLY_EXTRA_SPEED : 0;
        const before = kind.before || 0;
        const x = R.RUNNER_X + R.BODY + (run.speed + extra) * (LEAD + before);
        const add = at => run.obstacles.push({
            id: run.nextId++, type: kind.type, extra, x: at, y: kind.y || R.GROUND_Y, w: kind.w, h: kind.h
        });
        add(x);
        if (kind.twin) add(x + kind.w + 4);
        run.nextAt += before + kind.rest + Math.floor(run.random() * 60);
    }

    function step(run) {
        if (run.over) return run;
        run.tick++;
        run.speed = Math.min(MAX_SPEED, run.speed + SPEED_UP);
        run.travelled += run.speed;
        if (run.tick + LEAD >= run.nextAt) spawn(run);
        GameRules.fall(run.runner);
        const box = GameRules.runnerBox(run);
        for (const o of run.obstacles) {
            o.x -= run.speed + o.extra;
            if (GameRules.overlaps(box, o)) run.over = true;
        }
        run.obstacles = run.obstacles.filter(o => o.x > -100);
        return run;
    }

    return { create, input, step, score };
});
