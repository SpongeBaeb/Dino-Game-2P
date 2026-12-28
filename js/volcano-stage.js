/** 리더보드와 꾸미기 화면이 함께 쓰는 화산 무대: 화면 배율, 불씨, 시상대 자리 */
const Stage = (() => {
    const DINOS = ['dino_champion', 'doux', 'mort']; // 1, 2, 3위
    // [왼쪽 위치, 옆으로 흐르는 거리, 오르는 높이, 걸리는 초]. 메뉴 단추(아래 끝 107px)에 닿지 않는 높이입니다.
    const EMBERS = [[860, -30, 60, 4.2], [905, 20, 55, 3.6], [940, -16, 60, 4.6], [985, 34, 50, 3.9], [1015, 14, 55, 4.4], [885, -44, 60, 4], [960, 40, 50, 3.4]];

    // 닉네임은 사용자가 정한 글자이므로 항상 textContent로만 넣습니다.
    function el(tag, className, text = '') {
        const node = document.createElement(tag);
        node.className = className;
        node.textContent = text;
        return node;
    }

    /** 등급 엠블럼. 등급 이름이 옆에 글자로 없으면 label을 넘깁니다. */
    function tierEmblem(tier, label = '') {
        const image = el('img', 'emblem');
        image.src = `assets/tiers/${tier.id}.webp`;
        image.alt = label;
        return image;
    }

    function podiumSpot({ username, mmr, look, title }, index, isMe) {
        const spot = el('li', isMe ? 'me' : '');
        const flag = el('div', 'flag');
        flag.style.backgroundImage = `url(${Flag.waving(look.flagColor, look.flagSymbol)})`;
        const dino = el('div', 'dino');
        dino.style.backgroundImage = `url('assets/${DINOS[index]}.png')`;
        const plate = el('div', 'plate');
        const name = el('div', 'name', username);
        name.title = username;
        // 받침대 폭이 좁아서 긴 이름은 글자를 줄입니다. 그래도 넘치면 CSS가 말줄임표를 붙입니다.
        if (username.length > 8) name.style.fontSize = username.length > 10 ? '11px' : '13px';
        const tier = Tiers.tierOf(mmr);
        const score = el('div', 'mmr');
        score.append(tierEmblem(tier, tier.en), String(mmr));
        plate.append(name, el('div', 'title', title), score);
        spot.append(flag, el('div', 'shadow'), dino, plate);
        return spot;
    }

    function fit() {
        const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
        document.documentElement.style.setProperty('--s', scale);
        document.body.classList.toggle('tall', window.innerHeight > 760 * scale);
    }

    const embers = el('div', '');
    EMBERS.forEach(([left, dx, height, seconds], i) => {
        const ember = el('div', 'ember');
        ember.style.cssText = `left: ${left}px; --dx: ${dx}px; --dy: ${-height}px; animation-duration: ${seconds}s; animation-delay: ${-i * .7}s`;
        embers.append(ember);
    });
    document.getElementById('stage').prepend(embers);
    document.body.append(Sound.buttons());
    Music.play('menu');
    window.addEventListener('resize', fit);
    fit();

    return { el, tierEmblem, podiumSpot };
})();
