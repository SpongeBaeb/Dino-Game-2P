/** 리더보드 화면: 1~3위는 시상대, 4~10위는 표에 보여줍니다. */
(() => {
    const TIERS = [
        [2200, 'Master', '#c2327f'],
        [1800, 'Diamond', '#2f7fe0'],
        [1500, 'Platinum', '#1f9e93'],
        [1300, 'Gold', '#e0a100'],
        [1100, 'Silver', '#8795a5'],
        [-Infinity, 'Bronze', '#a8642a']
    ];
    const PODIUM_DINOS = ['tard', 'doux', 'mort'];

    const table = document.querySelector('#board table');
    const rows = table.tBodies[0];
    const podium = document.getElementById('podium');
    const notice = document.getElementById('notice');
    const noticeText = notice.querySelector('p');
    const retry = notice.querySelector('button');
    const myName = localStorage.getItem('authToken') && localStorage.getItem('username');

    // 닉네임은 사용자가 정한 글자이므로 항상 textContent로만 넣습니다.
    function el(tag, className, text) {
        const node = document.createElement(tag);
        node.className = className;
        node.textContent = text;
        return node;
    }

    function showNotice(text, canRetry = false) {
        noticeText.textContent = text;
        retry.hidden = !canRetry;
        notice.hidden = false;
        table.hidden = true;
    }

    function podiumStep(user, index) {
        const step = el('li', user.username === myName ? 'me' : '', '');
        const dino = el('div', 'dino', '');
        dino.style.backgroundImage = `url('assets/${PODIUM_DINOS[index]}.png')`;
        const name = el('div', 'name', user.username);
        name.title = user.username;
        step.append(dino, el('div', 'rank', index + 1), name, el('div', 'mmr', user.mmr));
        return step;
    }

    function tableRow(user, rank) {
        const row = el('tr', user.username === myName ? 'me' : '', '');
        const name = el('th', '', user.username);
        name.scope = 'row';
        name.title = user.username;
        const [, tierName, tierColor] = TIERS.find(([least]) => user.mmr >= least);
        const tier = el('td', 'tier', tierName);
        tier.style.setProperty('--tier', tierColor);
        row.append(el('td', '', rank), name, tier, el('td', '', user.mmr));
        return row;
    }

    async function load() {
        showNotice('Loading...');
        try {
            const res = await fetch('/api/leaderboard/mmr?limit=10');
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const { leaderboard } = await res.json();

            podium.replaceChildren(...leaderboard.slice(0, 3).map(podiumStep));
            rows.replaceChildren(...leaderboard.slice(3).map((user, i) => tableRow(user, i + 4)));

            if (leaderboard.length === 0) showNotice('No players yet. Be the first!');
            else if (leaderboard.length <= 3) showNotice('The next spot is still open.');
            else {
                notice.hidden = true;
                table.hidden = false;
            }
        } catch (err) {
            console.error('Failed to fetch leaderboard:', err);
            showNotice('Could not load the leaderboard.', true);
        }
    }

    function fit() {
        const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
        document.documentElement.style.setProperty('--s', scale);
    }

    window.addEventListener('resize', fit);
    retry.addEventListener('click', load);
    fit();
    load();
})();
