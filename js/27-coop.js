'use strict';
/* ---------------- Koop: Wiederbeleben und Ping (Issue #6) ----------------
   Nur im Mehrspieler; im Einzelspieler bleibt alles, wie es ist.
   Am Boden   playerDied() fragt mod('goDown'): im Koop liegt der Spieler zuerst COOP.downT Sekunden am Boden. P.dead bleibt dabei true
              (dazu CO.down und P.downT), und Mitspieler sehen FLAG.DOWN immer zusammen mit FLAG.DEAD. Wer «tot» abfragt (o.fl&2,
              frameTargets, checkAllDead), behandelt Gefallene damit von selbst wie Tote. Nach der Frist läuft playerDied() normal weiter.
   Aufheben   E halten -> Wunsch revive {id,p} mit p = 0 Beginn · 1 fertig · 2 Abbruch. Der Host prüft Zustand, Abstand, Rate und Dauer
              und meldet das Ereignis revive {id,by,p} an alle.
   Ping       mittlere Maustaste -> Wunsch ping {k,…} mit k = e Gegner · l Beute · b Block · p Punkt · h Hilfe. Der Host prüft Ziel und
              Rate und meldet ping {by,n,k,x,y,z,id}. Die Anzeige läuft über setMarker('pg<spieler>_<n>'), n = 0..2 = höchstens drei je Spieler.
   Für andere Module: fire('downed') · fire('revived',vonId) · weitere pingbare Blöcke über PING_BLOCKS[B.X]='Name'. */
const COOP={downT:25,reviveT:3,reviveR:2.5,reviveHp:.4,safeT:2,reviveXp:30,pingMax:3,pingN:2,pingWin:3,pingRange:120};
const PING_BLOCKS={[B.CRATE]:'Kiste',[B.SHRINE]:'Schrein',[B.VENDOR]:'Automat'};
const PING_COL={e:'#ff4a3d',b:'#ffd23f',p:'#ffffff',h:'#ff8ad0'},PING_DUR={e:5,l:10,b:10,p:8,h:8};
const CO={down:false,bleed:false,safeT:-9,graceT:0,rev:null,pingT:-9,myPings:[],bar:null,
  help:new Map(),                    /* wer gerade aufgehoben wird: id -> {by,t0} (bei allen) */
  rest:new Map(),                    /* Gast: Restzeit der Gefallenen aus dem Schnappschuss */
  dn:new Map(),                      /* Host: id -> {t Restzeit · g Frist ruht bis · up schon aufgehoben} */
  st:new Map(),                      /* Host: je Spieler Ping-Zeiten, Ping-Platz und laufendes Aufheben */
  mk:new Map()};                     /* Marken über gefallenen Mitspielern */
const coopOn=()=>NET.mode!=='solo'&&!rule('pvp');
const coopName=id=>id===NET.id?cleanName(SET.name):(NET.names.get(id)||(NET.players.get(id)||{}).name||'Spieler');
const coopNow=()=>performance.now()/1000;
const reviveT=by=>mod('reviveT',COOP.reviveT,by);              /* Dauer des Aufhebens je Helfer */
const hostSt=id=>{let s=CO.st.get(id);if(!s)CO.st.set(id,s={pings:[],pingT:-9,n:-1,rev:null,revT:-9});return s;};
/* Ort und Zustand eines Spielers, wie der Host sie kennt */
function hostView(id){
  if(id===NET.id)return {x:P.x,y:P.y,z:P.z,fl:playerFlags()};
  const o=NET.players.get(id);
  return o?{x:o.tx,y:o.ty,z:o.tz,fl:o.fl}:null;
}
const isDown=fl=>(fl&(FLAG.DOWN|FLAG.DEAD))===(FLAG.DOWN|FLAG.DEAD);

