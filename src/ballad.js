// Only requested Japanese editions opt in. All ticks refer to the imported file.
(() => {
  'use strict';
  function pickup(score,bars,quarters){
    score.bars=bars;
    score.pickup=0;
    if(!quarters||score.format!=='MIDI')return;
    const t=quarters*score.ppq, end=bars.at(-1);
    if(!Number.isSafeInteger(t)||t<=0||t>=Math.min(end,score.ppq*4*score.meter[0]/score.meter[1])||
      t>score.meters[1]?.[0])throw Error('请按原谱输入不足一小节、可用原时间精度表示的弱起时长。');
    score.pickup=t;
    score.bars=[0,t];
    for(const [i,[start,n,d]] of score.meters.entries()){
      const limit=score.meters[i+1]?.[0]??end;
      for(let j=1;score.bars.at(-1)<limit;j++){
        if(score.bars.length>10000)throw Error('小节过多');
        score.bars.push(Math.min(limit,Math.round((start||t)+j*score.ppq*4*n/d)));
      }
    }
  }

  function prepare(score,groups){
    const first=score.id==='jp-first-love';
    const printed=score.localEdition&&score.bars?.length===97&&score.keys?.[1]?.[1]==='Ab';
    if(first&&((!score.confirmed1999&&!printed)||score.excerpt||score.warnings?.some(w=>w.includes('未展开反复'))))
      throw Error('First Love 须注明来源并核对 1999 年原版全曲，请先展开全部反复。');
    const vocal=score.melodyTrack,fill=score.instrumentalTrack;
    if(vocal==null||vocal===fill)throw Error('请指定独立主旋律声部。');
    let next=Infinity, end=-Infinity, prev, count=0;
    const phrases=[];
    for(let i=groups.length-1;i>=0;i--){
      const g=groups[i];
      g.nextVoice=next;
      if(g.notes.some(n=>n.track===vocal))next=g.tick;
    }
    for(const g of groups){
      const solo=g.notes.filter(n=>n.track===vocal);
      const other=fill==null?[]:g.notes.filter(n=>n.track===fill&&n.end<=g.nextVoice);
      delete g.nextVoice;
      g.featured=false;
      if(!solo.length&&(!other.length||g.tick<end))continue;
      const candidates=solo.length?solo:other;
      if(candidates.length!==1||g.tick<end)
        throw Error('第 '+(g.bar+1)+' 小节所选旋律有重叠，请改选独立人声或单音乐器声部。');
      const n=g.lead=candidates[0];
      if(solo.length)count++;
      g.featured=true;
      // A breath, a handover between soloists, or a long cadence at a barline.
      const last=phrases.at(-1);
      // Break at a printed cadence or wide piano register handover. Subdivide
      // only when no single octave can carry the line on a 12-fret neck.
      const handover=score.localEdition&&last&&(
        score.phraseTicks?.includes(n.tick)||
        (n.tick===score.bars[g.bar]&&n.tick-last.start>=score.ppq*4)||
        Math.abs(n.pitch-prev.pitch)>10||
        Math.ceil((60-Math.min(n.pitch,last.low))/12)>Math.floor((81-Math.max(n.pitch,last.high))/12));
      if(!prev||handover||n.track!==prev.track||n.tick-end>=score.ppq/2||
          (n.tick===score.bars?.[g.bar]&&prev.duration>=2*score.ppq)){
        phrases.push({start:n.tick,low:n.pitch,high:n.pitch,notes:[]});
      }
      const p=phrases.at(-1);
      p.notes.push(n);
      p.low=Math.min(p.low,n.pitch);
      p.high=Math.max(p.high,n.pitch);
      p.end=end=n.end;
      prev=n;
    }
    if(!count)throw Error('指定的主旋律声部为空。');
    if(first){
      const start=phrases[0].start,last=phrases.at(-1).end;
      if(start>groups[0].tick+score.ppq*4||last+score.ppq*4<groups.at(-1).tick)
        throw Error('First Love 首尾有未覆盖的乐段，请核对全曲并选择器乐旋律轨。');
    }
    return {first,phrases,local:!!score.localEdition};
  }

  function limits(p,frets,shift){
    return [Math.ceil((60-p.low-shift)/12), Math.floor((69+frets-p.high-shift)/12)];
  }
  function transpose(st,settings){
    const {frets,transpose}=settings;
    const fits=s=>st.ballad.phrases.every(p=>{const [lo,hi]=limits(p,frets,s);return lo<=hi;});
    if(fits(transpose))return transpose;
    if(transpose===0)for(let i=1;i<=6;i++)for(const s of [i,-i])if(fits(s))return s;
    throw Error('当前音域无法容纳整句，请增加品位或调整全曲移调。');
  }

  // One octave per phrase, shared across all levels. Minimize changes at seams.
  function registers(st,settings){
    let path=[],prev;
    for(const p of st.ballad.phrases){
      const [lo,hi]=limits(p,settings.frets,settings.transpose);
      if(lo>hi)throw Error('乐句超出音域，无法在此调完整演奏。');
      const next=[];
      for(let k=lo;k<=hi;k++){
        const offset=12*k;
        const center=(p.low+p.high)/2+offset+settings.transpose;
        const local=Math.abs(center-69)*.3+Math.abs(k)*.45+
          (st.ballad.local?Math.max(0,p.high+offset+settings.transpose-79)*1.8:0);
        let best={cost:prev?Infinity:local,offset,phrase:p};
        for(const a of path){
          const jump=p.notes[0].pitch-prev.notes.at(-1).pitch;
          const actual=jump+offset-a.offset;
          // Suppress large piano octave displacements, while preserving
          // small intervals across the seams of a vocal line.
          const seam=st.ballad.local ?
            Math.abs(offset-a.offset)*.08+Math.abs(actual)*.42+
            Math.max(0,Math.abs(actual)-7)**2*.95+
            (Math.abs(jump)<=7&&actual!==jump?40:0)+(actual*jump<0?5:0) :
            Math.abs(offset-a.offset)+(actual*jump<0?7:0)+Math.abs(actual)*.16;
          const cost=a.cost+local+seam;
          if(cost<best.cost)best={cost,offset,phrase:p,prev:a};
        }
        next.push(best);
      }
      path=next;prev=p;
    }
    const byNote=new Map();
    for(let a=path.sort((a,b)=>a.cost-b.cost)[0];a;a=a.prev)
      for(const n of a.phrase.notes)byNote.set(n.id,n.pitch+settings.transpose+a.offset);
    return byNote;
  }

  function audit(st,result,settings){
    const expected=st.ballad.phrases.flatMap(p=>p.notes);
    const main=new Map(result.notes.filter(n=>n.role==='melody').map(n=>[n.sourceId,n]));
    let missing=0,timing=0,intervals=0,reversals=0,octaveChanges=0,prev,prior,broken=0;
    const phrases=[];
    for(const p of st.ballad.phrases){
      let offset=null,valid=true;
      for(const n of p.notes){
        const m=main.get(n.id);
        if(!m){missing++;valid=false;continue;}
        if(m.tick!==n.tick||m.duration!==n.duration){timing++;valid=false;}
        const delta=m.pitch-n.pitch-settings.transpose;
        if(delta%12!==0||offset!=null&&offset!==delta)valid=false;
        offset=delta;
        if(prev){
          const a=n.pitch-prev.pitch,b=m.pitch-prior.pitch;
          if(a!==b)intervals++;
          if(Math.sign(a)!==Math.sign(b))reversals++;
          if(delta!==prior.pitch-prev.pitch-settings.transpose)octaveChanges++;
        }
        prev=n;prior=m;
      }
      if(!valid)broken++;
      phrases.push({start:p.start,end:p.end,notes:p.notes.length,offset,valid});
    }
    let held=[],masking=0;
    for(const n of result.notes){
      held=held.filter(h=>h.tick+h.duration>n.tick);
      for(const h of held)if(h.role!==n.role){
        const [melody,harmony]=n.role==='melody'?[n,h]:[h,n];
        if(harmony.pitch>=melody.pitch)masking++;
      }
      held.push(n);
    }
    if(broken||missing||timing||main.size!==expected.length)throw Error('旋律或时值未完整保留，请调整声部或品位。');
    return {expected:expected.length,kept:main.size,missing,timing,intervals,reversals,octaveChanges,broken,masking,phrases};
  }
  window.Ballad={pickup,prepare,transpose,registers,audit};
})();

