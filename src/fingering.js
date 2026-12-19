(() => {
  'use strict';
  // 按品位从低到高分配四指，持续音锁弦、锁指、锁品。避免假定横按。
  function fingers(held, fresh, span) {
    const pressed=[...held,...fresh].filter(n=>n.fret)
      .sort((a,b)=>a.fret-b.fret||b.string-a.string);
    if(pressed.length>4 || (pressed.length && pressed.at(-1).fret-pressed[0].fret>span)) return null;
    const base=pressed.length?Math.max(1,pressed[0].fret>4?pressed[0].fret:1):1;
    let best=null, loss=Infinity;
    const ids=[];
    function place(i,prev,cost) {
      if(cost>=loss) return;
      if(i===pressed.length) { best=ids.slice(); loss=cost; return; }
      const n=pressed[i];
      for(let f=prev+1; f<=4-(pressed.length-i-1); f++){
        if(n.finger && n.finger!==f) continue;
        if(pressed.slice(0,i).some((prior,j)=>n.fret-prior.fret>f-ids[j]+1)) continue;
        ids[i]=f;
        place(i+1,f,cost+Math.abs(n.fret-base+1-f));
      }
    }
    place(0,0,0);
    if(!best) return null;
    return fresh.map(n=>({...n,finger:n.fret?best[pressed.indexOf(n)]:0}));
  }
  // 对没有与其他按弦音重叠的音符，再按前后指位求一次最短路径。
  // 例如高把位连续上下行时可保持手掌不动，交替使用不同的手指。
  function refineRuns(notes) {
    const fretted=notes.filter(n=>n.fret);
    let last=[],end=-1;
    for(const [index,n] of fretted.entries()) {
      const fixed=n.tick<end || n.tick+n.duration>fretted[index+1]?.tick;
      end=Math.max(end,n.tick+n.duration);
      const choices=[];
      for(let f=1;f<=4;f++) {
        if(fixed ? f!==n.finger : f>n.fret) continue;
        const pos=Math.max(1,n.fret-f+1);
        let cost=last.length?Infinity:0,prev;
        for(const p of last) {
          const move=Math.abs(p.pos-pos);
          const reuse=p.f===f && (p.n.fret!==n.fret||p.n.string!==n.string);
          const shift=move*(p.n.tick<n.tick?1:.1);
          const trial=p.cost+shift+(reuse ? .81 : 0);
          if(trial<cost) {cost=trial;prev=p;}
        }
        choices.push({n,f,prev,pos,cost:cost+(f===4 ? .22 : 0)+(pos>1 ? .10 : 0)+.025*Math.abs(n.finger-f)});
      }
      last=choices;
    }
    for(let p=last.sort((a,b)=>a.cost-b.cost)[0];p;p=p.prev) p.n.finger=p.f;
  }
  // Suggest legato only between adjacent, unbroken melody notes on one string.
  function ornaments(notes,st) {
    let prev,last=-Infinity,held=[];
    for(const n of notes){
      held=held.filter(p=>p.tick+p.duration>n.tick);
      if(n.role==='melody'){
        const d=n.fret-prev?.fret;
        if(prev && prev.tick+prev.duration===n.tick && n.string===prev.string &&
          n.tick-last>=st.ppq*2 && Math.abs(d)<=3 && d && prev.duration<=st.ppq &&
          !held.some(p=>p.fret) && st.notes[n.sourceId].pitch-st.notes[prev.sourceId].pitch===d){
          if(n.finger===prev.finger && n.fret && prev.fret) n.technique='S';
          else if(Math.sign(n.finger-prev.finger)===Math.sign(d) && Math.abs(d)<=2)
            n.technique=d>0?'H':'P';
          if(n.technique) last=n.tick;
        }
        prev=n;
      }
      held.push(n);
    }
  }
  function optimize(structure,plan) {
    const {level,frames}=plan;
    let states=[{sounding:[],hand:0,cost:0,lead:null,steps:null}];
    for(const frame of frames) {
      const {tick,choices}=frame, next=new Map();
      function put(prev,notes,held,cost,hand,lead) {
        const sounding=held.concat(notes);
        const key=sounding.map(n=>n.sourceId+'-'+n.string+'-'+n.fret+'-'+n.finger).join('/')+'@'+hand;
        if((next.get(key)?.cost??Infinity)<=cost) return;
        next.set(key,{hand,sounding,cost,lead,steps:notes.length?{prev:prev.steps,notes}:prev.steps});
      }
      for(const s of states) {
        const held=s.sounding.filter(n=>n.tick+n.duration>tick);
        const mask=held.reduce((m,n)=>m|(1<<n.string),0);
        const p=s.lead;
        const rapid=p && structure.clock.seconds(tick)-structure.clock.seconds(p.tick)<.28;
        for(const c of choices) {
          if(c.notes.length+held.length>level.capacity || c.strings&mask) continue;
          const lead=c.notes[0],hand=c.hand||s.hand;
          const jump=s.hand?Math.abs(s.hand-hand):0;
          const travel=p ? Math.abs(p.string-lead.string) : 0;
          const gap=p ? Math.abs(p.pitch-lead.pitch) : 0;
          const reversal=p && (p.pitch-lead.pitch)*(p.original-frame.leadPitch)<0;
          let cost=s.cost+c.cost+level.shift*(Math.max(0,jump-2)*.86+jump*.135)+travel*.22
            +(rapid ? Math.max(0,jump-4)*1.65 : 0)
            +Math.max(0,gap-6)*.46+(reversal?2.25:0);
          if(structure.ballad?.local&&rapid&&p.fret&&lead.fret&&
              structure.clock.seconds(tick)-structure.clock.seconds(p.tick)<.12)
            cost+=Math.max(0,Math.abs(p.fret-lead.fret)-4)*8;
          if(p && p.original===frame.leadPitch && (p.string!==lead.string||p.pitch!==lead.pitch)) cost+=1.4;
          let notes;
          if(!held.length) notes=(c.fingered??=fingers([],c.notes,level.span));
          else notes=fingers(held,c.notes,level.span);
          if(notes) put(s,notes,held,cost,hand,{...lead,original:frame.leadPitch});
        }
        // 不截断尚在发声的音。无法加音时保留当前按法，代价引导回溯改选前一和弦。
        if(!frame.required&&(held.length||structure.ballad))put(s,[],held,s.cost+(frame.under?14:48),s.hand,p);
      }
      const sorted=[...next.values()].sort((a,b)=>a.cost-b.cost);
      states=sorted.slice(0,18);
      // Keep a fallback without held accompaniment, so a later vocal attack
      // cannot be crowded out of the beam by cheaper chord combinations.
      if(structure.ballad&&states.length===18){
        const safe=sorted.find(s=>s.sounding.every(n=>n.role==='melody'));
        if(safe&&!states.includes(safe))states[17]=safe;
      }
      if(!states.length) throw Error('无法在当前位置生成有效指法');
    }
    const path=[];
    for(let step=states[0].steps;step;step=step.prev) path.push(step.notes);
    const notes=path.reverse().flat().map((n,id)=>({...n,id}));
    refineRuns(notes);
    if(structure.ornaments&&level.capacity>=3) ornaments(notes,structure);
    const mapping=structure.notes.map(n=>({sourceId:n.id,targetId:null,
      reason:plan.dropped.get(n.id)||'和声简化或持续音占用'}));
    for(const n of notes) mapping[n.sourceId]={sourceId:n.sourceId,targetId:n.id,
      semitones:n.pitch-structure.notes[n.sourceId].pitch};
    const result={notes,mapping,register:plan.register};
    if(structure.ballad){
      result.audit=Ballad.audit(structure,result,plan.settings);
      result.register=result.audit.octaveChanges?null:result.audit.phrases[0].offset;
    }
    return result;
  }
  window.Fingering={optimize};
})();
