(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const files=new WeakMap();
  const dialog=$('owned');
  const signature=s=>s.notes.map(([t,d,p])=>[t/s.ppq,d/s.ppq,p].join('/')).sort().join('|');
  function open(request,accept){
    $('ownedForm').reset();
    $('ownedTitle').textContent=request.title;
    const first=request.id==='jp-first-love';
    $('ownedHint').textContent=[request.singer,request.aliases?.[0],request.version,request.dramas?.[0]].filter(Boolean).join(' · ');
    $('leadLabel').textContent=request.category==='日剧OST'?'器乐主旋律':'人声主旋律';
    $('balladFields').hidden=!request.ballad;
    $('partHelp').hidden=!!request.ballad;
    $('firstCheck').hidden=!first;
    $('firstConfirmed').required=$('edition').required=first;
    $('pickup').disabled=true;
    $('ownedError').textContent='';
    $('parts').hidden=true;
    $('ownedApply').disabled=true;
    let score,originalBars;
    $('ownedFile').onchange=async e=>{
      const file=e.target.files[0];
      $('parts').hidden=true;
      $('ownedError').textContent='';
      $('ownedApply').disabled=true;
      if(!file)return;
      try{
        const parsed=await ScoreImport.read(file,request.ballad);
        if(file!==$('ownedFile').files[0])return;
        const key=signature(parsed);
        const duplicate=Library.works.find(w=>w.notes.length===parsed.notes.length&&signature(w)===key);
        if(duplicate)throw Error('与已有乐谱《'+duplicate.title+'》重复，请核对文件。');
        const tracks=new Map();
        originalBars=parsed.bars;
        $('pickupField').hidden=$('pickup').disabled=!request.ballad||parsed.format!=='MIDI';
        $('pickup').value=0;
        $('fileSummary').textContent=[parsed.title,(originalBars.length-1)+' 小节',...parsed.warnings].join(' · ');
        for(const n of parsed.notes)tracks.set(n[3],(tracks.get(n[3])||0)+1);
        const vocal=$('vocal'),fill=$('fill');
        vocal.replaceChildren(new Option('选择旋律轨',''));
        fill.replaceChildren(new Option('不指定',''));
        for(const [i,count] of tracks){
          const lane=parsed.lanes?.[i];
          const name=lane?[(i+1)+' · '+lane.name,(lane.track+1)+'轨'+lane.voice+(parsed.format==='MIDI'?'通道':'声部'),count+' 音'].join(' · '):
            [(i+1)+' 轨',parsed.trackNames?.[i],count+' 音'].filter(Boolean).join(' · ');
          for(const select of [vocal,fill])select.add(new Option(name,i));
        }
        const named=[...tracks.keys()].filter(i=>/vocal|melody|主唱|メロディ/i.test(parsed.lanes?.[i]?.name));
        if(tracks.size===1)vocal.selectedIndex=1;
        else if(named.length===1)vocal.value=String(named[0]);
        fill.disabled=tracks.size===1;
        score={...parsed,...request,originalTitle:parsed.title,entryName:'入门',featuredMelody:true,
          catalog:{category:request.category,period:'现代',instruments:[],skills:[],
            versions:Arrangement.levels.map((l,level)=>({level,name:level?l.name:'入门',
              status:'待审核',reasons:['个人导入，尚未核验']}))}};
        files.set(score,file);
        $('parts').hidden=false;
        $('ownedApply').disabled=false;
      }catch(error){$('ownedError').textContent=error.message;}
    };
    $('ownedForm').onsubmit=e=>{
      e.preventDefault();
      if(!score||$('ownedApply').disabled)return;
      const fill=$('fill').value,vocal=$('vocal').value;
      if(fill===vocal){$('ownedError').textContent='器乐轨请选择不同声部，或保留不指定。';return;}
      score.melodyTrack=Number(vocal);
      score.instrumentalTrack=fill===''?null:Number(fill);
      try{
        if(request.ballad){
          score.sourceEdition=$('edition').value.trim()||score.file;
          score.confirmed1999=first&&$('firstConfirmed').checked&&!!$('edition').value.trim();
          score.source='本地自有谱 · '+score.sourceEdition;
          Ballad.pickup(score,originalBars,Number($('pickup').value));
          score.range='自有谱 · '+(score.bars.length-1)+' 小节 · 完整性待核验';
        }
        accept(score);dialog.close();
      }
      catch(error){$('ownedError').textContent=error.message;}
    };
    dialog.showModal();
  }
  function append(nav,list,expanded,accept){
    if(!list.length)return;
    const details=document.createElement('details'),summary=document.createElement('summary');
    details.id='requests';
    details.open=expanded;
    summary.textContent='待补充 '+list.length+' 首 · 导入自有谱';
    details.append(summary);
    for(const request of list){
      const button=document.createElement('button'),sub=document.createElement('small');
      button.dataset.id=request.id;
      button.textContent=request.title;
      sub.textContent=[request.singer,request.aliases?.[0],request.dramas?.[0],'导入'].filter(Boolean).join(' · ');
      button.append(sub);
      button.onclick=()=>open(request,accept);
      details.append(button);
    }
    nav.append(details);
  }
  window.SongRequests={append,files};
})();
