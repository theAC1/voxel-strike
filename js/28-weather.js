'use strict';
/* ---------------- Wetter-Ereignisse (Issue #7) ----------------
   Manche Wellen stehen unter einem Ereignis, das für ihre Dauer Sicht, Gegner und Belohnung verschiebt.
   G.event  = Kennung aus EVENTS: im Kampf das Ereignis der laufenden Welle, in der Pause das der nächsten ('' = keines).
              Der Host würfelt beim Wellenende (Haken waveCleared); Gäste erhalten die Kennung im Schnappschuss (Schlüssel wx).
   G.eventT = 0..1, wie weit Himmel, Sicht und Partikel umgeschlagen sind – rechnet jeder Client selbst.
   Die Regeln gelten nur während der Welle (evOn()); jeder Client rechnet sie aus der Kennung.
   Blitze und Aschebrocken plant der Host (timers) und kündigt sie über die Effekte wxw/wxb/wxa an. */
const WX_FROM=3,WX_CHANCE=.3,WX_LEAD=10,WX_FADE=4,WX_XP=1.5,WX_WARN=1,WX_FALL=1.1,WX_ROOF=6;
/* biome = passende Biome (dreifaches Gewicht) · night = nur nachts, dann überall passend
   fog = Nebelfarbe · fogK = wie stark der Himmel die Nebelfarbe annimmt · far/near = Sichtweite in Metern
   dim/tint = Helligkeit und Färbung des Lichts · wx/rate = Partikelart und Menge pro Sekunde (Regen: Zahl der Striche) · variant = Gegner-Variante (VARIANTS)
   Regelwerte: budget/elite/shards (Blutmond) · aim/noMap (Sandsturm) · slow/fireMul (Blizzard) · rock (Aschregen: Sekunden zwischen Brocken)
   bolt/boltR (Gewitter: Sekunden zwischen Blitzen, Radius) · phantoms (Nebel) · heal/bounce (Sporenregen) · wind/tail (Laubsturm) */
const EVENTS={
  blood:{name:'Blutmond',   ann:'Ein Blutmond geht auf',  info:'mehr Gegner und Elite · doppelte Splitter',css:'#ff5a4a',
    biome:[],night:true,fog:[.30,.035,.05],fogK:.92,far:120,near:56,dim:1,tint:[2.3,.55,.55],wx:'blood',rate:18,variant:0,
    budget:1.35,elite:2,shards:2},
  sand: {name:'Sandsturm',  ann:'Ein Sandsturm zieht auf',info:'Sicht 25 m · Minikarte gestört',css:'#e8c776',
    biome:[BIOME.DESERT],fog:[.80,.66,.40],fogK:1,far:25,near:2,dim:.62,tint:[1.1,.95,.7],wx:'dust',rate:230,variant:2,
    aim:.17,noMap:true},
  blizz:{name:'Blizzard',   ann:'Ein Blizzard zieht auf', info:'im Freien langsamer · Feuer brennt kürzer',css:'#bfe6ff',
    biome:[BIOME.SNOW],fog:[.64,.77,.90],fogK:1,far:36,near:3,dim:.7,tint:[.9,.95,1.05],wx:'snow',rate:250,variant:1,
    slow:.85,fireMul:.5},
  ash:  {name:'Aschregen',  ann:'Aschregen setzt ein',    info:'glühende Brocken legen Feuer',css:'#ff8a3d',
    biome:[BIOME.ASH],fog:[.24,.13,.10],fogK:.95,far:52,near:7,dim:.5,tint:[1.15,.6,.45],wx:'ash',rate:75,variant:3,
    rock:[.7,1.5]},
  storm:{name:'Gewitter',   ann:'Ein Gewitter zieht auf', info:'Blitze schlagen ein · Metall zieht sie an',css:'#9db8ff',
    biome:[BIOME.MEADOW,BIOME.ROCK],fog:[.17,.20,.27],fogK:.92,far:90,near:18,dim:.3,tint:[.7,.8,1.1],wx:'rain',rate:170,variant:0,
    bolt:[4,8],boltR:3},
  fog:  {name:'Nebel',      ann:'Dichter Nebel zieht auf',info:'Sicht 18 m · Phantome lauern',css:'#cfd8d4',
    biome:[BIOME.SWAMP],fog:[.60,.66,.64],fogK:1,far:18,near:1,dim:.6,tint:[.9,.95,.95],wx:'mist',rate:45,variant:4,
    phantoms:3},
  spore:{name:'Sporenregen',ann:'Sporenregen setzt ein',  info:'Gegner heilen · Pilzhüte federn höher',css:'#c58bff',
    biome:[BIOME.SHROOM],fog:[.44,.26,.58],fogK:.85,far:58,near:9,dim:.75,tint:[.9,.7,1.2],wx:'spore',rate:80,variant:4,
    heal:.02,bounce:1.35},
  leaf: {name:'Laubsturm',  ann:'Ein Laubsturm zieht auf',info:'Rückenwind · Würfe und Raketen driften',css:'#ffab4a',
    biome:[BIOME.AUTUMN],fog:[.82,.56,.28],fogK:.7,far:72,near:14,dim:.9,tint:[1.15,.9,.6],wx:'leaf',rate:150,variant:0,
    wind:7,tail:.2}
};
const EVENT_IDS=Object.keys(EVENTS);
const WX_DRIFT={grenade:1,molotov:1,frost:1,rocket:1.3};          /* was der Laubsturm abtreibt (Faktor auf wind) */
const WX_NOWX=new Map(BIOMES.map(b=>[b,Object.assign({},b,{wx:null})]));   /* Biom ohne eigene Partikel, solange ein Ereignis sichtbar ist */

