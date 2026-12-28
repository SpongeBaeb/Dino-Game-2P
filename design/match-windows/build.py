"""시안(.dc.html) 열네 장을 만듭니다. 사용법: python3 build.py 주소표.json 나올폴더
주소표는 { "faces": "/_blob/...", ... } 꼴로, 올린 그림과 글꼴의 주소입니다."""
import json, sys, pathlib

urls = json.loads(pathlib.Path(sys.argv[1]).read_text())
out = pathlib.Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)

CSS = f"""
@font-face{{font-family:"Galmuri Title";src:url("{urls['title']}") format("woff2")}}
@font-face{{font-family:Galmuri;src:url("{urls['text']}") format("woff2")}}
@font-face{{font-family:"Supply Center";src:url("{urls['number']}") format("truetype")}}
body{{margin:0}}a{{color:inherit}}a:hover{{opacity:.85}}
.t{{font-family:"Galmuri Title",Galmuri,sans-serif;color:#ffd23f;-webkit-text-stroke:.28em #14283f;paint-order:stroke fill;line-height:1;white-space:nowrap;margin:0;font-weight:400}}
span,p{{-webkit-text-stroke:.05em currentColor}}
.n{{font-family:"Supply Center",sans-serif;line-height:1;-webkit-text-stroke:0}}
.t *,.n *{{-webkit-text-stroke:inherit}}
.b{{font:400 26px/1 Galmuri,sans-serif;-webkit-text-stroke:.04em currentColor;height:64px;padding:0 28px;border:0;border-radius:0;margin:4px;cursor:pointer;white-space:nowrap;background:#fff6dc;color:#14283f;box-shadow:inset 0 -8px 0 #c99a5b,0 -4px 0 #0a1626,0 4px 0 #0a1626,-4px 0 0 #0a1626,4px 0 0 #0a1626;padding-bottom:8px}}
.b.go{{background:#ffd23f;box-shadow:inset 0 -8px 0 #c98a12,0 -4px 0 #0a1626,0 4px 0 #0a1626,-4px 0 0 #0a1626,4px 0 0 #0a1626}}
.b:hover{{filter:brightness(1.07)}}
.b:active{{box-shadow:0 -4px 0 #0a1626,0 4px 0 #0a1626,-4px 0 0 #0a1626,4px 0 0 #0a1626;padding-bottom:0}}
.b:focus-visible{{outline:4px solid #fff;outline-offset:6px}}
.cap{{width:45px;height:48px;background:url("{urls['keys']}") 0 0/405px 96px;image-rendering:pixelated;flex:none}}
.m{{display:flex;align-items:center;gap:16px;height:56px;padding:0 18px 0 0;border:0;background:none;color:#fff;font:400 32px/1 Galmuri,sans-serif;-webkit-text-stroke:.05em currentColor;cursor:pointer;white-space:nowrap}}
.m img{{opacity:0}}.m:first-child img,.m:hover img,.m:focus-visible img{{opacity:1}}.m:first-child,.m:hover,.m:focus-visible{{color:#ffd23f;outline:0}}
.pop{{animation:pop .4s cubic-bezier(.3,1.9,.5,1) backwards}}
@keyframes pop{{from{{transform:scale(.3);opacity:0}}}}
@media (prefers-reduced-motion:reduce){{*{{animation:none!important}}}}
""".strip()

