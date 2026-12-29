# js 폴더

| 파일 | 하는 일 |
| --- | --- |
| `game-rules.js` | 모든 모드가 함께 쓰는 경기 규칙. 화면과 시계를 쓰지 않는다 |
| (공룡별 능력치) | `game-rules.js`의 `TRAITS`. 고치면 `tools/simulate-chars.js`(특수 공격과 도망자 동작까지)로 승률을 다시 재고, 선택 화면의 `TRAIT_WORDS`(`game-view.js`)도 맞춘다 |
| `game-view.js` | 모든 모드가 함께 쓰는 경기 화면, 캐릭터 선택, 일시정지, 결과 창, 안내 창 |
| `fireball.js` | 불덩이 도트 애니메이션(날아갈 때, 쏠 때, 맞을 때). 그림 파일 없이 코드로 그린다 |
| `pixels.js` | 맞붙은 그림 사이에 선이 비치지 않게 화면 픽셀에 맞춰 그리는 도구 |
| `walls.js` | 공룡마다 다른 입체 기둥 벽. 솟는 모습과 부서지는 모습. 크기와 판정은 모두 같고, 그림 파일 없이 코드로 그린다 |
| `meats.js` | 고기 스킨의 그림 |
| `skins.js` | 고른 고기 스킨의 기본값과 브라우저 저장 |
| `scenery.js` | 경기 배경. 낮, 노을, 화산 폭발, 밤. 그림은 `tools/scenery-blender`의 블렌더 모델로 만든다 |
| `versus.js` | 경기 시작 전 카운트다운의 대결 화면. 역할과 조작 키, 내 공룡을 가리키는 작은 화살표를 보여 준다. 키캡은 `tools/bake-guide.py`로 굽는다 |
| `campfire.js` | 결과 창의 모닥불 장면과 이긴 쪽 색의 왼쪽 판. 표정 그림은 `tools/bake-faces.py`로 굽는다 |
| `title-bite.js` | 메인 화면 제목의 이스터 에그 (공룡이 글자를 베어 먹음) |
| `dino-run.js` | 서버와 연결이 끊긴 동안 혼자 하는 달리기의 규칙. 그리기는 `game-view.js`의 `showOffline` |
| `pterosaur.js` | 그 달리기와 tard의 특수 공격에 나오는 익룡의 그림 |
| `double-jump.js` | 공룡마다 다른 더블 점프의 몸짓과 효과(로켓, 얼음 발판, 번개, 독가스). 높이와 판정은 모두 같다 |
| `rank-board.js` | 랭크 경기 결과의 순위판: 점수가 오르내리고, 승급하고, 순위표를 오르는 장면 |
| `tiers.js` | MMR 등급의 이름, 색, 기준 점수. 서버도 쓴다. 기준은 `tools/simulate-mmr.js`로 정했다 |
| `sound-effects.js` | 모든 효과음의 악보와 합성기. 녹음 파일 없이 코드로 만든다 |
| `settings.js` | 화면 흔들림과 조작 키의 설정값과 저장 |
| `settings-window.js` | 설정 창과 여는 톱니바퀴. 메인 화면과 일시정지 창에서 연다 |
| `keycap.js` | 도트 키캡 그리기(화면 요소, 캔버스) |
| `sound.js` | 효과음 재생, 효과음 끄는 버튼(M 키), 메뉴 버튼 소리, 효과음과 음악의 크기 |
| `music-tracks.js` | 배경음악 세 곡(메뉴, 낮, 밤)의 악보 |
| `music.js` | 배경음악 재생, 음악 끄는 버튼(N 키) |
| `match-sound.js` | 경기 장면을 보고 점프, 발사, 화산 같은 소리와 음악을 때맞춰 낸다 |
| `net-match.js` | 온라인 대전 화면이 서버와 경기를 맞추는 코드 |
| `single-ai.js` | 싱글 플레이의 AI 상대와 난이도. 규칙의 숫자가 바뀌면 `tools/measure-single-ai.js`로 다시 잰다 |
| `runner-art.js` | 공룡마다 다른 도망자 동작(박치기, 발차기, 활공, 독 안개)의 그림. 규칙은 `game-rules.js`의 `MOVES`, 공격과 도망을 합친 승률은 `node tools/simulate-chars.js` |
| `special-art.js` | 공룡마다 다른 특수 공격(튀는 마그마, 깨지는 얼음, 번개 익룡, 독 웅덩이)의 그림. 규칙은 `game-rules.js`의 `SPECIALS`, 공정성 계산은 `node tools/simulate-attacks.js` |
| `tutorial.js` | 랭크 튜토리얼의 수업과 시간을 멈추는 때. 네 공룡의 특수 공격을 피하고 자기 특수 공격을 쏘는 수업도 있다. 화면은 `game-view.js`의 `play({ course })`가 그린다 |
| `tutorial-record.js` | 튜토리얼을 마친 기록을 계정에 저장한다. 서버는 이 기록이 있어야 랭크를 열어 준다 |
| `level-picker.js` | 싱글 플레이의 난이도 고르기 화면 |
| `dino-faces.js` | 난이도 화면에 크게 나오는 공룡 얼굴과 표정 |

규칙 숫자를 바꾸면 AI 난이도도 다시 확인한다. 온라인에서 옛 화면과 어긋날 만큼 바꾸면 `game-rules.js`의 `VERSION`을 올린다. 그러면 서버가 옛 화면에 새로 고치라고 알린다. 테스트: `node --test tests/*.test.js`
