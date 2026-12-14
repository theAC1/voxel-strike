'use strict';
/* Spielpakete gegeneinander testen. Für den APK-Client die Dateien aus assets/www verwenden. */
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {once}=require('node:events');
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core');
const {createRelay}=require('../../online/relay.cjs');
const desktop=path.resolve(process.env.WEB_FILE||'dist/voxel-strike.html');
const mobile=path.resolve(process.env.APK_WEB||'index.html');
async function play(origin){
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist','--no-sandbox']});
  const errors=[];
  async function setup(file,touch){
    const page=await browser.newPage({hasTouch:touch,viewport:touch?{width:740,height:360}:{width:1152,height:648},
      ignoreHTTPSErrors:new URL(origin).hostname==='localhost'});
    page.on('pageerror',err=>errors.push(err.message));
    await page.addInitScript(touch=>{
      localStorage.setItem('voxelstrike.autoUpdate','0');
      if(touch)window.AndroidLan={available:()=>true,startServer:()=>{throw Error('Online darf keinen Hotspot starten');}};
    },touch);
    await page.goto(pathToFileURL(file).href);
    await page.waitForFunction(()=>worldReady);
    await page.evaluate(touch=>{SET.touchMode=touch?'on':'off';SET.fpsCap=30;SET.bloom=false;SET.scale=.6;SET.dist=80;onResize();},touch);
    await page.click('[data-go=multi]');
    await page.click('#mpOnline');
    await page.fill('#relayAddress',origin);
    return page;
  }
  try{
    const [pc,phone]=await Promise.all([setup(desktop,false),setup(mobile,true)]);
    await pc.click('#btnHostNew');await pc.click('[data-mode=expedition]');await pc.click('#clsGo');
    await pc.waitForFunction(()=>state==='playing'||!!UI.mpStatus.classList.contains('alert-error'));
    assert.equal(await pc.evaluate(()=>NET.mode), 'host',await pc.textContent('#mpStatus'));
    const [code,url,seed]=await pc.evaluate(()=>{pauseGame();return [NET.online.code,onlineInvitation(),worldSeed];});
    assert.equal(await pc.textContent('#inviteBox .invite-code'),code);
    await phone.tap('#relayRefresh');await phone.waitForFunction(()=>UI.onlineRooms.textContent.includes('Keine öffentlichen'));
    await phone.fill('#mpCode',code.toLowerCase());await phone.tap('#btnJoin');await phone.tap('#clsGo');
    await phone.waitForFunction(()=>state==='playing'&&NET.ready&&NET.ping!==null);
    assert.deepEqual(await phone.evaluate(()=>[NET.online.code,worldSeed,WX,NET.id]),[code,seed,416,2]);
    await pc.waitForFunction(()=>NET.players.size===1);
    await pc.evaluate(()=>emitEv('edits',{l:[bIdx(301,55,274),B.LAMP]}));
    await phone.waitForFunction(()=>getB(301,55,274)===B.LAMP);
    console.log('OK  PC hostet, Touch-Gast tritt per Code bei, gleicher Seed, Laterne und Ping');
    const old=await phone.evaluate(()=>{const id=NET.id;PR.shards=137;NET.ws.close();return id;});
    await phone.waitForFunction(()=>NET.recovery);
    await phone.waitForFunction(()=>NET.ready&&!NET.recovery&&state==='playing');
    assert.deepEqual(await phone.evaluate(()=>[NET.id,PR.shards,NET.online.code]),[old,137,code]);
    console.log('OK  Rückkehr in dieselbe Expedition mit Ausrüstung');
    const web=await browser.newPage({ignoreHTTPSErrors:new URL(origin).hostname==='localhost'});
    web.on('pageerror',err=>errors.push(err.message));
    await web.goto(url);await web.waitForFunction(()=>worldReady&&currentScreen==='multi');
    assert.deepEqual(await web.evaluate(()=>[ONLINE.on,UI.mpCode.value,UI.relayAddress.value]),[true,code,origin]);
    await web.close();
    await pc.evaluate(()=>returnToTitle());await phone.waitForFunction(()=>currentScreen==='message');
    await phone.evaluate(()=>returnToTitle());
    await phone.evaluate(()=>{showScreen('multi');UI.mpPublic.click();VS_CFG.bots=0;hostGame(false,'vs',{headless:true,maxPlayers:8});});
    await phone.waitForFunction(()=>NET.mode==='host'&&state==='playing'&&NET.headless);
    await pc.evaluate(()=>showScreen('multi'));await pc.click('.public-room');
    await pc.waitForFunction(()=>NET.ready&&state==='playing'&&isVs());
    assert.equal(await pc.evaluate(()=>NET.online.code),await phone.evaluate(()=>NET.online.code));
    assert.deepEqual(errors,[]);
    console.log('OK  Einladungslink, Hostwechsel, Touch als dedizierter Arena-Host, PC über öffentliche Liste');
  }finally{await browser.close();}
}
(async()=>{
  if(process.env.RELAY_TEST_URL)return play(process.env.RELAY_TEST_URL);
  const srv=createRelay({game:fs.readFileSync(desktop)});
  srv.listen(0,'127.0.0.1');await once(srv,'listening');
  try{await play('http://127.0.0.1:'+srv.address().port);}finally{srv.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
