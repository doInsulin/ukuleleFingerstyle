'use strict';
const {resolve}=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const {chromium}=require(require.resolve('playwright',{paths:[__dirname,
  resolve(require('node:os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node')]}));
process.chdir(resolve(__dirname,'../..'));
function wave(samples){
  const header=Buffer.alloc(44);
  header.write('RIFF');header.writeUInt32LE(samples.length+36,4);header.write('WAVEfmt ',8);
  header.writeUInt32LE(16,16);header.writeUInt16LE(1,20);header.writeUInt16LE(1,22);
  header.writeUInt32LE(24000,24);header.writeUInt32LE(48000,28);
  header.writeUInt16LE(2,32);header.writeUInt16LE(16,34);
  header.write('data',36);header.writeUInt32LE(samples.length,40);
  return Buffer.concat([header,samples]);
}
async function run(){
  const browser=await chromium.launch({channel:process.env.TEST_BROWSER||'chrome',headless:true});
  try{
    const page=await browser.newPage({offline:true});
    await page.goto(pathToFileURL(resolve('index.html')).href);
    const {versions}=require('../../private/jp-first-love.json');
    for(const [level,name] of [[0,'melody'],[2,'standard']]){
      const {base64,seconds}=await page.evaluate(async result=>{
        const st=Structure.extract(SCORES.find(s=>s.id==='jp-first-love'));
        const player=new Playback(()=>{});
        player.load(st,result);
        const ctx=player._audio=new OfflineAudioContext(1,Math.ceil(player.duration*24000),24000);
        player._master=ctx.createGain();player._master.connect(ctx.destination);
        player._anchor=0;
        for(const {note,start,end} of player._events)player._sound(note,start,end);
        const data=(await ctx.startRendering()).getChannelData(0);
        let peak=0;
        for(const x of data)peak=Math.max(peak,Math.abs(x));
        if(!(peak>0))throw Error('silent output');
        const bytes=new Uint8Array(Int16Array.from(data,x=>Math.round(30000*x/peak)).buffer);
        let bin='';
        for(let i=0;i<bytes.length;i+=16384)bin+=String.fromCharCode(...bytes.subarray(i,i+16384));
        return {base64:btoa(bin),seconds:player.duration};
      },versions[level].result);
      const out='private/First-Love-'+name+'.wav';
      fs.writeFileSync(out,wave(Buffer.from(base64,'base64')));
      console.log(out,seconds,'s');
    }
  }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
