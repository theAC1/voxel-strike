'use strict';
/* ---------------- Fallen und Geräte (Issue #2) ----------------
   Nur in Modi mit der Regel «devices». Geräte sind Blöcke (41–45) und reisen als Block-Edits durch Netz und Spielstand;
   Zustand (Leben, Besitzer, Richtung) steht in der Map devs. Geschütze bleiben in turrets (11-weapons.js) und zählen nur bei der Energie mit.
   Energie    Kapazität, kein Verbrauchsgut: belegt = Summe aller stehenden Geräte + 3 je Geschütz · frei, sobald ein Gerät verschwindet.
              devMax() = mod('energyMax', 10 + 2 je überstandener Welle) – alle Spieler rechnen denselben Wert aus.
   Setzen     Bauleiste (BUILD_LIST wechselt je Modus) -> mod('place') -> Wunsch devBuy {k,i,d}. Der Host prüft Platz, Umkreis
              (mod('devAnchor')) und Energie, setzt den Block und meldet dev {i,k,by,d}; erst dann zahlt der Käufer (Splitter, Metall
              oder ein Geschütz aus dem Gepäck). Preise laufen über mod('price',kosten,{k:'dev_'+art,dev:true}).
   Abbauen    Spitzhacke -> mod('harvest') -> Wunsch devSell {i}: nur Besitzer oder Host, 50 % zurück. Die Blöcke stehen in FIXED_BLOCKS: weder Edits noch
              Explosionen noch grabende Gegner entfernen sie – nur dieses Modul (Host).
   Reparieren E halten -> Wunsch devFix {i}: 1 Metall je 25 Leben.
   Flache Geräte (Stachelfeld, Mine) ersetzen den Bodenblock, auf den man zielt, und geben ihn beim Verschwinden zurück (Feld u).
   Weltgeräte (Feld w, gesetzt von 35-vaults.js): Fallen, die der Weltgenerator baut. Sie wirken in jedem Modus, belegen keine Energie, haben keinen
              Besitzer, verschleissen nicht, lassen sich nicht abbauen und reisen weder im Schnappschuss noch im Spielstand mit.
   Für andere Module: DEVICES/DEV_ORDER · devs · devUsed()/devMax() · addTile(name,maler,leuchtet) für eigene Texturen */
Object.assign(B,{SPIKES:41,MINE:42,FLAMER:43,FROSTT:44,TESLA:45});

/* ---------- Texturen aus Modulen ----------
   addTile hängt eine Textur an TILES an. Nicht leuchtende kommen vor 'lamp' (dort beginnen im Shader die leuchtenden Layer);
   die bereits gebackenen Layer-Nummern in BLOCKS rücken dabei nach. maler = fn(put) wie in tilePainters (05-gl.js) */
const TILE_PAINT={};
function addTile(name,paint,glow){
  if(TILES.includes(name))return;
  TILE_PAINT[name]=paint;
  if(glow){TILES.push(name);return;}
  const at=TILES.indexOf('lamp');
  TILES.splice(at,0,name);
  for(const b of BLOCKS)if(b)b.tiles=b.tiles.map(t=>t>=at?t+1:t);
}
addMod('tilePainters',p=>Object.assign(p,TILE_PAINT));
const tileEach=fn=>put=>{for(let y=0;y<16;y++)for(let x=0;x<16;x++){const c=fn(x,y),f=1+(hash2(x,y,311)*2-1)*.06;put(x,y,[c[0]*f,c[1]*f,c[2]*f]);}};
const tileHazard=(x,y)=>((x+y)>>1)%2?[236,190,44]:[38,36,34];
addTile('dev_side',tileEach((x,y)=>y>=13?tileHazard(x,y):((x===2||x===13)&&(y===2||y===9)?[170,178,190]:(x===0||x===15||y===0?[58,64,74]:[98,106,118]))));
addTile('dev_top',tileEach((x,y)=>{const d=Math.hypot(x-7.5,y-7.5),e=x===0||y===0||x===15||y===15;return e?[58,64,74]:(d<3?[44,48,56]:(d>4.4&&d<5.6?[150,158,170]:[104,112,124]));}));
addTile('spikes_top',tileEach((x,y)=>{const a=(x+3)%5,b=(y+3)%5,e=x===0||y===0||x===15||y===15;return a===0&&b===0?[214,220,230]:(a<2&&b<2||a===4&&b<2||b===4&&a<2?[136,142,154]:(e?[44,48,56]:[72,78,88]));}));
addTile('mine_top',tileEach((x,y)=>{const d=Math.hypot(x-7.5,y-7.5);return d<1.8?[226,52,42]:(d>3.6&&d<5?[34,42,32]:(d>6.6?[44,54,40]:[66,80,58]));}));
addTile('flamer_side',tileEach((x,y)=>y>=13?tileHazard(x,y):(x>2&&x<13&&(y===4||y===5||y===8||y===9)?(y%4===0?[232,128,40]:[60,30,16]):(x===0||x===15||y===0?[62,54,50]:[112,100,94]))));
addTile('frost_side',tileEach((x,y)=>x===0||x===15||y===0||y===15?[48,66,84]:(x%5===2&&y>2&&y<13?[156,224,248]:[88,114,138])));
addTile('tesla_side',tileEach((x,y)=>x===0||x===15||y===0||y===15?[40,36,58]:(y%4===1?[200,132,66]:[74,66,102])));

