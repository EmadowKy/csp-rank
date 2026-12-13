'use strict';
const $ = id => document.getElementById(id);
const all = q => [...document.querySelectorAll(q)];
const icons = {
  people:'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2 M12 7a3.7 3.7 0 1 1-7.4 0 3.7 3.7 0 0 1 7.4 0 M16 4a3.7 3.7 0 0 1 0 7 M17 14a5 5 0 0 1 5 5v2',
  filter:'M3 6h4m4 0h10M3 18h10m4 0h4M11 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0M17 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  star:'m12 2 3.06 6.34 6.94 1-5 4.9 1.18 6.95-6.18-3.3-6.18 3.3L7 14.24l-5-4.9 6.94-1z',
  school:'m2 8 10-5 10 5v1H2z M5 12v6m5-6v6m4-6v6m5-6v6M2 21h20',
  refresh:'M20 10a8 8 0 1 0-1.3 7M20 4v6h-6',
  reset:'M4 10a8 8 0 1 1 1.3 7M4 4v6h6',
  export:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  search:'M17.5 10.5a7 7 0 1 1-14 0 7 7 0 0 1 14 0M16 16l5 5',
  x:'M6 6l12 12M6 18 18 6',down:'m6 9 6 6 6-6', left:'m15 6-6 6 6 6',right:'m9 6 6 6-6 6',
  info:'M21 12A9 9 0 1 1 3 12a9 9 0 0 1 18 0M12 11v5m0-9v.5',
  sort:'m8 9 4-4 4 4m-8 6 4 4 4-4',asc:'M12 20V4m-6 6 6-6 6 6',desc:'M12 4v16m-6-6 6 6 6-6',
  tick:'m4 12 5 5L20 6'
};
const icon = key => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[key]}"/></svg>`;
all('[data-i]').forEach(el => el.outerHTML=icon(el.dataset.i));
const escapeHTML = s => String(s).replace(/[&<>"']/g,v=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[v]));
const fmt = n => n.toLocaleString('zh-CN');
const mean = rs => rs.reduce((s,r)=>s+r.total,0)/rs.length;
const read = (k,d) => {try{return JSON.parse(localStorage.getItem('csp44.'+k))??d}catch{return d}};
const save = (k,v) => {try{localStorage.setItem('csp44.'+k,JSON.stringify(v))}catch{}};
const star = new Set(read('stars',[])), schools = new Set();
let recent=read('recent',[]), tab='person', solved=-1, page=1, data=[], schoolList=[], results=[], updated=0;
let sort='total', dir=-1, busy=false, options=[], focusIndex=-1;
const normalize = s=>s.normalize("NFKC").toLowerCase().replace(/\s/g,'');
const aliases = {'南京航空航天大学':'南航 nuaa','清华大学':'thu','北京大学':'北大 pku','南京大学':'南大 nju','南京理工大学':'南理工 njust','东南大学':'东大 seu','西安电子科技大学':'西电 xdu','浙江大学':'浙大 zju','华中科技大学':'华科 hust','中国科学技术大学':'中科大 ustc','上海交通大学':'上交 sjtu','北京航空航天大学':'北航 buaa','哈尔滨工业大学':'哈工大 hit','电子科技大学':'成电 uestc'};
const schoolKey=s=>normalize(s+' '+(aliases[s]||''));
const problemKeys = ['T1','T2','T3','T4','T5'];
const personCols = [['rank','全榜排名'],['name','姓名'],['school','学校 / 单位'],['local','校内排名'],['total','总分'],...problemKeys.map(p=>[p,p]),['star','关注']];
const groupCols = [['rank','排名'],['school','学校 / 单位'],['count','人数'],['best','最高分'],['avg','平均分'],['median','中位数'],['s200','≥200 分'],['s300','≥300 分']];
const cols=()=>tab==='school'?groupCols:personCols;
$('problems').innerHTML=problemKeys.map(p=>`<div class="problem"><label for="${p}">${p}</label><select id="${p}"><option value="">不限</option><option value="full">满分</option><option value="part">部分得分</option><option value="got">有得分</option><option value="zero">零分</option><option value="none">无成绩</option><option value="range">指定分数范围</option></select><div class="pair" hidden><input aria-label="${p} 下限" type="number" min="0" max="100" placeholder="0"><span>至</span><input aria-label="${p} 上限" type="number" min="0" max="100" placeholder="100"></div></div>`).join('');
function receive(d){
  if(updated===d.time)return;
  updated=d.time;
  const counts=new Map();
  data=d.rows.map(([id,name,school,total,...scores],i)=>{
    const local=(counts.get(school)||0)+1;
    counts.set(school, local);
    const r={id,name,school,total,rank:i+1,local,solved:scores.filter(s=>s===100).length,key:normalize(name)+' '+schoolKey(school)};
    problemKeys.forEach((p,j)=>r[p]=scores[j]);
    return r;
  });
  schoolList=[...counts.entries()].sort((a,b)=>b[1]-a[1]);
  compareVP();
  if(!$('choices').hidden) showSchools();
  schoolTags();
  display(false);
}
function showStatus(failed=false){
  const dt=new Date(updated*1000), stamp=dt.toLocaleString('zh-CN',{hour12:false});
  $('stamp').textContent=updated?'同步于 '+stamp:'尚未同步';
  $('notice').hidden=!failed;
  $('notice').textContent=updated?'暂时无法更新原榜，正在显示 '+stamp+' 的数据。':'暂时无法连接原榜，请稍后点击刷新。';
  $('status').classList.toggle('warn',failed);
  $('status').textContent=failed?'更新失败':updated?dt.toLocaleTimeString('zh-CN',{hour12:false})+' 已更新':'正在连接';
  if(!updated&&failed)$('empty').textContent='暂无可用数据，请重试刷新。';
}
const source='https://csp.rank.thusaac.com';
// Public access code for the 44th CSP leaderboard.
const publicCode='CSP44-261213';
let lastAttempt=0;
async function getJSON(path){
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),25000);
  try{
    const res=await fetch(source+'/api/'+path,{
      cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',
      redirect:'error',signal:controller.signal
    });
    if(!res.ok)throw new Error('source');
    return await res.json();
  }finally{clearTimeout(timeout)}
}
async function request(){
  const config=await getJSON('config');
  if(!config.title?.includes('44')||config.ranklist?.problems?.length!==5||config.origins?.[0]?.id!==0)
    throw new Error('event');
  const query=new URLSearchParams({size:-1,page:-1,origin:0,password:publicCode});
  const raw=await getJSON('ranklist?'+query);
  if(!raw.data?.length)throw new Error('empty');
  if(!Array.isArray(raw.data)||raw.data.length!==raw.total)throw new Error('partial');
  const encoder=new TextEncoder();
  const rows=await Promise.all(raw.data.map(async item=>{
    const scores=problemKeys.map((_,i)=>item.details?.[i]?.score??null);
    if(!Number.isInteger(item.total_score)||item.total_score<0||item.total_score>500||
       typeof item.username!=='string'||scores.some(v=>v!==null&&(!Number.isInteger(v)||v<0||v>100)))
      throw new Error('partial');
    const digest=await crypto.subtle.digest('SHA-256',encoder.encode('csp44|'+item.username));
    const id=Array.from(new Uint8Array(digest,0,12),n=>n.toString(16).padStart(2,'0')).join('');
    return [id,String(item.realname||'未填写'),String(item.school||'未填写'),item.total_score,...scores];
  }));
  if(new Set(rows.map(r=>r[0])).size!==rows.length)throw new Error('partial');
  return {time:Math.floor(Date.now()/1000),rows};
}
async function sync(force=false){
  if(busy||(!force&&Date.now()-lastAttempt<55000))return;
  lastAttempt=Date.now();
  busy=$('sync').disabled=true;
  $('status').textContent='同步中…';
  if(!updated)$('empty').textContent='正在同步榜单…';
  try{
    receive(await request());
    showStatus();
  }catch(e){
    showStatus(true);
    if(!updated){
      const reason={
        empty:'原榜暂未返回成绩，请稍后刷新或查看原榜是否仍开放。',
        event:'原站当前未提供第 44 次认证榜单。',
        partial:'榜单数据不完整，请稍后刷新。'
      }[e.message];
      if(reason)$('notice').textContent=reason;
    }
  }finally{
    busy=$('sync').disabled=false;
  }
}
$('auto').checked=read('auto',true);
$('auto').onchange=()=>{save('auto',$('auto').checked);if($('auto').checked)sync()};
$('sync').onclick=()=>sync(true);
function tick(){if(!document.hidden&&$('auto').checked)sync()}
setInterval(tick,60000);
document.addEventListener('visibilitychange',tick);
function schoolTags(){
  $('selected').innerHTML=[...schools].map(s=>`<button data-school="${escapeHTML(s)}" title="取消选择">${escapeHTML(s)}${icon('x')}</button>`).join('');
  const shortcuts=recent.filter(s=>!schools.has(s)&&schoolList.some(([n])=>n===s)).slice(0,2);
  $('recent').innerHTML=shortcuts.length?'最近 '+shortcuts.map(s=>`<button data-school="${escapeHTML(s)}">${escapeHTML(s)}</button>`).join(''):'';
}
function choose(s,only=false){
  if(only){schools.clear(); changeTab('person',false)}
  if(schools.has(s))schools.delete(s);
  else{
    schools.add(s);
    recent=[s,...recent.filter(n=>n!==s)].slice(0,6);
    save('recent',recent);
  }
  $('school').value='';
  schoolTags();display();
}
function showSchools(){
  const q=normalize($('school').value);
  options=schoolList.filter(([s])=>schoolKey(s).includes(q)).sort(([a],[b])=>schools.has(b)-schools.has(a));
  focusIndex=-1;
  $('choices').innerHTML=options.map(([s,n],i)=>`<button data-idx="${i}" aria-pressed="${schools.has(s)}"><span>${schools.has(s)?icon('tick'):''}</span>${escapeHTML(s)}<small>${fmt(n)}</small></button>`).join('')||'<p>没有匹配的学校</p>';
  $('choices').hidden=false;
  $('school').setAttribute('aria-expanded','true');
  $('choices').scrollTop=0;
}
function closeSchools(){
  $('choices').hidden=true;
  $('school').value='';
  $('school').setAttribute('aria-expanded','false');
}
$('school').onfocus=$('school').oninput=$('school').onclick=showSchools;
$('drop').onclick=()=>{if($('choices').hidden){$('school').focus();showSchools()}else closeSchools()};
$('choices').onclick=e=>{
  const b=e.target.closest('[data-idx]');
  if(b){choose(options[+b.dataset.idx][0]);$('school').focus();showSchools()}
};
$('school').onkeydown=e=>{
  if(e.key==='Escape'||e.key==='Tab'){closeSchools();return}
  if($('choices').hidden)showSchools();
  if(!options.length)return;
  if(e.key==='Enter'){choose(options[Math.max(0,focusIndex)][0]);closeSchools();$('school').blur()}
  if(['ArrowUp','ArrowDown'].includes(e.key)){
    e.preventDefault();
    focusIndex=Math.min(options.length-1,Math.max(0,focusIndex+(e.key==='ArrowDown'?1:-1)));
    all('#choices button').forEach((b,i)=>b.classList.toggle('focus',i===focusIndex));
    $('choices').children[focusIndex].scrollIntoView({block:'nearest'});
  }
};
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#schoolBox .field, #choices'))closeSchools()});
$('selected').onclick=$('recent').onclick=e=>{const b=e.target.closest('button');if(b)choose(b.dataset.school)};
const bounded=(el,max,def)=>el.value===''?def:Math.max(0,Math.min(max,Math.round(+el.value)));
function setRange(lo,hi,draw=true){
  $('min').value=lo===0?'':lo;$('max').value=hi===500?'':hi;
  if(draw)display();
}
function drawPlot(bins,lo,hi){
  const peak=Math.max(1,...bins);
  $('plot').innerHTML=bins.map((n,i)=>{
    const start=i*20,end=i===24?500:start+19;
    return `<button data-bin="${start}" title="${start}–${end} 分 · ${fmt(n)} 人" class="${start<=hi&&end>=lo?'lit':''}"><span style="height:${n?Math.max(7,Math.sqrt(n/peak)*100):4}%"></span></button>`;
  }).join('');
  $('scoreText').textContent=lo+' – '+hi;
  $('low').value=lo;$('high').value=hi;
  $('low').style.zIndex=lo>450?'2':'1';
  $('track').firstElementChild.style.cssText='left:'+lo/5+'%;right:'+(100-hi/5)+'%';
  all('[data-min]').forEach(b=>b.classList.toggle('on',lo===+b.dataset.min&&hi===500));
}
$('plot').onclick=e=>{const b=e.target.closest('button');if(b){const a=+b.dataset.bin;setRange(a,a===480?500:a+19)}};
$('low').oninput=()=>setRange(Math.min(+$('low').value,+$('high').value),+$('high').value);
$('high').oninput=()=>setRange(+$('low').value,Math.max(+$('low').value,+$('high').value));
for(const id of ['min','max']){
  $(id).oninput=()=>display();
  $(id).onchange=()=>{
    const a=bounded($('min'),500,0), b=bounded($('max'),500,500);
    setRange(id==='min'?a:Math.min(a,b),id==='max'?b:Math.max(a,b));
  };
}
all('[data-min]').forEach(b=>b.onclick=()=>setRange(b.classList.contains('on')?0:+b.dataset.min,500));
$('nonzero').onchange=()=>display();
all('[data-ac]').forEach(b=>b.onclick=()=>{solved=+b.dataset.ac;display()});
$('problems').oninput=e=>{
  if(e.target.tagName==='SELECT')e.target.nextElementSibling.hidden=e.target.value!=='range';
  display();
};
$('problems').onchange=e=>{
  if(e.target.type==='number'&&e.target.value!==''){e.target.value=bounded(e.target,100,0);display()}
};
function problemFilters(){
  return problemKeys.filter(k=>$(k).value).map(k=>{
    const [a,b]=$(k).nextElementSibling.querySelectorAll('input');
    const lo=bounded(a,100,0), hi=bounded(b,100,100), test={
      full:s=>s===100,part:s=>s>0&&s<100,got:s=>s>0,zero:s=>s===0,none:s=>s===null,
      range:s=>s!==null&&s>=lo&&s<=hi
    }[$(k).value];
    return r=>test(r[k]);
  });
}

