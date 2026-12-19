// 时间单位始终是原谱 tick。小节与速度独立建表，不对源音符量化。
(() => {
  'use strict';
  function at(rows, tick) {
    let l=0, r=rows.length;
    while (l+1<r) {
      const i=(l+r)>>1;
      if (rows[i][0]<=tick) l=i;
      else r=i;
    }
    return rows[l];
  }
  function events(initial, entries) {
    const map=new Map([[0,[0,...initial]]]);
    for (const row of entries || []) if (row[0]>=0) map.set(row[0],row);
    return [...map.values()].sort((a,b)=>a[0]-b[0]);
  }
  function timeline(score) {
    const {ppq}=score;
    const changes=events([score.bpm||100],score.tempos);
    const ticks=[], seconds=[];
    let t=0, sec=0, slope=0;
    for (const [pos,bpm] of changes) {
      if (!Number.isFinite(bpm)||bpm<=0) throw Error('原谱含有无效速度值');
      sec+=(pos-t)*slope;
      t=pos;
      slope=60/(ppq*bpm);
      ticks.push([t,sec,slope]);
      seconds.push([sec,t,1/slope]);
    }
    function convert(table,x) {
      const [start,offset,scale]=at(table,x);
      return offset+(x-start)*scale;
    }
    return {seconds:x=>convert(ticks,x),tick:x=>convert(seconds,x),changes};
  }
  // 按音区、力度、声部延续及音程，用 Viterbi 路径选择每次起音的主音。
  function melody(groups, track) {
    let last=[];
    for (const g of groups) {
      const high=g.notes[0].pitch;
      const solo=track!=null && g.notes.filter(n=>n.track===track);
      last=(solo.length ? solo : g.notes).slice(0,6).map(n=>{
        const weight=(high-n.pitch)*0.42+(127-n.velocity)*.008;
        let cost=last.length ? Infinity : 0, prev;
        for (const p of last) {
          const gap=Math.abs(n.pitch-p.n.pitch);
          const c=p.cost+Math.min(2.5,gap*.14)+(n.track===p.n.track ? 0 : 1.3);
          if(c<cost){cost=c; prev=p;}
        }
        return {n,cost:cost+weight,prev};
      });
    }
    let state=last.sort((a,b)=>a.cost-b.cost)[0];
    for(let j=groups.length-1;j>=0;j--,state=state.prev) groups[j].lead=state.n;
  }
  // Only for explicitly selected vocal/lead parts. A piano fill may take over
  // before/after the vocal or during a break of at least two quarter notes.
  function featured(groups,score) {
    let next=Infinity,held=-Infinity;
    for(let i=groups.length-1;i>=0;i--){
      const g=groups[i];
      g.nextVocal=next;
      if(g.notes.some(n=>n.track===score.melodyTrack)) next=g.tick;
    }
    for(const g of groups){
      const vocal=g.notes.find(n=>n.track===score.melodyTrack);
      const fill=g.nextVocal-held>=score.ppq*2 && g.notes.find(n=>
        n.track===score.instrumentalTrack&&n.end<=g.nextVocal);
      const lead=vocal||fill;
      g.featured=!!lead && g.tick>=held;
      if(g.featured){
        g.lead=lead;
        if(vocal) held=lead.end;
      }
      delete g.nextVocal;
    }
  }
  function extract(score) {
    const ppq=score.ppq;
    if(!(ppq>0)||!score.notes?.length) throw Error('原谱没有可编配的音符');
    const meters=events(score.meter||[4,4],score.meters);
    const notes=score.notes.map(([tick,duration,pitch,track=0,velocity=88],id)=>{
      if(!(tick>=0 && duration>0 && Number.isFinite(tick+duration) &&
        Number.isInteger(pitch) && pitch>=0 && pitch<=127)) throw Error('第 '+(id+1)+' 个音符无效');
      return {id,tick,duration,end:tick+duration,pitch,track,velocity};
    });
    const end=notes.reduce((x,n)=>Math.max(x,n.end),0);
    const bounds=score.bars?.length ? [...score.bars] : [0];
    if(bounds[0]!==0||bounds.some((x,i)=>!Number.isFinite(x)||(i&&x<=bounds[i-1]))) throw Error('小节起止位置无效');
    let pos=bounds.at(-1), mi=0;
    while (pos<end) {
      while (meters[mi+1]?.[0]<=pos) mi++;
      const [,a,b]=meters[mi];
      const next=Math.min(Math.round(pos+a*4*ppq/b),meters[mi+1]?.[0]??Infinity);
      if(!(next>pos)||bounds.length>5000) throw Error('小节过多或拍号无效');
      bounds.push(pos=next);
    }
    const bars=bounds.slice(0,-1).map((start,i)=>({
      index:i, start,end:bounds[i+1],meter:at(meters,start).slice(1)
    }));
    const groups=[];
    let bar=0;
    for (const n of [...notes].sort((a,b)=>a.tick-b.tick||b.pitch-a.pitch||b.duration-a.duration)) {
      while (bar<bars.length-1 && n.tick>=bars[bar].end) bar++;
      if(groups.at(-1)?.tick!==n.tick) groups.push({tick:n.tick,bar,notes:[]});
      groups.at(-1).notes.push(n);
    }
    melody(groups,score.melodyTrack);
    const ballad=score.ballad?Ballad.prepare(score,groups):null;
    if(!ballad&&score.featuredMelody&&score.melodyTrack!=null) featured(groups,score);
    return {ppq,notes,groups,bars,clock:timeline(score),end:bounds.at(-1),melodyTrack:score.melodyTrack,
      ballad,ornaments:score.featuredMelody};
  }
  window.Structure={extract,timeline};
})();