defBlock(B.SPIKES,'Stachelfeld','dev_side','spikes_top','metal',{hp:2,col:[.42,.45,.50]});
defBlock(B.MINE,'Mine','dev_side','mine_top','metal',{hp:2,col:[.30,.37,.27]});
defBlock(B.FLAMER,'Flammenfalle','flamer_side','dev_top','metal',{hp:3,col:[.62,.42,.26]});
defBlock(B.FROSTT,'Frost-Turm','frost_side','dev_top','metal',{hp:3,col:[.46,.72,.90]});
defBlock(B.TESLA,'Tesla-Turm','tesla_side','dev_top','metal',{hp:3,col:[.52,.44,.80]});

/* e = belegte Energie · cost = Splitter · mat = [Baustoff,Anzahl] · item = wird als Bauteil aus dem Gepäck gesetzt (Geschütz)
   hp = Leben (Stachelfeld: Treffer) · flat = ersetzt den Bodenblock · css = Farbe auf Minikarte und in Listen */
const DEVICES={
  spikes:{b:B.SPIKES,name:'Stachelfeld',e:0,mat:[B.METAL,4],hp:40,flat:true,dmg:6,tick:.5,slow:.3,css:'#aab4c4',
    desc:'Bodenplatte: 12 Schaden/s und 30 % langsamer, zerfällt nach 40 Treffern'},
  mine:{b:B.MINE,name:'Mine',e:0,cost:8,hp:1,flat:true,r:3.5,dmg:120,css:'#ff5a4a',
    desc:'explodiert bei Berührung (Radius 3,5 m, 120 Schaden), zerstört keine Blöcke'},
  flamer:{b:B.FLAMER,name:'Flammenfalle',e:2,cost:35,hp:60,len:4,cd:5,css:'#ff9a3d',
    desc:'zündet 4 m Feuer in Blickrichtung, sobald ein Gegner davorsteht · 5 s Pause'},
  frost:{b:B.FROSTT,name:'Frost-Turm',e:3,cost:45,hp:80,r:6,cd:4,slowT:2.5,css:'#8fdcff',
    desc:'alle 4 s ein Puls: Gegner im Umkreis von 6 m sind 2,5 s verlangsamt'},
  turret:{b:B.TURRET,name:'Geschütz',e:3,item:true,css:'#9fb4c8',
    desc:'schiesst auf Gegner in 17 m · Bauteil vom Automaten'},
  tesla:{b:B.TESLA,name:'Tesla-Turm',e:5,cost:110,hp:100,r:9,cd:1.6,dmg:22,n:3,hop:5,css:'#b79bff',
    desc:'Kettenblitz auf bis zu 3 Gegner, je 22 Schaden, alle 1,6 s, Reichweite 9 m'}
};
const DEV_ORDER=['spikes','mine','flamer','frost','turret','tesla'];
const DEV_BY_BLOCK={};
for(const k of DEV_ORDER){
  const D=DEVICES[k];
  DEV_BY_BLOCK[D.b]=k;
  if(k==='turret')continue;
  FIXED_BLOCKS.add(D.b);MAT_NAMES[D.b]=D.name;PING_BLOCKS[D.b]=D.name;
}
const DEV_ENERGY={base:10,wave:2},DEV_FIX=25,DEV_REFUND=.5;
const DEV_DIR=[[1,0],[0,1],[-1,0],[0,-1]];
const DEV_NOFLAT=new Set([B.CRATE,B.BARREL,B.TURRET,B.LAMP,B.PAD,B.GLASS]);     /* diese Blöcke ersetzt ein flaches Gerät nicht */
const devs=new Map();                /* idx -> {k,i,x,y,z (Blockmitte),hp,o Besitzer,d Richtung,u Block darunter,cd,fl Aufblitzen,s für den Schnappschuss vormerken,w Weltgerät} */
const DV={live:false,grant:false,next:null,undo:[],flat:new Map(),dirty:true,snapN:0,waitT:-9,rep:null,bar:null,ghost:null,base:null,
  req:new Map()};                    /* req: Host, je Spieler die Zeit des letzten Reparaturwunschs */
SFX.dvZap=v=>{tone('sawtooth',1900,240,.12,.12*v);noise(.1,.2*v,7000,1800);};
SFX.dvFrost=v=>{tone('sine',900,220,.5,.14*v);noise(.35,.14*v,6000,1500);};
SFX.dvFlame=v=>{noise(.6,.3*v,900,300);tone('sawtooth',140,70,.5,.08*v);};

