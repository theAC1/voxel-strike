'use strict';
/* ---------------- Begleit-Drohne (Issue #10) ----------------
   Gerät inv.gear.drone={lines:{collect,guard,scout,carry},hp,downT} (Automat, 120 Splitter, oder giveDrone() als Belohnung).
   Sie schwebt rechts vorn im Blickfeld, sammelt Beute ein und lässt sich im Reiter «Drohne» in vier Linien ausbauen
   (je drei Stufen für 40 / 80 / 140 Splitter, höchstens 6 Stufen insgesamt, Umverteilen kostet 30).

   Position   Nichts davon geht übers Netz: jeder rechnet die Drohnen aller Spieler aus deren Position, Blickrichtung und der Zeit
              (droneSpot = Schwebepunkt, dazu Nachziehen und Pendeln). Mitspieler sehen nur FLAG.DRONE und FLAG.DRONE_OFF in o.fl.
              Liegt der Schwebepunkt in einem Block, weicht sie aus: erst höher, dann näher an den Kopf – immer mit Sicht zum Besitzer.
   Arbeit     läuft nur beim Besitzer (droneActive): Beute anziehen und mit dem Wunsch 'pick' aufnehmen, Kisten mit 'open' öffnen,
              Schaden des Wächters als normaler Wunsch 'hit'. Liegt der Besitzer am Boden oder ist er ausgeschieden, ruht sie.
   Wünsche    dcfg {l}     Ausbau als Zahl (2 Bit je Linie) – der Host merkt ihn sich und meldet dcfg {by,l} (Leuchtpunkt, Prüfung)
              dshot {id,s} Schuss des Wächters: der Host prüft Drohne, Abstand und Takt, verlangsamt bei s=1 (Stufe 3), meldet dshot {by,id}
              dmark {id}   Späher markiert: der Host setzt e.dMark (Spielzeit, bis zu der +10 % Schaden gelten) und meldet dmark {by,id}
   Leben      60; Explosionen und Feuer treffen sie (jeder verwaltet das Leben der eigenen Drohne), nach 40 s baut sie sich neu.

   Für andere Module:
     giveDrone()      Drohne als Belohnung (false, wenn schon vorhanden)
     droneCarries()   wahr, wenn die Drohne arbeitet und Träger Stufe 3 hat (Expedition: trägt den Kristall)
     droneLv(linie)   Stufe 0..3 einer Linie · droneActive() · dronePos(spielerId) -> [x,y,z] oder null
     DRONE_PICK       Beutearten (l.k), die sie immer aufnimmt · DRONE_PICK2 = erst ab Sammler Stufe 2 (Baumaterial;
                      Rohstoffe der Expedition tragen sich hier ein: DRONE_PICK2.add('res')) */
const DRONE={cost:120,hp:60,rebuild:40,cap:6,respec:30,price:[40,80,140],
  pickR:8,pickR1:14,pull:11,grab:.8,crateCd:1.5,
  gunCd:2,gunCd2:1.2,gunDmg:15,gunR:12,slow:1.5,slowBoss:.8,
  scanR:40,markT:4,markMul:1.1,warnR:10,warnCd:2.5,
  follow:7,fireOwn:8,fireFoe:14};
const DRONE_LINES={
  collect:{name:'Sammler',css:'#ffd23f',rgb:[1,.82,.25],
    lv:['Sammelradius 14 m statt 8 m','sammelt auch Baumaterial und Rohstoffe','öffnet Kisten in Reichweite selbst']},
  guard:{name:'Wächter',css:'#ff7a4d',rgb:[1,.48,.3],
    lv:['schiesst alle 2 s auf den nächsten Gegner (15 Schaden, 12 m)','schiesst alle 1,2 s','Schüsse verlangsamen kurz']},
  scout:{name:'Späher',css:'#4fe3ff',rgb:[.31,.89,1],
    lv:['zeigt Elite-Gegner und Kisten im Umkreis von 40 m auf der Minikarte','markiert das Ziel im Fadenkreuz: +10 % Schaden für alle','warnt vor Gegnern im Rücken mit Ton und Pfeil']},
  carry:{name:'Träger',css:'#b9f23a',rgb:[.73,.95,.23],
    lv:['+1 Wurfgegenstand je Sorte','+1 Medikit und +1 Schildzelle Platz','trägt den Kristall im Auftrag «Kristall bergen», du bleibst beweglich']}
};
const DRONE_ORDER=['collect','guard','scout','carry'];
const DRONE_PICK=new Set(['shard','ammo','grenade']),DRONE_PICK2=new Set(['mats']);
const DR={pos:new Map(),            /* Spieler-ID -> {x,y,z,yw,rest,fl,hit,aim,aimT}: nachgezogene Position (bei allen) */
  cfg:new Map(),                    /* Spieler-ID -> Ausbau als Zahl (im Mehrspieler, vom Host gemeldet) */
  st:new Map(),mk:new Map(),        /* Host: Takt der Wünsche je Spieler · wen ein Späher gerade markiert */
  sent:-1,cfgT:0,gunT:0,scanT:0,crateT:0,beamT:0,markT:0,markId:0,markReq:-9,warnT:-9,warnOn:-9,warnA:0,crates:[],hud:null};

