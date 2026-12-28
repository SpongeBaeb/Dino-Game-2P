/**
 * 배경음악 재생과 음악 끄는 버튼. 곡은 music-tracks.js에 있고, 오디오 장치는 sound.js의 것을 함께 씁니다.
 *
 *   Music.play('day')      // 'menu' | 'day' | 'night'. 이미 나는 곡이면 그대로 둡니다. 매 장면 불러도 됩니다
 *   Music.play('menu', { after: 2 })   // 2초 뒤에 시작
 *   Music.stop()           // 맞는 순간처럼 뚝 끊습니다
 *   Music.hurry(true)      // 시간이 얼마 안 남으면 빨라집니다
 *   Music.pause(), Music.resume()
 */
const Music = (() => {
    'use strict';

    const HURRY_RATE = 1.122; // 온음 하나만큼 높고 빠르게
    const PLACE = 'musicPlace'; // 메뉴끼리 옮겨 다닐 때 곡이 처음부터 다시 시작하지 않게 자리를 적어 둡니다

    const buffers = {}, waiting = {};
    let wanted = null, startAt = 0, timer = 0; // 틀고 싶은 곡
    let voice = null;                          // { name, source, gain, from, offset } 지금 나는 곡
    let place = { name: null, offset: 0 };     // 멈춘 자리
    let rate = 1, paused = false;

    /** 곡을 조금씩 나눠 만듭니다. 다 되면 틀 곡이 있는지 다시 봅니다 */
    function prepare(name) {
        if (!Sound.ready || buffers[name] || waiting[name] || !window.AudioBuffer) return;
        waiting[name] = true;
        const work = MusicTracks.renderer(MusicTracks.TRACKS[name]);
        const slice = () => {
            const until = performance.now() + 5;
            while (performance.now() < until) {
                if (work.step()) continue;
                const buffer = new AudioBuffer({ length: work.data.length, sampleRate: SoundEffects.SAMPLE_RATE });
                buffer.copyToChannel(work.data, 0);
                buffers[name] = buffer;
                update();
                return;
            }
            setTimeout(slice, 12);
        };
        slice();
    }

    function position() {
        const { source, from, offset } = voice;
        return (offset + (Sound.output().context.currentTime - from) * voice.rate) % source.buffer.duration;
    }

    function silence(fade) {
        if (!voice) return;
        const { source, gain, name } = voice, now = Sound.output().context.currentTime;
        place = { name, offset: position() };
        gain.gain.setTargetAtTime(0, now, fade / 4);
        source.stop(now + fade);
        voice = null;
    }

    /** 원하는 상태와 지금 나는 소리를 맞춥니다 */
    function update() {
        const output = Sound.output();
        const name = paused || document.hidden || toggle.off() ? null : wanted;
        if (voice && voice.name !== name) silence(.12);
        if (!name || voice || !output || !buffers[name]) return;
        clearTimeout(timer);
        const wait = startAt - performance.now();
        if (wait > 0) {
            timer = setTimeout(update, wait);
            return;
        }
        const { context, node } = output;
        const source = context.createBufferSource(), gain = context.createGain();
        const offset = place.name === name ? place.offset % buffers[name].duration : 0;
        source.buffer = buffers[name];
        source.loop = true;
        source.playbackRate.value = rate;
        gain.gain.value = 0;
        gain.gain.setTargetAtTime(1, context.currentTime, offset ? .06 : .01);
        source.connect(gain).connect(node);
        source.start(0, offset);
        voice = { name, source, gain, from: context.currentTime, offset, rate };
    }

    function play(name, { after = 0 } = {}) {
        if (wanted === name) return;
        wanted = name;
        startAt = performance.now() + after * 1000;
        rate = 1;
        if (place.name !== name) place = { name: null, offset: 0 };
        prepare(name);
        update();
    }

    function stop() {
        if (!wanted) return;
        wanted = null;
        silence(.05);
        place = { name: null, offset: 0 };
    }

    function hurry(on) {
        const next = on ? HURRY_RATE : 1;
        if (next === rate) return;
        rate = next;
        if (!voice) return;
        voice.offset = position();
        voice.from = Sound.output().context.currentTime;
        voice.rate = voice.source.playbackRate.value = rate;
    }

    function pause() { paused = true; update(); }
    function resume() { paused = false; update(); }

    const NOTE = ['...####.', '...#..#.', '...#..#.', '...#..#.', '.###.##.', '.###.##.', '........'];
    const NOTE_OFF = ['...####.', '...#..#.', '...#....', '...#.#.#', '.###..#.', '.###.#.#', '........'];
    const toggle = Sound.addToggle({ kind: 'music', name: '음악', key: 'KeyN', saved: 'musicOff', on: ['', NOTE], off: ['', NOTE_OFF], change: update });

    try {
        const last = JSON.parse(sessionStorage.getItem(PLACE));
        if (last && Date.now() - last.at < 4000) {
            place = last;
            Sound.wake(); // 같은 사이트 안에서 옮겨 왔으면 브라우저가 바로 허락하기도 합니다
        }
    } catch (error) { /* 저장을 막아 둔 브라우저 */ }
    window.addEventListener('pagehide', () => {
        if (voice) silence(.02);
        try { sessionStorage.setItem(PLACE, JSON.stringify({ ...place, at: Date.now() })); } catch (error) { /* 다음 화면에서 처음부터 */ }
    });
    document.addEventListener('visibilitychange', update);
    Sound.onReady(update);

    return { play, stop, hurry, pause, resume, prepare };
})();
