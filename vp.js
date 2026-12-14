'use strict';
const $=id=>document.getElementById(id);
const ids=['sample','submit','upload'];
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const prefix='csp44.vp.';
const initial='#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    \n    return 0;\n}\n';
const date=t=>new Date(t).toLocaleString('zh-CN',{hour12:false});
const get=(k,d)=>{try{return JSON.parse(localStorage.getItem(prefix+k))??d}catch{return d}};
function save(k,v){
 try{localStorage.setItem(prefix+k,JSON.stringify(v));return true}
 catch{$('saved').textContent='未保存';$('warning').hidden=false;$('warning').textContent='浏览器存储不可用或已满。请先复制代码备份。';return false}
}
let state=null,idx=0,editor,active=null,cache=null,outputs=[],readonly=false,draft='';
const base=new URL('./',location.href).href;
const files=[
 ['judge.js',6797,'165786f32ac088ccefd184823e754c3786f52f8af112efdafe01be99d6c5153d'],
 ['llvm/host.js',713276,'dc5f775c723c9a77ddaa726587927aba7ddeba08ab981422b0ba4181374972d5'],
 ['llvm/runtime-manifest.v1.json',876,'1420808d0391ff2d8a2fdf2a9f6bbce8f728e06b1ed1651029ed80b226101444'],
 ['llvm/bin/clang.wasm.gz',15721977,'b1174438d9a67b7ff11e623541b9a0572c024a9e798084b9b021dd9da2da0874'],
 ['llvm/bin/lld.wasm.gz',7837837,'f842a9b5df3c6d326f0260bfd313c11c2e22bc8b8ae0387deede9a4af55779cd'],
 ['llvm/bin/memfs.wasm.gz',38702,'cbca9e27ceafbca840603a39fc71e4f83bfb085237c8eab84fd0401ac76806c7'],
 ['llvm/bin/sysroot.tar.gz',5401380,'195e8083bace1baf86014f134a210db354cd77825988eaac7d262161cf496c4f']
];
const assets={},loaded={},totalSize=files.reduce((s,f)=>s+f[1],0);
let compiler=null,engineURL='',prepared=false,preparing=false;
function showSetup(phase,title,note,size='',percent=null){
 const panel=$('setup');
 panel.dataset.phase=phase;
 panel.hidden=!!state&&(readonly||phase==='ok');
 $('setupTitle').textContent=title;$('setupNote').textContent=note;
 $('setupSize').textContent=size;
 $('setupBar').hidden=phase!=='loading';
 if(percent==null)$('setupBar').removeAttribute('value');
 else $('setupBar').value=percent;
 $('retry').hidden=phase!=='fail';
 $('start').disabled=!prepared;
 if(state)nav();
}
function progress(){
 const n=Object.values(loaded).reduce((s,v)=>s+v,0);
 $('setupBar').value=Math.min(100,100*n/totalSize);
 $('setupSize').textContent=(n/1e6).toFixed(1)+' / '+(totalSize/1e6).toFixed(1)+' MB';
}
async function verified(response,path,digest,update){
 if(!response?.ok)return null;
 const chunks=[],reader=response.body.getReader();
 let n=0;
 for(;;){
   const {value,done}=await reader.read();
   if(done)break;
   chunks.push(value);n+=value.length;
   if(update){loaded[path]=n;progress()}
 }
 let blob=new Blob(chunks);
 if(!path.endsWith('.gz'))blob=new Blob([(await blob.text()).replace(/\r\n/g,'\n')]);
 const sum=new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()));
 return Array.from(sum,b=>b.toString(16).padStart(2,'0')).join('')===digest?blob:null;
}
async function obtain([path,bytes,digest],store,signal){
 const url=new URL(path,base);
 url.searchParams.set('v',digest.slice(0,12));
 let blob=assets[path];
 if(!blob&&store){
   try{blob=await verified(await store.match(url),path,digest,false)}catch{}
 }
 if(!blob){
   const response=await fetch(url,{signal,cache:'reload'});
   blob=await verified(response,path,digest,true);
   if(!blob)throw Error('编译器文件下载或校验失败，请检查网络。');
   if(store)try{await store.put(url,new Response(blob))}catch{}
 }
 assets[path]=blob;loaded[path]=bytes;progress();
}
function releaseCompiler(){
 compiler?.terminate();compiler=null;prepared=false;
}
async function setup(){
 if(preparing||prepared)return;
 preparing=true;
 for(const [path,bytes] of files)loaded[path]=assets[path]?bytes:0;
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),480000);
 const note=state?'正在恢复编译器，可继续编辑。原场次仍在计时。':'首次准备约需下载 29 MB，暂不计时。';
 showSetup('loading','正在准备 C++17 编译器',note);
 try{
   if(!window.Worker||!window.WebAssembly||!crypto.subtle||!window.DecompressionStream)
     throw Error('请使用支持 WebAssembly 的新版浏览器，通过 HTTPS 或本机地址访问。');
   let store;
   try{store=await caches.open('csp44-vp-tools-22')}catch{}
   await Promise.all(files.map(f=>obtain(f,store,controller.signal)));
   clearTimeout(timer);
   if(!engineURL)engineURL=URL.createObjectURL(new Blob([assets['llvm/host.js'],'\n;\n',assets['judge.js']],{type:'text/javascript'}));
   showSetup('loading','正在初始化编译器',note,'文件已校验');
   const tools=Object.fromEntries(files.slice(2).map(([p])=>[p.slice(5),assets[p]]));
   compiler=new Worker(engineURL);
   await new Promise((resolve,reject)=>{
     const timeout=setTimeout(()=>reject(Error('编译器自检超时，请重试。')),120000);
     compiler.onerror=e=>{clearTimeout(timeout);reject(Error('编译器启动失败，请重试。'))};
     compiler.onmessage=({data:r})=>{
       if(r.phase){$('setupTitle').textContent=r.phase;return}
       clearTimeout(timeout);
       if(r.prepared)resolve();else reject(Error('编译器试运行失败，请重试。'));
     };
     compiler.postMessage({base,tools});
   });
   compiler.onmessage=null;
   compiler.onerror=()=>{releaseCompiler();showSetup('fail','编译器已停止','请重试以恢复编译环境。')};
   prepared=true;
   showSetup('ok','C++17 编译器已就绪','编译、链接和运行检查均已通过。','✓');
 }catch(e){
   controller.abort();releaseCompiler();
   showSetup('fail','编译器尚未就绪',e.name==='AbortError'?'下载超时，请检查网络。':e instanceof TypeError?'下载失败，请检查网络后重试。':e.message);
 }finally{clearTimeout(timer);preparing=false}
}
$('retry').onclick=setup;
const score=s=>s.best.reduce((a,b)=>a+(b??0),0);
const key=()=>state.id+'.'+idx;
const current=()=>state&&get('current',null)===state.id;
function persist(){if(!readonly)save('s'+state.id,state)}
function modal(title,html,wide=false){
 $('modal').classList.toggle('wide',wide);
 $('content').scrollTop=0;
 $('caption').textContent=title;
 $('content').innerHTML=html;
 if(!$('modal').open)$('modal').showModal();
}
$('close').onclick=()=>$('modal').close();
$('guide').onclick=()=>modal('本场评测说明',`
 <p>4 小时内可多次提交，每题取最高分。只有点击“提交评测”才计分。时间到后锁定编辑，截止前提交且仍在运行的评测可完成，请保留页面。</p>
 <p>题面为第 44 次认证原卷，测试点为自行编制。前三题逐点给分，后两题按子任务捆绑计分。每组跑完全部测试点，组内全对才得分。整数按空白分隔核对，第一题按绝对误差小于 10⁻⁶ 校验。</p>
 <p>使用 Clang 22、C++17、-O2 和 wasm32-wasi。支持常用标准头文件及模拟的 bits/stdc++.h。指针与 long 为 32 位，部分 GNU 扩展及系统接口不可用。内存按线性内存上限限制，栈和运行速度与正式环境有差异。</p>
 <p>每题的数据栈默认 64 MiB。可在编辑器上方调整，它和全局变量、堆共用题目内存。递归另受浏览器调用栈限制，调大数据栈无法解决深递归。</p>

 <p>时限仅计算每点程序运行耗时。浏览器放宽模式按题面 8 倍计时，严格模式按 1 倍计时。请保持页面在前台，避免设备休眠。模拟排名按高于你的成绩人数加一计算。</p>
 <p>AC 正确 · WA 答案错误 · CE 编译失败 · TLE 超时 · RE 运行错误 · MLE 内存异常 · OLE 输出过多。代码在浏览器内运行，测试包仅做防误看处理。建议只运行自己信任的代码。</p>`);
