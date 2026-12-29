/**
 * 경기 장면을 보고 알맞은 소리와 음악을 냅니다. 규칙은 바꾸지 않습니다.
 *
 *   MatchSound.follow(match, { owner, boom, drop, snatch })   // 장면을 그릴 때마다 부릅니다
 *     owner 라운드 끝에 고기를 갖는 쪽, 나머지는 고기가 넘어가는 장면에서 일이 일어나는 틱(game-view.js)
 *
 * 지난번 장면과 달라진 것만 보므로, 온라인에서 장면이 건너뛰거나 잠깐 되돌아가도 같은 소리가 두 번 나지 않습니다.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./game-rules.js'));
    else root.MatchSound = factory(root.GameRules, Sound, Music);
})(typeof self !== 'undefined' ? self : this, function (GameRules, sound, song) {
    'use strict';

    const R = GameRules.RULES;
    const SKIPPED_TICKS = 30; // 이보다 많이 건너뛰었으면(가려 둔 탭) 지나간 소리를 내지 않습니다
    const HURRY_SECONDS = 5;       // 초마다 소리가 나는 때
    const FAST_MUSIC_SECONDS = 10; // 음악이 빨라지는 때. 화면의 시계가 노랗게 바뀌는 때와 같습니다

    function create(player, music) {
        let was = null, charging = null;

        function look(match) {
            const { runner, attacker, obstacles } = match;
            return {
                tick: match.tick, round: match.round, phase: match.phase, phaseTick: match.phaseTick,
                vy: runner.vy, flying: runner.y > R.GROUND_Y, sliding: runner.sliding,
                move: match.act ? match.act.kind : null, back: Boolean(match.returned), broken: match.broken ? match.broken.t : Infinity, dizzy: match.dizzy,
                charging: attacker.charging, ready: GameRules.bigWallReady(match),
                newest: obstacles.reduce((id, o) => Math.max(id, o.id), 0),
                seconds: GameRules.secondsLeft(match)
            };
        }

        function endCharge() {
            if (charging) charging.stop();
            charging = null;
        }

        /** 1라운드는 낮, 2라운드는 밤의 곡. 라운드가 끝나는 순간 끊겨 맞는 소리와 화산이 또렷이 들립니다 */
        function chooseMusic(now) {
            if (now.phase === 'countdown' || now.phase === 'playing') {
                music.play(now.round === 1 ? 'day' : 'night');
                music.hurry(now.phase === 'playing' && now.seconds <= FAST_MUSIC_SECONDS);
            } else if (now.phase === 'roundOver') music.stop();
        }

        function follow(match, cues) {
            const now = look(match);
            chooseMusic(now);
            if (was && now.tick < was.tick) {
                if (was.tick - now.tick < SKIPPED_TICKS) return; // 온라인에서 잠깐 되돌아간 장면
                was = null; // 새 경기
            }
            const before = was || { tick: now.tick, phase: null };
            was = now;
            if (now.tick - before.tick > SKIPPED_TICKS) return endCharge();

            const entered = now.phase !== before.phase || now.round !== before.round;
            const reached = tick => now.phaseTick >= tick && (entered || before.phaseTick < tick);
            const left = match.round === 1 ? -.45 : .45; // 주자가 있는 쪽

            if (now.phase === 'countdown') {
                for (let tick = 0; tick < R.COUNTDOWN_TICKS; tick += R.TICKS_PER_SECOND) if (reached(tick)) player.play('count');
            } else if (now.phase === 'playing') {
                if (entered) {
                    player.play('go');
                    was.newest = 0;
                    return;
                }
                runnerSounds(match, before, now, left);
                attackerSounds(match, before, now, -left);
                if (now.seconds < before.seconds && now.seconds <= HURRY_SECONDS && now.seconds > 0) player.play('hurry');
            } else if (now.phase === 'roundOver') {
                endCharge();
                roundOverSounds(match, cues, reached, left);
            } else endCharge();
        }

        function runnerSounds(match, before, now, pan) {
            const jumped = now.vy > before.vy + 1 && now.vy > R.JUMP_SPEED / 2;
            if (jumped) player.play(match.runner.jumps > 1 ? 'jump2' : 'jump', { pan });
            else if (before.flying && !now.flying) player.play('land', { pan });
            if (now.sliding && !before.sliding) player.play('slide', { pan });
            if (now.move && !before.move) player.play({ glide: 'glide', mist: 'mist' }[now.move] || 'swing', { pan });
            if (now.back && !before.back) player.play('kickBack', { pan });
            if (now.broken < before.broken) player.play('smash', { pan });
        }

        function attackerSounds(match, before, now, pan) {
            if (now.newest < before.newest) was.newest = before.newest; // 화면 밖으로 나가 사라진 것
            for (const o of match.obstacles) {
                if (o.id > before.newest) player.play(o.type === 'bullet' ? 'fire' : o.h > R.SMALL_WALL_H ? 'wallBig' : 'wallSmall', { pan });
            }
            if (!now.charging) endCharge();
            else if (!before.charging) charging = player.play('charge', { pan });
            if (now.ready && !before.ready) player.play('ready', { pan });
            if (now.dizzy > before.dizzy) player.play('dizzy', { pan });
        }

        function roundOverSounds(match, { owner, boom, drop, snatch }, reached, pan) {
            const hit = match.endReason === 'hit';
            const after = hit ? R.HIT_SHOW_TICKS : 0; // 맞는 장면이 끝난 뒤에 고기가 넘어갑니다
            if (reached(0)) {
                const body = GameRules.runnerBox(match);
                const struck = match.obstacles.find(o => GameRules.overlaps(body, o));
                player.play(!hit ? 'survive' : struck && struck.type === 'wall' ? 'hitWall' : 'hitFire', { pan: hit ? pan / 2 : 0 });
            }
            if (owner === GameRules.attackerId(match)) { // 지켜 냈으면 화산이 터지지 않고 웃습니다
                if (reached(after + 6)) player.play('laugh', { pan: -pan });
                return;
            }
            if (reached(after + boom - 10)) player.play('eruption'); // 놀라 뛰기 조금 전에 터집니다
            if (reached(after + drop)) player.play('drop', { pan: -pan });
            if (owner && reached(after + snatch)) player.play('snatch');
        }

        return { follow };
    }

    return sound ? { create, ...create(sound, song) } : { create };
});
