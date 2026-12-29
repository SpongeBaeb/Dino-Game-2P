// 로그인과 회원가입 화면. 어느 쪽인지는 <main>의 register 클래스로 압니다.
(() => {
    const byId = (id) => document.getElementById(id);
    const page = byId('page');
    const registering = page.classList.contains('register');

    // 끝나면 갈 곳
    const toOnline = new URLSearchParams(location.search).get('next') === 'online'; // 온라인 화면에서 왔으면 그리로 돌아갑니다
    const NEXT_PAGE = toOnline ? 'online.html' : 'index.html';
    if (toOnline) page.querySelector('.other a').search = '?next=online';
    if (localStorage.getItem('authToken')) {
        window.location.replace(NEXT_PAGE);
        return;
    }

    page.append(Sound.buttons());
    Music.play('menu');

    const username = byId('username'); // 회원가입에만 있습니다
    const email = byId('email');
    const password = byId('password');
    const inputs = [username, email, password].filter(Boolean);
    const dino = byId('dino');

    const DEFAULT_HINT = registering ? '비밀번호는 여섯 글자부터예요' : '';
    const STRENGTH_TEXT = ['', '약한 비밀번호예요', '괜찮은 비밀번호예요', '튼튼한 비밀번호예요'];
    const SERVER_ERRORS = {
        'All fields are required': '빈칸을 모두 채워 주세요',
        'Email and password are required': '이메일과 비밀번호를 모두 적어 주세요',
        'Password must be at least 6 characters': '비밀번호는 여섯 글자부터예요',
        'Invalid username': '쓸 수 없는 닉네임이에요',
        'Invalid email': '이메일 주소를 다시 확인해 주세요',
        'Email already registered': '이미 가입한 이메일이에요',
        'Username already taken': '이미 있는 닉네임이에요',
        'Invalid credentials': '이메일이나 비밀번호가 맞지 않아요',
    };

    let error = '';
    let focused = null;
    let peeking = false;
    let walking = false;
    let walkTimer;
    let busy = false;

    // 1280x720으로 그린 화면을 창에 맞춥니다. 세로로 긴 창에서는 480x840 기준입니다.
    let lastWidth = 0;
    function fit() {
        const vw = window.innerWidth, vh = window.innerHeight;
        // 휴대폰 자판이 올라와 높이만 줄었을 때는 화면을 다시 짜지 않습니다.
        if (vw === lastWidth && focused && matchMedia('(pointer: coarse)').matches) return;
        lastWidth = vw;
        const tall = vw < vh;
        const scale = tall ? Math.min(vw / 480, vh / 840) : Math.min(vw / 1280, vh / 720);
        const w = vw / scale;
        page.classList.toggle('tall', tall);
        page.style.setProperty('--scale', scale);
        page.style.setProperty('--w', `${w}px`);
        page.style.setProperty('--h', `${vh / scale}px`);
        page.style.setProperty('--k', tall ? Math.max(.8, w / 1500) : Math.max(1, w / 1500));
    }

    const validName = () => username.value.trim().length >= 3;
    const validEmail = () => email.validity.valid && email.value !== '';
    const validPassword = () => password.value.length >= 6;

    function strength(value) {
        let points = 0;
        if (value.length >= 6) points++;
        if (value.length >= 10) points++;
        if (/[a-z]/.test(value) && /[A-Z]/.test(value)) points++;
        if (/\d/.test(value)) points++;
        if (/[^a-zA-Z\d]/.test(value)) points++;
        return points <= 2 ? 1 : points <= 4 ? 2 : 3;
    }

    function render() {
        // 비밀번호를 칠 때는 눈을 감고 돌아서고, 비밀번호가 보이면 깜짝 놀라 돌아봅니다.
        const revealed = peeking && password.value !== '';
        const lookingAway = focused === password && !revealed && !error;
        dino.classList.toggle('startled', error ? registering : revealed);
        dino.classList.toggle('angry', Boolean(error) && !registering);
        dino.classList.toggle('shut', lookingAway);

        if (registering) {
            const step = [validName(), validEmail(), validPassword()].filter(Boolean).length;
            if (dino.dataset.step !== undefined && Number(dino.dataset.step) !== step) walk();
            dino.dataset.step = step;
            // 평소에는 고기를 보다가, 칸을 채우는 동안 입력 판을 봅니다.
            dino.classList.toggle('left', Boolean(error) || revealed || Boolean(focused && !lookingAway && !walking));
        } else {
            dino.classList.toggle('left', !lookingAway);
        }

        const level = registering && password.value && !error ? strength(password.value) : 0;
        say(error || STRENGTH_TEXT[level] || DEFAULT_HINT, error ? 'wrong' : '');
        if (registering) {
            byId('strength').hidden = !level;
            byId('strength').dataset.level = level;
        }
    }

    // 고기 쪽으로 걸어가는 동안은 앞을 봅니다.
    function walk() {
        walking = true;
        clearTimeout(walkTimer);
        walkTimer = setTimeout(() => { walking = false; render(); }, 550);
    }

    function say(text, kind) {
        const message = byId('message');
        if (message.textContent !== text) message.textContent = text;
        byId('hint').className = `hint ${kind}`;
    }

    function fail(text, input) {
        error = text;
        if (input) input.focus();
        render();
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
            byId('shake').animate(
                [0, -10, 8, -5, 0].map((x) => ({ transform: `translateX(${x}px)` })), 400);
        }
    }

    // 보내기 전에 알 수 있는 잘못: [안내, 고칠 칸]
    function findMistake() {
        if (registering) {
            if (!validName()) return ['닉네임은 세 글자부터예요', username];
            if (!validEmail()) return ['이메일 주소를 다시 확인해 주세요', email];
            if (!validPassword()) return ['비밀번호는 여섯 글자부터예요', password];
        } else {
            if (!email.value || !password.value) {
                return ['이메일과 비밀번호를 모두 적어 주세요', email.value ? password : email];
            }
            if (!validEmail()) return ['이메일 주소를 다시 확인해 주세요', email];
        }
        return null;
    }

    async function submit(event) {
        event.preventDefault();
        if (busy) return;
        const mistake = findMistake();
        if (mistake) return fail(...mistake);

        const body = { email: email.value, password: password.value };
        if (registering) body.username = username.value.trim();
        busy = true;
        byId('go').disabled = true;
        try {
            const response = await fetch(`/api/auth/${registering ? 'register' : 'login'}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            const data = await response.json();
            if (!response.ok) {
                stopWaiting();
                return fail(SERVER_ERRORS[data.error] || '서버에 문제가 생겼어요. 잠시 뒤에 다시 해 주세요');
            }
            localStorage.setItem('authToken', data.token);
            localStorage.setItem('username', data.user.username);
            localStorage.setItem('userId', data.user.id);
        } catch {
            stopWaiting();
            return fail('서버에 연결하지 못했어요. 잠시 뒤에 다시 해 주세요');
        }

        document.activeElement.blur();
        say(registering ? '가입했어요!' : '어서 오세요!', 'good');
        page.classList.add('done');
        setTimeout(() => { window.location.href = NEXT_PAGE; }, 1200);
    }

    function stopWaiting() {
        busy = false;
        byId('go').disabled = false;
    }

    for (const input of inputs) {
        input.addEventListener('focus', () => { focused = input; render(); });
        input.addEventListener('blur', () => {
            focused = null;
            if (!page.classList.contains('done')) render();
        });
        input.addEventListener('input', () => { error = ''; render(); });
    }
    byId('peek').addEventListener('click', () => {
        peeking = !peeking;
        error = '';
        password.type = peeking ? 'text' : 'password';
        byId('peek').textContent = peeking ? '숨기기' : '보기';
        render();
    });
    byId('form').addEventListener('submit', submit);
    window.addEventListener('resize', fit);
    // 뒤로 가기로 돌아왔을 때 달려 나간 모습으로 남지 않게 합니다.
    window.addEventListener('pageshow', (event) => { if (event.persisted) window.location.reload(); });

    fit();
    render();
})();
