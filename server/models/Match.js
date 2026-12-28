const db = require('../config/db');

const Match = {
    // winnerId는 비기면 null
    async create(player1Id, player2Id, winnerId, seconds) {
        await db.query(
            'INSERT INTO match_history (player1_id, player2_id, winner_id, duration_seconds) VALUES ($1, $2, $3, $4)',
            [player1Id, player2Id, winnerId, seconds]
        );
    },

    // MMR에 반영한 경기 수. 저장하는 경기는 모두 MMR에 반영한 경기입니다
    async countAll(userId) {
        const result = await db.query(
            'SELECT COUNT(*)::int AS count FROM match_history WHERE $1 IN (player1_id, player2_id)',
            [userId]
        );
        return result.rows[0].count;
    },

    // 두 사람이 오늘(한국 시간 0시부터) 저장한 경기 수
    async countToday(userA, userB) {
        const result = await db.query(
            `SELECT COUNT(*)::int AS count FROM match_history
            WHERE ((player1_id = $1 AND player2_id = $2) OR (player1_id = $2 AND player2_id = $1))
                AND ended_at >= date_trunc('day', NOW() AT TIME ZONE 'Asia/Seoul') AT TIME ZONE 'Asia/Seoul'`,
            [userA, userB]
        );
        return result.rows[0].count;
    }
};

module.exports = Match;