/* ---------- Am Boden ---------- */
addMod('goDown',v=>{
  if(v||CO.bleed||!coopOn()||G.over)return v;
  if(CO.rev)stopRevive();
  CO.down=true;CO.graceT=0;P.downT=COOP.downT;P.respawnT=1e9;P.hp=0;
  sfx('death');
  showBanner('AM BODEN','Ein Mitspieler kann dich '+COOP.downT+' Sekunden lang aufheben',3200);
  fire('downed');
  return true;
});
addMod('flags',v=>CO.down?v|FLAG.DOWN|FLAG.DEAD:v);
addMod('dmgIn',v=>time<CO.safeT?0:v);                               /* frisch aufgehoben: kurz unverwundbar */
addMod('deadPrompt',v=>{
  if(!CO.down||G.over)return v;
  const h=CO.help.get(NET.id);
  return h?coopName(h.by)+' hebt dich auf …':'Am Boden · noch '+Math.max(0,Math.ceil(P.downT))+' s · '+(isTouchActive()?'Ping für Hilfe antippen':'Hilfe mit der mittleren Maustaste');
});
addMod('nameTag',(v,o)=>(o.fl&FLAG.DEAD)&&!(o.fl&FLAG.DOWN)?o.name+' (ausgefallen)':v);
/* Frist abgelaufen: ab hier gilt der Ablauf von playerDied() (Wiedereinstieg, ausgeschieden oder Rundenende) */
function bleedOut(){
  CO.down=false;CO.graceT=0;P.downT=0;CO.bleed=true;
  try{playerDied();}finally{CO.bleed=false;}
  if(P.dead&&!G.over&&Number.isFinite(P.respawnT))showBanner('AUSGEFALLEN','Niemand hat dich aufgehoben – Wiedereinstieg in '+Math.ceil(P.respawnT)+' Sekunden',3000);
}
function getUp(by){
  CO.down=false;CO.graceT=0;P.downT=0;P.dead=false;P.respawnT=0;
  P.hp=Math.max(1,Math.round(maxHp()*COOP.reviveHp));P.vx=P.vy=P.vz=0;P.lastHitT=time;P.burnT=P.slowT=P.poisonT=0;
  CO.safeT=time+COOP.safeT;
  showBanner('WIEDER AUF DEN BEINEN',coopName(by)+' hat dich aufgehoben',2200);
  fire('revived',by);
}

/* ---------- Aufheben: Helfer ---------- */
function downedNear(){
  let best=null,bd=COOP.reviveR;
  for(const o of NET.players.values()){
    if(!isDown(o.fl))continue;
    const d=Math.hypot(o.x-P.x,o.y-P.y,o.z-P.z);
    if(d<=bd){bd=d;best=o;}
  }
  return best;
}
function stopRevive(msg){
  const r=CO.rev;
  if(!r)return;
  CO.rev=null;
  request('revive',{id:r.id,p:2});
  if(msg)popup(msg,'warn');
}
INTERACT.push(()=>{
  if(!coopOn())return false;
  if(CO.rev)return true;
  const o=downedNear();
  if(!o)return false;
  CO.rev={id:o.id,t:0,t0:time};
  request('revive',{id:o.id,p:0});
  sfx('ui');
  return true;
});
PROMPTS.push(input=>{
  if(!coopOn())return '';
  if(CO.rev){
    const text='Hebe '+coopName(CO.rev.id)+' auf …';
    return actionPrompt(input,'Abbrechen',text,text,'revive');
  }
  const o=downedNear();
  return o?actionPrompt(input,'Aufheben','E halten  '+o.name+' aufheben',o.name+' aufheben','revive'):'';
});
{const prev=KEYUP.KeyE;KEYUP.KeyE=e=>{if(prev)prev(e);if(CO.rev)stopRevive('Aufheben abgebrochen');};}
function updateRevive(dt){
  const r=CO.rev,o=NET.players.get(r.id);
  if(P.dead||G.over||!o||!isDown(o.fl))stopRevive();
  else if(!keys.KeyE||state!=='playing')stopRevive('Aufheben abgebrochen');
  else if(P.lastHitT>r.t0)stopRevive('Getroffen – Aufheben abgebrochen');
  else if(Math.hypot(o.x-P.x,o.y-P.y,o.z-P.z)>COOP.reviveR+.4)stopRevive('Zu weit weg – Aufheben abgebrochen');
  else if((r.t+=dt)>=reviveT(NET.id)){CO.rev=null;request('revive',{id:r.id,p:1});}
}