/* ---------- Zustand ---------- */
const droneOwn=()=>{const d=inv.gear.drone;return d&&typeof d==='object'&&d.lines?d:null;};
const droneLv=k=>{const d=droneOwn();return d?clamp(d.lines[k]|0,0,3):0;};
const droneTotal=()=>DRONE_ORDER.reduce((s,k)=>s+droneLv(k),0);
const droneUp=()=>{const d=droneOwn();return !!d&&!(d.downT>0);};                 /* fliegt, ist also nicht zerstört */
const droneActive=()=>droneUp()&&!P.dead&&!G.over;                                /* arbeitet: am Boden und ausgeschieden zählen als tot */
const droneCarries=()=>droneActive()&&droneLv('carry')>=3;
const dronePack=()=>DRONE_ORDER.reduce((v,k,i)=>v|droneLv(k)<<i*2,0);
const droneUnpack=(l,k)=>(l>>DRONE_ORDER.indexOf(k)*2)&3;
const droneCfgOk=l=>Number.isInteger(l)&&l>=0&&l<256&&DRONE_ORDER.reduce((s,k)=>s+droneUnpack(l,k),0)<=DRONE.cap;
/* stärkste Linie eines Ausbaus (bei Gleichstand die erste) oder null */
function droneTop(l){
  let best=null,bl=0;
  for(const k of DRONE_ORDER){const v=droneUnpack(l,k);if(v>bl){bl=v;best=k;}}
  return best;
}
const droneBob=id=>Math.sin(time*2.3+id*1.9)*.07;
function dronePos(id){
  const q=DR.pos.get(id);
  return q?[q.x,q.y+(q.rest?0:droneBob(id))+.15,q.z]:null;
}
function giveDrone(){
  if(droneOwn())return false;
  inv.gear.drone={lines:{collect:0,guard:0,scout:0,carry:0},hp:DRONE.hp,downT:0};
  toast(isTouchActive()?'Begleit-Drohne erhalten · Ausbau unter INV → Drohne':'Begleit-Drohne erhalten – Ausbau im Inventar (I), Reiter «Drohne»');
  return true;
}

/* ---------- Automat, Geräte-Eintrag, Spielstand ---------- */
const DRONE_SHOP={k:'drone',name:'Begleit-Drohne',cost:DRONE.cost,
  get desc(){return droneOwn()?'bereits im Besitz – siehe Reiter «Drohne»':'Gerät: folgt dir, sammelt Beute ein und lässt sich mit Splittern ausbauen';}};
SHOP.push(DRONE_SHOP);
BUY.drone=()=>{
  if(droneOwn()){sfx('deny');toast('Begleit-Drohne: hast du schon');return false;}
  return giveDrone();
};
GEAR_UI.push({id:'drone',name:'Begleit-Drohne',col:'#ffd23f',own:()=>!!droneOwn(),
  desc:'Schwebt rechts vor dir und sammelt Splitter, Munition und Wurfgegenstände im Umkreis ein. 60 Leben, nach einem Ausfall in 40 s zurück.',
  get keys(){return [[isTouchActive()?'INV':'I','Reiter «Drohne» · Ausbau in vier Linien'],['◆','40 / 80 / 140 je Stufe, höchstens 6 Stufen']];},
  state:()=>{const d=droneOwn();return !d?['–','']:(d.downT>0?['Neuaufbau '+Math.ceil(d.downT)+' s','#ff5a4d']:(P.dead?['ruht','#ffcf4a']:['aktiv','#b9f23a']));}});
on('save',o=>{
  const d=droneOwn();
  if(!d)return;
  const s={l:DRONE_ORDER.map(droneLv),hp:Math.round(d.hp),dt:Math.round(d.downT*10)/10};
  if(droneLv('carry'))s.t=Object.assign({},inv.throw);              /* der Zusatzplatz des Trägers: restoreGame() kürzt vor dem Laden der Geräte */
  (o.gear&&typeof o.gear==='object'?o.gear:(o.gear={})).drone=s;
});
on('restore',o=>{
  const s=o.gear&&typeof o.gear==='object'?o.gear.drone:null;
  if(!s||typeof s!=='object'||Array.isArray(s))return;
  const d={lines:{},hp:DRONE.hp,downT:clamp(+s.dt||0,0,DRONE.rebuild)};
  let left=DRONE.cap;
  DRONE_ORDER.forEach((k,i)=>{const v=clamp(Array.isArray(s.l)?s.l[i]|0:0,0,Math.min(3,left));d.lines[k]=v;left-=v;});
  d.hp=d.downT>0?0:clamp(+s.hp||DRONE.hp,1,DRONE.hp);
  inv.gear.drone=d;
  if(s.t&&typeof s.t==='object')for(const k of THROW_ORDER)inv.throw[k]=clamp(Math.max(inv.throw[k]|0,s.t[k]|0),0,throwMax(k));
});
on('reset',()=>{
  for(const k of ['pos','cfg','st','mk'])DR[k].clear();
  Object.assign(DR,{sent:-1,cfgT:0,gunT:0,scanT:0,crateT:0,beamT:0,markT:0,markId:0,markReq:-9,warnT:-9,warnOn:-9,crates:[]});
  /* in Modi mit Aufträgen ist die Drohne eine Belohnung, kein Artikel */
  const i=SHOP.indexOf(DRONE_SHOP),sell=!rule('missions');
  if(sell&&i<0)SHOP.push(DRONE_SHOP);else if(!sell&&i>=0)SHOP.splice(i,1);
});
on('start',()=>{DR.sent=-1;DR.cfgT=0;});
on('rejoin',()=>{DR.sent=-1;DR.cfgT=0;DR.cfg.clear();DR.pos.clear();});

