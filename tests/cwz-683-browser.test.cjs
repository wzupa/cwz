const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
let browser,server,url;
before(async()=>{
 const html=fs.readFileSync(path.join(__dirname,'../CWZ_v6_8_3.html'));
 server=http.createServer((req,res)=>{res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html)});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 url='http://127.0.0.1:'+server.address().port+'/';
 browser=await chromium.launch({headless:true,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required'],...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
});
after(async()=>{if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve))});
async function open(hash,pool){
 const context=await browser.newContext({viewport:{width:393,height:851}});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(pool=>{
  localStorage.setItem('cw-groups-settings-v1',JSON.stringify({selected:pool,fields:{charWpm:'60',effWpm:'60',tone:'650',mode:'custom',prefix:false}}));
  window.SpeechRecognition=undefined;window.webkitSpeechRecognition=undefined;
 },pool);
 await page.goto(url+'#'+hash);return {context,page,errors};
}
test('settings preserve separate BT, equals, VA, accents and question mark',async()=>{
 const {context,page,errors}=await open('settings',['<BT>','=']);
 try{
  assert.deepEqual(await page.evaluate(()=>getSettings().pool),['<BT>','=']);
  assert.equal(await page.locator('[data-character="<BT>"]').getAttribute('aria-pressed'),'true');
  await page.locator('[data-character="<VA>"]').click();
  await page.locator('[data-character="?"]').click();
  await page.locator('[data-character="È"]').click();
  assert.deepEqual(await page.evaluate(()=>getSettings().pool),['<BT>','=','<VA>','?','È']);
  assert.equal(await page.locator('[data-character="<SK>"]').count(),0);
  assert.deepEqual(errors,[]);
 }finally{await context.close()}
});
test('written prosign uses one cell and incomplete group is validated on advance',async()=>{
 const {context,page,errors}=await open('groups',['<BT>','=']);
 try{
  await page.locator('#groupLength').selectOption('3');await page.locator('#generate').click();
  assert.equal(await page.evaluate(()=>state.groups[0].length),3);
  assert.equal(await page.evaluate(()=>state.groups[0].every(x=>x==='<BT>'||x==='=')),true);
  const cells=page.locator('#answerGrid .cw-cell');
  await cells.nth(0).fill('<BT>');await cells.nth(1).fill('=');
  assert.deepEqual(await page.evaluate(()=>state.answers[0]),['<BT>','=','']);
  await cells.nth(2).focus();await cells.nth(2).press('ArrowRight');
  assert.equal(await page.locator('#answerGrid .cw-group').first().getAttribute('data-validated'),'1');
  assert.equal(await cells.nth(0).evaluate(x=>x.classList.contains('cw-correct')),true);
  assert.equal(await cells.nth(2).evaluate(x=>x.classList.contains('cw-wrong')),true);
  assert.deepEqual(errors,[]);
 }finally{await context.close()}
});
test('free listening repeats, stops immediately, leaves exercise history untouched',async()=>{
 const {context,page,errors}=await open('listen',['K']);
 try{
  await page.locator('#listenChar').selectOption('<BT>');
  await page.locator('#listenPlay').click();
  await page.waitForFunction(()=>document.getElementById('listenStatus').textContent.includes('Ascolto continuo'));
  await page.waitForTimeout(500);
  assert.equal(await page.locator('#listenStop').isEnabled(),true);
  await page.locator('#listenStop').click();
  assert.equal(await page.evaluate(()=>listenPlayback.ctx===null&&listenPlayback.active.size===0&&listenPlayback.timer===null),true);
  await page.locator('#listenModeText').click();
  await page.locator('#listenText').fill('CQ <VA> = ?');
  await page.locator('#listenPlay').click();
  await page.waitForFunction(()=>document.getElementById('listenStatus').textContent.includes('Ascolto continuo'));
  await page.locator('[data-route="home"]').click();
  await page.waitForFunction(()=>listenPlayback.ctx===null&&listenPlayback.timer===null);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('cwz-history-v1')||'[]').length),0);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('cwz-voice-history-v1')||'[]').length),0);
  assert.deepEqual(errors,[]);
 }finally{await context.close()}
});
test('voice single prosign is scored as one character; equivalent equals is accepted',async()=>{
 const {context,page,errors}=await open('voice',['<BT>']);
 try{
  await page.locator('#voiceStart').click();
  await page.locator('#voiceAnswer').waitFor({state:'visible'});
  await page.waitForFunction(()=>!document.getElementById('voiceAnswer').disabled);
  await page.locator('#voiceAnswer').fill('=');
  await page.locator('#voiceConfirm').click();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('cwz-voice-history-v1')||'[]').length===1);
  const row=await page.evaluate(()=>JSON.parse(localStorage.getItem('cwz-voice-history-v1'))[0]);
  assert.equal(row.expected,'<BT>');assert.equal(row.answer,'=');assert.equal(row.correct,true);
  assert.deepEqual(errors,[]);
 }finally{await context.close()}
});