/* Laufzeit des Moduls. id = gerade sichtbares Ereignis (hinkt G.event beim Ein- und Ausblenden nach) */
const wx={id:'',key:'',acc:0,flash:0,sndT:0,clearT:-99,shardT:0,shardM:1,boltT:0,rockT:0,tick:0,crate:null,wk:-1,wd:[1,0],
  warns:[],bolts:[],rocks:[],spots:[],el:null};

/* Regeln des laufenden Ereignisses oder null */
const evOn=()=>G.waveState==='combat'&&has(EVENTS,G.event)&&rule('waves')?EVENTS[G.event]:null;
/* 0 = nichts zu sehen · 1 = Ansage (die letzten WX_LEAD Sekunden der Pause) · 2 = Welle läuft */
function wxPhase(){
  if(!has(EVENTS,G.event)||!rule('waves'))return 0;
  return G.waveState==='combat'?2:(G.interT<=WX_LEAD?1:0);
}
/* Windrichtung der Welle: aus Wellennummer und Welt, damit Host und Gäste ohne Abstimmung dieselbe haben */
function windDir(){
  const w=G.wave+(G.waveState==='inter'?1:0);
  if(w!==wx.wk){wx.wk=w;const a=hash2(w,worldSeed%977,53)*Math.PI*2;wx.wd=[Math.cos(a),Math.sin(a)];}
  return wx.wd;
}
/* fester Block bis WX_ROOF über dem Kopf? (y = Scheitel) */
function roofed(x,y,z){
  const bx=Math.floor(x),bz=Math.floor(z),hy=Math.floor(y);
  for(let i=1;i<=WX_ROOF;i++)if(solid(bx,hy+i,bz))return true;
  return false;
}

