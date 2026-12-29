const db = require('../config/db');
const bcrypt = require('bcryptjs');

// 순위표에 나오는 사람 가운데 u보다 앞선 사람 수 + 1. getTopMMR의 차례와 같습니다
const RANK = `(SELECT COUNT(*)::int + 1 FROM users o
                    WHERE NOT o.is_hidden AND o.is_banned IS NOT TRUE
                        AND (o.mmr > u.mmr OR (o.mmr = u.mmr AND o.created_at < u.created_at)))`;

const User = {
    // Create new user
    async create(username, email, password) {
        const passwordHash = await bcrypt.hash(password, 10);
        const result = await db.query(
            'INSERT INTO users (username, email, password_hash) VALUES ($1, $2, $3) RETURNING id, username, email, mmr, created_at',
            [username, email, passwordHash]
        );
        return result.rows[0];
    },

    // Find user by email. 대소문자만 다르게 적어도 찾고, 그런 계정이 둘이면 똑같이 적은 쪽을 고릅니다
    async findByEmail(email) {
        const result = await db.query(
            'SELECT * FROM users WHERE LOWER(email) = LOWER($1) ORDER BY email = $1 DESC, created_at LIMIT 1',
            [email]
        );
        return result.rows[0];
    },

    // Find user by username
    async findByUsername(username) {
        const result = await db.query(
            'SELECT * FROM users WHERE username = $1',
            [username]
        );
        return result.rows[0];
    },

    // Find user by ID
    async findById(id) {
        const result = await db.query(
            'SELECT id, username, email, mmr, is_banned, ban_reason, created_at, last_login FROM users WHERE id = $1',
            [id]
        );
        return result.rows[0];
    },

    // 랭크를 할 수 있는지. 튜토리얼이 생기기 전에 이미 랭크를 해 본 사람은 마친 것으로 칩니다
    async finishedTutorial(userId) {
        const result = await db.query(
            `SELECT tutorial_done OR EXISTS (SELECT 1 FROM match_history WHERE u.id IN (player1_id, player2_id)) AS done
            FROM users u WHERE u.id = $1`,
            [userId]
        );
        return Boolean(result.rows[0]?.done);
    },

    // 없는 계정이면 false
    async finishTutorial(userId) {
        const result = await db.query('UPDATE users SET tutorial_done = TRUE WHERE id = $1', [userId]);
        return result.rowCount > 0;
    },

    // Verify password
    async verifyPassword(password, passwordHash) {
        return await bcrypt.compare(password, passwordHash);
    },

    // Update last login
    async updateLastLogin(userId) {
        await db.query(
            'UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = $1',
            [userId]
        );
    },

    // Update MMR
    async updateMMR(userId, newMMR) {
        const result = await db.query(
            'UPDATE users SET mmr = $1 WHERE id = $2 RETURNING mmr',
            [newMMR, userId]
        );
        return result.rows[0];
    },

    // Get Top MMR Users
    async getTopMMR(limit = 10, offset = 0) {
        const result = await db.query(
            'SELECT username, mmr, look FROM users WHERE NOT is_hidden AND is_banned IS NOT TRUE ORDER BY mmr DESC, created_at LIMIT $1 OFFSET $2',
            [limit, offset]
        );
        return result.rows;
    },

    // 순위표에서 이 사람의 줄. 숨긴 사람과 차단된 사람은 null
    async getStanding(userId) {
        const result = await db.query(
            `SELECT u.username, u.mmr, u.look, ${RANK} AS rank FROM users u
            WHERE u.id = $1 AND NOT u.is_hidden AND u.is_banned IS NOT TRUE`,
            [userId]
        );
        return result.rows[0] || null;
    },

    // 꾸미기와, 잠금 조건을 따질 기록
    async getProfile(userId) {
        const result = await db.query(
            `SELECT u.username, u.look, u.mmr,
                ${RANK} AS rank,
                (SELECT COUNT(*)::int FROM match_history WHERE u.id IN (player1_id, player2_id)) AS matches,
                (SELECT COUNT(*)::int FROM match_history WHERE winner_id = u.id) AS wins
            FROM users u WHERE u.id = $1`,
            [userId]
        );
        if (!result.rows[0]) return null;
        const { username, look, ...stats } = result.rows[0];
        return { username, look, stats };
    },

    // 보낸 슬롯만 바꾸고 나머지는 그대로 둡니다.
    async updateLook(userId, change) {
        const result = await db.query(
            'UPDATE users SET look = look || $1::jsonb WHERE id = $2 RETURNING look',
            [JSON.stringify(change), userId]
        );
        return result.rows[0].look;
    }
};

module.exports = User;
