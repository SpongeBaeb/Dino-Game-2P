/**
 * 메뉴 제목의 이스터 에그. 제목을 세 번 누르면 빨간 공룡이 뛰어올라 누른 글자를 베어 먹습니다.
 * 그 뒤로는 누를 때마다 한 글자씩 먹고, 한동안 두면 글자가 돌아옵니다.
 * 공룡의 움직임은 js/menu-chase.js의 leap()이 맡고, 여기서는 글자만 다룹니다.
 */
class TitleBite {
  static TAPS = 3;
  static INK = '#14283f';
  static FILL = '#ffd23f';
  static PAD = 20; // 외곽선이 잘리지 않게 제목보다 넓게 그립니다
  static CELL = 10; // 공룡의 도트와 같은 크기로 베어 냅니다

  constructor({ title, chase, menu }) {
    this.title = title; this.chase = chase; this.menu = menu;
    this.taps = 0; this.bites = new Map(); // 글자 번호 → 베어 문 칸들
    this.text = title.textContent;
    title.addEventListener('click', (e) => this.tap(e));
  }

  tap(e) {
    this.taps++;
    this.title.animate([{ transform: 'none' }, { transform: 'rotate(-1.2deg)' }, { transform: 'rotate(1deg)' }, { transform: 'none' }], 180);
    if (this.taps < TitleBite.TAPS) { Sound.play('move'); return; }
    if (this.busy) return;
    const boxes = this.letters();
    const left = boxes.filter((box) => !this.bites.has(box.i));
    if (!left.length) return;
    const at = (e.clientX - this.title.getBoundingClientRect().left) / this.scale();
    const box = left.reduce((a, b) => (Math.abs(b.x + b.w / 2 - at) < Math.abs(a.x + a.w / 2 - at) ? b : a));

    clearTimeout(this.timer);
    this.busy = true;
    const target = this.scenePoint(box.x + box.w / 2, 48);
    this.chase.leap(target, {
      jump: () => { this.menu.classList.add('leaping'); Sound.play('jump2'); },
      bite: (dir) => { this.bite(box, dir); Sound.play('chomp'); },
      land: () => {
        this.menu.classList.remove('leaping');
        this.busy = false;
        this.timer = setTimeout(() => this.restore(), this.bites.size === boxes.length ? 2500 : 7000);
      },
    });
  }

  scale() { return this.title.getBoundingClientRect().width / this.title.offsetWidth; }

  // 제목 왼쪽 위를 기준으로 한 글자들의 자리
  letters() {
    const node = this.title.firstChild, range = document.createRange();
    const from = this.title.getBoundingClientRect(), k = this.scale();
    return [...this.text].map((char, i) => {
      range.setStart(node, i); range.setEnd(node, i + 1);
      const r = range.getBoundingClientRect();
      return { i, char, x: (r.left - from.left) / k, w: r.width / k - 4 }; // 4px는 글자 사이
    });
  }

  // 제목 안의 점을 추격 장면의 좌표로 바꿉니다.
  scenePoint(x, y) {
    const from = this.title.getBoundingClientRect(), scene = this.chase.redEl.parentElement.getBoundingClientRect(), k = this.scale();
    return { x: (from.left - scene.left) / k + x, y: (from.top - scene.top) / k + y };
  }

  // dir은 공룡이 보는 쪽입니다. 공룡이 있는 쪽부터 먹고, 반대쪽 끝은 조금 남깁니다.
  bite({ i, x, w }, dir) {
    const C = TitleBite.CELL, cells = new Set();
    const edge = (dir < 0 ? x + w * 0.42 : x + w * 0.58) / C, deep = Math.min(1.5, w / C * 0.16);
    const holes = [[2.2, 3], [7.4, 2.8]].map(([y, r]) => [edge - dir * (r - deep), y, r]); // 윗니와 아랫니 자국이 단면보다 깊이 들어갑니다
    for (let cy = -2; cy < 13; cy++) for (let cx = Math.floor(x / C) - 3; cx < (x + w) / C + 3; cx++) {
      if (holes.some(([hx, hy, r]) => Math.hypot(cx + 0.5 - hx, cy + 0.5 - hy) < r)
        || (dir < 0 ? cx + 0.5 > edge + 0.1 : cx + 0.5 < edge - 0.1)) cells.add(`${cx},${cy}`);
    }
    this.bites.set(i, cells);
    this.paint();
    this.crumble(x + w / 2);
  }

