(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const {icon}=Art;
  const {works:library,cover}=Library;
  const foreign={chaconne:'Chaconne',cello:'Prélude',wtc:'Prélude',spring:'Frühlingslied',
    elise:'Für Elise',moonlight:'Adagio sostenuto',caprice:'Caprice No. 24'};
  const composers={'巴赫':'J. S. Bach','蒙蒂':'V. Monti','门德尔松':'F. Mendelssohn','贝多芬':'L. van Beethoven','帕格尼尼':'N. Paganini'};
  const levels=[...document.querySelectorAll('.levels button')];
  const settings={level:2,frets:15,transpose:0};
  let automaticShift=false;
  const scroller=$('workspace');
  let current,structure,result,zoom=100,noticeTimer,printMode=false;
  let active=false,seekFollow=false,imported=null,importFile=null;
  function notify(message) {
    clearTimeout(noticeTimer);
    $('notice').textContent=message;
    $('notice').hidden=false;
    noticeTimer=setTimeout(()=>$('notice').hidden=true,4500);
  }
  for(const e of document.querySelectorAll('[data-icon]')) {
    e.insertAdjacentHTML('afterbegin',icon(e.dataset.icon));
    if(e.title) e.setAttribute('aria-label',e.title);
  }
  const time=s=>[Math.floor(s/60),Math.floor(s%60)].map(n=>String(n).padStart(2,'0')).join(':');
  const paintSlider=el=>el.style.setProperty('--fill',100*Number(el.value)/(Number(el.max)||1)+'%');
  const sheet=new Notation.Sheet($('notation'),scroller,tick=>seek(structure.clock.seconds(tick)));
  const player=new Playback((s,playing)=>{
    $('seek').value=s; paintSlider($('seek'));
    const t=time(s);
    if(t!==$('elapsed').textContent) $('elapsed').textContent=t;
    if(active!==playing) {
      active=playing;
      $('play').innerHTML=icon(playing?'pause':'play');
      $('play').title=(playing?'暂停':'播放')+'（空格）';
      $('play').setAttribute('aria-label',$('play').title);
    }
    if(!printMode&&structure) sheet.highlight(playing||s>0&&s<player.duration?structure.clock.tick(s)+.00001:null,playing||seekFollow);
  });
  function seek(s) {
    seekFollow=true;
    player.seek(s);
    if(s<=0) scroller.scrollTo(0,0);
    seekFollow=false;
  }
  function searchMatch(s) {
    const normalize=text=>text.normalize('NFKC').toLowerCase().replace(/[\s\p{P}～~→]/gu,'');
    const terms=$('search').value.trim().split(/\s+/).map(normalize);
    const fields=[s.title,s.singer,s.composer,s.opus,foreign[s.id],composers[s.composer],s.version,
      ...(s.aliases||[]),...(s.dramas||[]),...(s.tags||[]),...(s.categories||[s.category]),s.description].filter(Boolean).map(normalize);
    return terms.every(term=>!term||fields.some(field=>field.includes(term)));
  }
  const levelName=()=>settings.level===0&&current.entryName||Arrangement.levels[settings.level].name;
  const filters=Library.createFilters(searchMatch,renderList);
  function renderList() {
    const nav=$('tracks');
    const top=nav.scrollTop;
    const expanded=$('requests')?.open;
    nav.replaceChildren();
    const tracks=Library.ordered(library).filter(s=>searchMatch(s)&&filters.match(s));
    if(imported&&!$('folders').value&&searchMatch(imported)) tracks.unshift(imported);
    $('count').textContent=tracks.filter(s=>s.id!=='import').length;
    for (const score of tracks) {
      const b=document.createElement('button');
      b.className='track'+(current===score?' active':'');
      b.title=score.title+' · '+(score.singer||score.composer);
      b.dataset.id=score.id;
      b.setAttribute('aria-current',current===score?'true':'false');
      const matches=filters.versions(score);
      const version=matches.find(v=>v.level===settings.level)||matches[0];
      b.innerHTML=cover(score)+'<span class="words"><strong></strong><span></span></span>'+(score===current?icon('wave'):'');
      b.querySelector('strong').textContent=score.title;
      b.querySelector('.words span').textContent=score.id==='import'?'本地导入 · '+score.composer:
        [score.aliases?.[0],score.singer||score.composer,score.opus,score.range.includes('节选')?'节选':'',
          matches.length<4?version.name:'',version.status==='待审核'?'待审核':''].filter(Boolean).join(' · ');
      if(version?.status==='待审核') b.querySelector('.words span').classList.add('pending');
      b.onclick=()=>{
        document.body.classList.remove('opened');
        const previous=settings.level;
        try{
          if(version&&version.level!==settings.level){
            settings.level=version.level;
            select(score,current===score);
          } else if(current!==score) select(score);
        }catch(error){settings.level=previous;notify(error.message);}
      };
      nav.append(b);
    }
    const pending=filters.pending();
    if(!tracks.length&&!pending.length) nav.innerHTML='<p class="empty">未找到匹配的乐谱</p>';
    SongRequests.append(nav,pending,!tracks.length||!!$('search').value||!!expanded,score=>{
      const last=settings.level;
      const versions=filters.versions(score);
      if(!versions.some(v=>v.level===last))settings.level=versions[0]?.level??last;
      library.push(score);
      try{select(score);}
      catch(error){library.pop();settings.level=last;throw error;}
      document.body.classList.remove('opened');
    });
    nav.scrollTop=top;
  }
  function credit(parent,score) {
    function link(text,url) {
      if(!url) {parent.append(text);return;}
      const a=document.createElement('a');
      a.href=url; a.target='_blank'; a.rel='noopener noreferrer'; a.textContent=text;
      parent.append(a);
    }
    link(score.source,score.url);
    parent.append(' · ');
    link(score.license,score.licenseUrl);
    parent.append(document.createElement('br'),'弦页 · 尤克里里自动改编 · '+levelName()+'版');
    if(score.credit) parent.append(document.createElement('br'),score.credit);
  }
  function description() {
    const s=current;
    $('title').textContent=s.title;
    levels[0].textContent=s.entryName||'单音';
    $('subtitle').textContent=[s.aliases?.[0]||foreign[s.id],s.opus].filter(Boolean).join('  ·  ');
    $('bpm').textContent='= '+Number(s.bpm.toFixed(2));
    $('byline').textContent=s.singer||[s.composer,composers[s.composer]].filter(Boolean).join('  '+String.fromCharCode(183)+'  ');
    $('range').textContent=s.range;
    $('tuning').textContent='High G  ·  '+settings.frets+' 品'+(settings.transpose?'  ·  移调 '+(settings.transpose>0?'+':'')+settings.transpose:'');
    $('art').innerHTML=cover(s);
    $('nowTitle').textContent=s.title;
    $('nowSub').textContent=(s.singer||s.composer)+' · '+levelName()+'版';
    $('attribution').replaceChildren();
    credit($('attribution'),s);
    const about=$('about');
    about.replaceChildren();
    const p=text=>{
      const el=document.createElement('p');
      el.textContent=text;
      about.append(el);
      return el;
    };
    p(s.title+' · '+s.range+' · '+(s.opus||s.composer));
    const info=s.catalog;
    $('review').hidden=info?.versions[settings.level].status!=='待审核';
    if(info) {
      if(s.description)p(s.description);
      p([...(s.categories||[info.category]),info.period,...info.instruments,...info.skills].join(' · '));
      if(SongRequests.files.has(s))p('自有谱 · '+s.file+' · 主旋律 '+(s.melodyTrack+1)+' 轨'+
        (s.instrumentalTrack==null?'':' · 器乐 '+(s.instrumentalTrack+1)+' 轨')+'。未核验曲名和编曲，仅本次打开有效。');
      else p(s.localEdition?'底本调性、15 品 · 自动检查':'原调、15 品设置下的版本检查');
      for(const v of SongRequests.files.has(s)?[]:info.versions){
        const row=p([v.name,v.maxFret==null?'未生成':'最高 '+v.maxFret+' 品',v.status,...v.reasons].join(' · '));
        if(v.status==='待审核') row.className='attention';
      }
    }
    credit(p(''),s);
    if(result.audit){
      const a=result.audit;
      p([s.version,...(s.dramas||[])].filter(Boolean).join(' · '));
      p((structure.ballad.first?'First Love 专项对照 · ':'')+levelName()+'版与主旋律轨对照，不能据此确认原版完整性。');
      p('旋律 '+a.kept+'/'+a.expected+' 音 · 遗漏 '+a.missing+' · 时值变化 '+a.timing+
        ' · '+a.phrases.length+' 句 · 不完整 '+a.broken+' 句 · 音程变化 '+a.intervals+
        ' · 走向变化 '+a.reversals+' · 句间八度调整 '+a.octaveChanges+' 次');
      p('伴奏与旋律重叠且不低于旋律的音对 '+a.masking+' 组。请核听各段衔接与声部平衡。');
      if(result.firstLove)for(const v of result.firstLove)
        p(v.name+' · 旋律 '+v.kept+'/'+v.expected+' · 遗漏 '+v.missing+' · 时值变化 '+v.timing+
          ' · 走向变化 '+v.reversals+' · 八度调整 '+v.octaveChanges+' · 伴奏重叠风险 '+v.masking+' 组');
    }
    if(s.featuredMelody)p('H 击弦 · P 勾弦 · S 滑音。标记位于目标音左侧。');
    p('High G 调弦（G4 / C4 / E4 / A4），最高 '+settings.frets+' 品。原谱共 '+structure.notes.length+' 音，当前编谱保留 '+result.notes.length+' 音。');
    if(s.id==='import') p('本地文件仅在本次打开时使用。MIDI 小节按拍号推算，MusicXML 按书写顺序演奏。');
    for(const warning of s.warnings||[]) p(warning);
    document.title=s.title+' · 弦页';
  }
  function layout() {
    $('paper').style.minWidth=Math.max(492,492*zoom/100)+'px';
    if(scroller.clientWidth<550) $('paper').style.minWidth=Math.min(390,scroller.clientWidth-20)*zoom/100+'px';
    const first=current.firstBar??(current.id==='elise'||current.pickup?0:1);
    sheet.render(structure,result,zoom/100,first,printMode,current.measureNames);
    if(!printMode&&player.position>0) sheet.highlight(structure.clock.tick(player.position),player.playing);
  }
  function toggleScore(disabled){
    for(const el of document.querySelectorAll('.levels button,#play,#prev,#next,#seek,#export,#print,#settings,#details,#bigger,#smaller,#zoom'))el.disabled=disabled;
  }
  function select(score,keep=false) {
    const st=score===current?structure:Structure.extract(score);
    const effective={...settings};
    if(automaticShift&&current!==score)effective.transpose=0;
    const requested=effective.transpose;
    if(st.ballad)effective.transpose=Ballad.transpose(st,effective);
    const compiled=Fingering.optimize(st,Arrangement.arrange(st,effective));
    if(st.ballad?.first){
      // Compare all versions with the same source, fret limit and key.
      compiled.firstLove=Arrangement.levels.map((l,level)=>{
        const opts={...effective,level};
        const version=level===effective.level?compiled:
          Fingering.optimize(st,Arrangement.arrange(st,opts));
        const {phrases,...summary}=version.audit;
        return {name:level?l.name:'入门',phraseCount:phrases.length,...summary};
      });
    }
    if(!compiled.notes.length) throw Error('该难度没有可用的旋律，请切换难度。');
    const pos=keep?player.position:0,resume=keep&&player.playing;
    automaticShift=(score===current&&automaticShift)||requested!==effective.transpose;
    settings.transpose=effective.transpose;
    if(requested!==effective.transpose)notify('为保持整句音程，全曲移调 '+settings.transpose+' 半音。');
    if(!current)toggleScore(false);
    current=score;structure=st;result=compiled;
    levels.forEach((e,i)=>e.setAttribute('aria-pressed',String(i===settings.level)));
    renderList();
    description();
    player.load(st,result);
    $('seek').max=player.duration;
    $('total').textContent=time(player.duration);
    layout();
    if(pos) seek(pos);
    if(!keep) scroller.scrollTo(0,0);
    if(resume) player.play().catch(e=>notify(e.message));
  }
  function configure(values) {
    const before={...settings};
    const oldShift=automaticShift;
    try {
      if('transpose' in values)automaticShift=false;
      Object.assign(settings,values);
      select(current,true);
    } catch(e) {
      Object.assign(settings,before);
      automaticShift=oldShift;
      notify(e.message);
    }
  }
  function zoomTo(percent) {
    zoom=Math.max(65,Math.min(180,percent));
    $('smaller').disabled=zoom===65;
    $('bigger').disabled=zoom===180;
    $('zoom').textContent=zoom+'%';
    const fraction=scroller.scrollTop/scroller.scrollHeight;
    layout();
    scroller.scrollTop=scroller.scrollHeight*fraction;
  }
  $('smaller').onclick=()=>zoomTo(zoom-10);
  $('bigger').onclick=()=>zoomTo(zoom+10);
  $('zoom').onclick=()=>zoomTo(100);
  levels.forEach((e,i)=>e.onclick=()=>{if(settings.level!==i) configure({level:i});});
  $('search').oninput=()=>{renderList();$('tracks').scrollTop=0;};
  $('menu').onclick=()=>document.body.classList.add('opened');
  $('shade').onclick=()=>document.body.classList.remove('opened');
  $('import').onclick=()=>$('file').click();
  $('file').onchange=async e=>{
    const file=e.target.files[0];
    if(!file) return;
    try {
      const score=await ScoreImport.read(file);
      $('search').value='';
      $('folders').value='';
      imported=score;
      importFile=file;
      select(score);
      document.body.classList.remove('opened');
      if(score.warnings?.length) notify(score.warnings[0]+' 详情见曲谱说明。');
    } catch(error) {
      notify('导入失败，'+error.message);
    } finally {e.target.value='';}
  };
  for(let i=12;i<=19;i++) $('frets').add(new Option(i+' 品',i));
  for(let i=-12;i<=12;i++) $('transpose').add(new Option(i?(i>0?'+':'')+i+' 半音':'原调',i));
  $('settings').onclick=()=>{
    $('frets').value=settings.frets;
    $('transpose').value=settings.transpose;
    $('config').showModal();
  };
  $('reset').onclick=()=>{$('frets').value=15;$('transpose').value=0;};
  $('configForm').onsubmit=e=>{
    e.preventDefault();
    $('config').close();
    configure({frets:+$('frets').value,transpose:+$('transpose').value});
  };
  $('details').onclick=()=>$('source').showModal();
  for(const close of document.querySelectorAll('[data-close]')) close.onclick=()=>close.closest('dialog').close();
  for(const dialog of document.querySelectorAll('dialog')) dialog.onclick=e=>{if(e.target===dialog) {
    const b=dialog.getBoundingClientRect();
    if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom) dialog.close();
  }};
  $('play').onclick=()=>player.playing?player.pause():player.play().catch(e=>notify(e.message));
  function stepBar(offset) {
    const tick=structure.clock.tick(player.position);
    const bars=structure.bars;
    const i=bars.findLastIndex(b=>b.start<=tick+.001);
    const j=Math.max(0,Math.min(bars.length-1,i+offset));
    seek(structure.clock.seconds(bars[j].start));
  }
  $('prev').onclick=()=>stepBar(-1);
  $('next').onclick=()=>stepBar(1);
  $('seek').oninput=e=>seek(+e.target.value);
  $('speed').onchange=e=>player.setSpeed(+e.target.value);
  let volume=.75;
  function adjustVolume(v) {
    if(v>0) volume=v;
    $('volume').value=v;
    paintSlider($('volume'));
    player.setVolume(v);
    $('mute').innerHTML=icon(v?'volume':'muted');
    $('mute').title=v?'静音':'恢复音量';
    $('mute').setAttribute('aria-label',$('mute').title);
  }
  $('volume').oninput=e=>adjustVolume(+e.target.value);
  $('mute').onclick=()=>adjustVolume(+$('volume').value?0:volume);
  adjustVolume(volume);
  window.addEventListener('keydown',e=>{
    if(e.key==='Escape') document.body.classList.remove('opened');
    if(e.code==='Space'&&!e.repeat&&!e.target.closest('input,select,dialog')) {
      e.preventDefault();
      $('play').click();
    }
  });
  function fileBytes(file) {
    return new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve({name:file.name,encoding:'base64',data:reader.result.split(',')[1]});
      reader.onerror=()=>reject(reader.error);
      reader.readAsDataURL(file);
    });
  }
  $('export').onclick=async ()=>{
    const level=levelName();
    const filename=current.title+'-'+level+'.json';
    const payload={schema:'xianye.score/v1',source:current,
      fields:{sourceNotes:['tick','durationTicks','midiPitch','track','velocity'],sourceId:'zero-based index in source.notes',
        string:'1=A4, 2=E4, 3=C4, 4=G4',finger:'0=open, 1=index … 4=little',time:'absolute ticks, ppq from source'},
      settings:{...settings,difficulty:level,tuning:['G4','C4','E4','A4']},
      structure:{bars:structure.bars,melodySourceIds:structure.groups.filter(g=>g.featured!==false).map(g=>g.lead.id)},
      arrangement:{notes:result.notes,registerSemitones:result.register,comparison:result.audit,
        firstLoveVersions:result.firstLove,credit:$('attribution').innerText},
      mapping:result.mapping};
    if(current===imported||SongRequests.files.has(current)) {
      try { payload.originalFile=await fileBytes(SongRequests.files.get(current)||importFile); }
      catch {notify('未能读取原文件，请重新导入后再导出。');return;}
    }
    const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    a.download=filename;
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),15000);
  };
  let beforePrintY=0;
  $('print').onclick=()=>window.print();
  window.addEventListener('beforeprint',()=>{
    if(printMode) return;
    beforePrintY=scroller.scrollTop;
    player.pause();
    printMode=true;
    layout();
  });
  window.addEventListener('afterprint',()=>{
    if(!printMode) return;
    printMode=false;layout();
    scroller.scrollTop=beforePrintY;
  });
  let resizing;
  window.addEventListener('resize',()=>{
    clearTimeout(resizing);
    resizing=setTimeout(()=>{if(!printMode&&current)layout();},140);
  });
  if(library.length)select(library.find(s=>s.id===window.ORGANIZATION?.preview)||library[0]);
  else {
    renderList();
    $('title').textContent='暂无展示曲目';
    toggleScore(true);
  }
})();