$('catalog').innerHTML=tasks.map((t,i)=>`<div class="catalogRow"><em>T${i+1}</em>${t.title}<small>${t.time/1000} s · ${t.mem} MB</small></div>`).join('');
function landing(){
 state=null;readonly=false;editor?.destroy();editor=null;
 $('landing').hidden=false;$('session').hidden=true;
 $('preflight').append($('setup'));$('setup').hidden=false;
 setup();
 const last=get('prefs',{});
 $('nick').value=last.name||'';$('uni').value=last.school||'';$('speed').value=last.factor||8;
}
$('start').onclick=()=>{
 if(active||!prepared)return;
 const other=get('s'+get('current',0),null);
 if(other&&!other.end&&Date.now()<other.due){openSession(other);return}
 const now=Date.now(),prefs={name:$('nick').value.trim()||'我',school:$('uni').value.trim(),factor:+$('speed').value};
 const s={...prefs,id:now,due:now+4*3600000,end:0,best:Array(5).fill(null),log:[],last:0};
 if(!save('s'+now,s)||!save('current',now))return;
 save('prefs',prefs);save('list',[now,...get('list',[])]);
 openSession(s);
};
function openSession(s){
 state=s;outputs=[];runOutputs.clear();readonly=!!s.end||Date.now()>=s.due;
 if(readonly&&!s.end){s.end=s.due;save('s'+s.id,s)}
 $('landing').hidden=true;$('session').hidden=false;
 $('restore').append($('setup'));$('setup').hidden=readonly||prepared;
 if(!readonly)setup();
 $('mode').textContent='C++17 · 时限 × '+s.factor;
 $('rank').href='./?vp='+s.id;
 select(s.last||0);tick();
}
function stackSize(){
 const n=state.stacks?.[idx];
 return Number.isInteger(n)&&n>0&&n<tasks[idx].mem?n:64;
}
$('stack').onclick=()=>{
 if(active||readonly)return;
 const max=tasks[idx].mem;
 modal('调整 T'+(idx+1)+' 数据栈',`<p>数据栈存放局部数组等数据，和堆、全局变量共用 ${max} MiB。加大栈会减少可动态分配的空间。</p>
   <label class="stackField">数据栈 <input id="stackMiB" type="number" required min="1" max="${max-1}" step="1" value="${stackSize()}"> MiB</label>
   <div id="stackPresets">${[1,8,64,128,256,max-1].map(n=>`<button class="outline" data-mib="${n}">${n}</button>`).join('')}</div>
   <p id="stackRemaining"></p><p>浏览器调用栈仍有限制。深递归可改用循环和显式栈。</p>
   <button class="primary" id="applyStack">应用到当前题</button>`);
 const field=$('stackMiB');
 function check(){
   const n=field.valueAsNumber;
   $('applyStack').disabled=!field.validity.valid;
   $('stackRemaining').textContent=field.validity.valid?'堆、全局变量和运行库合计可用约 '+(max-n)+' MiB。':'请输入 1 到 '+(max-1)+' 之间的整数。';
   $('stackRemaining').classList.toggle('error',!field.validity.valid||max-n<32);
 }
 field.oninput=check;
 $('stackPresets').onclick=e=>{if(e.target.dataset.mib){field.value=e.target.dataset.mib;check()}};
 check();
 $('applyStack').onclick=()=>{
   tick();
   if(active||readonly||!field.validity.valid)return;
   (state.stacks??={})[idx]=field.valueAsNumber;
   persist();nav();$('modal').close();
 };
};
function nav(){
 $('stack').textContent='栈 '+stackSize()+' MiB ▾';
 $('stack').disabled=!!active||readonly;
 $('score').textContent=score(state);
 $('nav').innerHTML=tasks.map((t,i)=>`<button data-id="${i}" class="${i===idx?'current':''}"><em>T${i+1}</em>${t.title}<span class="${state.best[i]===100?'done':''}">${state.best[i]??'—'}</span></button>`).join('');
 $('finish').textContent=readonly?(current()?'再开一场':'返回当前场次'):'提前交卷';
 $('finish').disabled=!!active;
 $('stop').hidden=!active;
 ids.forEach(id=>$(id).disabled=readonly||!!active||(!prepared&&id!=='upload'));
 document.querySelectorAll('.runOne').forEach(b=>b.disabled=readonly||!!active||!prepared);
 if(readonly)$('setup').hidden=true;
 $('saved').textContent=readonly?'已交卷 · 只读':'自动保存';
}
function mount(text){
 editor?.destroy();
 const k='draft.'+key();
 draft=text;
 editor=CppEditor.mount($('editor'),text,v=>{draft=v;if(!readonly&&save(k,v))$('saved').textContent='已保存'},readonly);
}
// Original PDF coordinates in points, measured at the centre of each sample heading.
// The input on pages 14–15 is copied in full from the page 14 button.
const sampleHeadings={
 4:[[294,0,0],[392,0,1],[554,1,0],[651,1,1]],
 5:[[90,2,0],[190,2,1]],6:[[747,0,0]],7:[[167,0,1]],
 12:[[284,0,0],[535,0,1]],14:[[620,0,0]],15:[[269,0,1]],
 17:[[592,0,0]],18:[[90,0,1]]
};
function copyButton(j,side,y){
 const label=(y?'':'完整')+(side?'输出':'输入');
 const pin=y?`style="top:${(y-32)/788*100}%"`:'';
 return `<button class="copySample" ${pin} data-sample="${j}" data-side="${side}" aria-label="复制样例 ${j+1} ${label}">复制${label}</button>`;
}
const archiveURL='./statement/CSP44-down.zip';
const runOutputs=new Map(),sampleFiles=new Map();
let archive;
async function unpack(info){
 let bytes;
 if(!archive){
   const end=info.offset+info.size-1;
   const res=await fetch(archiveURL,{headers:{Range:`bytes=${info.offset}-${end}`},signal:AbortSignal.timeout(240000)});
   if(res.status===206)bytes=await res.blob();
   else if(res.status===200)archive=await res.blob();
   else throw Error('样例包下载失败，请检查网络后重试。');
 }
 if(!bytes)bytes=archive.slice(info.offset,info.offset+info.size);
 const raw=await new Response(bytes.stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
 const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',raw));
 if(Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('')!==info.sha){
   archive=null;
   throw Error('样例文件校验失败，请重试。');
 }
 return new TextDecoder().decode(raw);
}
function readSample(value){
 if(typeof value==='string')return value;
 if(!sampleFiles.has(value)){
   sampleFiles.set(value,unpack(value).catch(()=>{
     sampleFiles.delete(value);
     throw Error('完整样例加载失败，请检查网络并重试，或下载样例 ZIP。');
   }));
 }
 return sampleFiles.get(value);
}
function preview(value){
 const text=typeof value==='string'?value:value.head;
 const cut=text.length<=900&&text===value&&text.split('\n').length<=25?text:text.slice(0,440).split('\n').slice(0,12).join('\n');
 const n=value.length;
 const note=n>cut.length?`<small class="cut">仅预览开头 · 共 ${n.toLocaleString('zh-CN')} 字符</small>`:'';
 return `<pre>${esc(cut)}${note?'…':''}</pre>${note}`;
}
async function copySample(button,value){
 if(typeof value==='string')return copyText(button,value);
 const label=button.textContent;
 button.disabled=true;button.textContent='加载中…';
 const text=readSample(value);
 try{
   if(typeof ClipboardItem!=='undefined'&&navigator.clipboard?.write){
     const data=text.then(s=>new Blob([s],{type:'text/plain'}));
     data.catch(()=>{});
     await navigator.clipboard.write([new ClipboardItem({'text/plain':data})]);
   }else await navigator.clipboard.writeText(await text);
   button.textContent='已复制';
   setTimeout(()=>{button.textContent=label;button.disabled=false},1300);
 }catch{
   button.textContent=label;button.disabled=false;
   try{await copyText(button,await text)}
   catch(e){modal('样例暂不可用','<p>'+esc(e.message)+'</p>')}
 }
}

function select(i){
 idx=i;
 const t=tasks[idx],p=$('problem');
 if(!readonly){state.last=i;persist()}
 nav();
 const [first,lastPage]=t.pages;
 const pdf='./statement/CSP44.pdf#page='+first;
 p.innerHTML=`<div class="paperBar"><h2>T${idx+1}　${t.title}</h2>
 <button class="plain" id="toSamples">样例 ↓</button><a target="_blank" rel="noopener" href="${pdf}">原卷 PDF ↗</a></div>
 <div class="paperPages">${Array.from({length:lastPage-first+1},(_,k)=>{
   const page=first+k;
   return `<div class="sheet"><img src="./statement/page-${String(page).padStart(2,'0')}.png" width="1464" height="2364" alt="${t.title} · 原卷第 ${page} 页" decoding="async">${(sampleHeadings[page]||[]).map(([y,j,side])=>copyButton(j,side,y)).join('')}</div>`;
 }).join('')}</div><section id="examples">`+
 `<div class="line sampleTitle"><strong>样例 · ${t.samples.length} 组</strong><a href="${archiveURL}" download>下载全部样例 ZIP ↗</a></div>`+
 t.samples.map((pair,j)=>`<section class="example"><div class="line"><h3>样例 ${j+1}</h3><button class="runOne" data-run="${j}" ${readonly||active||!prepared?'disabled':''}>▷ 运行此样例</button></div>`+
 pair.map((value,side)=>`<div class="line">${side?'输出':'输入'}${copyButton(j,side)}</div>${preview(value)}`).join('')+'</section>').join('')+'</section>';
 p.querySelectorAll('.runOne').forEach(b=>b.onclick=()=>run(true,Number(b.dataset.run)));
 const jump=$('toSamples');
 jump.onclick=()=>{p.scrollTop=jump.dataset.back?0:$('examples').offsetTop-jump.parentElement.offsetHeight};
 p.onscroll=()=>{
   const back=p.scrollTop+p.clientHeight>$('examples').offsetTop+40;
   jump.dataset.back=back?'1':'';
   jump.textContent=back?'题面 ↑':'样例 ↓';
 };
 p.querySelectorAll('.copySample').forEach(button=>button.onclick=()=>copySample(button,t.samples[button.dataset.sample][button.dataset.side]));
 p.scrollTop=0;
 mount(get('draft.'+key(),initial));
 $('output').scrollTop=0;
 const last=state.latest?.[idx]||state.log.find(x=>x.idx===idx);
 $('output').innerHTML=outputs[idx]||(last?report(last):'<b>评测结果</b><p class="hint">先运行样例检查输入输出，再提交隐藏测试。每题保留最高分。</p>');
}
$('nav').onclick=e=>{const b=e.target.closest('button');if(b&&+b.dataset.id!==idx)select(+b.dataset.id)};
function tick(){
 if(!state)return;
 const sec=Math.max(0,Math.ceil((state.due-Date.now())/1000));
 if(!readonly&&!sec)end(state.due);
 $('phase').textContent=readonly?'已交卷':'剩余时间';
 $('timer').classList.toggle('urgent',!readonly&&sec<600);
 const n=readonly?Math.ceil((state.end-state.id)/1000):sec;
 $('timer').textContent=[Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(x=>String(x).padStart(2,'0')).join(':');
}
setInterval(tick,1000);
function end(at){
 if(readonly)return;
 state.end=at;persist();readonly=true;select(idx);
 if(!active)summary();
}
function summary(){
 modal('本场成绩 · '+score(state)+' / 500',tasks.map((t,i)=>`<div class="caseRow">T${i+1}　${t.title}<span class="stretch"></span><b>${state.best[i]??'未提交'}</b></div>`).join('')+`<p>本场采用题面时限 × ${state.factor}，各题按最高分统计。</p><a class="primary" style="display:block;text-align:center;padding:10px;border-radius:9px;margin-top:15px" href="./?vp=${state.id}">查看模拟排名 ↗</a>`);
}
$('finish').onclick=()=>{
 if(active)return;
 if(readonly){
   if(!current()){const s=get('s'+get('current',0),null);return s?openSession(s):landing()}
   landing();return;
 }
 modal('确认提前交卷？','<p>交卷后不能继续提交。代码、成绩和提交记录将保留在本浏览器。</p><button id="yes" class="primary">确认交卷</button>');
 $('yes').onclick=()=>{end(Date.now());tick()};
};
$('history').onclick=()=>{
 const sessions=get('list',[]).map(id=>get('s'+id,null)).filter(Boolean);
 modal('历史场次',sessions.map(s=>`<div class="caseRow"><span>${date(s.id)}<br>${esc(s.name)} · 时限 × ${s.factor}</span><span class="stretch"></span><b>${score(s)} 分</b><button data-view="${s.id}" ${active?'disabled':''}>${s.end||s.due<=Date.now()?'回看':'继续'}</button></div>`).join('')||'<p>暂无历史场次。</p>');
 document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{$('modal').close();openSession(get('s'+b.dataset.view,null))});
};
async function copyText(button,text){
 const label=button.textContent;
 button.disabled=true;
 try{
   await navigator.clipboard.writeText(text);
   button.textContent='已复制';
   setTimeout(()=>{button.textContent=label;button.disabled=false},1200);
 }catch{
   button.disabled=false;
   modal('请手动复制','<textarea id="manualCopy" readonly></textarea>');
   $('manualCopy').value=text;
   $('manualCopy').select();
 }
}
$('copy').onclick=()=>copyText($('copy'),draft);
$('output').onclick=e=>{
 const b=e.target.closest('.copyRun');
 if(b)copyText(b,runOutputs.get(idx)[b.dataset.result]);
};
$('upload').onclick=()=>$('file').click();
$('file').onchange=async()=>{
 const f=$('file').files[0];$('file').value='';
 if(!f||readonly)return;
 if(f.size>131072)return modal('文件过大','<p>源码上限为 128 KiB。</p>');
 const k=key(),s=await f.text();
 if(k!==key()||readonly)return;
 const apply=()=>{if(!readonly&&save('draft.'+k,s)){mount(s);$('modal').close()}};
 if(get('draft.'+k,initial)===initial)apply();
 else{modal('替换当前草稿？','<p>导入将覆盖编辑器内容，已经提交的记录会保留。</p><button id="yes" class="primary">导入并替换</button>');$('yes').onclick=apply}
};

function stackNote(rows){
 if(rows.some(r=>r.v==='RE · 调用栈溢出'))return '<p class="error">递归过深，超过浏览器调用栈。请改用显式栈或迭代。</p>';
 if(rows.some(r=>r.v==='MLE'))return '<p class="hint">请检查数组越界、内存用量和数据栈大小。大局部数组可以改用 vector。</p>';
 return '';
}
function pointTiles(cases){
 return '<div class="pointTiles">'+cases.map(c=>{
   const cls=c.v==='AC'?'passed':c.v==='跳过'?'skipped':'failed';
   return `<span class="tile ${cls}"><b>#${c.at} ${esc(c.v)}</b><small>${c.ms==null?'—':c.ms+' ms'}</small></span>`;
 }).join('')+'</div>';
}
function groupReport(x){
 return '<div class="groups">'+x.rows.map((row,i)=>{
   const points=x.cases.filter(c=>c.group===i+1);
   const passed=points.filter(c=>c.v==='AC').length;
   const skipped=points.filter(c=>c.v==='跳过').length;
   const [size,value]=tasks[x.idx].groups[i];
   return `<section class="groupResult"><div class="groupHead"><b>第 ${i+1} 组</b><span>${passed} / ${size} 通过${skipped?' · '+skipped+' 跳过':''}</span><b class="${row.points?'good':'hint'}">${row.points} / ${value} 分</b></div>${pointTiles(points)}</section>`;
 }).join('')+'</div>';
}
function report(x,detail=false){
 if(x.ce)return '<strong class="error">CE · 编译失败</strong><pre>'+esc(x.ce)+'</pre>';
 const grouped=x.idx>=3&&x.cases?.length;
 const points=grouped?x.cases:x.rows;
 const passed=points.filter(c=>c.v==='AC').length;
 const totals=grouped?` · ${passed} / ${points.length} 点通过`:'';
 const summary=grouped?groupReport(x):`<div class="chips">${x.rows.map((r,i)=>`<span class="${r.v==='AC'?'ac':''}" title="第 ${r.at} 点 · ${r.ms} ms">${x.idx<3?'#'+(i+1):'组'+(i+1)} ${esc(r.v)} ${x.idx>=3?'+'+r.points:''}</span>`).join('')}</div>`;
 const info=x.idx<3?'':!grouped?'旧记录仅保留了分组结果。':points.some(c=>c.v==='跳过')?'旧记录中的“跳过”表示当时未运行。':'组内全对才得分。';
 return `<div class="result"><strong class="${x.score===100?'good':''}">${x.score} / 100 分</strong><span class="hint">${x.idx<3?'按点得分':'按组得分'}${totals} · 最慢 ${x.ms} ms</span></div>
 ${stackNote(points)}${summary}<p class="hint">${detail?"":date(x.at)+" · 时限 × "+state.factor+" · "}${info}自编数据，仅供练习。</p>`;
}
function message(job,html){
 outputs[job.idx]=html;
 if(idx===job.idx){$('output').innerHTML=html;$('output').scrollTop=0}
}
function stage(job,title,percent,extra=''){
 message(job,'<b>'+esc(title)+'</b><progress max="100" value="'+percent+'"></progress><p class="hint">请保持页面在前台。下载、编译时间不计入单点用时。</p>'+extra);
}
function worker(job,data){
 return new Promise((resolve,reject)=>{
   const compiling=data.code!==undefined;
   const w=compiling?compiler:new Worker(engineURL);
   let timer;
   function done(value,error){
     clearTimeout(timer);job.cancel=null;
     if(!compiling)w.terminate();
     else if(error){releaseCompiler();setup()}
     else {
       w.onmessage=null;
       w.onerror=()=>{releaseCompiler();showSetup('fail','编译器已停止','请重试以恢复编译环境。')};
     }
     if(error)reject(new Error(error));else resolve(value);
   }
   job.cancel=()=>done(null,'已取消，本次不计分。');
   function timeout(ms,fn){clearTimeout(timer);timer=setTimeout(fn,ms)}
   timeout(180000,()=>done(null,'编译或下载超时，请检查网络后重试。'));
   w.onerror=e=>{e.preventDefault();done(null,'评测组件加载失败，请检查网络并刷新页面。')};
   w.onmessage=({data:r})=>{
     if(r.ready)return timeout(data.limit+180,()=>done({verdict:'TLE',ms:data.limit+1}));
     if(r.ended)return timeout(20000,()=>done(null,'结果校验超时。'));
     done(r,r.error);
   };
   w.postMessage({...data,base});
 });
}
function record(job,x){
 const row={idx:job.idx,at:job.at,...x};
 (state.latest??={})[job.idx]=row;
 if(!x.ce)state.best[job.idx]=Math.max(state.best[job.idx]??0,x.score);
 save('s'+state.id,state);
 message(job,report(row));
}
async function run(sample,only=null){
 tick();
 if(readonly||active||!prepared)return;
 const code=draft;
 if(!code.trim()||new TextEncoder().encode(code).length>131072)return modal('检查源码','<p>请输入非空的 C++ 源码，大小不超过 128 KiB。</p>');
 const t=tasks[idx],job=active={idx,code,stack:stackSize(),at:Date.now()},q=idx+1,limit=t.time*state.factor;
 nav();
 const outcome={cases:[]};
 try{
  stage(job,'正在保存代码',0);
  await submissions.begin(job,sample,only);
  if(!cache||cache.code!==code||cache.q!==q||cache.stack!==job.stack){
    stage(job,'正在编译 C++17 代码',0);
    if(idx===job.idx)$('output').querySelector('progress').removeAttribute('value');
    const result=await worker(job,{code,q,stackBytes:job.stack*1048576});
    if(result.ce){
      outcome.ce=result.ce;
      if(sample)message(job,report(result));else record(job,result);
      return;
    }
    cache={code,q,stack:job.stack,artifact:result.artifact};
  }
  const artifact=cache.artifact;
  if(sample){
   const indices=only==null?t.samples.map((_,i)=>i):[only];
   const results=[];
   runOutputs.set(job.idx,results);
   let output='',passed=0;
   for(const [n,j] of indices.entries()){
     const pair=t.samples[j];
     if(typeof pair[0]!=='string'){
       stage(job,'正在加载样例 '+(j+1)+' 的完整数据',100*n/indices.length);
     }
     const stop=new Promise((_,reject)=>{job.cancel=()=>reject(Error('已取消，本次不计分。'))});
     const input=await Promise.race([readSample(pair[0]),stop]);
     const ans=await Promise.race([readSample(pair[1]),stop]);
     stage(job,'运行样例 '+(j+1)+' · '+(n+1)+' / '+indices.length,100*n/indices.length);
     const r=await worker(job,{q,i:0,artifact,limit,input,ans});
     outcome.cases.push({at:j+1,v:r.verdict,ms:r.ms});
     results[j]=r.output||'';
     if(r.verdict==='AC')passed++;
     output+=`<div class="line"><b class="${r.verdict==='AC'?'good':'error'}">样例 ${j+1} · ${r.verdict} · ${r.ms} ms</b>${r.output?`<button class="copySample copyRun" data-result="${j}">复制完整输出</button>`:''}</div>${preview(r.output||'（无输出）')}`;
   }
   outcome.passed=passed;
   message(job,`<p class="runTotal">样例通过 ${passed} / ${indices.length} · 按完整输出评测</p>`+stackNote(outcome.cases)+output);return;
  }
  const count=t.groups.reduce((s,[n])=>s+n,0);
  let total=0,i=0,ms=0,rows=[];
  for(const [g,[size,points]] of t.groups.entries()){
   const group=[];
   for(let j=1;j<=size;j++){
     i++;
     const live=q>=4&&group.length?pointTiles(group):'';
     stage(job,'T'+q+' · '+(q>=4?'第 '+(g+1)+' 组 · ':'')+'测试点 '+i+' / '+count+'　已得 '+total+' 分',100*(i-1)/count,live);
     const r=await worker(job,{q,i,artifact,limit});
     const point={at:i,group:q>=4?g+1:null,v:r.verdict,ms:r.ms};
     group.push(point);outcome.cases.push(point);
     ms=Math.max(ms,r.ms);
   }
   // Keep the first failure as the group verdict even if later tests pass.
   const failed=group.find(c=>c.v!=='AC');
   const representative=failed||group[group.length-1];
   const got=failed?0:points;
   rows.push({at:representative.at,ms:representative.ms,v:representative.v,points:got});
   total+=got;
  }
  Object.assign(outcome,{score:total,rows,ms});
  record(job,outcome);
 }catch(e){
   outcome.failure=e.message||'评测未完成';
   outcome.cancelled=outcome.failure.startsWith('已取消');
   message(job,'<b class="error">'+esc(e.message)+'</b><p>本次未计分，草稿已保留。</p>')}
 finally{
   if(job.entry)await submissions.finish(job,outcome);
   active=null;nav();tick();
   $('runList')?.dispatchEvent(new Event('runsChanged'));
   if(readonly)summary();
 }
}
$('stop').onclick=()=>active?.cancel?.();
$('sample').onclick=()=>run(true);
$('submit').onclick=()=>run(false);
window.addEventListener('beforeunload',e=>{if(active){e.preventDefault();e.returnValue=''}});
window.addEventListener('storage',e=>{
 if(e.key===prefix+'current'&&state&&!readonly){readonly=true;select(idx);$('warning').hidden=false;$('warning').textContent='另一标签页已开始新场次。请刷新后继续。'}
});
const existing=get('s'+get('current',0),null);
if(existing)openSession(existing);else landing();
