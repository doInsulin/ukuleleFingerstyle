(() => {
  'use strict';
  // string 1 is the upper TAB line, A4. The re-entrant fourth string is G4.
  const tuning=[69,64,60,67];
  const levels=[
    {name:'单音',capacity:1,span:0,reach:9,shift:1.2,octave:3},
    {name:'简易',capacity:2,span:2,reach:5,shift:1.65,octave:1.65},
    {name:'标准',capacity:3,span:3,reach:10,shift:.93,octave:4.6},
    {name:'进阶',capacity:4,span:4,reach:15,shift:.63,octave:7.2}
  ];
  function arrange(structure, settings) {
    const level=levels[settings.level];
    const {ppq,groups,bars}=structure;
    const {frets,transpose}=settings;
    if (!level || !Number.isInteger(frets)||frets<12||frets>19||!Number.isInteger(transpose)||Math.abs(transpose)>12)
      throw Error('编谱参数超出范围');
    // 以旋律中位音及全曲超出音域的比例选择八度，逐音保留等音级备选。
    // Keep the vocal register independent of the number of piano attacks.
    const featured=groups.filter(g=>g.featured);
    const pitches=(featured.length?featured:groups).map(g=>g.lead.pitch+transpose).sort((a,b)=>a-b);
    const center=pitches[pitches.length>>1];
    const target=67+Math.min(level.reach,frets)*.26;
    function fit(octave) {
      return pitches.reduce((s,n)=>s+Number(n+octave<60||n+octave>69+frets),0)
        /pitches.length*(featured.length?36:12)+Math.abs(center+octave-target)*.42+Math.abs(octave)*.055;
    }
    const register=Array.from({length:13},(_,i)=>(i-6)*12).sort((a,b)=>fit(a)-fit(b))[0];
    const targets=structure.ballad?Ballad.registers(structure,settings):null;
    // In a piano reduction, a low part folded into High G can cover the
    // tune several attacks later. Check the whole duration of each chord tone.
    const ceiling=new Map();
    if(structure.ballad?.local&&settings.level){
      let j=0;
      for(const g of groups){
        while(j<featured.length&&featured[j].lead.end<=g.tick)j++;
        for(const n of g.notes){
          let low=Infinity;
          for(let k=j;k<featured.length&&featured[k].tick<n.end;k++)
            low=Math.min(low,targets.get(featured[k].lead.id));
          ceiling.set(n.id,low);
        }
      }
    }
    const options=new Map();
    function positions(pitch) {
      if (options.has(pitch)) return options.get(pitch);
      const list=[];
      for (let i=0; i<4; i++) {
        for(let fret=((pitch+transpose-tuning[i])%12+12)%12; fret<=frets; fret+=12) {
          const midi=tuning[i]+fret;
          const loss=Math.abs((midi-pitch-transpose-register)/12);
          const cost=level.octave*loss + (fret ? .24 : 0) + fret*.078 +
            Math.max(0,fret-level.reach)*(settings.level===1?2.5:.78);
          list.push({string:i+1,fret,midi,cost});
        }
      }
      options.set(pitch,list);
      return list;
    }
    const frames=[];
    const dropped=new Map();
    let leadEnd=-1, latest=-Infinity;
    for (const [index,g] of groups.entries()) {
      const {tick,lead}=g, b=bars[g.bar], offset=tick-b.start;
      const downbeat=offset===0, beat=offset%(ppq*4/b.meter[1])===0;
      // Do not force the hand to play a triplet accompaniment just before a
      // vocal sixteenth. Keep the vocal onset and its original duration.
      if(g.featured===false){
        if(targets&&(settings.level===1||settings.level===2&&!beat&&tick-latest<ppq*.45)){
          for(const n of g.notes)dropped.set(n.id,'为抒情旋律留白');
          continue;
        }
        const next=groups[index+1];
        const seconds=structure.clock.seconds;
        if((next?.featured && seconds(next.tick)-seconds(tick)<.07) ||
          (latest>=0 && seconds(tick)-seconds(latest)<.07) ||
          (settings.level===1 && !beat)){
          for(const n of g.notes) dropped.set(n.id,'为主旋律省略密集伴奏或装饰音');
          continue;
        }
      }
      const under=tick<leadEnd || (g.featured!=null ? !g.featured :
        structure.melodyTrack!=null && lead.track!==structure.melodyTrack);
      const bass=!g.featured && groups[index+2]?.tick<lead.end && groups[index+1].lead.pitch>lead.pitch;
      const thin=!g.featured && settings.level===1 && !downbeat && !beat && tick-latest<ppq*.48;
      if (thin || ((under||bass)&&settings.level===0)) {
        for(const n of g.notes) dropped.set(n.id,thin?'简易版省略密集起音':'单音版省略伴奏');
        continue;
      }
      if (!under && !bass) leadEnd=lead.end;
      latest=tick;
      const capacity=settings.level===1&&!(targets?downbeat:beat) ? 1 : level.capacity;
      const voices=[lead];
      // 优先保留低音与能补充和声的新音级，避免重复加倍。
      const seen=new Set([lead.pitch%12]);
      for(const n of [...g.notes].reverse()) {
        if(voices.length>=Math.min(6,capacity+2)) break;
        if(seen.has(n.pitch%12)) continue;
        voices.push(n);
        seen.add(n.pitch%12);
      }
      const candidates=[];
      function add(i,chosen,strings,min,max,cost) {
        if (i===voices.length || chosen.length===capacity) {
          const hand=Number.isFinite(min)?min:0;
          candidates.push({notes:chosen,strings,hand,cost:cost+.32*Math.max(0,max-min)});
          return;
        }
        const src=voices[i];
        if(i) add(i+1,chosen,strings,min,max,cost);
        for(const p of positions(src.pitch)) {
          if(targets&&g.featured&&!i&&targets.get(src.id)!==p.midi)continue;
          if((i||under)&&p.midi>=ceiling.get(src.id))continue;
          if(strings & (1<<p.string)) continue;
          const lo=p.fret ? Math.min(min,p.fret) : min, hi=Math.max(max,p.fret);
          if (hi-lo>level.span) continue;
          // 伴奏低于 C4 时，向上折叠八度是必需的，不因此舍弃整条低声部。
          const floorOctaves=Math.max(0,Math.ceil((60-src.pitch-transpose-register)/12));
          const bassCost=Math.max(0,p.cost-level.octave*floorOctaves);
          const penalty=i ? bassCost*.45+(p.midi>chosen[0].pitch ? (targets?7:2.3) : 0)
            - (i===1 ? 6.8 : 5.6) : p.cost +
              (g.featured && p.midi!==src.pitch+transpose+register ? 11 : 0);
          const note={sourceId:src.id,tick,duration:src.duration,pitch:p.midi,
            string:p.string,fret:p.fret,velocity:targets&&(i||under)?Math.round(src.velocity*.67):src.velocity,
            role:i||under?'harmony':'melody'};
          add(i+1,[...chosen,note],strings|(1<<p.string),lo,hi,cost+penalty);
        }
      }
      add(0,[],0,Infinity,0,0);
      candidates.sort((a,b)=>a.cost-b.cost);
      // 所有单音退路均保留，和声只保留代价较低的组合。
      const choices=candidates.filter((c,i)=>i<40||c.notes.length===1);
      frames.push({tick,bar:g.bar,leadPitch:lead.pitch,choices,under,beat,required:!!targets&&g.featured});
    }
    return {level,frames,register,dropped,settings};
  }
  window.Arrangement={arrange,levels,tuning};
})();
