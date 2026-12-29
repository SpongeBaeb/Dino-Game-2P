/**
 * 온라인 대전의 흐름: 상대 찾기 또는 친구 방 → 캐릭터 선택 → 경기 → 결과
 * 친구 방은 4글자 코드로 만나며, 결과를 저장하지 않아 MMR이 바뀌지 않습니다. 끝나면 둘 다 원할 때 한 판 더 합니다.
 * 모르는 상대와의 경기는 같은 상대와 몇 판을 하든 모두 저장하고 MMR에 반영합니다.
 *
 * 가입하지 않은 손님과 랭크 튜토리얼을 마치지 않은 사람은 친구 방만 쓸 수 있습니다.
 *
 * 받는 이벤트: find, host, join(code), again, cancel, pick(char), unpick, skins({ meat }), input({ action, tick, seq }), leave
 * 보내는 이벤트: rtt(응답 콜백), lag(ms), me, waiting, hosting, joinFailed, idle, found, pick, unpick, pickRejected, start, snapshot, over, mustWait({ seconds }), againAsked, againGone, opponentLeft, replaced, outdated, banned
 */
const { performance } = require('perf_hooks');
const { randomInt } = require('crypto');
const GameRules = require('../../js/game-rules.js');
const GameSession = require('./gameSession');
const { PLACEMENT_GAMES } = require('./mmr');

const CHARACTERS = ['mort', 'doux', 'tard', 'vita'];
const TICK_MS = 1000 / GameRules.RULES.TICKS_PER_SECOND;
const PICK_SECONDS = 20;
const GREET_SECONDS = 3; // 친구가 들어온 컷신 길이. css/online-lobby.css의 컷신과 맞춥니다
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 헷갈리는 0과 O, 1과 I는 뺐습니다
const CODE_LENGTH = 4;
const RTT_EVERY_MS = 1000;
const REMATCH_WAIT_SECONDS = 10; // 방금 만난 상대와는 한쪽이 이만큼 기다린 뒤에만 다시 만납니다

/**
 * 랭크에서 캐릭터를 고르다 나간 사람이 다시 줄을 서기까지 기다리는 시간(초). 하루 안에 거듭할수록 길어집니다.
 * 연결이 끊긴 것과 일부러 창을 닫은 것은 구별할 수 없으므로, 처음은 다시 접속하는 동안 지나갈 만큼만 짧게 둡니다.
 */
const LEAVE_WAITS = [30, 120, 600];
const LEAVE_MEMORY_MS = 24 * 60 * 60 * 1000;

/** 스킨은 모습일 뿐이라 이름의 모양만 확인합니다. 모르는 이름은 화면이 기본 스킨으로 그립니다. */
function cleanSkins(skins) {
    const out = {};
    for (const kind of ['meat']) {
        const id = skins && skins[kind];
        if (typeof id === 'string' && /^[a-z0-9-]{1,20}$/.test(id)) out[kind] = id;
    }
    return out;
}

/**
 * authenticate(auth): 접속할 때 보낸 { token } 또는 { guest: 닉네임, key }로 { userId, username, mmr, guest, needsTutorial }를 돌려주거나 Error를 던집니다.
 * saveResult({ p1, p2, winner, seconds }): 결과를 저장하고 { p1: { mmr, games }, p2: { mmr, games } }를 돌려줍니다. 새 MMR과, 이 경기까지 저장한 경기 수입니다.
 * 결과 화면에 그대로 보낼 순위 standing(standing.js)도 함께 담을 수 있습니다.
 */
