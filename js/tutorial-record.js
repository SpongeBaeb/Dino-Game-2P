/**
 * 랭크 튜토리얼을 마쳤다는 기록. 계정마다 서버에 저장하고, 서버가 이 기록을 보고 랭크를 열어 줍니다.
 *
 *   await TutorialRecord.finish()  // 'saved' | 'guest'(로그인하지 않음) | 'failed'
 *   await TutorialRecord.claim()   // 로그인 전에 마친 기록이 있으면 지금 계정에 저장합니다
 */
const TutorialRecord = (() => {
    'use strict';

    const WAITING = 'tutorialDone'; // 로그인하기 전에 마친 기록. 처음 로그인한 계정 하나에만 옮깁니다

    async function finish() {
        const token = localStorage.getItem('authToken');
        if (token) {
            try {
                const response = await fetch('/api/profile/tutorial', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
                if (response.ok) {
                    localStorage.removeItem(WAITING);
                    return 'saved';
                }
                if (response.status !== 401) return 'failed';
            } catch (error) {
                return 'failed';
            }
        }
        localStorage.setItem(WAITING, '1'); // 로그인한 지 오래된 사람도 다시 로그인하면 이어집니다
        return 'guest';
    }

    async function claim() {
        if (localStorage.getItem(WAITING) && localStorage.getItem('authToken')) await finish();
    }

    return { finish, claim };
})();