/* ---------- Energie und Preise ---------- */
function devUsed(){
  let n=turrets.size*DEVICES.turret.e;
  for(const d of devs.values())if(!d.w)n+=DEVICES[d.k].e;                /* w = Weltgerät (Gewölbe): belegt keine Energie */
  return n;
}
const devMax=()=>Math.max(0,Math.round(mod('energyMax',DEV_ENERGY.base+DEV_ENERGY.wave*(G.waveState==='inter'?G.wave:Math.max(0,G.wave-1)))));
const devPrice=k=>Math.max(1,Math.round(mod('price',DEVICES[k].cost*rule('priceMul'),{k:'dev_'+k,dev:true})));
function devCostText(k){
  const D=DEVICES[k];
  return D.item?'Bauteil':(D.mat?D.mat[1]+' '+MAT_NAMES[D.mat[0]]:devPrice(k)+' ◆');
}
function devPayErr(k){
  const D=DEVICES[k];
  if(D.item)return (inv.mats[D.b]|0)>0?'':'Kein '+D.name+' im Gepäck (Automat)';
  if(D.mat)return (inv.mats[D.mat[0]]|0)>=D.mat[1]?'':'Zu wenig '+MAT_NAMES[D.mat[0]]+': '+D.mat[1]+' nötig';
  return PR.shards>=devPrice(k)?'':'Zu wenig Splitter: '+devPrice(k)+' ◆ nötig';
}
function devPay(k){
  const D=DEVICES[k];
  if(D.item)inv.mats[D.b]=Math.max(0,(inv.mats[D.b]|0)-1);
  else if(D.mat)inv.mats[D.mat[0]]=Math.max(0,(inv.mats[D.mat[0]]|0)-D.mat[1]);
  else PR.shards=Math.max(0,PR.shards-devPrice(k));
}
function devRefund(k){
  const D=DEVICES[k];
  if(D.mat){const n=Math.floor(D.mat[1]*DEV_REFUND);if(n>0){addMat(D.mat[0],n);popup('+'+n+' '+MAT_NAMES[D.mat[0]],'mat');}}
  else if(D.cost){const n=Math.floor(devPrice(k)*DEV_REFUND);if(n>0){PR.shards=Math.min(99999,PR.shards+n);popup('+'+n+' ◆','shard');}}
}

/* ---------- Platz prüfen (Vorschau beim Spieler und Prüfung beim Host) ---------- */
function devSpotErr(k,x,y,z){
  const D=DEVICES[k];
  if(!inWorld(x,y,z)||y>=WY-2)return 'Hier geht das nicht';
  const t=getB(x,y,z);
  if(D.flat)return !t||t===B.WATER||FIXED_BLOCKS.has(t)||DEV_NOFLAT.has(t)||getB(x,y+1,z)!==B.AIR?D.name+' braucht freien, festen Boden':'';
  if(t!==B.AIR&&t!==B.WATER)return 'Der Platz ist belegt';
  for(const q of frameTargets)if(!q.core&&!q.dead&&boxHitsCell(q.x,q.y,q.z,.3,1.8,x,y,z))return 'Dort steht jemand';
  return '';
}
function devLimitErr(k,x,z){
  const D=DEVICES[k],a=mod('devAnchor',null);
  if(a&&Math.hypot(x+.5-a.x,z+.5-a.z)>a.r)return 'Zu weit weg: höchstens '+a.r+' m vom '+a.name;
  return devUsed()+D.e>devMax()?'Zu wenig Energie: '+D.name+' braucht '+D.e+' ⚡':'';
}
/* Zelle, in die das gewählte Gerät käme: flache Geräte ersetzen den anvisierten Boden, alle anderen stehen davor */
function devCell(k){
  if(!look)return null;
  if(DEVICES[k].flat)return look.ny===1?[look.x,look.y,look.z]:null;
  const c=[look.x+look.nx,look.y+look.ny,look.z+look.nz];
  return cellFree(c[0],c[1],c[2])?c:null;
}
const devFacing=()=>Math.abs(viewDir[0])>Math.abs(viewDir[2])?(viewDir[0]>0?0:2):(viewDir[2]>0?1:3);
const devSel=()=>build.on&&rule('devices')?DEV_BY_BLOCK[BUILD_LIST[build.mat]]||null:null;
function devTryPlace(k){
  const D=DEVICES[k],c=devCell(k);
  build.cd=.3;
  if(time<DV.waitT)return;
  const why=!c?(D.flat?'Auf eine Bodenfläche zielen':'Kein Platz für '+D.name):(devSpotErr(k,c[0],c[1],c[2])||devLimitErr(k,c[0],c[2])||devPayErr(k));
  if(why){popup(why,'warn');sfx('deny');build.cd=.5;return;}
  DV.waitT=time+.4;
  request('devBuy',{k,i:bIdx(c[0],c[1],c[2]),d:devFacing()});
}
addMod('place',(v,mat)=>{
  const k=DEV_BY_BLOCK[mat];
  if(v||!k||!rule('devices'))return v;
  devTryPlace(k);
  return true;
});

