const { randomUUID } = require('crypto');

const NAME_LENGTH = 10;
const HIDDEN = /[\p{C}\u115F\u1160\u3164\uFFA0]/gu; // 제어 문자와 한글 채움 문자처럼 눈에 보이지 않는 글자

/**
 * 가입하지 않은 손님. 친구 방에서만 놀 수 있고 데이터베이스에는 남지 않습니다.
 * 회원의 닉네임을 흉내 내지 못하도록 이름 앞에 늘 "손님"이 붙습니다. 쓸 수 없는 이름이면 null.
 */
function createGuest(name) {
    if (typeof name !== 'string' || name.length > 100) return null;
    const clean = [...name.normalize('NFC').replace(/\s+/g, ' ').replace(HIDDEN, '').trim()].slice(0, NAME_LENGTH).join('').trim();
    if (!/[\p{L}\p{N}]/u.test(clean)) return null;
    return { userId: `guest:${randomUUID()}`, username: `손님 ${clean}`, mmr: null, guest: true };
}

module.exports = { createGuest };