/* ---------- Auswahl (Host) ---------- */
/* Ereignis für Welle w würfeln: ab WX_FROM, nie in Boss-Wellen, nur in Modi mit Wellen. Das Biom des Hosts zählt dreifach */
function rollEvent(w,rnd){
  rnd=rnd||runGen('event',w);
  if(!rule('waves')||w<WX_FROM||w%5===0||rnd()>=WX_CHANCE)return '';
  const [bi,night]=mod('eventCtx',[biomeAt(P.x,P.z),Math.sin((G.dayT+Math.max(0,G.interT)/DAY_LENGTH)*Math.PI*2)<-.3],w);   /* Mond steht beim Wellenbeginn hoch */
  return EVENT_IDS[weightedIndex(EVENT_IDS.map(id=>{const E=EVENTS[id];return E.night?(night?3:0):(E.biome.includes(bi)?3:1);}),rnd)];
}
on('waveCleared',n=>{
  if(has(EVENTS,G.event)&&rule('supply'))                           /* Kiste dieser Welle merken: sie bringt einen Gegenstand mehr */
    for(let i=projs.length-1;i>=0;i--)if(projs[i].kind==='supply'&&projs[i].auth){wx.crate=projs[i];break;}
  G.event=rollEvent(n+1);
  const E=EVENTS[G.event];
  if(E){wx.boltT=E.bolt?rr(2,4):0;wx.rockT=E.rock?1.5:0;}
});
on('start',fromSave=>{if(fromSave&&isAuth())G.event=rollEvent(G.wave+1);});     /* nach dem Laden beginnt die Welle neu und würfelt neu */
on('updateAuth',dt=>{
  if(wx.crate&&wx.crate.dead){                                       /* Versorgungskiste der Ereignis-Welle ist gelandet */
    const p=wx.crate;wx.crate=null;
    if(p.y>0)spawnLoot([rollMisc()],p.x,p.y+.6,p.z);
  }
  if(wx.spots.length){                                              /* Feuer der Aschebrocken zünden auch Gegner an */
    wx.tick-=dt;
    const hit=wx.tick<=0;
    if(hit)wx.tick=FIRE.tick;
    for(const s of wx.spots){
      s.t-=dt;
      if(hit)for(const e of enemies)if(!e.dead&&Math.hypot(e.x-s.x,e.z-s.z)<s.r+e.hw&&e.y<s.y+2.4&&e.y+e.hh>s.y-1&&igniteEnemy(e,0,3))
        damageEnemy(e,FIRE.dps*FIRE.tick,false,0,0,0,0);
    }
    wx.spots=wx.spots.filter(s=>s.t>0);
  }
  const E=evOn();
  if(!E)return;
  if(E.night)G.dayT=(G.dayT-dt/DAY_LENGTH+1)%1;                     /* der Blutmond hält die Nacht fest */
  if(E.heal)for(const e of enemies)if(!e.dead&&e.hp<e.maxHp)e.hp=Math.min(e.maxHp,e.hp+e.maxHp*E.heal*dt);
  if(E.bolt){wx.boltT-=dt;if(wx.boltT<=0){wx.boltT=rr(E.bolt[0],E.bolt[1]);planBolt(E);}}
  if(E.rock){wx.rockT-=dt;if(wx.rockT<=0){wx.rockT=rr(E.rock[0],E.rock[1])/(1+.3*(playerCount()-1));planRock();}}
});
/* höchster Metallblock oder Geschütz unter freiem Himmel im Umkreis R (bei gleicher Höhe der nähere) */
function findRod(x,z,R){
  let best=null,top=-1,bd=1e9;
  for(let dz=-R;dz<=R;dz++)for(let dx=-R;dx<=R;dx++){
    const cx=x+dx,cz=z+dz,d=dx*dx+dz*dz;
    if(d>R*R||cx<0||cx>=WX||cz<0||cz>=WZ)continue;
    const y=hTop[cx+cz*WX],t=blocks[bIdx(cx,y,cz)];
    if((t===B.METAL||t===B.TURRET)&&(y>top||(y===top&&d<bd))){best=[cx,cz];top=y;bd=d;}
  }
  return best;
}
/* Blitz: Einschlagstelle in der Nähe eines Spielers wählen, ansagen, nach WX_WARN Sekunden einschlagen */
function planBolt(E){
  const ts=frameTargets.filter(t=>!t.dead);
  if(!ts.length)return;
  const t=pickRandom(ts),a=Math.random()*6.283,d=rr(0,14);
  let x=clamp(Math.floor(t.x+Math.cos(a)*d),1,WX-2),z=clamp(Math.floor(t.z+Math.sin(a)*d),1,WZ-2);
  const rod=findRod(x,z,10);
  if(rod){x=rod[0];z=rod[1];}
  const p=[x+.5,hTop[x+z*WX]+1,z+.5];
  emitEv('fx',{k:'wxw',x:p[0],y:p[1],z:p[2],r:E.boltR});
  timers.push({t:WX_WARN,fn:()=>strikeBolt(p[0],p[1],p[2],E.boltR)});
}
function strikeBolt(x,y,z,r){
  emitEv('fx',{k:'wxb',x,y,z});
  for(const e of enemies){
    if(e.dead)continue;
    const dd=Math.hypot(e.x-x,e.y+e.hh/2-y,e.z-z)-e.hw;
    if(dd<r)damageEnemy(e,140*(1-clamp(dd/r,0,1)*.6),false,e.x-x,e.z-z,0,1.5);
  }
  doBoom({x,y:y+.4,z,r,dmg:45,bp:0,k:'plasma'},0);                   /* Schaden und Rückstoss für Spieler im Umkreis */
}
/* Aschebrocken: fällt neben einen Spieler oder auf einen Gegner und legt ein kleines Feuer */
function planRock(){
  const ts=frameTargets.filter(t=>!t.dead),foes=enemies.filter(e=>!e.dead);
  if(!ts.length)return;
  let x,z;
  if(foes.length&&Math.random()<.3){const e=pickRandom(foes);x=e.x+rr(-1.5,1.5);z=e.z+rr(-1.5,1.5);}
  else{const t=pickRandom(ts),a=Math.random()*6.283,d=rr(3,22);x=t.x+Math.cos(a)*d;z=t.z+Math.sin(a)*d;}
  x=clamp(x,1.5,WX-1.5);z=clamp(z,1.5,WZ-1.5);
  const cx=Math.floor(x),cz=Math.floor(z),y=hTop[cx+cz*WX]+1;
  if(getB(cx,y,cz)===B.WATER)return;
  emitEv('fx',{k:'wxa',x:r2(x),y,z:r2(z)});
  timers.push({t:WX_FALL,fn:()=>rockHit(r2(x),y,r2(z))});
}
function rockHit(x,y,z){
  for(const e of enemies)if(!e.dead&&Math.hypot(e.x-x,e.y+e.hh/2-y,e.z-z)-e.hw<2&&igniteEnemy(e,0,3))damageEnemy(e,20,false,e.x-x,e.z-z,0,1);
  doBoom({x,y:y+.3,z,r:2,dmg:14,bp:0,k:'ember'},0);
  spawnFire(x,y,z,1.6,4,0,1);
  wx.spots.push({x,y,z,r:1.6,t:4});
}

