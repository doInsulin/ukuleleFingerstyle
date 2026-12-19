// Convert just the four licensed ABC lead sheets in sources/seasonal.
// Track 1 follows the written tune. Track 2 realizes the printed chord symbols.
'use strict';
const fs=require('node:fs'), assert=require('node:assert/strict');
const dir=require('node:path').resolve(__dirname,'../../sources/seasonal');
const ppq=480;
function vlq(n) {
  assert(Number.isInteger(n)&&n>=0);
  const bytes=[n&127];
  while(n>>=7) bytes.unshift(128|(n&127));
  return bytes;
}
function track(end,events){
  let t=0;
  const bytes=events.sort((a,b)=>a[0]-b[0]||a[1]-b[1]).flatMap(([tick,...data])=>{
    const delta=tick-t;t=tick;
    return [...vlq(delta),...data];
  });
  bytes.push(...vlq(end-t),255,47,0);
  const size=Buffer.alloc(4);size.writeUInt32BE(bytes.length);
  return Buffer.concat([Buffer.from('MTrk'),size,Buffer.from(bytes)]);
}
function convert(id,pickup,expected){
  const abc=fs.readFileSync(dir+'/'+id+'.abc','utf8');
  const beats=+abc.match(/^M:([34])\/4/m)[1], key=abc.match(/^K:([GD])$/m)[1];
  const unit=4*ppq/+abc.match(/^L:1\/([48])/m)[1];
  const tempo=Math.round(6e7/+abc.match(/^Q:1\/4=(\d+)/m)[1]);
  const conductor=[[0,255,81,3,tempo>>16,tempo>>8&255,tempo&255],
    [0,255,88,4,beats,2,24,8],[0,255,89,2,key==='D'?2:1,0]];
  const melody=[],backing=[],chords=[];
  function add(list,channel,t,d,p,v){
    list.push([t,144+channel,p,v],[t+d,128+channel,p,0]);
  }
  const scale={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
  let t=0;
  const body=abc.split(/^K:.*$/m)[1].replace(/[\s|\]]/g,'');
  const parts=body.split(':');
  assert(parts.length<=2);
  let music=parts.length===2?parts[0]+parts[0]+parts[1]:body;
  while(music){
    const m=/^(?:"([A-G])(7|m)?"|([A-Ga-gz])(,?)(\d+)?(?:\/(\d+))?)/.exec(music);
    assert(m,'Unsupported ABC '+music);
    music=music.slice(m[0].length);
    const [,root,quality,n,low,num,den]=m;
    if(root){
      const tones=quality==='7'?[0,4,7,10]:quality==='m'?[0,3,7]:[0,4,7];
      chords.push({t,tones:tones.map(i=>48+scale[root]+i)});
      continue;
    }
    const d=unit*(num||1)/(den||1);
    if(n!=='z'){
      const letter=n.toUpperCase();
      const sharp=letter==='F'||letter==='C'&&key==='D';
      add(melody,0,t,d,60+scale[letter]+Number(sharp)+(n===letter?0:12)-(low?12:0),94);
    }
    t+=d;
  }
  assert.equal(t,expected*ppq);
  for(let j=pickup*ppq;j<t;j+=ppq){
    const {tones}=chords.findLast(c=>c.t<=j);
    const beat=((j/ppq)-pickup)%beats;
    const d=Math.min(ppq,t-j);
    if(!beat) for(const pitch of tones) add(backing,1,j,d,pitch,61);
    else add(backing,1,j,d,tones[beat%tones.length],51);
  }
  const bytes=Buffer.concat([Buffer.from('MThd'),Buffer.from([0,0,0,6,0,1,0,3,ppq>>8,ppq&255]),
    ...[conductor,melody,backing].map(events=>track(t,events))]);
  fs.writeFileSync(dir+'/'+id+'.mid',bytes);
}
convert(10002,0,128);
convert(23001,1,49);
convert(4002,0,64);
convert(15006,1,48);