  // 온전할 때는 글자를 그대로 두고, 베어 먹힌 동안만 캔버스로 바꿔 그립니다.
  paint() {
    const { PAD, CELL: C, INK, FILL } = TitleBite;
    const boxes = this.letters();
    const w = this.title.offsetWidth + PAD * 2, h = this.title.offsetHeight + PAD * 2, sharp = this.scale() * (window.devicePixelRatio || 1);
    if (!this.canvas) {
      this.canvas = document.createElement('canvas');
      this.canvas.setAttribute('aria-hidden', 'true');
    }
    const make = (canvas) => {
      canvas.width = Math.ceil(w * sharp); canvas.height = Math.ceil(h * sharp);
      const g = canvas.getContext('2d');
      g.font = getComputedStyle(this.title).font;
      g.lineJoin = 'round'; g.lineWidth = 12;
      return g;
    };
    const out = make(this.canvas), one = make(document.createElement('canvas'));
    this.canvas.style.cssText = `left:${-PAD}px;top:${-PAD}px;width:${w}px;height:${h}px`;
    const m = out.measureText(this.text);
    const base = PAD + (this.title.offsetHeight - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent;
    // 외곽선, 글자, 베인 자리의 외곽선 차례로 얹어야 이웃 글자를 덮지 않습니다.
    for (const layer of ['outline', 'fill', 'cut']) for (const { i, char, x } of boxes) {
      const cells = this.bites.get(i);
      if (layer === 'cut' && !cells) continue;
      one.setTransform(1, 0, 0, 1, 0, 0);
      one.globalCompositeOperation = 'source-over';
      one.clearRect(0, 0, one.canvas.width, one.canvas.height);
      one.setTransform(sharp, 0, 0, sharp, 0, 0);
      one.strokeStyle = INK; one.fillStyle = FILL;
      if (layer !== 'fill') one.strokeText(char, PAD + x, base);
      if (layer !== 'outline') one.fillText(char, PAD + x, base);
      if (cells) {
        if (layer === 'cut') { // 빈 칸에 닿은 6px만 남깁니다
          one.globalCompositeOperation = 'source-in';
          one.fillStyle = INK;
          one.beginPath();
          for (const key of cells) { const [cx, cy] = key.split(',').map(Number); one.rect(PAD + cx * C - 6, PAD + cy * C, C + 12, C); one.rect(PAD + cx * C, PAD + cy * C - 6, C, C + 12); }
          one.fill();
        }
        one.globalCompositeOperation = 'destination-out';
        one.fillStyle = '#000';
        one.beginPath();
        for (const key of cells) { const [cx, cy] = key.split(',').map(Number); one.rect(PAD + cx * C - 0.2, PAD + cy * C - 0.2, C + 0.4, C + 0.4); }
        one.fill();
      }
      out.drawImage(one.canvas, 0, 0);
    }
    this.title.append(this.canvas);
    this.title.classList.add('bitten');
  }

  crumble(x) {
    if (this.chase.motion.matches) return;
    for (let n = 0; n < 9; n++) {
      const bit = document.createElement('i'), size = n % 3 ? 10 : 20;
      bit.className = 'crumb';
      bit.style.cssText = `left:${x - size / 2}px;top:${30 + Math.random() * 40}px;width:${size}px;height:${size}px`;
      this.title.append(bit);
      const dx = (Math.random() - 0.5) * 260, up = 20 + Math.random() * 70;
      bit.animate([
        { transform: 'none', easing: 'ease-out' },
        { transform: `translate(${dx * 0.4}px, ${-up}px)`, offset: 0.3, easing: 'ease-in' },
        { transform: `translate(${dx}px, 330px)`, opacity: 1, offset: 0.9 },
        { transform: `translate(${dx * 1.1}px, 380px)`, opacity: 0 },
      ], 800 + Math.random() * 250).onfinish = () => bit.remove();
    }
  }

  restore() {
    this.bites.clear();
    this.taps = 0;
    this.canvas?.remove();
    this.title.classList.remove('bitten');
    this.title.animate([{ transform: 'scale(.94)' }, { transform: 'scale(1.04)' }, { transform: 'none' }], 260);
    Sound.play('skin');
  }
}
