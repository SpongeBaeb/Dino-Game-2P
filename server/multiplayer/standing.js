const AROUND = 2;  // 끝난 자리에서 위아래로 함께 보여 줄 사람 수
const PASSED = 6;  // 순위가 크게 바뀌어도, 제친(또는 제쳐진) 사람은 이만큼만 보여 줍니다

/**
 * 결과 화면의 순위판에 보낼 것: { before, after, near: [{ rank, username, mmr, me }] }
 * near는 경기 뒤의 순위표에서 내 자리 둘레를 위에서부터 자른 것입니다. 지나온 자리 쪽을 더 길게 담습니다.
 * before: 경기 전 순위. listFrom(offset, limit): 순위표의 일부.
 */
async function standing({ username, before, after, listFrom }) {
    if (before === null || after === null) return null; // 순위표에 나오지 않는 사람
    const moved = before - after;
    const top = Math.max(1, after - AROUND - Math.min(PASSED, Math.max(0, -moved)));
    const bottom = after + AROUND + Math.min(PASSED, Math.max(0, moved));
    const rows = await listFrom(top - 1, bottom - top + 1);
    const near = rows.map((row, i) => ({ rank: top + i, username: row.username, mmr: row.mmr, me: row.username === username }));
    const mine = near.find(row => row.me);
    if (!mine) return null; // 그사이 다른 경기가 순위표를 크게 바꿨습니다
    return { before, after: mine.rank, near };
}

module.exports = { standing };
