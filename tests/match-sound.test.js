const test = require('node:test');
const assert = require('node:assert');
const GameRules = require('../js/game-rules.js');
const MatchSound = require('../js/match-sound.js');
const SoundEffects = require('../js/sound-effects.js');

const MusicTracks = require('../js/music-tracks.js');

const R = GameRules.RULES;

function listen() {
    const heard = [], stopped = [], songs = [];
    let song = null, fast = false;
    const music = {
        play(name) { if (song !== name) { songs.push(name); fast = false; } song = name; },
        hurry(on) { if (on && !fast) songs.push('hurry'); fast = on; },
        stop() { if (song) songs.push('stop'); song = null; }
    };
    const follower = MatchSound.create({ play(name) { heard.push(name); return { stop() { stopped.push(name); } }; } }, music);
    return {
        heard, stopped, songs,
        look(match, owner = null) { follower.follow(match, { owner, boom: 14, drop: 20, snatch: 80 }); },
        take() { return heard.splice(0); }
    };
}

/** 틱을 진행하며 매번 장면을 보여 줍니다 */
function run(match, ear, ticks, owner) {
    for (let i = 0; i < ticks; i++) { GameRules.step(match); ear.look(match, owner); }
}

function playing() {
    const match = GameRules.createMatch(), ear = listen();
    ear.look(match);
    run(match, ear, R.COUNTDOWN_TICKS);
    return { match, ear };
}

test('카운트다운은 세 번 울리고 시작 소리가 난다', () => {
    const { ear } = playing();
    assert.deepStrictEqual(ear.heard, ['count', 'count', 'count', 'go']);
});

test('점프, 2단 점프, 착지, 슬라이드', () => {
    const { match, ear } = playing();
    ear.take();
    GameRules.input(match, 'p1', 'up');
    run(match, ear, 10);
    GameRules.input(match, 'p1', 'up');
    run(match, ear, 80);
    GameRules.input(match, 'p1', 'down');
    run(match, ear, 5);
    assert.deepStrictEqual(ear.heard, ['jump', 'jump2', 'land', 'slide']);
});

test('땅에 닿는 순간 바로 다시 뛰어도 점프 소리가 난다', () => {
    const { match, ear } = playing();
    ear.take();
    GameRules.input(match, 'p1', 'up');
    while (match.runner.y > R.GROUND_Y || match.runner.vy > 0) { ear.look(match); GameRules.step(match); }
    GameRules.input(match, 'p1', 'up');
    ear.look(match);
    assert.deepStrictEqual(ear.heard, ['jump', 'jump']);
});

test('불덩이, 작은 벽, 큰 벽과 충전', () => {
    const { match, ear } = playing();
    ear.take();
    GameRules.input(match, 'p2', 'up');
    run(match, ear, 5);
    GameRules.input(match, 'p2', 'down');
    run(match, ear, 5);
    GameRules.input(match, 'p2', 'release');
    run(match, ear, 1);
    assert.deepStrictEqual(ear.take(), ['fire', 'charge', 'wallSmall']);
    assert.deepStrictEqual(ear.stopped, ['charge']);
    match.obstacles = [];
    match.attacker.stamina = 100;
    match.attacker.wallCooldown = 0;
    GameRules.input(match, 'p2', 'down');
    run(match, ear, 30);
    GameRules.input(match, 'p2', 'release');
    run(match, ear, 1);
    assert.deepStrictEqual(ear.heard, ['charge', 'ready', 'wallBig']);
});

test('맞으면 부딪힌 것에 맞는 소리가 나고 화산, 고기 순서로 이어진다', () => {
    for (const [action, name] of [['up', 'hitFire'], ['down', 'hitWall']]) {
        const { match, ear } = playing();
        GameRules.input(match, 'p2', action);
        if (action === 'down') GameRules.input(match, 'p2', 'release');
        while (match.phase === 'playing') run(match, ear, 1);
        run(match, ear, R.HIT_SHOW_TICKS + 100, 'p1');
        assert.deepStrictEqual(ear.heard.slice(-4), [name, 'eruption', 'drop', 'snatch']);
    }
});

