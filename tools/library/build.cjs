'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../..');
process.chdir(root);
global.Vex=require('../../vendor/vexflow.js');
global.window=global;
global.MIDIFile=require('../../vendor/midi-file.js');
for(const name of ['start','import','ballad','structure','arrange','fingering','notation']) require('../../src/'+name+'.js');
for(const name of ['chaconne','bachbeethoven','other','studies']) require('../../data/'+name+'.js');
require('../../data/ballads.js');
const check=require('./check.cjs');
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const assert=(test,message)=>{if(!test) throw Error(message);};
const entries=fs.readdirSync('catalog').filter(f=>f.endsWith('.json')).sort((a,b)=>
  Number(b==='works.json')-Number(a==='works.json')||a.localeCompare(b))
  .flatMap(f=>JSON.parse(fs.readFileSync('catalog/'+f,'utf8').replace(/^\uFEFF/,'')))
  .map(m=>{
    const request=BALLADS.find(x=>x.id===m.id);
    return request?{...request,entryName:'入门',featuredMelody:true,...m,ballad:true}:m;
  });
let browser,page;
async function parse(meta,bytes){
  if(/\.midi?$/i.test(meta.file)) return ScoreImport.parseMidi(bytes,meta.file,meta.ballad);
  assert(/\.(mxl|musicxml|xml)$/i.test(meta.file),'不支持的原谱格式');
  if(!page){
    // Reuse the offline MusicXML reader and native browser DOMParser.
    const {chromium}=require(require.resolve('playwright',{paths:[__dirname,
      path.resolve(require('node:os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node')]}));
    browser=await chromium.launch({channel:process.env.TEST_BROWSER||'chrome',headless:true});
    page=await browser.newPage({offline:true});
    for(const script of ['vendor/fflate.js','src/import.js']) await page.addScriptTag({path:path.resolve(script)});
  }
  return page.evaluate(([name,data,split])=>ScoreImport.read(new File([Uint8Array.from(atob(data),s=>s.charCodeAt(0))],name),split),
    [path.basename(meta.file),bytes.toString('base64'),meta.ballad]);
}
function timing(s,m){
  if(m.segments){
    assert(s.tempos.length===1&&s.meters.length===1,'变拍或变速文件不能直接拼接');
    let cursor=0;
    const original=s.notes;
    s.sourceSegments=[];
    s.notes=m.segments.flatMap(([a,b])=>{
      assert(a>=0&&a<b&&b<=s.bars.at(-1),'反复区间无效');
      const start=cursor;cursor+=b-a;
      s.sourceSegments.push({start,end:cursor,sourceStart:a});
      return original.filter(n=>n[0]>=a&&n[0]<b).map(([t,d,...n])=>{
        assert(t+d<=b,'反复位置截断持续音');
        return [t-a+start,d,...n];
      });
    });
    s.bars=[0,cursor];
  }
  if(m.pickup||m.segments||m.padEnd){
    assert(s.meters.length===1,'变拍曲目请提供 barTicks');
    const step=s.ppq*4*s.meter[0]/s.meter[1],end=s.bars.at(-1);
    const start=m.pickup||0;
    assert(Number.isInteger(step)&&Number.isInteger(start)&&start>=0&&start<step,'弱起或拍号无效');
    s.bars=start?[0,start]:[0];
    while(s.bars.at(-1)<end) {
      const next=s.bars.at(-1)+step;
      s.bars.push(m.padEnd?next:Math.min(next,end));
    }
  }
  if(m.barTicks) s.bars=m.barTicks;
  if(m.excerpt){
    const [from,to]=m.excerpt;
    const a=s.bars[from-1],b=s.bars[to];
    assert(from>=1&&b>a,'节选范围超出原谱');
    assert(!m.segments&&!s.notes.some(([t,d])=>t<a&&t+d>a||t<b&&t+d>b),'节选边界截断持续音或反复，请调整');
    s.sourceSegments=[{start:0,end:b-a,sourceStart:a}];
    s.notes=s.notes.filter(n=>n[0]>=a&&n[0]<b).map(([t,...rest])=>[t-a,...rest]);
    s.bars=s.bars.slice(from-1,to+1).map(t=>t-a);
    for(const key of ['meters','tempos','keys']){
      const rows=s[key],prev=rows.findLast(r=>r[0]<=a);
      s[key]=[...(prev?[[0,...prev.slice(1)]]:[]),...rows.filter(r=>r[0]>a&&r[0]<b).map(([t,...v])=>[t-a,...v])];
    }
    s.bpm=s.tempos[0][1];s.meter=s.meters[0].slice(1);
    s.firstBar=from;
  }
  if(m.measureNames) assert(m.measureNames.length===s.bars.length-1,'小节编号数量错误');
  const count=(m.measureNames?.at(-1)??(s.bars.length-1-Number(!!m.pickup)));
  s.range=m.excerpt?'节选 · 第 '+m.excerpt.join('–')+' 小节':
    (m.scope||'全曲')+' · '+(m.pickup?'弱起及 ':'')+count+' 小节'+(m.segments?'（按演奏顺序）':'');
}
function writeIndex(reports){
  const pending=reports.filter(r=>r.versions.some(v=>v.reasons.length));
  const rows=reports.flatMap(r=>r.versions);
  const lines=['# 弦页曲库与版本检查','',
    reports.length+' 首 · '+rows.length+' 个版本 · 原调 15 品 · '+rows.filter(v=>!v.reasons.length).length+
      ' 版自动通过 · '+pending.length+' 首中有 '+rows.filter(v=>v.reasons.length).length+' 版待审核','',
    '点击曲名查看四级编谱存档。来源、底本和许可按各数字版本记录。自动检查范围及阈值见[批量入库说明](../tools/library/README.md)。','',
    '## 待审核版本','', '|曲目|难度及原因|','|---|---|'];
  for(const r of pending) lines.push('|'+r.composer+'《'+r.title+'》|'+
    r.versions.filter(v=>v.reasons.length).map(v=>v.name+'（'+v.reasons.join('、')+'）').join('，')+'|');
  for(const category of new Set(reports.map(r=>r.category))){
    const section=reports.filter(r=>r.category===category);
    lines.push('','## '+category+' · '+section.length+' 首','','|曲目与编谱|范围|数字原谱|出处与许可|','|---|---|---|---|');
    for(const r of section) {
      const origin=r.url?'['+r.source+']('+r.url+')':r.source;
      lines.push('|['+r.composer+'《'+r.title+'》 '+(r.opus||'')+'](../arrangements/'+r.id+'.json)|'+
        r.range+'|['+r.file.split('/').at(-1)+'](../'+r.file+')|'+origin+' · ['+r.license+']('+r.licenseUrl+')|');
    }
  }
  fs.writeFileSync('catalog/README.md',lines.join('\n')+'\n');
}
const columns=['sourceId','tick','duration','pitch','string','fret','finger','velocity','role'];
async function build(){
  const ids=new Set(),content=new Set(),works=new Set(),output=[],reports=[],archive=[];
  for(const m of entries){
    try {
      assert(/^[a-z][a-z0-9-]*$/.test(m.id)&&m.id!=='import'&&!ids.has(m.id),'无效或重复 ID');
      ids.add(m.id);
      assert(m.category&&m.period&&m.instruments?.length&&m.skills?.length,'缺少分类信息');
      const old=SCORES.find(x=>x.id===m.id);
      assert(Boolean(m.legacy)===Boolean(old),'首批曲目引用错误');
      const file=old?.file||m.file;
      assert(file&&!path.isAbsolute(file)&&!file.includes('..'),'需要本地相对路径');
      const bytes=fs.readFileSync(file),sha256=hash(bytes);
      assert(!m.sha256||m.sha256===sha256,'原始文件哈希不符');
      const parsed=old||await parse(m,bytes);
      if(!old) timing(parsed,m);
      const score={...parsed,...m,sha256};
      delete score.trackNames; // Only needed when choosing parts for local imports.
      if(!old) assert(m.title&&m.composer&&m.source&&m.license,'请在元数据中明确记录曲名、作者、出处和许可');
      assert(score.title&&score.composer&&score.license&&score.licenseUrl&&score.source&&
        (score.url||score.license==='CC0 1.0'),'缺少来源或许可');
      assert(!m.excerpt||score.range.includes('节选'),'节选缺少标注');
      const identity=[score.composer,score.title,score.opus].join('/');
      const contentKey=hash(JSON.stringify(score.notes.map(([t,d,p])=>[t/score.ppq,d/score.ppq,p]).sort()));
      assert(!works.has(identity)&&!content.has(contentKey),'作品或音符序列重复');
      works.add(identity);content.add(contentKey);
      const st=Structure.extract(score);
      assert(st.end===score.bars?.at(-1)||!score.bars,'小节边界早于音符结束');
      const versions=[],signatures=new Map(),reviews=[];
      for(let level=0;level<4;level++){
        const settings={frets:15,transpose:0,level};
        let result,summary;
        try {
          if(st.ballad)settings.transpose=Ballad.transpose(st,settings);
          result=Fingering.optimize(st,Arrangement.arrange(st,settings));
          summary=check(st,result,settings);
          if(st.ballad){
            summary.transpose=settings.transpose;
            summary.reasons.push('待核听原版曲式与声部平衡');
          }
        }catch(e){
          summary={level,name:Arrangement.levels[level].name,maxFret:null,errors:[e.message],reasons:['生成或校验失败：'+e.message]};
        }
        if(level===0&&m.entryName)summary.name=m.entryName;
        const rows=(result?.notes||[]).map(n=>columns.map(k=>n[k]));
        const key=hash(JSON.stringify(rows));
        if(signatures.has(key)){
          summary.sameAs=signatures.get(key);
          summary.reasons.push('与'+summary.sameAs+'版相同');
        }
        else signatures.set(key,summary.name);
        if(!old)summary.reasons.push(...(score.warnings||[]));
        summary.status=summary.reasons.length?'待审核':'自动通过';
        reviews.push(summary);
        versions.push({settings,review:summary,register:result?.register,notes:rows,comparison:result?.audit,
          techniques:m.featuredMelody?result?.notes.filter(n=>n.technique).map(n=>[n.id,n.technique]):undefined,
          mapping:result?.mapping.map(x=>x.targetId??x.reason)||[]});
      }
      const info={category:m.category,period:m.period,instruments:m.instruments,skills:m.skills,
        completeness:score.range.includes('节选')?'节选':score.range.includes('全乐章')?'全乐章':'全曲',versions:reviews};
      if(!old)output.push(score);
      const {title,composer,opus,source,url,license,licenseUrl,credit,range,sourceSegments}=score;
      archive.push({id:m.id,source:score.file,sha256,ppq:score.ppq,
        attribution:{title,composer,opus,source,url,license,licenseUrl,credit:credit||'弦页 · 尤克里里自动改编'},
        range,sourceSegments,columns,versions});
      reports.push({id:m.id,title:score.title,composer:score.composer,opus:score.opus,range:score.range,
        sourceNotes:score.notes.length,source:score.source,url:score.url,license:score.license,licenseUrl:score.licenseUrl,
        file:score.file,sha256,...info});
      console.log(m.id,score.range,reviews.map(x=>x.errors.length?'ERROR '+x.errors.join(','):x.reasons.join(',')||x.sameAs||'-').join(' / '));
    }catch(e){throw Error(m.id+' · '+e.message,{cause:e});}
  }
  assert(SCORES.every(s=>ids.has(s.id)),'首批曲目不全');
  fs.mkdirSync('arrangements',{recursive:true});
  for(const a of archive)fs.writeFileSync('arrangements/'+a.id+'.json',JSON.stringify(a)+'\n');
  const catalog=reports.map(({id,category,period,instruments,skills,completeness,versions})=>({id,category,period,instruments,skills,completeness,versions}));
  fs.writeFileSync('data/library.js','// Generated by node tools/library/build.cjs\nwindow.SCORES.push(...'+JSON.stringify(output)+');\nwindow.CATALOG = '+JSON.stringify(catalog)+';\n');
  fs.writeFileSync('arrangements/review.json',JSON.stringify(reports,null,2)+'\n');
  writeIndex(reports);
  const all=reports.flatMap(r=>r.versions);
  console.log(reports.length,'首',all.length,'版，待审核',all.filter(v=>v.reasons.length).length);
  if(all.some(v=>v.errors.length)) process.exitCode=1;
}
build().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>browser?.close());
