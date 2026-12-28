// One dino runs with the meat, the other chases. The runner trips and drops the meat, the chaser
// catches up and takes it, and that swaps the roles and the direction.
class MeatChase {
  constructor({ red, blue, meat, dust, ground, hills }) {
    this.redEl = red; this.blueEl = blue; this.meatEl = meat; this.dustEl = dust;
    this.groundEl = ground; this.hillsEl = hills;
  }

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
    this.FLOOR = 665; this.time = 0; this.scroll = 0; this.speed = 480; this.dust = [];
    const dino = (home, phase) => ({ home, x: home, y: 580, vx: 0, a: 0.2, dir: 1, sx: 1, sy: 1, phase, puff: 0, skid: 0, down: 0 });
    this.red = dino(640, 0); this.blue = dino(970, 1.3);
    this.meat = { x: 0, y: 0, a: 0, vx: 0, vy: 0, spin: 0, dir: 1, loose: false, t: 0 };
    this.give(this.blue);
  }
  give(d) {
    this.holder = d; this.chaser = d === this.red ? this.blue : this.red;
    this.way = d === this.blue ? 1 : -1;
    this.misses = 1 + Math.floor(Math.random() * 2);
    this.surge = false; this.t = 1.1 + Math.random() * 0.5;
  }
  mouth(d) {
    // Two frames of the run sit one pixel lower, and the meat in the biting sprite with them.
    const c = Math.cos(d.a), s = Math.sin(d.a), hx = 70 * d.dir * d.sx, hy = (this.frame(d) % 3 === 1 ? -10 : -20) * d.sy;
    return [d.x + hx * c - hy * s, d.y + hx * s + hy * c];
  }

  frame(d) { return Math.floor(d.phase / (Math.PI * 2) * 6) % 6; }

  run(d, dt) {
    const chasing = d === this.chaser, grabbing = chasing && this.meat.loose, surging = chasing && (this.surge || grabbing);
    if (d.down > 0) this.lie(d, dt);
    else if (d.skid > 0) {
      // Heels dug in, still facing the old way, leaning back against the slide.
      d.skid -= dt;
      d.x += d.vx * dt; d.vx *= Math.exp(-5 * dt);
      d.a += (-d.dir * 0.3 - d.a) * Math.min(1, 16 * dt);
      d.sx += (0.94 - d.sx) * Math.min(1, 14 * dt); d.sy = 2 - d.sx;
      d.y = this.FLOOR - 82;
      if (d.skid <= 0) { d.dir = this.way; d.a = 0; d.vx = 0; }
    } else {
      // Full sprint: the legs, the bounce and the stretch share one phase, so every push shows.
      d.phase += dt * (surging ? 29 : 25);
      const air = Math.abs(Math.cos(d.phase));
      const goal = grabbing ? this.meat.x - this.way * 80 : surging ? this.holder.x - this.way * 200 : d.home + Math.sin(this.time * 2.3 + d.home) * 16;
      const k = grabbing ? 22 : surging ? 60 : 34;
      d.vx += ((goal - d.x) * k - d.vx * 2 * Math.sqrt(k)) * dt; d.x += d.vx * dt;
      const lean = d.dir * ((surging ? 0.32 : chasing ? 0.24 : 0.18) + (air - 0.5) * 0.05);
      d.a += (lean - d.a) * Math.min(1, 18 * dt);
      d.sx = 0.98 + 0.08 * air; d.sy = 1.03 - 0.07 * air;
      d.y = this.FLOOR - 83 - air * 10;
    }
    d.puff -= dt;
    if (d.puff <= 0 && !(d.down > 0.75)) {
      d.puff = d.skid > 0 ? 0.03 : 0.1;
      const slide = Math.sign(this.speed) || 1;
      this.dust.push({ x: d.x - (d.skid > 0 ? -d.dir * 30 : d.dir * 55), y: this.FLOOR - 8, vx: -slide * (120 + Math.random() * 160), vy: -40 - Math.random() * 90, t: 0, life: 0.3 + Math.random() * 0.2, size: Math.random() < 0.5 ? 20 : 10 });
    }
  }

  // Flat on its face: falls, slides to a stop on the ground, then gets up and joins the chase.
  lie(d, dt) {
    const FALL = 0.3, RISE = 1.1, UP = 1.4, flat = d.dir * 1.42, low = this.FLOOR - 58, was = d.down;
    d.down += dt; d.vx *= Math.exp(-5 * dt);
    d.x += (d.vx - this.speed) * dt;
    d.phase += dt * (d.down < RISE ? 5 : 20);
    if (d.down < FALL) {
      const p = d.down / FALL;
      d.a = d.from.a + (flat - d.from.a) * p * p;
      d.y = d.from.y + (low - d.from.y) * p * p - Math.sin(p * Math.PI) * 24;
    } else if (d.down < RISE) {
      if (was < FALL) { d.sx = 0.8; for (let i = 0; i < 9; i++) this.kick(d.x + d.dir * (Math.random() * 130 - 40), (Math.random() - 0.5) * 420, 90); }
      const p = Math.min(1, (d.down - FALL) / 0.2);
      d.a = flat; d.y = low - Math.sin(p * Math.PI) * 12;
      d.sx += (1 - d.sx) * Math.min(1, 14 * dt);
    } else {
      const p = Math.min(1, (d.down - RISE) / (UP - RISE));
      d.a = flat * (1 - p) * (1 - p);
      d.y = low + (this.FLOOR - 83 - low) * p - Math.sin(p * Math.PI) * 26;
      if (p === 1) { d.down = 0; d.dir = this.way; d.vx = -this.speed; }
    }
    d.sy = 2 - d.sx;
  }
  kick(x, vx, up) {
    this.dust.push({ x, y: this.FLOOR - 8, vx: vx - this.speed * 0.5, vy: -up - Math.random() * 120, t: 0, life: 0.3 + Math.random() * 0.25, size: Math.random() < 0.6 ? 20 : 10 });
  }

  step(dt) {
    const m = this.meat;
    this.time += dt;
    // The view stops where the runner fell, so the chaser visibly closes in.
    this.speed += ((m.loose ? 0 : this.way * 480) - this.speed) * Math.min(1, 6 * dt);
    this.scroll += this.speed * dt;
    this.run(this.holder, dt); this.run(this.chaser, dt);
    for (const p of this.dust) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    this.dust = this.dust.filter((p) => p.t < p.life);

    if (m.loose) {
      m.t -= dt; m.vy += 1520 * dt; m.x += (m.vx - this.speed) * dt; m.y += m.vy * dt; m.a += m.spin * dt;
      if (m.y > this.FLOOR - 35 && m.vy > 0) { m.y = this.FLOOR - 35; m.vy = -480; this.kick(m.x - 20, -120, 40); this.kick(m.x + 20, 120, 40); }
      if (m.t <= 0.12) {
        const [x, y] = this.mouth(this.chaser), k = Math.min(1, dt / Math.max(dt, m.t));
        m.x += (x - m.x) * k; m.y += (y - m.y) * k; m.a += (this.chaser.a + m.turns - m.a) * k;
      }
      if (m.t <= 0) this.grab();
    } else {
      this.t -= dt;
      if (this.t <= 0) {
        if (this.surge) { this.surge = false; this.misses--; this.t = 0.8 + Math.random() * 0.5; }
        else if (this.misses > 0) { this.surge = true; this.t = 0.65; }
        else this.trip();
      }
    }
    if (!m.loose) { [m.x, m.y] = this.mouth(this.holder); m.a = this.holder.a; }
  }
  // The runner trips over its own feet. The meat pops out, over its back, and bounces in the chaser's path.
  trip() {
    const m = this.meat, d = this.holder, T = 1;
    [m.x, m.y] = this.mouth(d); m.a = d.a; m.dir = d.dir;
    m.loose = true; m.t = T; m.vx = -this.way * 175; m.vy = -420;
    m.turns = -this.way * Math.PI * 2; m.spin = m.turns / T;
    d.down = 0.001; d.from = { a: d.a, y: d.y }; d.vx = this.way * 480; d.skid = 0;
  }
  // The chaser has it: it skids, turns round and runs off the other way.
  grab() {
    const d = this.chaser;
    this.meat.loose = false;
    d.vx = this.way * 60; d.skid = 0.26;
    this.give(d);
  }

  draw() {
    const m = this.meat;
    [[this.redEl, this.red], [this.blueEl, this.blue]].forEach(([el, d]) => {
      const bite = d === this.holder && !m.loose, gape = !bite && (m.loose || this.surge || d.down > 0);
      el.classList.toggle('bite', bite);
      el.classList.toggle('gape', gape);
      el.style.backgroundPositionX = `${-this.frame(d) * (bite || gape ? 280 : 240)}px`;
      el.style.transform = `translate(${d.x - 135}px, ${d.y - 125}px) rotate(${d.a}rad) scale(${d.dir * d.sx}, ${d.sy})`;
    });
    // While held, the meat is part of the biting sprite.
    this.meatEl.style.visibility = m.loose ? 'visible' : 'hidden';
    this.meatEl.style.transform = `translate(${m.x - 55}px, ${m.y - 35}px) rotate(${m.a}rad) scaleX(${m.dir})`;
    // The hills pass far slower than the ground, which puts them in the distance.
    const loop = (x, size) => -(((x % size) + size) % size);
    this.groundEl.style.transform = `translateX(${loop(this.scroll, 1280)}px)`;
    this.hillsEl.style.transform = `translateX(calc(${loop(this.scroll * 0.15, 3000)}px * var(--k)))`;
    const g = this.dustEl.getContext('2d'), top = 720 - this.dustEl.height;
    g.clearRect(0, 0, this.dustEl.width, this.dustEl.height);
    g.fillStyle = '#e9d3a8';
    for (const p of this.dust) {
      const size = p.t > p.life * 0.6 ? 10 : p.size;
      g.fillRect(Math.round((p.x - size / 2) / 10) * 10, Math.round((p.y - top - size / 2) / 10) * 10, size, size);
    }
  }
}