PAGE = """<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
<script src="{script}"></script>
</head>
<body>
<x-dc>
<helmet>
<style>
{css}
</style>
</helmet>
<div style="position: relative; width: 1280px; height: 720px; overflow: hidden; background: #14283f; font-family: Galmuri, sans-serif; color: #ffffff">
<canvas ref="{{{{ stage }}}}" width="1280" height="720" role="img" aria-label="{alt}" style="position: absolute; left: 0; top: 0; width: 1280px; height: 720px; display: block"></canvas>
{body}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{props}'>
class Component extends DCLogic {{
stage = el => {{ this.canvas = el; }};
state = {{ run: 0, count: 0, t: 0 }};
componentDidMount() {{
this.scene = {scene};
{mount}
}}
componentDidUpdate() {{ if (this.scene) this.scene.set(this.result()); }}
componentWillUnmount() {{ if (this.scene) this.scene.stop(); clearInterval(this.timer); }}
result() {{ const win = {win}; return {{ win, hungry: Math.max(0, ['침 꼴깍', '울먹울먹', '풀 죽음'].indexOf(this.props.hungry)), scores: win === 'draw' ? {{ p1: 354, p2: 354 }} : win === 'p1' ? {{ p1: 427, p2: 268 }} : {{ p1: 268, p2: 427 }} }}; }}
renderVals() {{
const mode = this.props.mode ?? '로컬', {{ win, scores }} = this.result(), run = this.state.run;
const names = mode === '싱글' ? {{ p1: '나', p2: 'AI (보통)' }} : mode === '온라인' ? {{ p1: '나', p2: '상대' }} : {{ p1: 'P1', p2: 'P2' }};
const left = win !== 'p2', w = left ? 'p1' : 'p2', l = left ? 'p2' : 'p1';
const time = s => (s / 10).toFixed(1) + '초 버팀';
return {{ stage: this.stage, even: run % 2 === 0, odd: run % 2 === 1, p1: names.p1, p2: names.p2, s1: scores.p1, s2: scores.p2, time1: time(scores.p1), time2: time(scores.p2),
winner: names[w], loser: names[l], ws: scores[w], ls: scores[l], wt: time(scores[w]), lt: time(scores[l]),
bigSide: left ? 'left: 64px; align-items: flex-start' : 'right: 64px; align-items: flex-end', smallSide: left ? 'right: 48px; align-items: flex-end' : 'left: 48px; align-items: flex-start',
headline: win === 'draw' ? '비겼다!' : names[w].split(' ')[0] + ' 승리!',
first: mode === '온라인' ? '다른 상대 찾기' : '다시 하기', second: mode === '온라인' ? '로비로' : mode === '싱글' ? '난이도 바꾸기' : '캐릭터 바꾸기',
offline: mode !== '온라인', online: mode === '온라인', mmr: win === 'draw' ? 'MMR 1024 (+0)' : win === 'p1' ? 'MMR 1040 (+16)' : 'MMR 1008 (-16)',
again: () => {{ this.scene.replay(); this.setState({{ run: run + 1{reset} }}); }}{more} }};
}}
}}
</script>
</body>
</html>
"""

def twice(inner):
    """다시 볼 때 글자 움직임도 처음부터 재생되도록 번갈아 끼웁니다."""
    return f'<sc-if value="{{{{ even }}}}" hint-placeholder-val="{{{{ true }}}}">{inner}</sc-if><sc-if value="{{{{ odd }}}}" hint-placeholder-val="{{{{ false }}}}">{inner}</sc-if>'

BUTTONS = ('<button type="button" class="b go" onClick="{{ again }}">{{ first }}</button><button type="button" class="b">{{ second }}</button>'
           '<sc-if value="{{ offline }}" hint-placeholder-val="{{ true }}"><button type="button" class="b">메인 메뉴</button></sc-if>')
PAUSE = '<button type="button" class="b go" onClick="{{ again }}">계속하기</button><button type="button" class="b">메인 메뉴</button>'
MMR = '<sc-if value="{{ online }}" hint-placeholder-val="{{ false }}"><p style="margin: 0; font-size: 26px; line-height: 1; padding: 12px 16px; background: #14283f; color: #ffd23f">{{ mmr }}</p></sc-if>'
def bar(inner, extra=''):
    return f'<div style="position: absolute; left: 0; right: 0; bottom: 0; height: 116px; display: flex; align-items: center; justify-content: center; gap: 20px">{inner}{extra}</div>'