function attachLobby(io, {
    authenticate, saveResult,
    pickSeconds = PICK_SECONDS, greetSeconds = GREET_SECONDS, rematchWaitSeconds = REMATCH_WAIT_SECONDS, leaveWaits = LEAVE_WAITS
}) {
    const online = new Map(); // userId → socket
    let queue = [];           // { socket, since }
    const hosts = new Map();  // 친구 방 코드 → 기다리는 socket
    const rooms = new Set();
    const leaves = new Map(); // userId → 랭크에서 고르다 나간 시각들
    const lastMet = new Map(); // userId → 줄을 서서 마지막으로 만난 상대의 userId. 다시 접속해도 남습니다

    io.use(async (socket, next) => {
        try {
            socket.data.user = await authenticate(socket.handshake.auth || {});
            next();
        } catch (error) {
            next(error);
        }
    });

    io.on('connection', socket => {
        const { user } = socket.data;
        // 서버를 업데이트하기 전에 열어 둔 화면은 규칙이 달라 장면이 어긋나므로, 새로 고친 뒤에 들어오게 합니다
        const { rules } = socket.handshake.auth || {};
        if (rules !== GameRules.VERSION) {
            // 버전을 알리지 않는 옛 화면은 outdated를 모릅니다. 새로 고치는 버튼이 나오는 안내는 replaced뿐입니다
            socket.emit(rules === undefined ? 'replaced' : 'outdated');
            socket.disconnect(true);
            return;
        }
        const older = online.get(user.userId);
        online.set(user.userId, socket);
        if (older) { // 같은 계정은 한 창에서만 합니다. 자기 자신과 만나는 일도 막습니다
            older.emit('replaced');
            older.disconnect(true);
        }
        socket.emit('me', { username: user.username, mmr: user.mmr, guest: Boolean(user.guest), needsTutorial: Boolean(user.needsTutorial) });
        measureRtt(socket);
        const measuring = setInterval(() => measureRtt(socket), RTT_EVERY_MS);

        socket.on('find', () => {
            if (user.needsTutorial) return; // 튜토리얼을 마치면 화면이 새로 접속하므로 그때 다시 확인합니다
            if (user.guest) return; // 임시 계정을 계속 만들어 MMR을 올리지 못하게 합니다
            if (socket.data.room || queue.some(q => q.socket === socket)) return;
            const seconds = secondsToWait(user.userId);
            if (seconds > 0) {
                endAgain(socket);
                return socket.emit('mustWait', { seconds });
            }
            closeHost(socket);
            endAgain(socket);
            queue.push({ socket, since: Date.now() });
            socket.emit('waiting');
            matchPlayers();
        });
        socket.on('host', () => {
            if (socket.data.room) return;
            dequeue(socket);
            closeHost(socket);
            endAgain(socket);
            const code = newCode();
            hosts.set(code, socket);
            socket.data.hostCode = code;
            socket.emit('hosting', { code });
        });
        socket.on('join', code => {
            if (socket.data.room) return;
            const host = typeof code === 'string' ? hosts.get(code.toUpperCase()) : undefined;
            if (!host || host === socket) {
                socket.emit('joinFailed');
                return;
            }
            dequeue(socket);
            closeHost(socket);
            closeHost(host);
            endAgain(socket);
            openRoom([host, socket], { friendly: true, host });
        });
        socket.on('again', () => again(socket));
        socket.on('cancel', () => {
            dequeue(socket);
            closeHost(socket);
            if (!socket.data.room) socket.emit('idle');
        });
        socket.on('pick', char => { if (socket.data.room) pick(socket.data.room, socket.data.player, char); });
        socket.on('skins', skins => {
            const room = socket.data.room;
            if (room && !room.session) room.skins[socket.data.player] = cleanSkins(skins);
        });
        socket.on('unpick', () => { if (socket.data.room) unpick(socket.data.room, socket.data.player); });
        socket.on('input', data => {
            const room = socket.data.room;
            if (room && room.session) room.session.input(socket.data.player, data);
        });
        socket.on('leave', () => leave(socket));
        socket.on('disconnect', () => {
            clearInterval(measuring);
            dequeue(socket);
            closeHost(socket);
            leave(socket);
            if (online.get(user.userId) === socket) online.delete(user.userId);
        });
    });

    /** 왕복 시간은 서버가 잽니다. 클라이언트가 보낸 값은 속일 수 있습니다. */
    function measureRtt(socket) {
        const sent = performance.now();
        socket.emit('rtt', () => {
            const ms = performance.now() - sent;
            const { data } = socket;
            data.rtt = data.rtt === undefined ? ms : data.rtt + (ms - data.rtt) * 0.25;
            if (data.room && data.room.session) sendLag(data.room);
        });
    }

    /** 두 사람 모두 느린 쪽에 맞춰야 상대의 공격을 똑같이 일찍 봅니다. */
    function sendLag(room) {
        broadcast(room, 'lag', Math.max(...['p1', 'p2'].map(player => room.sockets[player].data.rtt || 0)));
    }

    function recentLeaves(userId) { return (leaves.get(userId) || []).filter(at => Date.now() - at < LEAVE_MEMORY_MS); }

    function secondsToWait(userId) {
        const recent = recentLeaves(userId);
        if (!recent.length) return 0;
        const wait = leaveWaits[Math.min(recent.length, leaveWaits.length) - 1];
        return Math.ceil(wait - (Date.now() - recent[recent.length - 1]) / 1000);
    }

    function dequeue(socket) { queue = queue.filter(q => q.socket !== socket); }

    function newCode() {
        let code;
        do {
            code = Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');
        } while (hosts.has(code));
        return code;
    }

    function closeHost(socket) {
        hosts.delete(socket.data.hostCode);
        socket.data.hostCode = null;
    }

    /** 방금 만난 상대는 뒤로 미루고, 다른 사람과 먼저 만나게 합니다. */
    function matchPlayers() {
        const now = Date.now();
        const waited = q => (now - q.since) / 1000;
        const justMet = (a, b) => {
            const [idA, idB] = [a.socket.data.user.userId, b.socket.data.user.userId];
            return lastMet.get(idA) === idB || lastMet.get(idB) === idA;
        };
        pairUp(waited, (a, b) => !justMet(a, b));
        pairUp(waited, (a, b) => Math.max(waited(a), waited(b)) >= rematchWaitSeconds);
    }

    /** MMR 차이 100까지 바로 만나고, 기다린 1초마다 50씩 넓어집니다. */
    function pairUp(waited, allowed) {
        const range = q => 100 + waited(q) * 50;
        for (let i = 0; i < queue.length; i++) {
            const a = queue[i];
            let best = null;
            for (const b of queue.slice(i + 1)) {
                if (!allowed(a, b)) continue;
                const gap = Math.abs(a.socket.data.user.mmr - b.socket.data.user.mmr);
                if (gap <= Math.max(range(a), range(b)) && (!best || gap < best.gap)) best = { b, gap };
            }
            if (!best) continue;
            queue = queue.filter(q => q !== a && q !== best.b);
            const [idA, idB] = [a.socket.data.user.userId, best.b.socket.data.user.userId];
            lastMet.set(idA, idB);
            lastMet.set(idB, idA);
            openRoom([a.socket, best.b.socket]);
            i--;
        }
    }

    /** host: 컷신에서 고기를 지키는, 친구 방을 만든 socket. 없으면 컷신 없이 바로 캐릭터를 고릅니다. */
    function openRoom(pair, { friendly = false, host = null } = {}) {
        // 먼저 온 사람이나 방을 만든 사람이 늘 먼저 뛰지 않도록 무작위로 정합니다
        const [p1, p2] = Math.random() < 0.5 ? pair : [...pair].reverse();
        const room = { friendly, sockets: { p1, p2 }, chars: {}, skins: {}, session: null, timer: null };
        rooms.add(room);
        for (const player of ['p1', 'p2']) {
            const socket = room.sockets[player];
            socket.data.room = room;
            socket.data.player = player;
        }
        const greeting = host ? greetSeconds : 0;
        const names = room.names = { p1: p1.data.user.username, p2: p2.data.user.username };
        for (const player of ['p1', 'p2']) room.sockets[player].emit('found', {
            you: player, pickSeconds, friendly,
            // 강한 사람을 보고 피하지 못하도록 랭크 상대의 이름은 경기가 시작할 때 알려 줍니다
            names: friendly ? names : { [player]: names[player] },
            host: room.sockets[player] === host,
            greetSeconds: greeting
        });
        // 시간이 지나면 남은 캐릭터로 정해 상대가 끝없이 기다리지 않게 합니다
        room.timer = setTimeout(() => {
            for (const player of ['p1', 'p2']) {
                if (!room.chars[player]) pick(room, player, CHARACTERS.find(c => !Object.values(room.chars).includes(c)));
            }
        }, (pickSeconds + greeting) * 1000);
    }

    function broadcast(room, event, data) {
        for (const player of ['p1', 'p2']) room.sockets[player].emit(event, data);
    }

    function pick(room, player, char) {
        if (room.session || room.chars[player] || !CHARACTERS.includes(char)) return;
        if (Object.values(room.chars).includes(char)) {
            room.sockets[player].emit('pickRejected');
            return;
        }
        room.chars[player] = char;
        broadcast(room, 'pick', { player, char });
        if (room.chars.p1 && room.chars.p2) startMatch(room);
    }

    /** 둘 다 고르기 전까지는 고른 것을 물릴 수 있습니다 */
    function unpick(room, player) {
        if (room.session || !room.chars[player]) return;
        delete room.chars[player];
        broadcast(room, 'unpick', { player });
    }

    function startMatch(room) {
        clearTimeout(room.timer);
        // 두 사람이 고른 고기 중 하나로 겨룹니다. 고기가 넘어가도 모양이 바뀌지 않게 합니다
        const { meat } = room.skins[randomInt(2) ? 'p1' : 'p2'] || {};
        for (const player of ['p1', 'p2']) room.skins[player] = cleanSkins({ meat });
        room.startedAt = performance.now();
        room.ticks = 0;
        room.session = new GameSession({
            chars: room.chars,
            onSnapshot: snapshot => broadcast(room, 'snapshot', snapshot),
            onFinish: match => finishMatch(room, match)
        });
        // 대결 화면의 등급 엠블럼에 씁니다. 손님은 null
        const mmrs = { p1: room.sockets.p1.data.user.mmr, p2: room.sockets.p2.data.user.mmr };
        broadcast(room, 'start', { chars: room.chars, skins: room.skins, names: room.names, mmrs });
        sendLag(room);
        room.session.sendSnapshot();
    }

    async function finishMatch(room, match) {
        const users = { p1: room.sockets.p1.data.user, p2: room.sockets.p2.data.user };
        const seconds = Math.round(match.tick / GameRules.RULES.TICKS_PER_SECOND);
        const winner = GameRules.winner(match);
        closeRoom(room);
        const before = { p1: users.p1.mmr, p2: users.p2.mmr };
        let after = null;
        // 나가서 끝난 경기는 다시 할 상대가 없습니다
        const again = room.friendly && match.endReason !== 'forfeit';
        if (again) offerAgain(room);
        if (!room.friendly) {
            try {
                after = await saveResult({ p1: users.p1, p2: users.p2, winner, seconds });
            } catch (error) {
                console.error('경기 결과 저장 실패:', error);
            }
        }
        for (const player of ['p1', 'p2']) {
            if (after) users[player].mmr = after[player].mmr;
            room.sockets[player].emit('over', {
                winner, reason: match.endReason, scores: match.scores,
                mmr: { before: before[player], after: users[player].mmr },
                saved: after !== null,
                standing: after && after[player].standing || null,
                friendly: room.friendly, again,
                placement: after && after[player].games <= PLACEMENT_GAMES ? { game: after[player].games, of: PLACEMENT_GAMES } : null
            });
        }
    }

    // ---------- 친구와 한 판 더 ----------

    /** 두 사람이 결과 창에 있는 동안 함께 갖는 { sockets, ready }. 한 사람이라도 떠나면 없어집니다. */
    function offerAgain(room) {
        const offer = { sockets: Object.values(room.sockets), ready: new Set() };
        for (const socket of offer.sockets) socket.data.again = offer;
    }

    function again(socket) {
        const offer = socket.data.again;
        if (!offer || offer.ready.has(socket)) return;
        offer.ready.add(socket);
        if (offer.ready.size < 2) {
            offer.sockets.find(other => other !== socket).emit('againAsked');
            return;
        }
        for (const player of offer.sockets) player.data.again = null;
        openRoom(offer.sockets, { friendly: true });
    }

    function endAgain(socket) {
        const offer = socket.data.again;
        if (!offer) return;
        for (const player of offer.sockets) player.data.again = null;
        offer.sockets.find(other => other !== socket).emit('againGone');
    }

    function leave(socket) {
        endAgain(socket);
        const room = socket.data.room;
        if (!room) return;
        const player = socket.data.player;
        if (room.session) { // 경기 중에 나가면 집니다
            room.session.forfeit(player);
            endAgain(socket); // 승부가 난 뒤의 장면에서 나갔으면 한 판 더를 물어보던 중입니다
            return;
        }
        const { userId } = socket.data.user;
        if (!room.friendly && room.timer) leaves.set(userId, [...recentLeaves(userId), Date.now()]);
        closeRoom(room);
        room.sockets[player === 'p1' ? 'p2' : 'p1'].emit('opponentLeft');
    }

    function closeRoom(room) {
        clearTimeout(room.timer);
        rooms.delete(room);
        for (const player of ['p1', 'p2']) {
            const { data } = room.sockets[player];
            data.room = null;
            data.player = null;
        }
    }

    // setInterval은 조금씩 늦어지므로, 실제로 흐른 시간만큼 틱을 진행합니다
    const loop = setInterval(() => {
        const now = performance.now();
        for (const room of rooms) {
            if (!room.session) continue;
            const due = Math.floor((now - room.startedAt) / TICK_MS);
            if (due - room.ticks > 60) { // 서버가 1초 넘게 멈췄으면 몰아서 진행하지 않습니다
                room.startedAt += (due - room.ticks - 1) * TICK_MS;
                room.ticks++;
                room.session.tick();
                continue;
            }
            while (room.ticks < due && !room.session.finished) {
                room.ticks++;
                room.session.tick();
            }
        }
    }, TICK_MS / 2);
    const matching = setInterval(matchPlayers, 1000);

    /** 관리 도구에 보여줄 지금 상태 */
    function status() {
        return {
            players: [...online.values()].map(socket => socket.data.user.username),
            rooms: rooms.size,
            searching: queue.length,
            hosting: hosts.size
        };
    }

    /** 방금 차단된 사람을 내보냅니다. 경기 중이었다면 나간 것으로 처리되어 집니다. 접속해 있지 않으면 false. */
    function kickBanned(userId) {
        const socket = online.get(userId);
        if (!socket) return false;
        socket.emit('banned');
        socket.disconnect(true);
        return true;
    }

    return { status, kickBanned, close() { clearInterval(loop); clearInterval(matching); rooms.forEach(room => clearTimeout(room.timer)); } };
}

module.exports = attachLobby;