/* ---------- Ausbau ---------- */
function droneBuyLine(k){
  const d=droneOwn();
  if(!d||!has(DRONE_LINES,k)){sfx('deny');return false;}
  const lv=droneLv(k);
  if(lv>=3){sfx('deny');return false;}
  if(droneTotal()>=DRONE.cap){sfx('deny');toast('Drohne: höchstens '+DRONE.cap+' Stufen – Umverteilen kostet '+DRONE.respec+' Splitter');return false;}
  const c=DRONE.price[lv];
  if(PR.shards<c){sfx('deny');toast('Zu wenig Splitter');return false;}
  PR.shards-=c;d.lines[k]=lv+1;DR.scanT=0;
  sfx('upgrade');toast('Drohne · '+DRONE_LINES[k].name+' Stufe '+(lv+1)+': '+DRONE_LINES[k].lv[lv]);
  return true;
}
/* Umverteilen: alle Stufen zurück auf null, die Splitter dafür kommen zurück, 30 kostet es */
function droneRespec(){
  const d=droneOwn();
  if(!d||!droneTotal()){sfx('deny');return false;}
  let back=0;
  for(const k of DRONE_ORDER)for(let i=0;i<droneLv(k);i++)back+=DRONE.price[i];
  if(PR.shards+back<DRONE.respec){sfx('deny');toast('Zu wenig Splitter');return false;}
  const carried=droneLv('carry')>0;
  for(const k of DRONE_ORDER)d.lines[k]=0;
  PR.shards=Math.min(99999,PR.shards+back-DRONE.respec);
  if(carried){                                                       /* der Zusatzplatz des Trägers fällt weg */
    for(const k of THROW_ORDER)inv.throw[k]=Math.min(inv.throw[k]|0,throwMax(k));
    PR.med=Math.min(PR.med,medMax());PR.cell=Math.min(PR.cell,cellMax());
  }
  sfx('buy');toast('Drohne umverteilt: '+back+' Splitter zurück, '+DRONE.respec+' bezahlt');
  return true;
}
addMod('throwMax',v=>droneLv('carry')>=1?v+1:v);
addMod('medMax',v=>droneLv('carry')>=2?v+1:v);
addMod('cellMax',v=>droneLv('carry')>=2?v+1:v);
addMod('flags',v=>{const d=droneOwn();return d?v|FLAG.DRONE|(d.downT>0?FLAG.DRONE_OFF:0):v;});
addMod('enemyDmg',(v,e)=>e&&e.dMark>time?v*DRONE.markMul:v);

/* ---------- Schwebepunkt ----------
   Plätze der Reihe nach [rechts, über dem Scheitel, hinter dem Spieler, Sicht zum Kopf nötig]: rechts vorn im Blickfeld des Besitzers, 1,5 m über der Schulter, einen Block
   höher (wenn von dort der Kopf zu sehen ist), knapp über der Schulter, neben dem Kopf rechts und links, dahinter, davor */
const DRONE_SPOTS=[[.95,.45,-1.6,1],[.55,1.1,0,0],[.55,2.1,0,1],[.55,.3,0,0],[.5,-.35,.25,0],[-.5,-.35,.25,0],[0,-.3,.75,0],[0,-.3,-.9,0]];
const DRONE_REST=[[.7,.08,0,0],[-.7,.08,0,0],[0,.08,.8,0]];         /* Besitzer liegt: gelandet neben ihm (Höhe ab den Füssen) */
const _drT=[0,0,0];
function droneFree(x,y,z){
  for(let i=0;i<2;i++){
    const fy=Math.floor(y+(i?.36:-.08));
    if(solid(Math.floor(x-.22),fy,Math.floor(z-.22))||solid(Math.floor(x+.22),fy,Math.floor(z-.22))||
      solid(Math.floor(x-.22),fy,Math.floor(z+.22))||solid(Math.floor(x+.22),fy,Math.floor(z+.22)))return false;
  }
  return true;
}
/* Schwebepunkt für einen Spieler an (x,y,z) mit Blick yw und Körperhöhe hh; Ergebnis in out, Rückgabe = Nummer des Platzes (-1: am Kopf) */
function droneSpot(x,y,z,yw,hh,rest,out){
  const rx=Math.cos(yw),rz=-Math.sin(yw),bx=Math.sin(yw),bz=Math.cos(yw),hy=y+hh-.2,L=rest?DRONE_REST:DRONE_SPOTS,base=rest?0:hh;
  for(let i=0;i<L.length;i++){
    const s=L[i],cx=x+rx*s[0]+bx*s[2],cy=y+base+s[1],cz=z+rz*s[0]+bz*s[2];
    if(!droneFree(cx,cy,cz)||(s[3]&&!lineOfSight(x,hy,z,cx,cy+.15,cz)))continue;
    out[0]=cx;out[1]=cy;out[2]=cz;
    return i;
  }
  out[0]=x;out[1]=rest?y+.3:hy;out[2]=z;
  return -1;
}
function droneSpark(x,y,z,col,n){burst(x,y+.15,z,col,n,2.2,null,{em:1,grav:1});}
function droneBoomFx(x,y,z){
  burst(x,y+.15,z,[1,.8,.4],12,4,null,{em:1,grav:6});burst(x,y+.15,z,[.85,.88,.92],8,3);
  smokePuff(x,y+.2,z,3,.5);addLight(x,y+.2,z,[1,.7,.3],6,.3);
}
/* Drohne eines Spielers nachführen: zieht mit leichter Verzögerung zum Schwebepunkt, springt bei grossem Abstand */
function droneTrack(id,x,y,z,yw,hh,rest,dt){
  let q=DR.pos.get(id);
  droneSpot(x,y,z,yw,hh,rest,_drT);
  if(!q||Math.hypot(_drT[0]-q.x,_drT[1]-q.y,_drT[2]-q.z)>14){
    if(!q){
      DR.pos.set(id,q={x:0,y:0,z:0,yw:yw+Math.PI,rest,fl:0,hit:0,aim:0,aimT:0});
      droneSpark(_drT[0],_drT[1],_drT[2],[.7,.95,1],8);
    }
    q.x=_drT[0];q.y=_drT[1];q.z=_drT[2];
  }else{
    const k=Math.min(1,dt*DRONE.follow);
    q.x+=(_drT[0]-q.x)*k;q.y+=(_drT[1]-q.y)*k;q.z+=(_drT[2]-q.z)*k;
  }
  q.rest=rest;q.fl=Math.max(0,q.fl-dt);q.hit=Math.max(0,q.hit-dt);q.aimT-=dt;
  const want=q.aimT>0?q.aim:yw+Math.PI,dy=want-q.yw;                 /* schaut wie der Besitzer, beim Schuss kurz zum Ziel */
  q.yw+=Math.atan2(Math.sin(dy),Math.cos(dy))*Math.min(1,dt*10);
  return q;
}

