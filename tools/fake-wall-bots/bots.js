const path=require('path').join(__dirname,'../../js/');
const fs=require('fs');
function load(changes={}){ // 숫자만 바꿔 불러오기
  let c=fs.readFileSync(path+'game-rules.js','utf8');
  for(const[k,v]of Object.entries(changes)){const re=new RegExp(`(\\b${k}: )[\\d.]+`);if(!re.test(c))throw k;c=c.replace(re,'$1'+v);}
  const m={exports:{}};new Function('module',c)(m);
  const a={exports:{}};new Function('module','require',fs.readFileSync(path+'single-ai.js','utf8'))(a,()=>m.exports);
  return{G:m.exports,AI:a.exports};
}
function seeded(seed){return()=>{seed=(seed+0x6D2B79F5)|0;let t=Math.imul(seed^(seed>>>15),1|seed);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};}
/** plan: rng => [{t:'big'|'fake'|'small'|'fire', d}]  d = 앞 공격이 닿은 뒤 몇 틱 뒤에 닿을지 */
function attacker(G,plan,rng){
  const R=G.RULES,cost={big:55,fake:55,small:30,fire:20};
  let q=[],tick=0,relAt=0,rel='',last=0;
  const travel=(m,o)=>{const b=o==='fire';return(R.ATTACKER_X-(b?48:20)-92)/G.obstacleSpeed(m,{type:b?'bullet':'wall'});};
  const charge={big:25,fake:25,small:3,fire:0};
  return m=>{
    tick++;const a=m.attacker;const out=[];
    if(a.charging&&!a.released){ if(tick>=relAt){out.push(rel);} else if(!(q[0]&&q[0].t==='fire'))return out; }
    if(!q.length){ q=plan(rng).map(x=>({...x}));q[0].first=true;
      const real=q.reduce((s,x)=>s+cost[x.t],0); q.need=Math.min(100,real-(q.some(x=>x.t==='fake')?30:0)); }
    const n=q[0];
    if(n.first){ if(a.stamina<Math.max(q.need,cost[n.t]))return out; }
    const lead=travel(m,n.t)+charge[n.t];
    if(!n.first&&tick+lead<last+n.d)return out;
    if((n.t==='fire'?a.fireCooldown:a.wallCooldown)>charge[n.t]||a.stamina<cost[n.t])return out;
    if(n.t!=='fire'&&a.charging&&!out.length)return out;
    if(n.t!=='fire'&&(a.released||out.length))return out;
    const need=q.need;q.shift();q.need=need;last=tick+lead;
    if(n.t==='fire')out.push('up');else{out.push('down');relAt=tick+charge[n.t];rel=n.t==='fake'?'feint':'release';}
    return out;
  };
}
function survive({G,AI},level,plan,seed){
  const m=G.createMatch(),run=AI.create(level,{player:'p1',rng:seeded(seed)}),at=attacker(G,plan,seeded(seed+5e8));
  while(m.phase!=='playing')G.step(m);
  while(m.phase==='playing'){for(const a of run.think(m))G.input(m,'p1',a);for(const a of at(m))G.input(m,'p2',a);G.step(m);}
  return m.scores.p1;
}
function winRate(a,b){const h=l=>{const n=new Array(602).fill(0);for(const s of l)n[s]++;return n};const A=h(a),B=h(b);let w=0,l=0,x=0;for(let s=0;s<602;s++){l+=A[s]*x;x+=B[s];}x=0;for(let s=0;s<602;s++){w+=B[s]*x;x+=A[s];}return w/(w+l)}
const mean=l=>l.reduce((a,b)=>a+b,0)/l.length;
const u=(r,a,b)=>a+r()*(b-a);
module.exports={load,survive,winRate,mean,u,seeded,attacker};
