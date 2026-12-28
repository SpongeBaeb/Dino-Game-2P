// 못 피하는 공격 찾기. 무작위로 (규칙이 허락하는) 공격을 퍼붓고, 18틱 늦게 아는 완벽한 주자가 피하는지 본다.
// 주자는 가짜를 신호 18틱 뒤에야 안다. 실패하면 같은 공격에서 가짜를 뺀 것도 못 피하는지 비교한다.
const {Worker,isMainThread,parentPort,workerData}=require('worker_threads');
const L=require('./bots.js'),Hm=require('./human.js'),G=L.load().G,R=G.RULES;
function round(seed,start,step,pads,feints,replay){
  const r=L.seeded(seed),m=G.createMatch();while(m.phase!=='playing')G.step(m);
  m.roundTick=start; const run=Hm.human(G,{reaction:18,jitter:0,exec:0,step,leap:[pads,pads],exact:true},()=>.75);
  let hold=0,rel='',fakes=0,log=[];
  for(let i=0;i<420&&m.phase==='playing';i++){
    for(const a of run(m))G.input(m,'p1',a);
    const a=m.attacker;let act=[];
    if(replay)act=replay[i]||[];
    else{
      if(a.charging&&!a.released){if(--hold<=0){if(rel==='feint'&&!G.bigWallReady(m))rel='release';act.push(rel);if(rel==='feint')fakes++;}}
      else if(!a.charging&&r()<.12&&a.stamina>=30){act.push('down');const big=r()<.6;hold=big?25+(r()<.3?r()*20:0):1+r()*20;rel=big&&feints&&r()<.55?'feint':'release';}
      if(r()<.06&&a.stamina>=20&&a.fireCooldown<=0)act.push('up');
    }
    log.push(act);for(const x of act)G.input(m,'p2',x);
    G.step(m);
  }
  return{hit:m.endReason==='hit',fakes,log,t:m.roundTick};
}
if(!isMainThread){const{from,n,step}=workerData;let res={rounds:0,fakes:0,hit:0,hitWithFake:0,fakeFault:[],hitPlain:0};
  for(let s=from;s<from+n;s++){const start=[0,600,1200,1800,2400,3100][s%6];
    const ok=(replay,f)=>[24,20,30,45].some(p=>!round(s,start,step,p,f,replay).hit); // 주자의 버릇을 바꿔 하나라도 살면 피할 수 있는 공격
    const a=round(s,start,step,24,true);res.rounds++;res.fakes+=a.fakes;
    if(a.hit&&!ok(a.log,true)){res.hit++;
      if(a.fakes){res.hitWithFake++;const real=a.log.map(x=>x.map(y=>y==='feint'?'release':y));if(ok(real,true))res.fakeFault.push(s);}
    }
  }
  parentPort.postMessage(res);
}else(async()=>{const N=+process.argv[2],step=+process.argv[3]||1;const out=await Promise.all([0,1,2,3].map(i=>new Promise((k,e)=>new Worker(__filename,{workerData:{from:i*N,n:N,step}}).once('message',k).once('error',e))));
 console.log(out.reduce((a,b)=>{for(const k in b)a[k]=a[k]===undefined?b[k]:a[k].concat?a[k].concat(b[k]):a[k]+b[k];return a;},{}));})();
