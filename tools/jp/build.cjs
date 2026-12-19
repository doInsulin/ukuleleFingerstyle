'use strict';
const fs=require('node:fs'),path=require('node:path'),hash=s=>require('node:crypto').createHash('sha256').update(s).digest('hex');
process.chdir(path.join(__dirname,'../..'));
global.window=global;global.Vex=require('../../vendor/vexflow.js');
const modules=['ballad','structure','arrange','fingering','notation'];
for(const name of modules)require('../../src/'+name+'.js');
require('../../data/ballads.js');
const check=require('../library/check.cjs');
const revision=hash([__filename,'tools/library/check.cjs',...modules.map(n=>'src/'+n+'.js')].map(p=>fs.readFileSync(p)).join('\n'));
const dest='private/',items=[],catalog=[],seen=new Set(),fail=[];
for(const f of fs.readdirSync(dest).filter(x=>/^\d+\.json$/.test(x)).sort((a,b)=>Number(b==='2322.json')-Number(a==='2322.json'))){
  try{
    const raw=JSON.parse(fs.readFileSync(dest+f,'utf8'));
    const meta=BALLADS.find(r=>r.id===raw.id);
    if(!meta||seen.has(meta.id)||!raw.notes.length)throw Error('Unknown or duplicate ID');
    const score={...meta,...raw,period:'现代',skills:['和弦','分解和弦'],instruments:[meta.id==='jp-ram-wire'?'风物之诗琴':'钢琴'],
      version:'目标版本 · '+meta.version+' · 简谱改编'};
    delete score.reference;
    const sig=hash(JSON.stringify(score.notes));
    if(seen.has(sig))throw Error('Duplicate notes');
    const st=Structure.extract(score),versions=[],file=dest+score.id+'.json';
    const key=hash(revision+JSON.stringify(score));
    const cache=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):null;
    const distinct=new Set();
    for(let level=0;level<4;level++){
      const settings={level,frets:15,transpose:0};
      settings.transpose=Ballad.transpose(st,settings);
      const r=cache?.key===key?cache.versions[level].result:Fingering.optimize(st,Arrangement.arrange(st,settings));
      const v=check(st,r,settings);
      if(v.errors.length||r.audit.missing||r.audit.broken||r.audit.timing||r.audit.masking)throw Error(v.errors.join(',')||'melody check failed');
      if(!level&&r.notes.length!==r.audit.expected)throw Error('unexpected accompaniment');
      if(level>=2&&!r.notes.some(n=>n.role==='harmony'))throw Error('missing harmony');
      const signature=hash(JSON.stringify(r.notes.map(n=>[n.sourceId,n.string,n.fret,n.tick,n.duration])));
      if(distinct.has(signature))throw Error('duplicate arrangement level '+level);
      distinct.add(signature);
      v.name=level?v.name:'入门';v.transpose=settings.transpose;
      // Keep the unresolved listening feedback across automated rebuilds.
      if(score.id==='jp-first-love')v.reasons.push('实际使用反馈有问题，待定位并复核原版');
      v.status=v.reasons.length?'待审核':'自动通过';
      versions.push({settings,result:r,review:v});
    }
    fs.writeFileSync(file,JSON.stringify({key,id:score.id,versions}));
    seen.add(meta.id);seen.add(sig);
    const {id,category,period,instruments,skills}=score;
    catalog.push({id,category,period,instruments,skills,completeness:score.range.includes('节选')?'节选':'全曲',versions:versions.map(v=>v.review)});
    items.push(score);
    console.log(id,st.bars.length,Math.round(st.clock.seconds(st.end)),versions.map(v=>v.review.noteCount+':'+v.review.reasons.join(',')).join(' '));
  }catch(e){console.error(f,e.message);fail.push(f);}
}
if(items.length){
  fs.writeFileSync(dest+'scores.js','window.SCORES.push(...'+JSON.stringify(items)+');\nwindow.CATALOG.push(...'+JSON.stringify(catalog)+');\n');
  fs.writeFileSync(dest+'review.json',JSON.stringify(catalog,null,2));
}
console.log(items.length,'scores',fail);
if(fail.length)process.exitCode=1;
