# 난이도 고르기 시안

싱글 플레이에서 AI 난이도를 고르는 화면의 새 디자인입니다. 아직 게임에는 적용하지 않았습니다.

- `levels.js`: 시안 두 가지(세 얼굴, 커다란 입)
- `faces.js`: 배부른 얼굴, 배고픈 얼굴, 굶주린 얼굴. 도형으로 그려 공룡 색의 도트로 바꿉니다
- `bake-names.py`: 난이도 이름 그림을 만듭니다. 작은 글꼴에서 '보통'이 '보동'으로 보여 따로 그렸습니다
- `build.py`: 게임 코드와 묶어 미리보기 페이지를 만듭니다. 화산 배경(PR 7)이 있는 폴더가 필요합니다

키캡 그림과 글꼴은 경기 시작 설명 시안(`design/round-intro`)과 같은 것입니다.
글꼴 [Galmuri](https://github.com/quiple/galmuri)는 SIL OFL 1.1이고 `img/Galmuri-LICENSE.txt`를 함께 둡니다.