/* ---------- Aufheben: Host prüft, alle erfahren es ---------- */
REQ.revive=(d,from)=>{
  const id=d.id,p=d.p;
  if(!coopOn()||!Number.isInteger(id)||id===from||(p!==0&&p!==1&&p!==2))return;
  const st=hostSt(from);
  const drop=()=>{if(st.rev&&st.rev.id===id){st.rev=null;const q=CO.dn.get(id);if(q)q.g=0;emitEv('revive',{id,by:from,p:2});}};
  if(p===2){drop();return;}
  const a=hostView(from),b=hostView(id),q=CO.dn.get(id);
  if(!a||!b||(a.fl&(FLAG.DEAD|FLAG.DOWN))||!isDown(b.fl)||(q&&q.up)||Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)>COOP.reviveR+1){drop();return;}
  if(p===0){
    if(time-st.revT<.4)return;                                      /* Rate: nicht öfter als alle 0,4 s neu ansetzen */
    st.revT=time;st.rev={id,t0:time,w0:coopNow()};
    if(q)q.g=time+COOP.reviveT+1;
    emitEv('revive',{id,by:from,p:0});
    return;
  }
  const r=st.rev;
  /* Dauer: die Spielzeit läuft nie schneller als die echte Zeit, darum zählt die grössere der beiden Spannen */
  if(!r||r.id!==id||Math.max(time-r.t0,coopNow()-r.w0)<reviveT(from)-.3){
    if(r&&r.id===id)emitEv('msg',{to:from,t:'Aufheben nicht gelungen – nochmals versuchen'});
    drop();return;
  }
  st.rev=null;
  if(q)q.up=true;
  emitEv('revive',{id,by:from,p:1});
};
EV.revive=d=>{
  const id=d.id|0,by=d.by|0,p=d.p;
  if(!coopOn())return;
  if(p===0){
    CO.help.set(id,{by,t0:time});
    if(id===NET.id&&CO.down)CO.graceT=time+COOP.reviveT+1;          /* solange jemand aufhebt, ruht die Frist */
  }else if(p===2){
    const h=CO.help.get(id);
    if(!h||h.by!==by)return;
    CO.help.delete(id);
    if(id===NET.id)CO.graceT=0;
  }else if(p===1){
    CO.help.delete(id);
    const o=id===NET.id?P:NET.players.get(id);
    if(o){burst(o.x,o.y+.6,o.z,[.4,1,.5],16,3,[0,1,0],{em:1,grav:-2});addLight(o.x,o.y+1,o.z,[.3,1,.4],8,.5);sfxAt('heal',o.x,o.y+1,o.z,1.4);}
    if(id===NET.id){if(CO.down)getUp(by);}
    else if(by===NET.id){gainXp(COOP.reviveXp);popup('+'+COOP.reviveXp+' EP · '+coopName(id)+' aufgehoben','heal');}
    else toast(coopName(by)+' hat '+coopName(id)+' aufgehoben');
  }
};

/* ---------- Ping: Ziel bestimmen und wünschen ---------- */
function pingTarget(){
  const ox=eyeX,oy=eyeY,oz=eyeZ,dx=viewDir[0],dy=viewDir[1],dz=viewDir[2],R=COOP.pingRange;
  const bh=rayVoxel(ox,oy,oz,dx,dy,dz,R);
  let bt=bh?bh.t:R,hit=null;
  for(const e of enemies){
    if(e.dead)continue;
    const t=rayEnemy(e,ox,oy,oz,dx,dy,dz,.25);
    if(t>=0&&t<bt){bt=t;hit={k:'e',id:e.id};}
  }
  for(const l of loot){
    const t=rayBox(ox,oy,oz,dx,dy,dz,l.x-.45,l.y-.1,l.z-.45,l.x+.45,l.y+1.1,l.z+.45);
    if(t>=0&&t<bt){bt=t;hit={k:'l',id:l.id};}
  }
  if(hit)return hit;
  if(bh){
    if(PING_BLOCKS[getB(bh.x,bh.y,bh.z)])return {k:'b',x:bh.x,y:bh.y,z:bh.z};
    return {k:'p',x:r2(ox+dx*bh.t),y:r2(oy+dy*bh.t),z:r2(oz+dz*bh.t)};
  }
  /* Blick in den Himmel: Punkt am Boden in Blickrichtung */
  const x=clamp(ox+dx*40,1,WX-1),z=clamp(oz+dz*40,1,WZ-1);
  return {k:'p',x:r2(x),y:surfaceFeet(Math.floor(x),Math.floor(z)),z:r2(z)};
}
function pingPress(){
  if(!coopOn()||G.over)return;
  const help=CO.down||time-CO.pingT<.35;                                     /* zweimal schnell = «Hilfe!» am eigenen Standort */
  CO.myPings=CO.myPings.filter(t=>time-t<COOP.pingWin&&t<=time);
  if(CO.myPings.length>=COOP.pingN){sfx('empty');return;}
  CO.pingT=help?-9:time;CO.myPings.push(time);
  request('ping',help?{k:'h',re:1}:pingTarget());
}
{const prev=MOUSEDOWN[1];MOUSEDOWN[1]=e=>{if(prev)prev(e);pingPress();};}

