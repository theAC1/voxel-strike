'use strict';
/* ---------------- Start, Hauptschleife, Spielstart-Abläufe ---------------- */
let lastT=0,renderT=0,simAcc=0,loadCb=null,bgWorker=null;
const SIM_DT=1/60;
const freshSeed=()=>(Math.random()*0x7fffffff)|0;

function beginLoading(text,cb){
  state='loading';loadCb=cb;
  setHudVisible(false);showLoading(text);
}
function enterPlay(){
  state='playing';
  showScreen(null);
  if(NET.headless){
    setHudVisible(false);
    if(typeof lanShowHeadlessDash==='function')lanShowHeadlessDash(true);
    return;
  }
  setHudVisible(true);
  lockPointer();
  showBanner(G.mode==='waves'?'VOXEL STRIKE':MODES[G.mode].name.toUpperCase(),mod('startBanner',G.wave?'Weiter geht es mit Welle '+(G.wave+1):'Die erste Welle kommt gleich – such dir Ausrüstung · I = Inventar'),3600);
}
/* Neuen Lauf beginnen (Einzelspieler oder Host), optional aus einem Spielstand */
function beginRun(seed,save,mode){
  initAudio();
  G.mode=save?(has(MODES,save.mode)?save.mode:'waves'):(has(MODES,mode)?mode:'waves');
  newRun(seed);
  if(save){
    restoreGame(save);
    if(rule('saves')==='suspend')deleteSave('run');                 /* unterbrochene Runde lässt sich nur einmal fortsetzen */
  }else if(mod('startLoot',true))spawnLoot([{k:'weapon',w:{id:'rifle',rar:0,affix:null,lvl:0}},{k:'ammo'},{k:'shard',n:15}],P.x+1.5,P.y+1,P.z+1.5);
  G.interT=save?10:rule('firstT');
  fire('start',!!save);
  beginLoading('Welt wird aufgebaut …',enterPlay);
}
const menuSeed=()=>edits.size?freshSeed():worldSeed;       /* unberührte Menüwelt direkt weiterverwenden */
function startSolo(mode){NET.mode='solo';NET.id=1;beginRun(menuSeed(),null,mode);}
function continueGame(){
  const d=latestSave();
  if(!d)return;
  NET.mode='solo';NET.id=1;
  beginRun(d.seed>>>0,d);
}
function loadSlot(id){
  const d=readSave(id);
  if(!d){toast('Spielstand ist leer oder beschädigt');return;}
  NET.mode='solo';NET.id=1;
  beginRun(d.seed>>>0,d);
}
function hostGame(useSave,mode,opts){
  initAudio();
  const save=useSave?latestSave():null;
  if(useSave&&!save){setMpStatus('Es gibt noch keinen Spielstand.',true);return;}
  const gm=save?(has(MODES,save.mode)?save.mode:'waves'):(has(MODES,mode)?mode:'waves');
  const hl=!!(opts&&opts.headless);
  const maxP=gm==='vs'?clamp((opts&&opts.maxPlayers)||12,NET_PVP_MIN,NET_PVP_MAX):NET_COOP_MAX;
  NET.headless=hl;NET.maxPlayers=maxP;
  NET.hzNow=NET.hzPref>0?clamp(NET.hzPref,NET_MIN_HZ,NET_MAX_HZ):60;
  let addr='';
  if(typeof lanPrepareHost==='function'){
    const r=lanPrepareHost(gm,maxP,hl);
    if(r&&r.err){NET.headless=false;setMpStatus(r.err,true);return;}
    if(r&&r.addr)addr=r.addr;
  }
  setMpStatus(hl?'Starte dedizierten Server …':'Verbinde mit dem Server …');
  netConnect(addr,'host',err=>{
    if(err){NET.headless=false;setMpStatus(err.message+(typeof lanHasNative==='function'&&lanHasNative()?'':' Starte start-multiplayer.bat auf diesem PC und öffne das Spiel über http://localhost:8080.'),true);return;}
    NET.mode='host';
    setMpStatus('');
    beginRun(save?save.seed>>>0:menuSeed(),save,gm);
    if(!hl)toast(typeof lanHasNative==='function'&&lanHasNative()
      ?'Hotspot-Spiel aktiv – QR-Code & Adresse im Menü (II)'
      :'Spiel gehostet – die Einladungsadresse steht im Menü (Esc)');
  });
}
function joinGame(){
  initAudio();
  setMpStatus('Verbinde …');
  netConnect(UI.mpAddr.value,'join',err=>{
    if(err){setMpStatus(err.message,true);return;}
    NET.mode='client';
    setMpStatus('');
    state='loading';loadCb=null;
    showLoading('Warte auf die Welt des Hosts …');
    setTimeout(()=>{
      if(NET.mode==='client'&&!NET.ready){netClose();NET.mode='solo';state='menu';showScreen('multi');setMpStatus('Der Host antwortet nicht.',true);}
    },9000);
  });
}
function lanLaunchHostVs(){hostGame(false,'vs',typeof lanHostOpts==='function'?lanHostOpts('vs'):null);}
function bindMenu(){
  UI.btnNew.addEventListener('click',()=>openModeScreen('solo'));
  UI.btnContinue.addEventListener('click',continueGame);
  if(UI.btnVsSolo)UI.btnVsSolo.addEventListener('click',()=>{sfx('ui');if(typeof openVsLobby==='function')openVsLobby('solo');});
  UI.btnHostNew.addEventListener('click',()=>openModeScreen('host'));
  if(UI.btnHostVs)UI.btnHostVs.addEventListener('click',()=>{sfx('ui');if(typeof openVsLobby==='function')openVsLobby('host');else lanLaunchHostVs();});
  UI.btnHostLoad.addEventListener('click',()=>hostGame(true,null,typeof lanHostOpts==='function'?lanHostOpts('waves'):null));
  UI.btnJoin.addEventListener('click',joinGame);
  UI.btnResume.addEventListener('click',resumeGame);
  UI.btnInv.addEventListener('click',()=>{if(state!=='paused'||P.dead)return;state='playing';openInventory();});
  UI.btnQuit.addEventListener('click',()=>location.reload());
  UI.btnAgain.addEventListener('click',()=>location.reload());
}

