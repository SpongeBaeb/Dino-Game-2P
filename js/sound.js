/**
 * 소리 재생과 소리 끄는 버튼. 소리의 내용은 sound-effects.js에 있습니다.
 *
 *   Sound.play('jump', { pan: -.4 })   // pan은 왼쪽 -1에서 오른쪽 1. stop()이 있는 객체를 돌려줍니다
 *   Sound.hush()                       // 지금 나는 소리를 모두 멈춥니다(일시정지)
 *   Sound.button()                     // 소리 끄는 버튼. M 키와 같고, 고른 값은 브라우저에 저장됩니다
 *
 * 브라우저는 첫 클릭이나 키 입력 전에는 소리를 막습니다. 그 전에 낸 소리는 나중에 몰아서 나지 않게 버립니다.
 * 링크와 버튼의 소리는 여기서 한꺼번에 붙이므로 새 버튼을 만들어도 따로 할 일이 없습니다.
 */
const Sound = (() => {
    'use strict';

    const KEY = 'soundOff';
    const VARIED = new Set(['jump', 'jump2', 'land', 'slide', 'fire', 'wallSmall', 'move']); // 자주 나는 소리는 조금씩 다르게
    const OWN_SOUND = '.picker-card, .skin, .spot, .sound-toggle'; // 소리를 스스로 내는 버튼

    let muted = false;
    try { muted = localStorage.getItem(KEY) === '1'; } catch (error) { /* 저장을 막아 둔 브라우저 */ }

    let context = null, master = null, unlockedAt = -Infinity;
    const buffers = {}, voices = new Set(), lastPlayed = {}, buttons = new Set();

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
        if (!window.AudioContext) return;
        if (!context) {
            context = new AudioContext({ latencyHint: 'interactive' });
            const limiter = context.createDynamicsCompressor(); // 여러 소리가 겹쳐도 찢어지지 않게
            limiter.threshold.value = -8;
            limiter.ratio.value = 12;
            limiter.attack.value = .002;
            limiter.release.value = .12;
            master = context.createGain();
            master.gain.value = muted ? 0 : 1;
            master.connect(limiter).connect(context.destination);
        }
        if (context.state === 'running') return;
        unlockedAt = performance.now();
        context.resume().catch(() => {}); // 아직 허락되지 않은 입력이면 다음 입력에서 다시 합니다
    }

    const SILENT = { stop() {} };

    function play(name, { pan = 0 } = {}) {
        if (muted || !context) return SILENT;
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
            gain.connect(side).connect(master);
        } else gain.connect(master);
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

    function setMuted(value) {
        muted = value;
        try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch (error) { /* 이번 화면에서만 적용됩니다 */ }
        if (master) master.gain.setTargetAtTime(muted ? 0 : 1, context.currentTime, .01);
        if (muted) hush();
        else play('select');
        buttons.forEach(show);
    }

    // ---------- 소리 끄는 버튼 ----------

    const SPEAKER = ['...#....', '..##....', '####....', '####....', '####....', '..##....', '...#....'];
    const WAVES = ['......#.', '.......#', '.....#.#', '.....#.#', '.....#.#', '.......#', '......#.'];
    const CROSS = ['........', '........', '.....#.#', '......#.', '.....#.#', '........', '........'];
    const dots = rows => rows.flatMap((row, y) => [...row].map((dot, x) => dot === '#' ? `M${x} ${y}h1v1h-1z` : '')).join('');

    function show(button) {
        const name = muted ? '소리 켜기 (M)' : '소리 끄기 (M)';
        button.title = name;
        button.setAttribute('aria-label', name);
        button.classList.toggle('off', muted);
        button.querySelector('.waves').setAttribute('d', dots(muted ? CROSS : WAVES));
    }

    function button() {
        const node = document.createElement('button');
        node.type = 'button';
        node.className = 'sound-toggle';
        node.innerHTML = `<svg viewBox="0 0 8 7" shape-rendering="crispEdges" aria-hidden="true"><path d="${dots(SPEAKER)}"/><path class="waves"/></svg>`;
        node.addEventListener('click', e => {
            setMuted(!muted);
            if (e.detail) node.blur(); // 이어서 누른 스페이스가 이 버튼을 다시 누르지 않게
        });
        buttons.add(node);
        show(node);
        return node;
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
        const typing = e.target instanceof Element && e.target.matches('input, textarea, select');
        if (e.code === 'KeyM' && !typing && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) setMuted(!muted);
    }, true);
    window.addEventListener('focusin', e => { if (control(e) && performance.now() - steppedAt < 50) play('move'); });

    prepare(Object.keys(SoundEffects.EFFECTS));

    return { play, hush, button };
})();
