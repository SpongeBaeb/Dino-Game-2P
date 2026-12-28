// One dino runs with the meat, the other chases. Stealing the meat swaps the roles and the direction.
class MeatChase {
  constructor(red, blue, meat, ground) { this.redEl = red; this.blueEl = blue; this.meatEl = meat; this.groundEl = ground; }

  start() {
    this.reset();
    this.motion = matchMedia('(prefers-reduced-motion: reduce)');
    this.onMotion = () => {
      cancelAnimationFrame(this.raf);
      if (this.motion.matches) { this.reset(); this.draw(); return; }
      this.last = performance.now(); this.acc = 0;
      this.raf = requestAnimationFrame(this.tick);
    };
    this.motion.addEventListener('change', this.onMotion);
    this.onMotion();
  }
  stop() {
    cancelAnimationFrame(this.raf);
    this.motion.removeEventListener('change', this.onMotion);
  }
  tick = (now) => {
    this.acc += Math.min(0.05, (now - this.last) / 1000); this.last = now;
    while (this.acc >= 1 / 120) { this.step(1 / 120); this.acc -= 1 / 120; }
    this.draw();
    this.raf = requestAnimationFrame(this.tick);
  };

  // Red stays on the left and blue on the right. Whoever holds the meat runs away, so the
  // chase goes right while blue has it and left while red has it.
  reset() {
    this.FLOOR = 665; this.G = 1900; this.time = 0; this.scroll = 0; this.speed = 430;
    const dino = (home, phase) => ({ home, x: home, y: 580, vx: 0, vy: 0, a: 0, spin: 0, dir: 1, sq: 0, mode: 'run', t: 0, phase });
    this.red = dino(640, 0); this.blue = dino(970, 1.3);
    this.meat = { x: 0, y: 0, a: 0, spin: 0, flying: false, t: 0 };
    this.give(this.blue);
    this.carry();
  }
  give(d) {
    this.holder = d; this.chaser = d === this.red ? this.blue : this.red;
    this.way = d === this.blue ? 1 : -1;
    this.misses = 1 + Math.floor(Math.random() * 2);
    this.chaser.t = 0.7 + Math.random() * 0.4;
  }
  reach(d) { return Math.abs(Math.cos(d.a)) * 85 + Math.abs(Math.sin(d.a)) * 75; }
  mouth(d) {
    const c = Math.cos(d.a), s = Math.sin(d.a), hx = 70 * d.dir, hy = -20;
    return [d.x + hx * c - hy * s, d.y + hx * s + hy * c];
  }
  carry() { const m = this.meat; [m.x, m.y] = this.mouth(this.holder); m.a = this.holder.a; }

  run(d, dt) {
    const chasing = d === this.chaser, tau = Math.PI * 2;
    d.dir = this.way;
    d.phase += dt * 13;
    d.x += (d.home + Math.sin(this.time * 1.7 + d.home) * 18 - d.x) * Math.min(1, 3.5 * dt);
    d.y = this.FLOOR - 85 - Math.abs(Math.sin(d.phase)) * (chasing ? 16 : 24);
    d.a = this.way * 0.1 + Math.sin(d.phase) * (chasing ? 0.1 : 0.17);
    if (!chasing || this.meat.flying) return;
    d.t -= dt;
    d.sq = Math.max(0, 1 - d.t / 0.18);
    if (d.sq > 0) d.y = this.FLOOR - 85 * (1 - 0.3 * d.sq);
    if (d.t > 0) return;
    // Spring at the meat, roll once in the air, belly flop.
    const T = 0.6, h = this.holder, got = this.misses-- <= 0;
    const tx = got ? h.x : h.x - this.way * 190;
    d.sq = 0; d.a = 0; d.mode = 'air'; d.vx = (tx - d.x) / T; d.vy = -this.G * T / 2; d.spin = this.way * tau * 1.25 / T;
    if (!got && h.mode === 'run') Object.assign(h, { mode: 'air', a: 0, vx: this.way * 55, vy: -430, spin: 0 });
  }