/* ---------- Effekte bei allen ---------- */
const wxVec=d=>Number.isFinite(d.x+d.y+d.z);
FX.wxw=d=>{                                                          /* Vorwarnung: Ring am Boden, knisternder Strahl */
  if(!wxVec(d)||wx.warns.length>=16)return;
  wx.warns.push({x:d.x,y:d.y,z:d.z,r:clamp(+d.r||3,1,6),t:WX_WARN});
  sfxAt('zap',d.x,d.y,d.z,.6);
};
FX.wxb=d=>{                                                          /* Einschlag: Zickzack vom Himmel, Lichtblitz, Donner */
  if(!wxVec(d)||wx.bolts.length>=16)return;
  const pts=[];
  for(let i=0;i<=9;i++){const k=i/9,s=(1-k)*5;pts.push([d.x+(i<9?rr(-s,s):0)+(1-k)*6,d.y+(1-k)*48,d.z+(i<9?rr(-s,s):0)]);}
  wx.bolts.push({pts,t:.3});
  const dist=camDist(d.x,d.y,d.z);
  wx.flash=Math.max(wx.flash,clamp(1.15-dist/70,.25,1));
  addLight(d.x,d.y+1.5,d.z,[.75,.85,1],38,.4);
  burst(d.x,d.y+.3,d.z,[.8,.9,1],26,7,[0,1,0],{em:1,grav:9});
  smokePuff(d.x,d.y+.4,d.z,5,.9);
  addShake(clamp((40-dist)*.006,0,.18),.26);
  sfxAt('explode',d.x,d.y,d.z,1.8);sfxAt('zap',d.x,d.y,d.z,1.6);
  noise(1.9,.32*clamp(1.2-dist/90,.1,1),240,45,.12);
};
FX.wxa=d=>{                                                          /* Aschebrocken im Anflug */
  if(!wxVec(d)||wx.rocks.length>=40)return;
  wx.rocks.push({x:d.x,y:d.y,z:d.z,ox:rr(-5,5),oz:rr(-5,5),t:WX_FALL});
};
const rockPos=r=>[r.x+r.ox*r.t/WX_FALL,r.y+r.t*27,r.z+r.oz*r.t/WX_FALL];

