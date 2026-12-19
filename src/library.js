(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const scores=new Map(SCORES.map(s=>[s.id,s]));
  const index=window.ORGANIZATION;
  const paths=new Map(), memberships=new Map(), folders=$('folders');
  for(const f of index?.folders||[]){
    const path=f.parent?paths.get(f.parent)+' / '+f.name:f.name;
    paths.set(f.id,path);
    folders.add(new Option(path,f.id));
    for(const id of f.tracks){
      if(!memberships.has(id))memberships.set(id,[]);
      memberships.get(id).push(path);
    }
  }
  if(index)folders.add(new Option('未分类','uncategorized'));
  else folders.hidden=true;
  const works=CATALOG.filter(e=>scores.has(e.id)&&!index?.edits[e.id]?.hidden).map(entry=>{
    const s={...scores.get(entry.id),catalog:entry};
    if(!index)return s;
    const edit=index.edits[entry.id]||{};
    s.categories=memberships.get(s.id)||['未分类'];
    if(edit.author)s[s.singer?'singer':'composer']=edit.author;
    if(edit.title)s.title=edit.title;
    if(edit.tags)s.tags=edit.tags;
    if(edit.description)s.description=edit.description;
    return s;
  });
  function ordered(list){
    if(!folders.value)return list;
    if(folders.value==='uncategorized')return list.filter(s=>!memberships.has(s.id));
    const byId=new Map(list.map(s=>[s.id,s]));
    return index.folders.find(f=>f.id===folders.value).tracks.map(id=>byId.get(id)).filter(Boolean);
  }
  const waiting=REQUESTS.filter(r=>!scores.has(r.id));
  const keys={category:'分类',tags:'风格',singer:'歌手 / 原声作者',composer:'作曲家',period:'音乐时期',instruments:'原始乐器',
    skills:'技巧',completeness:'完整性',name:'难度',status:'审核状态'};
  const values=(s,key)=>key==='category'&&s.categories?s.categories:
    [key==='tags'&&s.tags?s.tags:(s.catalog?.[key]??s[key])].flat();
  const fields=Object.keys(keys).filter(k=>!['name','status'].includes(k));
  const colors={'圣诞音乐':'spring','华语流行':'moonlight','巴赫':'chaconne','贝多芬':'elise','门德尔松':'spring','小提琴练习曲':'wtc',
    '小提琴经典作品':'cello','肖邦':'moonlight','莫扎特':'czardas','其他古典作品':'caprice','原创基本功练习':'scale'};
  const cover=s=>Art.cover(s.ballad?'moonlight':colors[s.catalog?.category]||s.id);

  function createFilters(searchMatch,render) {
    let applied={},draft={};
    const selected=(k,v,filters)=>!filters[k]?.length||filters[k].includes(v);
    function versions(s,filters=applied){
      if(!s.catalog) return [];
      return s.catalog.versions.filter(v=>selected('name',v.level===0?'入门':v.name,filters)&&selected('status',v.status,filters)
        &&(!filters.limit||v.maxFret!=null&&v.maxFret<=filters.limit));
    }
    function match(s,filters=applied) {
      if(!fields.every(k=>!filters[k]?.length||values(s,k).some(v=>selected(k,v,filters))))return false;
      return s.catalog?versions(s,filters).length>0:!filters.limit&&!filters.status?.length;
    }
    folders.onchange=()=>{render();$('tracks').scrollTop=0;};
    const pending=(filters=applied)=>folders.value?[]:waiting.filter(s=>!works.some(w=>w.id===s.id)&&searchMatch(s)&&match(s,filters));
    function update(){
      for(const b of $('filterFields').querySelectorAll('button'))
        b.setAttribute('aria-pressed',String(Boolean(draft[b.dataset.key]?.includes(b.value))));
      $('fretLimit').value=draft.limit||'';
      const n=pending(draft).length;
      $('filterApply').textContent='查看 '+ordered(works).filter(s=>searchMatch(s)&&match(s,draft)).length+' 首'+(n?' · 待补 '+n:'');
    }
    for(const [key,title] of Object.entries(keys)){
      const section=document.createElement('fieldset');
      const label=document.createElement('legend');
      label.textContent=title;section.append(label);
      const tags=key==='name'?Arrangement.levels.map((l,i)=>i?l.name:'入门'):key==='status'?['自动通过','待审核']:
        [...new Set([...works,...waiting].flatMap(s=>values(s,key)).filter(Boolean))];
      for(const tag of tags) {
        const b=document.createElement('button');
        b.type='button';b.dataset.key=key;b.value=tag;b.textContent=tag;
        b.onclick=()=>{
          const list=draft[key]||[];
          draft[key]=list.includes(tag)?list.filter(t=>t!==tag):[...list,tag];
          update();
        };
        section.append(b);
      }
      $('filterFields').append(section);
    }
    const limit=document.createElement('label');
    limit.className='field';
    limit.innerHTML='最高品位<select id="fretLimit"><option value="">不限</option></select>';
    $('filterFields').append(limit);
    for(let n=0;n<=15;n++) $('fretLimit').add(new Option('不超过 '+n+' 品',n));
    $('fretLimit').onchange=e=>{draft.limit=e.target.value;update();};
    $('filterOpen').onclick=()=>{
      draft={...applied}; update(); $('filters').showModal(); $('filters').scrollTop=0;
    };
    $('filterClear').onclick=()=>{draft={};update();};
    $('filterApply').onclick=()=>{
      applied=draft;
      const total=Object.entries(applied).reduce((n,[k,v])=>n+(k==='limit'?Number(!!v):v.length),0);
      $('filterOpen').innerHTML=Art.icon('sliders')+'筛选'+(total?' ('+total+')':'');
      $('filterOpen').classList.toggle('filtered',!!total);
      $('filters').close(); render(); $('tracks').scrollTop=0;
    };
    return {match,versions,pending};
  }
  window.Library={works,cover,createFilters,ordered};
})();