/* ---------- Schaden an der eigenen Drohne ---------- */
function droneHurt(n){
  const d=droneOwn();
  if(!d||d.downT>0||!(n>0))return;
  const q=DR.pos.get(NET.id);
  d.hp-=n;
  if(q)q.hit=.2;
  if(d.hp>0){if(n>=3)sfx('droneHit');return;}
  d.hp=0;d.downT=DRONE.rebuild;
  if(q)droneBoomFx(q.x,q.y,q.z);
  DR.pos.delete(NET.id);
  popup('Drohne ausgefallen – Neuaufbau in '+DRONE.rebuild+' s','warn');sfx('droneDown');
}
/* Explosionen: wie beim Spieler treffen fremde ganz, eigene zu 30 %, die der Mitspieler gar nicht */
on('boom',d=>{
  const q=DR.pos.get(NET.id);
  if(!q||!droneUp()||!d||d.by===-1||!(d.dmg>0)||!Number.isFinite(d.x+d.y+d.z+d.r))return;
  const hostile=d.by===0||d.k==='barrel';
  if(!hostile&&d.by!==NET.id)return;
  const reach=d.r+.5,dist=Math.hypot(q.x-d.x,q.y+.15-d.y,q.z-d.z);
  if(dist<reach)droneHurt(Math.min(70,d.dmg*(1-dist/reach)*(hostile?1:.3)));
});
function droneBurn(c,dt){
  for(const f of fires){
    if(Math.hypot(f.x-c[0],f.z-c[2])>=f.r||c[1]<f.y-1||c[1]>f.y+3.4)continue;
    droneHurt((f.by===0?DRONE.fireFoe:DRONE.fireOwn)*dt);
    if(Math.random()<dt*8)addParticle(c[0]+rr(-.15,.15),c[1],c[2]+rr(-.15,.15),rr(-.3,.3),rr(1,2),rr(-.3,.3),.4,.07,[1,.55,.15],{em:1,grav:-2});
    return;
  }
}

/* ---------- Sammler ---------- */
function droneCollect(c,dt){
  const lv=droneLv('collect'),R=lv>=1?DRONE.pickR1:DRONE.pickR,R2=R*R;
  DR.beamT-=dt;
  const beam=DR.beamT<=0;
  if(beam)DR.beamT=.09;
  for(const l of loot){
    if(l.age<.6||l.req>0||(l.no===NET.id&&l.age<6)||!(DRONE_PICK.has(l.k)||(lv>=2&&DRONE_PICK2.has(l.k))))continue;
    const dx=l.x-P.x,dy=l.y-P.y,dz=l.z-P.z;
    if(dx*dx+dy*dy+dz*dz>R2||!canUseLoot(l))continue;
    if(l.k==='shard'&&dx*dx+dz*dz<30&&Math.abs(dy)<4)continue;      /* die letzten Meter zieht der Spieler Splitter selbst an (13-loot.js) */
    const ax=c[0]-l.x,ay=c[1]-.5-l.y,az=c[2]-l.z,d=Math.hypot(ax,ay,az);
    if(d<DRONE.grab){l.req=1;request('pick',{id:l.id});continue;}
    const k=Math.min(1,DRONE.pull*dt/d);
    l.x+=ax*k;l.y+=ay*k;l.z+=az*k;l.vx=l.vy=l.vz=0;l.rest=true;
    if(beam){const t=Math.min(1,1.3/d);addTracer(l.x+ax*t,l.y+.45+ay*t,l.z+az*t,l.x,l.y+.45,l.z,[.5,.42,.14],.02,.1);}   /* kurzer Sog-Strich am Stück, kein Strahl quer durchs Bild */
  }
  if(lv<3)return;
  DR.crateT-=dt;
  if(DR.crateT>0)return;
  DR.crateT=.3;
  let best=null,bd=R;
  for(const b of DR.crates){
    const d=Math.hypot(b[0]+.5-P.x,b[1]+.5-P.y,b[2]+.5-P.z);
    if(d>=bd||getB(b[0],b[1],b[2])!==B.CRATE)continue;
    const ox=b[0]+.5-c[0],oy=b[1]+.5-c[1],oz=b[2]+.5-c[2],ol=Math.hypot(ox,oy,oz)||1,h=rayVoxel(c[0],c[1],c[2],ox/ol,oy/ol,oz/ol,ol+1);
    if(h&&h.x===b[0]&&h.y===b[1]&&h.z===b[2]){bd=d;best=b;}         /* nur Kisten, die sie sieht */
  }
  if(!best)return;
  DR.crateT=DRONE.crateCd;
  addTracer(c[0],c[1],c[2],best[0]+.5,best[1]+.5,best[2]+.5,[1,.82,.25],.02,.3);sfx('droneBeam');
  fire('crateOpen',best[0],best[1],best[2]);
  request('open',{x:best[0],y:best[1],z:best[2]});
}
/* Kisten im Umkreis merken (Sammler 3 öffnet sie, Späher 1 zeigt sie) – einmal pro Sekunde */
function droneScan(R){
  const out=[],x0=Math.max(0,Math.floor(P.x-R)),x1=Math.min(WX-1,Math.floor(P.x+R)),z0=Math.max(0,Math.floor(P.z-R)),z1=Math.min(WZ-1,Math.floor(P.z+R));
  for(let y=1;y<WY;y++){
    const oy=y*WX*WZ;
    for(let z=z0;z<=z1;z++){
      const o=oy+z*WX;
      for(let x=x0;x<=x1;x++)if(blocks[o+x]===B.CRATE&&out.length<200)out.push([x,y,z]);
    }
  }
  DR.crates=out;
}

