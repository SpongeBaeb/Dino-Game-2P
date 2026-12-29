/** 꾸미기 화면: 고르는 즉시 시상대에 미리 보이고, Save를 눌러야 계정에 저장됩니다. */
(() => {
    const { el, podiumSpot } = Stage;
    if (new URLSearchParams(location.search).get('from') === 'online') // 온라인 화면에서 시작했으면 리더보드가 그리로 돌아가는 길을 잃지 않게 합니다
        document.querySelector('nav a[href="leaderboard.html"]').search = '?from=online';
    const NAMES = { flagColor: 'Color', flagSymbol: 'Symbol', title: 'Title' };
    // 단추 안을 채우는 방법
    const DRAW = {
        flagColor(button, option) {
            button.style.background = Flag.COLORS[option.id][0];
            button.ariaLabel = option.label;
        },
        flagSymbol(button, option) {
            const picture = el('img', '');
            picture.src = Flag.symbol(option.id);
            picture.alt = option.label;
            button.append(picture);
        },
        title(button, option) {
            button.append(option.label, el('small', '', option.hint || 'Everyone starts here'));
        }
    };

    const editor = document.getElementById('editor');
    const podium = document.getElementById('podium');
    const save = document.getElementById('save');
    const notice = document.querySelector('.notice');
    const login = notice.querySelector('a');
    let profile, chosen;

    function showNotice(text, needsLogin = false) {
        notice.querySelector('p').textContent = text;
        login.hidden = !needsLogin;
        notice.hidden = false;
        editor.hidden = true;
        save.hidden = true;
    }

    async function request(method, body) {
        const token = localStorage.getItem('authToken');
        const res = token ? await fetch('/api/profile/look', {
            method,
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: body && JSON.stringify(body)
        }) : { status: 401 };
        // login.html은 토큰이 있으면 메뉴로 돌려보내므로, 만료된 토큰은 지웁니다.
        if (res.status === 401 || res.status === 404) {
            localStorage.removeItem('authToken');
            showNotice('Log in to make your own flag.', true);
            return null;
        }
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        return data;
    }

    const changes = () => Object.fromEntries(Object.entries(chosen).filter(([slot, id]) => profile.look[slot] !== id));

    function refresh(saveLabel) {
        const title = profile.options.title.find(option => option.id === chosen.title).label;
        podium.replaceChildren(podiumSpot({ ...profile, look: chosen, title }, 0, false));
        for (const button of editor.querySelectorAll('button')) button.ariaPressed = chosen[button.name] === button.value;
        const dirty = Object.keys(changes()).length > 0;
        save.disabled = !dirty;
        save.textContent = saveLabel || (dirty ? 'Save' : 'Saved');
    }

    function section(slot) {
        const group = el('fieldset', '');
        const choices = el('div', `choices ${slot}`);
        for (const option of profile.options[slot]) {
            const button = el('button', '');
            button.type = 'button';
            button.name = slot;
            button.value = option.id;
            button.disabled = !option.unlocked;
            DRAW[slot](button, option);
            button.addEventListener('click', () => {
                chosen[slot] = option.id;
                refresh();
            });
            choices.append(button);
        }
        group.append(el('legend', '', NAMES[slot]), choices);
        return group;
    }

    save.addEventListener('click', async () => {
        save.disabled = true;
        save.textContent = 'Saving...';
        try {
            const saved = await request('PUT', changes());
            if (!saved) return;
            profile.look = saved.look;
            refresh();
        } catch (err) {
            console.error('Failed to save look:', err);
            refresh('Try again');
        }
    });

    (async () => {
        try {
            profile = await request('GET');
            if (!profile) return;
            chosen = { ...profile.look };
            editor.append(...Object.keys(NAMES).map(section));
            notice.hidden = true;
            editor.hidden = false;
            refresh();
        } catch (err) {
            console.error('Failed to load look:', err);
            showNotice('Could not load your flag. Please try again later.');
        }
    })();
})();
