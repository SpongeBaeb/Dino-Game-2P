const K = 32;

/** 같은 상대와의 경기는 하루에 이만큼만 MMR에 반영합니다. 둘이 짜고 점수를 올리지 못하게 막습니다. */
const RATED_PER_DAY = 3;

/** 첫 PLACEMENT_GAMES판은 점수를 두 배로 움직여 제 실력 자리를 빨리 찾게 합니다. 상대의 점수는 보통 폭으로 움직입니다. */
const PLACEMENT_GAMES = 10;
const PLACEMENT_K = 64;

/**
 * 첫 PLACEMENT_GAMES판을 마친 사람이 아직 못 마친 사람과 하면 점수를 4분의 1만 움직입니다.
 * 새 계정을 만들어 일부러 져 주는 것으로 점수를 올리기 어렵게 합니다.
 * 이길 때만 줄이면 새로 온 사람을 만날수록 손해이므로, 질 때와 비길 때도 똑같이 줄입니다.
 */
const NEWCOMER_K = K / 4;

/**
 * 경기 뒤 두 사람의 새 MMR (Elo). MMR은 0 아래로 내려가지 않습니다.
 * a, b: { mmr, games: 지금까지 MMR에 반영한 경기 수 }
 * score: a가 이기면 1, 비기면 0.5, 지면 0. 비기면 점수가 높던 쪽이 내려가고 낮던 쪽이 올라갑니다.
 */
function nextRatings(a, b, score) {
    const expected = 1 / (1 + Math.pow(10, (b.mmr - a.mmr) / 400));
    const isNew = player => player.games < PLACEMENT_GAMES;
    const next = (player, opponent, surprise) => {
        const k = isNew(player) ? PLACEMENT_K : isNew(opponent) ? NEWCOMER_K : K;
        return Math.max(0, player.mmr + Math.sign(surprise) * Math.round(k * Math.abs(surprise)));
    };
    return [next(a, b, score - expected), next(b, a, expected - score)];
}

module.exports = { nextRatings, RATED_PER_DAY, PLACEMENT_GAMES };