def title(text, size, delay=0):
    return f'<h1 class="t pop" style="font-size: {size}px; animation-delay: {delay}s">{text}</h1>'

def key(at, word, more):
    return (f'<div style="display: flex; align-items: center; gap: 14px"><span class="cap" role="img" aria-label="{["W","S","위 화살표","아래 화살표"][at]}" style="background-position: -{at*45}px 0"></span>'
            f'<span style="font-size: 26px; line-height: 1">{word}</span><span style="font-size: 20px; line-height: 1; color: #fff6dc">{more}</span></div>')
def side(css, name, score, role, keys):
    return (f'<div style="position: absolute; top: 56px; {css}; width: 330px; display: flex; flex-direction: column; gap: 18px">'
            f'<div style="display: flex; align-items: baseline; gap: 16px"><span style="font-size: 32px; line-height: 1">{name}</span><span style="font-size: 24px; line-height: 1; color: #ffd23f">{role}</span><span class="n" style="font-size: 44px; margin-left: auto">{score}</span></div>{keys}</div>')

def left(headline, inner, buttons):
    return ('<div style="position: absolute; left: 64px; top: 56px; width: 460px; display: flex; flex-direction: column; align-items: flex-start; gap: 26px">'
            + headline + inner + f'<div style="display: flex; flex-direction: column; gap: 14px; align-items: stretch; width: 300px">{buttons}</div></div>')
def row(color, name, score, time):
    return (f'<div style="display: flex; align-items: center; gap: 18px; box-sizing: border-box; width: 440px; height: 68px; padding: 0 20px; background: {color}; box-shadow: 0 -4px 0 #0a1626, 0 4px 0 #0a1626, -4px 0 0 #0a1626, 4px 0 0 #0a1626">'
            f'<span style="font-size: 24px; line-height: 1; flex: 1; white-space: nowrap">{name}</span><span style="font-size: 20px; line-height: 1; white-space: nowrap">{time}</span><span class="n" style="font-size: 40px; width: 90px; text-align: right">{score}</span></div>')
ROWS = '<div style="display: flex; flex-direction: column; gap: 14px; margin: 4px">' + row('#1c6fd1', '{{ p1 }}', '{{ s1 }}', '{{ time1 }}') + row('#c93a26', '{{ p2 }}', '{{ s2 }}', '{{ time2 }}') + '</div>'

def big(css, name, word, size, score, time, gap):
    return (f'<div style="position: absolute; top: 48px; {css}; display: flex; flex-direction: column; gap: {gap}px"><span style="font-size: 30px; line-height: 1">{name}</span>'
            f'{word}<span class="n" style="font-size: {size}px">{score}</span><span style="font-size: 24px; line-height: 1">{time}</span></div>')

LANES = ''.join(
    f'<span style="position: absolute; left: 32px; top: {top + 20}px; font-size: 26px; line-height: 1">{{{{ p{i} }}}}</span>'
    f'<div style="position: absolute; right: 40px; top: {top + 48}px; width: 210px; display: flex; flex-direction: column; align-items: flex-end; gap: 14px"><span class="n" style="font-size: 76px">{{{{ now{i} }}}}</span><span style="font-size: 22px; line-height: 1">{{{{ clock{i} }}}}</span></div>'
    for i, top in ((1, 148), (2, 380)))
TICK = "const tick = () => this.setState({ t: matchMedia('(prefers-reduced-motion: reduce)').matches ? 999 : (performance.now() - this.zero) / 1000 * 60 }); this.zero = performance.now(); this.timer = setInterval(tick, 50); tick();"
RACE_MORE = (", now1: Math.min(scores.p1, Math.floor(Math.max(0, this.state.t - 20) / .3)), now2: Math.min(scores.p2, Math.floor(Math.max(0, this.state.t - 20) / .3)),"
             "clock1: time(Math.min(scores.p1, Math.max(0, this.state.t - 20) / .3)), clock2: time(Math.min(scores.p2, Math.max(0, this.state.t - 20) / .3)),"
             "ended: this.state.t >= Math.max(scores.p1, scores.p2) * .3 + 24, running: this.state.t < Math.max(scores.p1, scores.p2) * .3 + 24,"
             "again: () => { this.zero = performance.now(); this.scene.replay(); this.setState({ t: 0 }); }")
