const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROME||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
try{
const p=await b.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true,offline:true});
p.setDefaultTimeout(85000);
const issues=[];p.on('pageerror',e=>{issues.push(e.message.slice(0,150)); console.log('error',issues.at(-1))});p.on('console',m=>{if(m.type()==='error')issues.push(m.text().slice(0,150))});
p.on('requestfailed',r=>issues.push(r.url().slice(0,130)));
const snap=async s=>{await p.waitForTimeout(2000);console.log(s,(await p.locator('body').innerText()).slice(0,175),issues.slice(-1));if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/'+s+'.jpg',quality:92})};
await p.goto('file://'+process.cwd()+'/local/Lantern-Run.html');
await p.waitForFunction(()=>!document.querySelector('#start').disabled);
await snap('velocity-title');
await p.tap('#options');await p.check('#stats');await p.tap('#go');await p.tap('#start');await p.tap('#ride');await p.waitForFunction(()=>document.querySelector('#ride').innerText.includes('Dismount'));await snap('p7ride');
await p.tap('#ride');await p.tap('#fire');await p.waitForFunction(()=>document.querySelector('#ammo').innerText.includes('3 / 8'));await p.tap('#ammo');await p.waitForFunction(()=>document.querySelector('#ammo').innerText.includes('4 / 7'));await snap('p7foot');
await p.tap('#pause');await p.tap('#quit');await p.setViewportSize({width:390,height:844});
await p.tap('#start');await p.tap('#blend');await p.waitForFunction(()=>document.getElementById('cover').textContent==='BLENDED');
await snap('p7cover');
await p.tap('#duck');const stick=await p.locator('#stick').boundingBox();
await p.mouse.move(stick.x+52,stick.y+52);await p.mouse.down();await p.mouse.move(stick.x+52,stick.y+7);await p.waitForFunction(()=>document.getElementById('threat').textContent==='CROUCHED');await p.mouse.up();
await p.tap('#pause');await p.tap('#quit');await p.setViewportSize({width:844,height:390});
for(const tier of ['Balanced','High']){
  await p.tap('#options');
  await p.selectOption('#quality',{label:tier});
  await p.tap('#go');await p.tap('#start');
  await p.waitForFunction(()=>document.getElementById('statsReadout').textContent.includes('P95'));
  await snap('velocity-'+tier);
  await p.tap('#pause');await p.tap('#quit');
}
await p.tap('#expert');await p.tap('#start');
console.log('Retry',await p.locator('#clock').textContent(),'issues',issues);
assert.deepEqual(issues,[]);assert.ok(await p.locator('#hud').isVisible());console.log('Portable offline pass');
}finally{await b.close()}})().catch(e=>{console.error(e.message.slice(0,440));process.exitCode=1})