/* ---------- Wünsche (Host) ---------- */
const devIdx=i=>Number.isInteger(i)&&i>=0&&i<WX*WY*WZ;
function devWho(id){
  if(id===NET.id)return P;
  const o=NET.players.get(id);
  return o?{x:o.tx,y:o.ty,z:o.tz}:null;
}
REQ.devBuy=(d,from)=>{
  if(!rule('devices')||!has(DEVICES,d.k)||!devIdx(d.i))return;
  const D=DEVICES[d.k],p=idxToXYZ(d.i),dir=clamp(d.d|0,0,3),who=devWho(from);
  if(!who||Math.hypot(who.x-p[0]-.5,who.y+1-p[1],who.z-p[2]-.5)>9)return;
  const why=devSpotErr(d.k,p[0],p[1],p[2])||devLimitErr(d.k,p[0],p[2]);
  if(why){emitEv('msg',{to:from,t:why});return;}
  DV.next={o:from,d:dir,u:D.flat?blocks[d.i]:0};DV.grant=true;
  try{emitEv('edits',{l:[d.i,D.b]});}finally{DV.grant=false;DV.next=null;}
  emitEv('dev',{i:d.i,k:d.k,by:from,d:dir});
};
REQ.devSell=(d,from)=>{
  const dev=devs.get(d.i);
  if(!dev)return;
  if(dev.w){emitEv('msg',{to:from,t:'Fallen des Gewölbes sitzen fest'});return;}
  if(dev.o!==from&&from!==NET.id){emitEv('msg',{to:from,t:'Nur Besitzer oder Host bauen das ab'});return;}
  devRemove(dev,from,'s');
};
REQ.devFix=(d,from)=>{
  const dev=devs.get(d.i),who=devWho(from);
  if(!dev||!who)return;
  const D=DEVICES[dev.k];
  if(D.hp<=1||dev.hp>=D.hp||time-(DV.req.get(from)||-9)<.25||Math.hypot(who.x-dev.x,who.y+1-dev.y,who.z-dev.z)>7)return;
  DV.req.set(from,time);
  dev.hp=Math.min(D.hp,dev.hp+DEV_FIX);dev.s=true;
  emitEv('devFix',{i:dev.i,by:from,h:Math.ceil(dev.hp)});
};
/* Host: Gerät entfernen. to = Spieler, der die Hälfte zurückbekommt (0 = niemand) · w = s abgebaut · x zerstört · m Mine gezündet */
function devRemove(dev,to,w){
  if(dev.w&&w!=='m'){dev.hp=DEVICES[dev.k].hp;return;}               /* Weltgeräte verschleissen nicht und lassen sich nicht abbauen */
  emitEv('devGone',{i:dev.i,k:dev.k,to:to|0,w});
  emitEv('edits',{l:[dev.i,dev.u||0]});
}
EV.dev=d=>{
  if(!has(DEVICES,d.k)||!devIdx(d.i))return;
  const dev=devs.get(d.i),p=idxToXYZ(d.i);
  if(dev){dev.o=Math.max(0,d.by|0);dev.d=clamp(d.d|0,0,3);dev.s=true;}
  if(d.by!==NET.id){sfxAt('place',p[0]+.5,p[1]+.5,p[2]+.5);return;}
  devPay(d.k);G.stats.built++;sfx('place');
};
EV.devGone=d=>{
  if(!has(DEVICES,d.k)||!devIdx(d.i))return;
  const p=idxToXYZ(d.i),D=DEVICES[d.k];
  if(d.w==='x'){burst(p[0]+.5,p[1]+.8,p[2]+.5,BLOCKS[D.b].col,16,4,null,{hit:true});burst(p[0]+.5,p[1]+.8,p[2]+.5,[1,.8,.3],6,5,null,{em:1});sfxAt('breakB',p[0]+.5,p[1]+.5,p[2]+.5,1.4);}
  if(d.w==='s')sfxAt('breakB',p[0]+.5,p[1]+.5,p[2]+.5);
  if(d.to===NET.id&&d.w==='s')devRefund(d.k);
};
EV.devFix=d=>{
  const dev=devs.get(d.i);
  if(!dev)return;
  if(Number.isFinite(d.h))dev.hp=clamp(d.h,0,DEVICES[dev.k].hp);
  burst(dev.x,dev.y+.4,dev.z,[1,.85,.4],5,3,null,{em:1});sfxAt('place',dev.x,dev.y,dev.z,.8);
  if(d.by===NET.id)inv.mats[B.METAL]=Math.max(0,(inv.mats[B.METAL]|0)-1);
};

/* ---------- Blöcke nachführen ---------- */
on('blockSet',(i,old,t)=>{
  if(old<B.TURRET&&t<B.TURRET)return;                               /* der Generator setzt Hunderttausende Blöcke: schnell wieder hinaus */
  const ko=DEV_BY_BLOCK[old],kn=DEV_BY_BLOCK[t];
  if(ko&&ko!=='turret'){devs.delete(i);DV.dirty=true;}
  if(!kn)return;
  if(DV.live&&!DV.grant&&isAuth()&&rule('devices'))DV.undo.push(i);   /* am Host vorbei gesetzt (roher Edit): wieder entfernen */
  if(kn==='turret')return;
  const p=idxToXYZ(i),n=DV.next||{};
  devs.set(i,{k:kn,i,x:p[0]+.5,y:p[1]+.5,z:p[2]+.5,hp:DEVICES[kn].hp,o:n.o|0,d:n.d|0,u:n.u|0,cd:1,fl:0,s:true});
  DV.dirty=true;
});
on('gen',()=>{devs.clear();DV.dirty=true;});
on('reset',()=>{
  if(!DV.base)DV.base=BUILD_LIST.slice();
  const rest=DV.base.filter(b=>b!==B.TURRET);                       /* Bauleiste je Modus: Tasten 4–9 sind hier die Geräte */
  BUILD_LIST.length=0;
  BUILD_LIST.push(...(rule('devices')?[...rest.slice(0,3),...DEV_ORDER.map(k=>DEVICES[k].b),...rest.slice(3)]:DV.base));
  Object.assign(DV,{live:false,grant:false,next:null,undo:[],dirty:true,snapN:0,waitT:-9,rep:null,ghost:null});
  DV.req.clear();
});
on('start',()=>{DV.live=true;document.body.classList.toggle('dv-mode',!!rule('devices'));});
/* Abbau läuft ganz über devSell: der Host gibt bei flachen Geräten den Bodenblock zurück, ein Wunsch 'edits' nähme ihn gleich wieder weg */
addMod('harvest',(v,i,t)=>{
  const k=DEV_BY_BLOCK[t];
  if(v||!k||k==='turret')return v;
  request('devSell',{i});G.stats.mined++;
  return true;
});
on('playerLeave',id=>DV.req.delete(id));