/* Ansage in der Pause: Banner (oder Hinweis, solange das Banner der überstandenen Welle noch steht) */
function announceEvent(E){
  const sub=E.ann+' · '+E.info;
  if(time-wx.clearT<3.9)toast(E.name+': '+sub);
  else showBanner(E.name.toUpperCase(),sub,3800);
  noise(1.8,.2,180,1100);tone('sawtooth',98,73,1.1,.07);
}
on('waveClear',()=>{
  wx.clearT=time;
  const E=has(EVENTS,G.event)?EVENTS[G.event]:null;
  if(E&&E.shards){wx.shardT=time+12;wx.shardM=E.shards;}               /* Splitter der letzten Kills zählen noch doppelt */
});
on('update',dt=>{
  const ph=wxPhase(),want=ph?G.event:'';
  if(wx.id!==want){                                                   /* anderes oder kein Ereignis: erst ausblenden, dann wechseln */
    G.eventT=Math.max(0,G.eventT-dt/WX_FADE);
    if(G.eventT<=0){wx.id=want;wx.acc=0;}
  }else if(ph===2)G.eventT=Math.min(1,G.eventT+dt/2.5);
  else if(ph===1)G.eventT=Math.max(G.eventT,clamp(1-G.interT/WX_LEAD,0,1));      /* Himmel schlägt bis zum Wellenbeginn um */
  const key=ph?G.event+(G.wave+(ph===1?1:0)):'';
  if(key!==wx.key){wx.key=key;if(ph===1)announceEvent(EVENTS[G.event]);}
  wx.flash=Math.max(0,wx.flash-dt*2.4);
  for(const w of wx.warns){
    w.t-=dt;
    if(Math.random()<.6)addParticle(w.x+rr(-.3,.3),w.y+rr(0,2.5),w.z+rr(-.3,.3),rr(-1,1),rr(1,5),rr(-1,1),.25,.06,[.7,.85,1],{em:1,grav:0});
  }
  for(const b of wx.bolts)b.t-=dt;
  for(const r of wx.rocks){
    r.t-=dt;
    const p=rockPos(r);
    addParticle(p[0],p[1],p[2],rr(-.5,.5),rr(.5,2),rr(-.5,.5),.45,.12,Math.random()<.5?[1,.5,.1]:[.35,.3,.3],{em:1,grav:-1});
  }
  wx.warns=wx.warns.filter(w=>w.t>0);wx.bolts=wx.bolts.filter(b=>b.t>0);wx.rocks=wx.rocks.filter(r=>r.t>0);
  wxParticles(dt);
});
/* Wetterpartikel des sichtbaren Ereignisses um die Kamera (die des Bioms ruhen so lange, siehe 'ambience') */
function wxParticles(dt){
  const E=EVENTS[wx.id],k=G.eventT;
  if(!E||k<=.03||P.headWater||mod('wxOff',false))return;
  wx.sndT-=dt;
  if(wx.sndT<=0){                                                     /* Wind, Regen, Grollen */
    wx.sndT=rr(.7,1.2);
    if(E.wx==='rain')noise(1.1,.055*k,5200,3400);
    else if(E.wx==='dust'||E.wx==='snow'||E.wx==='leaf')noise(1.4,.075*k,rr(350,700),rr(900,1700));
    else if(E.wx==='ash')noise(1.3,.035*k,260,480);
    else if(E.wx==='blood'&&Math.random()<.4)tone('sine',55,51,1.6,.05*k);
  }
  if(particles.length>680)return;
  wx.acc=Math.min(60,wx.acc+dt*E.rate*k);
  const w=windDir(),R=E.far<30?10:15;
  while(wx.acc>=1){
    wx.acc-=1;
    let x=rr(-R,R),z=rr(-R,R);
    const y=eyeY+rr(-3,8);
    if(x*viewDir[0]+z*viewDir[2]<0&&Math.random()<.7){x=-x;z=-z;}                /* die meisten dorthin, wohin der Spieler schaut */
    x+=eyeX+P.vx*.5;z+=eyeZ+P.vz*.5;
    if(E.wx==='dust'||E.wx==='snow'||E.wx==='leaf'){x-=w[0]*5;z-=w[1]*5;}       /* gegen den Wind versetzt, damit sie durchs Bild ziehen */
    const top=hTop[clamp(Math.floor(x),0,WX-1)+clamp(Math.floor(z),0,WZ-1)*WX]+1;
    if(E.wx==='leaf'?solid(Math.floor(x),Math.floor(y),Math.floor(z)):(y<=top&&E.wx!=='rain'))continue;   /* nicht unter Dächern oder im Boden; Laub weht auch unter Bäumen */
    switch(E.wx){
      case 'blood':addParticle(x,eyeY+rr(-3,5),z,rr(-.3,.3),rr(.2,.9),rr(-.3,.3),3.2,.055,[1,.12,.08],{em:1,grav:-.15});break;
      case 'dust':{const s=rr(9,15),c=rr(.5,1);addParticle(x,y,z,w[0]*s+rr(-1.5,1.5),rr(-.6,.8),w[1]*s+rr(-1.5,1.5),rr(.8,1.3),rr(.07,.15),[.90*c,.76*c,.48*c],{grav:0});break;}
      case 'snow':{const s=rr(5,9);addParticle(x,y,z,w[0]*s+rr(-1,1),rr(-5,-2.5),w[1]*s+rr(-1,1),1.3,rr(.07,.13),[1.5,1.55,1.62],{grav:0});break;}      /* überhell: bleibt im gedämpften Licht weiss */
      case 'ash':
        if(Math.random()<.15)addParticle(x,y,z,rr(-.4,.4),rr(-2.4,-1.2),rr(-.4,.4),2.6,.055,[1,.42,.08],{em:1,grav:0});
        else{const c=rr(.18,.45);addParticle(x,y,z,rr(-.5,.5)+w[0],rr(-1.6,-.7),rr(-.5,.5)+w[1],3.2,rr(.05,.09),[c,c*.96,c*.94],{grav:0});}
        break;
      case 'rain':addParticle(x,top+.05,z,rr(-.7,.7),rr(1,2.4),rr(-.7,.7),.3,.045,[.30,.38,.55],{em:1,grav:9});break;      /* Spritzer am Boden, die Striche zeichnet 'draw' */
      case 'mist':addParticle(x,eyeY+rr(-1.6,2.5),z,w[0]*rr(.3,.9)+rr(-.2,.2),rr(-.12,.08),w[1]*rr(.3,.9)+rr(-.2,.2),3.2,rr(.04,.08),[.82,.87,.85],{grav:0});break;
      case 'spore':addParticle(x,y,z,rr(-.4,.4),rr(-1.5,-.6),rr(-.4,.4),4,.06,Math.random()<.5?[.4,1,.8]:[.85,.45,1],{em:1,grav:0});break;
      case 'leaf':{const s=rr(7,12);addParticle(x,y,z,w[0]*s+rr(-1.5,1.5),rr(-1.5,.6),w[1]*s+rr(-1.5,1.5),1.6,rr(.10,.17),pickRandom([[.92,.5,.12],[.75,.22,.08],[.95,.72,.18]]),{grav:1.5});break;}
    }
  }
}
addMod('ambience',bm=>wx.id&&G.eventT>.35?WX_NOWX.get(bm)||bm:bm);