/* ---------- Wächter ---------- */
function droneGuard(c,q,dt){
  const lv=droneLv('guard');
  DR.gunT-=dt;
  if(!lv||DR.gunT>0)return;
  const near=[];
  for(const e of enemies){
    if(e.dead)continue;
    const d=Math.hypot(e.x-c[0],e.y+e.hh*.6-c[1],e.z-c[2]);
    if(d<DRONE.gunR)near.push([d,e]);
  }
  near.sort((a,b)=>a[0]-b[0]);
  const hit=near.find(n=>lineOfSight(c[0],c[1],c[2],n[1].x,n[1].y+n[1].hh*.6,n[1].z));
  if(!hit){DR.gunT=.15;return;}
  const e=hit[1],ex=e.x,ey=e.y+e.hh*.6,ez=e.z,dx=ex-c[0],dz=ez-c[2],l=Math.hypot(dx,dz)||1;
  DR.gunT=lv>=2?DRONE.gunCd2:DRONE.gunCd;
  request('hit',{id:e.id,d:DRONE.gunDmg,h:0,x:r2(dx/l),z:r2(dz/l)});  /* zählt wie ein eigener Treffer: Kills gehören dem Besitzer */
  if(lv>=3||NET.mode!=='solo')request('dshot',{id:e.id,s:lv>=3?1:0});
  q.fl=.08;q.aim=Math.atan2(dx,dz);q.aimT=.35;e.flash=.18;
  addTracer(c[0],c[1],c[2],ex,ey,ez,lv>=3?[.55,.85,1]:[1,.6,.35],.016,.09);     /* dünn: die Spur beginnt dicht über dem Auge */
  burst(ex,ey,ez,lv>=3?[.6,.9,1]:[1,.7,.4],4,2.4,null,{em:1});
  dmgNumber(ex,ey,ez,DRONE.gunDmg,false);sfx('droneShot');
}

/* ---------- Späher ---------- */
function droneScout(dt){
  const lv=droneLv('scout');
  if(lv<2)return;
  DR.markT-=dt;
  if(DR.markT>0)return;
  DR.markT=.2;
  computeViewBasis();
  const ox=eyeX,oy=eyeY,oz=eyeZ,vx=viewDir[0],vy=viewDir[1],vz=viewDir[2];
  let best=null,bt=DRONE.scanR;
  for(const e of enemies){
    if(e.dead)continue;
    const t=rayEnemy(e,ox,oy,oz,vx,vy,vz,.15);
    if(t>=0&&t<bt){bt=t;best=e;}
  }
  if(best&&!rayVoxel(ox,oy,oz,vx,vy,vz,bt)&&(best.id!==DR.markId||time-DR.markReq>1.2)){
    DR.markId=best.id;DR.markReq=time;
    request('dmark',{id:best.id});
  }
  if(lv<3)return;
  const fx=-Math.sin(yaw),fz=-Math.cos(yaw);
  let near=null,nd=DRONE.warnR;
  for(const e of enemies){
    if(e.dead)continue;
    const dx=e.x-P.x,dz=e.z-P.z,dh=Math.hypot(dx,dz),d=Math.hypot(dh,e.y-P.y);
    if(d<nd&&dh>.2&&(dx*fx+dz*fz)/dh<-.25){nd=d;near=e;}
  }
  if(!near)return;
  const dx=near.x-P.x,dz=near.z-P.z,cy=Math.cos(yaw),sy=Math.sin(yaw);
  DR.warnA=Math.atan2(dx*cy-dz*sy,-dx*sy-dz*cy);DR.warnOn=time+.45;
  if(time-DR.warnT>=DRONE.warnCd){DR.warnT=time;sfx('droneWarn');}
}

/* ---------- Ablauf je Schritt ---------- */
on('update',dt=>{
  const d=NET.headless?null:droneOwn();
  if(d&&d.downT>0){
    d.downT-=dt;
    if(d.downT<=0){d.downT=0;d.hp=DRONE.hp;popup('Drohne wieder einsatzbereit','heal');sfx('droneUp');}
  }
  if(d&&droneUp()){
    const q=droneTrack(NET.id,P.x,P.y,P.z,yaw,P.hh,P.dead,dt),c=dronePos(NET.id);
    droneBurn(c,dt);
    if(droneActive()&&DR.pos.has(NET.id)){
      DR.scanT-=dt;
      if(DR.scanT<=0){
        DR.scanT=1;
        const R=droneLv('scout')>=1?DRONE.scanR:(droneLv('collect')>=3?DRONE.pickR1:0);
        if(R)droneScan(R);else DR.crates=[];
      }
      droneCollect(c,dt);
      droneGuard(c,q,dt);
      droneScout(dt);
    }
  }else DR.pos.delete(NET.id);
  if(d&&NET.mode!=='solo'&&dronePack()!==DR.sent&&time>=DR.cfgT){     /* Ausbau melden: Leuchtpunkt bei den Mitspielern, Prüfung beim Host */
    DR.sent=dronePack();DR.cfgT=time+.5;
    request('dcfg',{l:DR.sent});
  }
  for(const o of NET.players.values()){
    const q=DR.pos.get(o.id);
    if(!(o.fl&FLAG.DRONE)||(o.fl&FLAG.DRONE_OFF)||!Number.isFinite(o.x+o.y+o.z+o.yaw)){
      if(q){if(o.fl&FLAG.DRONE_OFF)droneBoomFx(q.x,q.y,q.z);DR.pos.delete(o.id);}
      continue;
    }
    droneTrack(o.id,o.x,o.y,o.z,o.yaw,o.fl&FLAG.CROUCH?1.15:1.8,!!(o.fl&FLAG.DEAD),dt);
  }
  for(const id of DR.pos.keys())if(id!==NET.id&&!NET.players.has(id))DR.pos.delete(id);
});

