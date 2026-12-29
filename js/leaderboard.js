/** 리더보드 화면: 1~3위는 시상대, 4~10위는 표에 보여줍니다. */
(() => {
    const { el, tierEmblem, podiumSpot } = Stage;
    const table = document.querySelector('#board table');
    const rows = table.tBodies[0];
    const podium = document.getElementById('podium');
    const notice = document.querySelector('.notice');
    const noticeText = notice.querySelector('p');
    const retry = notice.querySelector('button');
    const myName = localStorage.getItem('authToken') && localStorage.getItem('username');

    if (new URLSearchParams(location.search).get('from') === 'online') { // 온라인 화면에서 왔으면 그리로 돌아갑니다
        const back = document.querySelector('nav .to-menu');
        back.href = 'online.html';
        back.firstElementChild.textContent = 'Back';
        document.querySelector('nav a[href="my-flag.html"]').search = '?from=online';
    }

    function showNotice(text, canRetry = false) {
        noticeText.textContent = text;
        retry.hidden = !canRetry;
        notice.hidden = false;
        table.hidden = true;
    }

    function tableRow({ username, mmr, look, title }, rank) {
        const row = el('tr', username === myName ? 'me' : '');
        const name = el('th', '');
        name.scope = 'row';
        name.title = `${username} (${title})`;
        const flag = el('img', 'mini-flag');
        flag.src = Flag.still(look.flagColor, look.flagSymbol);
        flag.alt = '';
        name.append(flag, username);
        const tier = el('td', 'tier');
        tier.append(tierEmblem(mmr), Tiers.tierOf(mmr).en);
        row.append(el('td', '', rank), name, tier, el('td', '', mmr));
        return row;
    }

    async function load() {
        showNotice('Loading...');
        try {
            const res = await fetch('/api/leaderboard/mmr?limit=10');
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const { leaderboard } = await res.json();

            podium.replaceChildren(...leaderboard.slice(0, 3).map((user, i) => podiumSpot(user, i, user.username === myName)));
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

    retry.addEventListener('click', load);
    load();
})();