test('listen mode buttons and paired controls persist independently of exercises',async()=>{
 const {context,page,errors}=await open('listen',['K']);
 try{
  assert.equal(await page.locator('#listenModeSingle').getAttribute('aria-pressed'),'true');
  await page.locator('#listenModeText').click();
  assert.equal(await page.locator('#listenText').isVisible(),true);
  assert.equal(await page.locator('#listenModeText').getAttribute('aria-pressed'),'true');
  await page.locator('#listenModeSingle').click();
  assert.equal(await page.locator('#listenChar').isVisible(),true);
  assert.equal(await page.locator('#listenPauseNumber').inputValue(),'0.5');
  for(const [id,v] of [['listenCharWpm','25'],['listenEffWpm','15'],['listenTone','720'],['listenPause','1.2']]){
   const field=page.locator('#'+id+'Number');await field.fill(v);await field.press('Tab');assert.equal(await page.locator('#'+id).inputValue(),v);
  }
  await page.locator('#listenTone').evaluate(x=>{x.value='810';x.dispatchEvent(new Event('input',{bubbles:true}))});
  assert.equal(await page.locator('#listenToneNumber').inputValue(),'810');
  await page.reload();
  for(const [id,v] of [['listenCharWpm','25'],['listenEffWpm','15'],['listenTone','810'],['listenPause','1.2']])assert.equal(await page.locator('#'+id+'Number').inputValue(),v);
  assert.equal(await page.locator('#tone').inputValue(),'650');
  await page.locator('#listenPlay').click();await page.waitForFunction(()=>document.getElementById('listenStatus').textContent.includes('810 Hz'));
  assert.equal(await page.locator('#listenPauseNumber').isDisabled(),true);
  await page.locator('#listenStop').click();assert.equal(await page.locator('#listenPauseNumber').isEnabled(),true);
  assert.deepEqual(errors,[]);
 }finally{await context.close()}
});

test('restart from selected group keeps answers and seeks to exact group start',async()=>{
 const {context,page,errors}=await open('groups',['K','M']);
 try{
  await page.locator('#groupLength').selectOption('5');await page.locator('#generate').click();
  const cells=page.locator('#answerGrid .cw-cell');await cells.nth(0).fill('K');await cells.nth(7).focus();
  assert.equal(await page.locator('#playGroup').innerText(),'↻ 2');
  await page.locator('#playGroup').click();
  assert.equal(await page.evaluate(()=>state.offset===state.groupStarts[1]&&state.answers[0][0]==='K'),true);
  assert.equal(await page.evaluate(()=>state.events.some(e=>e.start===state.groupStarts[1])),true);
  await page.locator('#stop').click();assert.equal(await page.evaluate(()=>state.offset),0);
  assert.deepEqual(errors,[]);
 }finally{await context.close()}
});

test('compact toolbar uses pause icon and final regenerate button',async()=>{
 const {context,page,errors}=await open('groups',['K','M']);
 try{
  await page.locator('#generate').click();
  assert.equal(await page.locator('#pause').innerText(),'⏸');
  assert.equal(await page.locator('#groupPlaybackBar button').last().getAttribute('id'),'newGroupExercise');
  const before=await page.evaluate(()=>state.sessionId);
  await page.locator('#newGroupExercise').click();
  assert.notEqual(await page.evaluate(()=>state.sessionId),before);
  assert.equal(await page.locator('#pause').innerText(),'⏸');
  assert.equal(await page.evaluate(()=>state.answers.every(row=>row.every(x=>!x))),true);
  assert.deepEqual(errors,[]);
 }finally{await context.close()}
});
