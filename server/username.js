const HIDDEN = /[\p{C}\u115F\u1160\u3164\uFFA0]/gu; // 제어 문자와 한글 채움 문자처럼 눈에 보이지 않는 글자
const MIN = 3, MAX = 20; // register.html과 js/account.js의 길이와 맞춥니다

/** 보이지 않는 글자를 빼고 공백을 하나로 모읍니다 */
const tidy = name => name.normalize('NFC').replace(/\s+/g, ' ').replace(HIDDEN, '').trim();

/** 회원 닉네임. 쓸 수 없으면 null. "손님"으로 시작하는 이름은 친구 방의 손님과 헷갈리므로 받지 않습니다. */
function memberName(name) {
    if (typeof name !== 'string') return null;
    const clean = tidy(name);
    if (clean.length < MIN || clean.length > MAX || !/[\p{L}\p{N}]/u.test(clean)) return null;
    return /^손님(\s|$)/.test(clean) ? null : clean;
}

module.exports = { tidy, memberName };
