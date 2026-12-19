'use strict';
// Evaluate the actual P1 output, including every split/tied slice used by the renderer.
function check(st, result, settings) {
  const {notes,mapping}=result, {level,transpose,frets}=settings;
  const issues=new Set(), flags=new Set();
  const expect=(test,name)=>{if(!test)issues.add(name);};
  const limits=Arrangement.levels[level];
  let held=[],maxFret=0,span=0,overlaps=0,fastShifts=0,short=0,onsets=0;
  let previous=-Infinity,prevFret,lastTime;
  const durations=new Map(),seen=new Set();
  expect(notes.length>0,'无有效音符');
  expect(mapping.length===st.notes.length,'映射数量异常');
  mapping.forEach((link,i)=>expect(link.sourceId===i && (link.targetId===null ?
    !!link.reason : notes[link.targetId]?.sourceId===i),'原谱映射异常'));
  for(const [i,n] of notes.entries()){
    const src=st.notes[n.sourceId], link=mapping[n.sourceId];
    expect(src&&n.id===i&&link?.targetId===i&&link.semitones===n.pitch-src.pitch,'编曲映射异常');
    expect(src&&n.tick===src.tick&&n.duration===src.duration&&n.duration>0&&
      n.tick>=previous&&n.tick+n.duration<=st.end,'节奏或持续时长异常');
    expect(Number.isInteger(n.string)&&n.string>=1&&n.string<=4&&Number.isInteger(n.fret)&&
      n.fret>=0&&n.fret<=frets&&[69,64,60,67][n.string-1]+n.fret===n.pitch&&
      (n.pitch-src?.pitch-transpose)%12===0,'音域或音高异常');
    expect(Number.isInteger(n.finger)&&(n.fret ? n.finger>=1&&n.finger<=4 : n.finger===0),'指法编号异常');
    maxFret=Math.max(maxFret,n.fret);
    held=held.filter(x=>x.tick+x.duration>n.tick);
    if(previous!==n.tick) {
      const t=st.clock.seconds(n.tick);
      if(held.length) overlaps++;
      if(lastTime!=null && t-lastTime<.045) short++;
      if(prevFret&&n.fret&&t-lastTime<.12&&Math.abs(n.fret-prevFret)>=6) fastShifts++;
      lastTime=t;prevFret=n.fret;onsets++;
    }
    previous=n.tick;
    expect(held.length<limits.capacity,'复音超限');
    for(const p of held) {
      expect(p.string!==n.string,'同弦冲突或持续音被覆盖');
      if(!n.fret||!p.fret)continue;
      const df=n.finger-p.finger,dx=n.fret-p.fret;
      span=Math.max(span,Math.abs(dx));
      expect(df!==0&&df*dx>=0&&Math.abs(dx)<=Math.abs(df)+1,'手指冲突或伸展过大');
    }
    held.push(n);
  }
  expect(span<=limits.span,'演奏跨度超限');
  let maxCells=0;
  if(!issues.size){
    for(const bar of Notation.buildMeasures(st,result)){
      let t=bar.start;
      maxCells=Math.max(maxCells,bar.cells.length);
      for(const c of bar.cells) {
        expect(c.tick===t&&c.length>0,'谱面节奏不连续');
        t+=c.length;
        for(const n of c.notes){
          if(n.tick===c.tick) seen.add(n.id);
          expect(c.tick>=n.tick&&t<=n.tick+n.duration,'连音越界');
          durations.set(n.id,(durations.get(n.id)||0)+c.length);
        }
      }
      expect(t===bar.end,'小节时值不符');
    }
    expect(notes.every(n=>seen.has(n.id)&&durations.get(n.id)===n.duration),'持续音谱面时值不符');
  }
  if(short>=Math.max(4,onsets*.03)) flags.add('密集短起音');
  if(fastShifts) flags.add('快速跨把');
  const reference=level===0&&st.melodyTrack!=null
    ? st.groups.filter(g=>g.notes.some(n=>n.track===st.melodyTrack)).length : st.groups.length;
  if(onsets<reference*.25) flags.add('起音保留不足四分之一');
  if(maxCells>42) flags.add('小节排版密集');
  return {level,name:limits.name,noteCount:notes.length,maxFret,span,onsets,overlaps,
    fastShifts,short,maxCells,errors:[...issues],reasons:[...issues,...flags]};
}
module.exports=check;