test('고기를 지켜 내면 화산 대신 웃는다', () => {
    const { match, ear } = playing();
    match.roundTick = R.ROUND_TICKS - 1;
    ear.take();
    run(match, ear, 100, 'p2');
    assert.deepStrictEqual(ear.heard.filter(name => name !== 'hurry'), ['survive', 'laugh']);
});

test('음악은 낮, 라운드 끝의 정적, 밤 순서로 바뀐다', () => {
    const { match, ear } = playing();
    while (match.round === 1) run(match, ear, 1, 'p2'); // 공격이 없어 60초를 버팁니다
    assert.deepStrictEqual(ear.songs, ['day', 'hurry', 'stop', 'night']);
});

test('배경음악은 마디 수가 맞고 효과음보다 작다', () => {
    for (const [name, track] of Object.entries(MusicTracks.TRACKS)) {
        const bars = track.chords.split(' ').length;
        assert.strictEqual(track.lead.length, bars, name);
        assert.ok(track.lead.every(bar => bar.split(' ').length === 8), name);
        const work = MusicTracks.renderer(track);
        while (work.step());
        const loud = SoundEffects.loudness(work.data) / .16;
        assert.ok(loud > .25 && loud < SoundEffects.EFFECTS.jump.vol, `${name} 크기 ${loud}`);
    }
});

test('온라인에서 장면이 잠깐 되돌아가도 같은 소리가 두 번 나지 않는다', () => {
    const { match, ear } = playing();
    ear.take();
    const past = GameRules.clone(match);
    GameRules.input(match, 'p1', 'up');
    GameRules.input(match, 'p2', 'up');
    run(match, ear, 6);
    ear.look(past);
    run(match, ear, 6);
    assert.deepStrictEqual(ear.heard, ['jump', 'fire']);
});

test('가려 둔 탭으로 돌아오면 지나간 소리를 몰아 내지 않고, 새 경기는 다시 들린다', () => {
    const { match, ear } = playing();
    ear.take();
    GameRules.input(match, 'p2', 'up');
    for (let i = 0; i < 60; i++) GameRules.step(match);
    ear.look(match);
    assert.deepStrictEqual(ear.take(), []);
    ear.look(GameRules.createMatch());
    assert.deepStrictEqual(ear.heard, ['count']);
});

test('모든 효과음은 찢어지지 않고, 처음과 끝이 조용하고, 정한 크기로 들린다', () => {
    for (const [name, effect] of Object.entries(SoundEffects.EFFECTS)) {
        const data = SoundEffects.render(effect);
        const peak = data.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
        assert.ok(peak > .02 && peak <= .96, `${name} 최고점 ${peak}`);
        assert.ok(Math.abs(data[0]) < .05 && Math.abs(data[data.length - 1]) < .02, `${name} 처음과 끝`);
        const ratio = SoundEffects.loudness(data) / (.16 * effect.vol);
        assert.ok(ratio > .7 && ratio < 1.05, `${name} 크기 ${ratio}`);
    }
});

test('도망자의 동작마다 소리가 나고, 걷어찬 공격이 돌아가면 공격자가 어지러운 소리가 난다', () => {
    for (const [char, attack, names] of [['doux', ['up'], ['swing', 'kickBack', 'dizzy']], ['mort', ['down', 'release'], ['swing', 'smash']], ['vita', ['up'], ['mist']]]) {
        const match = GameRules.createMatch({ p1: char, p2: 'mort' }), ear = listen();
        ear.look(match);
        run(match, ear, R.COUNTDOWN_TICKS);
        ear.take();
        for (const action of attack) GameRules.input(match, 'p2', action);
        while (GameRules.ticksAway(match, match.obstacles[0]) > 5) run(match, ear, 1);
        for (const action of ['down', 'up', 'release']) GameRules.input(match, 'p1', action);
        run(match, ear, 70);
        assert.deepStrictEqual(ear.heard.filter(name => !['fire', 'charge', 'wallSmall'].includes(name)), names, char);
    }
});
