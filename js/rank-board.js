/**
 * 랭크 경기 결과의 순위판. 점수가 오르내리고, 등급이 바뀌고, 내 줄이 순위표를 타고 움직입니다.
 *
 *   const board = RankBoard.create({ mmr: { before, after }, standing });
 *   board.node      // GameView.showResult의 side로 넘깁니다
 *   board.start()   // 장면을 시작합니다. 판을 누르면 끝으로 건너뜁니다
 *
 * standing: 서버의 multiplayer/standing.js가 만든 { before, after, near }. 순위를 모르면 null이고, 점수만 보여 줍니다.
 */
const RankBoard = (() => {
    'use strict';

    const VISIBLE = 5;                       // 순위표에 한 번에 보이는 줄
    const COUNT_AT = 350, COUNT_MS = 900;    // 점수가 움직이기 시작하는 때와 걸리는 시간
    const TIER_MS = 900;                     // 승급하는 장면. 강등은 멈추지 않고 넘어갑니다
    const STEP_MS = 330, CLIMB_MAX_MS = 1500;

    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const clamp = p => Math.max(0, Math.min(1, p));
    const ease = p => { p = clamp(p); return p * p * (3 - 2 * p); };

    function el(tag, className, text = '') { // 닉네임은 늘 글자로만 넣습니다
        const node = document.createElement(tag);
        node.className = className;
        node.textContent = text;
        return node;
    }

    /** 그 점수가 등급 안에서 얼마나 왔는지 0~1. 가장 높은 등급은 늘 가득 찹니다 */
    function progress(mmr) {
        const at = Tiers.TIERS.indexOf(Tiers.tierOf(mmr));
        if (at === 0) return 1;
        const { least } = Tiers.TIERS[at];
        return (mmr - least) / (Tiers.TIERS[at - 1].least - least);
    }

    function create({ mmr: { before, after }, standing }) {
        const node = el('section', 'rank-board waiting');
        node.setAttribute('aria-label', '내 랭킹');
        const emblem = el('img', 'emblem');
        emblem.alt = '';
        const tierName = el('strong', 'tier'), points = el('span', 'points'), next = el('span', 'next');
        const change = after - before;
        const gain = el('span', `gain ${change < 0 ? 'down' : ''}`, change > 0 ? `+${change}` : String(change));
        const fill = el('i', ''), bar = el('div', 'bar'), words = el('div', 'words'), head = el('div', 'head');
        const row = el('div', 'numbers');
        bar.append(fill);
        row.append(points, gain);
        words.append(tierName, row, bar, next);
        const badge = el('div', 'badge');
        badge.append(emblem);
        head.append(badge, words);
        node.append(head);

        const [from, to] = [Tiers.tierOf(before), Tiers.tierOf(after)];
        const promoted = Tiers.TIERS.indexOf(to) < Tiers.TIERS.indexOf(from);
        new Image().src = Tiers.emblemOf(after); // 바뀌는 순간에 비지 않게 미리 받습니다

        // ---------- 순위표 ----------

        const moved = standing ? standing.before - standing.after : 0; // 오른 만큼 +
        const others = standing ? standing.near.filter(user => !user.me) : [];
        const goal = standing ? standing.near.findIndex(user => user.me) : 0; // 내가 멈출 자리
        // 제친 사람은 끝난 자리 바로 아래에, 나를 제친 사람은 바로 위에 있습니다
        const origin = goal + Math.sign(moved) * Math.min(Math.abs(moved), moved > 0 ? others.length - goal : goal);
        const steps = Math.abs(goal - origin);
        const climbMs = Math.min(CLIMB_MAX_MS, steps * STEP_MS);
        const list = el('div', 'list'), lines = [];
        let mine = null;
        if (standing) {
            const line = ({ username, mmr }, className) => {
                const cells = { rank: el('span', 'rank'), mmr: el('span', 'mmr', mmr) };
                const item = el('div', `line ${className}`);
                item.append(cells.rank, el('span', 'name', username), cells.mmr);
                list.append(item);
                return { item, ...cells };
            };
            for (const user of others) lines.push(line(user, ''));
            mine = line(standing.near[goal], 'me');
            const title = el('div', 'place');
            title.append(el('span', '', '내 순위'), el('strong', '', `${standing.after}위`),
                moved ? el('span', `gain ${moved < 0 ? 'down' : ''}`, `${moved > 0 ? '▲' : '▼'}${Math.abs(moved)}`) : '');
            node.append(title, list);
        }

        /** place: 내 줄의 자리(소수). 다른 사람들은 내가 지나간 만큼 비켜 줍니다 */
        function drawList(place) {
            const top = standing.near[0].rank, total = others.length + 1;
            const scroll = Math.max(0, Math.min(total - VISIBLE, place - (VISIBLE - 1) / 2));
            const put = ({ item }, at) => {
                item.style.transform = `translateY(calc(var(--row) * ${(at - scroll).toFixed(3)}))`;
            };
            lines.forEach((other, i) => {
                const at = i + ease(i - place + 1); // 내가 i 자리에 있으면 이 사람은 그 아래(i + 1)
                put(other, at);
                other.rank.textContent = top + Math.round(at);
            });
            put(mine, place);
            mine.rank.textContent = top + Math.round(place);
        }

        // ---------- 장면 ----------

        const COUNTED = COUNT_AT + COUNT_MS, CLIMB_AT = COUNTED + (promoted ? TIER_MS : 150);
        const END = CLIMB_AT + climbMs + 300;
        let began = 0, stepped = 0, promotionShown = false;

        function draw(t) {
            const p = ease((t - COUNT_AT) / COUNT_MS), now = Math.round(before + change * p);
            const shown = p === 1 ? to : from; // 등급은 점수가 다 움직인 뒤에 한 번만 바뀝니다
            points.textContent = `${now} MMR`;
            mineMmr(now);
            tierName.textContent = shown.ko;
            const picture = Tiers.emblemOf(p === 1 ? after : before);
            if (emblem.getAttribute('src') !== picture) emblem.src = picture;
            // 등급이 바뀌는 판에서는 막대가 끝까지 찼다가(또는 비었다가) 새 등급의 자리로 옮깁니다
            const start = progress(before), end = from === to ? progress(after) : promoted ? 1 : 0;
            fill.style.width = `${100 * (p === 1 ? progress(after) : start + (end - start) * p)}%`;
            const above = Tiers.TIERS[Tiers.TIERS.indexOf(shown) - 1];
            next.textContent = above ? `${above.ko}까지 ${Math.max(0, above.least - now)}점` : '가장 높은 등급';
            gain.classList.toggle('shown', t >= COUNT_AT);
            node.classList.toggle('charging', promoted && p > 0 && p < 1);
            if (promoted && p === 1 && !promotionShown) {
                promotionShown = true;
                node.classList.add('promoted');
                badge.append(el('b', 'banner', '승급!'));
                if (t < END) Sound.play('survive');
            }
            if (!standing) return;
            const climb = steps ? clamp((t - CLIMB_AT) / climbMs) : 1;
            const smooth = 1 - (1 - climb) ** 2;
            drawList(origin + (goal - origin) * smooth);
            const step = Math.round(smooth * steps);
            if (step > stepped && t < END) Sound.play('move');
            stepped = step;
            node.classList.toggle('moving', climb > 0 && climb < 1);
            node.classList.toggle('settled', climb === 1);
        }
        function mineMmr(value) { if (mine) mine.mmr.textContent = value; }

        function frame(time) {
            if (!node.isConnected) return;
            const t = Math.min(END, time - began);
            draw(t);
            if (t < END) requestAnimationFrame(frame);
        }

        node.addEventListener('click', () => { began = -Infinity; });
        draw(0);
        return {
            node,
            start() {
                began = calm.matches ? -Infinity : performance.now();
                node.classList.remove('waiting');
                requestAnimationFrame(frame);
            }
        };
    }

    return { create };
})();
