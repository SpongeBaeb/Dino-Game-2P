const NAME_LENGTH = 10;
const HIDDEN = /[\p{C}\u115F\u1160\u3164\uFFA0]/gu; // 제어 문자와 한글 채움 문자처럼 눈에 보이지 않는 글자

/**
 * 가입하지 않은 손님. 친구 방에서만 놀 수 있고 데이터베이스에는 남지 않습니다.
 * 회원의 닉네임을 흉내 내지 못하도록 이름 앞에 늘 "손님"이 붙습니다. 쓸 수 없는 이름이면 null.
 * key: 창마다 다른 32자리 16진수. 끊겼다가 다시 들어오면 남아 있던 옛 연결을 닫아, 상대가 오래 기다리지 않게 합니다.
 */
function createGuest(name, key) {
    if (typeof key !== 'string' || !/^[0-9a-f]{32}$/.test(key)) return null;
    if (typeof name !== 'string' || name.length > 100) return null;
    const clean = [...name.normalize('NFC').replace(/\s+/g, ' ').replace(HIDDEN, '').trim()].slice(0, NAME_LENGTH).join('').trim();
    if (!/[\p{L}\p{N}]/u.test(clean)) return null;
    return { userId: `guest:${key}`, username: `손님 ${clean}`, mmr: null, guest: true };
}

module.exports = { createGuest };
