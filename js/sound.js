/**
 * 효과음 재생과 소리 끄는 버튼. 소리의 내용은 sound-effects.js에 있고, 배경음악은 music.js가 맡습니다.
 *
 *   Sound.play('jump', { pan: -.4 })   // pan은 왼쪽 -1에서 오른쪽 1. stop()이 있는 객체를 돌려줍니다
 *   Sound.hush()                       // 지금 나는 소리를 모두 멈춥니다(일시정지)
 *   Sound.volume('effects')            // 크기 0에서 1. 'effects'(효과음)와 'music'(음악)
 *   Sound.setVolume('music', .5)       // 바로 적용하고 브라우저에 저장합니다
 *   Sound.toggles.effects.off()        // 꺼져 있는지. flip()으로 끄고 켭니다
 *   Sound.buttons(['music', 'effects']) // 음악(N 키)과 효과음(M 키)을 끄는 버튼 묶음. 고른 값은 브라우저에 저장됩니다
 *
 * 끄거나 크기를 바꾸면 window에 'soundchange'를 알립니다.
 * 브라우저는 첫 클릭이나 키 입력 전에는 소리를 막습니다. 그 전에 낸 소리는 나중에 몰아서 나지 않게 버립니다.
 * 링크와 버튼의 소리는 여기서 한꺼번에 붙이므로 새 버튼을 만들어도 따로 할 일이 없습니다.
 */
