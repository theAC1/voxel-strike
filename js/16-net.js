'use strict';
/* ---------------- Mehrspieler im lokalen Netz (dynamisch 30–120 Hz + quantisierte Pakete + Headless) ----------------
   Der Host simuliert Gegner, Wellen, Beute und Welt. server.js / Android LanServer leitet Nachrichten weiter.
   Nachrichten:  p = Spielerzustand (30–120 Hz) · u = quantisierter Schnell-Takt · s = voller Schnappschuss (12 Hz) · q = Wunsch · e = Ereignis */
const NET_MIN_HZ=30,NET_MAX_HZ=120,NET_FULL_HZ=12,NET_COOP_MAX=6,NET_PVP_MIN=8,NET_PVP_MAX=16;
const NET_HZ_STEPS=[30,45,60,90,120];
const NET={mode:'solo',id:1,ws:null,players:new Map(),names:new Map(),sendT:0,snapT:0,fullT:0,tickN:0,
  headless:false,maxPlayers:6,hzPref:0,hzNow:60,avgFrameMs:16.6,adaptT:0,goodSec:0,lastDrops:0,
  lastSig:'',hbT:0,lastFast:new Map(),hzN:0,hzT:0,hz:0,invite:[],ready:false,
  lastAddr:'',reconnN:0,reconnTimer:null,reconnEl:null};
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
function netConnect(addr,role,cb){
  netClose();
  if(role==='join')NET.lastAddr=String(addr||'');
  let ws,done=false;
  try{ws=new WebSocket(wsUrl(addr));}catch(e){cb(new Error('Ungültige Adresse'));return;}
  NET.ws=ws;
  const fail=msg=>{
    if(done)return;
    done=true;clearTimeout(timer);
    if(NET.ws===ws)NET.ws=null;
    ws.onclose=null;
    try{ws.close();}catch(e){/* bereits zu */}
    cb(new Error(msg));
  };
  const timer=setTimeout(()=>fail('Zeitüberschreitung – läuft der Server?'),6000);
  ws.onopen=()=>{
    const hello={t:role,name:cleanName(SET.name)};
    if(role==='host'){hello.max=NET.maxPlayers;hello.headless=!!NET.headless;}
    ws.send(JSON.stringify(hello));
  };
  ws.onerror=()=>fail('Keine Verbindung zu '+wsUrl(addr)+'. Läuft der Server (start-multiplayer.bat)?');
  ws.onclose=()=>{if(!done)fail('Verbindung wurde geschlossen');else onNetClosed(ws);};
  ws.onmessage=ev=>{
    let m;
    try{m=JSON.parse(ev.data);}catch(e){return;}
    if(!m||typeof m!=='object')return;
    if(done){onNetMessage(m);return;}
    if(m.t==='error')fail(String(m.msg||'Fehler'));
    else if(m.t==='hosted'||m.t==='joined'){
      done=true;clearTimeout(timer);
      NET.id=m.id|0;NET.invite=Array.isArray(m.urls)?m.urls.map(String):[];
      cb(null,m);
    }
  };
}
function netClose(){
  if(NET.reconnTimer){clearTimeout(NET.reconnTimer);NET.reconnTimer=null;}
  hideReconnOverlay();
  const ws=NET.ws;
  NET.ws=null;NET.players.clear();NET.names.clear();NET.ready=false;
  NET.tickN=0;NET.fullT=0;NET.lastSig='';NET.hbT=0;NET.lastFast.clear();NET.hzN=0;NET.hz=0;
  NET.goodSec=0;NET.adaptT=0;NET.lastDrops=0;
  if(ws){ws.onclose=null;try{ws.close();}catch(e){/* bereits zu */}}
}
function showReconnOverlay(tryN,maxN){
  if(!NET.reconnEl){
    NET.reconnEl=el('div','reconn-ov');
    const c=el('div','reconn-card'),h=el('h3','','Verbindung unterbrochen'),p=el('p'),b=el('button','btn btn-sm','Abbrechen');
    b.type='button';
    b.addEventListener('click',()=>{if(NET.reconnTimer){clearTimeout(NET.reconnTimer);NET.reconnTimer=null;}hideReconnOverlay();onHostGone();});
    c.append(h,p,b);NET.reconnEl.append(c);
    document.body.append(NET.reconnEl);
  }
  NET.reconnEl.querySelector('p').textContent='WLAN-Wackler erkannt – verbinde automatisch neu (Versuch '+tryN+'/'+maxN+') …';
}
function hideReconnOverlay(){if(NET.reconnEl){NET.reconnEl.remove();NET.reconnEl=null;}}
function startAutoReconnect(){
  const maxN=6;
  NET.reconnN=(NET.reconnN|0)+1;
  if(NET.reconnN>maxN){hideReconnOverlay();onHostGone();return;}
  showReconnOverlay(NET.reconnN,maxN);
  NET.reconnTimer=setTimeout(()=>{
    NET.reconnTimer=null;
    const addr=NET.lastAddr;
    netConnect(addr,'join',err=>{
      if(err){startAutoReconnect();return;}
      NET.mode='client';NET.reconnN=0;hideReconnOverlay();
      toast('Verbindung wiederhergestellt!');
    });
  },1500);
}
function onNetClosed(ws){
  if(ws!==NET.ws)return;
  NET.ws=null;
  if(NET.mode==='client'){
    if(NET.ready&&NET.lastAddr&&state!=='over'){NET.ready=false;NET.reconnN=0;startAutoReconnect();return;}
    onHostGone();return;
  }
  NET.mode='solo';NET.players.clear();
  toast('Verbindung zum Server verloren – du spielst allein weiter');
}
function onHostGone(){
  const ws=NET.ws;
  NET.ws=null;
  if(ws){ws.onclose=null;try{ws.close();}catch(e){/* bereits zu */}}
  NET.mode='solo';NET.players.clear();
  if(state==='over')return;
  state='paused';
  if(document.exitPointerLock)document.exitPointerLock();
  showMessage('Verbindung beendet','Der Host hat das Spiel verlassen.','Hauptmenü',()=>location.reload());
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
function hostOnJoin(m){
  const id=m.from|0;
  if(id<=1||NET.players.has(id)||G.over)return;                     /* nach Game Over: Beitritt läuft beim Gast ins Zeitlimit */
  const o=newRemote(id,cleanName(m.name));
  NET.players.set(id,o);
  /* Einstieg neben dem Host, aber immer auf festem Boden (Host kann gerade fliegen oder am Boden liegen) */
  const sy=P.grounded&&!P.dead?P.y:surfaceFeet(Math.floor(P.x),Math.floor(P.z));
  netSend({t:'init',to:id,seed:worldSeed,mode:G.mode,edits:editsToFlat(),g:gameSnap(),spawn:[r2(P.x),r2(sy),r2(P.z)],roster:rosterList(),
    loot:loot.map(l=>({id:l.id,k:l.k,x:r2(l.x),y:r2(l.y),z:r2(l.z),w:l.w,b:l.b,n:l.n,age:r2(l.age)}))});
  setRoster(rosterList());
  netSend({t:'roster',l:rosterList()});
  fire('playerJoin',id);
  toast(o.name+' ist beigetreten');sfx('rare');
}
function hostOnLeave(m){
  const o=NET.players.get(m.from);
  if(!o)return;
  NET.players.delete(m.from);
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
  if(has(WEAPONS,d[5]))o.w=d[5];
  o.fl=d[6]|0;o.hp=clamp(+d[7]||0,0,100);o.score=Math.max(0,d[8]|0);o.kills=Math.max(0,d[9]|0);o.lvl=clamp(d[10]|0,1,MAX_LEVEL);
  o.rl=clamp(d[11]|0,0,99);
}
function sendSnapshot(){
  const ps=NET.headless?[]:[[NET.id,r2(P.x),r2(P.y),r2(P.z),r2(yaw),r2(pitch),inv.cur,playerFlags(),hpPct(),G.score,G.kills,PR.lvl,relicCount()]];
  for(const o of NET.players.values())ps.push([o.id,r2(o.tx),r2(o.ty),r2(o.tz),r2(o.tyaw),r2(o.pitch),o.w,o.fl,o.hp,o.score,o.kills,o.lvl,o.rl|0]);
  const es=enemies.filter(e=>!e.dead).map(e=>[e.id,ENEMY_TYPES.indexOf(e.type),r2(e.x),r2(e.y),r2(e.z),r2(e.yaw),
    Math.max(0,Math.round(e.hp/e.maxHp*100)),(e.elite?1:0)|(e.atk>.3?2:0)|(e.fuse>0?4:0)|(e.burnT>0?8:0)|(e.slowT>0?16:0)|((e.v&7)<<5)]);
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
    const pk=(clamp(hp|0,0,100)&127)|((w&15)<<7)|((fl&255)<<11);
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
  G.mode=has(MODES,m.mode)?m.mode:'waves';
  newRun(m.seed>>>0);
  applyEditList(m.edits);
  applyGameSnap(m.g);
  loot=[];onLootAdd({l:m.loot});
  if(validVec(m.spawn)){
    P.x=clamp(m.spawn[0],1,WX-1);P.z=clamp(m.spawn[2],1,WZ-1);P.y=clamp(m.spawn[1],1,WY)+.2;
    P.spawnX=P.x;P.spawnY=P.y;P.spawnZ=P.z;
  }
  setRoster(m.roster);
  fire('start',false);
  NET.ready=true;
  beginLoading('Welt des Hosts wird aufgebaut …',enterPlay);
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
        const pk=m.p[i+6]|0,wid=WEAPON_ORDER[(pk>>7)&15];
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
    e.tx=a[2];e.ty=a[3];e.tz=a[4];e.yaw=+a[5]||0;e.hp=+a[6]||0;e.atk=a[7]&2?1:0;e.fuse=a[7]&4?.5:0;e.burnT=a[7]&8?1:0;e.slowT=a[7]&16?1:0;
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
  const ceil=netAirtimeCeiling();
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
