/**
 * 플레이어가 고른 스킨. { wall: 'totem', meat: 'classic' } 모양입니다.
 *
 * 브라우저에 자리(slot)별로 저장합니다: dinojam.wall.p1, dinojam.meat.p1, dinojam.wall.p2 ...
 * 싱글과 온라인의 '나'는 p1 자리를 씁니다.
 */
const Skins = (() => {
    'use strict';

    const KINDS = { wall: { label: '벽', art: Walls }, meat: { label: '고기', art: Meats } };
    const key = (slot, kind) => `dinojam.${kind}.${slot}`;

    /** 빠졌거나 모르는 값은 기본 스킨으로 채웁니다. */
    function clean(skins) {
        const out = {};
        for (const kind in KINDS) out[kind] = KINDS[kind].art.known(skins && skins[kind]);
        return out;
    }

    function load(slot) {
        const out = {};
        try {
            for (const kind in KINDS) out[kind] = localStorage.getItem(key(slot, kind));
        } catch (error) { /* 저장소를 못 쓰는 브라우저에서는 기본 스킨 */ }
        return clean(out);
    }

    function save(slot, skins) {
        try {
            for (const kind in KINDS) localStorage.setItem(key(slot, kind), skins[kind]);
        } catch (error) { /* 이번 경기에만 적용됩니다 */ }
    }

    /** 다음 스킨의 id. 마지막 다음은 처음입니다. */
    function next(kind, id) {
        const list = KINDS[kind].art.SKINS;
        return list[(list.findIndex(s => s.id === id) + 1) % list.length].id;
    }

    function random() {
        const out = {};
        for (const kind in KINDS) {
            const list = KINDS[kind].art.SKINS;
            out[kind] = list[Math.floor(Math.random() * list.length)].id;
        }
        return out;
    }

    return { KINDS, clean, load, save, next, random };
})();
