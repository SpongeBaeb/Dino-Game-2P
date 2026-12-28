// 메뉴 아래 크레딧 팻말의 이스터 에그. 알을 다섯 번 누르면 아기 공룡 스티브가 나와 추격전에 끼어듭니다.
// 추격 장면(js/menu-chase.js)은 읽기만 하고, 껍데기 조각만 그쪽 먼지 목록에 넣어 그립니다.
class SteveEgg {
  // o 외곽선, w 껍데기, s 그늘, g 초록 무늬
  static EGG = [
    '...ooo...',
    '..owwwo..',
    '.owwwwwo.',
    '.owggwwo.',
    'owwggwwso',
    'owwwwwwso',
    'owwwwggso',
    'oggwwggso',
    'owgwwwsso',
    '.owwwsso.',
    '..ooooo..',
  ];
  // 누를 때마다 더해지는 금 [x, y]
  static CRACKS = [
    [[4, 3], [4, 4]],
    [[5, 5], [3, 5], [6, 4]],
    [[2, 4], [1, 5], [7, 5]],
    [[4, 6], [4, 7], [5, 2], [3, 6]],
  ];
  static COLORS = { o: '#2b1a12', w: '#fff6dc', s: '#e0c79a', g: '#6abe30' };

  constructor({ button, egg, steve, chase, menu }) {
    this.button = button; this.egg = egg; this.steve = steve; this.chase = chase; this.menu = menu;
    this.hits = 0; this.hatched = false;
    this.paint();
    button.addEventListener('click', () => this.hit());
  }

  sound(name) { if (typeof SFX !== 'undefined') SFX[name](); }

  hit() {
    if (this.hatched) { this.hop(); return; }
    this.hits++;
    if (this.hits > SteveEgg.CRACKS.length) { this.hatch(); return; }
    this.sound('slide');
    this.paint();
    this.egg.classList.remove('knock');
    void this.egg.offsetWidth; // 연달아 눌러도 흔들림이 처음부터 다시 나오게
    this.egg.classList.add('knock');
  }

  paint() {
    const g = this.egg.getContext('2d'), put = (x, y, c) => { g.fillStyle = c; g.fillRect(x, y, 1, 1); };
    g.clearRect(0, 0, 9, 11);
    SteveEgg.EGG.forEach((row, y) => [...row].forEach((c, x) => {
      // 깨진 뒤에는 톱니 모양으로 아래쪽 껍데기만 남깁니다.
      if (c !== '.' && (!this.hatched || y >= 6 + x % 2)) put(x, y, SteveEgg.COLORS[c]);
    }));
    if (!this.hatched) SteveEgg.CRACKS.slice(0, this.hits).flat().forEach(([x, y]) => put(x, y, SteveEgg.COLORS.o));
  }

  // 추격 장면 좌표에서의 자리. 세로 화면에서는 빨간 공룡 왼쪽이 좁아 조금 더 오른쪽에 섭니다.
  home() { return this.menu.classList.contains('tall') ? 488 : 455; }

  hatch() {
    this.hatched = true;
    this.paint();
    this.egg.classList.remove('knock');
    this.sound('win');
    const scene = this.steve.parentElement.getBoundingClientRect(), egg = this.egg.getBoundingClientRect();
    const k = 1280 / scene.width;
    this.x = (egg.left + egg.width / 2 - scene.left) * k;
    this.y = 40; this.vy = 520; this.phase = 0; this.dir = 1; this.tag = 3;
    for (let i = 0; i < 12; i++) {
      this.chase.dust.push({ x: this.x, y: 650, vx: (Math.random() - 0.5) * 520, vy: -80 - Math.random() * 300, t: 0, life: 0.35 + Math.random() * 0.3, size: 10 });
    }
    this.steve.hidden = false;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { this.x = this.home(); this.y = 0; this.draw(0); return; }
    this.last = performance.now();
    requestAnimationFrame(this.tick);
  }

  hop() {
    if (this.y > 0) return;
    this.vy = 400; this.y = 1; this.tag = 2;
    this.sound('jump');
  }

  tick = (now) => {
    const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    const { speed, way, meat } = this.chase;
    this.dir = way;
    this.x += (this.home() + Math.sin(now / 520) * 14 - this.x) * Math.min(1, 2.6 * dt);
    if (this.y > 0 || this.vy > 0) {
      this.vy -= 2400 * dt; this.y += this.vy * dt;
      if (this.y <= 0) { this.y = 0; this.vy = 0; }
    } else if (meat.loose) { this.vy = 340; } // 고기가 떨어지면 신나서 폴짝폴짝
    const running = Math.abs(speed) > 90;
    this.phase += dt * (running ? 20 : 7);
    this.tag -= dt;
    // vita.png: 0~3 서 있기, 4~9 달리기
    this.draw(running ? 4 + Math.floor(this.phase) % 6 : Math.floor(this.phase) % 4);
    requestAnimationFrame(this.tick);
  };

  draw(frame) {
    this.steve.style.transform = `translate(${this.x - 60}px, ${565 - this.y}px)`;
    this.steve.style.setProperty('--dir', this.dir);
    this.steve.style.setProperty('--frame', `${-frame * 120}px`);
    this.steve.classList.toggle('named', this.tag > 0);
  }
}
