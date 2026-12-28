const C=require('./styles.js'),L=require('./bots.js');(async()=>{const [,,n,sk='보통',rules='{}']=process.argv;const jobs=[];
const only=process.argv[5]?Object.keys(C.PL).filter(k=>/20-50|가짜 (30|45)%/.test(k)&&!/뒤/.test(k)):Object.keys(C.PL);for(const pl of only)for(const h in C.HAB)jobs.push({rules:JSON.parse(rules),pl,h,sk,n:+n});const o=await C.run(jobs),best={};
console.log(sk,rules,''.padEnd(10),Object.keys(C.HAB).join('    '));
for(const pl of only){const row=Object.keys(C.HAB).map(h=>o.find(r=>r.pl===pl&&r.h===h).scores),m=row.map(L.mean);best[pl]=row[m.indexOf(Math.max(...m))];
console.log(pl.padEnd(16),m.map(x=>x.toFixed(0).padStart(5)).join(' '),' 최선',Math.max(...m).toFixed(0),' 콤보만(20-50) 상대 승률',(100*L.winRate(best[pl],best['콤보 20-50']??best[pl])).toFixed(0));}
})();
