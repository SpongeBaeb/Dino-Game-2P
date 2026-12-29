const express = require('express');
const router = express.Router();
const Score = require('../models/Score');
const User = require('../models/User');
const authMiddleware = require('../middleware/authMiddleware');
const { resolveLook, titleLabel } = require('../looks');

const readLimit = (req, usual) => Math.min(Math.max(parseInt(req.query.limit) || usual, 1), 100);

function describe({ username, mmr, look: saved }, rank) {
    // 경기 수와 승수는 줄지 않으므로 저장할 때 확인한 것으로 충분합니다.
    const look = resolveLook(username, saved, { mmr, rank, matches: Infinity, wins: Infinity });
    return { username, mmr, look, title: titleLabel(look.title) };
}

// Get leaderboard
router.get('/', async (req, res) => {
    try {
        const limit = readLimit(req, 100);
        const gameMode = req.query.mode || 'all';

        const leaderboard = await Score.getLeaderboard(limit, gameMode);
        res.json({ leaderboard });
    } catch (error) {
        console.error('Leaderboard error:', error);
        res.status(500).json({ error: 'Server error fetching leaderboard' });
    }
});

// Get MMR leaderboard
router.get('/mmr', async (req, res) => {
    try {
        const limit = readLimit(req, 10);
        const users = await User.getTopMMR(limit);
        res.json({ leaderboard: users.map((user, i) => describe(user, i + 1)) });
    } catch (error) {
        console.error('MMR Leaderboard error:', error);
        res.status(500).json({ error: 'Server error fetching MMR leaderboard' });
    }
});

// 순위표에서 내 줄. 순위표에 나오지 않는 사람이면 me는 null
router.get('/mmr/me', authMiddleware, async (req, res) => {
    try {
        const user = await User.getStanding(req.userId);
        res.json({ me: user && { rank: user.rank, ...describe(user, user.rank) } });
    } catch (error) {
        console.error('My rank error:', error);
        res.status(500).json({ error: 'Server error fetching my rank' });
    }
});

// Submit score (protected route)
router.post('/submit', authMiddleware, async (req, res) => {
    try {
        const { score, gameMode, roundSurvived } = req.body;
        const userId = req.userId;

        if (!score || score < 0) {
            return res.status(400).json({ error: 'Valid score is required' });
        }

        const newScore = await Score.create(userId, score, gameMode, roundSurvived);
        const rank = await Score.getUserRank(userId);

        res.json({
            message: 'Score submitted successfully',
            score: newScore,
            rank
        });
    } catch (error) {
        console.error('Score submission error:', error);
        res.status(500).json({ error: 'Server error submitting score' });
    }
});

// Get user stats (protected route)
router.get('/stats', authMiddleware, async (req, res) => {
    try {
        const userId = req.userId;

        const bestScore = await Score.getUserBest(userId);
        const rank = await Score.getUserRank(userId);

        res.json({
            bestScore: bestScore?.score || 0,
            rank,
            username: req.username
        });
    } catch (error) {
        console.error('Stats error:', error);
        res.status(500).json({ error: 'Server error fetching stats' });
    }
});

module.exports = router;
