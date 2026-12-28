const K = 32;

/** 같은 상대와의 경기는 하루에 이만큼만 MMR에 반영합니다. 둘이 짜고 점수를 올리지 못하게 막습니다. */
const RATED_PER_DAY = 3;

/** 이긴 쪽과 진 쪽의 새 MMR (Elo). MMR은 0 아래로 내려가지 않습니다. */
function nextRatings(winner, loser) {
    const expected = 1 / (1 + Math.pow(10, (loser - winner) / 400));
    const change = Math.round(K * (1 - expected));
    return { winner: winner + change, loser: Math.max(0, loser - change) };
}

module.exports = { nextRatings, RATED_PER_DAY };