/* ---------- Hauptschleife ---------- */
function tick(dt,skipNet){
  if(state==='loading'){
    const pending=meshSome(NET.headless?64:14,P.x,P.z);
    if(loadCb){
      setLoadProgress(1-pending/chunks.length);
      if(!pending){const cb=loadCb;loadCb=null;cb();}
    }
  }else if(!NET.headless)meshSome(state==='menu'?(isTouchActive()?6:9):(isTouchActive()?3:5),P.x,P.z);
  const mp=NET.mode!=='solo';
  if(state!=='paused'||mp)time+=dt;
  if(state==='menu')yaw+=dt*.04;
  if(state==='playing'||(state==='paused'&&mp))simUpdate(dt,skipNet);
  else if(state==='over'){updateFx(dt);updateCamera(dt,0);}
}
function frame(now){
  requestAnimationFrame(frame);
  const rawDt=clamp((now-lastT)/1000,0,.066);
  lastT=now;
  if(!worldReady)return;
  NET.avgFrameMs+=(rawDt*1000-NET.avgFrameMs)*.08;
  /* Feste 60-Hz-Simulation · Netz-Takt dynamisch 30–120 Hz */
  const hiNet=NET.mode!=='solo'&&NET.hzNow>60;
  simAcc=Math.min(simAcc+rawDt,SIM_DT*4);
  if(Math.abs(simAcc-SIM_DT)<.002)simAcc=SIM_DT;
  let steps=0;
  while(simAcc>=SIM_DT&&steps<4){
    simAcc-=SIM_DT;lastDt=SIM_DT;
    tick(SIM_DT,hiNet);
    steps++;
  }
  if(hiNet&&state==='playing')netTick(rawDt);
  /* Dedizierter Headless-Host: 3D-Rendering komplett aus (0 % GPU, kühles Tablet, volle Netz-Power) */
  if(NET.headless&&state==='playing'){
    if(typeof lanUpdateHeadlessDash==='function')lanUpdateHeadlessDash(rawDt);
    return;
  }
  fire('frame',rawDt);                  /* läuft auch im Menü und in der Pause (z. B. Musik) */
  if(SET.fpsCap>0&&now-renderT<(1000/SET.fpsCap-1.5))return;
  renderT=now;
  const rt0=performance.now();
  const alpha=state==='playing'?clamp(simAcc/SIM_DT,0,1):1;
  render(alpha);
  if(typeof updateDRS==='function')updateDRS(rawDt,performance.now()-rt0);
  updateHUD(rawDt);
}
/* Hintergrund- & Hochfrequenz-Worker (8 ms = bis 120 Hz für Headless-Host & Hintergrund-Tabs) */
function startBackgroundTicker(){
  try{
    const url=URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),8)'],{type:'text/javascript'}));
    bgWorker=new Worker(url);
    let bgT=0,bgAcc=0;
    bgWorker.onmessage=()=>{
      if(NET.mode==='solo'||!worldReady||(state!=='playing'&&state!=='paused')){bgT=0;bgAcc=0;return;}
      const now=performance.now();
      if(!bgT){bgT=now;return;}
      const dt=clamp((now-bgT)/1000,0,.066);bgT=now;
      if(document.hidden){
        bgAcc=Math.min(bgAcc+dt,SIM_DT*4);
        let n=0;
        while(bgAcc>=SIM_DT&&n<4){bgAcc-=SIM_DT;time+=SIM_DT;simUpdate(SIM_DT,true);n++;}
        netTick(dt);
      }else if(NET.headless&&NET.hzNow>60&&state==='playing'){
        /* Auf 60-Hz-Tablets erreicht der Headless-Server dank 8-ms-Worker trotzdem echte 90–120 Hz */
        netTick(dt);
      }
    };
  }catch(e){console.warn('Hintergrund-Takt nicht verfügbar:',e.message);}
}
function showFatal(msg){
  const d=document.createElement('div');
  d.style.cssText='position:fixed;inset:0;z-index:99;display:flex;align-items:center;justify-content:center;padding:30px;background:#05070b;color:#ff8b7a;font:16px Segoe UI,sans-serif;text-align:center';
  d.textContent='VOXEL STRIKE konnte nicht starten: '+msg;
  document.body.append(d);
}
function init(){
  try{
    loadSettings();
    initGL();initBatches();initChunks();initUI();initInventory();bindInput();bindMenu();onResize();
    genWorld(freshSeed());rebuildMinimap();
    giveStartKit();
    const s=spawnPoint();
    resetPlayer(s[0],s[1]+7,s[2]);
    pitch=-.18;yaw=.6;G.dayT=.10;fovCur=SET.fov;
    meshSome(260,P.x,P.z);
    worldReady=true;state='menu';
    showScreen('main');
    startBackgroundTicker();
    requestAnimationFrame(t=>{lastT=t;requestAnimationFrame(frame);});
  }catch(err){
    console.error(err);
    showFatal(err&&err.message?err.message:String(err));
  }
}
window.addEventListener('load',init);
