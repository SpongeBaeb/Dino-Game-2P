/**
 * 꾸미기 항목(깃발, 칭호, 스킨)의 목록과 잠금 조건.
 * users.look(JSONB)에 { 슬롯: 고른 id } 형태로 저장합니다.
 *
 * 새 항목은 SLOTS에 { id, label } 한 줄을 더하면 저장과 검증이 됩니다. id는 저장되는 값이라 바꾸지 마세요.
 * 잠긴 항목은 hint(조건 설명)와 ok(stats)를 함께 적습니다. stats = { mmr, rank, matches, wins }
 */
const { atLeast } = require('../js/tiers.js');

const SLOTS = {
    flagColor: ['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink'].map(id => ({ id, label: id })),
    flagSymbol: ['star', 'claw', 'meteor', 'egg', 'bolt', 'bone', 'flame'].map(id => ({ id, label: id })),
    title: [
        { id: 'rookie', label: 'Rookie' },
        { id: 'egg-breaker', label: 'Egg Breaker', hint: 'Play 10 online matches', ok: s => s.matches >= 10 },
        { id: 'old-fossil', label: 'Old Fossil', hint: 'Play 100 online matches', ok: s => s.matches >= 100 },
        { id: 'meteor-rider', label: 'Meteor Rider', hint: 'Win 10 online matches', ok: s => s.wins >= 10 },
        { id: 'bone-collector', label: 'Bone Collector', hint: 'Win 50 online matches', ok: s => s.wins >= 50 },
        { id: 'gold-digger', label: 'Gold Digger', hint: 'Be Gold or higher', ok: s => atLeast(s.mmr, 'gold') },
        { id: 'diamond-dino', label: 'Diamond Dino', hint: 'Be Diamond or higher', ok: s => atLeast(s.mmr, 'diamond') },
        { id: 'volcano-king', label: 'Volcano King', hint: 'Be ranked 1st', ok: s => s.rank === 1 }
    ]
};

/**
 * 스킨 슬롯과 기본값. 스킨 목록은 그림을 그리는 js/walls.js와 js/meats.js가 갖고 있으므로,
 * 여기서는 id 모양만 검사합니다. 목록에 없는 id는 그리는 쪽에서 기본값으로 바꿉니다.
 */
const SKINS = { wall: 'totem', meat: 'classic' };
const isSkinId = id => typeof id === 'string' && /^[a-z0-9-]{1,20}$/.test(id);

const unlocked = (option, stats) => !option.ok || option.ok(stats);
const find = (slot, id) => SLOTS[slot].find(option => option.id === id);

/** 깃발을 고르지 않은 사람은 닉네임에 따라 정해진 깃발을 받습니다. */
function defaultLook(username) {
    let hash = 7;
    for (const ch of username) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
    const { flagColor, flagSymbol } = SLOTS;
    return {
        flagColor: flagColor[hash % flagColor.length].id,
        flagSymbol: flagSymbol[Math.floor(hash / flagColor.length) % flagSymbol.length].id,
        title: 'rookie',
        ...SKINS
    };
}

/** 저장된 값에서 지금 보여줄 모습. 없어진 항목이나 조건이 더는 맞지 않는 항목은 기본값으로 돌아갑니다. */
function resolveLook(username, saved, stats) {
    const look = defaultLook(username);
    for (const slot of Object.keys(SLOTS)) {
        const option = find(slot, saved?.[slot]);
        if (option && unlocked(option, stats)) look[slot] = option.id;
    }
    for (const slot of Object.keys(SKINS)) if (isSkinId(saved?.[slot])) look[slot] = saved[slot];
    return look;
}

/** 저장 요청 검사. 문제가 있으면 이유를, 없으면 null을 돌려줍니다. */
function checkChange(change, stats) {
    if (!change || typeof change !== 'object' || Array.isArray(change)) return 'Invalid look';
    for (const [slot, id] of Object.entries(change)) {
        if (Object.hasOwn(SKINS, slot) && isSkinId(id)) continue;
        const option = Object.hasOwn(SLOTS, slot) && find(slot, id);
        if (!option) return `Unknown choice for ${slot}`;
        if (!unlocked(option, stats)) return `${option.label} is locked: ${option.hint}`;
    }
    return null;
}

/** 꾸미기 화면에 보낼 목록 */
function listOptions(stats) {
    return Object.fromEntries(Object.entries(SLOTS).map(([slot, options]) =>
        [slot, options.map(o => ({ id: o.id, label: o.label, hint: o.hint, unlocked: unlocked(o, stats) }))]));
}

const titleLabel = id => find('title', id).label;

module.exports = { SLOTS, SKINS, defaultLook, resolveLook, checkChange, listOptions, titleLabel };
