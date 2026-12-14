'use strict';
/* ---------------- Start, Hauptschleife, Spielstart-Abläufe ---------------- */
let lastT=0,renderT=0,hudElapsed=0,simAcc=0,loadCb=null,bgWorker=null,pausedFrame=false;
let nextMenuSeed=null;
const SIM_DT=1/60;
const freshSeed=()=>(Math.random()*0x7fffffff)|0;

function beginLoading(text,cb){
  state='loading';loadCb=cb;
  setHudVisible(false);showLoading(text);
}
function enterPlay(rejoined=false){
  if(NET.mode!=='solo')startBackgroundTicker();
  renderT=hudElapsed=0;
  state='playing';
  showScreen(null);
  if(NET.headless){
    setHudVisible(false);
    if(typeof lanShowHeadlessDash==='function')lanShowHeadlessDash(true);
    return;
  }
  setHudVisible(true);
  fire('enter');
  if(state!=='playing')return;
  lockPointer();
  if(rejoined){showBanner('WIEDER VERBUNDEN','Deine Partie läuft weiter',2100);return;}
  showBanner(G.mode==='waves'?'VOXEL STRIKE':MODES[G.mode].name.toUpperCase(),mod('startBanner',G.wave?'Weiter geht es mit Welle '+(G.wave+1):'Sammle die Ausrüstung vor dem Lager ein'),3600);
}
/* Neuen Lauf beginnen (Einzelspieler oder Host), optional aus einem Spielstand */
function beginRun(seed,save,mode){
  initAudio();
  nextMenuSeed=null;
  G.mode=save?(has(MODES,save.mode)?save.mode:'waves'):(has(MODES,mode)?mode:'waves');
  newRun(seed,save?save.size??CLASSIC_SIZE:EXP_SIZE,!save||save.wideVaults===true);
  if(save){
    restoreGame(save);
    if(rule('saves')==='suspend')consumeSuspend(save);                 /* unterbrochene Runde lässt sich nur einmal fortsetzen */
  }else if(!isVs()){
    /* Das Lager wechselt mit dem Welt-Seed die Seite. Die Startausrüstung liegt auf dem Weg dorthin. */
    yaw=Math.atan2(P.x-EXP.camp.x,P.z-EXP.camp.z);pitch=-.09;
    if(mod('startLoot',true)){
      const dx=-Math.sin(yaw),dz=-Math.cos(yaw);
      spawnLoot([{k:'weapon',w:{id:'rifle',rar:0,affix:null,lvl:0},starter:true,vx:0,vz:0},
        {k:'ammo',vx:dz*1.2,vz:-dx*1.2},{k:'shard',n:15,vx:-dz*1.2,vz:dx*1.2}],P.x+dx*3.6,P.y+.6,P.z+dz*3.6);
    }
  }
  G.interT=save?10:rule('firstT');
  fire('start',!!save);
  beginLoading('Welt wird aufgebaut …',enterPlay);
}
const menuSeed=()=>nextMenuSeed??(edits.size?freshSeed():worldSeed);
/* Beim Verlassen nur den Lauf zurücksetzen. WebGL, Audio und die Oberfläche bleiben
   geladen. Für «Fortsetzen» ist keine zweite zufällige Welt nötig. */