/* ---------- Sicht und Himmel ---------- */
addMod('env',env=>{
  const E=EVENTS[wx.id],k=smooth(clamp(G.eventT,0,1));
  if(!E||k<=0||env.water||state==='menu')return env;
  const dl=E.night?1:.14+.86*(1-env.night),fl=wx.flash,sk=k*E.fogK,T=E.tint,m=lerp(1,E.dim,k);
  const F=[E.fog[0]*dl+fl*.55,E.fog[1]*dl+fl*.6,E.fog[2]*dl+fl*.75];
  env.fog=v3mix(env.fog,F,k);env.hor=v3mix(env.hor,F,sk);env.zen=v3mix(env.zen,[F[0]*.72,F[1]*.72,F[2]*.72],sk);
  // Verkürzt ein Ereignis die Sicht, rückt der Nebelanfang im gleichen Verhältnis näher.
  const far=Math.min(E.far,env.fogFar),near=Math.min(E.near,env.fogNear*far/env.fogFar);
  env.fogNear=lerp(env.fogNear,near,k);env.fogFar=lerp(env.fogFar,far,k);
  env.lightCol=env.lightCol.map((c,i)=>c*m*lerp(1,T[i],k));
  env.amb=env.amb.map((c,i)=>c*lerp(1,T[i]*(.55+.45*E.dim),k)+fl*.5);
  const lum=F[0]*.3+F[1]*.5+F[2]*.2;
  env.cloud=lerp(env.cloud,.86*lum/(.3*lum+.7),sk);                 /* Wolken gehen im Dunst auf, statt hindurchzuscheinen */
  env.sunC=env.sunC.map(c=>c*(1-sk));env.night*=1-sk;                /* Sonne, Mond und Sterne verschwinden hinter dem Wetter */
  return env;
});
on('draw',()=>{
  const k=G.eventT,E=EVENTS[wx.id];
  if(E&&E.wx==='rain'&&k>0&&!P.headWater){                           /* Regen: Striche an festen Stellen der Welt, die sich um die Kamera wiederholen */
    const w=windDir(),n=Math.round(E.rate*k),S=28,H=18,c=[.15*k,.2*k,.32*k];
    for(let i=0;i<n;i++){
      const ox=hash2(i,3,71)*S,oz=hash2(i,5,73)*S,x=ox+S*Math.floor((eyeX-ox)/S+.5),z=oz+S*Math.floor((eyeZ-oz)/S+.5);
      const y=eyeY+10-(time*(22+hash2(i,7,79)*8)+hash2(i,9,83)*H)%H;
      if(Math.hypot(x-eyeX,z-eyeZ)<2.5||y<=hTop[clamp(Math.floor(x),0,WX-1)+clamp(Math.floor(z),0,WZ-1)*WX]+1)continue;   /* nicht vor der Nase, nicht unter Dächern */
      segBox(batGlow,x,y,z,x-w[0]*.14,y+1.1,z-w[1]*.14,.024,c,1);
    }
  }
  if(wx.id==='blood'&&k>0&&!P.headWater){                            /* der Blutmond selbst: steht der Sonne gegenüber */
    const a=G.dayT*Math.PI*2,l=Math.hypot(1,.35),d=50,x=eyeX-Math.cos(a)/l*d,y=eyeY+Math.max(.2,-Math.sin(a)/l)*d,z=eyeZ-.35/l*d;
    boxAA(batGlow,x,y,z,11,11,11,[.16*k,.012*k,.012*k],1);
    boxAA(batGlow,x,y,z,6.4,6.4,6.4,[.95*k,.09*k,.05*k],1);
    boxAA(batGlow,x+.9,y+.7,z,1.6,1.6,6.6,[.25*k,.0,.0],1);
  }
  for(const w of wx.warns){
    const p=.45+.55*Math.abs(Math.sin(time*26)),g=1-w.t/WX_WARN,c=[.45*p,.6*p,1*p];
    for(let i=0;i<14;i++){const a=i*.4488+time*2;boxAA(batGlow,w.x+Math.cos(a)*w.r,w.y+.08,w.z+Math.sin(a)*w.r,.24,.07,.24,c,1);}
    segBox(batGlow,w.x,w.y,w.z,w.x,w.y+44,w.z,.05+g*.12,[.2*p,.28*p,.55*p],1);
  }
  for(const b of wx.bolts){
    const f=clamp(b.t/.3,0,1),c=[.85*f,.92*f,1.3*f];
    for(let i=0;i<b.pts.length-1;i++){const p=b.pts[i],q=b.pts[i+1];segBox(batGlow,p[0],p[1],p[2],q[0],q[1],q[2],.34,c,1);}
  }
  for(const r of wx.rocks){
    const p=rockPos(r);
    boxAA(batOpaque,p[0],p[1],p[2],.5,.5,.5,[.16,.13,.13],0);boxAA(batGlow,p[0],p[1],p[2],.62,.62,.62,[1,.42,.08],1);
  }
});