/* ---------- Simulation (nur Host/Solo) ---------- */
function devIndex(){
  DV.flat.clear();DV.dirty=false;
  for(const d of devs.values()){
    if(!DEVICES[d.k].flat)continue;
    const c=Math.floor(d.x)+Math.floor(d.z)*WX,l=DV.flat.get(c);
    if(l)l.push(d);else DV.flat.set(c,[d]);
  }
}
const devImmune=(e,what)=>!!VARIANTS[e.v]&&VARIANTS[e.v].immune===what;
const DEV_ACT={
  flamer(dev,D){
    const v=DEV_DIR[dev.d],y0=dev.y-.5;
    let hit=false;
    for(const e of enemies){
      if(e.dead)continue;
      const a=(e.x-dev.x)*v[0]+(e.z-dev.z)*v[1],s=Math.abs((e.x-dev.x)*v[1]-(e.z-dev.z)*v[0]);
      if(a>.4&&a<D.len+.5&&s<.9+e.hw&&e.y<y0+2&&e.y+e.hh>y0-.5){hit=true;break;}
    }
    if(!hit){dev.cd=.2;return;}
    dev.cd=D.cd;
    for(const a of [1.4,3.2])spawnFire(dev.x+v[0]*a,y0+.2,dev.z+v[1]*a,1.15,2.6,-1,1);
    emitEv('fx',{k:'dvFlame',x:dev.x,y:dev.y,z:dev.z,d:dev.d});
  },
  frost(dev,D){
    let n=0;
    for(const e of enemies){
      if(e.dead||Math.hypot(e.x-dev.x,e.y+e.hh/2-dev.y,e.z-dev.z)-e.hw>D.r)continue;
      n++;
      if(!devImmune(e,'frost'))e.slowT=Math.max(e.slowT||0,D.slowT);
    }
    if(!n){dev.cd=.3;return;}
    dev.cd=D.cd;
    emitEv('fx',{k:'dvFrost',x:dev.x,y:dev.y,z:dev.z,r:D.r});
  },
  tesla(dev,D){
    const oy=dev.y+1.5,l=[dev.x,oy,dev.z],done=[];
    let px=dev.x,py=oy,pz=dev.z,reach=D.r;
    for(let k=0;k<D.n;k++){
      let best=null,bd=reach;
      for(const e of enemies){
        if(e.dead||done.includes(e))continue;
        const d=Math.hypot(e.x-px,e.y+e.hh*.6-py,e.z-pz);
        if(d<bd&&(k>0||lineOfSight(px,py,pz,e.x,e.y+e.hh*.6,e.z))){bd=d;best=e;}
      }
      if(!best)break;
      done.push(best);
      const tx=best.x,ty=best.y+best.hh*.6,tz=best.z;
      l.push(r2(tx),r2(ty),r2(tz));
      damageEnemy(best,D.dmg,false,tx-px,tz-pz,-1,.3);
      px=tx;py=ty;pz=tz;reach=D.hop;
    }
    if(!done.length){dev.cd=.25;return;}
    dev.cd=D.cd;
    emitEv('fx',{k:'dvZap',l});
  }
};
/* Gegner direkt neben einem Turm schlagen im Vorbeigehen zu */
function devBitten(dev,D){
  for(const e of enemies){
    if(e.dead||e.cd>0||e.type==='bomber'||ENEMY[e.type].fly||Math.abs(e.y-dev.y+.5)>1.6)continue;
    if(Math.max(Math.abs(e.x-dev.x),Math.abs(e.z-dev.z))>.95+e.hw)continue;
    e.cd=ENEMY[e.type].smash?1.5:1;e.atk=1;
    dev.hp-=e.dmg;dev.s=true;
    emitEv('fx',{k:'chip',x:dev.x,y:dev.y,z:dev.z,b:D.b});
  }
}
on('updateAuth',dt=>{
  if(DV.undo.length){
    const l=[];
    for(const i of DV.undo)if(DEV_BY_BLOCK[blocks[i]])l.push(i,devs.has(i)?devs.get(i).u||0:0);
    DV.undo=[];
    if(l.length)emitEv('edits',{l});
  }
  if(!devs.size)return;
  if(DV.dirty)devIndex();
  if(DV.flat.size)for(const e of enemies){
    if(e.dead)continue;
    const l=DV.flat.get(Math.floor(e.x)+Math.floor(e.z)*WX);
    if(!l)continue;
    for(const dev of l){
      if(e.y<dev.y+.3||e.y>dev.y+1.3||!devs.has(dev.i))continue;      /* Füsse auf der Platte */
      const D=DEVICES[dev.k];
      if(dev.k==='mine'){
        devRemove(dev,0,'m');
        doBoom({x:dev.x,y:dev.y+.8,z:dev.z,r:D.r,dmg:D.dmg,bp:0,k:''},-1);
        break;
      }
      e.x-=e.vx*dt*D.slow;e.z-=e.vz*dt*D.slow;                        /* 30 % langsamer: einen Teil des Schritts zurücknehmen */
      if(time<(e.spT||0))continue;
      e.spT=time+D.tick;
      dev.hp--;dev.s=true;
      damageEnemy(e,D.dmg,false,0,0,-1,0);
      if(dev.hp<=0)devRemove(dev,0,'x');
      if(e.dead)break;
    }
  }
  DV.tick=(DV.tick||0)-dt;
  const bite=DV.tick<=0;
  if(bite)DV.tick=.25;
  for(const dev of [...devs.values()]){
    const D=DEVICES[dev.k];
    if(D.flat)continue;
    if(bite)devBitten(dev,D);
    if(dev.hp<=0){devRemove(dev,0,'x');continue;}
    dev.cd-=dt;
    if(dev.cd<=0)DEV_ACT[dev.k](dev,D);
  }
});
/* Explosionen von Gegnern beschädigen Türme im Umkreis; flache Geräte liegen geschützt im Boden */
on('boomAuth',d=>{
  if(d.by!==0||!(d.dmg>0)||!devs.size)return;
  for(const dev of devs.values()){
    if(DEVICES[dev.k].flat)continue;
    const dd=Math.hypot(dev.x-d.x,dev.y-d.y,dev.z-d.z)-.5;
    if(dd<d.r){dev.hp-=d.dmg*(1-clamp(dd/d.r,0,1)*.75);dev.s=true;}
  }
});