function returnToTitle(){
  if(state==='menu')return;
  if(!G.over){
    if(G.daily)dailyRecord(false);
    profSettle();
  }
  if(isPointerLocked())document.exitPointerLock();
  if(MOB.editing)closeTouchEditor(false);
  if(LAN.dash)lanShowHeadlessDash(false);
  netClose();lanStopServing();
  Object.assign(NET,{headless:false,mode:'solo',id:1,invite:[]});
  setMpStatus('');loadCb=null;
  state='menu';invOpen=invShop=false;invTab='weapons';invView='stats';
  PF.next=DAILY.next=null;
  G.mode='waves';
  setHudVisible(false);setScoreboard(false);
  resetRunState();giveStartKit();
  nextMenuSeed=freshSeed();
  resetMenuCamera();
  dailyRenderCard();
  showScreen('main');
}
function resetMenuCamera(){
  const s=spawnPoint();
  resetPlayer(s[0],s[1]+7,s[2]);
  look=null;pitch=-.18;yaw=.6;G.dayT=.10;fovCur=SET.fov;
  simAcc=hudElapsed=renderT=0;lastT=performance.now();
}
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
  const save=useSave?latestSave(true):null;
  if(useSave&&!save){setMpStatus('Kein LAN-Spielstand vorhanden. Tagesläufe sind nur solo spielbar.',true);return;}
  const gm=save?(has(MODES,save.mode)?save.mode:'waves'):(has(MODES,mode)?mode:'waves');
  const room=onlineSession(gm);
  if(ONLINE.on&&!room)return;
  const hl=!!(opts&&opts.headless);
  const maxP=gm==='vs'?clamp((opts&&opts.maxPlayers)||12,NET_PVP_MIN,NET_PVP_MAX):NET_COOP_MAX;
  NET.headless=hl;NET.maxPlayers=maxP;
  NET.hzNow=NET.hzPref>0?clamp(NET.hzPref,NET_MIN_HZ,NET_MAX_HZ):60;
  let addr='';
  if(!room&&typeof lanPrepareHost==='function'){
    const r=lanPrepareHost(gm,maxP,hl);
    if(r&&r.err){NET.headless=false;setMpStatus(r.err,true);return;}
    if(r&&r.addr)addr=r.addr;
  }
  setMpStatus(hl?'Starte dedizierten Server …':'Verbinde mit dem Server …');
  netConnect(addr,'host',err=>{
    if(err){lanStopServing();NET.headless=false;setMpStatus(err.message+(room||typeof lanHasNative==='function'&&lanHasNative()?'':' Starte start-multiplayer.bat auf diesem PC und öffne das Spiel über http://localhost:8080.'),true);return;}
    NET.mode='host';
    setMpStatus('');
    beginRun(save?save.seed>>>0:menuSeed(),save,gm);
    if(!hl)toast(room?'Online · Code '+room.code+' · Einladung im Pausenmenü':typeof lanHasNative==='function'&&lanHasNative()
      ?'Hotspot-Spiel aktiv – QR-Code & Adresse im Menü (II)'
      :'Spiel gehostet – die Einladungsadresse steht im Menü (Esc)');
  },false,room);
}
function joinGame(){
  initAudio();
  const room=onlineSession();
  if(ONLINE.on&&!room)return;
  setMpStatus('Verbinde …');
  netConnect(UI.mpAddr.value,'join',err=>{
    if(err){setMpStatus(err.message,true);return;}
    NET.mode='client';
    setMpStatus('');
    state='loading';loadCb=null;
    showLoading('Warte auf die Welt des Hosts …');
    const waiting=NET.ws;
    setTimeout(()=>{
      if(NET.ws===waiting&&NET.mode==='client'&&!NET.ready){netClose();NET.mode='solo';state='menu';showScreen('multi');setMpStatus('Der Host antwortet nicht.',true);}
    },9000);
  },false,room);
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
  UI.btnQuit.addEventListener('click',quitRun);
  UI.btnRetry.addEventListener('click',()=>{
    if(NET.mode!=='solo'||!G.over||G.daily||isVs())return;
    PF.next=PR.cls;PF.nextT=performance.now();
    beginRun(freshSeed(),null,G.mode);
  });
  UI.btnAgain.addEventListener('click',returnToTitle);
}

/* ---------- Hauptschleife ---------- */
/* Maximal ein Geländebudget pro Bild, auch wenn mehrere Simulationsschritte nötig sind.
   Während der Moduswahl entsteht die Insel stückweise hinter dem Menü. */
