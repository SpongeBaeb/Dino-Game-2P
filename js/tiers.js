/**
 * MMR 등급. 서버(칭호 조건)와 화면이 함께 씁니다.
 *
 * 기준은 tools/simulate-mmr.js로 정했습니다. 모두 1000점에서 시작하고 평균도 1000점쯤에 머물러서,
 * 10판을 넘긴 사람의 대략 27 / 34 / 19 / 10 / 6 / 3%가 브론즈부터 마스터까지 차례로 나뉩니다.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.Tiers = factory();
})(typeof self !== 'undefined' ? self : this, () => {
    'use strict';

    const TIERS = [ // 높은 등급부터. least는 이 등급이 되는 가장 낮은 MMR
        { id: 'master', least: 1300, ko: '마스터', en: 'Master', color: '#c2327f' },
        { id: 'diamond', least: 1200, ko: '다이아몬드', en: 'Diamond', color: '#2f7fe0' },
        { id: 'platinum', least: 1120, ko: '플래티넘', en: 'Platinum', color: '#1f9e93' },
        { id: 'gold', least: 1040, ko: '골드', en: 'Gold', color: '#e0a100' },
        { id: 'silver', least: 920, ko: '실버', en: 'Silver', color: '#8795a5' },
        { id: 'bronze', least: 0, ko: '브론즈', en: 'Bronze', color: '#a8642a' }
    ];

    const tierOf = mmr => TIERS.find(tier => mmr >= tier.least);

    /** 등급 엠블럼 그림의 주소 */
    const emblemOf = mmr => `assets/tiers/${tierOf(mmr).id}.webp`;

    /** mmr이 id 등급이거나 더 높은지 */
    const atLeast = (mmr, id) => mmr >= TIERS.find(tier => tier.id === id).least;

    return { TIERS, tierOf, emblemOf, atLeast };
});