/* ---------- Effekte bei allen ---------- */
const devAt=d=>Number.isFinite(d.x+d.y+d.z)?devs.get(bIdx(Math.floor(d.x),Math.floor(d.y),Math.floor(d.z)))||null:null;
FX.dvFlame=d=>{
  if(!Number.isFinite(d.x+d.y+d.z))return;
  const dev=devAt(d),v=DEV_DIR[clamp(d.d|0,0,3)];
  if(dev)dev.fl=.6;
  for(let a=.8;a<4;a+=.8)burst(d.x+v[0]*a,d.y,d.z+v[1]*a,[1,.6,.15],5,3,[v[0],0,v[1]],{em:1,grav:-2});
  sfxAt('dvFlame',d.x,d.y,d.z,1.3);
};
FX.dvFrost=d=>{
  if(!Number.isFinite(d.x+d.y+d.z))return;
  const dev=devAt(d),r=clamp(+d.r||6,1,12);
  if(dev)dev.fl=.5;
  if(camDist(d.x,d.y,d.z)<90)for(let i=0;i<28;i++){
    const a=i/28*6.283;
    addParticle(d.x,d.y+.2,d.z,Math.cos(a)*r*1.6,.4,Math.sin(a)*r*1.6,.6,.12,[.7,.92,1],{em:1,grav:0});
  }
  addLight(d.x,d.y+1,d.z,[.4,.8,1],r*2.2,.4);sfxAt('dvFrost',d.x,d.y,d.z,1.2);
};
FX.dvZap=d=>{
  const l=d.l;
  if(!Array.isArray(l)||l.length<6||l.length>30||!l.every(Number.isFinite))return;
  const dev=devs.get(bIdx(Math.floor(l[0]),Math.floor(l[1]-1.5),Math.floor(l[2])));
  if(dev)dev.fl=.25;
  for(let i=3;i+2<l.length;i+=3){
    const ax=l[i-3],ay=l[i-2],az=l[i-1],bx=l[i],by=l[i+1],bz=l[i+2];
    const mx=(ax+bx)/2+rr(-.5,.5),my=(ay+by)/2+rr(-.4,.6),mz=(az+bz)/2+rr(-.5,.5);     /* Knick in der Mitte: sieht nach Blitz aus */
    addTracer(ax,ay,az,mx,my,mz,[.7,.75,1],.07,.16);addTracer(mx,my,mz,bx,by,bz,[.7,.75,1],.07,.16);
    burst(bx,by,bz,[.75,.8,1],6,4,null,{em:1,grav:2});
  }
  addLight(l[0],l[1],l[2],[.6,.6,1],12,.18);sfxAt('dvZap',l[0],l[1],l[2],1.2);
};

