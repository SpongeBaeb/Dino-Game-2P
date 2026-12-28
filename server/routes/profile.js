const express = require('express');
const router = express.Router();
const User = require('../models/User');
const authMiddleware = require('../middleware/authMiddleware');
const { resolveLook, checkChange, listOptions } = require('../looks');

const describe = profile => ({
    username: profile.username,
    mmr: profile.stats.mmr,
    look: resolveLook(profile.username, profile.look, profile.stats),
    options: listOptions(profile.stats)
});

// 내 꾸미기와 고를 수 있는 항목
router.get('/look', authMiddleware, async (req, res) => {
    try {
        const profile = await User.getProfile(req.userId);
        if (!profile) return res.status(404).json({ error: 'User not found' });
        res.json(describe(profile));
    } catch (error) {
        console.error('Profile error:', error);
        res.status(500).json({ error: 'Server error loading look' });
    }
});

// 바꿀 슬롯만 보냅니다. 예: { "flagColor": "red" }
router.put('/look', authMiddleware, async (req, res) => {
    try {
        const profile = await User.getProfile(req.userId);
        if (!profile) return res.status(404).json({ error: 'User not found' });
        const problem = checkChange(req.body, profile.stats);
        if (problem) return res.status(400).json({ error: problem });
        profile.look = await User.updateLook(req.userId, req.body);
        res.json(describe(profile));
    } catch (error) {
        console.error('Profile error:', error);
        res.status(500).json({ error: 'Server error saving look' });
    }
});

// 랭크 튜토리얼을 마쳤습니다
router.post('/tutorial', authMiddleware, async (req, res) => {
    try {
        if (!await User.finishTutorial(req.userId)) return res.status(404).json({ error: 'User not found' });
        res.json({ done: true });
    } catch (error) {
        console.error('Profile error:', error);
        res.status(500).json({ error: 'Server error saving tutorial' });
    }
});

module.exports = router;