/* ---------- Ping: Host prüft Ziel und Rate ---------- */
REQ.ping=(d,from)=>{
  const a=hostView(from);
  if(!coopOn()||!a)return;
  let ev=null;
  switch(d.k){
    case 'e':{const e=enemies.find(q=>q.id===d.id&&!q.dead);if(e)ev={k:'e',id:e.id,x:r2(e.x),y:r2(e.y+e.hh+.3),z:r2(e.z)};break;}
    case 'l':{const l=loot.find(q=>q.id===d.id);if(l)ev={k:'l',id:l.id,x:r2(l.x),y:r2(l.y+.9),z:r2(l.z)};break;}
    case 'b':
      if(Number.isInteger(d.x)&&Number.isInteger(d.y)&&Number.isInteger(d.z)&&PING_BLOCKS[getB(d.x,d.y,d.z)])ev={k:'b',x:d.x,y:d.y,z:d.z};
      break;
    case 'p':if(validVec([d.x,d.y,d.z]))ev={k:'p',x:r2(clamp(d.x,0,WX)),y:r2(clamp(d.y,0,WY+30)),z:r2(clamp(d.z,0,WZ))};break;
    case 'h':ev={k:'h',x:r2(a.x),y:r2(a.y+1.2),z:r2(a.z)};break;
  }
  if(!ev||Math.hypot(ev.x-a.x,ev.y-a.y,ev.z-a.z)>COOP.pingRange+20)return;
  const st=hostSt(from),re=d.re===1&&time-st.pingT<.6;
  st.pings=st.pings.filter(t=>time-t<COOP.pingWin&&t<=time);
  if(st.pings.length>=COOP.pingN)return;                            /* Rate: 2 Pings in 3 s je Spieler */
  st.pings.push(time);st.pingT=time;
  if(!re||st.n<0)st.n=(st.n+1)%COOP.pingMax;                        /* «Hilfe!» ersetzt den Ping des ersten Tastendrucks */
  ev.by=from;ev.n=st.n;
  emitEv('ping',ev);
};
function lootInfo(l){
  switch(l.k){
    case 'weapon':return [WEAPONS[l.w.id].name+' ('+RARITY[l.w.rar].name+')',RARITY[l.w.rar].css];
    case 'ammo':return ['Munition',RARITY[0].css];
    case 'health':return ['Medizin',RARITY[0].css];
    case 'armor':return ['Schild',RARITY[0].css];
    case 'mats':return [MAT_NAMES[l.b]||'Material',RARITY[0].css];
    case 'shard':return ['Splitter',RARITY[0].css];
    case 'grenade':return [(THROW[l.t]||THROW.frag).name,RARITY[0].css];
    default:return ['Beute',RARITY[0].css];
  }
}
EV.ping=d=>{
  const by=d.by|0,n=d.n,k=d.k;
  if(!coopOn()||!Number.isInteger(n)||n<0||n>=COOP.pingMax||!has(PING_DUR,k)||!validVec([d.x,d.y,d.z]))return;
  const m={x:clamp(d.x,0,WX),y:clamp(d.y,-5,WY+40),z:clamp(d.z,0,WZ),text:'',col:PING_COL[k],until:time+PING_DUR[k],edge:true,pg:k,cls:'pg'};
  if(k==='e'){
    const e=enemies.find(q=>q.id===d.id&&!q.dead);
    m.text=e?enemyLabel(e.type,e.v|0,e.elite):'Gegner';
    if(e)m.ent=e;
  }else if(k==='l'){
    const l=loot.find(q=>q.id===d.id),inf=l?lootInfo(l):['Beute',RARITY[0].css];
    m.text=inf[0];m.col=inf[1];m.lid=d.id;
  }else if(k==='b'){
    m.bx=d.x|0;m.by=d.y|0;m.bz=d.z|0;m.bt=getB(m.bx,m.by,m.bz);
    m.text=PING_BLOCKS[m.bt]||'Markierung';
    m.x=m.bx+.5;m.y=m.by+1.3;m.z=m.bz+.5;
  }else if(k==='p')m.text='Hierhin';
  else{m.text='Hilfe! – '+coopName(by);m.cls='pg hlp';}
  delMarker('pg'+by+'_'+n);                                         /* Platz neu belegen: frisches Element, damit die Marke wieder aufschlägt */
  setMarker('pg'+by+'_'+n,m);
  pingSound(m.x,m.y,m.z);
};
/* kurzer Ton aus der Richtung der Markierung, auch auf grosse Entfernung hörbar */
function pingSound(x,y,z){
  if(!AC||!master)return;
  const dx=x-eyeX,dz=z-eyeZ,v=clamp(1-Math.hypot(dx,y-eyeY,dz)/160,.3,1);
  if(!AC.createStereoPanner){sfx('ping',v);return;}
  const t=AC.currentTime,pan=AC.createStereoPanner();
  pan.pan.value=clamp((dx*rightV[0]+dz*rightV[2])/(Math.hypot(dx,dz)||1),-1,1)*.85;
  pan.connect(master);
  for(const [type,f0,f1,dur,vol] of [['sine',3200,1800,.15,.1],['triangle',5000,3000,.05,.04]]){
    const o=AC.createOscillator(),g=AC.createGain();
    o.type=type;o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(f1,t+dur);
    g.gain.setValueAtTime(vol*v,t);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
    o.connect(g);g.connect(pan);o.start(t);o.stop(t+dur+.02);
  }
}

