'use strict';
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const reports=require('../arrangements/review.json');
const {chromium}=require(require.resolve('playwright',{paths:[
  __dirname,resolve(require('node:os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node')
]}));
async function run() {
  const quota={'巴赫':8,'小提琴经典作品':8,'小提琴练习曲':6,'贝多芬':4,'莫扎特':4,
    '肖邦':5,'门德尔松':3,'其他古典作品':6,'原创基本功练习':6};
  const expanded=reports.slice(10,60);
  assert.equal(expanded.length,50);
  for(const [category,n] of Object.entries(quota))assert.equal(expanded.filter(r=>r.category===category).length,n);
  assert.equal(new Set(expanded.map(r=>r.sha256)).size,50);
  const browser=await chromium.launch({channel:process.env.TEST_BROWSER||'chrome',headless:true});
  try {
    const page=await browser.newPage({offline:true,viewport:{width:1366,height:860}});
    const issues=[];
    page.on('pageerror',e=>issues.push(e.message));
    page.on('request',req=>{if(/^https?:/.test(req.url()))issues.push(req.url());});
    page.setDefaultTimeout(8000);
    const $=s=>page.locator(s);
    await page.goto(pathToFileURL(resolve(__dirname,'../index.html')).href);
    for(const r of reports) {
      const archive=require('../arrangements/'+r.id+'.json');
      assert.equal(archive.sha256,createHash('sha256').update(fs.readFileSync(resolve(__dirname,'..',r.file))).digest('hex'));
      assert.equal(archive.versions.length,4);
      const {notes,meta}=await page.evaluate(id=>({notes:SCORES.find(s=>s.id===id).notes,meta:CATALOG.find(s=>s.id===id)}),r.id);
      assert.equal(notes.length,r.sourceNotes);
      for(const [level,v] of archive.versions.entries()){
        assert.deepEqual(v.review,meta.versions[level]);
        assert.deepEqual(v.review.errors,[]);
        assert.equal(v.review.status,v.review.reasons.length?'待审核':'自动通过');
        assert.equal(v.mapping.length,notes.length);
        assert.equal(v.notes.length,v.review.noteCount);
        assert.equal(Math.max(...v.notes.map(n=>n[5])),v.review.maxFret);
        v.notes.forEach(([i,t,d,p,str,fret],idx)=>{
          assert.equal(v.mapping[i],idx);
          assert.equal(notes[i][0],t);assert.equal(notes[i][1],d);
          assert.equal([0,69,64,60,67][str]+fret,p);
          assert.ok((notes[i][2]-p)%12===0);
        });
      }
    }
    const tag=(key,v)=>$('#filterFields button[data-key="'+key+'"][value="'+v+'"]').click();
    const apply=()=>$ ('#filterApply').click();
    const open=()=>$ ('#filterOpen').click();
    await open();
    await tag('composer','巴赫');await tag('composer','维瓦尔第');
    await tag('period','巴洛克时期');await tag('instruments','小提琴');
    await tag('skills','快速音群');await tag('status','待审核');await tag('name','进阶');
    if(process.env.CATALOG_SCREENSHOTS) await page.screenshot({path:'.work/filters.png'});
    await apply();
    assert.deepEqual(await $('.track').evaluateAll(a=>a.map(b=>b.dataset.id)),['mu301']);
    await $('.track').click();
    assert.equal(await $('.levels button[aria-pressed=true]').innerText(),'进阶');
    assert.equal(await $('#review').isVisible(),true);
    await $('#details').click();
    assert.match(await $('#about').innerText(),/快速跨把/);
    await page.keyboard.press('Escape');
    await open();await $('#filterClear').click();
    await tag('completeness','节选');await apply();
    assert.equal(await $('.track').count(),2);
    await open();await $('#filterClear').click();
    await tag('category','小提琴练习曲');await tag('name','标准');
    await $('#fretLimit').selectOption('12');await apply();
    assert.equal(await $('.track').count(),expanded.filter(s=>s.category==='小提琴练习曲'&&s.versions[2].maxFret<=12).length);
    await open();await $('#filterClear').click();await tag('status','待审核');await apply();
    assert.equal(await $('.track').count(),reports.filter(x=>x.versions.some(v=>v.reasons.length)).length);
    await open();await $('#filterClear').click();await apply();
    assert.equal(await $('.track').count(),68+await page.evaluate(()=>SCORES.filter(s=>s.localEdition).length));
    await $('.levels button').nth(2).click();
    for(const id of ['mu40','mu351','sitt7','mu295','mu108','mu1590','mu592','mu37','drill5']){
      await $('.track[data-id="'+id+'"]').click();
      await $('#play').click();
      await page.waitForFunction(()=>Number(document.getElementById('seek').value)>.17);
      assert.equal(await $('.playing-note[visibility=visible]').count(),1);
      await $('#play').click();
      if(process.env.CATALOG_SCREENSHOTS&&['mu351','mu108','drill5'].includes(id))await page.screenshot({path:'.work/'+id+'.png'});
      const row=reports.find(x=>x.id===id);
      assert.equal(await $('#title').innerText(),row.title);
      assert.equal(await $('#review').isVisible(),row.versions[2].status==='待审核');
      const archived=require('../arrangements/'+id+'.json');
      const rendered=await page.evaluate(cols=>[...document.querySelectorAll('.system')].flatMap(el=>
        el.row.cells.flatMap(c=>c.notes.filter(n=>n.tick===c.tick).map(n=>cols.map(k=>n[k])))),archived.columns);
      assert.deepEqual(rendered,archived.versions[2].notes);
    }
    assert.deepEqual(issues,[]);
    console.log('配额、原文件哈希、272 份存档、组合筛选、9 类代表曲目的实际谱面与播放通过');
  }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