RACE = (LANES + '<div style="position: absolute; left: 0; right: 0; top: 0; height: 148px; display: flex; align-items: center; justify-content: center">'
        '<sc-if value="{{ ended }}" hint-placeholder-val="{{ true }}">' + title('{{ headline }}', 84)
        + '</sc-if><sc-if value="{{ running }}" hint-placeholder-val="{{ false }}"><p style="margin: 0; font-size: 34px">누가 더 오래 버텼을까?</p></sc-if></div>'
        + '<div style="position: absolute; left: 0; right: 0; bottom: 0; height: 116px; display: flex; align-items: center; justify-content: center; gap: 20px">' + BUTTONS + MMR + '</div>')

FROZEN = ('<sc-if value="{{ open }}" hint-placeholder-val="{{ true }}"><div style="position: absolute; left: 0; right: 0; top: 134px; height: 148px; background: #14283f; border-top: 8px solid #fff6dc; border-bottom: 8px solid #fff6dc; box-sizing: border-box; display: flex; align-items: center; justify-content: center; gap: 72px">'
          + title('잠깐 멈춤', 84) + '<div style="display: flex; gap: 20px">' + PAUSE.replace('again', 'go') + '</div></div></sc-if>'
          '<sc-if value="{{ counting }}" hint-placeholder-val="{{ false }}"><p class="n" style="position: absolute; left: 0; right: 0; top: 200px; margin: 0; text-align: center; font-size: 140px; color: #ffd23f; -webkit-text-stroke: 24px #14283f; paint-order: stroke fill">{{ count }}</p></sc-if>')
GO = (", open: this.state.count === 0, counting: this.state.count > 0, count: this.state.count,"
      "go: () => { clearInterval(this.timer); this.setState({ count: 3 }); this.timer = setInterval(() => { if (this.state.count <= 1) clearInterval(this.timer); this.setState({ count: Math.max(0, this.state.count - 1) }); }, 800); }")

PAUSED = ('<sc-if value="{{ open }}" hint-placeholder-val="{{ true }}"><div style="position: absolute; left: 400px; top: 144px; width: 480px; height: 248px; box-sizing: border-box; background: #14283f; box-shadow: 0 -8px 0 #fff6dc, 0 8px 0 #fff6dc, -8px 0 0 #fff6dc, 8px 0 0 #fff6dc; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 34px">'
          + '<h1 class="t" style="font-size: 76px">일시정지</h1><div style="display: flex; gap: 20px">' + PAUSE.replace('again', 'go') + '</div></div></sc-if>')
PAUSED_GO = ", open: !this.state.count, go: () => { this.setState({ count: 1 }); clearTimeout(this.timer); this.timer = setTimeout(() => this.setState({ count: 0 }), 1200); }"
FACES = ''.join(f'<h2 style="position: absolute; left: 64px; top: {i * 240 + 100}px; margin: 0; font-size: 34px; line-height: 1; font-weight: 400; -webkit-text-stroke: .05em currentColor">{i + 1}. {name}</h2>' for i, name in enumerate(['침 꼴깍', '울먹울먹', '풀 죽음']))

