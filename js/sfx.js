/**
 * DinoJam 레트로 효과음 모듈 (Web Audio API)
 *
 * 외부 오디오 파일 없이 발진기와 노이즈 버퍼로 가벼운 효과음을 합성합니다.
 * 첫 사용자 입력(클릭·터치·키 입력)에서 오디오 컨텍스트를 안전하게 열고,
 * 음소거 상태는 localStorage(dinojam.muted)에 저장합니다.
 */
const SFX = (() => {
    'use strict';

    const STORE_KEY = 'dinojam.muted';
    const MASTER_GAIN = 0.24;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;

    let ctx = null;
    let master = null;
    let noiseBuffer = null;
    let isMuted = loadMuted();

    function loadMuted() {
        try { return localStorage.getItem(STORE_KEY) === '1'; }
        catch (error) { return false; }
    }

    function saveMuted(value) {
        try { localStorage.setItem(STORE_KEY, value ? '1' : '0'); }
        catch (error) { /* 저장소를 못 쓰는 브라우저에서는 현재 탭에만 적용됩니다 */ }
    }

    function ensure() {
        if (!AudioCtx) return null;
        if (!ctx) {
            try {
                ctx = new AudioCtx();
                master = ctx.createGain();
                master.gain.value = isMuted ? 0 : MASTER_GAIN;
                master.connect(ctx.destination);
            } catch (error) {
                return null;
            }
        }
        if (ctx.state === 'suspended') {
            ctx.resume().catch(() => {});
        }
        return ctx;
    }

    function unlock() {
        ensure();
    }
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });

    function ready() {
        if (isMuted) return null;
        const c = ensure();
        if (!c || c.state !== 'running') return null;
        return c;
    }

    function getNoise(c) {
        if (noiseBuffer) return noiseBuffer;
        const len = Math.floor(c.sampleRate * 0.6);
        const buf = c.createBuffer(1, len, c.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        noiseBuffer = buf;
        return buf;
    }

    /** 단음 톤 재생. from→to 주파수 이동과 지수 감쇠 엔벨로프를 지원합니다. */
    function tone({ type = 'square', from, to = from, dur = 0.1, vol = 0.4, delay = 0 }) {
        const c = ready();
        if (!c) return;
        const start = c.currentTime + delay;
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(Math.max(20, from), start);
        if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + dur);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(vol, start + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        osc.connect(gain);
        gain.connect(master);
        osc.start(start);
        osc.stop(start + dur + 0.02);
    }

    /** 필터를 거친 노이즈 버스트 재생. 폭발·불꽃·파쇄음에 사용합니다. */
    function noise({ dur = 0.16, vol = 0.35, filter = 'lowpass', freq = 1200, endFreq = 200, delay = 0 }) {
        const c = ready();
        if (!c) return;
        const start = c.currentTime + delay;
        const src = c.createBufferSource();
        src.buffer = getNoise(c);
        const biq = c.createBiquadFilter();
        biq.type = filter;
        biq.frequency.setValueAtTime(freq, start);
        if (endFreq !== freq) biq.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), start + dur);
        const gain = c.createGain();
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(vol, start + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        src.connect(biq);
        biq.connect(gain);
        gain.connect(master);
        src.start(start);
        src.stop(start + dur + 0.02);
    }

    function setMuted(value) {
        isMuted = Boolean(value);
        saveMuted(isMuted);
        if (master && ctx) master.gain.setValueAtTime(isMuted ? 0 : MASTER_GAIN, ctx.currentTime);
        return isMuted;
    }

    function toggle() {
        const next = setMuted(!isMuted);
        if (!next) {
            ensure();
            uiConfirm();
        }
        return next;
    }

    // ---------- 게임 효과음 ----------

    function jump() {
        tone({ type: 'square', from: 220, to: 520, dur: 0.11, vol: 0.3 });
    }

    function doubleJump() {
        tone({ type: 'square', from: 360, to: 760, dur: 0.12, vol: 0.3 });
        tone({ type: 'triangle', from: 540, to: 920, dur: 0.1, vol: 0.2, delay: 0.04 });
    }

    function slide() {
        noise({ dur: 0.09, vol: 0.18, filter: 'bandpass', freq: 1400, endFreq: 500 });
    }

    function fire() {
        noise({ dur: 0.16, vol: 0.34, filter: 'lowpass', freq: 1800, endFreq: 260 });
        tone({ type: 'sawtooth', from: 340, to: 110, dur: 0.14, vol: 0.22 });
    }

    function wallSmall() {
        tone({ type: 'triangle', from: 160, to: 70, dur: 0.12, vol: 0.45 });
        noise({ dur: 0.08, vol: 0.22, filter: 'lowpass', freq: 600, endFreq: 180 });
    }

    function wallBig() {
        tone({ type: 'triangle', from: 130, to: 48, dur: 0.2, vol: 0.55 });
        tone({ type: 'square', from: 95, to: 42, dur: 0.18, vol: 0.28, delay: 0.02 });
        noise({ dur: 0.16, vol: 0.3, filter: 'lowpass', freq: 700, endFreq: 140 });
    }

    function chargeReady() {
        tone({ type: 'square', from: 660, to: 660, dur: 0.055, vol: 0.22 });
        tone({ type: 'square', from: 880, to: 880, dur: 0.09, vol: 0.25, delay: 0.05 });
    }

    function hitFire() {
        noise({ dur: 0.38, vol: 0.5, filter: 'lowpass', freq: 1400, endFreq: 110 });
        tone({ type: 'sawtooth', from: 190, to: 42, dur: 0.32, vol: 0.42 });
    }

    function hitWall() {
        noise({ dur: 0.26, vol: 0.45, filter: 'bandpass', freq: 900, endFreq: 180 });
        tone({ type: 'square', from: 150, to: 46, dur: 0.22, vol: 0.4 });
    }

    function eruption() {
        noise({ dur: 0.55, vol: 0.55, filter: 'lowpass', freq: 520, endFreq: 80 });
        tone({ type: 'sawtooth', from: 88, to: 32, dur: 0.5, vol: 0.35 });
    }

    function snatch() {
        tone({ type: 'square', from: 420, to: 720, dur: 0.07, vol: 0.24 });
        tone({ type: 'square', from: 720, to: 980, dur: 0.09, vol: 0.26, delay: 0.06 });
    }

    function count(n) {
        if (n > 0) tone({ type: 'square', from: 440, to: 440, dur: 0.1, vol: 0.24 });
        else tone({ type: 'square', from: 880, to: 990, dur: 0.22, vol: 0.3 });
    }

    function win() {
        [523, 659, 784, 1047].forEach((freq, i) => {
            tone({ type: 'square', from: freq, to: freq, dur: i === 3 ? 0.28 : 0.11, vol: 0.24, delay: i * 0.09 });
        });
    }

    function lose() {
        [392, 349, 311, 262].forEach((freq, i) => {
            tone({ type: 'triangle', from: freq, to: freq * 0.96, dur: i === 3 ? 0.3 : 0.13, vol: 0.34, delay: i * 0.11 });
        });
    }

    function draw() {
        [440, 440, 392].forEach((freq, i) => {
            tone({ type: 'square', from: freq, to: freq, dur: i === 2 ? 0.22 : 0.1, vol: 0.2, delay: i * 0.12 });
        });
    }

    function uiMove() {
        tone({ type: 'square', from: 520, to: 620, dur: 0.04, vol: 0.16 });
    }

    function uiConfirm() {
        tone({ type: 'square', from: 587, to: 880, dur: 0.08, vol: 0.22 });
    }

    function uiCancel() {
        tone({ type: 'square', from: 330, to: 220, dur: 0.08, vol: 0.2 });
    }

    return {
        muted: () => isMuted,
        setMuted,
        toggle,
        jump, doubleJump, slide,
        fire, wallSmall, wallBig, chargeReady,
        hitFire, hitWall, eruption, snatch,
        count, win, lose, draw,
        uiMove, uiConfirm, uiCancel
    };
})();
