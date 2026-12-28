// 경로를 계산하는 주자. 사람처럼 늦게 알아차리고, 누르는 때가 조금씩 어긋나고, 큰 벽은 버릇대로 일찍 뛴다.
const L=require('./bots.js');
const H=110;
function gauss(r){return Math.sqrt(-2*Math.log(1-r()))*Math.cos(2*Math.PI*r());}
/** known:[{x,y,w,h,v}] → 지금부터의 행동 목록 [{t,a}] 또는 null. lazy: 되도록 늦게 움직인다. wait: 이 틱 전에는 뛰지 않는다 */
function planPath(me,raw,step,first,pad=0){
  const known=raw.map(o=>({x:o.x-o.v*pad,y:o.y-Math.min(pad,6)*.6,w:o.w+2*o.v*pad,h:o.h+Math.min(pad,6)*1.2,v:o.v}));
  // 위험한 구간만: t마다 막힌 높이
  const block=[];let end=0;
  for(let t=1;t<=H;t++){const b=[];for(const o of known){const x=o.x-o.v*t;if(60<x+o.w&&92>x){b.push([o.y,o.y+o.h]);end=t;}}block[t]=b;}
  if(!end)return[];
  const dead=new Set(),acts=[];
  for(let t=1;t<=end;t++)for(const c of block[t]){c[0]=+c[0];}
  function go(t,y,vy,j,s){
    if(t>=end)return true;
    const key=(((t*2000+Math.round(y*5))*128+Math.round((vy+20)*2.5)%128)*3+j)*2+(s?1:0);
    if(dead.has(key))return false;
    const can=t%step===0,force=first&&t===first.t;
    // 0 그대로, 1 뛰기, 2 숙이기/일어나기
    for(let i=force?-1:0;i<3;i++){
      const o=i<0?1:i;
      if(o&&!can)break;
      if(o===1&&j>=2)continue;
      let Y=y,V=vy,J=j,S=s;
      if(o===1){V=10;J++;}else if(o===2){S=!s;if(S&&Y>40)V=-6;}
      if(!(Y<=40&&V===0)){V-=.4;Y+=V;if(Y<=40){Y=40;V=0;J=0;}}
      const top=Y+32-(S?6:0);let bad=false;
      for(const b of block[t+1])if(Y<b[1]&&top>b[0]){bad=true;break;}
      if(bad)continue;
      if(o)acts.push({t,a:o===1?'up':S?'down':'release'});
      if(go(t+1,Y,V,J,S))return true;
      if(o)acts.pop();
    }
    dead.add(key);return false;
  }
  return go(0,me.y,me.vy,me.jumps,me.sliding)?acts:null;
}
/** skill:{reaction,jitter,step,leap:[a,b]} */
function human(G,skill,rng){
  const R=G.RULES,seen=new Map();let tick=0,acts=[],fakes=[],ghosts=[],sig='',redo=0;
  return m=>{
    tick++;
    ghosts=ghosts.concat(fakes.filter(o=>!m.obstacles.some(p=>p.id===o.id)));
    for(const o of ghosts)o.x-=G.obstacleSpeed(m,o);
    ghosts=ghosts.filter(o=>tick<seen.get(o.id).fakeAt);
    fakes=m.obstacles.filter(o=>o.fake).map(o=>({...o}));
    const known=[];let nsig='';
    for(const o of m.obstacles.concat(ghosts)){
      let s=seen.get(o.id);
      if(!s){s={at:tick+skill.reaction+gauss(rng)*2,fakeAt:Infinity,leap:skill.leap[0]+rng()*(skill.leap[1]-skill.leap[0]),err:gauss(rng)*skill.jitter};seen.set(o.id,s);}
      if(s.fakeAt===Infinity&&G.fading(m,o)>0)s.fakeAt=tick+skill.reaction+gauss(rng)*2;
      if(tick<s.at||tick>=s.fakeAt||o.x+o.w<60)continue;
      const v=G.obstacleSpeed(m,o);
      known.push({x:o.x+(o.x<110?0:v*s.err),y:o.y,w:o.w,h:o.h,v,id:o.id,leap:s.leap,left:(o.x-92)/v,over:o.x<92});nsig+=o.id+',';
    }
    const me=m.runner;
    if(nsig!==sig){sig=nsig;replan(true);}
    function replan(){
      const big=known.filter(o=>o.h>60&&o.left>18).sort((a,b)=>a.left-b.left)[0];
      let first=null;
      if(big&&me.jumps===0&&me.y<=40){first={t:Math.max(0,Math.round((big.left-big.leap)/skill.step)*skill.step),a:'up'};}
      let p=null;
      for(const pad of [11,8,6,4,2,1]){ // 여유 있는 길부터
        if(first)p=planPath(me,known,skill.step,first,pad);
        if(!p)p=planPath(me,known,skill.step,null,pad);
        if(p)break;
      }
      if(!p)p=planPath(me,known,1,null);
      if(!p){ // 다 못 피하면 가장 급한 것부터
        const near=known.slice().sort((a,b)=>a.left-b.left).slice(0,1);p=planPath(me,near,1,null)||[];}
      acts=p.map(a=>({at:tick+a.t+(a.t>3?Math.round(gauss(rng)*skill.exec):0),a:a.a}));for(let i=1;i<acts.length;i++)acts[i].at=Math.max(acts[i].at,acts[i-1].at);
    }
    if(!acts.length&&me.sliding&&!known.some(o=>o.left<40)){sig='x';return['release'];}
    const out=[];
    while(acts.length&&acts[0].at<=tick)out.push(acts.shift().a);if(out.length)redo=tick+3;if(tick===redo)replan();
    if(me.y<=40&&me.vy===0&&acts.some(()=>0))replan();
    return out;
  };
}
function survive(G,skill,plan,seed,cap){
  const m=G.createMatch(),run=human(G,skill,L.seeded(seed)),at=L.attacker(G,plan,L.seeded(seed+5e8));
  while(m.phase!=='playing')G.step(m);
  while(m.phase==='playing'){for(const a of run(m))G.input(m,'p1',a);for(const a of at(m))G.input(m,'p2',a);G.step(m);}
  return m.scores.p1;
}
module.exports={human,survive,planPath};
