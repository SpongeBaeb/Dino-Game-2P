# 이미지 목록

2026-12-28 기준. "새 경기 화면"은 `js/game-view.js`입니다.

## 계속 쓰기

| 파일 | 크기 | 쓰는 곳 | 메모 |
|---|---|---|---|
| `mort.png`, `doux.png`, `tard.png`, `vita.png` | 576×24, 24×24가 24칸 | 캐릭터 | 0~3 대기, 4~9 달리기, 14~16 피격, 18~23 슬라이드 |
| `tiers/*.webp` | 256×256 | 리더보드와 시상대의 등급 엠블럼(트리케라톱스) | 원본과 만드는 법은 `design/emblems/blender` |
| `explosion.png` | 432×48, 48×48이 9칸 | 이제 쓰지 않음(더블 점프는 `js/double-jump.js`가 그림) | |

## 지금은 쓰지 않음

`fireball.png`, `wall.png`는 화면에서 불러오지 않습니다.

`scenery/`와 `menu/`의 `mountain.png`, `hills.png`, `meadow.png`는 `tools/draw-scenery.py`가 그린 도트 배경입니다. 색과 모양은 그 파일에서 고칩니다.

## 삭제함 (2026-12-28)

- 화면에 그리는 곳이 없던 `run_sheet.png`, `fall_sheet.png`, `bomb.png`, `black_short.png`, `ground_tile.png`
- 새 화면으로 바뀌어 쓰지 않게 된 `main.png`, `red.png`, `yellow.png`, `green.png`, `blue.png`, `black_long.png`, `ground.png`

필요하면 git 기록에서 되살릴 수 있습니다.

## 출처

- 공룡 4종: Arks의 [Dino Characters](https://arks.itch.io/dino-characters)로 추정. CC BY 4.0이라 게임 안에 출처 표기가 필요함
- 효과음과 배경음악: 소리 파일이 없음. `js/sound-effects.js`와 `js/music-tracks.js`가 계산으로 만들며, 다른 곳에서 가져온 소리나 곡, 샘플을 쓰지 않음
- 나머지: 저장소에 출처 기록 없음. 확인 필요
