'use strict';
const assert=require('node:assert/strict');
global.window=global;
global.SCORES=[];global.CATALOG=[];global.Vex=require('../../vendor/vexflow.js');
for(const m of ['ballad','structure','arrange','fingering','notation'])require('../../src/'+m+'.js');
require('../../private/scores.js');
const check=require('../library/check.cjs');
let count=0;
const flagged=[];
for(const score of SCORES){
  const st=Structure.extract(score);
  assert.equal(score.printedBars.length,st.bars.length);
  for(let frets=12;frets<=19;frets++){
    let melody;
    for(let level=0;level<4;level++){
      const settings={frets,level,transpose:0};
      settings.transpose=Ballad.transpose(st,settings);
      const r=Fingering.optimize(st,Arrangement.arrange(st,settings));
      const report=check(st,r,settings);
      assert.deepEqual(report.errors,[],score.id+' '+level+' '+frets);
      if(report.reasons.length)flagged.push([score.id,frets,level,...report.reasons]);
      assert.equal(r.audit.missing+r.audit.timing+r.audit.broken+r.audit.masking,0);
      const lead=r.notes.filter(n=>n.role==='melody').map(n=>[n.sourceId,n.tick,n.duration,n.pitch]);
      if(!level)melody=lead;
      else assert.deepEqual(lead,melody);
      count++;
    }
  }
}
console.log(count,'arrangements validated. Warnings:',flagged);