KEYS_RUN = key(0, '점프', '두 번: 2단') + key(1, '슬라이드', '꾹 누르기')
KEYS_ATT = key(2, '불덩이', '톡 누르기') + key(3, '벽', '꾹: 큰 벽')
HEAD = lambda text, size: twice(title(text, size))
boards = {
    'A-win': ('A 결과', 'push', 'win', '이긴 공룡이 고기를 물고 판을 넓게 차지하고, 진 공룡은 구석에서 침을 흘린다',
        twice(big('{{ bigSide }}', '{{ winner }}', title('이겼다!', 112, .95), 92, '{{ ws }}', '{{ wt }}', 24)
              + big('{{ smallSide }}', '{{ loser }}', '<span style="font-size: 40px; line-height: 1; color: #fff6dc">졌다…</span>', 56, '{{ ls }}', '{{ lt }}', 18)) + bar(BUTTONS, MMR)),
    'A-draw': ('A 비겼을 때', 'tug', 'draw', '두 공룡이 고기 하나를 양쪽에서 물고 당긴다',
        '<div style="position: absolute; left: 0; right: 0; top: 64px; display: flex; justify-content: center">' + HEAD('비겼다!', 112) + '</div>'
        + big('left: 64px; align-items: flex-start', '{{ p1 }}', '', 76, '{{ s1 }}', '{{ time1 }}', 20) + big('right: 64px; align-items: flex-end', '{{ p2 }}', '', 76, '{{ s2 }}', '{{ time2 }}', 20) + bar(BUTTONS, MMR)),
    'Pause': ('일시정지', None, None, '멈춘 경기 장면이 그대로 보인다', PAUSED),
    'Hungry': ('배고픈 표정', 'faces', None, '네 공룡의 배고픈 표정 후보 세 가지', FACES),
    'A-pause': ('A 일시정지', 'rest', None, '두 공룡이 마주 보고 졸고 있다',
        side('left: 56px', 'P1', '164', '쫓는 중', KEYS_RUN) + side('right: 56px', 'P2', '0', '도망 중', KEYS_ATT)
        + '<div style="position: absolute; left: 0; right: 0; top: 268px; display: flex; justify-content: center">' + HEAD('잠깐 멈춤', 84) + '</div>' + bar(PAUSE)),
    'B-win': ('결과', 'feast', 'win', '모닥불 옆에서 이긴 공룡이 고기를 먹고 진 공룡은 불 건너에서 침을 흘린다', left(HEAD('{{ headline }}', 84), ROWS + MMR, BUTTONS)),
    'B-draw': ('비겼을 때', 'burnt', 'draw', '다투는 사이 까맣게 탄 고기를 보고 두 공룡이 놀란다',
        left(HEAD('비겼다!', 84), '<p style="margin: 0; font-size: 26px; line-height: 1; padding: 12px 16px; background: #14283f">싸우는 사이 고기가 다 타 버렸다!</p>' + ROWS + MMR, BUTTONS)),
    'B-pause': ('B 일시정지', 'nap', None, '낮의 들판에서 두 공룡이 고기를 사이에 두고 졸고 있다',
        left(HEAD('잠깐 멈춤', 84), '<div style="display: flex; flex-direction: column; gap: 14px; margin: 4px">' + row('#1c6fd1', 'P1', '164', '쫓는 중') + row('#c93a26', 'P2', '0', '도망 중') + '</div>', PAUSE)),
    'C-win': ('C 결과', 'race', 'win', '두 공룡이 버틴 시간만큼 달리고 더 멀리 간 공룡이 고기를 문다', RACE),
    'C-draw': ('C 비겼을 때', 'race', 'draw', '두 공룡이 같은 자리에서 멈춘다', RACE),
    'C-pause': ('C 일시정지', None, None, '멈춘 경기 장면이 그대로 보인다', FROZEN),
}
boards = {k: boards[k] for k in ['B-win', 'B-draw', 'Pause', 'Hungry', 'A-win', 'A-draw', 'A-pause', 'B-pause', 'C-win', 'C-draw', 'C-pause']}
def over(css, color, name, score, time):
    return (f'<div style="position: absolute; top: 188px; {css}; width: 300px; display: flex; flex-direction: column; align-items: center; gap: 20px">'
            f'<span class="n" style="font-size: 84px; -webkit-text-stroke: 18px #14283f; paint-order: stroke fill">{score}</span>'
            f'<div style="display: flex; align-items: center; gap: 12px; height: 44px; padding: 0 16px; background: {color}; box-shadow: 0 -4px 0 #0a1626, 0 4px 0 #0a1626, -4px 0 0 #0a1626, 4px 0 0 #0a1626"><span style="font-size: 24px; line-height: 1; white-space: nowrap">{name}</span><span style="font-size: 20px; line-height: 1; white-space: nowrap">{time}</span></div></div>')