/* ---------- Regeln (rechnet jeder Client aus der Kennung) ---------- */
addMod('waveBanner',(text,w)=>{
  const E=evOn();
  if(!E||w!==G.wave)return text;
  const V=VARIANTS[E.variant];                                        /* die Variante der Welle entfällt, das Ereignis bringt seine eigene mit */
  return E.name+' · '+String(text).replace(/ · [^·]*-Gegner darunter$/,'')+(V?' · '+V.name+'-Gegner darunter':'');
});
addMod('variant',(v,x,z)=>{
  const E=evOn();
  if(!E)return v;
  if(v&&v!==(BIOMES[biomeAt(x,z)]||BIOMES[0]).variant)v=0;           /* nur die Variante des Bioms bleibt neben der des Ereignisses */
  return E.variant&&runRnd('wxvar',G.wave,G.queue.length)<.6?E.variant:v;
});
addMod('waveBudget',(v,w)=>{const E=evOn();return E&&E.budget&&w===G.wave?v*E.budget:v;});
addMod('eliteChance',v=>{const E=evOn();return E&&E.elite?v*E.elite:v;});
addMod('shardGain',v=>{const E=evOn();return E&&E.shards?v*E.shards:(time<wx.shardT?v*wx.shardM:v);});
addMod('waveQueue',(q,w)=>{                                          /* Nebel: Phantome treten an die Stelle anderer Gegner */
  const E=evOn();
  if(!E||!E.phantoms||w!==G.wave||w<ENEMY.phantom.from)return q;
  const have=q.filter(t=>t==='phantom').length,want=Math.min(Math.max(3,have*E.phantoms),Math.ceil(q.length*.6)),idx=[];
  q.forEach((t,i)=>{if(t!=='phantom'&&!ENEMY[t].boss)idx.push(i);});
  for(let n=have;n<want&&idx.length;n++)q[idx.splice((runRnd('fog',w,n)*idx.length)|0,1)[0]]='phantom';
  return q;
});
/* Belohnung: beim Wellenende steht G.event noch auf dem Ereignis der überstandenen Welle (der Host würfelt erst danach neu) */
addMod('waveXp',v=>has(EVENTS,G.event)&&rule('waves')?v*WX_XP:v);
addMod('moveSpeed',v=>{
  const E=evOn();
  if(!E)return v;
  if(E.slow&&!roofed(P.x,P.y+P.hh,P.z))v*=E.slow;                    /* Blizzard: nur unter freiem Himmel */
  if(E.tail){                                                        /* Laubsturm: mit dem Wind im Rücken schneller */
    const s=Math.hypot(P.vx,P.vz),w=windDir(),d=s>.5?(P.vx*w[0]+P.vz*w[1])/s:0;
    if(d>0)v*=1+E.tail*d;
  }
  return v;
});
addMod('glidePush',w=>{                                             /* Laubsturm: der Wind trägt auch den Gleiter (30-glider.js) */
  const E=evOn();
  if(E&&E.wind){const d=windDir();w[0]+=d[0]*E.wind*.5;w[1]+=d[1]*E.wind*.5;}
  return w;
});
addMod('fireT',v=>{const E=evOn();return E&&E.fireMul?v*E.fireMul:v;});
addMod('bounce',v=>{const E=evOn();return E&&E.bounce?v*E.bounce:v;});
addMod('enemyAim',(vel,kind)=>{                                      /* Sandsturm: Spucker und Bolzen streuen */
  const E=evOn();
  if(!E||!E.aim||(kind!=='spit'&&kind!=='bolt')||!validVec(vel))return vel;
  const a=rr(-E.aim,E.aim),c=Math.cos(a),s=Math.sin(a);
  return [vel[0]*c-vel[2]*s,vel[1]+rr(-E.aim,E.aim)*Math.hypot(vel[0],vel[2])*.5,vel[0]*s+vel[2]*c];
});
on('projStep',(p,D,dt)=>{                                            /* Laubsturm: Wurfgegenstände und Raketen treiben ab */
  const E=evOn(),f=WX_DRIFT[p.kind];
  if(!E||!E.wind||!f)return;
  const w=windDir();
  p.vx+=w[0]*E.wind*f*dt;p.vz+=w[1]*E.wind*f*dt;
});

