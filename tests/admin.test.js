const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');
const { openAdminChannel, askServer } = require('../server/admin/channel.js');

const ID = '11111111-2222-3333-4444-555555555555';

test('관리 통로로 상태를 묻고, 차단한 사람을 내보낸다', async t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dinojam-'));
    const socketPath = path.join(dir, 'admin.sock');
    fs.writeFileSync(socketPath, ''); // 갑자기 꺼졌을 때 남은 파일이 있어도 열려야 합니다
    const kicked = [];
    const server = openAdminChannel(socketPath, {
        status: () => ({ players: ['rex'], rooms: 0, searching: 1, hosting: 0 }),
        kickBanned: id => { kicked.push(id); return true; }
    });
    t.after(() => { server.close(); fs.rmSync(dir, { recursive: true, force: true }); });
    await once(server, 'listening');

    assert.strictEqual(fs.statSync(socketPath).mode & 0o777, 0o600);
    assert.deepStrictEqual((await askServer(socketPath, 'GET', '/status')).players, ['rex']);
    assert.deepStrictEqual(await askServer(socketPath, 'POST', `/ban/${ID}`), { kicked: true });
    assert.deepStrictEqual(kicked, [ID]);
    await assert.rejects(askServer(socketPath, 'GET', `/ban/${ID}`));
});

test('게임 서버가 꺼져 있으면 null이다', async () => {
    assert.strictEqual(await askServer('/nonexistent/admin.sock', 'GET', '/status'), null);
    assert.strictEqual(await askServer(undefined, 'GET', '/status'), null);
});