def hud(css, color, name, score, time, flip):
    words = f'<div style="display: flex; flex-direction: column; gap: 10px; align-items: {"flex-end" if flip else "flex-start"}"><span style="font-size: 26px; line-height: 1; white-space: nowrap">{name}</span><span style="font-size: 20px; line-height: 1; white-space: nowrap">{time}</span></div>'
    number = f'<span class="n" style="font-size: 60px">{score}</span>'
    return (f'<div style="position: absolute; top: 28px; {css}; width: 368px; height: 96px; box-sizing: border-box; padding: 0 24px; display: flex; align-items: center; justify-content: space-between; background: {color}; box-shadow: 0 -4px 0 #0a1626, 0 4px 0 #0a1626, -4px 0 0 #0a1626, 4px 0 0 #0a1626">'
            + (number + words if flip else words + number) + '</div>')
FOOT = '<div style="position: absolute; left: 0; right: 0; bottom: 34px; display: flex; align-items: center; justify-content: center; gap: 20px">' + BUTTONS + MMR + '</div>'
ITEM = ('<button type="button" class="m" {click}><img src="' + urls['meat'] + '" alt="" style="width: 55px; height: 35px; image-rendering: pixelated">{word}</button>')
MENU = (ITEM.replace('{click}', 'onClick="{{ again }}"').replace('{word}', '{{ first }}') + ITEM.replace('{click}', '').replace('{word}', '{{ second }}')
        + '<sc-if value="{{ offline }}" hint-placeholder-val="{{ true }}">' + ITEM.replace('{click}', '').replace('{word}', '메인 메뉴') + '</sc-if>')
