const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
 try{
  const page=await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:844,height:390},offline:true});
  const issues=[];
  page.on('pageerror',e=>issues.push(e.message.slice(0,210)));
  page.on('console',m=>{if(m.type()==='error')issues.push(m.text().slice(0,300))});
  page.setDefaultTimeout(60000);
  const tap=id=>page.tap('#'+id);
  const snap=async name=>{if(process.env.SHOTS)await page.screenshot({path:resolve(process.env.SHOTS,name+'.jpg'),quality:94})};
  await page.goto(pathToFileURL(resolve('local/Lantern-Run.html')).href);
  await page.waitForFunction(()=>!document.querySelector('#start').disabled);
  if(!process.env.MOVEMENT_ONLY){
   await tap('options');await tap('benchmark');
   await page.locator('#course').waitFor();
   await page.waitForFunction(()=>document.querySelector('#course').textContent.includes('BENCHMARK'));
   await snap('course');
   await page.waitForFunction(()=>document.querySelector('#panel').open&&document.querySelector('#heading').textContent.includes('FPS target'),undefined,{timeout:120000});
   const details=await page.innerText('#details');
   console.log('Benchmark',details);
   assert.match(details,/P99/);assert.match(details,/[1-9]\d* intervals/);
   await snap('report');await tap('go');
  }
  await tap('options');await page.check('#helmet');await tap('go');
  await tap('start');await tap('prone');
  const status=async text=>page.waitForFunction(text=>document.querySelector('#threat').textContent===text,text);
  await status('PRONE');await page.waitForTimeout(1300);await snap('prone');
  await tap('jump');await status('UNSEEN');
  await tap('peekL');await status('PEEKING');await tap('aim');await tap('switchSide');
  await page.waitForFunction(()=>document.querySelector('#aim').classList.contains('on'));
  await tap('peekR');await page.waitForFunction(()=>document.querySelector('#peekR').classList.contains('on'));
  await snap('lean');await tap('peekR');await status('UNSEEN');
  await tap('pause');await tap('quit');await tap('options');
  assert.equal(await page.isChecked('#helmet'),true);
  await tap('benchmark');await page.locator('#course').waitFor();await tap('pause');
  assert.equal(await page.isVisible('#start'),true);
  assert.deepEqual(issues,[]);
  console.log('Movement, helmet, pause and benchmark cancellation passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,600));process.exitCode=1});
