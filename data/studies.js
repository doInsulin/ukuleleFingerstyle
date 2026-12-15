// 两首为本工具新编的开放练习谱。本文件即数字原谱，按 CC0 1.0 提供。
(() => {
  const info={composer:'基础练习',source:'弦页 · 原创教学练习，数字原谱见 data/studies.js',
    file:'data/studies.js',license:'CC0 1.0',licenseUrl:'https://creativecommons.org/publicdomain/zero/1.0/',
    meter:[4,4],ppq:480,range:'全曲 · 第 1–8 小节',keys:[[0,'C']],opus:''};
  // 先用四分音符上下行，再以三度与六度练习同一音阶，以 G7 到 C 的终止式收束。
  const scale=[60,62,64,65,67,69,71,72,71,69,67,65,64,62,60];
  const notes=scale.map((pitch,i)=>[i*480,i===14?960:480,pitch,0,90]);
  scale.forEach((pitch,i)=>{
    const duration=i===14?960:480, tick=7680+i*480;
    notes.push([tick,duration,pitch,0,94]);
    if(i!==0) notes.push([tick,duration,[0,59,60,62,64,65,67,64,67,65,64,62,60,59,55][i],1,70]);
    if(i===7||i===14) notes.push([tick,duration,i===7?67:52,2,70]);
    if(i===13) notes.push([tick,duration,55,2,68],[tick,duration,53,3,68]);
  });
  window.SCORES.push({...info,id:'scale',title:'C大调音阶练习',bpm:76,melodyTrack:0,notes});
  // 每小节先拨和弦，再依次分解。后四小节改变拨弦顺序。
  const broken=[];
  const shapes=[[67,60,64,72],[69,60,64,69],[69,60,65,69],[67,62,65,71],
    [67,60,64,72],[69,62,65,69],[67,62,65,71],[67,60,64,72]];
  shapes.forEach((chord,bar)=>{
    const tick=bar*1920;
    chord.forEach((p,j)=>broken.push([tick,bar===7?1920:480,p,j,84]));
    if(bar===7) return;
    (bar<4?[1,2,0,3,0,2]:[0,2,1,3,1,2]).forEach((j,k)=>
      broken.push([tick+480+240*k,240,chord[j],j,88]));
  });
  window.SCORES.push({...info,id:'cross',title:'分解和弦及换弦练习',bpm:84,notes:broken});
})();