LAYOUTS = {
    'Layout-1': ('1. 머리 위 점수', 'center', 'win', '모닥불 옆 두 공룡의 머리 위에 저마다의 점수가 떠 있다',
        '<div style="position: absolute; left: 0; right: 0; top: 34px; display: flex; justify-content: center">' + HEAD('{{ headline }}', 92) + '</div>'
        + over('left: 273px', '#1c6fd1', '{{ p1 }}', '{{ s1 }}', '{{ time1 }}') + over('left: 708px', '#c93a26', '{{ p2 }}', '{{ s2 }}', '{{ time2 }}') + FOOT),
    'Layout-2': ('2. 색판', 'side', 'win', '이긴 쪽 색의 판에 큰 점수가 있고 오른쪽에서 이긴 공룡이 고기를 먹는다',
        '<div style="position: absolute; left: 56px; top: 52px; width: 400px; display: flex; flex-direction: column; align-items: flex-start; gap: 20px">' + HEAD('{{ headline }}', 88)
        + '<div style="display: flex; flex-direction: column; gap: 12px; margin-top: 12px"><span class="n" style="font-size: 124px">{{ ws }}</span><span style="font-size: 24px; line-height: 1; white-space: nowrap">{{ wt }}</span></div>'
        + '<div style="display: flex; align-items: center; gap: 14px; padding: 10px 14px; background: rgba(10,20,50,.45)"><span style="font-size: 22px; line-height: 1; white-space: nowrap">{{ loser }}</span><span class="n" style="font-size: 34px">{{ ls }}</span><span style="font-size: 20px; line-height: 1; white-space: nowrap">{{ lt }}</span></div>'
        + MMR + '<div style="display: flex; flex-direction: column; align-items: flex-start; gap: 6px; margin-top: 8px">' + MENU + '</div></div>'),
    'Layout-3': ('3. 경기 점수판 그대로', 'center', 'win', '경기 중 점수판이 제자리에 남고 시계 자리에 승리 글자가 온다',
        hud('left: 28px', '#1c6fd1', '{{ p1 }}', '{{ s1 }}', '{{ time1 }}', False) + hud('right: 28px', '#c93a26', '{{ p2 }}', '{{ s2 }}', '{{ time2 }}', True)
        + '<div style="position: absolute; left: 0; right: 0; top: 34px; display: flex; justify-content: center">' + HEAD('{{ headline }}', 84) + '</div>' + FOOT),
}
boards = {**{k: boards[k] for k in list(boards)[:0]}, **boards, **LAYOUTS}
scene_urls = {k: urls[k] for k in ('faces', 'hungry', 'mort', 'doux', 'day', 'night')}
index = {}
for n, (file, (name, scene, kind, alt, body)) in enumerate(boards.items()):
    props = {'$preview': {'width': 1280, 'height': 720}}
    if kind: props['mode'] = {'editor': 'enum', 'options': ['로컬', '싱글', '온라인'], 'default': '로컬'}
    if kind == 'win': props['win'] = {'editor': 'enum', 'options': ['p1', 'p2'], 'default': 'p1'}
    if scene in ('push', 'feast', 'center', 'side'): props['hungry'] = {'editor': 'enum', 'options': ['침 꼴깍', '울먹울먹', '풀 죽음'], 'default': '침 꼴깍'}
    if not scene:
        body = f'<img src="{urls["frozen"]}" alt="" style="position: absolute; left: 0; top: 0; width: 1280px; height: 720px">' + body
    path = ('Main' if n == 0 else file) + '.dc.html'
    (out / path).write_text(PAGE.format(
        title=name, script=urls['script'], css=CSS, alt=alt, body=body, props=json.dumps(props, ensure_ascii=False),
        scene=f'MatchScenes.start(this.canvas, {scene!r}, {{ ...this.result(), urls: {json.dumps(scene_urls)} }})' if scene else 'null',
        mount=(TICK if scene == 'race' else '') + ('this.scene.set(this.result());' if scene else ''),
        win="'draw'" if kind == 'draw' else "this.props.win ?? 'p1'", reset='',
        more=RACE_MORE if scene == 'race' else PAUSED_GO if file == 'Pause' else GO if not scene else ''))
    now, extra = n < 4, name[0].isdigit()
    k = n if now else n - 11 if extra else [0, 1, 2, 5, 6, 7, 8][n - 4] # 첫 쪽은 고른 시안, 둘째 쪽은 고르지 않은 시안
    index[path] = {'x': (k % 2 if now else k % 3) * 1360, 'y': (k // 2 * 860) if now else k // 3 * 1140, 'w': 1280, 'h': 720, 'title': name, 'page': 'now' if now else 'layout' if extra else 'first', 'is_interactive': True}
rows = ['A. 판 밀어내기', 'B. 모닥불 저녁', 'C. 기록 달리기']
(out / 'canvas.json').write_text(json.dumps({
    'v': 3, 'createdOnFiles': {'v': 1, 'at': '2026-12-28T04:30:00Z'}, 'title': '결과 창과 일시정지 창 시안', 'launch': {'view': 'canvas', 'page': 'layout'},
    'pages': [{'id': 'layout', 'name': '점수와 버튼 배치'}, {'id': 'now', 'name': '고른 시안'}, {'id': 'first', 'name': '다른 시안'}], 'boards': index, 'order': list(index),
    'notes': {f'row{i}': {'x': 0, 'y': i * 1140 - 260, 'text': t, 'kind': 'title1', 'maxW': 4000, 'page': 'first'} for i, t in enumerate(rows)}, 'designSystems': []}, ensure_ascii=False, indent=1))
