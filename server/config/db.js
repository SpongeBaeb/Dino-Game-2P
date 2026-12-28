const { Pool } = require('pg');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    database: process.env.DB_NAME || 'runner_game',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD,
});

// Test database connection
pool.on('connect', () => {
    if (require.main?.filename === path.join(__dirname, '../server.js')) console.log('✅ Database connected successfully');
});

pool.on('error', (err) => {
    // 끊긴 연결은 pg가 버리고 다음 요청 때 새로 만듭니다. 서버를 끄면 하던 경기가 모두 사라집니다
    console.error('❌ Unexpected database error:', err);
});

module.exports = {
    query: (text, params) => pool.query(text, params),
    pool
};
