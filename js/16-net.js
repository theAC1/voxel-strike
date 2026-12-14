'use strict';
/* ---------------- Mehrspieler im lokalen Netz (dynamisch 30–120 Hz + quantisierte Pakete + Headless) ----------------
   Der Host simuliert Gegner, Wellen, Beute und Welt. server.js / Android LanServer leitet Nachrichten weiter.
   Nachrichten:  p = Spielerzustand (30–120 Hz) · u = quantisierter Schnell-Takt · s = voller Schnappschuss (12 Hz) · q = Wunsch · e = Ereignis */
const NET_MIN_HZ=30,NET_MAX_HZ=120,NET_FULL_HZ=12,NET_COOP_MAX=6,NET_PVP_MIN=8,NET_PVP_MAX=16;
const NET_HZ_STEPS=[30,45,60,90,120];
const NET={mode:'solo',id:1,ws:null,players:new Map(),names:new Map(),sendT:0,snapT:0,fullT:0,tickN:0,
  headless:false,maxPlayers:6,hzPref:0,hzNow:60,avgFrameMs:16.6,adaptT:0,goodSec:0,lastDrops:0,
  lastSig:'',hbT:0,lastFast:new Map(),hzN:0,hzT:0,hz:0,invite:[],ready:false,
  online:null,ping:null,pingTime:0,lastAddr:'',resume:'',round:'',lastRx:0,recovery:null,reconnN:0,reconnTimer:null,reconnEl:null};
