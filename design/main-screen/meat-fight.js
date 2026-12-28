// Two dinos fight over one piece of meat. Physics runs live, so it never repeats.
class MeatFight {
  constructor(red, blue, meat) { this.redEl = red; this.blueEl = blue; this.meatEl = meat; }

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

  // x, y are body centres. FLOOR is where feet touch, MIN/MAX keep everyone off the menu and the palm.
  reset() {
    const dino = (x, dir, wait) => ({ x, y: 580, vx: 0, vy: 0, a: 0, spin: 0, dir, sq: 0, mode: 'ready', t: wait });
    this.FLOOR = 665; this.MIN = 600; this.MAX = 1025; this.G = 1900;
    this.dinos = [dino(620, 1, 0.45), dino(1000, -1, 1.0)];
    this.meat = { x: 810, y: 630, vx: 0, vy: 0, a: 0, spin: 0, holder: null, cool: 0 };
  }
  reach(o, w, h) { return Math.abs(Math.cos(o.a)) * h + Math.abs(Math.sin(o.a)) * w; }
  pop(from) {
    const m = this.meat, mid = (this.MIN + this.MAX) / 2;
    m.holder = null; m.cool = 0.3;
    m.vy = -Math.min(820 + Math.random() * 220, Math.sqrt(3040 * Math.max(40, m.y - 240)));
    m.vx = (mid - m.x) * 0.7 + (m.x >= from.x ? 1 : -1) * (90 + Math.random() * 130);
    m.spin = (m.vx > 0 ? 1 : -1) * (7 + Math.random() * 6);
  }

  // The one move both dinos know: crouch, spring, roll through the air, belly flop.
  dive(d, tx) {
    const T = 0.62 + Math.random() * 0.16;
    d.mode = 'fly'; d.dir = tx >= d.x ? 1 : -1;
    d.vx = Math.max(-560, Math.min(560, (tx - d.x) / T));
    d.vy = -this.G * T / 2;
    d.spin = d.dir * Math.PI * 2.5 / T;
  }

