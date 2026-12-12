"use strict";
const assert=require("node:assert/strict");
const {selfTimes,inclusive,validate,features,analyze,simulate}=require("./web/engine.js");
const {forest,examples,report}=require("./web/bundle.json");
assert.equal(examples.length,report.test.count+report.stress.count);
for(const w of examples){
  const clean=validate(w);
  assert.equal(features(clean).length,25);
  const r=analyze(clean,forest);
  assert.equal(r.prediction,w.prediction,"Python/JS mismatch for #"+w.seed);
  assert.equal(r.counts.reduce((a,b)=>a+b),forest.length);
  for(const s of r.stats)assert.ok(s.impact>=-1e-8);
  for(const row of w.incident){
    const back=inclusive(selfTimes(row));
    row.forEach((x,i)=>assert.ok(Math.abs(x-back[i])<1e-5));
  }
}
const simulation=simulate(examples[0],4,3,1,()=>0.5);
assert.equal(analyze(simulation,forest).prediction,4);
assert.throws(()=>validate({}));
assert.throws(()=>validate({...examples[0],incident:Array(20).fill([5,9,0,0,0])}));
assert.throws(()=>validate({...examples[0],baseline:Array(20).fill([NaN,2,1,0,0])}));
console.log("Validated all "+examples.length+" Python predictions, simulated injection and invalid imports.");
