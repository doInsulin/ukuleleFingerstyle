'use strict';
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(require.resolve('playwright',{paths:[
  __dirname,resolve(require('node:os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node')
]}));
const scores=require('../catalog/seasonal.json');
async function run(){
  const browser=await chromium.launch({channel:process.env.TEST_BROWSER||'chrome',headless:true});
  try{
    const page=await browser.newPage({offline:true,viewport:{width:1366,height:840}});
    const issues=[];
    page.setDefaultTimeout(10000);
    page.on('pageerror',e=>issues.push(e.message));
    page.on('request',r=>{if(/^https?:/.test(r.url()))issues.push(r.url());});
    const $=s=>page.locator(s);
    await page.goto(pathToFileURL(resolve(__dirname,'../index.html')).href);
    const requests=await page.evaluate(()=>REQUESTS);
    assert.equal(requests.filter(r=>r.category==='华语流行').length,20);
    assert.equal(requests.filter(r=>r.category==='圣诞音乐').length,2);
    assert.equal(new Set([...requests,...scores].map(r=>r.title)).size,30);
    assert.equal(await $('#requests button').count(),22);
    for(const r of [...requests,...scores]){
      for(const q of [r.title,r.aliases?.[0]].filter(Boolean)){
        await $('#search').fill(q.toLowerCase());
        assert.equal(await $('#tracks [data-id="'+r.id+'"]').count(),1);
      }
    }
    await $('#search').clear();
    const tag=(key,v)=>$('#filterFields button[data-key="'+key+'"][value="'+v+'"]').click();
    await $('#filterOpen').click();await tag('category','圣诞音乐');await $('#filterApply').click();
    assert.equal(await $('.track').count(),8);
    assert.equal(await $('#requests button').count(),2);
    const techniques=new Set();
    for(const r of scores){
      await $('.track[data-id="'+r.id+'"]').click();
      const archive=require('../arrangements/'+r.id+'.json');
      const main=v=>v.notes.filter(n=>n[8]==='melody').map(n=>n[0]);
      for(const [i,v] of archive.versions.entries()){
        assert.deepEqual(main(v),main(archive.versions[0]));
        assert.deepEqual(v.review.reasons,[]);
        assert.equal(v.review.name,['入门','简易','标准','进阶'][i]);
        await $('.levels button').nth(i).click();
        const onscreen=await page.evaluate(()=>{
          const notes=[...document.querySelectorAll('.system')].flatMap(el=>el.row.cells.flatMap(c=>c.notes.filter(n=>n.tick===c.tick)));
          window.dispatchEvent(new Event('beforeprint'));
          if(![...document.querySelectorAll('.system')].every(el=>el.row.rendered&&el.querySelectorAll('.vf-stave path').length===4))
            throw Error('打印四线谱不完整');
          if(document.querySelectorAll('#notation .technique').length!==notes.filter(n=>n.technique).length)
            throw Error('技巧标记不完整');
          window.dispatchEvent(new Event('afterprint'));
          return {count:notes.length,techniques:notes.filter(n=>n.technique).map(n=>[n.id,n.technique])};
        });
        assert.equal(onscreen.count,v.notes.length);
        assert.deepEqual(onscreen.techniques,v.techniques);
        for(const [idx,type] of v.techniques){
          techniques.add(type);
          const n=v.notes[idx],prev=v.notes.slice(0,idx).findLast(p=>p[8]==='melody');
          assert.equal(prev[4],n[4]);assert.equal(prev[1]+prev[2],n[1]);
          assert(type==='S'?n[6]===prev[6]&&n[6]>0:type==='H'?prev[5]<n[5]:prev[5]>n[5]);
        }
        if(i>=2)assert(await $('.diagram').count()>0);
        await $('#seek').evaluate(el=>{el.value=0;el.dispatchEvent(new Event('input'));});
        await $('#play').click();
        await page.waitForFunction(()=>Number(document.getElementById('seek').value)>.28&&document.querySelector('.playing-note[visibility=visible]'));
        await $('#play').click();
        if(process.env.CATALOG_SCREENSHOTS&&i===2&&['holy-night','jingle-bells','silent-night'].includes(r.id))
          await page.screenshot({path:'.work/'+r.id+'.png'});
      }
      console.log(r.title,'4 versions');
    }
    assert.equal(techniques.size,3);
    await $('#filterOpen').click();await $('#filterClear').click();
    await tag('category','华语流行');await tag('singer','周杰伦');await tag('name','入门');await $('#filterApply').click();
    assert.equal(await $('.track').count(),0);
    assert.equal(await $('#requests button').count(),6);
    await $('#search').fill('周杰伦 晴天');
    await $('#requests button').click();
    await $('#ownedFile').setInputFiles(resolve(__dirname,'../sources/seasonal/1295.mid'));
    await $('#ownedError').getByText(/重复/).waitFor();
    // Test-only parts: a higher accompaniment, a distinct vocal and a separate fill.
    const part=(id,steps)=>'<part id="'+id+'"><measure number="1"><attributes><divisions>1</divisions></attributes>'+
      steps.split('').map(n=>'<note>'+(n==='-'?'<rest/>':'<pitch><step>'+n+'</step><octave>'+(id==='p'?5:4)+'</octave></pitch>')+
        '<duration>1</duration></note>').join('')+'</measure></part>';
    const xml='<score-partwise><part-list><score-part id="v"><part-name>Voice</part-name></score-part></part-list>'+
      part('p','GGGGGGGG')+part('v','-C--D-E-')+part('f','ABCDABCA')+'</score-partwise>';
    await $('#ownedFile').setInputFiles({name:'test-only.musicxml',mimeType:'application/xml',buffer:Buffer.from(xml)});
    await $('#parts').waitFor();
    await $('#vocal').selectOption('1');await $('#fill').selectOption('2');
    await $('#ownedApply').click();
    await $('.track.active').waitFor();
    assert.equal(await $('#title').innerText(),'晴天');
    assert.equal(await $('#requests button').count(),0);
    assert.equal(await $('.levels [aria-pressed=true]').innerText(),'入门');
    const melody=await page.evaluate(()=>[...document.querySelectorAll('.system')].flatMap(el=>el.row.cells.flatMap(c=>
      c.notes.filter(n=>n.tick===c.tick).map(n=>n.pitch%12))));
    assert.deepEqual(melody,[9,0,0,2,2,4,9]);
    await $('#search').clear();
    assert.equal(await $('#requests button').count(),5);
    assert.equal(await $('.track').count(),1);
    for(const [index,name] of ['入门','简易','标准','进阶'].entries()){
      await $('.levels button').nth(index).click();
      assert.equal(await $('.levels [aria-pressed=true]').innerText(),name);
      assert.equal(await $('#title').innerText(),'晴天');
    }
    const downloading=page.waitForEvent('download');
    await $('#export').click();
    const download=await downloading;
    const exported=JSON.parse(require('node:fs').readFileSync(await download.path(),'utf8'));
    assert.equal(Buffer.from(exported.originalFile.data,'base64').toString(),xml);
    assert.equal(exported.source.melodyTrack,1);
    assert.equal(exported.source.instrumentalTrack,2);
    assert.equal(exported.settings.difficulty,'进阶');
    await download.delete();
    assert.deepEqual(issues,[]);
    console.log('PASS offline playback/highlight, filters, bilingual aliases, duplicate rejection and vocal/fill import');
  }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
