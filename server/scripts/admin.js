/**
 * 관리 도구. 서버 컴퓨터 안에서만 실행합니다. 설치된 서버에서는 "sudo dinojam-admin"으로 씁니다.
 * 웹 화면이나 관리자 계정이 없으므로, 인터넷에서 관리 기능에 들어올 길이 없습니다.
 */
const { randomInt } = require('crypto');
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { askServer } = require('../admin/channel');

const HELP = `사용법: sudo dinojam-admin <명령>

  status                      접속 인원과 최근 24시간 오류 수
  errors [시간]               최근 오류 보기 (기본 24시간)
  find <글자>                 닉네임이나 이메일로 계정 찾기
  banned                      차단하거나 숨긴 계정 모두 보기
  rename <계정> <새 닉네임>   닉네임 바꾸기
  hide <계정>                 리더보드에서 숨기기 (게임은 계속 할 수 있음)
  unhide <계정>               리더보드에 다시 보이기
  ban <계정> [이유]           온라인 대전을 막고 리더보드에서 빼기
  unban <계정>                차단 풀기
  password <계정>             임시 비밀번호 만들기

<계정>에는 닉네임, 이메일, id 가운데 하나를 넣습니다. 띄어쓰기가 있으면 "따옴표"로 감싸세요.`;

const PASSWORD_LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789'; // 헷갈리는 글자는 뺐습니다
const PASSWORD_LENGTH = 12;
const COLUMNS = 'id, username, email, mmr, is_banned, ban_reason, is_hidden, last_login';

class AdminError extends Error {}

/** 닉네임에 숨은 제어 문자가 터미널을 조작하지 못하게 합니다. */
const clean = text => String(text).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '�');

function describe(user) {
    const marks = [
        user.is_banned && `차단됨${user.ban_reason ? `: ${user.ban_reason}` : ''}`,
        user.is_hidden && '숨김'
    ].filter(Boolean);
    return clean(`${user.username}  <${user.email}>  MMR ${user.mmr}${marks.length ? `  [${marks.join(', ')}]` : ''}`)
        + `\n    id ${user.id}  마지막 로그인 ${user.last_login ? user.last_login.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }) : '없음'}`;
}

async function list(where, params = []) {
    const { rows } = await db.query(`SELECT ${COLUMNS} FROM users WHERE ${where} ORDER BY username LIMIT 50`, params);
    return rows;
}

/** 닉네임을 남의 이메일처럼 지은 사람이 있을 수 있어서, 둘 이상이 맞으면 고르지 않고 멈춥니다. */
async function pickUser(who) {
    if (!who) throw new AdminError('어느 계정인지 적어 주세요.');
    const users = await list('username = $1 OR email = $1 OR id::text = $1', [who]);
    if (users.length === 0) throw new AdminError(`"${clean(who)}" 계정이 없습니다. find로 찾아보세요.`);
    if (users.length > 1) throw new AdminError(`여러 계정이 맞습니다. id로 골라 주세요.\n${users.map(describe).join('\n')}`);
    return users[0];
}

const update = async (user, set, params = []) => {
    const { rows } = await db.query(`UPDATE users SET ${set} WHERE id = $1 RETURNING ${COLUMNS}`, [user.id, ...params]);
    return rows[0];
};

const showList = users => users.length ? users.map(describe).join('\n') : '없습니다.';

const commands = {
    async status() {
        const server = await askServer(process.env.ADMIN_SOCKET, 'GET', '/status');
        const { rows: [total] } = await db.query(
            `SELECT (SELECT COUNT(*) FROM users) AS users,
                (SELECT COUNT(*) FROM match_history WHERE ended_at > LOCALTIMESTAMP - INTERVAL '24 hours') AS matches`);
        const lines = server ? [
            `게임 서버: 켜져 있음 (${Math.floor(server.uptime / 3600)}시간 ${Math.floor(server.uptime / 60) % 60}분째)`,
            `온라인 접속: ${server.players.length}명 (경기 방 ${server.rooms}개, 상대 찾는 중 ${server.searching}명, 친구 기다리는 중 ${server.hosting}명)`,
            ...(server.players.length ? [`  ${server.players.map(clean).join(', ')}`] : [])
        ] : ['게임 서버: 연결할 수 없음 (꺼져 있거나 다시 켜지는 중)'];
        return [...lines, `가입한 계정: ${total.users}개`, `최근 24시간 랭크 경기: ${total.matches}판`].join('\n');
    },

    async find(part) {
        if (!part) throw new AdminError('찾을 글자를 적어 주세요.');
        return showList(await list('strpos(lower(username), lower($1)) > 0 OR strpos(lower(email), lower($1)) > 0', [part]));
    },

    async banned() {
        return showList(await list('is_banned OR is_hidden'));
    },

    async rename(who, name = '') {
        const user = await pickUser(who);
        const next = name.trim();
        const length = [...next].length;
        if (length < 3 || length > 20 || clean(next) !== next) throw new AdminError('새 닉네임은 3글자에서 20글자까지예요.');
        try {
            return `"${clean(user.username)}" 닉네임을 바꿨습니다.\n${describe(await update(user, 'username = $2', [next]))}`;
        } catch (error) {
            if (error.code === '23505') throw new AdminError(`"${next}" 닉네임은 이미 쓰는 사람이 있습니다.`);
            throw error;
        }
    },

    async hide(who) {
        return `리더보드에서 숨겼습니다.\n${describe(await update(await pickUser(who), 'is_hidden = TRUE'))}`;
    },

    async unhide(who) {
        return `숨김을 풀었습니다.\n${describe(await update(await pickUser(who), 'is_hidden = FALSE'))}`;
    },

    async ban(who, ...reason) {
        const user = await update(await pickUser(who), 'is_banned = TRUE, ban_reason = $2', [reason.join(' ').slice(0, 255) || null]);
        let live;
        try {
            const answer = await askServer(process.env.ADMIN_SOCKET, 'POST', `/ban/${user.id}`);
            if (!answer) live = '게임 서버에 연결할 수 없어, 접속 중인지는 확인하지 못했습니다.';
            else live = answer.kicked ? '접속 중이어서 바로 내보냈습니다.' : '지금은 접속해 있지 않습니다.';
        } catch (error) {
            live = `접속 중인지는 확인하지 못했습니다 (${error.message}).`;
        }
        return `차단했습니다. ${live}\n${describe(user)}`;
    },

    async unban(who) {
        return `차단을 풀었습니다.\n${describe(await update(await pickUser(who), 'is_banned = FALSE, ban_reason = NULL'))}`;
    },

    async password(who) {
        const user = await pickUser(who);
        const password = Array.from({ length: PASSWORD_LENGTH }, () => PASSWORD_LETTERS[randomInt(PASSWORD_LETTERS.length)]).join('');
        await update(user, 'password_hash = $2', [await bcrypt.hash(password, 10)]);
        return `${describe(user)}\n임시 비밀번호: ${password}\n지금만 보입니다. 본인에게만 알려 주세요. 예전 비밀번호는 더 이상 쓸 수 없습니다.`;
    }
};

async function run([name, ...args]) {
    if (!name || !Object.hasOwn(commands, name)) {
        console.log(HELP);
        return name && !['help', '--help', '-h'].includes(name) ? 1 : 0;
    }
    try {
        console.log(await commands[name](...args));
        return 0;
    } catch (error) {
        console.error(error instanceof AdminError ? error.message : error);
        return 1;
    }
}

run(process.argv.slice(2)).then(async code => {
    process.exitCode = code;
    await db.pool.end();
});
