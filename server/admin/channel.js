/**
 * 관리 도구(scripts/admin.js)와 켜져 있는 게임 서버를 잇는 통로.
 * 인터넷 포트가 아니라 유닉스 소켓 파일이라서, 서버 컴퓨터 안에서만 쓸 수 있습니다.
 * ADMIN_SOCKET이 비어 있으면 열리지 않습니다.
 */
const fs = require('fs');
const http = require('http');

function openAdminChannel(socketPath, lobby) {
    fs.rmSync(socketPath, { force: true }); // 갑자기 꺼졌을 때 남은 파일
    const server = http.createServer((req, res) => {
        const kick = req.method === 'POST' && req.url.match(/^\/ban\/([0-9a-f-]{36})$/);
        let answer;
        if (req.method === 'GET' && req.url === '/status') answer = { ...lobby.status(), uptime: process.uptime() };
        else if (kick) answer = { kicked: lobby.kickBanned(kick[1]) };
        res.writeHead(answer ? 200 : 404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(answer || {}));
    });
    server.on('error', error => console.error('관리 통로를 열지 못했습니다:', error));
    server.listen(socketPath, () => fs.chmodSync(socketPath, 0o600));
    return server;
}

/** 서버가 꺼져 있거나 통로가 없으면 null을 돌려줍니다. */
function askServer(socketPath, method, url) {
    if (!socketPath) return Promise.resolve(null);
    return new Promise((resolve, reject) => {
        const req = http.request({ socketPath, method, path: url, timeout: 5000 }, res => {
            let body = '';
            res.setEncoding('utf8');
            res.on('data', chunk => { body += chunk; });
            res.on('end', () => {
                if (res.statusCode === 200) resolve(JSON.parse(body));
                else reject(new Error(`게임 서버가 ${res.statusCode}로 답했습니다`));
            });
        });
        req.on('timeout', () => req.destroy(new Error('게임 서버가 답하지 않습니다')));
        req.on('error', error => {
            if (['ENOENT', 'ECONNREFUSED'].includes(error.code)) resolve(null);
            else reject(error);
        });
        req.end();
    });
}

module.exports = { openAdminChannel, askServer };