function group(rs){
  const map=new Map();
  for(const r of rs){
    if(!map.has(r.school))map.set(r.school,[]);
    map.get(r.school).push(r);
  }
  const groups=[...map].map(([school,arr])=>{
    const n=arr.length;
    return {school,count:n,best:arr[0].total,avg:mean(arr),
      median:(arr[Math.floor((n-1)/2)].total+arr[Math.floor(n/2)].total)/2,
      s200:arr.filter(x=>x.total>=200).length,s300:arr.filter(x=>x.total>=300).length};
  });
  groups.sort((a,b)=>b.best-a.best||b.avg-a.avg||b.count-a.count);
  groups.forEach((g,i)=>g.rank=i+1);
  return groups;
}
const collator=new Intl.Collator('zh-CN');
function compare(a,b){
  const x=a[sort],y=b[sort];
  if(x===y)return a.rank-b.rank;
  if(x===null||y===null)return x===null?1:-1;
  return dir*(typeof x==='string'?collator.compare(x,y):x-y);
}
function display(reset=true){
  const lo=bounded($('min'),500,0),hi=bounded($('max'),500,500);
  const nz=$('nonzero').checked,tests=problemFilters();
  const qs=$('q').value.trim().split(/[,，、;；]+/).map(q=>q.trim().split(/\s+/).filter(Boolean).map(normalize)).filter(q=>q.length);
  const bins=Array(25).fill(0);
  const rs=data.filter(r=>{
    if((schools.size&&!schools.has(r.school))||(tab==='star'&&!star.has(r.id))||
       (solved!==-1&&r.solved!==solved)||!tests.every(fn=>fn(r))||
       (qs.length&&!qs.some(parts=>parts.every(q=>r.key.includes(q)))))return false;
    bins[Math.min(24,Math.floor(r.total/20))]++;
    return r.total>=lo&&r.total<=hi&&(!nz||r.total>0);
  });
  drawPlot(bins,lo,hi);
  all('[data-ac]').forEach(b=>b.classList.toggle('on',+b.dataset.ac===solved));
  $('pCount').textContent=tests.length||'';
  const nFilters=schools.size+tests.length+Number(nz)+Number(solved!==-1)+Number(lo!==0||hi!==500);
  $('active').textContent=nFilters?'('+nFilters+')':'';
  $('apply').textContent='查看 '+fmt(rs.length)+' 人';
  $('starCount').textContent=star.size||'';
  $('legend').hidden=tab==='school';
  const nSchools=new Set(rs.map(r=>r.school)).size;
  $('summary').innerHTML=`<span>共 <b>${fmt(rs.length)}</b> 人</span><span><b>${fmt(nSchools)}</b> 所学校</span><span>最高分 <b>${rs[0]?.total??'—'}</b></span><span>平均分 <b>${rs.length?mean(rs).toFixed(1):'—'}</b></span>`;
  results=tab==='school'?group(rs):rs;
  results.sort(compare);
  $('download').disabled=!results.length;
  if(reset)page=1;
  render(reset);
}
function cell(r,k){
  const v=r[k];
  switch(k){
    case 'star':return `<button class="follow" data-id="${r.id}" aria-pressed="${star.has(r.id)}" title="${star.has(r.id)?'取消关注':'关注'}${escapeHTML(r.name)}">${icon('star')}</button>`;
    case 'rank':return v>3?fmt(v):`<span class="medal m${v}">${v}</span>`;
    case 'school':return `<button class="schoolLink" data-only="${escapeHTML(v)}" title="只看${escapeHTML(v)}">${escapeHTML(v)}</button>`;
    case 'name':return escapeHTML(v);
    case 'avg':return v.toFixed(1);
    default:
      if(!problemKeys.includes(k))return fmt(v);
      return v===null?'<span class="missing">—</span>':`<span class="score ${v===100?'full':v===0?'zero':'part'}">${v}</span>`;
  }
}
function render(top=true){
  const limit=+$('limit').value, pages=Math.max(1,Math.ceil(results.length/limit));
  page=Math.min(pages,Math.max(1,page));
  const columns=cols();
  $('scroll').classList.toggle('people',tab!=='school');
  $('sortBy').innerHTML=columns.filter(([k])=>k!=='star').map(([k,label])=>`<option value="${k}">${label}</option>`).join('');
  $('sortBy').value=sort;
  $('reverse').innerHTML=icon(dir===1?'asc':'desc')+(dir===1?'升序':'降序');
  $('head').innerHTML='<tr>'+columns.map(([k,label])=>`<th class="c-${k}" aria-sort="${sort===k?dir===1?'ascending':'descending':'none'}">${k==='star'?label:`<button data-sort="${k}">${label}${icon(k===sort?(dir===1?'asc':'desc'):'sort')}</button>`}</th>`).join('')+'</tr>';
  $('rows').innerHTML=results.slice((page-1)*limit,page*limit).map(r=>'<tr>'+columns.map(([k])=>`<td class="c-${k}">${cell(r,k)}</td>`).join('')+'</tr>').join('');
  $('empty').hidden=!!results.length;
  if(!results.length&&updated){
    $('empty').innerHTML=tab==='star'&&!star.size?icon('star')+'<p>点击选手右侧的星标，就能在这里查看成绩。</p><button class="outline" id="back">去个人榜</button>':'<p>没有符合条件的记录</p><button class="outline" id="clear">清空筛选</button>';
    if($('clear'))$('clear').onclick=resetAll;
    if($('back'))$('back').onclick=()=>changeTab('person');
  }
  let nums=[];
  for(let i=1;i<=pages;i++){
    if(i===1||i===pages||Math.abs(i-page)<=1||i<=3&&page===1||i>=pages-2&&page===pages){
      if(nums.length&&i-nums.at(-1)>1)nums.push('…');
      nums.push(i);
    }
  }
  $('pager').innerHTML=`<button aria-label="上一页" data-page="${page-1}" ${page===1?'disabled':''}>${icon('left')}</button>`+
    nums.map(n=>n==='…'?'<span>…</span>':`<button class="${n===page?'on':''}" data-page="${n}">${n}</button>`).join('')+
    `<button aria-label="下一页" data-page="${page+1}" ${page===pages?'disabled':''}>${icon('right')}</button>`;
  $('goto').max=pages;
  if(document.activeElement!==$('goto'))$('goto').value=page;
  if(top)$('scroll').scrollTop=0;
}
function changeTab(key,redraw=true){
  tab=key;sort=key==='school'?'rank':'total';dir=key==='school'?1:-1;
  all('[data-tab]').forEach(b=>b.classList.toggle('current',b.dataset.tab===key));
  $('scroll').scrollLeft=0;
  if(redraw)display();
}
all('[data-tab]').forEach(b=>b.onclick=()=>changeTab(b.dataset.tab));
function selectSort(k){
  if(!k)return;
  dir=k===sort?-dir:['rank','name','school','local'].includes(k)?1:-1;
  sort=k;display();
}
$('head').onclick=e=>selectSort(e.target.closest('[data-sort]')?.dataset.sort);
$('sortBy').onchange=()=>selectSort($('sortBy').value);
$('reverse').onclick=()=>selectSort(sort);
$('rows').onclick=e=>{
  const b=e.target.closest('button');
  if(!b)return;
  if(b.dataset.only){choose(b.dataset.only,true);return}
  const id=b.dataset.id;
  if(star.has(id))star.delete(id);else star.add(id);
  save('stars',[...star]);display(false);
};
$('pager').onclick=e=>{
  const b=e.target.closest('button');if(b&&!b.disabled){page=+b.dataset.page;render()}
};
$('limit').value=read('limit','20');
$('limit').onchange=()=>{page=1;save('limit',$('limit').value);render()};
$('goto').onchange=()=>{page=bounded($('goto'),+$('goto').max,page)||1;$('goto').value=page;render()};
$('goto').onkeydown=e=>{if(e.key==='Enter')$('goto').blur()};
$('q').oninput=()=>display();
document.addEventListener('keydown',e=>{
  if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.target.matches('input,select')&&!$('about').open){
    e.preventDefault();$('q').focus();$('q').select();
  }
});
function resetAll(){
  $('q').value='';schools.clear();solved=-1;$('nonzero').checked=false;setRange(0,500,false);
  for(const k of problemKeys){
    $(k).value='';$(k).nextElementSibling.hidden=true;
  }
  all('#problems input').forEach(el=>el.value='');
  closeSchools();schoolTags();display();
}
$('reset').onclick=resetAll;
$('showFilter').onclick=()=>document.body.classList.toggle('filters');
$('apply').onclick=()=>document.body.classList.remove('filters');
$('help').onclick=()=>$('about').showModal();$('close').onclick=()=>$('about').close();
function csvCell(value){
  let s=String(value??'');
  if(/^[\s]*[=+@-]/.test(s))s="'"+s;
  return '"'+s.replaceAll('"','""')+'"';
}
$('download').onclick=()=>{
  const columns=cols().filter(([k])=>k!=='star');
  const csv=[columns.map(([,label])=>label).join(','),...results.map(r=>columns.map(([k])=>csvCell(k==='avg'?r.avg.toFixed(1):r[k])).join(','))];
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['\uFEFF'+csv.join('\r\n')],{type:'text/csv;charset=utf-8;'}));
  a.download='CSP44-'+({person:'个人榜',school:'学校榜',star:'我的关注'})[tab]+'-'+updated+'.csv';
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
};
function compareVP(){
  const id=new URLSearchParams(location.search).get('vp');
  if(!id||!/^\d+$/.test(id))return;
  const s=read('vp.s'+id,null);
  if(!s||!Array.isArray(s.best))return;
  const total=s.best.reduce((a,b)=>a+(Number(b)||0),0);
  const position=rows=>fmt(1+rows.filter(r=>r.total>total).length);
  const same=data.filter(r=>r.school===s.school);
  const box=$('comparison');
  box.hidden=false;
  box.innerHTML='<strong>VP · '+escapeHTML(s.name)+'　'+total+' / 500</strong>'+
    (data.length?'<span>模拟全榜第 <b>'+position(data)+'</b> 名</span>'+
    (s.school?same.length?'<span>'+escapeHTML(s.school)+' 第 <b>'+position(same)+'</b> 名</span>':'<span>未匹配到该校</span>':'')+
    '<small>同分并列，仅与原榜比较</small>':'<small>等待原榜数据后计算模拟名次</small>')+
    '<a href="./vp.html">返回 VP ↗</a>';
}
window.addEventListener('storage',compareVP);
display();
compareVP();
sync();
