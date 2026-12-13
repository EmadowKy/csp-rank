'use strict';
// The non-debug toolchain only uses this type in instanceof checks.
if(typeof SharedArrayBuffer==='undefined')self.SharedArrayBuffer=class {};
importScripts('./llvm/host.js');
const enc=new TextEncoder(),dec=new TextDecoder();
const headers='algorithm array bitset cassert cctype cerrno cfloat climits cmath complex cstdio cstdlib cstring cstdint ctime deque functional iomanip iostream iterator limits list map memory numeric optional queue random set sstream stack string string_view tuple type_traits unordered_map unordered_set utility vector chrono bit stdexcept fstream'.split(' ').map(s=>'#include <'+s+'>').join('\n');
function expand(src){
 return src.replace(/^[ \t]*#[ \t]*include[ \t]*[<"]bits\/stdc\+\+\.h[>"].*$/gm,(line,index)=>headers+'\n#line '+(src.slice(0,index).split('\n').length+1)+' "main.cpp"');
}
function near(s,answer){
 const m=/^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[Ee]([+-]?\d+))?$/.exec(s);
 if(!m||s.length>128||!Number.isFinite(Number(s)))return false;
 const tail=m[3]||m[4]||'';
 const power=Number(m[5]||0)-tail.length+6;
 if(Math.abs(power)>300)return Math.abs(Number(s)-Number(answer))<1e-6;
 const units=BigInt((m[2]||'0')+tail)*(m[1]==='-'?-1n:1n);
 const scale=10n**BigInt(Math.max(0,-power));
 const diff=units*10n**BigInt(Math.max(0,power))-BigInt(Math.round(+answer*1e6))*scale;
 return -scale<diff&&diff<scale;
}
function check(q,actual,expected){
 const a=/\S+/g,b=/\S+/g;
 for(;;){
   const u=a.exec(actual),v=b.exec(expected);
   if(!u||!v)return !u&&!v;
   if(u[0]===v[0])continue;
   if(q===1){if(!near(u[0],v[0]))return false}
   else if(!/^[+]?\d+$/.test(u[0])||u[0].replace(/^\+?0*(?=\d)/,'')!==v[0])return false;
 }
}
async function load(q,i){
 const label=enc.encode(q+'-'+i);
 const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',label));
 const name=[...hash.slice(0,8)].map(n=>n.toString(16).padStart(2,'0')).join('');
 const res=await fetch('./packs/'+name+'.bin',{cache:'force-cache'});
 if(!res.ok)throw Error('数据包加载失败，请检查网络后重试');
 const bytes=new Uint8Array(await res.arrayBuffer());
 const k=await crypto.subtle.importKey('raw',Uint8Array.from(atob('bPbqk53i5sPqaIrNJPQWuCcz2piI8q8ilcfGB7bbJjk='),c=>c.charCodeAt(0)),'AES-GCM',false,['decrypt']);
 const zip=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.subarray(0,12),additionalData:label},k,bytes.subarray(12));
 const stream=new Blob([zip]).stream().pipeThrough(new DecompressionStream('gzip'));
 const raw=await new Response(stream).arrayBuffer();
 const n=new DataView(raw).getUint32(0,true);
 return [new Uint8Array(raw,4,n),dec.decode(new Uint8Array(raw,4+n))];
}
onmessage=async({data:d})=>{
 try{
  const maxWasmMemoryBytes=(d.q===4?1024:512)*1048576;
  if(d.code!==undefined){
    const result=await LLVM.compileClang({code:expand(d.code),language:'CPP',fileName:'main.cpp',
      compileArgs:['-std=gnu++17','-O2','-fgnuc-version=4.2.1'],maxWasmMemoryBytes,
      onProgress:p=>postMessage({progress:p.percent})},
      {runtimeBaseUrl:new URL('./llvm/',location.href).href});
    if(!result.success)return postMessage({ce:(result.stderr||'编译失败').replace(/\x1b\[[0-9;]*m/g,'').slice(0,4000)});
    const {bytes,format,target,fileName}=result.artifact;
    return postMessage({artifact:{bytes,format,target,fileName}});
  }
  const [input,ans]=d.i===0?[d.input,d.ans]:await load(d.q,d.i);
  let used=false,len=0,ole=false;
  const cap=chunk=>{len+=chunk.length;if(len>Math.max(ans.length*2+4096,1048576)){ole=true;throw Error('OLE')}};
  const module=await WebAssembly.compile(d.artifact.bytes);
  postMessage({ready:true});
  const start=performance.now();
  let res;
  try{
   res=await LLVM.executeBrowserClangArtifact({...d.artifact,wasm:module},{stdin:()=>{if(used)return null;used=true;return input},stdout:cap,stderr:cap});
  }catch(e){
   return postMessage({verdict:ole?'OLE':/memory|alloc/i.test(e.message)?'MLE':'RE',ms:Math.ceil(performance.now()-start)});
  }
  const ms=Math.ceil(performance.now()-start);
  postMessage({ended:true});
  const verdict=ms>d.limit?'TLE':res.exitCode!==0?'RE':check(d.q,res.stdout,ans)?'AC':'WA';
  postMessage({verdict,ms,output:d.i===0?res.stdout.slice(0,3000):undefined});
 }catch(e){postMessage({error:String(e.message||e).slice(0,350)})}
};