/* ---------- Ablauf je Schritt ---------- */
on('update',dt=>{
  if(CO.down){
    if(!P.dead){CO.down=false;P.downT=0;}                           /* ein anderes Modul hat den Spieler zurückgeholt */
    else if(!G.over){
      P.respawnT=1e9;                                               /* der Wiedereinstieg zählt erst nach der Frist */
      if(camRoll>.16)camRoll=.16;                                   /* liegen, aber gerade genug zum Zeigen */
      if(!coopOn())bleedOut();                                      /* Verbindung weg: niemand kann mehr helfen */
      else{
        if(time>=CO.graceT)P.downT-=dt;
        if(P.downT<=0)bleedOut();
      }
    }
  }
  if(CO.rev)updateRevive(dt);
  for(const [id,h] of CO.help)if(time-h.t0>COOP.reviveT+1.5)CO.help.delete(id);
});
/* Host: Restzeit aller Gefallenen mitführen (für die Anzeige bei allen und gegen doppeltes Aufheben) */
function trackDown(id,down,dt){
  let q=CO.dn.get(id);
  if(!down){if(q)CO.dn.delete(id);return;}
  if(!q)CO.dn.set(id,q={t:COOP.downT,g:0,up:false});
  if(id===NET.id)q.t=P.downT;
  else if(time>=q.g)q.t=Math.max(0,q.t-dt);
}
on('updateAuth',dt=>{
  if(NET.mode!=='host'){if(CO.dn.size)CO.dn.clear();return;}
  trackDown(NET.id,CO.down,dt);
  for(const o of NET.players.values())trackDown(o.id,isDown(o.fl),dt);
  for(const id of CO.dn.keys())if(id!==NET.id&&!NET.players.has(id))CO.dn.delete(id);
});
on('snap',x=>{
  if(!CO.dn.size)return;
  x.dn=[];
  for(const [id,q] of CO.dn)x.dn.push(id,Math.round(q.t*10)/10);
});
on('snapApply',x=>{
  CO.rest.clear();
  const l=x.dn;
  if(Array.isArray(l))for(let i=0;i+1<l.length&&i<64;i+=2)if(Number.isFinite(l[i+1]))CO.rest.set(l[i]|0,clamp(l[i+1],0,99));
});
on('playerLeave',id=>{CO.st.delete(id);CO.dn.delete(id);CO.help.delete(id);});
on('respawn',()=>{CO.down=false;P.downT=0;});
on('rejoin',()=>{CO.rev=null;CO.help.clear();CO.graceT=0;});
on('reset',()=>{
  Object.assign(CO,{down:false,bleed:false,safeT:-9,graceT:0,rev:null,pingT:-9,myPings:[]});
  P.downT=0;
  for(const k of ['help','rest','dn','st','mk'])CO[k].clear();
});

