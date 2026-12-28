# 로그인과 회원가입 시안

가-2안을 골라 `login.html`과 `register.html`에 적용했습니다. 실제 화면은 `in-game.jpg`입니다. 비밀번호를 칠 때 모자를 눌러쓰는 대신 눈을 감고 돌아섭니다.

직접 눌러 보는 버전: https://claude.ai/artifact/QaCGPo6hREfqciFaEj1hM3 (모습은 `overview.jpg`)

- 가. 고기 지키는 공룡: `Main`(로그인), `Meat-Register`(회원가입)
- 가-2. 가안에 알껍데기 모자: `Hat-Login`, `Hat-Register` (`hat.jpg`). 모자는 `img/*-hat-*.png`이고 몸 그림 위에 겹쳐 그립니다. 한 칸이 24x32(달릴 때 28x32)도트로, 위로 8도트 더 높습니다.
- 나. 알에서 태어나기: `Egg-Login`, `Egg-Register`
- 다. 공룡 등록증: `Card-Login`, `Card-Register`

`.dc.html`은 시안 캔버스의 원본이라 브라우저에서 바로 열리지 않습니다.

`img/egg.png`은 20x24도트 여섯 칸(금 0~3단계, 아래 껍데기, 위 껍데기)입니다. `img/*-faces.png`은 표정 시트 맨 아래에 눈 감은 얼굴 한 줄을 더한 것입니다.