const Sound = (() => {
    'use strict';

    // 아직 들어 보고 고르지 않아 꺼 두었습니다. true로 바꾸면 모든 소리와 끄는 버튼, 설정 창의 소리 조절이 함께 나옵니다
    const READY = false;

    const VARIED = new Set(['jump', 'jump2', 'land', 'slide', 'fire', 'wallSmall', 'move']); // 자주 나는 소리는 조금씩 다르게
    const OWN_SOUND = '.picker-card, .skin, .spot, .sound-toggle'; // 소리를 스스로 내는 버튼

    let context = null, limiter = null, unlockedAt = -Infinity;
    const buffers = {}, voices = new Set(), lastPlayed = {}, toggles = {}, listeners = [];

    // ---------- 크기 ----------

    const volumes = { effects: 1, music: 1 }, levels = {};
    try { Object.assign(volumes, JSON.parse(localStorage.getItem('volumes'))); } catch (error) { /* 저장을 막아 두었거나 깨진 값 */ }
    for (const kind in volumes) if (!(volumes[kind] >= 0 && volumes[kind] <= 1)) volumes[kind] = 1;
    const loudness = kind => volumes[kind] ** 2; // 귀에는 제곱으로 줄여야 고르게 줄어드는 것처럼 들립니다
    const changed = () => window.dispatchEvent(new Event('soundchange'));

    function setVolume(kind, value) {
        volumes[kind] = Math.min(1, Math.max(0, value));
        try { localStorage.setItem('volumes', JSON.stringify(volumes)); } catch (error) { /* 이번 화면에서만 적용됩니다 */ }
        if (context) levels[kind].gain.setTargetAtTime(loudness(kind), context.currentTime, .02);
        changed();
    }

    function buffer(name) {
        if (buffers[name]) return buffers[name];
        const data = SoundEffects.render(SoundEffects.EFFECTS[name]);
        const made = buffers[name] = new AudioBuffer({ length: data.length, sampleRate: SoundEffects.SAMPLE_RATE });
        made.copyToChannel(data, 0);
        return made;
    }

    /** 경기 중에 끊기지 않게, 한가할 때 하나씩 미리 만들어 둡니다 */
    function prepare(names) {
        if (!names.length || !window.AudioBuffer) return;
        setTimeout(() => { buffer(names[0]); prepare(names.slice(1)); }, 15);
    }

    function unlock() {
        if (!READY || !window.AudioContext) return;
        if (!context) {
            context = new AudioContext({ latencyHint: 'interactive' });
            limiter = context.createDynamicsCompressor(); // 여러 소리가 겹쳐도 찢어지지 않게
            limiter.threshold.value = -8;
            limiter.ratio.value = 12;
            limiter.attack.value = .002;
            limiter.release.value = .12;
            limiter.connect(context.destination);
            for (const kind in volumes) {
                levels[kind] = context.createGain();
                levels[kind].gain.value = loudness(kind);
                levels[kind].connect(limiter);
            }
            context.addEventListener('statechange', () => { if (output()) listeners.forEach(call => call()); });
        }
        if (context.state === 'running') return;
        unlockedAt = performance.now();
        context.resume().catch(() => {}); // 아직 허락되지 않은 입력이면 다음 입력에서 다시 합니다
    }

    /** 소리를 낼 수 있게 됐으면 오디오 장치와 음악을 이어 붙일 곳, 아니면 null */
    function output() { return context && context.state === 'running' ? { context, node: levels.music } : null; }

    const SILENT = { stop() {} };

    function play(name, { pan = 0 } = {}) {
        if (effects.off() || !context) return SILENT;
        if (context.state !== 'running' && performance.now() - unlockedAt > 250) return SILENT;
        const now = performance.now();
        if (now - lastPlayed[name] < 25) return SILENT;
        lastPlayed[name] = now;

        const source = context.createBufferSource(), gain = context.createGain();
        source.buffer = buffer(name);
        if (VARIED.has(name)) source.playbackRate.value = .96 + Math.random() * .08;
        source.connect(gain);
        if (pan && context.createStereoPanner) {
            const side = context.createStereoPanner();
            side.pan.value = pan;
            gain.connect(side).connect(levels.effects);
        } else gain.connect(levels.effects);
        const voice = {
            stop() {
                if (!voices.delete(voice)) return;
                gain.gain.setTargetAtTime(0, context.currentTime, .015);
                source.stop(context.currentTime + .1);
            }
        };
        source.onended = () => voices.delete(voice);
        voices.add(voice);
        source.start();
        return voice;
    }

    function hush() { [...voices].forEach(voice => voice.stop()); }

    // ---------- 소리 끄는 버튼 ----------

    const dots = rows => (rows || []).flatMap((row, y) => [...row].map((dot, x) => dot === '#' ? `M${x} ${y}h1v1h-1z` : '')).join('');

    /**
     * 끄고 켜는 버튼을 하나 더합니다. kind는 'effects'나 'music'입니다. 그림은 8x7 도트 두 겹이고, on과 off는 [늘 같은 색, 꺼지면 붉은 색]입니다.
     * 돌려준 객체의 off()로 꺼져 있는지 봅니다.
     */
    function addToggle({ kind, name, key, saved, on, off, change }) {
        let isOff = false;
        try { isOff = localStorage.getItem(saved) === '1'; } catch (error) { /* 저장을 막아 둔 브라우저 */ }
        const nodes = [];

        function show(node) {
            const label = `${name} ${isOff ? '켜기' : '끄기'} (${key.slice(3)})`;
            node.title = label;
            node.setAttribute('aria-label', label);
            node.classList.toggle('off', isOff);
            const [base, mark] = isOff ? off : on;
            node.querySelector('.base').setAttribute('d', dots(base));
            node.querySelector('.mark').setAttribute('d', dots(mark));
        }
        const toggle = {
            key,
            off: () => isOff,
            flip() {
                isOff = !isOff;
                try { localStorage.setItem(saved, isOff ? '1' : '0'); } catch (error) { /* 이번 화면에서만 적용됩니다 */ }
                nodes.forEach(show);
                change();
                changed();
            },
            button() {
                const node = document.createElement('button');
                node.type = 'button';
                node.className = 'sound-toggle';
                node.innerHTML = '<svg viewBox="0 0 8 7" shape-rendering="crispEdges" aria-hidden="true"><path class="base"/><path class="mark"/></svg>';
                node.addEventListener('click', e => {
                    toggle.flip();
                    if (e.detail) node.blur(); // 이어서 누른 스페이스가 이 버튼을 다시 누르지 않게
                });
                nodes.push(node);
                show(node);
                return node;
            }
        };
        if (READY) toggles[kind] = toggle;
        return toggle;
    }

    const SPEAKER = ['...#....', '..##....', '####....', '####....', '####....', '..##....', '...#....'];
    const WAVES = ['......#.', '.......#', '.....#.#', '.....#.#', '.....#.#', '.......#', '......#.'];
    const CROSS = ['........', '........', '.....#.#', '......#.', '.....#.#', '........', '........'];
    const effects = addToggle({
        kind: 'effects', name: '효과음', key: 'KeyM', saved: 'soundOff', on: [SPEAKER, WAVES], off: [SPEAKER, CROSS],
        change() { if (effects.off()) hush(); else play('select'); }
    });

    function buttons(kinds = ['music', 'effects']) {
        const group = document.createElement('div');
        group.className = 'sound-buttons';
        for (const kind of kinds) if (toggles[kind]) group.append(toggles[kind].button());
        return group;
    }

    // ---------- 모든 화면에 공통인 입력 ----------

    const control = e => {
        const node = e.target instanceof Element && e.target.closest('a[href], button');
        return node && !node.disabled && !node.matches(OWN_SOUND) ? node : null;
    };
    const press = node => play(node.matches('.corner, .back') ? 'cancel' : 'select');

    for (const type of ['pointerdown', 'pointerup', 'keydown', 'click']) window.addEventListener(type, unlock, true);

    let hovered = null, steppedAt = -Infinity;
    window.addEventListener('pointerover', e => {
        if (e.pointerType === 'touch') return;
        const node = control(e);
        if (node && node !== hovered) play('move');
        hovered = node;
    });
    // 마우스는 누르는 순간에 소리를 내야 다른 화면으로 넘어가며 끊기지 않습니다
    window.addEventListener('pointerdown', e => {
        const node = e.pointerType === 'mouse' && e.button === 0 && control(e);
        if (node) press(node);
    }, true);
    window.addEventListener('click', e => {
        const node = (e.pointerType !== 'mouse' || !e.detail) && control(e);
        if (node) press(node);
    }, true);
    window.addEventListener('keydown', e => {
        if (['Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) steppedAt = performance.now();
        const typing = e.target instanceof Element && e.target.matches('input:not([type=range]), textarea, select');
        if (typing || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
        for (const toggle of Object.values(toggles)) if (toggle.key === e.code) toggle.flip();
    }, true);
    window.addEventListener('focusin', e => { if (control(e) && performance.now() - steppedAt < 50) play('move'); });

    if (READY) prepare(Object.keys(SoundEffects.EFFECTS));

    return { ready: READY, play, hush, buttons, addToggle, toggles, volume: kind => volumes[kind], setVolume, output, wake: unlock, onReady(call) { listeners.push(call); } };
})();
