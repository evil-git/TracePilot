"use strict";
// Match model.py's feature order and nearest-rank quantiles.
const parentIds = [-1, 0, 1, 2, 1];
const sum = a => a.reduce((s, x) => s+x, 0);
const mean = a => sum(a)/a.length;
const sorted = a => a.slice().sort((x,y) => x-y);
const q = (a, p=.95) => sorted(a)[Math.ceil(a.length*p)-1];
const col = (rows,i=0) => rows.map(r => r[i]);
const best = a => a.indexOf(Math.max(...a));
function selfTimes(row){
  const out = row.slice();
  parentIds.forEach((p,i) => { if(p >= 0) out[p] -= row[i]; });
  if(Math.min(...out) < -0.00001) throw Error("Child spans exceed their parent. Check the service order and exclude overlapping spans.");
  return out.map(v => Math.max(0,v));
}
function inclusive(self){
  const out = self.slice();
  for(let i=4; i>0; i--) out[parentIds[i]] += out[i];
  return out;
}
function validate(data){
  for(const key of ["baseline","incident"]){
    const rows = data?.[key];
    if(!Array.isArray(rows) || rows.length < 16 || rows.length > 500)
      throw Error("Each window needs 16–500 requests.");
    for(const row of rows){
      if(!Array.isArray(row) || row.length !== 5 || !row.every(x => Number.isFinite(x) && x >= 0 && x <= 60000) || !row[0])
        throw Error("Each row must have five nonnegative durations in ms and a positive total of at most 60,000 ms.");
      selfTimes(row);
    }
  }
  return {baseline:data.baseline,incident:data.incident,split:"import"};
}
function features(w){
  const before = w.baseline.map(selfTimes), after = w.incident.map(selfTimes);
  return parentIds.flatMap((_,i)=>{
    const a=sorted(col(before,i)), b=sorted(col(after,i)), cutoff=q(a,.9)+.12;
    return [mean(b)-mean(a),q(b,.5)-q(a,.5),q(b,.9)-q(a,.9),
      mean(b.map(x=>+(x>cutoff))),mean(b.slice(0,-1))-mean(a.slice(0,-1))];
  });
}
function votes(forest, x){
  const counts=Array(6).fill(0);
  for(let t of forest){
    while(Array.isArray(t)) t=t[x[t[0]]<=t[1]?2:3];
    counts[t]++;
  }
  return counts;
}
function analyze(w,forest){
  const counts=votes(forest,features(w)), prediction=best(counts);
  const a=w.baseline.map(selfTimes), b=w.incident.map(selfTimes);
  const stats=parentIds.map((_,i)=>{
    const base=col(a,i), now=col(b,i), limit=q(base,.9);
    const fixed=b.map(row=>sum(row)-Math.max(0,row[i]-limit));
    return {base:mean(base),now:mean(now),shift:mean(now)-mean(base),
      total:mean(col(w.incident,i)),limit,fixed,impact:q(col(w.incident))-q(fixed)};
  });
  return {counts,prediction,stats,pre:q(col(w.baseline)),post:q(col(w.incident))};
}
function simulate(source,label,delay,rate,random=Math.random){
  const pool=source.baseline;
  const incident=Array.from({length:32},()=>{
    const self=selfTimes(pool[Math.floor(random()*pool.length)]);
    if(label<5 && random()<rate) self[label]+=delay*(.65+.75*random());
    return inclusive(self);
  });
  return {baseline:pool,incident,label,delay,rate,split:"simulation"};
}
if(typeof module!=="undefined") module.exports={selfTimes,inclusive,validate,features,votes,analyze,simulate};
