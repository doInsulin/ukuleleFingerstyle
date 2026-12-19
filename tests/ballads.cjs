'use strict';
// Timing and voice-selection fixtures exist only in this test. They are not song transcriptions.
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(require.resolve('playwright',{paths:[
  __dirname,resolve(require('node:os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node')
]}));
global.window=global;
global.MIDIFile=require('../vendor/midi-file.js');
global.Vex=require('../vendor/vexflow.js');
for(const f of ['import','ballad','structure','arrange','fingering','notation'])require('../src/'+f+'.js');
const check=require('../tools/library/check.cjs');
const notes=[
  [0,48,64,2],[48,144,61,1],[192,48,63,1],[240,24,64,1],[264,72,66,1],
  [336,96,65,2],[432,48,67,2],[480,288,69,1],[768,96,66,1],[912,48,64,2]
];
for(let i=0;i<960;i+=48)for(const p of [45,52,81])notes.push([i,192,p,0,88]);
const score={id:'test',notes,ppq:96,bars:[0,48,432,816,1104],meter:[4,4],tempos:[[0,70],[432,92]],
  keys:[[0,'Db'],[432,'A']],ballad:true,melodyTrack:1,instrumentalTrack:2};
function testEngine(){
  const st=Structure.extract(score);
  const original=st.groups.filter(g=>g.featured).map(g=>g.lead.id);
  assert.deepEqual(original,[0,1,2,3,4,5,6,7,8,9]);
  assert.throws(()=>Structure.extract({...score,melodyTrack:0}),/重叠/);
  assert.throws(()=>Structure.extract({...score,id:'jp-first-love'}),/1999/);
  assert.throws(()=>Structure.extract({...score,id:'jp-first-love',confirmed1999:true,excerpt:[1,2]}),/1999/);
  for(let frets=12;frets<=19;frets++){
    for(let level=0;level<4;level++){
      const settings={level,frets,transpose:Ballad.transpose(st,{frets,transpose:0})};
      const result=Fingering.optimize(st,Arrangement.arrange(st,settings));
      assert.deepEqual(check(st,result,settings).errors,[]);
      assert.deepEqual(result.notes.filter(n=>n.role==='melody').map(n=>n.sourceId),original);
      assert.equal(result.audit.missing+result.audit.timing+result.audit.intervals+result.audit.broken,0);
      if(!level)assert.equal(result.notes.length,original.length);
      if(level>=2)assert(result.notes.length>original.length);
    }
  }
  const wide=Structure.extract({...score,notes:[[0,48,58,1],[48,96,80,1]]});
  assert.equal(Ballad.transpose(wide,{frets:15,transpose:0}),2);
  assert.throws(()=>Ballad.transpose(wide,{frets:12,transpose:0}),/整句/);
  const stream=[0,144,61,80,0,145,79,70,48,128,61,0,0,129,79,0,0,144,63,90,96,128,63,0,0,255,47,0];
  const bytes=Uint8Array.from([77,84,104,100,0,0,0,6,0,0,0,1,0,96,77,84,114,107,0,0,0,stream.length,...stream]);
  const midi=ScoreImport.parseMidi(bytes,'test.mid',true);
  assert.deepEqual(midi.lanes.map(l=>l.voice),[1,2]);
  Ballad.pickup(midi,midi.bars,.5);
  assert.deepEqual(midi.bars,[0,48,144]);
  console.log('PASS 32 fixture arrangements, sustained voices, pickup, channels and transposition');
}
async function testPage(){
  const browser=await chromium.launch({channel:process.env.TEST_BROWSER||'chrome',headless:true});
  try{
    const page=await browser.newPage({offline:true,viewport:{width:1366,height:810}});
    const issues=[];
    page.on('pageerror',e=>issues.push(e.message));
    page.on('request',r=>{if(/^https?:/.test(r.url()))issues.push(r.url());});
    page.setDefaultTimeout(10000);
    const $=s=>page.locator(s);
    await page.goto(pathToFileURL(resolve(__dirname,'../index.html')).href);
    const list=await page.evaluate(()=>BALLADS);
    assert.deepEqual(['日语流行','日剧主题曲','日剧OST'].map(c=>list.filter(r=>r.category===c).length),[15,10,5]);
    assert.equal(new Set(list.map(r=>r.id)).size,30);
    assert.equal(new Set(list.map(r=>r.title)).size,30);
    const local=await page.evaluate(()=>SCORES.filter(s=>s.localEdition).map(s=>s.id));
    assert.equal(await $('.track').count(),68+local.length);
    assert.equal(await $('#requests [data-id^="jp-"]').count(),0);
    assert(local.includes('jp-first-love')&&local.length>=14);
    require('fs').mkdirSync(resolve(__dirname,'../.work/jp'),{recursive:true});
    assert.deepEqual(local,require('../private/review.json').map(x=>x.id));
    for(const r of list.filter(r=>local.includes(r.id))){
      for(const q of [r.title,r.aliases[0],r.singer,r.dramas[0]].filter(Boolean)){
        await $('#search').fill(q);
        assert.equal(await $('.track[data-id="'+r.id+'"]').count(),1,q);
      }
    }
    await $('#search').clear();
    await $('#filterOpen').click();
    await $('#filterFields [data-key=tags][value=日系抒情]').click();
    await $('#filterApply').click();
    assert.equal(await $('.track').count(),local.length);
    for(const id of local){
      const {versions}=require('../private/'+id+'.json');
      await $('.track[data-id="'+id+'"]').click();
      assert.equal(await $('.track.active').getAttribute('data-id'),id);
      const lead=result=>result.notes.filter(n=>n.role==='melody').map(n=>[n.sourceId,n.tick,n.duration,n.pitch]);
      for(const [i,v] of versions.entries()){
        assert.deepEqual(lead(v.result),lead(versions[0].result));
        assert.equal(v.result.audit.masking,0);
        assert.deepEqual(v.review.errors,[]);
        assert.equal(v.review.status,id==='jp-first-love'?'待审核':'自动通过');
        await $('.levels button').nth(i).click();
        assert.equal(await $('#review').isVisible(),id==='jp-first-love');
        const onscreen=await page.evaluate(()=>{
          const notes=[...document.querySelectorAll('.system')].flatMap(el=>el.row.cells.flatMap(c=>c.notes.filter(n=>n.tick===c.tick)));
          window.dispatchEvent(new Event('beforeprint'));
          if(![...document.querySelectorAll('.system')].every(el=>el.row.rendered&&el.querySelectorAll('.vf-stave path').length===4))
            throw Error('打印四线谱不完整');
          window.dispatchEvent(new Event('afterprint'));
          return notes.map(n=>[n.tick,n.duration,n.pitch,n.string,n.fret,n.finger]).sort();
        });
        assert.deepEqual(onscreen,v.result.notes.map(n=>[n.tick,n.duration,n.pitch,n.string,n.fret,n.finger]).sort(),id+' level '+i);
        if(i>=2)assert(await $('.diagram').count()>0);
        await $('#seek').evaluate(el=>{el.value=0;el.dispatchEvent(new Event('input'));});
        await $('#play').click();
        await page.waitForFunction(()=>Number(document.getElementById('seek').value)>.15&&document.querySelector('.playing-note[visibility=visible]'));
        await $('#play').click();
        if(i===2&&['jp-first-love','jp-ram-wire','jp-yuki','jp-only-human','jp-sena'].includes(id))
          await page.screenshot({path:resolve(__dirname,'../.work/jp/'+id+'.png')});
      }
      console.log('PASS',id,'4 levels, offline playback and TAB');
      if(id!=='jp-first-love')continue;
    const downloading=page.waitForEvent('download');
    await $('#export').click();
    const download=await downloading;
    const saved=JSON.parse(require('fs').readFileSync(await download.path(),'utf8'));
    assert.equal(saved.arrangement.firstLoveVersions.length,4);
    assert(saved.arrangement.firstLoveVersions.every(v=>v.missing===0&&v.timing===0&&v.masking===0));
    await download.delete();
    }
    assert.deepEqual(issues,[]);
    console.log('PASS offline Japanese search, tags, playback, export and print');
  }finally{await browser.close();}
}
testEngine();
testPage().catch(e=>{console.error(e);process.exitCode=1;});
