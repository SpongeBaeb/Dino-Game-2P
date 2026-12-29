/**
 * 효과음의 악보와 합성기. 녹음 파일 없이 모든 소리를 계산으로 만듭니다(다른 곳에서 가져온 소리 없음).
 * 화면과 오디오 장치를 쓰지 않아 node에서도 그대로 돌아갑니다.
 *
 *   SoundEffects.render(SoundEffects.EFFECTS.jump)   // Float32Array, 1초에 SAMPLE_RATE개
 *
 * 소리 하나는 { vol, layers }이고, 층(layer)들을 더해 만듭니다.
 *   wave   'square' | 'tri' | 'sine' | 'saw' | 'noise'
 *   f      주파수(Hz). [시작, 끝]이면 미끄러지고, noise에서는 클수록 밝은 소리입니다
 *   notes  f 대신 차례로 낼 음(MIDI 번호, null은 쉼표). step은 음 하나의 길이(초)
 *   dur    길이(초), at 시작 시각, vol 층의 크기, attack 커지는 시간, fade 클수록 빨리 사그라듦
 *   duty   square의 폭, bend 클수록 음이 늦게 미끄러짐, vibrato [빠르기, 폭], low 이 주파수 위를 깎음([시작, 끝] 가능)
 * vol은 귀에 들리는 크기입니다. 층을 어떻게 바꿔도 render가 이 크기에 맞춥니다.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.SoundEffects = factory();
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const SAMPLE_RATE = 44100;
    const LOUDNESS = .16; // vol 1인 소리의 가장 큰 순간의 평균 크기

    const EFFECTS = {
        // 메뉴와 캐릭터 고르기
        move: { vol: .4, layers: [{ wave: 'square', duty: .25, f: 660, dur: .045, fade: 1.5 }] },
        select: { vol: .6, layers: [{ wave: 'square', duty: .25, notes: [76, 83], step: .05, dur: .16, fade: 1.6 }] },
        cancel: { vol: .55, layers: [{ wave: 'square', duty: .25, notes: [74, 67], step: .06, dur: .17, fade: 1.6 }] },
        refuse: { vol: .6, layers: [{ wave: 'square', f: 150, dur: .07, fade: .6 }, { wave: 'square', f: 130, at: .09, dur: .11, fade: .8 }] },
        skin: { vol: .5, layers: [{ wave: 'square', duty: .125, notes: [79, 84, 88], step: .035, dur: .15, fade: 1.4 }] },
        pick: {
            vol: .85, layers: [
                { wave: 'square', duty: .25, notes: [72, 76, 79, 84], step: .055, dur: .4, fade: 1.3 },
                { wave: 'tri', f: [180, 520], dur: .2, vol: .8, fade: 1 }
            ]
        },
        chomp: {
            vol: 1, layers: [
                { wave: 'noise', f: [9000, 1500], dur: .09, fade: 2 },
                { wave: 'square', f: [260, 70], dur: .13, vol: .8, fade: 1.2 },
                { wave: 'noise', f: [5000, 900], at: .1, dur: .1, vol: .5, fade: 2 }
            ]
        },
        pause: { vol: .55, layers: [{ wave: 'square', duty: .25, notes: [79, 72, 79, 72], step: .055, dur: .24, fade: 1 }] },
        found: { vol: .85, layers: [{ wave: 'square', duty: .25, notes: [67, 72, 76, null, 76, 79], step: .075, dur: .62, fade: .9 }] },

        // 경기 시작
        count: { vol: .65, layers: [{ wave: 'square', duty: .25, f: 440, dur: .14, fade: 1.4 }] },
        go: { vol: .85, layers: [{ wave: 'square', duty: .25, f: 880, dur: .38, fade: 1.2 }, { wave: 'square', f: 440, dur: .38, vol: .5, fade: 1.2 }] },
        hurry: { vol: .45, layers: [{ wave: 'square', duty: .125, f: 988, dur: .07, fade: 1.5 }] },

        // 주자
        jump: { vol: .6, layers: [{ wave: 'square', duty: .25, f: [230, 620], dur: .17, fade: .9 }] },
        jump2: {
            vol: .7, layers: [
                { wave: 'square', duty: .125, f: [380, 1150], dur: .19, fade: .9 },
                { wave: 'noise', f: [11000, 3000], dur: .08, vol: .35, fade: 2 }
            ]
        },
        land: { vol: .4, layers: [{ wave: 'tri', f: [190, 70], dur: .08, fade: 1.4 }, { wave: 'noise', f: 3200, dur: .05, vol: .45, fade: 2 }] },
        slide: { vol: .4, layers: [{ wave: 'noise', f: [9000, 3500], dur: .2, attack: .02, fade: 1.3 }] },
        swing: { vol: .5, layers: [{ wave: 'noise', f: [2500, 9000], dur: .12, attack: .03, fade: 1.2 }, { wave: 'square', duty: .25, f: [180, 420], dur: .09, vol: .5, fade: 1.2 }] },
        glide: { vol: .5, layers: [{ wave: 'tri', notes: [76, 79, 83], step: .06, dur: .3, fade: 1.1 }, { wave: 'noise', f: [7000, 3000], dur: .3, vol: .4, attack: .08, fade: 1.2 }] },
        mist: { vol: .55, layers: [{ wave: 'noise', f: [1500, 7000], dur: .34, attack: .08, fade: 1 }, { wave: 'tri', f: [700, 260], dur: .3, vol: .6, fade: 1.1, vibrato: [40, .05] }] },
        kickBack: { vol: .9, layers: [{ wave: 'square', duty: .25, f: [300, 1300], dur: .18, fade: 1 }, { wave: 'noise', f: [12000, 4000], dur: .1, vol: .9, fade: 1.6 }] },
        smash: { vol: 1, layers: [{ wave: 'square', f: [260, 70], dur: .16, fade: 1.2 }, { wave: 'noise', f: [6000, 1500], dur: .16, vol: .9, fade: 1.4 }, { wave: 'noise', f: [3000, 900], at: .12, dur: .14, vol: .5, fade: 1.6 }] },

        // 공격자
        dizzy: { vol: .7, layers: [{ wave: 'square', duty: .25, notes: [84, 79, 82, 77, 80, 75], step: .06, dur: .42, fade: 1 }] },
        fire: {
            vol: .75, layers: [
                { wave: 'noise', f: [12000, 1800], dur: .26, fade: 1.6 },
                { wave: 'square', duty: .25, f: [900, 160], dur: .2, vol: .6, fade: 1.2 }
            ]
        },
        charge: { vol: .4, layers: [{ wave: 'square', duty: .125, f: [110, 440], bend: 1.3, dur: .46, attack: .05, fade: .2, vibrato: [24, .05] }] },
        ready: { vol: .6, layers: [{ wave: 'square', duty: .125, notes: [88, 95], step: .05, dur: .2, fade: 1.4 }] },
        wallSmall: { vol: .7, layers: [{ wave: 'square', f: [170, 85], dur: .13, fade: 1.2 }, { wave: 'noise', f: [3600, 1200], dur: .12, vol: .7, fade: 1.6 }] },
        wallBig: {
            vol: 1, layers: [
                { wave: 'square', f: [150, 42], dur: .34, fade: 1.2 },
                { wave: 'noise', f: [4200, 700], dur: .4, vol: .9, fade: 1.6 },
                { wave: 'square', f: [120, 60], at: .1, dur: .18, vol: .5, fade: 1.2 }
            ]
        },

        // 라운드가 끝나는 순간. 맞는 소리의 긴 꼬리는 느린 장면에 맞춘 것입니다
        hitFire: {
            vol: 1.4, layers: [
                { wave: 'noise', f: [14000, 5000], dur: .09, vol: 1.2, fade: 1 },
                { wave: 'noise', f: [6000, 420], at: .03, dur: 1, vol: .9, fade: 2.2 },
                { wave: 'square', f: [520, 45], bend: .6, dur: .75, vol: .55, fade: 1.6 }
            ]
        },
        hitWall: {
            vol: 1.4, layers: [
                { wave: 'square', f: [240, 60], dur: .16, vol: 1.1, fade: 1.2 },
                { wave: 'noise', f: [7000, 1600], dur: .14, fade: 1.2 },
                { wave: 'noise', f: [2600, 900], at: .13, dur: .12, vol: .6, fade: 1.6 },
                { wave: 'noise', f: [2200, 700], at: .27, dur: .14, vol: .45, fade: 1.6 },
                { wave: 'noise', f: [1800, 500], at: .46, dur: .18, vol: .35, fade: 1.6 },
                { wave: 'square', f: [420, 40], bend: .6, at: .06, dur: .8, vol: .35, fade: 1.6 }
            ]
        },
        survive: {
            vol: .95, layers: [
                { wave: 'square', duty: .25, notes: [72, 76, 79, 84, 79, 84], step: .085, dur: .8, fade: .8 },
                { wave: 'tri', notes: [48, 55, 60], step: .17, dur: .8, vol: .9, fade: .8 }
            ]
        },

        // 고기가 넘어가는 장면
        eruption: {
            vol: 1.5, layers: [
                { wave: 'noise', f: [1200, 5200], dur: .14, attack: .1, vol: .5, fade: .1 },
                { wave: 'noise', f: [7500, 500], at: .12, dur: 1.9, fade: 1.7 },
                { wave: 'square', f: [110, 32], at: .12, dur: 1.1, vol: .6, fade: 1.5, vibrato: [17, .1] },
                { wave: 'noise', f: [3200, 600], at: .75, dur: 1.1, vol: .45, fade: 1.6 }
            ]
        },
        drop: {
            vol: .6, layers: [
                { wave: 'square', duty: .25, f: [780, 280], dur: .22, fade: .6 },
                { wave: 'square', f: [240, 130], at: .25, dur: .07, vol: .9, fade: 1.3 },
                { wave: 'square', f: [220, 130], at: .41, dur: .06, vol: .6, fade: 1.3 }
            ]
        },
        snatch: {
            vol: .95, layers: [
                { wave: 'noise', f: [9000, 2500], dur: .06, vol: .9, fade: 1.6 },
                { wave: 'square', duty: .25, notes: [79, 84, 91], step: .05, at: .05, dur: .3, fade: 1.2 }
            ]
        },
        laugh: { vol: .8, layers: [0, .15, .3, .45].map((at, i) => ({ wave: 'square', duty: .25, f: [560 - i * 25, 380 - i * 20], at, dur: .11, fade: .7 })) },

        // 결과 창
        win: {
            vol: 1, layers: [
                { wave: 'square', duty: .25, notes: [67, 72, 76, 79, null, 76, 79, 79, 79], step: .11, dur: 1.45, fade: .6 },
                { wave: 'square', duty: .5, notes: [64, 67, 72, 76, null, 72, 76, 76, 76], step: .11, dur: 1.45, vol: .4, fade: .6 },
                { wave: 'tri', notes: [48, 48, 55, 55, null, 53, 60, 60, 60], step: .11, dur: 1.45, vol: .9, fade: .6 }
            ]
        },
        lose: {
            vol: .85, layers: [
                { wave: 'square', duty: .25, notes: [67, 66, 65, 64, 64, 64], step: .19, dur: 1.25, fade: .7, vibrato: [6, .015] },
                { wave: 'tri', notes: [48, 47, 46, 45, 45, 45], step: .19, dur: 1.25, vol: .9, fade: .7 }
            ]
        },
        draw: {
            vol: .85, layers: [
                { wave: 'square', duty: .25, notes: [72, 72, 71, 71, 72, 66, 66], step: .12, dur: 1, fade: .6 },
                { wave: 'tri', notes: [48, 48, 47, 47, 48, 42, 42], step: .12, dur: 1, vol: .9, fade: .6 }
            ]
        }
    };

    const pair = value => Array.isArray(value) ? value : [value, value];
    const pitch = note => 440 * Math.pow(2, (note - 69) / 12);

    /** 네모파와 톱니파가 꺾이는 곳을 둥글려 지글거리는 잡음을 없앱니다 */
    function soften(t, dt) {
        if (t < dt) { t /= dt; return t + t - t * t - 1; }
        if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
        return 0;
    }

    function addLayer(out, layer, seed) {
        const { wave, notes, step, dur, at = 0, vol = 1, attack = .002, fade = 1, duty = .5, bend = 1, vibrato, low } = layer;
        const [from, to] = pair(layer.f || 440);
        const count = Math.round(dur * SAMPLE_RATE), start = Math.round(at * SAMPLE_RATE);
        const [lowFrom, lowTo] = pair(low || 0);
        let phase = 0, held = 0, a = 0, b = 0;
        const random = () => (seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1;
        for (let i = 0; i < count; i++) {
            const t = i / SAMPLE_RATE, p = i / count;
            let f = notes ? 0 : from === to ? from : from * Math.pow(to / from, Math.pow(p, bend));
            if (notes) {
                const note = notes[Math.min(notes.length - 1, Math.floor(t / step))];
                if (note === null) continue;
                f = pitch(note);
            }
            if (vibrato) f *= 1 + vibrato[1] * Math.sin(2 * Math.PI * vibrato[0] * t);
            const dt = f / SAMPLE_RATE;
            phase += dt;
            const wrapped = phase >= 1;
            phase -= Math.floor(phase);
            let v;
            if (wave === 'noise') {
                if (wrapped || !i) held = random();
                v = held;
            } else if (wave === 'square') {
                v = (phase < duty ? 1 : -1) + soften(phase, dt) - soften((phase + 1 - duty) % 1, dt) + 1 - 2 * duty;
            } else if (wave === 'saw') v = 2 * phase - 1 - soften(phase, dt);
            else if (wave === 'tri') v = 1 - 4 * Math.abs(phase - .5);
            else v = Math.sin(2 * Math.PI * phase);
            if (low) {
                const k = 1 - Math.exp(-2 * Math.PI * lowFrom * Math.pow(lowTo / lowFrom, p) / SAMPLE_RATE);
                a += (v - a) * k;
                b += (a - b) * k;
                v = b;
            }
            const end = Math.min(1, (count - i) / 120); // 끝에서 딱 소리가 나지 않게
            out[start + i] += v * vol * Math.min(1, t / attack) * Math.pow(1 - p, fade) * end;
        }
    }

    /** 가장 큰 순간(0.04초)의 크기. 작은 스피커와 귀에 잘 안 들리는 낮은 소리는 덜 셉니다. */
    function loudness(data) {
        const size = Math.round(SAMPLE_RATE * .04), k = 1 - Math.exp(-2 * Math.PI * 250 / SAMPLE_RATE);
        let below = 0, sum = 0, most = 0;
        for (let i = 0; i < data.length; i++) {
            below += (data[i] - below) * k;
            sum += (data[i] - below) ** 2;
            if ((i + 1) % size && i + 1 < data.length) continue;
            most = Math.max(most, sum / size);
            sum = 0;
        }
        return Math.sqrt(most);
    }

    /** 층 하나만 만듭니다(음악의 음 하나) */
    function layer(options) {
        const out = new Float32Array(Math.ceil(options.dur * SAMPLE_RATE) + 1);
        addLayer(out, options, 7);
        return out;
    }

    /** 정한 크기로 맞춥니다. 너무 큰 순간은 부드럽게 눌러 1을 넘지 않게 합니다 */
    function level(out, vol) {
        const gain = LOUDNESS * vol / (loudness(out) || 1);
        for (let i = 0; i < out.length; i++) {
            const v = out[i] * gain, over = Math.abs(v) - .6;
            out[i] = over > 0 ? Math.sign(v) * (.6 + .35 * Math.tanh(over / .35)) : v;
        }
        return out;
    }

    function render({ vol = 1, layers }) {
        const seconds = Math.max(...layers.map(l => (l.at || 0) + l.dur));
        const out = new Float32Array(Math.ceil(seconds * SAMPLE_RATE) + 1);
        layers.forEach((one, i) => addLayer(out, one, 7 + i * 31));
        return level(out, vol);
    }

    return { SAMPLE_RATE, EFFECTS, render, layer, level, loudness };
});
