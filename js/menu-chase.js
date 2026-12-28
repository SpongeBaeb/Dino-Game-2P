// One dino runs with the meat, the other chases. The runner trips and drops the meat, the chaser
// catches up and takes it, and that swaps the roles and the direction.
class MeatChase {
  // Outline corners that can touch the ground, measured from the sprite's pivot: heel, toe, then the snout's
  // lower and upper corner. open and shut are run frame 3, flat is the drawing with the snout
  // squashed against the ground (dino lying at a right angle).
  static RED = { open: [[-65, 75], [35, 75], [75, -35], [75, -75]], shut: [[-65, 75], [35, 75], [75, -5], [75, -75]], flat: [[-65, 75], [35, 75], [45, 25], [45, -105]] };
  static BLUE = { open: [[-65, 75], [35, 75], [55, -35], [55, -65]], shut: [[-65, 75], [35, 75], [55, -5], [55, -65]], flat: [[-65, 75], [35, 75], [35, 25], [35, -105]] };
  static MEAT = [[-55, 25], [-25, 35], [25, 35], [55, 25], [55, -25], [25, -35], [-25, -35], [-55, -25]];
  static FALL = 0.3;
  static RISE = 1.1;

  constructor({ red, blue, meat, dust, ground, hills, chunk }) {
    this.redEl = red; this.blueEl = blue; this.meatEl = meat; this.dustEl = dust;
    this.groundEl = ground; this.hillsEl = hills; this.chunkEl = chunk;
    const g = chunk.getContext('2d');
    ['.ooooo.', 'ooyyyoo', 'oyyyyyo', 'oyyyyoo', 'ooyyoo.', '.oooo..'].forEach((row, y) => [...row].forEach((c, x) => {
      if (c === '.') return;
      g.fillStyle = c === 'o' ? '#14283f' : '#ffd23f';
      g.fillRect(x, y, 1, 1);
    }));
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
    const dino = (home, phase, body) => ({ body, home, x: home, y: 580, vx: 0, a: 0.2, dir: 1, sx: 1, sy: 1, phase, puff: 0, skid: 0, down: 0, leap: null, chew: 0 });
    this.red = dino(640, 0, MeatChase.RED); this.blue = dino(970, 1.3, MeatChase.BLUE);
    this.meat = { x: 0, y: 0, a: 0, vx: 0, vy: 0, spin: 0, dir: 1, loose: false, t: 0 };
    this.give(this.blue);
    if (this.wish) { const { on } = this.wish; this.wish = null; on.land(); }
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

  // How far below its pivot a turned outline reaches.
  reach(points, { a, dir, sx = 1, sy = 1 }) {
    return Math.max(...points.map(([x, y]) => x * dir * sx * Math.sin(a) + y * sy * Math.cos(a)));
  }
  frame(d) { return Math.floor(d.phase / (Math.PI * 2) * 6) % 6; }

  run(d, dt) {
    const chasing = d === this.chaser, grabbing = chasing && this.meat.loose, surging = chasing && (this.surge || grabbing);
    d.chew -= dt;
    if (d.leap) { this.fly(d, dt); return; }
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

  // Falls flat on its face, which squashes the snout, slides to a stop, then peels the snout off, gets up and
  // joins the chase. The height always
  // comes from the outline, so no part of it sinks into the ground.
  lie(d, dt) {
    const FALL = MeatChase.FALL, RISE = MeatChase.RISE, UP = 1.4, flat = d.dir * Math.PI / 2, was = d.down;
    d.down += dt; d.vx *= Math.exp(-5 * dt);
    d.x += (d.vx - this.speed) * dt;
    let lift = 0, shape = d.body.open;
    if (d.down < FALL) {
      const p = d.down / FALL;
      d.a = d.from.a + (flat - d.from.a) * p * p;
      lift = d.from.lift * (1 - p) + Math.sin(p * Math.PI) * 24;
    } else if (d.down < RISE) {
      if (was < FALL) { d.sx = 0.75; d.boing = 0; for (let i = 0; i < 9; i++) this.kick(d.x + d.dir * (Math.random() * 130 - 40), (Math.random() - 0.5) * 420, 90); }
      // The squash springs back a little, then the stuck snout stretches just before it comes loose.
      shape = d.body.flat; d.a = flat;
      this.spring(d, d.down > RISE - 0.16 ? 1.2 : 1, dt);
    } else {
      shape = d.body.shut;
      if (was < RISE) { d.sx = 0.75; d.boing = 0; }
      this.spring(d, 1, dt);
      const p = Math.min(1, (d.down - RISE) / (UP - RISE));
      d.a = flat * (1 - p) * (1 - p);
      lift = p * 18 + Math.sin(p * Math.PI) * 26;
    }
    d.sy = 2 - d.sx;
    d.y = this.FLOOR - this.reach(shape, d) - lift;
    if (d.down >= UP) { d.down = 0; d.dir = this.way; d.vx = -this.speed; }
  }
  spring(d, goal, dt) { d.boing += ((goal - d.sx) * 900 - d.boing * 26) * dt; d.sx += d.boing * dt; }
  kick(x, vx, up) {
    this.dust.push({ x, y: this.FLOOR - 8, vx: vx - this.speed * 0.5, vy: -up - Math.random() * 120, t: 0, life: 0.3 + Math.random() * 0.25, size: Math.random() < 0.6 ? 20 : 10 });
  }

  // Easter egg (js/title-bite.js): red jumps up to a point outside the chase, bites it and comes back down.
  // on.jump, on.bite(dir) and on.land tell the caller when each happens.
  leap(target, on) {
    if (this.motion.matches) { on.bite(-1); on.land(); return; }
    this.wish = { target, on };
  }
  // Waits until red is on its feet and no meat is in the air. With the meat in its mouth it spits it out first,
  // so blue gets it and the chase goes on.
  takeOff() {
    const d = this.red, { target, on } = this.wish;
    if (d.down > 0 || d.skid > 0 || this.meat.loose) return;
    if (this.holder === d) this.drop();
    this.surge = false;
    const dir = target.x < d.x ? -1 : 1, top = { x: target.x - dir * 80, y: target.y + 20 };
    d.leap = { t: 0, on, dir, top, from: { x: d.x, y: this.FLOOR - 83 }, up: 0.34 + Math.abs(target.y - d.y) / 3600, bit: false };
    d.dir = dir; d.vx = 0; d.phase = Math.PI + 0.01;
  }
  fly(d, dt) {
    const CROUCH = 0.16, HANG = 0.14, l = d.leap, was = l.t;
    l.t += dt;
    const rise = (l.t - CROUCH) / l.up, fall = (l.t - CROUCH - l.up - HANG) / (l.up * 0.85);
    if (rise < 0) {
      const p = l.t / CROUCH;
      d.sx = 1 + 0.16 * p; d.sy = 1 - 0.22 * p; d.a = 0;
      d.y = this.FLOOR - 75 * d.sy;
    } else if (rise < 1) {
      if (was < CROUCH) { l.on.jump(); for (let i = 0; i < 9; i++) this.kick(d.x + (Math.random() - 0.5) * 100, (Math.random() - 0.5) * 420, 60); }
      d.x = l.from.x + (l.top.x - l.from.x) * rise;
      d.y = l.from.y + (l.top.y - l.from.y) * (1 - (1 - rise) * (1 - rise));
      d.a = -l.dir * 0.5 * (1 - rise * rise);
      d.sx = 0.9 + 0.1 * rise; d.sy = 2 - d.sx;
    } else if (fall < 0) {
      if (!l.bit) { l.bit = true; d.chew = Infinity; l.on.bite(l.dir); }
      d.x = l.top.x; d.y = l.top.y; d.a = l.dir * 0.12; d.sx = 1.08; d.sy = 0.92;
    } else if (fall < 1) {
      d.dir = this.way;
      d.x = l.top.x + (d.home - l.top.x) * fall;
      d.y = l.top.y + (l.from.y - l.top.y) * fall * fall;
      d.a = d.dir * 0.2 * fall; d.sx = 0.95; d.sy = 1.05;
    } else {
      d.leap = null; d.x = d.home; d.y = l.from.y; d.vx = 0; d.a = 0; d.chew = 0.7;
      this.t = Math.max(this.t, 1);
      for (let i = 0; i < 9; i++) this.kick(d.x + (Math.random() - 0.5) * 120, (Math.random() - 0.5) * 420, 60);
      this.wish = null;
      l.on.land();
    }
  }

  step(dt) {
    const m = this.meat;
    if (this.wish && !this.red.leap) this.takeOff();
    this.time += dt;
    // The view stops where the runner fell, so the chaser visibly closes in.
    this.speed += ((m.loose ? 0 : this.way * 480) - this.speed) * Math.min(1, 6 * dt);
    this.scroll += this.speed * dt;
    this.run(this.holder, dt); this.run(this.chaser, dt);
    for (const p of this.dust) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    this.dust = this.dust.filter((p) => p.t < p.life);

    if (m.loose) {
      m.t -= dt; m.vy += 1520 * dt; m.x += (m.vx - this.speed) * dt; m.y += m.vy * dt; m.a += m.spin * dt;
      const rest = this.FLOOR - this.reach(MeatChase.MEAT, m);
      if (m.y > rest) {
        m.y = rest;
        if (m.vy > 0) { m.vy = -480; this.kick(m.x - 20, -120, 40); this.kick(m.x + 20, 120, 40); }
      }
      if (m.t <= 0.12) {
        const [x, y] = this.mouth(this.chaser), k = Math.min(1, dt / Math.max(dt, m.t));
        m.x += (x - m.x) * k; m.y += (y - m.y) * k; m.a += (this.chaser.a + m.turns - m.a) * k;
      }
      if (m.t <= 0) this.grab();
    } else if (!this.red.leap) {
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
    const d = this.holder;
    this.drop();
    d.phase = Math.PI + 0.01; // legs stay apart, in the frame the outline was taken from
    d.down = 0.001; d.vx = this.way * 480; d.skid = 0;
    d.from = { a: d.a, lift: Math.max(0, this.FLOOR - this.reach(d.body.open, d) - d.y) };
  }
  drop() {
    const m = this.meat, d = this.holder, T = 1;
    [m.x, m.y] = this.mouth(d); m.a = d.a; m.dir = d.dir;
    m.loose = true; m.t = T; m.vx = -this.way * 175; m.vy = -420;
    m.turns = -this.way * Math.PI * 2; m.spin = m.turns / T;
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
      const bite = d === this.holder && !m.loose, gape = !bite && (d.leap || d.chew > 0 ? true : d.down > 0 ? d.down < MeatChase.FALL : m.loose || this.surge);
      const flat = d.down >= MeatChase.FALL && d.down < MeatChase.RISE;
      el.classList.toggle('flat', flat);
      el.classList.toggle('bite', bite);
      el.classList.toggle('gape', gape);
      el.style.backgroundPositionX = `${flat ? 0 : -this.frame(d) * (bite || gape ? 280 : 240)}px`;
      el.style.transform = `translate(${d.x - 135}px, ${d.y - 125}px) rotate(${d.a}rad) scale(${d.dir * d.sx}, ${d.sy})`;
    });
    // While held, the meat is part of the biting sprite.
    this.meatEl.style.visibility = m.loose ? 'visible' : 'hidden';
    this.meatEl.style.transform = `translate(${m.x - 55}px, ${m.y - 35}px) rotate(${m.a}rad) scaleX(${m.dir})`;
    const [cx, cy] = this.mouth(this.red);
    this.chunkEl.style.visibility = this.red.chew > 0 ? 'visible' : 'hidden';
    this.chunkEl.style.transform = `translate(${cx - 35}px, ${cy - 30}px) rotate(${this.red.a}rad)`;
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
