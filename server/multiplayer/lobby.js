/**
 * 온라인 대전의 흐름: 상대 찾기 또는 친구 방 → 캐릭터 선택 → 경기 → 결과
 * 친구 방은 4글자 코드로 만나며, 결과를 저장하지 않아 MMR이 바뀌지 않습니다.
 *
 * 받는 이벤트: find, host, join(code), cancel, pick(char), input({ action, tick, seq }), leave, rtt(응답 콜백)
 * 보내는 이벤트: me, waiting, hosting, joinFailed, idle, found, pick, pickRejected, start, snapshot, over, opponentLeft, replaced
 */
const { performance } = require('perf_hooks');
const { randomInt } = require('crypto');
const GameRules = require('../../js/game-rules.js');
const GameSession = require('./gameSession');

const CHARACTERS = ['mort', 'doux', 'tard', 'vita'];
const TICK_MS = 1000 / GameRules.RULES.TICKS_PER_SECOND;
const PICK_SECONDS = 20;
const GREET_SECONDS = 3; // 친구가 들어온 장면을 보여 주는 시간
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 헷갈리는 0과 O, 1과 I는 뺐습니다
const CODE_LENGTH = 4;

/**
 * authenticate(token): { userId, username, mmr }를 돌려주거나 Error를 던집니다.
 * saveResult({ p1, p2, winner, seconds }): 결과를 저장하고 { p1: 새 MMR, p2: 새 MMR } 또는 null을 돌려줍니다.
 */
function attachLobby(io, { authenticate, saveResult, pickSeconds = PICK_SECONDS, greetSeconds = GREET_SECONDS }) {
    const online = new Map(); // userId → socket
    let queue = [];           // { socket, since }
    const hosts = new Map();  // 친구 방 코드 → 기다리는 socket
    const rooms = new Set();

    io.use(async (socket, next) => {
        try {
            socket.data.user = await authenticate(socket.handshake.auth && socket.handshake.auth.token);
            next();
        } catch (error) {
            next(error);
        }
    });

    io.on('connection', socket => {
        const { user } = socket.data;
        const older = online.get(user.userId);
        online.set(user.userId, socket);
        if (older) { // 같은 계정은 한 창에서만 합니다. 자기 자신과 만나는 일도 막습니다
            older.emit('replaced');
            older.disconnect(true);
        }
        socket.emit('me', { username: user.username, mmr: user.mmr });

        socket.on('find', () => {
            if (socket.data.room || queue.some(q => q.socket === socket)) return;
            closeHost(socket);
            queue.push({ socket, since: Date.now() });
            socket.emit('waiting');
            matchPlayers();
        });
        socket.on('host', () => {
            if (socket.data.room) return;
            dequeue(socket);
            closeHost(socket);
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
            openRoom(host, socket, true);
        });
        socket.on('cancel', () => {
            dequeue(socket);
            closeHost(socket);
            if (!socket.data.room) socket.emit('idle');
        });
        socket.on('pick', char => { if (socket.data.room) pick(socket.data.room, socket.data.player, char); });
        socket.on('input', data => {
            const room = socket.data.room;
            if (room && room.session) room.session.input(socket.data.player, data);
        });
        socket.on('leave', () => leave(socket));
        socket.on('rtt', reply => { if (typeof reply === 'function') reply(); });
        socket.on('disconnect', () => {
            dequeue(socket);
            closeHost(socket);
            leave(socket);
            if (online.get(user.userId) === socket) online.delete(user.userId);
        });
    });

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

    /** MMR 차이 100까지 바로 만나고, 기다린 1초마다 50씩 넓어집니다. */
    function matchPlayers() {
        const now = Date.now();
        const range = q => 100 + (now - q.since) / 1000 * 50;
        for (let i = 0; i < queue.length; i++) {
            const a = queue[i];
            let best = null;
            for (const b of queue.slice(i + 1)) {
                const gap = Math.abs(a.socket.data.user.mmr - b.socket.data.user.mmr);
                if (gap <= Math.max(range(a), range(b)) && (!best || gap < best.gap)) best = { b, gap };
            }
            if (!best) continue;
            queue = queue.filter(q => q !== a && q !== best.b);
            openRoom(a.socket, best.b.socket);
            i--;
        }
    }

    function openRoom(p1, p2, friendly = false) {
        const room = { friendly, sockets: { p1, p2 }, chars: {}, session: null, timer: null };
        rooms.add(room);
        for (const player of ['p1', 'p2']) {
            const socket = room.sockets[player];
            socket.data.room = room;
            socket.data.player = player;
        }
        const names = { p1: p1.data.user.username, p2: p2.data.user.username };
        for (const player of ['p1', 'p2']) room.sockets[player].emit('found', { you: player, names, pickSeconds, friendly, greetSeconds: friendly ? greetSeconds : 0 });
        // 시간이 지나면 남은 캐릭터로 정해 상대가 끝없이 기다리지 않게 합니다
        room.timer = setTimeout(() => {
            for (const player of ['p1', 'p2']) {
                if (!room.chars[player]) pick(room, player, CHARACTERS.find(c => !Object.values(room.chars).includes(c)));
            }
        }, (pickSeconds + (friendly ? greetSeconds : 0)) * 1000);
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

    function startMatch(room) {
        clearTimeout(room.timer);
        room.startedAt = performance.now();
        room.ticks = 0;
        room.session = new GameSession({
            onSnapshot: snapshot => broadcast(room, 'snapshot', snapshot),
            onFinish: match => finishMatch(room, match)
        });
        broadcast(room, 'start', { chars: room.chars });
        room.session.sendSnapshot();
    }

    async function finishMatch(room, match) {
        const users = { p1: room.sockets.p1.data.user, p2: room.sockets.p2.data.user };
        const seconds = Math.round(match.tick / GameRules.RULES.TICKS_PER_SECOND);
        const winner = GameRules.winner(match);
        closeRoom(room);
        const before = { p1: users.p1.mmr, p2: users.p2.mmr };
        let after = null;
        if (!room.friendly) {
            try {
                after = await saveResult({ p1: users.p1, p2: users.p2, winner, seconds });
            } catch (error) {
                console.error('경기 결과 저장 실패:', error);
            }
        }
        for (const player of ['p1', 'p2']) {
            if (after) users[player].mmr = after[player];
            room.sockets[player].emit('over', {
                winner, reason: match.endReason, scores: match.scores,
                mmr: { before: before[player], after: users[player].mmr },
                saved: after !== null,
                friendly: room.friendly
            });
        }
    }

    function leave(socket) {
        const room = socket.data.room;
        if (!room) return;
        const player = socket.data.player;
        if (room.session) { // 경기 중에 나가면 집니다
            room.session.forfeit(player);
            return;
        }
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

    return { close() { clearInterval(loop); clearInterval(matching); rooms.forEach(room => clearTimeout(room.timer)); } };
}

module.exports = attachLobby;
