(() => {
  'use strict';
  const V=Vex.Flow, NS='http://www.w3.org/2000/svg';
  const pitches=['C','C♯','D','E♭','E','F','F♯','G','G♯','A','B♭','B'];
  const formulas=[
    ['',0,4,7],['m',0,3,7],['7',0,4,7,10],['maj7',0,4,7,11],['m7',0,3,7,10],
    ['dim',0,3,6],['dim7',0,3,6,9],['aug',0,4,8],['sus4',0,5,7],['sus2',0,2,7],
    ['m7♭5',0,3,6,10],['6',0,4,7,9],['m6',0,3,7,9],['7',0,4,10],['m7',0,3,10]
  ];
  function chord(notes,shift=0) {
    const pcs=[...new Set(notes.map(n=>(n.pitch+shift+132)%12))].sort((a,b)=>a-b);
    if(pcs.length<2) return '';
    for(const [name,...offsets] of formulas) {
      if(offsets.length!==pcs.length) continue;
      for(const root of pcs)
        if(offsets.every(i=>pcs.includes((i+root)%12))) return pitches[root]+name;
    }
    return pcs.map(p=>pitches[p]).join('·');
  }
  const rhythm=[];
  for(const den of [1,2,4,8,16,32,64,128]) {
    for(const [factor,dots,tuplet] of [[1,0,0],[1.5,1,0],[1.75,2,0],[2/3,0,3],[.8,0,5],[4/7,0,7]]) {
      rhythm.push({den,dots,tuplet,beats:4/den*factor});
    }
  }
  rhythm.sort((a,b)=>b.beats-a.beats);
  function spell(duration,ppq) {
    const parts=[];
    let left=duration;
    while(left>0) {
      const exact=rhythm.find(r=>Math.abs(r.beats*ppq-left)<.001);
      if(exact) { parts.push({...exact,length:left}); break; }
      // 二进制时值分拆为连音。非标准 MIDI 时值按比例标记，保留真实 tick。
      if(left*32%ppq===0 && parts.length<8) {
        const item=rhythm.find(r=>!r.tuplet && r.beats*ppq<left && Number.isInteger(r.beats*ppq));
        if(item) {const length=item.beats*ppq; parts.push({...item,length}); left-=length; continue;}
      }
      const approx=rhythm.filter(r=>!r.dots&&!r.tuplet).reduce((a,b)=>
        Math.abs(a.beats*ppq-left)<Math.abs(b.beats*ppq-left)?a:b);
      const gcd=(a,b)=>b?gcd(b,a%b):a;
      const a=4*ppq,b=left*approx.den,g=gcd(a,b);
      parts.push({...approx,length:left,ratio:(a/g)+':'+(b/g)});
      break;
    }
    return parts;
  }
  function buildMeasures(structure,result) {
    const {ppq,bars}=structure;
    const {notes}=result;
    let ni=0,active=[],gi=0,original=[],ti=1;
    return bars.map((bar,index)=>{
      const cells=[];
      let tick=bar.start;
      while(tick<bar.end) {
        active=active.filter(n=>n.tick+n.duration>tick);
        while(ni<notes.length && notes[ni].tick===tick) active.push(notes[ni++]);
        const next=Math.min(bar.end,notes[ni]?.tick??Infinity,...active.map(n=>n.tick+n.duration));
        if(next<=tick) throw Error('音符未按起音顺序排列');
        for (const item of spell(next-tick,ppq)) {
          while(structure.groups[gi]?.tick<=tick) {
            const g=structure.groups[gi++];
            original=original.filter(n=>n.end>g.tick).concat(g.notes);
          }
          let label='';
          if(active.length>1 && active.some(n=>n.tick===tick)) {
            // 名称来自此刻的原和声，格图只画改编后须同时按住的实际弦位。
            const shift=active[0].pitch-structure.notes[active[0].sourceId].pitch;
            const full=chord(original.filter(n=>n.end>tick),shift);
            label=full&&!full.includes('·') ? full : chord(active);
          }
          const size=20+13*Math.sqrt(Math.min(3,item.length/ppq))+(active.some(n=>n.fret>9)?5:0)+(item.ratio?10:0);
          cells.push({tick,...item,notes:[...active],label,size});
          tick+=item.length;
        }
      }
      const change=!index || bars[index-1].meter.join()!==bar.meter.join();
      const size=Math.max(148,28+cells.reduce((sum,c)=>sum+c.size,0)+(change?28:0));
      const tempos=[];
      while(structure.clock.changes[ti]?.[0]<bar.end) tempos.push(structure.clock.changes[ti++]);
      return {...bar,cells,change,size,tempos};
    });
  }
  function systems(measures,width) {
    const rows=[];
    let row, used=0;
    for(const m of measures) {
      if(!row||used+m.size>width*1.05||row.measures.length>=4) {
        row={measures:[],diagrams:[],cells:[],start:m.start};
        rows.push(row);
        used=36;
      }
      row.measures.push(m);
      used+=m.size;
      row.end=m.end;
    }
    for(const row of rows) {
      const total=row.measures.reduce((s,m)=>s+m.size,0);
      // 少量尾小节不拉满整行。
      const w=row===rows.at(-1)?Math.min(width, Math.max(width*.62,total*1.62)):width;
      row.width=Math.max(w,total*.86+34);
      let x=2,previous='',lastX=-100;
      row.measures.forEach((m,i)=>{
        const prefix=(i===0?36:0)+(m.change?27:0);
        m.x=x;
        m.width=(row.width-40)*m.size/total+(i===0?36:0);
        x+=m.width;
        const available=m.width-prefix-22;
        const scale=available/m.cells.reduce((s,c)=>s+c.size,0);
        let start=m.x+prefix+15;
        let hasDyad=false;
        for(const c of m.cells) {
          c.x=start+Math.min(7,c.size*scale*.15);
          start+=c.size*scale;
          row.cells.push(c);
          const dyad=c.label.includes('·');
          if(c.label && c.x-lastX>=68 && (!dyad||!hasDyad)) {
            const hash=c.notes.map(n=>n.string+'-'+n.fret+'-'+n.finger).sort().join();
            if(hash!==previous && c.x<row.width-20) {
              row.diagrams.push(c);
              if(dyad) hasDyad=true;
              previous=hash;
              lastX=c.x;
            }
          }
        }
      });
      row.tempoHeight=row.measures.some(m=>m.tempos.length)?21:0;
      row.top=(row.diagrams.length?98:33)+row.tempoHeight;
      row.height=row.top+111;
    }
    return rows;
  }
  function elem(root,tag,props={},content) {
    const el=document.createElementNS(NS,tag);
    for(const [k,v] of Object.entries(props)) el.setAttribute(k,v);
    if(content!=null) el.textContent=content;
    root.append(el);
    return el;
  }
  function label(root,text,x,y,size,weight=500,props={}) {
    return elem(root,'text',{x,y,'font-size':size,'font-weight':weight,
      'text-anchor':'middle','font-family':'Arial, sans-serif',fill:'#111',...props},text);
  }
  function line(root,x,y,u,v,width=1) {
    elem(root,'path',{d:'M'+x+' '+y+' L'+u+' '+v,stroke:'#141414','stroke-width':width,fill:'none'});
  }
  function diagram(root,c,offset) {
    const g=elem(root,'g',{class:'diagram',transform:'translate('+c.x+' '+offset+')'});
    const fretted=c.notes.filter(n=>n.fret).map(n=>n.fret);
    const low=Math.max(...fretted)>4?Math.min(...fretted):1;
    const rows=Math.max(4,Math.max(...fretted)-low+1);
    const dy=38/rows;
    label(g,c.label,0,15,c.label.length>6?11:14,650);
    for(let i=0;i<=rows;i++) line(g,-15,31+i*dy,15,31+i*dy,i===0&&low===1?2.3:.94);
    if(low>1) label(g,low,-26,38,10,500,{'font-style':'italic'});
    for(let i=0;i<4;i++) {
      const x=-15+i*10,n=c.notes.find(n=>n.string===4-i);
      line(g,x,31,x,69,.95);
      if(!n) label(g,'×',x,27.5,12);
      else if(!n.fret) elem(g,'circle',{cx:x,cy:24.5,r:2.6,fill:'none',stroke:'#111'});
      else {
        const y=31+(n.fret-low+.5)*dy;
        elem(g,'circle',{cx:x,cy:y,r:4.6,fill:'#101010'});
        label(g,n.finger,x,y+2.7,7.8,700,{fill:'white'});
      }
    }
  }
  function rest(ctx,svg,c,top) {
    const code={1:'Whole',2:'Half',4:'Quarter',8:'8th',16:'16th',32:'32nd',64:'64th',128:'128th'}[c.den];
    V.Glyph.renderGlyph(ctx,c.x-5,top+(c.den===1?15:c.den===2?30:22.5),31,'rest'+code);
    for(let j=0;j<c.dots;j++) elem(svg,'circle',{cx:c.x+10+4*j,cy:top+22,r:1.7,fill:'black'});
  }
  function drawMeasure(ctx,svg,row,m,stave,ppq) {
    const top=row.top;
    for(const [tick,speed] of m.tempos) {
      const x=m.x+3+m.width*(tick-m.start)/(m.end-m.start);
      label(svg,'♩ = '+Number(speed.toFixed(1)),x,13,13,600,{'text-anchor':'start'});
    }
    if (m.change) {
      const x=m.x+(m===row.measures[0]?45:12);
      for(const i of [0,1]) label(svg,m.meter[i],x,top+19+21*i,26,800,{'font-family':'Georgia, serif'});
    }
    label(svg,m.displayNumber,m.x+2,top-12,12,500,{'text-anchor':'start',fill:'#545454'});
    if(m!==row.measures[0]) line(svg,m.x,top,m.x,top+45,1.2);
    let group=[],lastBeat=-1;
    const beams=[];
    function flush() {
      if(group.length>1) {
        const beam=new V.Beam(group);
        beam.render_options.beam_width=3.6;
        beams.push(beam);
      }
      group=[];
    }
    const beatTicks=ppq*(m.meter[1]===8&&m.meter[0]%3===0?1.5:1);
    for (const c of m.cells) {
      const beat=Math.floor((c.tick-m.start)/beatTicks);
      if(beat!==lastBeat||!c.notes.length||c.den<8) flush();
      lastBeat=beat;
      if(!c.notes.length) continue;
      const tab=new V.TabNote({positions:c.notes.map(n=>({str:n.string,fret:n.fret})),
        duration:String(c.den),stem_direction:V.Stem.DOWN},c.den>=4);
      tab.render_options.font='600 15px Arial';
      tab.setContext(ctx).setStave(stave);
      const tc=new V.TickContext().addTickable(tab).preFormat();
      tc.setX(0);
      tc.setX(c.x-tab.getCenterGlyphX());
      if(c.den>=8) group.push(tab);
      c.tab=tab;
    }
    flush();
    for(const c of m.cells) {
      const {x,tab}=c;
      if(tab) {
        tab.draw();
        delete c.tab;
        if(c.den===2) line(svg,x,top+69,x,top+88,1.5);
        for(const n of c.notes) {
          const y=top+(n.string-1)*15;
          if(n.technique && n.tick===c.tick)
            label(svg,n.technique,x-(n.fret>9?13:10),y-4,9,700,{'class':'technique'});
          if(n.finger && n.tick===c.tick)
            label(svg,n.finger,x+(n.fret>9?11.1:7.1),y-5,10,500,{'font-style':'italic'});
          if (c.tick+c.length<n.tick+n.duration) {
            const i=row.cells.indexOf(c);
            const tail=row.cells[i+1]?.x??row.width-1;
            arc(svg,x+(n.fret>9?9:6),tail-(i+1<row.cells.length?6:0),y+2);
          }
          if (c.tick===row.start && n.tick<c.tick) arc(svg,33,x-6,y+2);
        }
        for(let d=0;d<c.dots;d++) elem(svg,'circle',{cx:x+6+4*d,cy:top+59,r:1.8,fill:'black'});
      } else rest(ctx,svg,c,top);
      if(c.ratio) label(svg,c.ratio,x,top+102,9);
    }
    beams.forEach(b=>b.setContext(ctx).draw());
    for(let k=0;k<m.cells.length;) {
      const c=m.cells[k++];
      if(!c.tuplet) continue;
      let count=1,last=c;
      while(count<c.tuplet && m.cells[k]?.tuplet===c.tuplet && m.cells[k]?.den===c.den) {
        count++; last=m.cells[k++];
      }
      const y=top+99;
      if(count>1) {
        line(svg,c.x,y-3,last.x,y-3,.85);
        elem(svg,'rect',{x:(c.x+last.x)/2-6,y:y-12,width:12,height:14,fill:'#fff'});
      }
      label(svg,c.tuplet,(c.x+last.x)/2,y,12,600,{'font-style':'italic'});
    }
  }
  function arc(svg,a,b,y) {
    if(b<=a) return;
    const cx=(a+b)/2;
    elem(svg,'path',{d:'M'+a+' '+y+' Q'+cx+' '+(y+9)+' '+b+' '+y+' Q'+cx+' '+(y+6)+' '+a+' '+y,fill:'#111'});
  }
  function draw(row,structure,onSeek) {
    if(row.rendered) return;
    const renderer=new V.Renderer(row.el,V.Renderer.Backends.SVG);
    renderer.resize(row.width,row.height);
    const ctx=renderer.getContext(), svg=row.el.querySelector('svg');
    svg.setAttribute('viewBox','0 0 '+row.width+' '+row.height);
    svg.removeAttribute('width'); svg.removeAttribute('height');
    const stave=new V.TabStave(2,row.top,row.width-4,{num_lines:4,spacing_between_lines_px:15,space_above_staff_ln:0});
    stave.setStyle({strokeStyle:'#333',fillStyle:'#111',lineWidth:.86});
    if(row.end===structure.end) stave.setEndBarType(V.Barline.type.END);
    stave.setContext(ctx).draw();
    for(const [i,t] of [...'TAB'].entries()) {
      const x=18,y=row.top+5.7+i*16.5;
      elem(svg,'rect',{x:x-10,y:y-10,width:20,height:12,fill:'white'});
      label(svg,t,x,y,17,800);
    }
    row.diagrams.forEach(c=>diagram(svg,c,row.tempoHeight));
    for(const m of row.measures) drawMeasure(ctx,svg,row,m,stave,structure.ppq);
    row.cells.forEach((c,i)=>{
      const left=i?(row.cells[i-1].x+c.x)/2:0;
      const right=i+1<row.cells.length?(c.x+row.cells[i+1].x)/2:row.width;
      const el=elem(svg,'rect',{x:left,y:row.top-10,width:right-left,height:105,class:'hit'});
      el.addEventListener('click',()=>onSeek(c.tick));
    });
    row.marker=elem(svg,'rect',{x:0,y:row.top-11,width:24,height:68,rx:4,class:'playing-note',visibility:'hidden'});
    row.rendered=true;
  }
  function locate(arr,tick,key) {
    let l=0,r=arr.length;
    while(l+1<r){const mid=(l+r)>>1; if(arr[mid][key]<=tick)l=mid;else r=mid;}
    return arr[l];
  }
  class Sheet {
    constructor(el,scroll,onSeek) {
      this.el=el; this.scroll=scroll; this.onSeek=onSeek;
      this.observer=new IntersectionObserver(entries=>{
        for(const entry of entries)
          if(entry.isIntersecting&&entry.target.isConnected) this.paint(entry.target.row);
      },{root:scroll,rootMargin:'450px 0px'});
    }
    render(structure,result,zoom,first,printing=false,names) {
      this.observer.disconnect();
      this.el.replaceChildren();
      this.current=null;
      this.structure=structure;
      const measures=buildMeasures(structure,result);
      for(const m of measures) m.displayNumber=names?.[m.index]??(m.index+first);
      const w=printing ? 860 : Math.max(330,this.el.clientWidth/zoom);
      this.rows=systems(measures,w);
      for(const row of this.rows) {
        const el=document.createElement('div');
        el.className='system';
        el.style.width=Math.min(100,row.width/w*100)+'%';
        el.style.aspectRatio=row.width+' / '+row.height;
        row.el=el; el.row=row;
        this.el.append(el);
        this.observer.observe(el);
      }
      this.rows.slice(0,printing?undefined:4).forEach(row=>this.paint(row));
    }
    paint(row) {
      draw(row,this.structure,this.onSeek);
      this.observer.unobserve(row.el);
    }
    highlight(tick,follow) {
      if(this.current) this.current.marker.setAttribute('visibility','hidden');
      if(tick==null) {this.current=null;return;}
      const row=locate(this.rows,tick,'start'), c=locate(row.cells,tick,'tick');
      this.paint(row);
      row.marker.setAttribute('x',c.x-12);
      row.marker.setAttribute('visibility','visible');
      if(follow && row!==this.current) {
        const viewport=this.scroll.getBoundingClientRect(), rect=row.el.getBoundingClientRect();
        if(rect.top<viewport.top||rect.bottom>viewport.bottom)
          this.scroll.scrollTo({top:this.scroll.scrollTop+rect.top-viewport.top-24,behavior:'instant'});
      }
      this.current=row;
    }
  }
  window.Notation={Sheet,buildMeasures};
})();
