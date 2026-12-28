/**
 * 고르기용 효과음 묶음. 게임의 기본은 js/sound-effects.js의 '도트'이고, 여기에는 다른 느낌 두 벌과 배경음악 예시가 있습니다.
 * 고른 소리만 js/sound-effects.js로 옮기고, 게임은 이 파일을 불러오지 않습니다.
 * 페이지와 시험용 게임은 build.py로 묶습니다.
 */
const SoundSets = (() => {
    'use strict';

    const boing = (from, to, dur, more) => ({ wave: 'sine', f: [from, to], dur, fade: .9, vibrato: [22, .06], ...more });
    const bell = (notes, step, dur, more) => ({ wave: 'tri', notes, step, dur, fade: 1.1, ...more });

    // 말랑: 둥근 소리와 출렁이는 음. 젤리처럼 튀는 움직임에 맞춘 것
    const jelly = {
        move: { vol: .4, layers: [{ wave: 'sine', f: [520, 700], dur: .06, fade: 1.4 }] },
        select: { vol: .6, layers: [boing(420, 880, .14)] },
        cancel: { vol: .55, layers: [boing(700, 330, .16)] },
        refuse: { vol: .6, layers: [boing(260, 200, .09), boing(230, 170, .13, { at: .11 })] },
        skin: { vol: .5, layers: [boing(600, 950, .07), boing(800, 1250, .1, { at: .07 })] },
        pick: { vol: .85, layers: [boing(300, 900, .22, { vibrato: [18, .12] }), bell([84, 88, 91], .06, .36, { at: .14, vol: .7 })] },
        chomp: { vol: 1, layers: [{ wave: 'sine', f: [480, 110], dur: .11, fade: .8 }, { wave: 'noise', f: 6000, low: 1800, dur: .06, vol: .8, fade: 2 }, { wave: 'sine', f: [420, 120], at: .13, dur: .11, vol: .7, fade: .8 }] },
        pause: { vol: .55, layers: [boing(700, 520, .1), boing(520, 390, .14, { at: .11 })] },
        found: { vol: .85, layers: [bell([72, 76, 79, 84], .09, .6)] },
        count: { vol: .65, layers: [{ wave: 'sine', f: [560, 500], dur: .15, fade: 1.2 }] },
        go: { vol: .85, layers: [boing(500, 1050, .34, { vibrato: [14, .08] })] },
        hurry: { vol: .45, layers: [{ wave: 'tri', f: 1180, dur: .07, fade: 1.6 }] },
        jump: { vol: .6, layers: [boing(210, 560, .2, { vibrato: [26, .1] })] },
        jump2: { vol: .7, layers: [boing(330, 980, .22, { vibrato: [30, .12] }), { wave: 'sine', f: [990, 1500], at: .05, dur: .12, vol: .3, fade: 1.4 }] },
        land: { vol: .4, layers: [boing(230, 110, .1)] },
        slide: { vol: .4, layers: [{ wave: 'noise', f: 9000, low: [2600, 900], dur: .22, attack: .03, fade: 1.2 }] },
        fire: { vol: .75, layers: [boing(950, 210, .2, { vibrato: [36, .12] }), { wave: 'noise', f: 9000, low: [3200, 500], dur: .2, vol: .8, fade: 1.4 }] },
        charge: { vol: .4, layers: [{ wave: 'sine', f: [160, 520], bend: 1.3, dur: .46, attack: .05, fade: .2, vibrato: [16, .1] }] },
        ready: { vol: .6, layers: [bell([88, 93], .05, .22)] },
        wallSmall: { vol: .7, layers: [boing(150, 330, .14, { vibrato: [30, .15] })] },
        wallBig: { vol: 1, layers: [boing(90, 300, .34, { vibrato: [18, .2] }), { wave: 'noise', f: 5000, low: [900, 300], dur: .2, vol: .9, fade: 1.6 }] },
        hitFire: { vol: 1.4, layers: [{ wave: 'noise', f: 12000, low: [4000, 300], dur: .5, fade: 1.8 }, boing(620, 70, .9, { bend: .7, vol: .8, vibrato: [9, .16] })] },
        hitWall: { vol: 1.4, layers: [boing(260, 90, .16, { vol: 1.2 }), { wave: 'noise', f: 9000, low: [2600, 500], dur: .16, fade: 1.4 }, boing(540, 70, .85, { at: .08, bend: .7, vol: .7, vibrato: [9, .16] })] },
        survive: { vol: .95, layers: [bell([72, 76, 79, 84, 88, 91], .085, .85)] },
        eruption: { vol: 1.5, layers: [{ wave: 'noise', f: 9000, low: [900, 2200], dur: .14, attack: .1, vol: .4, fade: .1 }, { wave: 'noise', f: 9000, low: [2600, 220], at: .12, dur: 1.8, vol: 1.4, fade: 1.6 }, { wave: 'sine', f: [130, 38], at: .12, dur: 1.1, vol: .9, fade: 1.4 }] },
        drop: { vol: .6, layers: [{ wave: 'sine', f: [880, 260], dur: .24, fade: .5 }, boing(300, 170, .09, { at: .25 }), boing(260, 170, .08, { at: .41, vol: .6 })] },
        snatch: { vol: .95, layers: [{ wave: 'sine', f: [300, 1300], dur: .12, fade: .6 }, bell([84, 91], .06, .3, { at: .1, vol: .8 })] },
        laugh: { vol: .8, layers: [0, .16, .32, .48].map((at, i) => boing(520 - i * 20, 360, .12, { at })) },
        win: { vol: 1, layers: [bell([67, 72, 76, 79, 76, 79, 84, 84, 84], .12, 1.5, { fade: .6 }), { wave: 'sine', notes: [48, 48, 55, 55, 53, 53, 60, 60, 60], step: .12, dur: 1.5, vol: .8, fade: .6 }] },
        lose: { vol: .85, layers: [{ wave: 'sine', notes: [67, 65, 64, 60, 60], step: .22, dur: 1.25, fade: .7, vibrato: [6, .02] }] },
        draw: { vol: .85, layers: [bell([72, 72, 71, 71, 66, 66], .14, 1, { fade: .6 })] }
    };

    // 묵직: 오락실 격투 게임처럼 두껍고 거친 소리
    const heavy = {
        move: { vol: .4, layers: [{ wave: 'saw', f: 330, low: 2200, dur: .05, fade: 1.6 }] },
        select: { vol: .6, layers: [{ wave: 'saw', notes: [57, 69], step: .05, low: 3200, dur: .2, fade: 1.6 }, { wave: 'noise', f: 5000, dur: .04, vol: .6, fade: 2 }] },
        cancel: { vol: .55, layers: [{ wave: 'saw', notes: [64, 52], step: .06, low: 2600, dur: .2, fade: 1.6 }] },
        refuse: { vol: .6, layers: [{ wave: 'saw', f: 98, low: 1500, dur: .2, fade: .7 }] },
        skin: { vol: .5, layers: [{ wave: 'noise', f: 6000, dur: .03, fade: 2 }, { wave: 'saw', f: [220, 440], low: 3000, at: .03, dur: .1, fade: 1.2 }] },
        pick: { vol: .95, layers: [{ wave: 'noise', f: [9000, 800], dur: .2, fade: 2 }, { wave: 'saw', notes: [45, 57], step: .07, low: 3500, dur: .5, fade: 1.3 }, { wave: 'saw', notes: [52, 64], step: .07, low: 3500, dur: .5, vol: .8, fade: 1.3 }] },
        chomp: { vol: 1.1, layers: [{ wave: 'noise', f: [7000, 900], dur: .12, fade: 1.6 }, { wave: 'saw', f: [190, 48], low: 1800, dur: .2, vol: 1.2, fade: 1.2 }] },
        pause: { vol: .55, layers: [{ wave: 'saw', notes: [57, 45], step: .09, low: 2200, dur: .3, fade: 1.2 }] },
        found: { vol: .85, layers: [{ wave: 'saw', notes: [45, 45, 52, 57], step: .11, low: 3500, dur: .7, fade: .9 }] },
        count: { vol: .75, layers: [{ wave: 'noise', f: [3000, 700], dur: .1, vol: .8, fade: 2 }, { wave: 'saw', f: [170, 110], low: 1800, dur: .22, fade: 1.4 }] },
        go: { vol: 1, layers: [{ wave: 'noise', f: [9000, 900], dur: .4, vol: .7, fade: 1.8 }, { wave: 'saw', f: 220, low: 4000, dur: .5, fade: 1.2 }, { wave: 'saw', f: 331, low: 4000, dur: .5, vol: .8, fade: 1.2 }] },
        hurry: { vol: .5, layers: [{ wave: 'saw', f: 440, low: 3500, dur: .08, fade: 1.4 }] },
        jump: { vol: .6, layers: [{ wave: 'saw', f: [120, 330], low: 2400, dur: .15, fade: .9 }, { wave: 'noise', f: 7000, low: 3000, dur: .1, vol: .8, fade: 1.6 }] },
        jump2: { vol: .7, layers: [{ wave: 'saw', f: [190, 560], low: 3200, dur: .18, fade: .9 }, { wave: 'noise', f: [12000, 4000], dur: .18, vol: .7, fade: 1.6 }] },
        land: { vol: .5, layers: [{ wave: 'saw', f: [130, 45], low: 1200, dur: .1, fade: 1.4 }, { wave: 'noise', f: 2400, low: 1400, dur: .08, vol: .9, fade: 1.8 }] },
        slide: { vol: .45, layers: [{ wave: 'noise', f: 4200, low: 2600, dur: .28, attack: .02, fade: 1.2 }] },
        fire: { vol: .85, layers: [{ wave: 'noise', f: [9000, 900], dur: .38, fade: 1.6 }, { wave: 'saw', f: [300, 60], low: 2400, dur: .28, vol: .9, fade: 1.2 }] },
        charge: { vol: .45, layers: [{ wave: 'saw', f: [55, 170], low: [600, 3000], dur: .46, attack: .06, fade: .2, vibrato: [30, .04] }] },
        ready: { vol: .65, layers: [{ wave: 'saw', notes: [69, 76], step: .05, low: 5000, dur: .25, fade: 1.3 }] },
        wallSmall: { vol: .8, layers: [{ wave: 'noise', f: [2600, 700], dur: .2, fade: 1.6 }, { wave: 'saw', f: [120, 45], low: 1300, dur: .2, vol: 1.1, fade: 1.2 }] },
        wallBig: { vol: 1.15, layers: [{ wave: 'noise', f: [3200, 350], dur: .6, vol: 1.1, fade: 1.6 }, { wave: 'saw', f: [110, 28], low: 1500, dur: .5, vol: 1.2, fade: 1.2 }] },
        hitFire: { vol: 1.5, layers: [{ wave: 'noise', f: [11000, 260], dur: 1.2, fade: 2 }, { wave: 'saw', f: [260, 28], low: 1800, dur: .9, vol: 1.1, fade: 1.5 }] },
        hitWall: { vol: 1.5, layers: [{ wave: 'noise', f: [8000, 900], dur: .2, vol: 1.2, fade: 1.2 }, { wave: 'saw', f: [200, 32], low: 1600, dur: .7, vol: 1.1, fade: 1.5 }, { wave: 'noise', f: [2000, 400], at: .16, dur: .6, vol: .7, fade: 1.8 }] },
        survive: { vol: 1, layers: [{ wave: 'saw', notes: [57, 57, 64, 69], step: .12, low: 4000, dur: .9, fade: .8 }, { wave: 'saw', notes: [45, 45, 52, 57], step: .12, low: 2500, dur: .9, vol: .9, fade: .8 }] },
        eruption: { vol: 1.6, layers: [{ wave: 'noise', f: [500, 2600], dur: .14, attack: .1, vol: .5, fade: .1 }, { wave: 'noise', f: [5200, 240], at: .12, dur: 2.2, vol: 1.1, fade: 1.5 }, { wave: 'saw', f: [90, 24], low: 1200, at: .12, dur: 1.6, vol: 1.1, fade: 1.4 }] },
        drop: { vol: .65, layers: [{ wave: 'saw', f: [420, 130], low: 2600, dur: .22, fade: .7 }, { wave: 'noise', f: 1800, low: 1500, at: .25, dur: .09, vol: 1.3, fade: 1.6 }, { wave: 'noise', f: 1500, low: 1300, at: .41, dur: .08, vol: .9, fade: 1.6 }] },
        snatch: { vol: 1, layers: [{ wave: 'noise', f: [10000, 2000], dur: .1, fade: 1.6 }, { wave: 'saw', notes: [57, 69], step: .07, low: 4500, at: .05, dur: .35, fade: 1.2 }] },
        laugh: { vol: .85, layers: [0, .19, .38, .57].map((at, i) => ({ wave: 'saw', f: [190 - i * 10, 120 - i * 8], low: 1900, at, dur: .15, fade: .8 })) },
        win: { vol: 1.05, layers: [{ wave: 'saw', notes: [57, 57, 57, 60, null, 62, 64, 64, 64, 64], step: .12, low: 4500, dur: 1.6, fade: .6 }, { wave: 'saw', notes: [45, 45, 45, 48, null, 50, 52, 52, 52, 52], step: .12, low: 3000, dur: 1.6, vol: .9, fade: .6 }] },
        lose: { vol: .9, layers: [{ wave: 'saw', notes: [57, 56, 55, 52, 45, 45], step: .2, low: [3500, 900], dur: 1.4, fade: .7 }] },
        draw: { vol: .85, layers: [{ wave: 'saw', notes: [52, 52, 51, 51, 46, 46], step: .14, low: 2400, dur: 1, fade: .7 }] }
    };

    // 배경음악 예시. 게임에는 들어 있지 않습니다. 여덟 마디가 이어서 되풀이됩니다
    const music = (() => {
        const BEAT = 60 / 152, step = BEAT / 2, layers = [];
        const chords = [[48, 0], [45, 1], [41, 0], [43, 0], [48, 0], [45, 1], [41, 0], [43, 0]]; // 으뜸음, 단조인지
        const lead = [
            [72, null, 76, 79, null, 76, 72, null], [69, null, 72, 76, null, 72, 69, null], [77, null, 76, 74, null, 72, 69, 72], [74, null, 74, 79, null, null, 71, 74],
            [84, null, 83, 79, null, 76, 79, null], [81, null, 79, 76, null, 72, 76, null], [77, 79, 81, null, 79, 77, 76, 74], [79, null, 74, null, 71, 74, 79, null]
        ];
        chords.forEach(([root, minor], bar) => {
            for (let i = 0; i < 8; i++) {
                const at = (bar * 8 + i) * step;
                layers.push({ wave: 'tri', notes: [root + [0, 12, 7, 12, 0, 12, 7, 10][i] - (i === 7 ? 3 - (minor ? 1 : 0) : 0)], step: 1, at, dur: step * .85, vol: .8, fade: .5 });
                if (i % 2) layers.push({ wave: 'square', duty: .25, notes: [root + 24 + (minor ? 3 : 4)], step: 1, at, dur: step * .4, vol: .16, fade: 1 });
                const note = lead[bar][i];
                if (note) layers.push({ wave: 'square', duty: .25, notes: [note], step: 1, at, dur: step * (lead[bar][i + 1] === null ? 1.7 : .9), vol: .4, fade: .9 });
                layers.push({ wave: 'noise', f: i % 4 === 2 ? [6000, 2500] : 14000, at, dur: i % 4 === 2 ? .1 : .035, vol: i % 4 === 2 ? .4 : .14, fade: 1.6 });
                if (i % 4 === 0) layers.push({ wave: 'sine', f: [160, 45], at, dur: .13, vol: .9, fade: 1.2 });
            }
        });
        return { vol: .7, layers, seconds: 64 * step };
    })();

    const dot = { ...SoundEffects.EFFECTS };
    const KEY = 'soundChoice'; // { 소리 이름: 묶음 이름 }

    function load() {
        try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (error) { return {}; }
    }
    function save(choice) {
        try { localStorage.setItem(KEY, JSON.stringify(choice)); } catch (error) { /* 이 화면에서만 기억합니다 */ }
    }
    /** 시험용 경기에서 고른 소리로 바꿉니다. js/sound.js보다 먼저 부릅니다 */
    function apply() {
        const sets = { dot, jelly, heavy }, choice = load();
        for (const name in dot) SoundEffects.EFFECTS[name] = (sets[choice[name]] || dot)[name];
    }

    return { dot, jelly, heavy, music, load, save, apply };
})();
