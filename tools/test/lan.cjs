/* node tools/test/lan.cjs · echter WebSocket-Relay auf Loopback, Node ab 22.
   Optional mit PLAYWRIGHT_CORE und CHROME auch zwei getrennte Spielinstanzen. */
'use strict';
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const net=require('node:net');
const {once}=require('node:events');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
async function localServer(){
  const probe=net.createServer();
  probe.listen(0,'127.0.0.1');await once(probe,'listening');
  const port=String(probe.address().port);
  await new Promise(ok=>probe.close(ok));
  const proc=spawn(process.execPath,['server.js'],{cwd:root,env:{...process.env,PORT:port,VOXEL_BIND:'127.0.0.1'},stdio:['ignore','pipe','inherit']});
  try{
    await Promise.race([once(proc.stdout,'data'),once(proc,'exit').then(()=>{throw Error('LAN-Server nicht gestartet');})]);
    proc.stdout.resume();
    return {proc,addr:'127.0.0.1:'+port};
  }catch(e){proc.kill();throw e;}
}
async function open(addr,msg){
  const ws=new WebSocket('ws://'+addr);
  const inbox=[];
  let receive=null;
  ws.onmessage=e=>{
    const m=JSON.parse(e.data);
    if(receive)receive(m);else inbox.push(m);
  };
  const read=async t=>{
    const m=inbox.length?inbox.shift():await new Promise((ok,fail)=>{
      const timer=setTimeout(()=>fail(Error('Zeitlimit für '+t)),3500);
      receive=v=>{receive=null;clearTimeout(timer);ok(v);};
    });
    assert.equal(m.t,t,JSON.stringify(m));
    return m;
  };
  await once(ws,'open');
  ws.send(JSON.stringify(msg));
  return {ws,read};
}
async function relay(addr){
  const url='http://'+addr;
  for(const file of ['/','/assets/wordmark.svg','/assets/mode-waves.webp']){
    const r=await fetch(url+file);assert.equal(r.status,200,file);await r.arrayBuffer();
  }
  const host=await open(addr,{t:'host',max:2});
  await host.read('hosted');
  const duplicate=await open(addr,{t:'host'});await duplicate.read('error');duplicate.ws.close();
  const guest={t:'join',name:'Gleich'};
  const a=await open(addr,guest);
  const joined=await a.read('joined');
  assert.ok(joined.resume?.length>20);
  const join=await host.read('join');
  assert.equal(join.from,joined.id);assert.equal(join.resume,undefined);
  const key={...guest,resume:joined.resume};
  const unknown=await open(addr,{...guest,resume:'kein-sitz'});
  assert.ok((await unknown.read('error')).expired);unknown.ws.close();
  const full=await open(addr,guest);await full.read('error');full.ws.close();
  // Rückkehr vor dem Schliessen des alten Sockets, bei voller Belegung.
  let b=await open(addr,key);
  assert.deepEqual(await b.read('joined'),joined);
  assert.equal((await host.read('leave')).from,joined.id);
  assert.equal((await host.read('join')).from,joined.id);
  b.ws.close();await host.read('leave');
  const other=await open(addr,guest);
  assert.notEqual((await other.read('joined')).id,joined.id);
  await host.read('join');other.ws.close();await host.read('leave');
  b=await open(addr,key);
  assert.deepEqual(await b.read('joined'),joined);await host.read('join');
  host.ws.close();await b.read('hostgone');b.ws.close();
  const next=await open(addr,{t:'host'});await next.read('hosted');
  const expired=await open(addr,key);
  assert.ok((await expired.read('error')).expired);expired.ws.close();
  next.ws.close();await once(next.ws,'close');
  console.log('OK  LAN · Dateien, volle Lobby, gleichnamige Gäste, Rückkehr, Raumwechsel');
}
async function play(addr,mode){
  const {chromium}=require(process.env.PLAYWRIGHT_CORE);
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist','--no-sandbox']});
  const errors=[];
  try{
    const setup=async()=>{
      const page=await browser.newPage({viewport:{width:740,height:380},hasTouch:true});
      page.on('pageerror',e=>errors.push(e.message));
      await page.goto('http://'+addr+'/');
      await page.waitForFunction(()=>worldReady);
      await page.evaluate(()=>{SET.touchMode='on';SET.fpsCap=30;SET.bloom=false;SET.scale=.6;SET.dist=65;onResize();});
      return page;
    };
    const [host,guest]=await Promise.all([setup(),setup()]);
    await host.evaluate(mode=>{SET.name='Gastgeber';VS_CFG.sub='tdm';VS_CFG.bots=0;hostGame(false,mode);},mode);
    await host.waitForFunction(()=>state==='playing'&&NET.mode==='host');
    await guest.evaluate(()=>{SET.name='Reisende';UI.mpAddr.value='';joinGame();});
    await guest.waitForFunction(()=>NET.ready&&state==='playing');
    await host.waitForFunction(()=>NET.players.size===1&&PF.pc.size===1);
    if(mode==='vs'){
      await host.evaluate(()=>{VS.kills[2]=5;VS.deaths[2]=2;});
      await guest.waitForFunction(()=>G.kills===5&&VS.deaths[NET.id]===2);
      const first=await guest.evaluate(()=>{
        const values=[NET.id,NET.round,vsTeamOf(NET.id),G.kills,VS.deaths[NET.id]];
        NET.ws.close();return values;
      });
      await guest.waitForFunction(()=>!!NET.recovery);
      await guest.waitForFunction(()=>NET.ready&&!NET.recovery&&state==='playing'&&NET.players.size);
      assert.deepEqual(await guest.evaluate(()=>[NET.id,NET.round,vsTeamOf(NET.id),G.kills,VS.deaths[NET.id]]),first);
      await guest.evaluate(()=>{G.score=999;NET.ws.close();});
      await host.waitForFunction(()=>NET.players.size===0);
      await host.evaluate(()=>request('vsReset',{map:VS.map,sub:VS.sub,bots:0,cd:0}));
      await guest.waitForFunction(r=>NET.ready&&NET.round!==r&&state==='playing',first[1]);
      assert.deepEqual(await guest.evaluate(()=>[G.score,G.kills,VS.deaths[NET.id]]),[0,0,0]);
      const leave=()=>host.evaluate(()=>{pauseGame();UI.btnQuit.click();UI.confirmYes.click();});
      const home=page=>page.waitForFunction(()=>currentScreen==='main'&&state==='menu'&&NET.mode==='solo'&&
        !NET.ws&&!bgWorker&&!NET.headless&&!NET.ready&&!NET.players.size&&!NET.resume);
      const firstOpen=await host.evaluate(()=>performance.timeOrigin);
      await leave();
      await guest.waitForFunction(()=>currentScreen==='message');
      await guest.evaluate(()=>UI.msgBtn.click());
      await Promise.all([home(guest),home(host)]);
      await host.evaluate(()=>hostGame(false,'waves',{headless:true}));
      await host.waitForFunction(()=>state==='playing'&&NET.headless&&NET.mode==='host');
      await guest.evaluate(()=>joinGame());
      await guest.waitForFunction(()=>NET.ready&&G.mode==='waves'&&state==='playing');
      await host.waitForFunction(()=>NET.players.size===1);
      assert.equal(await host.evaluate(()=>performance.timeOrigin),firstOpen);
      await host.evaluate(()=>{lanHeadlessBack();UI.confirmYes.click();});
      await home(host);
      await guest.waitForFunction(()=>currentScreen==='message'&&!NET.reconnEl);
      assert.deepEqual(errors,[]);
      console.log('OK  VS · Team und Ergebnis bleiben, Revanche startet bei null');
      console.log('OK  Beide kehren zum Titel zurück und starten sofort einen dedizierten Raum');return;
    }
    const before=await guest.evaluate(()=>{
      PR.lvl=6;PR.shards=421;G.score=721;if(rule('relics'))PR.relics.pact=1;inv.mats[B.PLANK]=31;
      P.armor=35;PR.cls='medic';if(echoActive())ATLAS.bits=3;
      const data=[NET.id,PF.rid,NET.round,P.x,P.z];
      NET.ws.close();return data;
    });
    await guest.waitForFunction(()=>NET.recovery&&state==='loading');
    await host.evaluate(()=>{setBlock(22,42,21,B.PLANK);});
    await guest.waitForFunction(()=>NET.ready&&!NET.recovery&&state==='playing');
    const after=await guest.evaluate(()=>[NET.id,PF.rid,NET.round,P.x,P.z,PR.lvl,PR.shards,G.score,PR.relics.pact||0,inv.mats[B.PLANK],P.armor,PR.cls,ATLAS.bits,getB(22,42,21)===B.PLANK,!!NET.reconnEl]);
    assert.deepEqual(after,[...before,6,421,721,mode==='hardcore'?1:0,31,35,'medic',mode==='expedition'?3:0,true,false]);
    await host.waitForFunction(()=>PF.pc.size===1&&clsOf(2)==='medic'&&(!rule('relics')||RL.pactBy.get(2)===1));
    console.log('OK  '+mode+' · Gast kehrt mit Klasse, Ausrüstung und Karte in die veränderte Welt zurück');
    await guest.evaluate(()=>{
      NET.lastRx=performance.now()-9000;netTick(.02);
      if(!NET.reconnEl)throw Error('Ausfall nicht erkannt');
      if(G.mode==='hardcore')menuBack();else NET.reconnEl.querySelector('button').click();
    });
    await guest.waitForFunction(()=>!NET.recovery&&currentScreen==='message');
    await guest.waitForTimeout(1700);
    assert.equal(await guest.evaluate(()=>!NET.ws&&!NET.reconnTimer&&!NET.reconnEl&&NET.mode==='solo'),true);
    await host.waitForFunction(()=>!NET.players.size);
    assert.deepEqual(errors,[]);
    console.log('OK  Koop · stumme Verbindung erkannt und Wiederverbindung abgebrochen');
  }finally{await browser.close();}
}
(async()=>{
  const local=process.env.LAN_TEST_ADDR?null:await localServer();
  const addr=local?.addr||process.env.LAN_TEST_ADDR;
  try{
    await relay(addr);
    if(process.env.PLAYWRIGHT_CORE)for(const mode of ['expedition','hardcore','vs'])await play(addr,mode);
  }finally{if(local)local.proc.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