function prepareTerrain(){
  if(graphicsLost&&!NET.headless)return;
  if(state==='loading'){
    const pending=NET.headless?0:meshSome(12,P.x,P.z);
    if(loadCb){
      setLoadProgress(1-pending/chunks.length);
      if(!pending){const cb=loadCb;loadCb=null;cb();}
    }
  }else if(!NET.headless&&dirtyChunks.size&&!UI.tRotate.open){
    meshSome(state==='menu'?4:(isTouchActive()?3:5),P.x,P.z);
  }
}
function tick(dt,skipNet){
  // In einem leeren Raum weder Tag, Timer noch Haltbarkeit der Beute verbrauchen.
  if(NET.headless&&!NET.players.size)return;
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
  if(!worldReady||(document.hidden&&bgWorker&&NET.mode!=='solo'))return;
  prepareTerrain();
  NET.avgFrameMs+=(rawDt*1000-NET.avgFrameMs)*.08;
  /* Feste 60-Hz-Simulation · Netz-Takt dynamisch 30–120 Hz */
  const hiNet=NET.mode!=='solo'&&NET.hzNow>60;
  simAcc=Math.min(simAcc+rawDt,SIM_DT*4);
  /* Nur Rundungsfehler ausgleichen. Eine Toleranz von 2 ms beschleunigte die Welt bei 66 Hz. */
  if(Math.abs(simAcc-SIM_DT)<1e-9)simAcc=SIM_DT;
  let steps=0;
  while(simAcc>=SIM_DT&&steps<4){
    simAcc-=SIM_DT;lastDt=SIM_DT;
    tick(SIM_DT,hiNet);
    steps++;
  }
  /* Nur eine Uhr treibt das Netz. Der Worker übernimmt versteckte Tabs und schnelle dedizierte Hosts. */
  if(hiNet&&(state==='playing'||state==='paused')&&!(bgWorker&&(document.hidden||NET.headless)))netTick(rawDt);
  /* Ein dedizierter Server braucht auch nach Rundenende keine 3D-Ansicht. */
  if(NET.headless&&state==='playing'){
    if(typeof lanUpdateHeadlessDash==='function')lanUpdateHeadlessDash(rawDt);
    return;
  }
  fire('frame',rawDt);                  /* läuft auch im Menü und in der Pause (z. B. Musik) */
  /* Das Titelbild deckt die Leinwand vollständig ab. Musik und Tageswechsel laufen weiter. */
  if(graphicsLost||UI.tRotate.open||state==='loading'||NET.headless)return;
  if(currentScreen==='skins'){renderStudio();return;}
  if(state==='menu'&&!MOB.editing&&(isTouchActive()||UI.menu.classList.contains('is-main')))return;
  /* Ohne laufende Simulation bleibt das letzte Bild unter dem Menü stehen.
     HTML, Musik und Netzwerk behalten ihren eigenen Takt. */
  const still=state==='paused'&&NET.mode==='solo'&&!MOB.editing;
  if(still&&pausedFrame&&!dirtyChunks.size)return;
  if(!still)pausedFrame=false;
  hudElapsed+=rawDt;
  const cap=state==='menu'||state==='over'||(state==='paused'&&NET.mode==='solo')?Math.min(SET.fpsCap||24,24):SET.fpsCap;
  const period=cap?1000/cap:0;
  if(period&&now-renderT<period-.5)return;
  /* Restzeit behalten, damit z.B. 60 Bilder auf 144-Hz-Bildschirmen nicht zu 48 werden. */
  renderT=period?now-((now-renderT+.5)%period)+.5:now;
  const rt0=performance.now();
  const alpha=state==='playing'?clamp(simAcc/SIM_DT,0,1):1;
  render(alpha);
  pausedFrame=still&&!dirtyChunks.size;
  if(typeof updateDRS==='function')updateDRS(rawDt,performance.now()-rt0);
  updateHUD(Math.min(hudElapsed,.15));hudElapsed=0;
}
/* Hintergrund- & Hochfrequenz-Worker (8 ms = bis 120 Hz für Headless-Host & Hintergrund-Tabs) */
function startBackgroundTicker(){
  if(bgWorker)return;
  try{
    const url=URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),8)'],{type:'text/javascript'}));
    try{bgWorker=new Worker(url);}finally{URL.revokeObjectURL(url);}
    let bgT=0,bgAcc=0;
    bgWorker.onmessage=()=>{
      if(NET.mode==='solo'||!worldReady||(state!=='playing'&&state!=='paused')){bgT=0;bgAcc=0;return;}
      const now=performance.now();
      if(!bgT){bgT=now;return;}
      const dt=clamp((now-bgT)/1000,0,.066);bgT=now;
      if(document.hidden){
        bgAcc=Math.min(bgAcc+dt,SIM_DT*4);
        let n=0;
        while(bgAcc>=SIM_DT&&n<4){bgAcc-=SIM_DT;tick(SIM_DT,true);n++;}
        netTick(dt);
      }else if(NET.headless&&NET.hzNow>60){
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
/* WebView kann beim Wechsel zu einer anderen App den Grafikkontext freigeben. Die
   Welt im Arbeitsspeicher bleibt bestehen, nur die GPU-Ressourcen werden erneuert. */
function bindGraphicsRecovery(){
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();
    graphicsLost=true;
    if(!NET.headless&&state==='playing')pauseGame();
    clearKeys();
    UI.gpuNotice.classList.remove('hidden');
  });
  canvas.addEventListener('webglcontextrestored',()=>{
    try{
      quadCap=0;chunks=[];
      for(const k in post)post[k]=null;
      graphicsLost=false;
      initGL();initBatches();initChunks();onResize();STUDIO.dirty=true;
      if(state!=='menu'&&!NET.headless)meshSome(50,P.x,P.z);
      lastT=performance.now();renderT=simAcc=0;
      UI.gpuNotice.classList.add('hidden');
    }catch(e){
      graphicsLost=true;
      UI.gpuNotice.textContent='Grafik konnte nicht neu geladen werden. Sichere deine Runde über das Pausenmenü.';
      console.error(e);
    }
  });
}
function init(){
  try{
    loadSettings();
    initGL();initBatches();initChunks();initUI();initInventory();bindInput();bindMenu();bindGraphicsRecovery();onResize();
    genWorld(freshSeed());rebuildMinimap();
    giveStartKit();
    resetMenuCamera();
    worldReady=true;state='menu';
    UI.menu.inert=false;
    UI.menu.removeAttribute('aria-busy');
    showScreen('main');

    requestAnimationFrame(t=>{lastT=t;requestAnimationFrame(frame);});
  }catch(err){
    console.error(err);
    showFatal(err&&err.message?err.message:String(err));
  }
}
window.addEventListener('load',init);