  step(dt) {
    const m = this.meat, tau = Math.PI * 2;
    this.time += dt;
    this.speed += (this.way * 430 - this.speed) * Math.min(1, 5 * dt);
    this.scroll += this.speed * dt;
    for (const d of [this.red, this.blue]) {
      if (d.mode === 'run') { this.run(d, dt); continue; }
      if (d.mode === 'air') {
        d.vy += this.G * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.a += d.spin * dt;
        if (d.vy < 0 || d.y < this.FLOOR - this.reach(d)) continue;
        d.y = this.FLOOR - this.reach(d);
        if (!d.spin) { d.mode = 'run'; d.phase = 0; continue; }
        if (d.vy > 480) { d.vy *= -0.3; d.vx *= 0.3; d.spin *= 0.25; continue; }
        d.mode = 'flop'; d.t = 0.2;
        const side = Math.sin(d.a) >= 0 ? 1 : -1;
        d.up = Math.round((d.a - side * Math.PI / 2) / tau) * tau; d.rest = d.up + side * Math.PI / 2;
      }
      d.t -= dt;
      if (d.mode === 'flop') {
        // Lying down, the moving ground drags the body back.
        const drag = d.x - this.speed * 0.45 * dt;
        d.x = this.way > 0 ? Math.max(d.home - 20, drag) : Math.min(d.home + 20, drag);
        d.a += (d.rest - d.a) * Math.min(1, 18 * dt);
        d.y = this.FLOOR - this.reach(d);
        if (d.t <= 0) { d.mode = 'rise'; d.t = 0.18; d.from = d.a; }
      } else {
        const k = Math.min(1, 1 - d.t / 0.18);
        d.a = d.from + (d.up - d.from) * k;
        d.y = this.FLOOR - this.reach(d) - Math.sin(k * Math.PI) * 30;
        if (k === 1) { d.mode = 'run'; d.a = 0; d.phase = 0; if (d === this.chaser) d.t = 0.35 + Math.random() * 0.45; }
      }
    }

    const { red, blue } = this;
    if (!m.flying && Math.hypot(blue.x - red.x, blue.y - red.y) < 160) {
      // Caught. The meat pops up, both tumble apart, and the chaser lands with it.
      const next = this.chaser, T = 1.05;
      [[red, -1], [blue, 1]].forEach(([d, s]) => {
        const air = 0.42;
        d.mode = 'air'; d.sq = 0; d.vx = (d.home - d.x) / air; d.vy = -360; d.spin = s * 11;
      });
      m.flying = true; m.t = T;
      this.give(next); this.chaser.t = 1.5;
      m.vx = (next.home + this.way * 70 - m.x) / T; m.vy = (560 - m.y) / T - 1520 * T / 2; m.spin = this.way * tau / T;
    }
    if (m.flying) {
      m.t -= dt; m.vy += 1520 * dt; m.x += m.vx * dt; m.y += m.vy * dt; m.a += m.spin * dt;
      if (m.t <= 0.12) { const [x, y] = this.mouth(this.holder), k = Math.min(1, dt / Math.max(dt, m.t)); m.x += (x - m.x) * k; m.y += (y - m.y) * k; }
      if (m.t <= 0 && this.holder.mode === 'run') m.flying = false;
    }
    if (!m.flying) this.carry();
  }

  draw() {
    [[this.redEl, this.red], [this.blueEl, this.blue]].forEach(([el, d]) => {
      if (!el) return;
      el.classList.toggle('bite', d === this.holder && !this.meat.flying);
      el.style.transform = `translate(${d.x - 135}px, ${d.y - 125}px) rotate(${d.a}rad) scale(${d.dir * (1 + 0.16 * d.sq)}, ${1 - 0.3 * d.sq})`;
    });
    const m = this.meat;
    if (this.meatEl) {
      // While held, the meat is part of the biting sprite.
      this.meatEl.style.visibility = m.flying ? 'visible' : 'hidden';
      this.meatEl.style.transform = `translate(${m.x - 55}px, ${m.y - 35}px) rotate(${m.a}rad)`;
    }
    if (this.groundEl) this.groundEl.style.backgroundPositionX = `${-(this.scroll % 1280)}px`;
  }
}
