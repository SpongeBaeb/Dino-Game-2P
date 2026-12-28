const K = 32;

/** 이긴 쪽과 진 쪽의 새 MMR (Elo). MMR은 0 아래로 내려가지 않습니다. */
function nextRatings(winner, loser) {
    const expected = 1 / (1 + Math.pow(10, (loser - winner) / 400));
    const change = Math.round(K * (1 - expected));
    return { winner: winner + change, loser: Math.max(0, loser - change) };
}

module.exports = { nextRatings };