/* ---------- Netz und Spielstand ---------- */
on('snap',x=>{
  if(!devs.size)return;
  const all=DV.snapN++%12===0,l=[];                                 /* geänderte Geräte sofort, die ganze Liste einmal je Sekunde */
  for(const d of devs.values())if(!d.w&&(all||d.s)){d.s=false;l.push(d.i,Math.ceil(d.hp),d.o*4+d.d);}      /* Weltgeräte kennt jeder aus dem Seed */
  if(l.length)x.dv=l;
});
on('snapApply',x=>{
  const l=x.dv;
  if(!Array.isArray(l))return;
  for(let k=0;k+2<l.length&&k<900;k+=3){
    const d=devs.get(l[k]);
    if(!d||!Number.isFinite(l[k+1]+l[k+2]))continue;
    d.hp=clamp(l[k+1],0,DEVICES[d.k].hp);d.o=clamp(l[k+2]>>2,0,9999);d.d=l[k+2]&3;
  }
});
on('save',o=>{
  if(!rule('devices'))return;
  const l=[];
  for(const d of devs.values())if(!d.w)l.push(d.i,Math.ceil(d.hp),d.o,d.d,d.u);
  o.dev={l};
});
on('restore',(o,old)=>{
  const l=o.dev&&o.dev.l;
  if(old||!Array.isArray(l))return;
  for(let k=0;k+4<l.length&&k<5000;k+=5){
    const d=devs.get(l[k]);
    if(!d)continue;
    const D=DEVICES[d.k],u=l[k+4];
    d.hp=clamp(+l[k+1]||D.hp,1,D.hp);d.o=clamp(l[k+2]|0,0,9999);d.d=clamp(l[k+3]|0,0,3);
    d.u=D.flat&&validBlock(u)&&u!==B.WATER&&!FIXED_BLOCKS.has(u)?u:0;
  }
});

/* ---------- Bedienung: Vorschau, Reparieren, Hinweis ---------- */
on('update',dt=>{
  const k=devSel();
  DV.ghost=null;
  if(k){
    const c=devCell(k);
    if(c)DV.ghost={k,c,ok:!(devSpotErr(k,c[0],c[1],c[2])||devLimitErr(k,c[0],c[2]))};
    build.cells=c&&!DEVICES[k].flat?[c]:[];                        /* Geräte stehen einzeln, die Bauform gilt für sie nicht */
  }
  const rp=DV.rep;
  if(!rp)return;
  const dev=look&&keys.KeyE&&!P.dead&&look.t<4.6?devs.get(bIdx(look.x,look.y,look.z)):null;
  if(!dev||dev.i!==rp.i){DV.rep=null;return;}
  rp.t-=dt;
  if(rp.t>0)return;
  rp.t=.35;
  const D=DEVICES[dev.k];
  if(D.hp<=1||dev.hp>=D.hp){popup(D.name+' ist unbeschädigt','warn');DV.rep=null;}
  else if((inv.mats[B.METAL]|0)<1){popup('Kein Metall zum Reparieren','warn');sfx('empty');DV.rep=null;}
  else request('devFix',{i:dev.i});
});
INTERACT.push(()=>{
  if(!rule('devices')||!look||look.t>4.6)return false;
  const dev=devs.get(bIdx(look.x,look.y,look.z));
  if(!dev)return false;
  DV.rep={i:dev.i,t:.2};
  return true;
});
PROMPTS.push(input=>{
  if(!devs.size||!look||look.t>4.6)return '';
  const dev=devs.get(bIdx(look.x,look.y,look.z));
  if(!dev)return '';
  if(dev.w)return DEVICES[dev.k].name+' · Falle des Gewölbes';
  const D=DEVICES[dev.k],mine=dev.o===NET.id||isAuth();
  const info=D.name+(D.hp>1?' '+Math.ceil(dev.hp)+' / '+D.hp:'')+(dev.o&&dev.o!==NET.id?' · von '+coopName(dev.o):'');
  const remove=mine?'  ·  Spitzhacke: abbauen, '+Math.round(DEV_REFUND*100)+' % zurück':'';
  if(D.hp<=1||dev.hp>=D.hp)return info+remove;
  const fix='reparieren (1 Metall = '+DEV_FIX+')';
  return actionPrompt(input,'Reparieren',info+'  ·  E halten: '+fix+remove,info+' · '+fix,'device');
});

/* ---------- Bauleiste: Preise, Energie und Beschreibung ---------- */
on('hudSlow',()=>{
  const bar=UI.buildBar,show=build.on&&!!rule('devices');
  if(!bar)return;
  bar.classList.toggle('dv',show);
  if(!show)return;
  const mats=bar.firstElementChild,used=devUsed(),max=devMax();
  if(!mats)return;
  BUILD_LIST.forEach((b,i)=>{
    const k=DEV_BY_BLOCK[b],m=mats.children[i];
    if(!k||!m||!m.firstElementChild)return;
    const D=DEVICES[k];
    setTxt(m.firstElementChild,D.item?String(inv.mats[b]|0):devCostText(k));
    m.classList.add('dev');
    m.classList.toggle('none',!!devPayErr(k)||used+D.e>max);
    m.dataset.e=D.e?'⚡ '+D.e:'';
  });
  if(!DV.bar)DV.bar=el('div','dv-energy');
  if(DV.bar.parentNode!==bar)bar.insertBefore(DV.bar,bar.lastElementChild);
  const k=devSel();
  setTxt(DV.bar,'⚡ '+used+' / '+max+' Energie belegt'+(k?'  ·  '+DEVICES[k].name+': '+DEVICES[k].desc:isTouchActive()?'  ·  Für Geräte wischen':'  ·  Tasten 4–9: Fallen und Türme'));
  DV.bar.classList.toggle('full',used>=max);
});
on('minimap',dot=>{if(rule('devices'))for(const d of devs.values())if(!d.w)dot(d.x,d.z,DEVICES[d.k].css,3);});