/* ---------- Mehrspieler: der Host prüft jeden Wunsch ---------- */
const droneFlOn=fl=>(fl&(FLAG.DRONE|FLAG.DRONE_OFF|FLAG.DEAD))===FLAG.DRONE;
const droneHostLv=(id,k)=>id===NET.id?droneLv(k):(DR.cfg.has(id)?droneUnpack(DR.cfg.get(id),k):0);
const droneHostSt=id=>{let s=DR.st.get(id);if(!s)DR.st.set(id,s={cfgT:-9,shotT:-9,markT:-9});return s;};
/* Spieler mit fliegender Drohne und ein lebender Gegner in Reichweite – sonst null */
function droneHostTarget(d,from,range){
  const a=hostView(from);
  if(!a||!droneFlOn(a.fl)||!Number.isFinite(a.x+a.y+a.z))return null;
  const e=enemies.find(q=>q.id===d.id&&!q.dead);
  return e&&Math.hypot(e.x-a.x,e.y-a.y,e.z-a.z)<=range?e:null;
}
REQ.dcfg=(d,from)=>{
  const st=droneHostSt(from);
  if(!droneCfgOk(d.l)||time-st.cfgT<.3)return;
  st.cfgT=time;
  emitEv('dcfg',{by:from,l:d.l});
};
EV.dcfg=d=>{if(Number.isInteger(d.by)&&droneCfgOk(d.l))DR.cfg.set(d.by,d.l);};
REQ.dshot=(d,from)=>{
  const st=droneHostSt(from),e=droneHostTarget(d,from,DRONE.gunR+8);
  if(!e||droneHostLv(from,'guard')<1||time-st.shotT<.8)return;
  st.shotT=time;
  if(d.s===1&&droneHostLv(from,'guard')>=3&&!(VARIANTS[e.v]&&VARIANTS[e.v].immune==='frost'))
    e.slowT=Math.max(e.slowT||0,ENEMY[e.type].boss?DRONE.slowBoss:DRONE.slow);
  emitEv('dshot',{by:from,id:e.id});
};
EV.dshot=d=>{
  const c=d.by===NET.id?null:dronePos(d.by),e=c?enemies.find(q=>q.id===d.id&&!q.dead):null,q=DR.pos.get(d.by);
  if(!e)return;
  const ex=e.x,ey=e.y+e.hh*.6,ez=e.z;
  if(!Number.isFinite(ex+ey+ez))return;
  q.fl=.08;q.aim=Math.atan2(ex-c[0],ez-c[2]);q.aimT=.35;
  addTracer(c[0],c[1],c[2],ex,ey,ez,[1,.6,.35],.03,.09);sfxAt('droneShot',c[0],c[1],c[2],.8);
};
REQ.dmark=(d,from)=>{
  const st=droneHostSt(from),e=droneHostTarget(d,from,DRONE.scanR+10);
  if(!e||droneHostLv(from,'scout')<2||time-st.markT<.15)return;
  st.markT=time;
  const old=DR.mk.get(from);
  if(old&&old!==e&&old.dMarkBy===from)old.dMark=0;                   /* je Späher ein Ziel */
  e.dMark=time+DRONE.markT;e.dMarkBy=from;DR.mk.set(from,e);
  emitEv('dmark',{by:from,id:e.id});
};
EV.dmark=d=>{
  if(!Number.isInteger(d.by))return;
  const e=enemies.find(q=>q.id===d.id&&!q.dead),id='dm'+d.by,old=markers.get(id);
  if(!e||!Number.isFinite(e.x+e.y+e.z))return;
  if(!old||old.ent!==e){
    if(d.by===NET.id)sfx('droneMark');else sfxAt('droneMark',e.x,e.y+e.hh,e.z);
  }
  setMarker(id,{ent:e,x:e.x,y:e.y+e.hh+.3,z:e.z,text:'markiert · +10 %',col:DRONE_LINES.scout.css,until:time+DRONE.markT,dist:false,cls:'dmk',dmk:1});
};
on('playerJoin',()=>{for(const [by,l] of DR.cfg)emitEv('dcfg',{by,l});});
on('playerLeave',id=>{DR.cfg.delete(id);DR.st.delete(id);DR.mk.delete(id);DR.pos.delete(id);delMarker('dm'+id);});
on('hudSlow',()=>{for(const [id,m] of markers)if(m.dmk&&!enemies.includes(m.ent))delMarker(id);});