/* ---------- Netz, Anzeige ---------- */
on('snap',o=>{if(G.event)o.wx=G.event;});
on('snapApply',o=>{G.event=has(EVENTS,o.wx)?o.wx:'';});
on('minimap',(dot,c)=>{                                              /* Sandsturm: die Minikarte zeigt nur Rauschen */
  const E=evOn();
  if(!E||!E.noMap)return;
  c.fillStyle='#4a3d27';c.fillRect(-80,-80,160,160);
  for(let i=0;i<260;i++){const v=(40+Math.random()*120)|0;c.fillStyle='rgb('+v+','+((v*.86)|0)+','+((v*.6)|0)+')';c.fillRect(rr(-76,76),rr(-76,76),rr(1,5),rr(1,3));}
  c.rotate(-yaw);c.fillStyle='#fff';c.font='700 11px sans-serif';c.textAlign='center';c.fillText('GESTÖRT',0,34);c.rotate(yaw);
});
on('hudSlow',()=>{                                                   /* Ereignisname unter der Wellenanzeige */
  if(!wx.el){
    if(!UI.hWaveSub)return;
    wx.el=el('div');wx.el.id='hEvent';UI.hWaveSub.after(wx.el);
  }
  const ph=wxPhase(),E=ph?EVENTS[G.event]:null;
  setTxt(wx.el,E?(ph===1?E.ann+' …':E.name+' · '+E.info):'');
  wx.el.className=E?(ph===1?'on pre':'on'):'';
  wx.el.style.color=E?E.css:'';
});
on('reset',()=>{
  Object.assign(wx,{id:'',key:'',acc:0,flash:0,sndT:0,clearT:-99,shardT:0,shardM:1,boltT:0,rockT:0,tick:0,crate:null,wk:-1,
    warns:[],bolts:[],rocks:[],spots:[]});
});
