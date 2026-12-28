/**
 * 배경음악의 악보. 효과음과 같은 합성기(sound-effects.js)로 계산해 만들며, 다른 곳에서 가져온 곡이 아닙니다.
 *
 *   MusicTracks.TRACKS.day                 // { bpm, chords, lead, ... }
 *   MusicTracks.renderer(track)            // step()을 끝날 때까지 부르면 data에 이음매 없이 되풀이되는 소리가 담깁니다
 *
 * 한 마디는 8분음표 여덟 칸입니다. 가락은 'c5 - e5 .'처럼 적고, -는 앞 음을 끌고 .은 쉽니다.
 * chords는 마디마다 하나이고 단조는 m을 붙입니다. bass, stab, kick, snare, hat은 울리는 칸 번호입니다.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./sound-effects.js'));
    else root.MusicTracks = factory(root.SoundEffects);
})(typeof self !== 'undefined' ? self : this, function (SoundEffects) {
    'use strict';

    const TRACKS = {
        // 메뉴, 캐릭터 고르기, 로비, 결과: 통통 튀는 산책
        menu: {
            vol: .34, bpm: 126, duty: .25, bass: { 0: 0, 3: 7, 4: 12, 6: 7 }, stab: [2, 6], kick: [0, 4], snare: [], hat: [2, 6],
            chords: 'C Am F G C Am F G F G Em Am F G C G',
            lead: [
                'c5 - e5 g5 . e5 g5 .', 'a5 - g5 e5 . c5 e5 .', 'f5 - a5 g5 f5 e5 d5 .', 'g5 - d5 . b4 d5 g4 .',
                'c5 - e5 g5 . e5 c6 .', 'b5 a5 g5 e5 . g5 a5 .', 'a5 - f5 a5 g5 f5 e5 d5', 'd5 g4 b4 d5 g5 - . .',
                'a5 . a5 c6 . a5 f5 .', 'b5 . b5 d6 . b5 g5 .', 'g5 - b5 g5 e5 - g5 .', 'a5 - - e5 c5 - . .',
                'f5 a5 . f5 a5 . c6 .', 'g5 b5 . g5 b5 . d6 .', 'c6 - g5 e5 c5 e5 g5 e5', 'd5 - g5 - b5 - g5 .'
            ]
        },
        // 1라운드, 낮: 고기를 쫓아 달리는 곡
        day: {
            vol: .34, bpm: 152, duty: .25, bass: { 0: 0, 1: 12, 2: 0, 3: 12, 4: 0, 5: 12, 6: 7, 7: 12 }, stab: [1, 4, 7], kick: [0, 3, 4], snare: [2, 6], hat: [1, 3, 5, 7],
            chords: 'Am F C G Am F G E F G Am Am F G E E',
            lead: [
                'a4 . a4 c5 . e5 . a5', 'g5 . f5 . e5 f5 c5 .', 'g4 . g4 c5 . e5 . g5', 'f5 . e5 . d5 e5 b4 .',
                'a4 . a4 c5 . e5 . a5', 'c6 . b5 . a5 . f5 .', 'g5 - b4 d5 g5 - f5 d5', 'e5 - g#5 - b5 - e5 .',
                'a5 - . a5 g5 a5 . f5', 'b5 - . b5 a5 b5 . g5', 'c6 - b5 a5 e5 - a5 .', 'c6 b5 a5 e5 c5 e5 a5 .',
                'a5 - . a5 g5 a5 . f5', 'g5 - . g5 f5 g5 . d5', 'e5 . e5 . g#5 . g#5 .', 'b5 . b5 . g#5 b5 e5 .'
            ]
        },
        // 2라운드, 화산이 터진 뒤의 밤: 더 빠르고 긴장된 단조
        night: {
            vol: .34, bpm: 160, duty: .125, bass: { 0: 0, 1: 0, 2: 12, 3: 0, 4: 0, 5: 12, 6: 0, 7: 10 }, stab: [3, 6], kick: [0, 2, 4, 5], snare: [2, 6], hat: [1, 3, 5, 7],
            chords: 'Dm Bb C A Dm Bb Gm A Dm C Bb A Dm C Bb A',
            lead: [
                'd5 - - . f5 e5 d5 .', 'bb4 - - . d5 c5 bb4 .', 'c5 - - . e5 d5 c5 .', 'a4 - c#5 - e5 - . .',
                'd5 - f5 - a5 - f5 .', 'bb5 - a5 - f5 - d5 .', 'g5 - bb5 - a5 g5 f5 .', 'e5 - c#5 - a4 - . .',
                'a5 d5 f5 a5 d5 f5 a5 f5', 'g5 c5 e5 g5 c5 e5 g5 e5', 'f5 bb4 d5 f5 bb4 d5 f5 d5', 'e5 a4 c#5 e5 a4 c#5 e5 g5',
                'a5 d5 f5 a5 d5 f5 a5 f5', 'g5 c5 e5 g5 c5 e5 g5 e5', 'd6 - bb5 - f5 - d5 .', 'c#6 - a5 - e5 - c#5 .'
            ]
        }
    };

    const NAMES = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
    const shift = mark => mark === '#' ? 1 : mark === 'b' ? -1 : 0;

    /** 'g#5' -> 80 */
    function note(name) {
        const [, letter, mark, octave] = /^([a-g])([#b]?)(\d)$/.exec(name);
        return NAMES[letter] + shift(mark) + 12 * (Number(octave) + 1);
    }

    /** 'Bb', 'Am' -> { root: 낮은 으뜸음, third } */
    function chord(name) {
        const [, letter, mark, minor] = /^([A-G])([#b]?)(m?)$/.exec(name);
        const step = NAMES[letter.toLowerCase()] + shift(mark);
        return { root: 36 + step + (step < 4 ? 12 : 0), third: minor ? 3 : 4 };
    }

    /** 악보를 합성기의 층으로 풉니다. at은 초입니다 */
    function layers(track) {
        const step = 30 / track.bpm, out = [];
        const add = (bar, i, layer) => out.push({ at: (bar * 8 + i) * step, ...layer });
        const tone = (n, length, more) => ({ notes: [n], step: 9, dur: step * length, ...more });
        track.chords.split(' ').forEach((name, bar) => {
            const { root, third } = chord(name);
            for (const i in track.bass) add(bar, Number(i), tone(root + track.bass[i], .85, { wave: 'tri', vol: .85, fade: .5 }));
            for (const i of track.stab) for (const up of [third, 7]) add(bar, i, tone(root + 24 + up - (root > 43 ? 12 : 0), .45, { wave: 'square', duty: .25, vol: .1, fade: 1 }));
            for (const i of track.kick) add(bar, i, { wave: 'sine', f: [150, 45], dur: .12, vol: .8, fade: 1.2 });
            for (const i of track.snare) add(bar, i, { wave: 'noise', f: [7000, 2800], dur: .11, vol: .3, fade: 1.5 });
            for (const i of track.hat) add(bar, i, { wave: 'noise', f: 14000, dur: .03, vol: .12, fade: 1.6 });
            const cells = track.lead[bar].split(' ');
            cells.forEach((cell, i) => {
                if (cell === '-' || cell === '.') return;
                let length = 1;
                while (cells[i + length] === '-') length++;
                add(bar, i, tone(note(cell), length * .92, { wave: 'square', duty: track.duty, vol: .34, fade: .8, attack: .004 }));
            });
        });
        return out;
    }

    /** 음 하나씩 만들어 더합니다. 여러 번에 나눠 부를 수 있어 화면이 끊기지 않습니다 */
    function renderer(track) {
        const list = layers(track), made = {};
        const rate = SoundEffects.SAMPLE_RATE;
        const data = new Float32Array(Math.round(track.lead.length * 8 * 30 / track.bpm * rate));
        let next = 0;
        return {
            data,
            /** 음 하나를 더합니다. 다 끝났으면 false */
            step() {
                if (next === list.length) return false;
                const { at, ...layer } = list[next++];
                const key = JSON.stringify(layer);
                const sound = made[key] || (made[key] = SoundEffects.layer(layer)); // 같은 음은 한 번만 만듭니다
                const from = Math.round(at * rate);
                for (let i = 0; i < sound.length; i++) data[(from + i) % data.length] += sound[i];
                if (next === list.length) SoundEffects.level(data, track.vol);
                return true;
            }
        };
    }

    return { TRACKS, layers, renderer };
});
