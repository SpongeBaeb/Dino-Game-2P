// 콤보만 쓰기와 가짜를 섞기: 주자가 상대에 맞춰 가장 좋은 버릇을 골랐을 때의 버틴 점수
const {Worker,isMainThread,parentPort,workerData}=require('worker_threads');
const L=require('./bots.js'),Hm=require('./human.js'),{u}=L;
const SK={초보:{reaction:21,jitter:5,exec:4.5,step:3},보통:{reaction:18,jitter:4,exec:3.5,step:3},고수:{reaction:15,jitter:3,exec:2.5,step:3}};
const HAB={24:[23,25],28:[27,29],34:[32,36],40:[37,43],48:[45,51],섞음:[24,50]};
const FD={landing:r=>u(r,2,15),same:r=>u(r,20,50)};
const PL={}; // 이름 있는 공격 방식
for(const [a,b] of [[2,15],[15,30],[25,40],[35,50],[45,65],[20,50]])PL[`콤보 ${a}-${b}`]=r=>[{t:'big'},{t:'fire',d:u(r,a,b)}];
PL['작은벽+불 12-28']=r=>[{t:'small'},{t:'fire',d:u(r,12,28)}];
PL['콤보/작은벽+불 반반']=r=>r()<.5?PL['콤보 20-50'](r):PL['작은벽+불 12-28'](r);
PL['가짜+불만']=r=>[{t:'fake'},{t:'fire',d:u(r,2,15)}];
PL['가짜만']=r=>[{t:'fake'}];
for(const p of [15,30,45,60])PL[`콤보+가짜 ${p}%`]=r=>r()<p/100?PL['가짜+불만'](r):PL['콤보 20-50'](r);
PL['콤보+가짜뒤큰벽 30%']=r=>r()<.3?[{t:'fake'},{t:'big',d:0},{t:'fire',d:u(r,20,50)}]:PL['콤보 20-50'](r);
const mix=(p,fd)=>r=>r()<p?[{t:'fake'},{t:'fire',d:FD[fd](r)}]:[{t:'big'},{t:'fire',d:u(r,20,50)}];
if(!isMainThread){const g={};parentPort.on('message',j=>{const k=JSON.stringify(j.rules);const G=(g[k]??=L.load(j.rules).G);
 parentPort.postMessage({...j,scores:Array.from({length:j.n},(_,i)=>Hm.survive(G,{...SK[j.sk],leap:HAB[j.h]},j.pl?PL[j.pl]:mix(j.p,j.fd),i+(j.off||0)))});});}
else module.exports={PL,SK,HAB,run(jobs){const out=[];return new Promise(ok=>{let left=jobs.length;const q=jobs.slice();for(let i=0;i<4;i++){const w=new Worker(__filename);const next=()=>{const j=q.shift();if(j)w.postMessage(j);else w.terminate();};w.on('message',r=>{out.push(r);next();if(!--left)ok(out);});w.on('error',e=>{throw e});next();}});}};