  step(dt) {
    const m = this.meat;
    m.cool -= dt;
    this.dinos.forEach((d, i) => {
      const other = this.dinos[1 - i], mine = m.holder === d;
      d.t -= dt;
      if (d.mode === 'ready') {
        const goal = m.holder === other ? other.x : m.x;
        if (!mine && Math.abs(goal - d.x) > 12) d.dir = goal > d.x ? 1 : -1;
        if (mine) d.dir = d.x < (this.MIN + this.MAX) / 2 ? 1 : -1;
        d.a = 0; d.sq = Math.max(0, 1 - d.t / 0.3);
        d.y = this.FLOOR - 85 * (1 - 0.28 * d.sq);
        if (d.t <= 0) {
          d.sq = 0;
          if (mine) { d.mode = 'fly'; d.vx = 0; d.vy = -430; d.spin = 0; }
          else this.dive(d, goal + m.vx * 0.3);
        }
      } else if (d.mode === 'fly') {
        d.vy += this.G * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.a += d.spin * dt;
        const low = this.FLOOR - this.reach(d, 75, 85);
        if (d.y >= low && d.vy > 0) {
          d.y = low;
          if (mine && !d.spin) { d.mode = 'ready'; d.t = 0.22; }
          else if (d.vy > 330) { d.vy *= -0.32; d.vx *= 0.6; d.spin *= 0.3; }
          else { d.mode = 'flop'; d.t = 0.16 + Math.random() * 0.3; d.rest = Math.round((d.a - d.dir * Math.PI / 2) / (2 * Math.PI)) * 2 * Math.PI + d.dir * Math.PI / 2; }
        }
      } else if (d.mode === 'flop') {
        d.vx *= Math.exp(-5 * dt); d.x += d.vx * dt;
        d.a += (d.rest - d.a) * Math.min(1, 16 * dt);
        d.y = this.FLOOR - this.reach(d, 75, 85);
        if (d.t <= 0) { d.mode = 'rise'; d.t = 0.24; d.from = d.a; d.to = d.rest - d.dir * Math.PI / 2; }
      } else {
        const k = Math.min(1, 1 - d.t / 0.24);
        d.a = d.from + (d.to - d.from) * k;
        d.y = this.FLOOR - this.reach(d, 75, 85) - Math.sin(k * Math.PI) * 26;
        if (k === 1) { d.mode = 'ready'; d.t = 0.12 + Math.random() * 0.55; }
      }
      if (d.x < this.MIN) { d.x = this.MIN; d.vx = Math.abs(d.vx) * 0.6; }
      if (d.x > this.MAX) { d.x = this.MAX; d.vx = -Math.abs(d.vx) * 0.6; }
    });

    const [p, q] = this.dinos, dx = q.x - p.x, dy = q.y - p.y, dist = Math.hypot(dx, dy) || 1;
    if (dist < 158) {
      const nx = dx / dist || 1, ny = dy / dist, hit = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny;
      const push = (158 - dist) / 2, side = nx >= 0 ? 1 : -1;
      p.x -= side * push; q.x += side * push;
      const [l, r] = side > 0 ? [p, q] : [q, p];
      if (l.x < this.MIN) { r.x += this.MIN - l.x; l.x = this.MIN; }
      if (r.x > this.MAX) { l.x -= r.x - this.MAX; r.x = this.MAX; }
      if (hit > 60) {
        [[p, -side], [q, side]].forEach(([d, s]) => {
          d.mode = 'fly'; d.sq = 0; d.vx = s * (190 + Math.random() * 130); d.vy = -330 - Math.random() * 160;
          d.spin = s * (6 + Math.random() * 5);
        });
        if (m.holder) this.pop(m.holder);
        else if (m.cool <= 0 && Math.abs((p.x + q.x) / 2 - m.x) < 130) this.pop(hit % 2 > 1 ? p : q);
      }
    }

    if (m.holder) {
      const d = m.holder, c = Math.cos(d.a), s = Math.sin(d.a), hx = 72 * d.dir, hy = -28;
      m.x = d.x + hx * c - hy * s; m.y = d.y + hx * s + hy * c; m.a = d.a; m.vx = 0;
      return;
    }
    m.vy += this.G * 0.8 * dt; m.x += m.vx * dt; m.y += m.vy * dt; m.a += m.spin * dt;
    const low = this.FLOOR - this.reach(m, 55, 35);
    if (m.y >= low) {
      m.y = low;
      if (m.vy > 160) { m.vy *= -0.5; m.vx *= 0.7; m.spin *= 0.6; }
      else { m.vy = 0; m.vx *= Math.exp(-6 * dt); m.spin = 0; m.a += (Math.round(m.a / Math.PI) * Math.PI - m.a) * Math.min(1, 14 * dt); }
    }
    if (m.x < this.MIN || m.x > this.MAX) { m.x = Math.max(this.MIN, Math.min(this.MAX, m.x)); m.vx *= -0.7; }
    if (m.cool <= 0) for (const d of this.dinos) {
      if (Math.hypot(d.x - m.x, d.y - m.y) > 108) continue;
      if (d.mode === 'fly' && Math.random() < 0.5) { m.holder = d; } else if (d.mode !== 'ready') this.pop(d); else continue;
      break;
    }
  }

  draw() {
    [[this.redEl, this.dinos[0]], [this.blueEl, this.dinos[1]]].forEach(([el, d]) => {
      if (el) el.style.transform = `translate(${d.x - 135}px, ${d.y - 125}px) rotate(${d.a}rad) scale(${d.dir * (1 + 0.16 * d.sq)}, ${1 - 0.28 * d.sq})`;
    });
    const m = this.meat;
    if (this.meatEl) this.meatEl.style.transform = `translate(${m.x - 55}px, ${m.y - 35}px) rotate(${m.a}rad)`;
  }
}