/* ---------- Modell: der Schwärmer in halber Grösse und freundlichen Farben; der Leuchtpunkt zeigt die stärkste Linie ---------- */
const DRONE_IDLE=[.82,.93,1];
function droneDraw(id,q,top){
  const team=TEAM_COLS[id%TEAM_COLS.length]||TEAM_COLS[0],hull=[.88,.91,.95],dark=[.2,.23,.29],L=top?DRONE_LINES[top].rgb:DRONE_IDLE;
  const y=q.y+(q.rest?0:droneBob(id)),by=.3,spin=q.rest?id:time*24+id,em=q.rest?.15:1;
  mBegin(batOpaque,q.x,y,q.z,q.yw,.5,Math.min(1,q.hit*5));
  mBox(0,by,0,.5,.3,.5,hull);
  mBox(0,by+.17,-.02,.34,.05,.34,team);
  mBox(0,by+.01,.26,.22,.14,.05,dark);
  mBox(0,by+.01,.28,.14,.08,.04,L,0,em);                             /* Leuchtpunkt */
  mBox(0,by+.3,-.14,.04,.24,.04,dark);mBox(0,by+.44,-.14,.07,.06,.07,L,0,em);
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2+Math.PI/4,ax=Math.cos(a)*.42,az=Math.sin(a)*.42;
    mBox(ax,by+.02,az,.1,.08,.1,team);
    mBox(ax+Math.cos(spin+i)*.14,by+.12,az+Math.sin(spin+i)*.14,.3,.02,.06,[.72,.78,.86]);
  }
  mBox(0,by-.2,0,.12,.1,.12,L,0,em*.8);
  if(!q.rest)mGlow(0,by+.01,.3,.36,.28,.1,[L[0]*.3,L[1]*.3,L[2]*.3],0,0,.6);
  if(q.fl>0)mGlow(0,by+.01,.46,.26,.26,.3,[1,.72,.3],0,0,.8);
  if(camDist(q.x,y,q.z)<40)blobShadow(q.x,y,q.z,.2);
}
on('draw',far=>{
  if(state==='menu')return;
  for(const [id,q] of DR.pos){
    if(!Number.isFinite(q.x+q.y+q.z+q.yw)||camDist(q.x,q.y,q.z)>far)continue;
    if(id===NET.id&&Math.hypot(q.x-eyeX,q.y+.15-eyeY,q.z-eyeZ)<.4)continue;   /* sitzt im engen Gang auf Augenhöhe: nicht vors Gesicht zeichnen */
    droneDraw(id,q,droneTop(id===NET.id?dronePack():(DR.cfg.has(id)?DR.cfg.get(id):0)));
  }
});

/* ---------- Anzeige: Chip bei den Fähigkeiten, Pfeil des Spähers, Minikarte ---------- */
function droneHudInit(){
  if(!UI.hud||!UI.abilities)return null;
  const ab=el('div','abil hidden'),dot=el('b'),txt=el('span','','Drohne'),bar=el('i'),warn=el('div'),arr=el('i');
  ab.id='abDrone';ab.append(dot,txt,bar);UI.abilities.append(ab);
  warn.id='droneWarn';warn.append(arr,el('span','','Gegner im Rücken'));UI.hud.append(warn);
  return {ab,dot,txt,bar,warn,arr};
}
on('hud',()=>{
  const H=DR.hud||(DR.hud=droneHudInit());
  if(!H)return;
  const d=droneOwn();
  H.ab.classList.toggle('hidden',!d);
  if(!d){H.warn.classList.remove('on');return;}
  const off=d.downT>0,top=droneTop(dronePack());
  H.ab.classList.toggle('cd',off||P.dead);
  setTxt(H.txt,off?'Drohne '+Math.ceil(d.downT)+' s':(P.dead?'Drohne ruht':'Drohne '+Math.ceil(d.hp)));
  setW(H.bar,off?(1-d.downT/DRONE.rebuild)*100:d.hp/DRONE.hp*100);
  const col=top?DRONE_LINES[top].css:'#d6ecff';
  if(H.dot._c!==col){H.dot._c=col;H.dot.style.background=col;}
  const warn=droneActive()&&time<DR.warnOn;
  H.warn.classList.toggle('on',warn);
  if(warn)H.arr.style.transform='rotate('+DR.warnA.toFixed(2)+'rad)';
});
on('minimap',dot=>{
  if(!droneActive()||droneLv('scout')<1)return;
  for(const b of DR.crates){
    if(Math.hypot(b[0]+.5-P.x,b[2]+.5-P.z)>DRONE.scanR||getB(b[0],b[1],b[2])!==B.CRATE)continue;
    dot(b[0]+.5,b[2]+.5,'#000',7);dot(b[0]+.5,b[2]+.5,'#ffb23f',5);
  }
  for(const e of enemies){
    if(!e.elite||e.dead||Math.hypot(e.x-P.x,e.z-P.z)>DRONE.scanR)continue;
    dot(e.x,e.z,'#fff',9);dot(e.x,e.z,'#a34dff',6);
  }
});

