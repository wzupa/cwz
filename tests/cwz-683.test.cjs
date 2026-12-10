const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../CWZ_v6_8_3.html'),'utf8');
const scripts=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].map(m=>m[1]);
test('all scripts parse',()=>{assert.equal(scripts.length,3);for(const script of scripts)new Function(script)});
const s=scripts[0],v=scripts[1];
const map=s.slice(s.indexOf('const morse='),s.indexOf('const state={answers:'));
const timing=s.match(/function timing\(s\)\{[^\n]*\}/)[0];
const loop=s.slice(s.indexOf('// CWZ_LISTEN_PURE_START'),s.indexOf('// CWZ_LISTEN_PURE_END'));
const voice=v.slice(v.indexOf(' const words='),v.indexOf(' const BrowserSpeech='));
const parser=v.slice(v.indexOf(' function parseSequence(text){'),v.indexOf(' function showPartial(text){'));
const a=new Function(map+'\n'+timing+'\n'+loop+'\n'+voice+'\n'+parser+'\nreturn {morse,alphabet,PROSIGNS,modePool,morseEqual,parseMorseText,makeLoopTimeline,parseSequence,timing};')();
test('BT and equals remain distinct tokens with equivalent Morse; VA and question mark are present',()=>{
 assert.equal(a.morse['<BT>'],'-...-');assert.equal(a.morse['='],'-...-');
 assert.ok(a.alphabet.includes('<BT>')&&a.alphabet.includes('='));
 assert.equal(a.morse['<VA>'],'...-.-');assert.equal(a.PROSIGNS.includes('<SK>'),false);
 assert.equal(a.morse['?'],'..--..');assert.equal(a.morseEqual('<BT>','='),true);
 assert.equal(a.morseEqual('<AR>','+'),true);assert.equal(a.morseEqual('<VA>',''),false);
 assert.equal(a.morseEqual('A','B'),false);
});
test('accented letters and explicit prosign text tokenization',()=>{
 assert.deepEqual(a.modePool('accents'),['À','È','É','Ì','Ò','Ù']);
 assert.deepEqual(a.parseMorseText('BT <BT> =\nCaffè?'),['B','T',' ','<BT>',' ','=',' ','C','A','F','F','È','?']);
 assert.throws(()=>a.parseMorseText('<SK>'));assert.throws(()=>a.parseMorseText(''));
});
test('spoken aliases, typed prosigns, NATO and omissions',()=>{
 assert.deepEqual(a.parseSequence('prosign Bravo Tango uguale punto interrogativo e acuta'),['<BT>','=','?','É']);
 assert.deepEqual(a.parseSequence('<VA> <BT> = È ?'),['<VA>','<BT>','=','È','?']);
 assert.deepEqual(a.parseSequence('Bravo Tango'),['B','T']);
 assert.deepEqual(a.parseSequence('Kilo Passo Punto e virgola'),['K','',';']);
 assert.deepEqual(a.parseSequence('X-ray ?'),['X','?']);
});
test('loop timing: one atomic symbol and Farnsworth gaps',()=>{
 const settings={c:20,e:10,extra:0};
 assert.deepEqual(a.makeLoopTimeline(['<BT>'],settings),a.makeLoopTimeline(['='],settings));
 assert.equal(a.makeLoopTimeline(['<VA>'],settings).events.length,6);
 const x=a.makeLoopTimeline(['E','E'],settings),y=a.makeLoopTimeline(['E',' ','E'],settings);
 assert.ok(y.events[1].start>x.events[1].start);
 assert.ok(Math.abs(x.events[0].end-1.2/20)<1e-8);
});

test('repeat pause is additional and defaults to half a second in both modes',()=>{
 for(const tokens of [['K'],['C','Q',' ','<VA>']]){
  const settings={c:20,e:10,extra:0};
  const d=a.makeLoopTimeline(tokens,settings),half=a.makeLoopTimeline(tokens,{...settings,repeatPause:0.5}),long=a.makeLoopTimeline(tokens,{...settings,repeatPause:2});
  assert.deepEqual(d,half);assert.deepEqual(half.events,long.events);assert.ok(Math.abs(long.duration-half.duration-1.5)<1e-8);
  assert.ok(Math.abs(half.duration-half.events.at(-1).end-(tokens.length===1?a.timing(settings).charGap:a.timing(settings).wordGap)-0.5)<1e-8);
 }
});
