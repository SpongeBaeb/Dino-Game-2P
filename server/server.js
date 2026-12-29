const express = require('express');
const cors = require('cors');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
require('dotenv').config({ path: path.join(__dirname, '.env') });

require('./admin/journal').markErrors();

const { initDatabase } = require('./models/schema');
const authRoutes = require('./routes/auth');
const leaderboardRoutes = require('./routes/leaderboard');
const profileRoutes = require('./routes/profile');
const User = require('./models/User');
const Match = require('./models/Match');
const attachLobby = require('./multiplayer/lobby');
const { createGuest } = require('./multiplayer/guest');
const { openAdminChannel } = require('./admin/channel');
const { nextRatings } = require('./multiplayer/mmr');
const { standing } = require('./multiplayer/standing');

const app = express();
// 화면에 쓰는 파일만 내보냅니다. 저장소의 나머지(.git, server, tools)는 보이지 않습니다
const ROOT = path.join(__dirname, '..');
for (const dir of ['assets', 'css', 'js']) app.use(`/${dir}`, express.static(path.join(ROOT, dir)));
app.get(/^\/([a-z-]+\.html)?$/, (req, res, next) => {
    res.sendFile(req.params[0] || 'index.html', { root: ROOT }, error => { if (error) next(error.status === 404 ? undefined : error); });
});

const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: process.env.FRONTEND_URL || 'http://localhost:8080',
        credentials: true
    }
});

const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:8080',
    credentials: true
}));
app.use(express.json());

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/leaderboard', leaderboardRoutes);
app.use('/api/profile', profileRoutes);

// Health check
app.get('/health', (req, res) => {
    res.json({ status: 'OK', message: 'Server is running' });
});

// 온라인 대전
const lobby = attachLobby(io, {
    async authenticate({ token, guest, key }) {
        if (!token && guest !== undefined) {
            const user = createGuest(guest, key);
            if (!user) throw new Error('badGuestName');
            return user;
        }
        let userId;
        try {
            userId = jwt.verify(token, process.env.JWT_SECRET).userId;
        } catch (error) {
            throw new Error('unauthorized');
        }
        const user = await User.findById(userId);
        if (!user) throw new Error('unauthorized');
        if (user.is_banned) throw new Error('banned');
        return { userId: user.id, username: user.username, mmr: user.mmr, needsTutorial: !await User.finishedTutorial(user.id) };
    },

    async saveResult({ p1, p2, winner, seconds }) {
        // 순위는 보여 주기만 하는 것이라, 못 구해도 결과는 저장합니다
        const rankOf = ({ userId }) => User.getStanding(userId).then(row => row && row.rank).catch(() => null);
        const load = async player => ({ mmr: (await User.findById(player.userId)).mmr, games: await Match.countAll(player.userId), rank: await rankOf(player) });
        const [a, b] = await Promise.all([load(p1), load(p2)]);
        const [mmr1, mmr2] = nextRatings(a, b, { p1: 1, draw: .5, p2: 0 }[winner]);
        await User.updateMMR(p1.userId, mmr1);
        await User.updateMMR(p2.userId, mmr2);
        await Match.create(p1.userId, p2.userId, winner === 'draw' ? null : { p1, p2 }[winner].userId, seconds);
        const place = async (player, before) => standing({
            username: player.username, before, after: await rankOf(player),
            listFrom: (offset, limit) => User.getTopMMR(limit, offset)
        }).catch(error => { console.error('순위 불러오기 실패:', error); return null; });
        const [place1, place2] = await Promise.all([place(p1, a.rank), place(p2, b.rank)]);
        return { p1: { mmr: mmr1, games: a.games + 1, standing: place1 }, p2: { mmr: mmr2, games: b.games + 1, standing: place2 } };
    }
});

// Global Error Handler
app.use((err, req, res, next) => {
    if (err.status >= 400 && err.status < 500) return res.status(err.status).json({ error: 'Bad request' }); // 깨진 JSON처럼 보낸 쪽의 잘못
    console.error('🔥 Unhandled Error:', err);
    res.status(500).json({
        error: 'Internal Server Error',
        message: process.env.NODE_ENV === 'development' ? err.message : 'Something went wrong'
    });
});

// Start server
const startServer = async () => {
    try {
        // Initialize database
        await initDatabase();

        if (process.env.ADMIN_SOCKET) openAdminChannel(process.env.ADMIN_SOCKET, lobby);

        server.listen(PORT, () => {
            console.log(`\n🚀 Server running on port ${PORT}`);
            console.log(`📊 API Base URL: http://localhost:${PORT}/api`);
            console.log(`🔐 Auth endpoints: /api/auth/register, /api/auth/login`);
            console.log(`🏆 Leaderboard: /api/leaderboard`);
            console.log(`🎮 Socket.IO: Real-time multiplayer enabled`);
        });
    } catch (error) {
        console.error('Failed to start server:', error);
        process.exit(1);
    }
};

startServer();

module.exports = { io };

