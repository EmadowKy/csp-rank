'use strict';
// Keep snapshots separate from the small session object used by the ranking page.
const submissions=(()=>{
 const transient=new Map(),fallbackKey=prefix+'submission.';
 let database;
 function open(){
   if(!database)database=new Promise((resolve,reject)=>{
     const req=indexedDB.open('csp44-vp-submissions',1);
     req.onupgradeneeded=()=>req.result.createObjectStore('runs',{keyPath:'id'});
     req.onsuccess=()=>resolve(req.result);
     req.onerror=req.onblocked=()=>reject(new Error('无法打开提交记录'));
   });
   return database;
 }
 async function store(row){
   const db=await open();
   return new Promise((resolve,reject)=>{
     const tx=db.transaction('runs',row?'readwrite':'readonly');
     const table=tx.objectStore('runs');
     const req=row?table.put(row):table.getAll();
     tx.oncomplete=()=>resolve(req.result);
     tx.onabort=()=>reject(tx.error);
   });
 }
 function warn(text){
   $('warning').hidden=false;
   $('warning').textContent=text;
 }
 async function write(row){
   const k=fallbackKey+row.id;
   try{
     await store(row);
     transient.delete(row.id);
     try{localStorage.removeItem(k)}catch{}
   }catch{
     try{localStorage.setItem(k,JSON.stringify(row))}
     catch{
       transient.set(row.id,row);
       warn('浏览器存储不可用或已满，本次记录仅在当前页面保留。请在提交记录中下载代码。');
     }
   }
 }
 async function all(){
   const records=new Map();
   const add=r=>records.set(r.id,r);
   try{(await store()).forEach(add)}
   catch{warn('无法读取本机提交数据库，当前只显示可用的记录。')}
   try{
     for(const key of Object.keys(localStorage)){
       if(key.startsWith(fallbackKey))add(JSON.parse(localStorage.getItem(key)));
       if(!key.startsWith(prefix+'s')||!/^s\d+$/.test(key.slice(prefix.length)))continue;
       const s=JSON.parse(localStorage.getItem(key));
       (s.log||[]).forEach((x,n)=>add({...x,id:'old-'+s.id+'-'+n,session:s.id,factor:s.factor,name:s.name,legacy:true}));
     }
   }catch{warn('部分浏览器记录无法读取。')}
   transient.forEach(add);
   if(active?.entry)add(active.entry);
   return Array.from(records.values()).sort((a,b)=>b.at-a.at);
 }
 function begin(job,sample,only){
   job.entry={id:crypto.randomUUID(),session:state.id,name:state.name,factor:state.factor,stack:job.stack,idx:job.idx,
     at:job.at,code:job.code,sample,only,pending:true};
   return write(job.entry);
 }
 async function finish(job,result){
   const row=job.entry;
   Object.assign(row,result,{pending:false,ended:Date.now()});
   await write(row);
 }
 function status(r){
   if(r.pending)return active?.entry?.id===r.id?'运行中':'已中断';
   if(r.failure)return r.cancelled?'已取消':'评测异常';
   if(r.ce)return 'CE · 编译失败';
   if(r.sample)return `${r.passed} / ${r.cases.length} 通过`;
   return r.score+' 分';
 }
 function kind(r){return r.sample?(r.only==null?'全部样例':'样例 '+(r.only+1)):'提交评测'}
 function cases(r){
   if(!r.cases?.length)return '';
   return '<div class="pointGrid">'+r.cases.map(c=>`<div class="point"><span>${r.sample?'样例 ':c.group?'组 '+c.group+' · #':'#'}${c.at}</span><b class="${c.v==='AC'?'good':c.v==='跳过'?'hint':'error'}">${c.v}</b><small>${c.ms==null?'—':c.ms+' ms'}</small></div>`).join('')+'</div>';
 }
 function detail(row,back){
   const r=row;
   const title='T'+(r.idx+1)+' · '+tasks[r.idx].title;
   const restore=!!r.code&&state&&idx===r.idx&&!readonly&&!active;
   const evaluation=r.failure?`<pre class="error">${esc(r.failure)}</pre>`:r.ce||r.rows?report(r,true):'';
   modal('提交详情',`<div class="recordHead"><button class="plain" id="recordsBack">← 返回列表</button><span>${title}</span><b>${status(r)}</b></div>
     <div class="hint recordMeta">${date(r.at)} · ${kind(r)} · C++17${r.stack?" · 数据栈 "+r.stack+" MiB":""} · 时限 × ${r.factor}${r.sample?' · 不计分':''}</div>
     ${evaluation}
     ${r.cases?.length&&(r.sample||r.idx<3||!r.rows)?`<details class="pointDetail" ${r.sample?'open':''}><summary>逐点结果 · ${r.cases.length} ${r.sample?'组样例':'个测试点'}</summary>${cases(r)}</details>`:''}
     <div class="codeActions"><b>当时的代码</b><span class="stretch"></span>${r.code?`<button id="copySaved">复制代码</button><button id="downloadSaved">下载 .cpp</button>${restore?'<button class="outline" id="loadSaved">恢复到编辑器</button>':''}`:''}</div>
     ${r.code?'<pre id="pastCode"></pre>':'<p>旧记录中未保留源码，仅能查看已有的评测结果。</p>'}`,true);
   $('recordsBack').onclick=back;
   if(!r.code)return;
   $('pastCode').textContent=r.code;
   $('copySaved').onclick=()=>copyText($('copySaved'),r.code);
   $('downloadSaved').onclick=()=>{
     const link=document.createElement('a');
     link.href=URL.createObjectURL(new Blob([r.code],{type:'text/plain;charset=utf-8'}));
     link.download=tasks[r.idx].id+'-'+r.at+'.cpp';
     link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
   };
   if(restore)$('loadSaved').onclick=()=>{
     if(readonly||active||idx!==r.idx)return;
     if(draft!==r.code&&!confirm('用此版本替换当前题的草稿？已有的提交记录会保留。'))return;
     tick();
     if(!readonly&&save('draft.'+key(),r.code)){
       mount(r.code);$('saved').textContent='已恢复';$('modal').close();editor.focus();
     }
   };
 }
 async function show(here){
   const filter={session:here?String(state.id):'',task:here?String(idx):'',type:'',text:''};
   modal('提交记录','<p>正在读取本机记录…</p>',true);
   const content=$('content'),marker=content.firstChild;
   const records=await all();
   if(!marker.isConnected)return;
   function list(scroll=0){
     const sessions=new Map(records.map(r=>[r.session,r.name]));
     if(state)sessions.set(state.id,state.name);
     modal('提交记录',`<div class="filters">
       <select id="runSession" aria-label="场次"><option value="">全部场次</option>${[...sessions].sort((a,b)=>b[0]-a[0]).map(([id,name])=>`<option value="${Number(id)}">${state?.id===id?'本场 · ':''}${date(id)} · ${esc(name)}</option>`).join('')}</select>
       <select id="runTask" aria-label="题目"><option value="">全部题目</option>${tasks.map((t,i)=>`<option value="${i}">T${i+1} ${t.title}</option>`).join('')}</select>
       <select id="runType" aria-label="运行类型"><option value="">全部类型</option><option value="submit">提交评测</option><option value="sample">运行样例</option></select>
       <input id="runSearch" type="search" placeholder="搜索代码片段" aria-label="搜索代码片段">
     </div><div class="recordBar"><span id="runCount"></span><button class="plain" id="runReset">显示全部</button></div>
     <div id="runList"></div>`,true);
     function render(){
       const text=filter.text.trim().toLowerCase();
       const matches=records.filter(r=>(!filter.session||String(r.session)===filter.session)&&
         (!filter.task||String(r.idx)===filter.task)&&(!filter.type||filter.type===(r.sample?'sample':'submit'))&&
         (!text||r.code?.toLowerCase().includes(text)));
       $('runCount').textContent='共 '+matches.length+' 条 · 保存在当前浏览器';
       $('runList').innerHTML=matches.map((r,j)=>`<button class="runRow" data-show="${j}">
         <span><strong>T${r.idx+1} · ${tasks[r.idx].title}</strong><small>${date(r.at)}</small></span>
         <span>${kind(r)}<small>${r.code?r.code.split('\n').length+' 行':'无源码'}</small></span>
         <b class="${r.score===100||r.sample&&r.passed>0&&r.passed===r.cases?.length?'good':r.ce||r.failure?'error':''}">${status(r)}</b>
         <span class="viewRun">详情 ›</span></button>`).join('')||'<p class="emptyRuns">没有符合条件的记录。运行样例或提交评测后，代码会保存在这里。</p>';
       $('runList').onclick=e=>{
         const b=e.target.closest('[data-show]');
         if(!b)return;
         const top=content.scrollTop;
         detail(matches[b.dataset.show],()=>list(top));
       };
     }
     for(const [id,key] of [['runSession','session'],['runTask','task'],['runType','type'],['runSearch','text']]){
       const el=$(id);el.value=filter[key];el.oninput=()=>{filter[key]=el.value;render()};
     }
     $('runReset').onclick=()=>{for(const k in filter)filter[k]='';list()};
     render();content.scrollTop=scroll;
     $('runList').addEventListener('runsChanged',render);
   }
   list();
 }
 return {begin,finish,show};
})();
$('log').onclick=()=>submissions.show(true);
$('allRuns').onclick=()=>submissions.show(false);
