// Isolated Chromium with virtual local origin. No real profile, server or external requests.
const {chromium}=require('playwright'), fs=require('node:fs'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({args:['--mute-audio']});
 try{
 for(const [width,height] of [[1440,900],[393,752],[1280,852]]) for(const vigil of [true,false]){
 const page=await browser.newPage({viewport:{width,height},hasTouch:width!==1440});
 await page.route('**/*',r=>{
  const url=new URL(r.request().url()), file=path.resolve('.'+url.pathname);
  if(url.origin!=='https://gloam.invalid'||!file.startsWith(process.cwd()+'/')||!fs.existsSync(file))return r.abort();
  return r.fulfill({path:file,...(file.endsWith('.mjs')?{contentType:'text/javascript'}:{})});
 });
 page.on('pageerror',e=>console.error(e.message));
 await page.goto('https://gloam.invalid/'+(vigil?'development/painted-chapel/':'')+'index.html');
 if(vigil) await page.waitForFunction(()=>window.gloamPaintedChapel?.status.ready,null,{timeout:8000});
 else await page.click('#gv-begin',{timeout:5000});
 await page.keyboard.down('w');
 const data=await page.evaluate(async()=>{
  const samples=[]; let prev=performance.now();
  for(let i=0;i<125;i++){await new Promise(requestAnimationFrame);const t=performance.now();if(i>=5)samples.push(t-prev);prev=t}
  samples.sort((a,b)=>a-b);return {median:samples[60],p95:samples[114],p99:samples[118],worst:samples.at(-1),dpr:devicePixelRatio,canvas:Array.from(document.querySelectorAll('canvas'),c=>[c.width,c.height]),storage:{...localStorage}}
 });
 await page.keyboard.up('w');
 const key=(vigil?'vigil':'hearth')+'-'+width;
 await page.screenshot({path:'.scratch/proof/'+key+'.png'});
 fs.writeFileSync('.scratch/proof/'+key+'.json',JSON.stringify(data)); delete data.storage;console.log(key,data);
 await page.close();
 }
 }finally{await browser.close()}
})()