/* ---------- Modelle ---------- */
const DCOL={steel:[.56,.60,.66],dark:[.16,.17,.20],copper:[.76,.50,.24],tank:[.70,.30,.12]};
const DEV_DRAW={
  spikes(d,near){
    if(!near)return;
    const y=d.y+.61;
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)boxAA(batOpaque,d.x+a*.31,y,d.z+b*.31,.09,.22,.09,DCOL.steel,0);
  },
  mine(d){
    const y=d.y+.5,lit=Math.sin(time*7+d.i)>.3;
    boxAA(batOpaque,d.x,y+.05,d.z,.44,.1,.44,DCOL.dark,0);
    boxAA(lit?batGlow:batOpaque,d.x,y+.13,d.z,.13,.07,.13,lit?[1,.16,.1]:[.3,.05,.05],lit?1:0);
  },
  flamer(d){
    const v=DEV_DIR[d.d],hot=d.fl>0;
    boxAA(batOpaque,d.x+v[0]*.57,d.y+.02,d.z+v[1]*.57,v[0]?.16:.36,.26,v[1]?.16:.36,DCOL.dark,0);
    boxAA(batGlow,d.x+v[0]*.66,d.y+.02,d.z+v[1]*.66,v[0]?.05:.22,.12,v[1]?.05:.22,hot?[1,.62,.16]:[.55,.22,.05],1);
    boxAA(batOpaque,d.x-v[0]*.12,d.y+.63,d.z-v[1]*.12,.42,.26,.42,DCOL.tank,0);
    boxAA(batOpaque,d.x-v[0]*.12,d.y+.80,d.z-v[1]*.12,.16,.1,.16,DCOL.dark,0);
  },
  frost(d){
    const y=d.y+.5,p=1+d.fl*.9;
    boxAA(batOpaque,d.x,y+.28,d.z,.16,.56,.16,DCOL.steel,0);
    boxYP(batOpaque,d.x,y+.52,d.z,.52,.06,.52,DCOL.dark,time*.6,0);
    boxYP(batGlow,d.x,y+.88+Math.sin(time*2+d.i)*.05,d.z,.32*p,.32*p,.32*p,[.45,.85,1],time*1.2,.62,1);
  },
  tesla(d){
    const y=d.y+.5,hot=d.fl>0;
    boxAA(batOpaque,d.x,y+.45,d.z,.14,.9,.14,DCOL.dark,0);
    for(const h of [.26,.5,.74])boxAA(batOpaque,d.x,y+h,d.z,.36-h*.14,.06,.36-h*.14,DCOL.copper,0);
    boxYP(batGlow,d.x,y+1.04,d.z,hot?.38:.3,hot?.38:.3,hot?.38:.3,hot?[.92,.95,1]:[.55,.5,1],time*2,.5,1);
  }
};
function devGhostDraw(g){
  const D=DEVICES[g.k],c=g.c,p=.7+.3*Math.sin(time*6),col=g.ok?[.10*p,.42*p,.30*p]:[.55*p,.10*p,.08*p];
  if(D.flat)boxAA(batGlow,c[0]+.5,c[1]+1.05,c[2]+.5,.96,.1,.96,col,1);
  else if(!g.ok)boxAA(batGlow,c[0]+.5,c[1]+.5,c[2]+.5,1,1,1,col,1);
  if(g.k==='flamer'){                                             /* Feuerstreifen der Flammenfalle andeuten */
    const v=DEV_DIR[devFacing()];
    for(let a=1;a<=D.len;a++)boxAA(batGlow,c[0]+.5+v[0]*a,c[1]+.06,c[2]+.5+v[1]*a,.5,.05,.5,[.5*p,.22*p,.04*p],1);
  }
}
on('draw',far=>{
  if(DV.ghost)devGhostDraw(DV.ghost);
  if(!devs.size)return;
  const lookI=look&&look.t<6?bIdx(look.x,look.y,look.z):-1;
  for(const d of devs.values()){
    const dist=camDist(d.x,d.y,d.z);
    if(dist>(d.w?30:far))continue;                                  /* Weltgeräte liegen unter Tage: nur aus der Nähe zeichnen */
    d.fl=Math.max(0,d.fl-lastDt);
    DEV_DRAW[d.k](d,dist<70);
    const D=DEVICES[d.k];
    if(D.hp<=1||dist>40||(d.hp>=D.hp&&d.i!==lookI))continue;       /* Lebensbalken: beschädigt oder anvisiert */
    const f=clamp(d.hp/D.hp,0,1),w=.8,y=d.y+(D.flat?.95:1.75),rx=rightV[0],rz=rightV[2];
    boxAxes(batOpaque,d.x,y,d.z,rx*w/2,0,rz*w/2,0,.045,0,viewDir[0]*.01,viewDir[1]*.01,viewDir[2]*.01,.05,.05,.06,0);
    boxAxes(batGlow,d.x-rx*w*(1-f)/2,y,d.z-rz*w*(1-f)/2,rx*w*f/2,0,rz*w*f/2,0,.03,0,viewDir[0]*.02,viewDir[1]*.02,viewDir[2]*.02,
      f<.35?.9:.25,f<.35?.2:.8,f<.35?.15:.35,1);
  }
});
