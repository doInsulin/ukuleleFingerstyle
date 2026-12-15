(() => {
  'use strict';
  // 封面为本地矢量插画。每首使用独立的风景与配色。
  const palettes={
    chaconne:['#f5d5a4','#ec7943','#df965c','#ad5239','#462c2b'],
    cello:['#efe5bf','#f4f0d9','#98a786','#4d7164','#163f39'],
    wtc:['#dce4e0','#fff1cc','#94b6c1','#567b95','#22384e'],
    czardas:['#f1b896','#ffe1a8','#ce6c53','#933832','#472534'],
    spring:['#f3dbcc','#fffbde','#dbaa99','#a75f61','#5a4339'],
    elise:['#f4e1b0','#fcf5d9','#d7ad68','#a26d3d','#523627'],
    moonlight:['#212e54','#ffefbb','#5b7096','#394972','#111f3b'],
    caprice:['#e3d7de','#fff0d3','#ac96ad','#78627f','#3b314c'],
    scale:['#dce9de','#387464'],cross:['#f7e6d1','#aa6841'],import:['#e3e4f3','#696499']
  };
  let seq=0;
  function cover(id) {
    const [sky,sun,far,mid,ink]=palettes[id]||palettes.import;
    const key='print'+(++seq);
    const rect=(x,y,w,h,fill)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+fill+'"/>';
    const path=(d,c)=>'<path fill="'+c+'" d="'+d+'"/>';
    const circle=(x,y,r,color)=>'<circle fill="'+color+'" cx="'+x+'" cy="'+y+'" r="'+r+'"/>';
    const pine=(x,y,h,c)=>'<g transform="translate('+x+' '+y+') scale('+h/50+')">'+path('M0 -50 L-6 -32 -3 -33 -9 -21 -5 -22 -12 -10 -6 -12 -14 -3 -1 -5 -1 1 1 1 1 -5 13 -3 7 -11 10 -10 5 -22 9 -21 3 -34 6 -32Z',c)+'</g>';
    const boat=(x,y)=>'<g transform="translate('+x+' '+y+')">'+path('M-6 0H7L4 3H-4ZM0 -14V-2H-6ZM2 -11L6 -2H2Z',ink)+'</g>';
    let art=rect(0,0,72,72,sky);
    if(!far) {
      art+='<g transform="translate(12 12)" stroke="'+sun+'" stroke-width="3.3" stroke-linecap="round" stroke-linejoin="round" fill="none">';
      art+=id==='cross'?'<path d="M9 8v32m10-32v32m10-32v32m10-32v32M6 11h36M6 22h36M6 33h36"/><g fill="'+sun+'" stroke="none"><circle cx="9" cy="17" r="4.5"/><circle cx="29" cy="28" r="4.5"/><circle cx="39" cy="17" r="4.5"/></g>':'<path d="M16 33V13L38 8v21M16 20l22-5"/><g fill="'+sun+'"><ellipse cx="10" cy="34" rx="6" ry="4.5"/><ellipse cx="32" cy="30" rx="6" ry="4.5"/></g>';
      art+='</g>';
    } else {
      const n=Object.keys(palettes).indexOf(id);
      const sea=['moonlight','wtc','elise'].includes(id);
      art+=circle([45,23,48,24,37,30,47,27][n],n===6?18:22,n===6?9:14,sun);
      if(n===6) for(let i=0;i<19;i++) art+=circle(i*19%72,i*i*17%31,.6,sun);
      art+=path(n%2?'M0 34 10 27 24 35 44 24 52 28 72 17V72H0Z':'M0 21 17 31 28 29 46 38 62 25 72 28V72H0Z',far);
      art+=path(n%2?'M0 36 14 39 29 45 48 33 59 37 72 29V72H0Z':'M0 32 13 36 37 46 57 39 72 32V72H0Z',mid);
      if(sea) {
        art+=rect(0,45,72,27,far);
        for(let i=0;i<14;i++) art+=rect((11*i+7)%69,46+i*1.8,i%4+6,.85,i%2?sky:sun);
        art+=boat(n===6?34:40,54)+path('M0 52Q9 62 30 65T72 57V72H0Z',ink);
        art+=pine(6,62,36,ink);
      } else {
        art+=path('M0 44Q14 46 31 57L47 53 72 42V72H0Z',ink);
        for(let i=0;i<14;i++) art+=pine(5.6*i,i<7?47+i*2:60-(i-7)*2,7+(i*17+n*4)%11,ink);
        if(n===4) {
          art+=path('M10 72Q22 39 8 18L16 29 34 17 17 34Q23 49 17 72',ink);
          for(let i=1;i<28;i++) art+=circle(12+i*13%31,10+i*i%18,2+i%3,i%3?mid:far);
        } else if(n===3||n===7) {
          art+=path('M40 58V37H43L46 16 49 37H52V42H57V58Z M24 58V46L31 34 37 46V58Z',ink);
          art+=rect(45,39,2,5,sun);
        } else art+=pine(10,59,n===0?40:31,ink)+pine(63,61,n===1?48:32,ink);
      }
      if(n!==6) art+=path('M19 14q4 -1 6 1 3 -4 8 -3 -5 1 -8 5Z M29 21q3 -1 5 0 2 -3 6 -2 -4 1 -6 4Z',ink);
      art+='<pattern id="'+key+'" patternUnits="userSpaceOnUse" width="3" height="3"><path d="M0 0H3" stroke="#fff" opacity=".16"/></pattern>'+rect(0,0,72,72,'url(#'+key+')');
    }
    return '<svg aria-hidden="true" viewBox="0 0 72 72" class="cover">'+art+'</svg>';
  }
  const shapes={
    search:'<circle cx="10.6" cy="10.6" r="6.9"/><path d="m16 16 5 5"/>',
    upload:'<path d="M12 15V3m-5 5 5-5 5 5M4 14v5a2 2 0 002 2h12a2 2 0 002-2v-5"/>',
    sliders:'<path d="M4 7h6m4 0h6M4 17h2m4 0h10"/><circle cx="12" cy="7" r="2.3"/><circle cx="8" cy="17" r="2.3"/>',
    print:'<path d="M6 9V3h12v6m0 9h3v-7a2 2 0 00-2-2H5a2 2 0 00-2 2v7h3m0-4h12v7H6zM17.5 11.5h.5"/>',
    export:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 002 2h12a2 2 0 002-2v-4"/>',
    minus:'<path d="M5 12h14"/>',plus:'<path d="M5 12h14m-7-7v14"/>',
    down:'<path d="m6 9 6 6 6-6"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.3"/>',
    previous:'<path d="M5 5v14" stroke-width="2.7"/><path fill="currentColor" d="M19 5 8.5 12 19 19Z"/>',
    next:'<path d="M19 5v14" stroke-width="2.7"/><path fill="currentColor" d="M5 5 15.5 12 5 19Z"/>',
    play:'<path fill="currentColor" d="M7 4.5a.7.7 0 011-.6l12 7.5a.7.7 0 010 1.2L8 20a.7.7 0 01-1-.6Z"/>',
    pause:'<path fill="currentColor" d="M6 5h3.5v14H6zm8.5 0H18v14h-3.5z"/>',
    volume:'<path d="M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8m3-11q7 7 0 14"/>',
    muted:'<path d="M3 9h4l5-4v14l-5-4H3zM16 9l6 6m-6 0 6-6"/>',
    close:'<path d="m6 6 12 12m0-12L6 18"/>',library:'<path d="M4 4v16M9 4v16m5-15 6 14"/>',
    wave:'<path stroke-width="2.3" d="M4 10v5m5-10v14m6-12v10m5-8v6"/>',
    menu:'<path d="M3 6h18M3 12h18M3 18h18"/>',
    tune:'<path d="M7 3v7a5 5 0 0010 0V3m-5 12v6M6 3h2m8 0h2"/>',
    note:'<path d="M9 17V6l11-2v11M9 10l11-2"/><ellipse cx="6" cy="17" rx="3" ry="2.5"/><ellipse cx="17" cy="15" rx="3" ry="2.5"/>'
  };
  function icon(name) {
    return '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8">'+shapes[name]+'</svg>';
  }
  window.Art={cover,icon};
})();