const isAuth=()=>NET.mode!=='client';
function request(k,d){
  if(isAuth())handleReq(k,d,NET.id);
  else netSend({t:'q',k,d});
}
function emitEv(k,d){
  handleEv(k,d);
  if(NET.mode==='host')netSend({t:'e',k,d});
}
function netSend(m){
  const ws=NET.ws;
  if(!ws||ws.readyState!==1)return;
  try{ws.send(JSON.stringify(m));}catch(e){console.warn('Senden fehlgeschlagen:',e.message);}
}
function wsUrl(addr){
  let a=String(addr||'').trim().replace(/^[a-z]+:\/\//i,'').replace(/[/?#].*$/,'');
  if(!a){
    if(location.protocol.startsWith('http'))return 'ws://'+location.host;     /* gleicher Server, auch auf Port 80 */
    a='localhost:8080';
  }
  if(!/:\d+$/.test(a))a+=':8080';
  return 'ws://'+a;
}
const cleanName=n=>((typeof n==='string'?n:'').replace(/[^\p{L}\p{N} _.-]/gu,'').trim().slice(0,14))||'Spieler';

/* Verbindung aufbauen. role = 'host' | 'join'. cb(err, antwort) */
function netConnect(addr,role,cb,retry=false,online=null){
  netClose(retry);
  if(!retry)NET.online=online;
  const room=NET.online,url=room?room.url:wsUrl(addr);
  if(role==='join')NET.lastAddr=url;
  let ws,done=false;
  try{ws=new WebSocket(url);}catch(e){cb(new Error('Ungültige Adresse'));return;}
  NET.ws=ws;
  const fail=(msg,expired=false)=>{
    if(done||NET.ws!==ws)return;
    done=true;clearTimeout(timer);
    if(NET.ws===ws)NET.ws=null;
    if(!retry)NET.online=null;
    ws.onclose=null;
    try{ws.close();}catch(e){/* bereits zu */}
    cb(Object.assign(new Error(msg),{expired}));
  };
  const timer=setTimeout(()=>fail('Zeitüberschreitung – läuft der Server?'),6000);
  ws.onopen=()=>{
    if(NET.ws!==ws)return;
    const hello={t:role,name:cleanName(SET.name)};
    if(role==='host'){hello.max=NET.maxPlayers;hello.headless=!!NET.headless;}
    if(room)Object.assign(hello,{v:VERSION,mode:room.mode,code:room.code,visible:room.visible});
    if(retry&&NET.resume)hello.resume=NET.resume;
    ws.send(JSON.stringify(hello));
  };
  ws.onerror=()=>fail(room?'Online-Server nicht erreichbar. Prüfe die Adresse und deine Verbindung.':'Keine Verbindung zu '+wsUrl(addr)+'. Läuft der Server (start-multiplayer.bat)?');
  ws.onclose=()=>{if(!done)fail('Verbindung wurde geschlossen');else onNetClosed(ws);};
  ws.onmessage=ev=>{
    if(NET.ws!==ws)return;
    let m;
    try{m=JSON.parse(ev.data);}catch(e){return;}
    if(!m||typeof m!=='object')return;
    if(room&&m.t==='pong'){
      if(m.n===NET.pingTime)NET.ping=Math.round(performance.now()-m.n);
      return;
    }
    NET.lastRx=performance.now();
    if(done){onNetMessage(m);return;}
    if(m.t==='error')fail(String(m.msg||'Fehler'),!!m.expired);
    else if(m.t==='hosted'||m.t==='joined'){
      if(room&&(!validRoomCode(m.code)||(role==='join'&&room.code!==m.code))){
        fail('Der Server hat den Raum nicht bestätigt.',true);return;
      }
      if(retry&&NET.resume&&(m.resume!==NET.resume||m.id!==NET.recovery?.id)){
        fail('Die ursprüngliche Partie ist nicht mehr verfügbar.',true);return;
      }
      done=true;clearTimeout(timer);
      if(room)room.code=m.code;
      NET.resume=typeof m.resume==='string'?m.resume:'';
      NET.id=m.id|0;NET.invite=Array.isArray(m.urls)?m.urls.map(String):[];
      cb(null,m);
    }
  };
}
function netClose(retry=false){
  if(bgWorker){bgWorker.terminate();bgWorker=null;}
  if(NET.reconnTimer){clearTimeout(NET.reconnTimer);NET.reconnTimer=null;}
  if(!retry){
    NET.online=null;hideReconnOverlay();NET.recovery=null;NET.resume=NET.round=NET.lastAddr='';NET.reconnN=0;
  }
  const ws=NET.ws;
  NET.ws=null;NET.players.clear();NET.names.clear();NET.ready=false;
  NET.ping=null;NET.pingTime=0;NET.lastRx=0;NET.hzT=0;NET.sendT=0;NET.tickN=0;NET.fullT=0;NET.lastSig='';NET.hbT=0;NET.lastFast.clear();NET.hzN=0;NET.hz=0;
  NET.goodSec=0;NET.adaptT=0;NET.lastDrops=0;
  if(ws){ws.onopen=ws.onclose=ws.onmessage=ws.onerror=null;try{ws.close();}catch(e){/* bereits zu */}}
}
function showReconnOverlay(tryN,maxN){
  if(!NET.reconnEl){
    NET.reconnEl=el('div','reconn-ov');
    const c=el('div','reconn-card'),h=el('h3','','Verbindung unterbrochen'),p=el('p'),b=el('button','btn btn-sm','Abbrechen');
    b.type='button';
    b.addEventListener('click',()=>onHostGone('Du hast die erneute Verbindung abgebrochen.'));
    c.append(h,p,b);NET.reconnEl.append(c);
    NET.reconnEl.setAttribute('role','alertdialog');h.id='reconnTitle';NET.reconnEl.setAttribute('aria-labelledby',h.id);
    p.setAttribute('aria-live','polite');document.body.append(NET.reconnEl);b.focus({preventScroll:true});
  }
  NET.reconnEl.querySelector('p').textContent='Verbinde automatisch neu (Versuch '+tryN+'/'+maxN+') …';
}
function hideReconnOverlay(){if(NET.reconnEl){NET.reconnEl.remove();NET.reconnEl=null;}}
function startAutoReconnect(){
  netClose(true);
  const maxN=6;
  if(++NET.reconnN>maxN){onHostGone('Die Verbindung konnte nicht wiederhergestellt werden.');return;}
  showReconnOverlay(NET.reconnN,maxN);
  NET.reconnTimer=setTimeout(()=>{
    NET.reconnTimer=null;
    netConnect(NET.lastAddr,'join',err=>{
      if(err){if(err.expired)onHostGone(err.message);else startAutoReconnect();return;}
      // Die Serververbindung allein genügt nicht. Der Host muss die Welt bestätigen.
      NET.reconnEl.querySelector('p').textContent='Gleiche die Partie mit dem Host ab …';
      NET.reconnTimer=setTimeout(startAutoReconnect,6000);
    },true);
  },1500);
}
function onNetClosed(ws){
  if(ws!==NET.ws)return;
  if(NET.mode==='client'){
    if(NET.recovery){startAutoReconnect();return;}
    if(NET.ready&&NET.lastAddr&&state!=='over'){
      NET.recovery={id:NET.id,round:NET.round,seed:worldSeed,mode:G.mode};
      state='loading';loadCb=null;invOpen=false;RL.open=false;
      clearKeys();stopGrapple();setScoreboard(false);setHudVisible(false);
      if(MOB.editing)closeTouchEditor(false);
      if(isVs())vsHideEndOverlay();
      showLoading('Warte auf den Host …');
      if(isPointerLocked())document.exitPointerLock();
      startAutoReconnect();return;
    }
    onHostGone();return;
  }
  if(NET.headless){
    lanShowHeadlessDash(false);NET.headless=false;
    if(UI.confirmAction.open)UI.confirmAction.close();
    onHostGone('Der Server ist nicht mehr erreichbar. Die Sitzung wurde beendet.');return;
  }
  netClose();lanStopServing();NET.mode='solo';
  toast('Verbindung zum Server verloren – du spielst allein weiter');
}
function onHostGone(reason){
  netClose();lanStopServing();NET.mode='solo';loadCb=null;
  if(state==='over')return;
  state='paused';clearKeys();
  if(isPointerLocked())document.exitPointerLock();
  showMessage('Verbindung beendet',reason||'Der Host hat das Spiel verlassen.','Hauptmenü',returnToTitle);
}
function onNetMessage(m){
  if(NET.mode==='host'){
    if(m.t==='join')hostOnJoin(m);
    else if(m.t==='leave')hostOnLeave(m);
    else if(m.t==='p')hostOnState(m);
    else if(m.t==='q'&&NET.players.has(m.from)&&typeof m.k==='string')handleReq(m.k,m.d,m.from);
  }else if(NET.mode==='client'){
    if(m.t==='init')clientOnInit(m);
    else if(m.t==='hostgone')onHostGone();
    else if(!NET.ready)return;
    else if(m.t==='u')clientOnFast(m);
    else if(m.t==='s')clientOnSnap(m);
    else if(m.t==='e'&&typeof m.k==='string')handleEv(m.k,m.d);
    else if(m.t==='roster')setRoster(m.l);
  }
}
const playerFlags=()=>mod('flags',(P.hh<1.5?FLAG.CROUCH:0)|(P.dead?FLAG.DEAD:0));
const hpPct=()=>Math.round(clamp(P.hp/maxHp(),0,1)*100);
/* Element 6 ist ein Objekt, das Module über den Haken 'snap' füllen und über 'snapApply' auslesen */
function gameSnap(){
  const x={};
  fire('snap',x);
  return [G.wave,G.waveState==='inter'?0:1,G.queue.length,r2(G.interT),Math.round(G.dayT*1000)/1000,G.bossId,x];
}
function newRemote(id,name){
  return {id,name,x:P.spawnX,y:P.spawnY,z:P.spawnZ,tx:P.spawnX,ty:P.spawnY,tz:P.spawnZ,yaw:0,tyaw:0,pitch:0,w:'pistol',fl:0,hp:100,score:0,kills:0,lvl:1,phase:0};
}

/* ---------- Host ---------- */
function rosterList(){
  const l=NET.headless?[]:[[NET.id,cleanName(SET.name)]];
  for(const o of NET.players.values())l.push([o.id,o.name]);
  return l;
}
/* Ein freier Platz nahe beim Team. Auch unter Dächern und in Gewölben
   zuerst die lokale Bodenhöhe prüfen, bevor die Oberfläche infrage kommt. */
function teamSpawn(){
  const hx=Math.floor(P.x),hz=Math.floor(P.z);
  const y0=Math.round(P.y),fallback=[r2(P.x),P.grounded&&!P.dead?r2(P.y):surfaceFeet(hx,hz),r2(P.z)];
  if(isVs())return fallback; // Die Arena wählt ihren eigenen Einstieg.
  const taken=[...NET.players.values()];
  let best=null,cost=Infinity;
  for(let dz=-3;dz<=3;dz++)for(let dx=-3;dx<=3;dx++){
    const ix=hx+dx,iz=hz+dz,x=ix+.5,z=iz+.5;
    if(ix<1||iz<1||ix>=WX-1||iz>=WZ-1)continue;
    const dist=Math.hypot(x-P.x,z-P.z);
    if(!NET.headless&&dist<1.4)continue;
    for(const dy of [0,-1,1,-2]){
      const y=y0+dy,t=getB(ix,y-1,iz);
      if(y<1||y>WY-2||!solid(ix,y-1,iz)||[B.LAVA,B.CACTUS,B.PAD].includes(t)||getB(ix,y,iz)===B.WATER)continue;
      if(overlaps(x,y,z,.32,2)||!lineOfSight(P.x,P.y+1.1,P.z,x,y+1.1,z))continue;
      if(taken.some(o=>Math.abs(o.ty-y)<2&&Math.hypot(o.tx-x,o.tz-z)<1.35))continue;
      const forward=(P.x-x)*Math.sin(yaw)+(P.z-z)*Math.cos(yaw);
      const score=dist+Math.abs(dy)*2+(NET.headless?0:Math.max(0,forward));
      if(score<cost){cost=score;best=[x,y,z];}
    }
  }
  return best||fallback;
}
function hostOnJoin(m){
  const id=m.from|0;
  if(id<=1||NET.players.has(id)||G.over)return;                     /* nach Game Over: Beitritt läuft beim Gast ins Zeitlimit */
  const spawn=teamSpawn(),o=newRemote(id,cleanName(m.name));
  o.x=o.tx=spawn[0];o.y=o.ty=spawn[1];o.z=o.tz=spawn[2];
  NET.players.set(id,o);
  fire('beforeJoin',id);
  netSend({t:'init',to:id,size:WX,wideVaults,round:PF.rid,seed:worldSeed,mode:G.mode,edits:editsToFlat(),g:gameSnap(),spawn,roster:rosterList(),
    loot:loot.map(l=>({id:l.id,k:l.k,x:r2(l.x),y:r2(l.y),z:r2(l.z),age:r2(l.age),
      vx:r2(l.vx),vy:r2(l.vy),vz:r2(l.vz),w:l.w,b:l.b,n:l.n,t:l.t,c:l.c,o:l.o,no:l.no,starter:l.starter}))});
  setRoster(rosterList());
  netSend({t:'roster',l:rosterList()});
  fire('playerJoin',id);
  toast(o.name+' ist beigetreten');sfx('rare');
}
function hostOnLeave(m){
  const o=NET.players.get(m.from);
  if(!o)return;
  NET.players.delete(m.from);NET.lastFast.delete(m.from);
  fire('playerLeave',m.from);
  setRoster(rosterList());
  netSend({t:'roster',l:rosterList()});
  toast(o.name+' hat das Spiel verlassen');
}
function hostOnState(m){
  const o=NET.players.get(m.from),d=m.d;
  if(!o||!Array.isArray(d)||d.length<10)return;
  for(let i=0;i<5;i++)if(!Number.isFinite(d[i]))return;
  o.tx=clamp(d[0],0,WX);o.ty=clamp(d[1],-5,WY+30);o.tz=clamp(d[2],0,WZ);o.yaw=o.tyaw=d[3];o.pitch=clamp(d[4],-1.6,1.6);
  // Die erste echte Position ersetzt den vorläufigen Einstieg sofort.
  // Insbesondere beim Wiederverbinden gibt es dazwischen keinen gelaufenen Weg.
  if(!o.positionKnown){o.positionKnown=true;o.x=o.tx;o.y=o.ty;o.z=o.tz;}
  if(has(WEAPONS,d[5]))o.w=d[5];
  o.fl=d[6]|0;o.hp=clamp(+d[7]||0,0,100);o.score=Math.max(0,d[8]|0);o.kills=Math.max(0,d[9]|0);o.lvl=clamp(d[10]|0,1,MAX_LEVEL);
  o.rl=clamp(d[11]|0,0,99);
}
function sendSnapshot(){
  const ps=NET.headless?[]:[[NET.id,r2(P.x),r2(P.y),r2(P.z),r2(yaw),r2(pitch),inv.cur,playerFlags(),hpPct(),G.score,G.kills,PR.lvl,relicCount()]];
  for(const o of NET.players.values())ps.push([o.id,r2(o.tx),r2(o.ty),r2(o.tz),r2(o.tyaw),r2(o.pitch),o.w,o.fl,o.hp,o.score,o.kills,o.lvl,o.rl|0]);
  const es=enemies.filter(e=>!e.dead).map(e=>[e.id,ENEMY_TYPES.indexOf(e.type),r2(e.x),r2(e.y),r2(e.z),r2(e.yaw),
    Math.max(0,(e.v===5||e.v===6?Math.ceil:Math.round)(e.hp/e.maxHp*100)),(e.elite?1:0)|(e.atk>.3?2:0)|(e.fuse>0?4:0)|(e.burnT>0?8:0)|(e.slowT>0?16:0)|((e.v&7)<<5)|(e.vr?256:0)]);
  netSend({t:'s',h:NET.hzNow,p:ps,e:es,g:gameSnap()});
}
/* Quantisierter Schnell-Takt (30–120 Hz): flache Ganzzahlen (Zentimeter / 0.01 rad / gepackte Flags),
   Delta-Auslassung für stehende Spieler + Distanz-Drosselung (Area-of-Interest) bei grossen Lobbys */
function sendFastTick(){
  const wIdx=id=>Math.max(0,WEAPON_ORDER.indexOf(id));
  const p=[],nTot=(NET.headless?0:1)+NET.players.size,odd=NET.tickN&1,force=(NET.tickN&3)===0;
  const pack=(id,x,y,z,ya,pi,w,fl,hp)=>{
    const ix=Math.round(x*100),iy=Math.round(y*100),iz=Math.round(z*100);
    const iya=Math.round(ya*100),ipi=Math.round(pi*100);
    const pk=(clamp(hp|0,0,100)&127)|((w&15)<<7)|((w&16)<<15)|((fl&255)<<11);
    const sig=ix+'_'+iy+'_'+iz+'_'+iya+'_'+ipi+'_'+pk;
    if(!force&&nTot>6&&NET.lastFast.get(id)===sig)return;
    NET.lastFast.set(id,sig);
    p.push(id,ix,iy,iz,iya,ipi,pk);
  };
  if(!NET.headless)pack(NET.id,P.x,P.y,P.z,yaw,pitch,wIdx(inv.cur),playerFlags(),hpPct());
  for(const o of NET.players.values()){
    if(nTot>=10&&odd&&!NET.headless&&Math.hypot(o.tx-P.x,o.tz-P.z)>55)continue;
    pack(o.id,o.tx,o.ty,o.tz,o.tyaw,o.pitch,wIdx(o.w),o.fl,o.hp);
  }
  if(enemies.length){
    const e=[];
    for(let i=0;i<enemies.length;i++){
      const q=enemies[i];
      if(!q.dead)e.push(q.id,Math.round(q.x*100),Math.round(q.y*100),Math.round(q.z*100),Math.round(q.yaw*100));
    }
    netSend({t:'u',q:1,h:NET.hzNow,p,e});
  }else netSend({t:'u',q:1,h:NET.hzNow,p});
}

/* ---------- Mitspieler ---------- */
function setRoster(l){
  if(!Array.isArray(l))return;
  NET.names.clear();
  for(const r of l)if(Array.isArray(r))NET.names.set(r[0]|0,cleanName(r[1]));
  for(const o of NET.players.values())if(NET.names.has(o.id))o.name=NET.names.get(o.id);
}
function applyGameSnap(g){
  if(!Array.isArray(g)||g.length<6)return;
  G.wave=g[0]|0;G.waveState=g[1]?'combat':'inter';G.queue=new Array(clamp(g[2]|0,0,500));
  G.interT=+g[3]||0;G.dayT=clamp(+g[4]||0,0,1);G.bossId=g[5]|0;
  if(g[6]&&typeof g[6]==='object')fire('snapApply',g[6]);
}
function clientOnInit(m){
  if(NET.ready||!Number.isFinite(m.seed))return;
  const old=NET.recovery,mode=has(MODES,m.mode)?m.mode:'waves';
  const same=old&&old.round&&old.round===m.round&&old.id===NET.id&&old.seed===(m.seed>>>0)&&old.mode===mode&&WX===worldSize(mode,m.size)&&wideVaults===(m.wideVaults===true);
  if(NET.reconnTimer){clearTimeout(NET.reconnTimer);NET.reconnTimer=null;}
  NET.recovery=null;NET.reconnN=0;hideReconnOverlay();
  NET.round=typeof m.round==='string'?m.round:'';
  G.mode=mode;
  if(same){
    // Persönliche Werte und Inventar bleiben lokal. Alles, was während des
    // Ausfalls überholt sein kann, kommt mit der Welt und dem nächsten Takt.
    enemies=[];projs=[];particles=[];tracers=[];lights=[];timers=[];fires=[];
    blockDmg.clear();build.cells.length=0;P.vx=P.vy=P.vz=0;
  }else{
    newRun(m.seed>>>0,m.size??CLASSIC_SIZE,m.wideVaults===true);
    fire('beforeInit',m);
  }
  applyEditList(m.edits);
  applyGameSnap(m.g);
  loot=[];onLootAdd({l:m.loot});
  if(validVec(m.spawn)&&(!same||overlaps(P.x,P.y,P.z,P.hw,P.hh))){
    P.x=clamp(m.spawn[0],1,WX-1);P.z=clamp(m.spawn[2],1,WZ-1);P.y=clamp(m.spawn[1],1,WY)+.2;
    if(same&&isVs())vsPlacePlayer();
    if(!same){P.spawnX=P.x;P.spawnY=P.y;P.spawnZ=P.z;}
  }
  P.px=P.x;P.py=P.y;P.pz=P.z;
  setRoster(m.roster);
  if(same)fire('rejoin');
  else{
    const kit=loot.find(q=>q.starter);
    if(kit&&!isVs())yaw=Math.atan2(P.x-kit.x,P.z-kit.z);
    fire('start',false);
  }
  NET.ready=true;NET.lastRx=performance.now();
  beginLoading(same?'Partie wird synchronisiert …':'Welt des Hosts wird aufgebaut …',()=>enterPlay(!!same));
}
function clientOnFast(m){
  NET.hzN++;
  if(Number.isFinite(m.h))NET.hzNow=clamp(m.h|0,NET_MIN_HZ,NET_MAX_HZ);
  if(Array.isArray(m.p)&&m.p.length){
    if(m.q===1&&typeof m.p[0]==='number'){
      for(let i=0;i+6<m.p.length;i+=7){
        const id=m.p[i]|0;
        if(id===NET.id)continue;
        const o=NET.players.get(id);
        if(!o)continue;
        o.tx=m.p[i+1]*.01;o.ty=m.p[i+2]*.01;o.tz=m.p[i+3]*.01;
        o.tyaw=m.p[i+4]*.01;o.pitch=m.p[i+5]*.01;
        const pk=m.p[i+6]|0,wid=WEAPON_ORDER[((pk>>7)&15)|((pk>>15)&16)];
        if(has(WEAPONS,wid))o.w=wid;
        o.hp=pk&127;o.fl=(pk>>11)&255;
      }
    }else{
      for(let i=0;i<m.p.length;i++){
        const a=m.p[i];
        if(!Array.isArray(a)||a.length<9||a[0]===NET.id||!Number.isFinite(a[1]+a[2]+a[3]))continue;
        const o=NET.players.get(a[0]|0);
        if(!o)continue;
        o.tx=a[1];o.ty=a[2];o.tz=a[3];o.tyaw=+a[4]||0;o.pitch=+a[5]||0;
        const wid=typeof a[6]==='number'?WEAPON_ORDER[a[6]]:a[6];
        if(has(WEAPONS,wid))o.w=wid;
        o.fl=a[7]|0;o.hp=+a[8]||0;
      }
    }
  }
  if(Array.isArray(m.e)&&m.e.length&&enemies.length){
    const byId=new Map();
    for(let i=0;i<enemies.length;i++)byId.set(enemies[i].id,enemies[i]);
    if(m.q===1&&typeof m.e[0]==='number'){
      for(let i=0;i+4<m.e.length;i+=5){
        const e=byId.get(m.e[i]);
        if(!e||e.dead)continue;
        e.tx=m.e[i+1]*.01;e.ty=m.e[i+2]*.01;e.tz=m.e[i+3]*.01;e.yaw=m.e[i+4]*.01;
      }
    }else{
      for(let i=0;i<m.e.length;i++){
        const a=m.e[i];
        if(!Array.isArray(a)||a.length<5)continue;
        const e=byId.get(a[0]);
        if(!e||e.dead)continue;
        e.tx=a[1];e.ty=a[2];e.tz=a[3];e.yaw=+a[4]||0;
      }
    }
  }
}
function clientOnSnap(m){
  NET.hzN++;
  if(Number.isFinite(m.h))NET.hzNow=clamp(m.h|0,NET_MIN_HZ,NET_MAX_HZ);
  if(!Array.isArray(m.p)||!Array.isArray(m.e))return;
  const seenP=new Set();
  for(const a of m.p){
    if(!Array.isArray(a)||a.length<11||a[0]===NET.id||!Number.isFinite(a[1]+a[2]+a[3]))continue;
    const id=a[0]|0;
    seenP.add(id);
    let o=NET.players.get(id);
    if(!o){o=newRemote(id,NET.names.get(id)||'Spieler');o.x=a[1];o.y=a[2];o.z=a[3];o.yaw=o.tyaw=+a[4]||0;NET.players.set(id,o);}
    o.tx=a[1];o.ty=a[2];o.tz=a[3];o.tyaw=+a[4]||0;o.pitch=+a[5]||0;
    if(has(WEAPONS,a[6]))o.w=a[6];
    o.fl=a[7]|0;o.hp=+a[8]||0;o.score=a[9]|0;o.kills=a[10]|0;o.lvl=clamp(a[11]|0,1,MAX_LEVEL);o.rl=clamp(a[12]|0,0,99);
  }
  for(const id of [...NET.players.keys()])if(!seenP.has(id))NET.players.delete(id);
  const seenE=new Set(),byId=new Map(enemies.map(e=>[e.id,e]));
  for(const a of m.e){
    if(!Array.isArray(a)||a.length<8)continue;
    const type=ENEMY_TYPES[a[1]];
    if(!type||!Number.isFinite(a[2]+a[3]+a[4]))continue;
    let e=byId.get(a[0]);
    if(!e){
      const D=ENEMY[type],el=!!(a[7]&1),sz=sizeOf(type,a[0]),sc=(el?1.2:1)*sz,v=(a[7]>>5)&7;
      e={id:a[0],type,v:VARIANTS[v]?v:0,sz,x:a[2],y:a[3],z:a[4],hw:D.hw*sc,hh:D.hh*sc,phase:Math.random()*6,flash:0,elite:el,dead:false,
        hp:100,maxHp:100,atk:0,fuse:0,yaw:0,burnT:0,slowT:0};
      enemies.push(e);
    }
    if(e.dead)continue;
    seenE.add(e.id);
    e.tx=a[2];e.ty=a[3];e.tz=a[4];e.yaw=+a[5]||0;e.hp=+a[6]||0;e.atk=a[7]&2?1:0;e.fuse=a[7]&4?.5:0;e.burnT=a[7]&8?1:0;e.slowT=a[7]&16?1:0;e.vr=!!(a[7]&256);
  }
  enemies=enemies.filter(e=>seenE.has(e.id));
  applyGameSnap(m.g);
}
function updateRemotePlayers(dt){
  const k=1-Math.exp(-dt*26);
  for(const o of NET.players.values()){
    const dx=o.tx-o.x,dy=o.ty-o.y,dz=o.tz-o.z;
    if(dx*dx+dy*dy+dz*dz>64){                                         /* Teleport / Wiedereinstieg direkt übernehmen */
      o.x=o.tx;o.y=o.ty;o.z=o.tz;o.yaw=o.tyaw;
      continue;
    }
    const px=o.x,pz=o.z;
    o.x+=dx*k;o.y+=dy*k;o.z+=dz*k;
    const da=Math.atan2(Math.sin(o.tyaw-o.yaw),Math.cos(o.tyaw-o.yaw));
    o.yaw+=da*k;
    o.phase+=Math.hypot(o.x-px,o.z-pz)*1.9;
  }
}
/* Dynamische Taktrate (30–120 Hz): regelt anhand Spielerzahl (WLAN-Airtime), Frame-Zeit und verworfener Frames */
function netAirtimeCeiling(){
  const n=(NET.headless?0:1)+NET.players.size;
  const strong=NET.headless||!(typeof isTouchActive==='function'&&isTouchActive());
  if(n<=4)return strong?120:90;
  if(n<=6)return strong?90:60;
  if(n<=10)return 60;
  if(n<=12)return strong?60:45;
  return strong?45:30;
}
function netAdaptHz(dt){
  if(NET.mode!=='host')return;
  if(NET.hzPref>0){NET.hzNow=clamp(NET.hzPref|0,NET_MIN_HZ,NET_MAX_HZ);return;}
  NET.adaptT+=dt;
  if(NET.adaptT<1)return;
  NET.adaptT=0;
  const ceil=NET.online?Math.min(60,netAirtimeCeiling()):netAirtimeCeiling();
  let dropDelta=0;
  if(typeof AndroidLan!=='undefined'&&AndroidLan&&typeof AndroidLan.getStats==='function'){
    try{
      const st=JSON.parse(AndroidLan.getStats());
      const tot=st.dropped|0;
      dropDelta=Math.max(0,tot-NET.lastDrops);NET.lastDrops=tot;
    }catch(e){}
  }
  const buf=NET.ws&&Number.isFinite(NET.ws.bufferedAmount)?NET.ws.bufferedAmount:0;
  const busy=dropDelta>4||buf>32768||(!NET.headless&&NET.avgFrameMs>23);
  const idx=Math.max(0,NET_HZ_STEPS.indexOf(NET.hzNow));
  if(busy){
    NET.goodSec=0;
    if(idx>0)NET.hzNow=NET_HZ_STEPS[idx-1];
  }else if(NET.hzNow>ceil){
    NET.goodSec=0;NET.hzNow=ceil;
  }else if(dropDelta===0&&buf<4096&&(NET.headless||NET.avgFrameMs<14)){
    NET.goodSec++;
    if(NET.goodSec>=3&&idx+1<NET_HZ_STEPS.length&&NET_HZ_STEPS[idx+1]<=ceil){
      NET.hzNow=NET_HZ_STEPS[idx+1];NET.goodSec=0;
    }
  }else NET.goodSec=0;
}
function netTick(dt){
  if(NET.mode==='solo')return;
  const now=performance.now();
  if(NET.online&&(!NET.pingTime||now-NET.pingTime>3000)){
    NET.pingTime=now;netSend({t:'ping',n:now});
  }
  if(!NET.hzT)NET.hzT=now;
  else if(now-NET.hzT>=500){NET.hz=Math.round(NET.hzN*1000/(now-NET.hzT));NET.hzN=0;NET.hzT=now;}
  if(NET.mode==='host'){
    netAdaptHz(dt);
    const stepDt=1/clamp(NET.hzNow,NET_MIN_HZ,NET_MAX_HZ);
    NET.snapT-=dt;NET.fullT+=dt;
    if(NET.snapT<=0){
      NET.snapT=Math.max(NET.snapT+stepDt,0);
      if(NET.players.size){
        NET.hzN++;
        const needFull=NET.tickN===0||NET.fullT>=1/NET_FULL_HZ-.0005;
        NET.tickN++;
        if(needFull){NET.fullT=0;sendSnapshot();}
        else sendFastTick();
      }
    }
  }else if(NET.mode==='client'){
    // Bei einem stillen WLAN-Ausfall kann der Browser den Socket noch lange offen halten.
    if(NET.ready&&NET.ws&&NET.lastRx&&now-NET.lastRx>8000){onNetClosed(NET.ws);return;}
    const stepDt=1/clamp(NET.hzNow,NET_MIN_HZ,NET_MAX_HZ);
    NET.sendT-=dt;NET.hbT+=dt;
    if(NET.sendT<=0){
      NET.sendT=Math.max(NET.sendT+stepDt,0);
      const d=[r2(P.x),r2(P.y),r2(P.z),r2(yaw),r2(pitch),inv.cur,playerFlags(),hpPct(),G.score,G.kills,PR.lvl,relicCount()];
      const sig=d.join(',');
      if(sig!==NET.lastSig||NET.hbT>=.25){
        NET.lastSig=sig;NET.hbT=0;
        netSend({t:'p',d});
      }
    }
  }
}
