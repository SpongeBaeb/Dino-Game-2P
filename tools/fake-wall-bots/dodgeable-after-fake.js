// 가짜 → (작은 벽|큰 벽|불) → (불) 을 가장 빠른 간격부터 훑는다. 주자는 신호를 기다리는 한 가지 버릇만 쓴다.
const L=require('./bots.js'),Hm=require('./human.js'),G=L.load().G,R=G.RULES;
let n=0,bad={fake:0,real:0},ex=[];
function go(start,first,second,g1,third,g2,reach){const m=G.createMatch();while(m.phase!=='playing')G.step(m);m.roundTick=start;
 const run=Hm.human(G,{reaction:reach,jitter:0,exec:0,step:1,leap:[24,24]},()=>.75);const ev=[];let t=1;
 const wall=(big,rel,at)=>{ev.push([at,'down'],[at+(big?25:1),rel]);return at+(big?25:1);};
 t=wall(true,first,t);const s=t+g1;let e=second==='fire'?(ev.push([s,'up']),s):wall(second==='big','release',s);if(third){e+=g2;ev.push([e,'up']);}
 for(let i=1;i<330&&m.phase==='playing';i++){for(const a of run(m))G.input(m,'p1',a);for(const x of ev)if(x[0]===i)G.input(m,'p2',x[1]);G.step(m);}
 return m.endReason==='hit';}
for(const reach of [18])for(const start of [+process.argv[2]])for(const sec of ['fire','small','big'])for(let g1=1;g1<=61;g1+=6)for(const third of [0,1])for(let g2=1;g2<=(third?51:1);g2+=10){n++;
 const f=go(start,'feint',sec,g1,third,g2,reach);if(f){bad.fake++;if(ex.length<6)ex.push([start,sec,g1,third,g2]);}if(go(start,'release',sec,g1,third,g2,reach))bad.real++;}
console.log(n,bad,JSON.stringify(ex));