/* ---------- Anzeige ---------- */
const downRest=id=>{const q=isAuth()?CO.dn.get(id):null;return q?q.t:(CO.rest.has(id)?CO.rest.get(id):-1);};
function markClass(m){
  const e=m.el;
  if(!e||e._c===m.cls)return;
  if(e._c)e.classList.remove(...e._c.split(' '));
  e._c=m.cls;
  if(m.cls)e.classList.add(...m.cls.split(' '));
}
/* Symbol mit Restzeit über jedem gefallenen Mitspieler (im Bild, am Bildrand und auf der Minikarte) */
function downMarkers(){
  for(const o of NET.players.values()){
    let m=CO.mk.get(o.id);
    if(!isDown(o.fl)){
      if(m){CO.mk.delete(o.id);delMarker('dn'+o.id);}
      CO.help.delete(o.id);
      continue;
    }
    if(!m)CO.mk.set(o.id,m={col:'#ff5a4d',edge:true});
    const rest=downRest(o.id),h=CO.help.has(o.id);
    m.x=o.x;m.y=o.y+2.15;m.z=o.z;
    m.text=o.name+(h?' · wird aufgehoben':(rest>=0?' · '+Math.ceil(rest)+' s':''));
    m.cls='down'+(h?' up':(rest>=0&&rest<8?' late':''));
    setMarker('dn'+o.id,m);
  }
  for(const id of CO.mk.keys())if(!NET.players.has(id)){CO.mk.delete(id);delMarker('dn'+id);}
}
on('hud',()=>{
  if(!CO.bar&&UI.hud){CO.bar=el('div','hidden');CO.bar.id='coopBar';CO.bar.append(el('i'));UI.hud.append(CO.bar);}
  if(!CO.bar)return;
  let f=-1,up=false;
  if(CO.rev){f=CO.rev.t/reviveT(NET.id);up=true;}
  else if(CO.down&&!G.over){
    const h=CO.help.get(NET.id);
    if(h){f=(time-h.t0)/reviveT(h.by);up=true;}else f=P.downT/COOP.downT;
  }
  CO.bar.classList.toggle('hidden',f<0);
  CO.bar.classList.toggle('up',up);
  if(f>=0)setW(CO.bar.firstElementChild,f*100);
  downMarkers();
  for(const m of markers.values())if(m.cls)markClass(m);
});
/* Pings folgen ihrem Ziel und verschwinden mit ihm: Gegner weg, Beute aufgenommen, Kiste geöffnet */
on('hudSlow',()=>{
  for(const [id,m] of markers){
    if(m.pg==='e'){if(m.ent&&!enemies.includes(m.ent))delMarker(id);}
    else if(m.pg==='l'){
      const l=loot.find(q=>q.id===m.lid);
      if(!l)delMarker(id);else{m.x=l.x;m.y=l.y+.9;m.z=l.z;}
    }else if(m.pg==='b'&&getB(m.bx,m.by,m.bz)!==m.bt)delMarker(id);
  }
});
