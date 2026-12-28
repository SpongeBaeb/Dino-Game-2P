(() => {
    const byId = (id) => document.getElementById(id);
    const menu = byId('menu');
    const corner = Sound.buttons();
    corner.prepend(SettingsWindow.button(menu));
    menu.append(corner);
    Music.play('menu');

    // 1280x720으로 그린 화면을 창에 맞춥니다. 세로로 긴 창에서는 폭 800 기준으로 바꿉니다.
    function fit() {
        const vw = window.innerWidth, vh = window.innerHeight;
        const tall = vw < vh;
        const scale = tall ? Math.min(vw / 800, vh / 1060) : Math.min(vw / 1280, vh / 720);
        const w = vw / scale;
        menu.classList.toggle('tall', tall);
        menu.style.setProperty('--scale', scale);
        // 창 크기는 반올림된 값이라 1px 크게 잡습니다. 딱 맞추면 화면 끝에 바탕색 선이 비칩니다
        menu.style.setProperty('--w', `${w + 1 / scale}px`);
        menu.style.setProperty('--h', `${(vh + 1) / scale}px`);
        menu.style.setProperty('--k', Math.max(1, w / 1500));
    }
    window.addEventListener('resize', fit);
    fit();

    const chase = new MeatChase({
        red: byId('red'), blue: byId('blue'), meat: byId('meat'),
        dust: byId('dust'), ground: byId('ground'), hills: byId('hills'),
    });
    chase.start();
    new SteveEgg({ button: byId('credit'), egg: byId('egg'), steve: byId('steve'), chase, menu });

    const username = localStorage.getItem('username');
    const signedIn = Boolean(localStorage.getItem('authToken') && username);
    byId('guest').hidden = signedIn;
    byId('member').hidden = !signedIn;
    if (signedIn) byId('username').textContent = username;
    byId('logout').addEventListener('click', () => {
        for (const key of ['authToken', 'username', 'userId']) localStorage.removeItem(key);
        window.location.reload();
    });
})();
