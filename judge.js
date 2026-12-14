'use strict';
// The non-debug toolchain only uses this type in instanceof checks.
if(typeof SharedArrayBuffer==='undefined')self.SharedArrayBuffer=class {};
// vp.js assembles the local worker with the LLVM runtime before the clock starts.
let compiler,diagnostics='';
const MiB=1048576;
class ContestCompiler extends LLVM.BrowserClangRuntime{
 async run(module,out,...args){
   if(args[0]==='wasm-ld'){
     const z=args.findIndex(a=>a.startsWith('stack-size='));
     if(z<0)throw Error('找不到栈配置');
     args[z]='stack-size='+this.stackBytes;
     // A downward-growing stack runs out of address space before it reaches globals.
     args.push('--stack-first');
     try{return await super.run(module,out,...args)}
     catch(e){
       if(!diagnostics.trim())diagnostics='链接失败。若全局变量和数据栈之和超过题目内存，请调小数据栈。';
       throw e;
     }
   }
   return super.run(module,out,...args);
 }
}
async function prepare({base,tools}){
 const runtimeBaseUrl=new URL('llvm/',base).href;
 compiler=new ContestCompiler({
   runtimeBaseUrl,manifest:JSON.parse(await tools['runtime-manifest.v1.json'].text()),
   stdin:()=>'',stdout:s=>{if(diagnostics.length<6000)diagnostics+=s},
   progress:()=>{},maxAssetBytes:128*1024*1024,
   fetchImpl:async url=>{
     const file=tools[String(url).slice(runtimeBaseUrl.length)];
     if(!file)throw Error('编译器文件不完整');
     return new Response(file);
   }
 });
 await compiler.ready;
 postMessage({phase:'正在试编译 C++17 程序'});
 const artifact=await compile('#include <iostream>\nint main(){int a;std::cin>>a;std::cout<<a+1;}',512*1048576);
 let input='43\n';
 const result=await LLVM.executeBrowserClangArtifact(artifact,{stdin:()=>{const v=input;input=null;return v}});
 if(result.exitCode!==0||result.stdout.trim()!=='44')throw Error('试运行未通过');
 postMessage({prepared:true});
}
async function compile(code,maxWasmMemoryBytes,stackBytes=64*MiB){
 if(!Number.isInteger(stackBytes)||stackBytes<MiB||stackBytes>=maxWasmMemoryBytes||stackBytes%MiB)throw Error('数据栈配置超出题目内存范围');
 if(compiler.stackBytes!==stackBytes)compiler.invalidateArtifact();
 compiler.stackBytes=stackBytes;
 diagnostics='';
 const {bytes,format,target,fileName}=await compiler.compileArtifact(expand(code),{
  language:'CPP',fileName:'main.cpp',maxWasmMemoryBytes,
  compileArgs:['-std=gnu++17','-O2','-fgnuc-version=4.2.1']
 });
 return {bytes,format,target,fileName,stackBytes};
}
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
async function load(q,i,base){
 const label=enc.encode(q+'-'+i);
 const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',label));
 const name=[...hash.slice(0,8)].map(n=>n.toString(16).padStart(2,'0')).join('');
 const res=await fetch(new URL('packs/'+name+'.bin',base),{cache:'force-cache'});
 if(!res.ok)throw Error('数据包加载失败，请检查网络后重试');
 const bytes=new Uint8Array(await res.arrayBuffer());
 const k=await crypto.subtle.importKey('raw',Uint8Array.from(atob('bPbqk53i5sPqaIrNJPQWuCcz2piI8q8ilcfGB7bbJjk='),c=>c.charCodeAt(0)),'AES-GCM',false,['decrypt']);
 const zip=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.subarray(0,12),additionalData:label},k,bytes.subarray(12));
 const stream=new Blob([zip]).stream().pipeThrough(new DecompressionStream('gzip'));
 const raw=await new Response(stream).arrayBuffer();
 const n=new DataView(raw).getUint32(0,true);
 const input=new Uint8Array(raw,4,n);
 // The original PDF uses small caps. Match the literal tokens in the sample archive.
 if(q===3){
   const text=dec.decode(input).replace(/nan|0x[0-9a-f]{4}/g,s=>s==='nan'?'NAN':'0x'+s.slice(2).toUpperCase());
   input.set(enc.encode(text));
 }
 if(q===4)for(let j=0;j<n;j++)if(input[j]===97||input[j]===98)input[j]-=32;
 return [input,dec.decode(new Uint8Array(raw,4+n))];
}
onmessage=async({data:d})=>{
 try{
  if(d.tools)return await prepare(d);
  const maxWasmMemoryBytes=(d.q===4?1024:512)*1048576;
  if(d.code!==undefined){
    try{return postMessage({artifact:await compile(d.code,maxWasmMemoryBytes,d.stackBytes)})}
    catch(e){return postMessage({ce:(diagnostics||e.message||'编译失败').replace(/\x1b\[[0-9;]*m/g,'').slice(0,4000)})}
  }
  const [input,ans]=d.i===0?[d.input,d.ans]:await load(d.q,d.i,d.base);
  let used=false,len=0,ole=false;
  const cap=chunk=>{len+=chunk.length;if(len>Math.max(ans.length*2+4096,1048576)){ole=true;throw Error('OLE')}};
  const module=await WebAssembly.compile(d.artifact.bytes);
  postMessage({ready:true});
  const start=performance.now();
  let res;
  try{
   res=await LLVM.executeBrowserClangArtifact({...d.artifact,wasm:module},{stdin:()=>{if(used)return null;used=true;return input},stdout:cap,stderr:cap});
  }catch(e){
   const recursion=/call stack|stack overflow|too much recursion/i.test(e.message);
   const verdict=ole?'OLE':recursion?'RE · 调用栈溢出':/memory|alloc/i.test(e.message)?'MLE':'RE';
   return postMessage({verdict,ms:Math.ceil(performance.now()-start)});
  }
  const ms=Math.ceil(performance.now()-start);
  postMessage({ended:true});
  const verdict=ms>d.limit?'TLE':res.exitCode!==0?'RE':check(d.q,res.stdout,ans)?'AC':'WA';
  postMessage({verdict,ms,output:d.i===0?res.stdout:undefined});
 }catch(e){postMessage({error:String(e.message||e).slice(0,350)})}
};
