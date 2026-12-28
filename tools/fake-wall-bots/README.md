# 가짜 벽을 정할 때 쓴 봇

게임은 이 폴더를 쓰지 않는다. `js/game-rules.js`를 그대로 불러와 시험한다. 사람이 한 경기가 아니다.

- `node compare.js 200 보통 '{"FAKE_WALL_COST":25}'` 콤보만 쓰기와 가짜 섞기의 비교. 실력은 초보, 보통, 고수
- `node dodgeable.js 1000` 무작위 공격을, 18틱 늦게 아는 주자가 모두 피할 수 있는지
- `node dodgeable-after-fake.js 1200` 가짜 뒤에 벽과 불이 바로 오는 조합을 훑는다. 숫자는 라운드가 지난 틱
