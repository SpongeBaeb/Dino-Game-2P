# 이미지 목록

2026-12-28 기준. "새 경기 화면"은 `js/game-view.js`(멀티 작업 브랜치)입니다.

## 계속 쓰기

| 파일 | 크기 | 쓰는 곳 | 메모 |
|---|---|---|---|
| `mort.png`, `doux.png`, `tard.png`, `vita.png` | 576×24, 24×24가 24칸 | 캐릭터 | 0~3 대기, 4~9 달리기, 14~16 피격, 18~23 슬라이드 |
| `fireball.png` | 896×64, 64×64가 14칸 | 공격 | 실제 그림은 높이 6픽셀이라 가늘게 보임 |
| `explosion.png` | 432×48, 48×48이 9칸 | 피격, 2단 점프 | |
| `wall.png` | 18×19 | 공격 | 20×20으로 늘려 써서 도트가 고르지 않음. 새로 그릴 후보 |
| `background.png` | 2675×1338, 4.8MB | 지금 경기 배경 | 새 경기 화면은 이 그림으로 만든 `scenery/`의 WebP(모두 합쳐 약 0.22MB)를 불러옴. 원본이라 지우거나 압축하지 않음 |

## 새 화면이 모두 들어오면 삭제

지금은 `index.html`, `single.html`, `online.html`이 쓰고 있어 먼저 지우면 화면이 깨집니다.

- `main.png`, `red.png`, `yellow.png`, `green.png`, `blue.png`: 기존 메뉴
- `black_long.png`: 메뉴의 AI 훈련 버튼
- `ground.png`: 기존 땅. 새 경기 화면은 도트 땅을 코드로 그림

## 삭제함 (2026-12-28)

화면에 그리는 곳이 없던 `run_sheet.png`, `fall_sheet.png`, `bomb.png`, `black_short.png`, `ground_tile.png`. 필요하면 git 기록에서 되살릴 수 있습니다.

기존 `single.html`의 미리 불러오기 목록에 `ground_tile.png`가 한 줄 남아 있지만 화면에는 영향이 없고, 새 싱글 화면에는 없습니다.

## 출처

- 공룡 4종: Arks의 [Dino Characters](https://arks.itch.io/dino-characters)로 추정. CC BY 4.0이라 게임 안에 출처 표기가 필요함
- 나머지: 저장소에 출처 기록 없음. 확인 필요
