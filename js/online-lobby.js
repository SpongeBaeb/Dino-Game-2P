/**
 * 온라인 대전의 로비 화면: 손님 닉네임 정하기, 첫 화면, 방 만들고 기다리기, 코드로 들어가기, 상대 찾기, 친구가 들어온 장면
 *
 *   const lobby = OnlineLobby.create(view, { onHost, onJoin(code), onFind, onLogin, onGuest(name), onPractice, onBoard, onCancel, onMenu, onLeave });
 *   lobby.entry({ name, message }); // 로그인하지 않은 사람의 첫 화면
 *   lobby.home({ name, rating, emblem, guest, locked, status }); // emblem: 등급 그림의 주소. 손님은 없습니다. locked: 튜토리얼을 마치지 않아 랭크가 잠긴 사람
 *
 * 화면만 그립니다. 서버와 주고받는 일은 online.html이 합니다.
 */
const OnlineLobby = (() => {
    'use strict';

    const CODE_LENGTH = 4;
    const GUEST_NAME_LENGTH = 10;
    const GREETING = { host: '한입만 빌런 등장!', guest: '한 입만 줘!' };

    function el(tag, className, ...children) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        node.append(...children.filter(child => child !== null && child !== undefined));
        return node;
    }

    function picture(src) {
        if (!src) return null;
        const image = el('img', 'emblem');
        image.src = src;
        image.alt = '';
        return image;
    }

    /** 버튼 자체는 움직이지 않고 안의 .face만 움직여서, 튀어 올라도 마우스가 벗어나지 않습니다. */
    function button(className, onClick, ...children) {
        const node = el('button', `jelly ${className}`, el('span', 'face', ...children));
        node.type = 'button';
        node.addEventListener('click', onClick);
        return node;
    }

    function dino(char, className, tag) {
        const sprite = el('div', 'sprite');
        sprite.style.backgroundImage = `url('assets/${char}.png')`;
        const node = el('div', `dino-at ${className}`, tag ? el('span', `tag ${tag.className}`, tag.text) : null, sprite);
        return { node, sprite };
    }

    function meat(className) {
        const node = el('div', `meat ${className}`);
        for (let i = 0; i < 3; i++) node.append(el('i', 'smell'));
        return node;
    }

    const MINE = { className: 'mine', text: '나' };
    const FRIEND = { className: 'friend', text: '친구' };

    function waitingLine(text) {
        const dots = el('span', 'dots', el('i'), el('i'), el('i'));
        dots.setAttribute('aria-hidden', 'true');
        const line = el('p', 'waiting', text, dots);
        line.setAttribute('role', 'status');
        return line;
    }

    async function copyText(text) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch (error) { // https가 아닌 주소에서는 위 방법을 쓸 수 없습니다
            const box = el('textarea');
            box.value = text;
            document.body.append(box);
            box.select();
            const copied = document.execCommand('copy');
            box.remove();
            return copied;
        }
    }

    function create(view, { onHost, onJoin, onFind, onLogin, onGuest, onPractice, onBoard, onCancel, onMenu, onLeave }) {
        let joining = null; // 코드 입력 화면이 열려 있을 때만 있습니다

        function show(title, corner, actors, ...content) {
            joining = null;
            const scene = el('div', 'scene', el('div', 'ground'), ...actors);
            scene.setAttribute('aria-hidden', 'true');
            view.showOverlay('online-lobby', scene, el('h1', '', title),
                corner.menu ? GameView.menuButton('corner', corner.onClick) : button('corner', corner.onClick, corner.label), ...content.filter(Boolean));
        }

        /** 오른쪽 위에서 메인 메뉴 왼쪽으로 늘어서는 버튼. place는 second나 third입니다 */
        const boardButton = place => button(`corner ${place}`, onBoard, '리더보드');

        const menuButton = (className, title, note, onClick) =>
            button(`menu ${className}`, onClick, el('strong', '', title), el('small', '', note));

        function entry({ name, message = '' }) {
            const input = el('input', 'nickname');
            input.maxLength = GUEST_NAME_LENGTH;
            input.autocomplete = 'off';
            input.spellcheck = false;
            input.enterKeyHint = 'go';
            input.placeholder = '닉네임';
            input.setAttribute('aria-label', '닉네임');
            input.value = name;
            const enter = button('primary wide', () => {}, '친구와 놀기');
            enter.type = 'submit';
            const form = el('form', 'card slim', el('p', '', '가입하지 않아도 친구와 놀 수 있어요'), input, enter,
                el('p', `note ${message ? 'wrong' : ''}`, message || '로그인하면 랭크 게임도 할 수 있어요'),
                button('quiet wide', onLogin, '로그인'));
            const render = () => { enter.disabled = !input.value.trim(); };
            input.addEventListener('input', render);
            form.addEventListener('submit', e => {
                e.preventDefault();
                onGuest(input.value.trim());
            });
            show('온라인 대결', { menu: true, onClick: onMenu },
                [meat('middle'), dino('doux', 'left').node, dino('mort', 'right flip').node], form, boardButton('second'));
            render();
            if (!view.touched()) input.focus(); // 휴대폰에서는 화면 키보드가 버튼을 가리므로, 누를 때만 엽니다
        }

        function home({ name, rating, emblem, guest, locked, status = '' }) {
            const info = status
                ? el('p', 'pill notice', status)
                : el('p', 'pill', picture(emblem), el('span', 'name', name), el('span', '', rating));
            info.setAttribute('role', 'status');
            show('온라인 대결', { menu: true, onClick: onMenu },
                [meat('middle'), dino('doux', 'left').node, dino('mort', 'right flip').node],
                el('div', 'column',
                    menuButton('primary', '방 만들기', '코드를 보내 친구를 불러요', onHost),
                    menuButton('', '코드로 들어가기', '친구가 보낸 코드를 넣어요', () => join({ name, rating, emblem, guest, locked })),
                    guest
                        ? menuButton('', '랭크 게임', '로그인하면 할 수 있어요', onLogin)
                        : locked ? menuButton('', '랭크 게임', '먼저 랭크 연습을 끝내야 해요', onPractice)
                        : menuButton('', '랭크 게임', '비슷한 실력과 겨루고 등급을 올려요', onFind),
                    info),
                locked ? null : button('corner second', onPractice, '랭크 연습'),
                boardButton(locked ? 'second' : 'third'));
        }

        function hosting(code) {
            const tiles = el('div', 'tiles', ...[...code].map(letter => el('span', 'tile', letter)));
            tiles.setAttribute('role', 'img');
            tiles.setAttribute('aria-label', `방 코드 ${[...code].join(' ')}`);
            const copy = button('primary wide', async () => {
                const copied = await copyText(code);
                copy.classList.toggle('done', copied);
                copy.firstChild.textContent = copied ? '복사했어요!' : '위 코드를 직접 알려 주세요';
            }, '코드 복사');
            show('방을 만들었어요', { label: '방 닫기', onClick: onCancel },
                [meat('front'), dino('mort', 'waiter hopping', MINE).node],
                el('div', 'card', el('p', '', '이 코드를 친구에게 보내 주세요'), tiles, copy, waitingLine('친구를 기다리는 중')));
        }

        function searching() {
            show('상대를 찾고 있어요', { label: '찾기 취소', onClick: onCancel },
                [meat('front'), dino('mort', 'waiter hopping', MINE).node],
                el('div', 'card', el('p', '', '실력이 비슷한 상대부터 찾아요'),
                    el('p', 'note', '오래 기다릴수록 더 넓게 찾아요'), waitingLine('찾는 중')));
        }

        function join(profile) {
            const tiles = Array.from({ length: CODE_LENGTH }, () => el('span', 'tile empty'));
            const input = el('input');
            input.setAttribute('aria-label', `방 코드 ${CODE_LENGTH}글자`);
            input.autocomplete = 'off';
            input.spellcheck = false;
            input.autocapitalize = 'characters';
            input.enterKeyHint = 'go';
            const box = el('div', 'tiles entry', ...tiles, input);
            const help = el('p', 'note');
            help.setAttribute('role', 'status');
            const enter = button('primary wide', () => {}, '들어가기');
            enter.type = 'submit';
            const form = el('form', 'card', el('p', '', '친구가 보낸 코드를 넣어 주세요'), box, help, enter);

            const tell = (text, wrong) => {
                help.textContent = text;
                help.classList.toggle('wrong', Boolean(wrong));
            };
            const render = () => {
                tiles.forEach((tile, i) => { tile.textContent = input.value[i] || ''; });
                enter.disabled = input.value.length !== CODE_LENGTH;
            };
            input.addEventListener('input', () => {
                const code = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);
                if (input.value !== code) input.value = code; // 휴대폰 키보드는 글자를 다시 넣으면 겹쳐 쓰기도 합니다
                tell('영어와 숫자 4글자예요');
                render();
            });
            form.addEventListener('submit', e => {
                e.preventDefault();
                if (input.value.length !== CODE_LENGTH) return;
                enter.disabled = true;
                onJoin(input.value);
            });
            show('코드로 들어가기', { label: '뒤로', onClick: () => home(profile) },
                [dino('doux', 'guest', MINE).node], form);
            tell('영어와 숫자 4글자예요');
            render();
            input.focus();
            joining = {
                fail() {
                    input.value = '';
                    render();
                    tell('그런 방이 없어요. 코드를 다시 확인해 주세요', true);
                    box.classList.remove('shake');
                    void box.offsetWidth; // 연달아 틀려도 다시 흔들리게 합니다
                    box.classList.add('shake');
                    input.focus();
                }
            };
        }

        /** 컷신에 나오는 공룡. 서 있는 그림 위에 다른 동작의 그림을 겹쳐 두고 CSS가 때맞춰 바꿉니다. */
        function actor(char, className, tag) {
            const { node } = dino(char, className, tag);
            node.append(el('div', 'running'));
            return node;
        }

        /**
         * 친구가 들어온 3초 컷신. 고기를 먹으려는 방 주인 앞에 친구가 떨어지고, 방 주인이 고기를 물고 달아납니다.
         * 오른쪽 빈 곳에서만 움직이고, 버튼을 누르면 바로 넘어갑니다. 남은 초를 바꾸는 함수를 돌려줍니다.
         */
        function greet({ host, mine, friend, seconds, onSkip }) {
            const holder = actor('mort', 'holder', host ? MINE : FRIEND);
            holder.append(el('div', 'grabbing'), el('b', 'gasp', '!'));
            const puff = el('div', 'puff', ...Array.from({ length: 6 }, () => el('i')));
            const count = el('span', 'count', String(seconds));
            const row = (tag, name) => el('div', 'player', el('span', `tag ${tag.className}`, tag.text), el('span', 'name', name));
            show(host ? GREETING.host : GREETING.guest, { label: '나가기', onClick: onLeave },
                [el('div', 'ground rolling'), puff, el('div', 'meat snatched'),
                    actor('doux-smug', 'chaser', host ? FRIEND : MINE), holder],
                el('div', 'card', row(MINE, mine), row(FRIEND, friend),
                    el('div', 'next', el('span', '', '캐릭터 고르러 가요'), count),
                    button('quiet wide', onSkip, '바로 고르기')));
            return left => { count.textContent = String(left); };
        }

        return { entry, home, hosting, searching, greet, joinFailed() { if (joining) joining.fail(); } };
    }

    return { create };
})();
