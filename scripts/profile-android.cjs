const {chromium}=require('playwright'),{resolve}=require('node:path'),{pathToFileURL}=require('node:url')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']})
 try{
 for(let round=0;round<Number(process.env.ROUNDS||3);round++){
 const p=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true,offline:true})
 p.setDefaultTimeout(120000)
 p.on('pageerror',e=>console.log('error',e.message.slice(0,290)));p.on('console',m=>{if(m.type()==='error')console.log('error',m.text().slice(0,500))})
 await p.addInitScript(()=>{
 let seed=917;
 Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const proto=WebGL2RenderingContext.prototype
 let calls=0,tris=0,first=0,draws=[],last=0;
 window.samples=[];
 for(const name of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
  const f=proto[name]
  proto[name]=function(...a){
   if(!first)first=performance.now()
   calls++
   if(a[0]===4){const n=(name.includes('Elements')?a[1]:a[2])*(name.includes('Instanced')?a.at(-1):1)/3;tris+=n;draws.push(n)}
   return f.apply(this,a)
  }
 }
 const flush=proto.flush;proto.flush=function(){
  const now=performance.now()
  if(document.body.classList.contains('playing')&&calls)window.samples.push({ms:now-last,cpu:now-first,calls,tris,w:this.drawingBufferWidth,h:this.drawingBufferHeight,largest:draws.sort((a,b)=>b-a).slice(0,11)})
  last=now;calls=tris=first=0;draws=[]
  return flush.apply(this,arguments)
 }
 })
 await p.goto(pathToFileURL(resolve(process.argv[2]||'local/Lantern-Run.html')).href)
 await p.tap('#start')
 await p.waitForFunction(()=>window.samples.length>=18)
 const data=await p.evaluate(()=>window.samples.slice(6,18))
 const mean=k=>+(data.reduce((a,b)=>a+b[k],0)/data.length).toFixed(2)
 console.log(JSON.stringify({round,avgMs:mean('ms'),submitMs:mean('cpu'),calls:mean('calls'),triangles:mean('tris'),fps:+(1000/mean('ms')).toFixed(2),sample:data[7]}))
 if(!round&&process.env.SNAP)await p.screenshot({path:process.env.SNAP,quality:94})
 await p.close()
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,440));process.exitCode=1})