/* ---------- Reiter «Drohne» ---------- */
INV_TABS.splice(Math.max(0,INV_TABS.findIndex(t=>t[0]==='shop')),0,['drone','Drohne']);    /* nach «Geräte», vor dem Automaten */
INV_EXTRA.drone={
  show:()=>!!droneOwn(),
  render(body){
    const d=droneOwn();
    if(!d)return;
    const n=droneTotal(),off=d.downT>0,sec=el('section','inv-sec'),head=el('div','inv-sechead'),stat=el('div','dr-stat');
    head.append(el('h3','inv-sectitle','Begleit-Drohne'),el('div','inv-hint','vier Linien · je drei Stufen für 40 / 80 / 140 ◆ · höchstens '+DRONE.cap+' Stufen insgesamt'));
    /* Zustand, Leben, vergebene Stufen, Umverteilen */
    const chip=el('span','gear-state',off?'Neuaufbau '+Math.ceil(d.downT)+' s':(P.dead?'ruht':'aktiv')),hp=el('div','dr-hp'),bar=el('div','dr-bar'),fill=el('i');
    chip.style.color=off?'#ff5a4d':(P.dead?'#ffcf4a':'#b9f23a');
    fill.style.width=clamp(off?(1-d.downT/DRONE.rebuild)*100:d.hp/DRONE.hp*100,0,100).toFixed(0)+'%';
    if(off)fill.style.background='#ff5a4d';
    bar.append(fill);
    hp.append(el('span','',off?'baut sich neu':'Leben'),bar,el('b','',off?Math.ceil(d.downT)+' s':Math.ceil(d.hp)+' / '+DRONE.hp));
    const cap=el('div','dr-cap');
    cap.append(el('span','','Stufen'),_invPips(n,DRONE.cap,'inv-ppips','inv-ppip'),el('b','',n+' / '+DRONE.cap));
    const rb=_invBtn('inv-ghost',undefined,null,!n);
    const fillR=()=>{rb.className='inv-btn inv-ghost';rb.replaceChildren('Umverteilen ',el('span','inv-shard','◆ '+DRONE.respec));};
    let ask=false;
    fillR();
    rb.title='Setzt alle Stufen zurück. Die Splitter dafür kommen zurück, das Umverteilen kostet '+DRONE.respec+'.';
    rb.addEventListener('click',()=>{
      if(ask){droneRespec();renderInventory();return;}
      ask=true;rb.className='inv-btn inv-confirm';rb.replaceChildren('Alle Stufen zurücksetzen?');sfx('ui');
    });
    stat.append(chip,hp,cap,rb);
    /* Linien */
    const list=el('div','dr-lines');
    for(const k of DRONE_ORDER){
      const D=DRONE_LINES[k],lv=droneLv(k),row=el('div','dr-line'+(lv?' dr-has':'')),name=el('div','dr-name'),lvs=el('div','dr-lvs');
      row.style.setProperty('--lc',D.css);
      name.append(iconLabel('b','',D.name,{collect:'loot',guard:'def',scout:'mark',carry:'bag'}[k]),_invPips(lv,3,'inv-ppips','inv-ppip dr-pip'),el('span','',lv+' / 3'));
      D.lv.forEach((t,i)=>{
        const c=el('div','dr-lv'+(i<lv?' dr-on':(i===lv&&n<DRONE.cap?' dr-next':'')));
        c.append(el('i','',String(i+1)),el('span','',t));
        lvs.append(c);
      });
      let btn;
      if(lv>=3)btn=_invBtn('inv-equipped','Max',null,true);
      else if(n>=DRONE.cap)btn=_invBtn('','Limit '+DRONE.cap,null,true);
      else{
        const c=DRONE.price[lv],can=PR.shards>=c;
        btn=_invBtn(can?'inv-cyan':'',undefined,()=>{droneBuyLine(k);renderInventory();},!can);
        btn.append('Stufe '+(lv+1)+' ',el('span','inv-shard','◆ '+c));
      }
      btn.classList.add('dr-btn');
      row.append(name,lvs,btn);
      list.append(row);
    }
    sec.append(head,stat,list);
    body.append(sec);
  }
};

/* ---------- Ton: Schuss, Ausfall, Rückkehr, Warnung – und ein leises Surren aus Richtung der nächsten Drohne ---------- */
SFX.droneShot=v=>{tone('square',1900,700,.06,.07*v);noise(.04,.08*v,5000,1800);};
SFX.droneHit=v=>{tone('triangle',700,300,.08,.1*v);};
SFX.droneDown=v=>{tone('sawtooth',520,60,.5,.16*v);noise(.3,.2*v,2400,300);tone('square',90,40,.3,.1*v,.15);};
SFX.droneUp=v=>{tone('sine',420,840,.14,.12*v);tone('sine',630,1260,.2,.12*v,.12);};
SFX.droneWarn=v=>{tone('square',1250,1250,.07,.09*v);tone('square',1250,1250,.07,.09*v,.13);};
SFX.droneMark=v=>{tone('sine',1700,2300,.08,.07*v);};
SFX.droneBeam=v=>{tone('sine',900,1500,.12,.08*v);};
let _drHum=null,_drHumOn=false;
on('frame',()=>{
  if(!AC||!master)return;
  let vol=0,pan=0;
  if(state==='playing')for(const [id,q] of DR.pos){
    if(q.rest)continue;
    const dx=q.x-eyeX,dz=q.z-eyeZ,v=clamp(1-Math.hypot(dx,q.y-eyeY,dz)/16,0,1);
    if(v>vol){vol=v;pan=clamp((dx*rightV[0]+dz*rightV[2])/(Math.hypot(dx,dz)||1),-1,1)*.8;}
  }
  if(!vol&&!_drHumOn)return;
  if(!_drHum){
    try{
      const f=AC.createBiquadFilter(),g=AC.createGain(),p=AC.createStereoPanner?AC.createStereoPanner():null;
      f.type='lowpass';f.frequency.value=460;g.gain.value=0;
      for(const hz of [92,97.5,184]){const o=AC.createOscillator();o.type='sawtooth';o.frequency.value=hz;o.connect(f);o.start();}
      f.connect(g);
      if(p){g.connect(p);p.connect(master);}else g.connect(master);
      _drHum={g,p};
    }catch(e){console.warn('Surren der Drohne nicht verfügbar:',e.message);_drHum={g:null,p:null};}
  }
  _drHumOn=vol>0;
  if(!_drHum.g)return;
  const t=AC.currentTime;
  _drHum.g.gain.setTargetAtTime(vol*vol*.045,t,.15);
  if(_drHum.p&&vol)_drHum.p.pan.setTargetAtTime(pan,t,.1);
});
