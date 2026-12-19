'use strict';
// 在无网络的真实 Chrome 中双击入口，不使用服务器。
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(require.resolve('playwright',{paths:[
  __dirname,resolve(require('node:os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node')
]}));
async function verify() {
  const browser=await chromium.launch({channel:process.env.TEST_BROWSER||'chrome',headless:true});
  try {
    const page=await browser.newPage({offline:true,acceptDownloads:true,viewport:{width:1366,height:768}});
    page.setDefaultTimeout(8000);
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.stack); console.error(e.message);});
    page.on('request',req=>{if(/^https?:/.test(req.url())) errors.push(req.url());});
    page.on('console',msg=>{if(msg.type()==='error') errors.push(msg.text());});
    const $=s=>page.locator(s);
    await page.goto(pathToFileURL(resolve(__dirname,'../index.html')).href);
    assert.equal(await $('#tracks .track').count(),68+await page.evaluate(()=>SCORES.filter(s=>s.localEdition).length));
    assert.equal(await $('#title').textContent(),'恰空');
    assert.equal(await $('#total').textContent(),'12:50');
    assert.equal(await $('#notation svg').first().locator('.vf-stave path').count(),4);
    assert.ok(await $('.diagram').count()>0);
    await $('#search').fill('BWV');
    assert.equal(await $('.track').count(),11);
    await $('#search').fill('月光');
    assert.equal(await $('.track').count(),2);
    await $('#search').clear();
    await $('#bigger').click();
    assert.equal(await $('#zoom').textContent(),'110%');
    await $('#zoom').click();
    await $('#details').click();
    assert.match(await $('#about').innerText(),/CC BY-SA 3.0/);
    await page.keyboard.press('Escape');
    await $('#play').click();
    await page.waitForFunction(()=>Number(document.getElementById('seek').value)>.18);
    assert.equal(await $('.playing-note[visibility="visible"]').count(),1);
    await $('#speed').selectOption('2');
    await $('#play').click();
    await $('#next').click();
    assert.equal(+await $('#seek').inputValue(),2);
    await $('#prev').click();
    assert.equal(+await $('#seek').inputValue(),0);
    await $('.hit').nth(1).click();
    assert.equal(+await $('#seek').inputValue(),1.5);
    await $('#mute').click();
    assert.equal(+await $('#volume').inputValue(),0);
    await $('#mute').click();
    assert.equal(+await $('#volume').inputValue(),.75);
    await $('#settings').click();
    await $('#frets').selectOption('12');
    await $('#transpose').selectOption('3');
    await $('#configForm .primary').click();
    assert.match(await $('#tuning').innerText(),/12 品.*\+3/);
    async function exported() {
      const downloading=page.waitForEvent('download');
      await $('#export').click();
      const download=await downloading;
      const file=await download.path();
      const json=JSON.parse(fs.readFileSync(file,'utf8'));
      await download.delete();
      return json;
    }
    const out=await exported();
    assert.equal(out.source.notes.length,3085);
    assert.equal(out.structure.bars.length,257);
    assert.equal(out.mapping.length,3085);
    assert.ok(out.arrangement.notes.every(n=>n.fret<=12&&out.mapping[n.sourceId].targetId===n.id&&
      (n.pitch-3-out.source.notes[n.sourceId][2])%12===0));
    await $('#settings').click();
    await $('#reset').click();
    await $('#configForm .primary').click();
    const pdf=await page.pdf({preferCSSPageSize:true});
    const count=(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length;
    assert.ok(count>8&&count<50,'打印页数 '+count);
    console.log('恰空全曲打印',count,'页，文件字节',pdf.length);
    const ids=await $('.track').evaluateAll(list=>list.map(b=>b.dataset.id));
    for(const id of ids) {
      await $('.track[data-id="'+id+'"]').click();
      const snapshots=new Set();
      for(const level of [0,1,2,3]) {
        await $('.levels button').nth(level).click();
        const info=await page.evaluate(()=>{
          const rows=[...document.querySelectorAll('.system')].map(el=>el.row);
          const cells=rows.flatMap(r=>r.cells);
          const measures=rows.flatMap(r=>r.measures);
          if(!measures.every(m=>m.cells.reduce((s,c)=>s+c.length,0)===m.end-m.start))
            throw Error('小节时值不符');
          const notes=cells.flatMap(c=>c.notes.filter(n=>n.tick===c.tick));
          if(!notes.length)throw Error('无可播放音符');
          const durations=new Map();
          for(const c of cells) for(const n of c.notes)durations.set(n.id,(durations.get(n.id)||0)+c.length);
          if(notes.some(n=>durations.get(n.id)!==n.duration))throw Error('连音时值不符');
          const data=notes.map(n=>[n.tick,n.pitch,n.fret,n.string,n.finger]);
          // 触发全量排版，核对打印前不会留下懒加载占位。
          window.dispatchEvent(new Event('beforeprint'));
          const systems=document.querySelectorAll('.system');
          if(![...systems].every(el=>el.querySelectorAll('.vf-stave path').length===4&&el.row.rendered))
            throw Error('未完成四线谱渲染');
          if(document.getElementById('notation').innerHTML.includes('NaN'))throw Error('谱面坐标异常');
          window.dispatchEvent(new Event('afterprint'));
          return {data:JSON.stringify(data),count:notes.length};
        });
        snapshots.add(info.data);
        assert.equal(await $('.levels button').nth(level).getAttribute('aria-pressed'),'true');
        assert.deepEqual(errors,[]);
      }
      console.log(id,snapshots.size,'种不同编配');
      assert.equal(snapshots.size,4);
    }
    await $('#file').setInputFiles(resolve(__dirname,'../sources/chaconne/bwv-1004_5.mid'));
    await $('.track[data-id="import"]').waitFor();
    assert.equal((await exported()).source.notes.length,3085);
    const xml='<score-partwise><work><work-title>&lt;安全&gt;导入</work-title></work><part id="p"><measure number="1"><attributes><divisions>480</divisions></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>480</duration></note></measure></part></score-partwise>';
    await $('#file').setInputFiles({name:'test.musicxml',mimeType:'text/xml',buffer:Buffer.from(xml)});
    await page.waitForFunction(()=>document.querySelector('#title').textContent.includes('导入'));
    const xmlExport=await exported();
    assert.equal(xmlExport.source.notes.length,1);
    assert.equal(Buffer.from(xmlExport.originalFile.data,'base64').toString(),xml);
    await $('#file').setInputFiles({name:'bad.mid',mimeType:'audio/midi',buffer:Buffer.from('bad')});
    await $('#notice').waitFor();
    assert.match(await $('#notice').innerText(),/失败/);
    await page.setViewportSize({width:390,height:844});
    await $('#menu').click();
    await $('.track[data-id="scale"]').click();
    assert.equal(await $('#title').textContent(),'C大调音阶练习');
    assert.ok((await $('#workspace').boundingBox()).width>=380);
    assert.deepEqual(errors,[]);
    console.log('file:// 离线 UI、检索、播放、高亮、设置、导出、打印、全曲库谱面与导入验证通过');
  } finally {await browser.close();}
}
verify().catch(e=>{console.error(e);process.exitCode=1;});
