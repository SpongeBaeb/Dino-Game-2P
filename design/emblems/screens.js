// 시안 엠블럼을 실제 게임 화면(가짜 서버)에 얹어 찍습니다: node design/emblems/screens.js <저장할 폴더> [주제,주제]. 게임 코드는 바꾸지 않습니다.
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'../..'),out=process.argv[2]||'/tmp/shots';fs.mkdirSync(out,{recursive:true});
const T=[[1300,'master'],[1200,'diamond'],[1120,'platinum'],[1040,'gold'],[920,'silver'],[0,'bronze']];
const looks=[['red','claw'],['blue','bone'],['green','egg'],['orange','bone'],['teal','egg'],['teal','claw'],['pink','claw'],['green','star'],['blue','egg'],['orange','meteor']];
const names=[['RexRunner',1342],['MeteorKid',1285],['공룡대장이다',1231],['FireFang',1214],['Jumpy',1176],['Steve',1150],['StompStomp',1077],['EggBert',985],['TinyTail',912],['Pebble',874]];
const fake=`window.__s=null;window.io=()=>{const h={};const s={on(e,f){h[e]=f},emit(e){}};window.__s={fire:(e,d)=>h[e](d)};return s}`;
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2','.ttf':'font/ttf'};
const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);
 if(u=='/socket.io/socket.io.js'){r.setHeader('content-type','text/javascript');return r.end(fake)}
 if(u.startsWith('/api/leaderboard')){r.setHeader('content-type','application/json');return r.end(JSON.stringify({leaderboard:names.map(([username,mmr],i)=>({username,mmr,title:i?'Rookie':'Volcano King',look:{flagColor:looks[i][0],flagSymbol:looks[i][1]}}))}))}
 const f=path.join(root,u);if(!fs.existsSync(f)){r.statusCode=404;return r.end()}
 let b=fs.readFileSync(f);if(u=='/js/versus.js')b=b.toString().replace('maxWidth: 280','maxWidth: 190').replace("seam(ctx, 1 - away * 20);","seam(ctx, 1 - away * 20); if (window.__em) for (const id of ['p1','p2']) { ctx.imageSmoothingEnabled=false; ctx.drawImage(window.__em[id], id==='p1'?14:722, 20, 64, 64); }");
 if(u=='/online.html'||u=='/js/leaderboard.js')b=[['2200','1300'],['1800','1200'],['1500','1120'],['1300,','1040,'],['1100','920']].reduceRight((t,[a,c])=>t.replace('['+a.replace(',','')+',','['+c.replace(',','')+','),b.toString()); // PR 21의 새 기준
 r.setHeader('content-type',mime[path.extname(f)]||'application/octet-stream');r.end(b)}).listen(8123);
(async()=>{const b=await chromium.launch();
for(const th of (process.argv[3]||'meat,egg,volcano,shield,hat,meteor,fossil').split(',')){const em=t=>`/design/emblems/img/${th}-${t}.png`;
 const c=await b.newContext({viewport:{width:1280,height:720},deviceScaleFactor:2,reducedMotion:'reduce'});
 await c.addInitScript(()=>{localStorage.setItem('authToken','x');localStorage.setItem('username','Steve')});
 const p=await c.newPage();p.on('pageerror',e=>console.log(th,e.message));
 await p.goto('http://localhost:8123/leaderboard.html');await p.waitForSelector('tbody tr');
 await p.addStyleTag({content:`.tier::before{display:none!important} .tier img{width:48px;height:48px;image-rendering:pixelated;vertical-align:middle;margin:-2px 8px -2px 0} td.tier{overflow:visible;font-size:14px!important;padding-left:0!important} .plate .mmr{display:flex;align-items:center;gap:5px;margin-top:-4px} .plate .mmr img{width:24px;height:24px;image-rendering:pixelated}`});
 await p.evaluate(([T,th])=>{const src=m=>`/design/emblems/img/${th}-${T.find(t=>m>=t[0])[1]}.png`;
  document.querySelectorAll('tbody tr').forEach(r=>{const i=new Image();i.src=src(+r.cells[3].textContent);r.cells[2].prepend(i)});
  document.querySelectorAll('.plate .mmr').forEach(m=>{const i=new Image();i.src=src(+m.textContent);m.prepend(i)})},[T,th]);
 await p.waitForTimeout(700);await p.screenshot({path:`${out}/${th}-board.png`});
 await p.goto('http://localhost:8123/online.html');
 await p.evaluate(()=>__s.fire('me',{username:'Steve',mmr:1150}));
 await p.addStyleTag({content:`.stage .online-lobby .pill{height:calc(var(--u)*72);align-items:center;font-size:calc(var(--u)*24);padding:0 calc(var(--u)*24) 0 calc(var(--u)*14)} .pill img{width:calc(var(--u)*48);height:calc(var(--u)*48);image-rendering:pixelated} .pill .name{margin-right:auto} .rank-line{display:flex;align-items:center;gap:calc(var(--u)*14)} .rank-line img{width:calc(var(--u)*72);height:calc(var(--u)*72);image-rendering:pixelated}`});
 await p.evaluate(s=>{const i=new Image();i.src=s;document.querySelector('.pill').prepend(i)},em('platinum'));
 await p.waitForTimeout(700);await p.screenshot({path:`${out}/${th}-lobby.png`});
 // versus
 await p.evaluate(async([a,b])=>{const l=s=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.src=s});
  const m=GameRules.createMatch();m.phaseTick=60;const chars={p1:'mort',p2:'doux'};const sk={wall:'x',meat:'classic'};
  window.__em={p1:await l(a),p2:await l(b)};
  OnlineLobby;view.hideOverlay();const info={chars,skins:{p1:sk,p2:sk},names:{p1:'Steve',p2:'MeteorKid'},you:'p1',keys:{p1:{up:'W, ↑',down:'S, ↓'}}};
  view.draw(m,info);await new Promise(r=>setTimeout(r,500));view.draw(m,info)},[em('platinum'),em('diamond')]);
 await p.waitForTimeout(200);await p.screenshot({path:`${out}/${th}-versus.png`});
 await p.evaluate(()=>{const sk={wall:'x',meat:'classic'};room={you:'p1',names:{p1:'Steve',p2:'MeteorKid'},chars:{p1:'mort',p2:'doux'},skins:{p1:sk,p2:sk}};
  showResult({winner:'p1',scores:{p1:812,p2:540},mmr:{before:1150,after:1167},saved:true})});
 await p.evaluate(s=>{const n=document.querySelector('.result-note');const d=document.createElement('div');d.className='rank-line';const i=new Image();i.src=s;n.replaceWith(d);d.append(i,n);n.style.margin=0},em('platinum'));
 await p.waitForTimeout(600);await p.screenshot({path:`${out}/${th}-result.png`});await c.close()}
await b.close();srv.close()})();
