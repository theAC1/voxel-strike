'use strict';
/* ---------------- Modus Kernverteidigung (Issue #2) ----------------
   Regel «core»: im Startlager steht ein Reaktor (Block 40, drei hoch). Verloren ist nur, wenn er fällt; Spieler steigen nach 10 s
   am Reaktor wieder ein. Die Phasen sind die der Wellen: G.waveState 'inter' = Bauphase (firstT/interT/bossT aus MODES), 'combat' = Angriff.
   Welt       on('gen') setzt den Reaktor nach allen anderen Bauten – nur mit der Regel, alle anderen Welten bleiben Block für Block gleich.
              mod('regen') erzwingt beim Moduswechsel eine neue Welt (mit oder ohne Reaktor). Gäste kennen den Modus vor newRun().
   Gegner     Ziel {id:0,core:true} über mod('targets'). Belagerer laufen zum Reaktor und wechseln 6 s auf einen Spieler, der näher als
              10 m ist oder sie trifft; Jäger bleiben an den Spielern. Treffer am Reaktor: mod('melee'), Explosionen: on('boomAuth').
   Richtungen coreDirs(welle) rechnet jeder Spieler aus Welt und Welle selbst aus: 1 / 2 / 3 Sektoren, Boss mit eigenem.
              mod('spawnSpot') setzt neue Gegner 30–45 m vom Reaktor in einen dieser Sektoren.
   Netz       Schnappschuss x.cr = [Leben, Max, Schild, Panzerung, Kapazität, Schild-Ausbau, Notimpuls, Bits] · Wünsche coreUp {k,l},
              coreFix, corePulse · Ereignisse core, coreUp, coreFix, corePay (Wellenprämie), coreEarly (Frühstart), coreWin (Sieg).
   Für andere Module: CR (Zustand) · CORE_UP · coreOn() · coreDamage(n) · coreDirs(welle) */
B.CORE=40;
addTile('core_top',tileEach((x,y)=>{const d=Math.hypot(x-7.5,y-7.5),e=x===0||y===0||x===15||y===15;return e?[34,44,56]:(d<2.4?[150,236,255]:(d>4.2&&d<5.6?[40,120,150]:[70,84,100]));}));
addTile('core_side',tileEach((x,y)=>x<2||x>13?[30,40,52]:(y%5===4?[34,104,134]:(x===7||x===8?[214,250,255]:[78,214,246]))),true);
defBlock(B.CORE,'Reaktor','core_side','core_top','core_top',{hp:Infinity,col:[.26,.82,.98]});
FIXED_BLOCKS.add(B.CORE);PING_BLOCKS[B.CORE]='Reaktor';

const CORE={hp:1000,perPlayer:.5,range:40,fix:20,respawnT:10,winWave:20,early:.2,payBase:10,payWave:3,payClean:1.5,
  nearR:10,aggroT:6,spawnMin:30,spawnMax:45,sectors:8,pillar:34,pulseR:12,pulseT:2,shield:150,tap:.3};
/* Ausbau des Reaktors: alle Spieler zahlen in dieselben Stufen ein */
const CORE_UP={
  armor:{name:'Panzerung',desc:'+250 Leben für den Reaktor',cost:[60,120,200],hp:250},
  cap:{name:'Kapazität',desc:'+4 ⚡ Energie für Fallen und Türme',cost:[50,100,160],e:4},
  shield:{name:'Schutzschild',desc:'fängt in jeder Welle die ersten 150 Schaden ab',cost:[150]},
  pulse:{name:'Notimpuls',get desc(){return (isTouchActive()?'«Impuls» antippen':'N drücken')+' · Wirft einmal je Welle Gegner im Umkreis von 12 m zurück und betäubt sie 2 s';},cost:[120]}
};
const CORE_UP_ORDER=['armor','cap','shield','pulse'];
const CORE_SIEGE=new Set(['walker','brute','bomber','crawler','shield','boss','queen','warden']);
const CORE_HUNT=new Set(['runner','phantom','drone']),CORE_RANGED=new Set(['spitter','shaman','drone','warden']);
const CR={gen:false,x:0,y:0,z:0,hp:0,max:0,sh:0,up:{armor:0,cap:0,shield:0,pulse:0},pu:false,hit:false,alarm:false,warn:.75,won:false,vict:false,
  li:0,fxT:-9,eT:-1,fixT:0,mkSig:'',pil:[],tgt:null,btn:null,req:new Map()};
const coreOn=()=>CR.gen&&!!rule('core');
const coreMax=()=>Math.round(CORE.hp*(1+CORE.perPlayer*(playerCount()-1))+CORE_UP.armor.hp*CR.up.armor);
const corePrice=(k,l)=>Math.max(1,Math.round(mod('price',CORE_UP[k].cost[l]*rule('priceMul'),{k:'core_'+k,core:true})));
SFX.alarm=v=>{tone('square',740,740,.16,.14*v);tone('square',520,520,.16,.14*v,.2);tone('square',740,740,.16,.14*v,.4);};

/* ---------- Welt ---------- */
on('gen',c=>{
  CR.gen=!!rule('core');
  if(!CR.gen)return;
  const x=c.bx-c.ox*4,z=c.bz-c.oz*4,y=clamp(groundFeet(x,z),SEA+1,WY-14);      /* vier Blöcke vor dem Unterstand, zur Kartenmitte hin */
  prepSite(x-2,z-2,5,5,y,B.BRICK);
  for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++)gset(x+dx,y-1,z+dz,B.METAL);
  for(let h=0;h<3;h++)gset(x,y+h,z,B.CORE);
  CR.x=x;CR.y=y;CR.z=z;
});
addMod('regen',v=>v||CR.gen!==!!rule('core'));
addMod('energyMax',v=>coreOn()?v+CORE_UP.cap.e*CR.up.cap:v);
addMod('devAnchor',v=>coreOn()?{x:CR.x+.5,z:CR.z+.5,r:CORE.range,name:'Reaktor'}:v);

/* ---------- Angriffsrichtungen ---------- */
const coreAngle=s=>s/CORE.sectors*Math.PI*2;
function coreDirs(w){
  const n=w<=3?1:(w<=9?2:3),l=[],sd=worldSeed%9973;
  for(let k=0;l.length<n&&k<60;k++){const s=Math.floor(hash2(w,k,sd+31)*CORE.sectors)%CORE.sectors;if(!l.includes(s))l.push(s);}
  let boss=-1;
  if(w%5===0)for(let k=0;boss<0&&k<60;k++){const s=Math.floor(hash2(w,k,sd+53)*CORE.sectors)%CORE.sectors;if(!l.includes(s))boss=s;}
  return {l,boss};
}
const coreNextWave=()=>Math.max(1,G.wave+(G.waveState==='inter'?1:0));
addMod('spawnSpot',(v,type)=>{
  if(v||!coreOn())return v;
  const D=ENEMY[type],dirs=coreDirs(Math.max(1,G.wave)),a0=coreAngle(D.boss&&dirs.boss>=0?dirs.boss:pickRandom(dirs.l)),cx=CR.x+.5,cz=CR.z+.5;
  for(let tries=0;tries<20;tries++){
    const a=a0+rr(-.3,.3),r=rr(CORE.spawnMin,CORE.spawnMax);
    const x=clamp(Math.round(cx+Math.cos(a)*r),3,WX-4),z=clamp(Math.round(cz+Math.sin(a)*r),3,WZ-4);
    let y=Math.max(groundFeet(x,z),SEA);
    if(D.fly)y+=7+Math.random()*5;
    if(overlaps(x+.5,y,z+.5,D.hw*1.2,D.hh*1.2)||getB(x,y-1,z)===B.LAVA)continue;
    if(frameTargets.some(q=>!q.dead&&!q.core&&Math.hypot(q.x-x,q.z-z)<10))continue;
    return [x+.5,y,z+.5];
  }
  const x=clamp(Math.round(cx+Math.cos(a0)*38),3,WX-4),z=clamp(Math.round(cz+Math.sin(a0)*38),3,WZ-4);     /* Notlösung: oben auf allem, aber in der Richtung */
  return [x+.5,surfaceFeet(x,z)+(D.fly?8:0),z+.5];
});

/* ---------- Gegner: Ziel Reaktor ---------- */
addMod('targets',l=>{
  if(!coreOn())return l;
  const t=CR.tgt||(CR.tgt={id:0,core:true,x:0,y:0,z:0,hh:3,dead:false});
  t.x=CR.x+.5;t.y=CR.y;t.z=CR.z+.5;t.dead=CR.hp<=0;
  l.push(t);
  return l;
});
/* Fernkämpfer zielen auf die ihnen zugewandte Seite des Reaktors – auf die Blockmitte gäbe es nie freie Sicht */
function coreFace(e){
  const cx=CR.x+.5,cz=CR.z+.5,dx=e.x-cx,dz=e.z-cz,m=Math.max(Math.abs(dx),Math.abs(dz))||1;
  const v=e.cv||(e.cv={id:0,core:true,x:0,y:0,z:0,hh:3,dead:false});
  v.x=cx+dx/m*.62;v.z=cz+dz/m*.62;v.y=CR.y+.4;
  return v;
}
addMod('target',(t,e,dt)=>{
  if(!coreOn())return t;
  const core=CR.tgt&&!CR.tgt.dead?CR.tgt:null;
  let r=t;
  if(CORE_SIEGE.has(e.type)){
    r=core;
    e.agC=(e.agC||0)-dt;
    if(e.agC<=0){                                                   /* alle 0,3 s: steht ein Spieler nah genug? */
      e.agC=.3;
      for(const q of frameTargets)if(!q.core&&!q.dead&&Math.hypot(q.x-e.x,q.z-e.z)<CORE.nearR&&Math.abs(q.y-e.y)<8){e.agId=q.id;e.agT=time+CORE.aggroT;break;}
    }
    if(e.agT>time){const p=frameTargets.find(q=>q.id===e.agId&&!q.dead&&!q.core);if(p)r=p;}
    if(!r)r=t;
  }else if(CORE_HUNT.has(e.type)&&t&&t.core){
    let best=1e9;
    for(const q of frameTargets){
      if(q.core||q.dead)continue;
      const d=Math.hypot(q.x-e.x,q.z-e.z);
      if(d<best){best=d;r=q;}
    }
  }
  e.cT=!!(r&&r.core);
  return e.cT&&CORE_RANGED.has(e.type)?coreFace(e):r;
});
on('enemyDmg',(e,dmg,by)=>{if(by>0&&coreOn()&&CORE_SIEGE.has(e.type)){e.agId=by;e.agT=time+CORE.aggroT;}});
addMod('melee',(v,e,t)=>{
  if(v||!t.core)return v;
  coreDamage(e.dmg);
  return true;
});
on('boomAuth',d=>{
  if(d.by!==0||!(d.dmg>0)||!coreOn())return;
  const dd=Math.hypot(CR.x+.5-d.x,clamp(d.y,CR.y,CR.y+3)-d.y,CR.z+.5-d.z)-.5;
  if(dd<d.r)coreDamage(d.dmg*(1-clamp(dd/d.r,0,1)*.75));
});
/* Schaden am Reaktor (nur Host/Solo). Der Schild fängt zuerst ab; was er schluckt, zählt nicht als Treffer der Welle */
function coreDamage(n){
  if(!(n>0)||CR.hp<=0||G.over||!isAuth())return;
  let sh=0;
  if(CR.sh>0){sh=Math.min(CR.sh,n);CR.sh-=sh;n-=sh;}
  if(n>0){CR.hit=true;CR.hp=Math.max(0,CR.hp-n);}
  if(time-CR.fxT>.35){CR.fxT=time;emitEv('fx',{k:'coreHit',s:n>0?0:1});}
  if(CR.hp<=0){
    emitEv('core',{h:0});
    emitEv('fx',{k:'coreDown'});
    emitEv('over',{});
    return;
  }
  if(!(n>0))return;
  const f=CR.hp/CR.max;
  if(f<=CR.warn){
    while(CR.warn>0&&f<=CR.warn)CR.warn-=.25;
    emitEv('banner',{a:'REAKTOR BEI '+Math.ceil(f*100)+' %',b:'Haltet die Gegner fern!',ms:2400,s:'alarm'});
  }else if(!CR.alarm)emitEv('banner',{a:'REAKTOR UNTER BESCHUSS',b:'',ms:1800,s:'alarm'});
  CR.alarm=true;
}
EV.core=d=>{if(Number.isFinite(d.h)&&rule('core'))CR.hp=clamp(d.h,0,CR.max||1e6);};

/* ---------- Ablauf (Host/Solo) ---------- */
on('reset',()=>{
  Object.assign(CR,{hp:0,max:0,sh:0,up:{armor:0,cap:0,shield:0,pulse:0},pu:false,hit:false,alarm:false,warn:.75,won:false,vict:false,
    li:0,fxT:-9,eT:-1,fixT:0,mkSig:'',pil:[],tgt:null});
  CR.req.clear();
  if(CR.btn)CR.btn.classList.add('hidden');
});
on('start',fromSave=>{
  if(!coreOn())return;
  coreUi();
  if(!isAuth())return;                                              /* Gäste haben den Stand schon aus dem Schnappschuss */
  CR.max=coreMax();
  CR.hp=fromSave&&CR.hp>0?clamp(CR.hp,1,CR.max):CR.max;
  CR.warn=Math.min(.75,Math.ceil(CR.hp/CR.max*4-1)/4);
  CR.li=G.interT;
});
on('waveStart',()=>{
  if(!coreOn())return;
  CR.hit=false;CR.pu=false;CR.alarm=false;CR.sh=CR.up.shield?CORE.shield:0;
});
on('waveCleared',n=>{
  if(!coreOn())return;
  emitEv('corePay',{n,c:CR.hit?0:1,p:playerCount()});
  if(n===CORE.winWave&&!CR.won){CR.won=true;emitEv('coreWin',{n});}
});
on('updateAuth',dt=>{
  if(!coreOn())return;
  const m=coreMax();
  if(m!==CR.max){CR.hp=CR.max>0?CR.hp*m/CR.max:m;CR.max=m;}        /* Spieler kommen oder gehen: der Anteil bleibt */
  if(G.waveState==='inter'){
    if(CR.li-G.interT>1){                                           /* Enter: die Bauphase wurde abgekürzt */
      const n=Math.round((CR.li-G.interT)*CORE.early);
      if(n>0)emitEv('coreEarly',{n});
    }
    CR.li=G.interT;
  }else CR.li=0;
  const cx=CR.x+.5,cz=CR.z+.5;
  for(const e of enemies){
    if(e.dead)continue;
    const D=ENEMY[e.type];
    if(e.stT>time&&!D.fly){e.x-=(e.vx-e.kx)*dt*.85;e.z-=(e.vz-e.kz)*dt*.85;}     /* betäubt: kommt kaum vom Fleck */
    /* wer am Reaktor steht, schlägt zu – auch wenn ihn die Abstandsregel der Bodenbewegung knapp ausser Reichweite hält */
    if(e.cd>0||!e.cT||D.fly||e.type==='bomber'||e.type==='boss')continue;
    if(Math.max(Math.abs(e.x-cx),Math.abs(e.z-cz))>1.1+e.hw||e.y>CR.y+3.2||e.y+e.hh<CR.y-.5)continue;
    e.cd=D.smash?1.5:1;e.atk=1;
    coreDamage(e.dmg);
  }
});
EV.corePay=d=>{
  if(!rule('core'))return;
  const n=clamp(d.n|0,1,9999),p=clamp(d.p|0,1,64);
  const b=Math.round((CORE.payBase+CORE.payWave*n)*Math.max(.5,1-.1*(p-1))*(d.c?CORE.payClean:1));
  PR.shards=Math.min(99999,PR.shards+b);
  toast('Wellenprämie: +'+b+' ◆'+(d.c?' · Reaktor unversehrt, +50 %':''));sfx('shard');
};
EV.coreEarly=d=>{
  const n=clamp(d.n|0,0,999);
  if(!n||!rule('core'))return;
  PR.shards=Math.min(99999,PR.shards+n);
  popup('+'+n+' ◆ Frühstart','shard');sfx('shard');
};

/* ---------- Ausbau, Reparatur, Notimpuls ---------- */
function coreBuy(k){
  if(!has(CORE_UP,k)||!coreOn())return false;
  const l=CR.up[k]|0;
  if(l>=CORE_UP[k].cost.length||P.dead){sfx('deny');return false;}
  if(PR.shards<corePrice(k,l)){sfx('deny');toast('Zu wenig Splitter');return false;}
  request('coreUp',{k,l});
  return true;
}
REQ.coreUp=(d,from)=>{
  if(!coreOn()||!has(CORE_UP,d.k)||CR.hp<=0)return;
  const U=CORE_UP[d.k],l=CR.up[d.k]|0;
  if(l>=U.cost.length)return;
  if((d.l|0)!==l){emitEv('msg',{to:from,t:U.name+': diese Stufe ist schon gekauft'});return;}
  CR.up[d.k]=l+1;
  if(d.k==='armor'){CR.max=coreMax();CR.hp=Math.min(CR.max,CR.hp+U.hp);}
  if(d.k==='shield'&&G.waveState==='combat')CR.sh=CORE.shield;
  emitEv('coreUp',{k:d.k,l:l+1,by:from});
};
EV.coreUp=d=>{
  if(!has(CORE_UP,d.k)||!rule('core'))return;
  const U=CORE_UP[d.k],l=clamp(d.l|0,0,U.cost.length);
  CR.up[d.k]=l;
  if(d.by===NET.id&&l>0){PR.shards=Math.max(0,PR.shards-corePrice(d.k,l-1));sfx('upgrade');}
  toast((d.by===NET.id?'Du hast ':coopName(d.by)+' hat ')+U.name+(U.cost.length>1?' Stufe '+l:'')+' gekauft');
  if(invOpen&&invTab==='core')renderInventory();
};
REQ.coreFix=(d,from)=>{
  const who=devWho(from);
  if(!coreOn()||!who||G.waveState!=='inter'||CR.hp<=0||CR.hp>=CR.max)return;
  if(Math.hypot(who.x-CR.x-.5,who.z-CR.z-.5)>7||time-(CR.req.get(from)||-9)<.2)return;
  CR.req.set(from,time);
  CR.hp=Math.min(CR.max,CR.hp+CORE.fix);
  emitEv('coreFix',{by:from,h:Math.round(CR.hp)});
};
EV.coreFix=d=>{
  if(!coreOn())return;
  if(Number.isFinite(d.h)&&!isAuth())CR.hp=clamp(d.h,0,CR.max||1e6);
  burst(CR.x+.5,CR.y+1.2,CR.z+.5,[.4,.95,1],8,3.5,null,{em:1});sfxAt('place',CR.x+.5,CR.y+1,CR.z+.5);
  if(d.by===NET.id)inv.mats[B.METAL]=Math.max(0,(inv.mats[B.METAL]|0)-1);
};
REQ.corePulse=()=>{
  if(!coreOn()||!CR.up.pulse||CR.pu||G.waveState!=='combat'||CR.hp<=0)return;
  CR.pu=true;
  const cx=CR.x+.5,cz=CR.z+.5;
  for(const e of enemies){
    if(e.dead)continue;
    const dx=e.x-cx,dz=e.z-cz,dd=Math.hypot(dx,dz)||1,D=ENEMY[e.type];
    if(dd>CORE.pulseR||Math.abs(e.y-CR.y)>9)continue;
    const k=D.boss?7:15;
    e.kx=dx/dd*k;e.kz=dz/dd*k;
    if(!D.fly)e.vy=Math.max(e.vy,6);
    e.stT=time+CORE.pulseT;e.cd=Math.max(e.cd,CORE.pulseT);e.slowT=Math.max(e.slowT,CORE.pulseT);
    e.t2=Math.max(e.t2,CORE.pulseT);e.t4=Math.max(e.t4,CORE.pulseT);
  }
  emitEv('fx',{k:'corePulse'});
};
KEYDOWN.KeyN=()=>{
  if(!coreOn()||P.dead)return;
  if(!CR.up.pulse)popup('Notimpuls ist nicht ausgebaut (Terminal am Reaktor)','warn');
  else if(G.waveState!=='combat')popup('Notimpuls gibt es nur im Angriff','warn');
  else if(CR.pu)popup('Notimpuls ist in dieser Welle verbraucht','warn');
  else request('corePulse',{});
};
on('playerLeave',id=>CR.req.delete(id));

/* ---------- Tod und Wiedereinstieg ---------- */
addMod('respawnT',v=>rule('core')?CORE.respawnT:v);
on('respawn',()=>{
  if(!coreOn())return;
  for(const [dx,dz] of [[0,2],[2,0],[0,-2],[-2,0],[2,2],[-2,-2],[2,-2],[-2,2],[0,3],[3,0],[0,-3],[-3,0]]){
    const x=CR.x+dx+.5,z=CR.z+dz+.5;
    for(let y=CR.y-2;y<=CR.y+5;y++){
      if(!solid(Math.floor(x),y-1,Math.floor(z))||overlaps(x,y,z,P.hw,1.8))continue;
      P.x=x;P.y=y;P.z=z;P.vx=P.vy=P.vz=0;
      return;
    }
  }
  P.x=CR.x+2.5;P.z=CR.z+.5;P.y=surfaceFeet(CR.x+2,CR.z);
});

/* ---------- Sieg und Niederlage ---------- */
EV.coreWin=()=>{
  if(!rule('core')||state==='over'||state==='menu'||state==='loading')return;
  if(NET.headless){CR.won=true;toast('Reaktor gehalten · Endlosrunde läuft');return;}
  coreUi();
  CR.won=true;CR.vict=true;
  invOpen=false;state='paused';clearKeys();stopGrapple();setScoreboard(false);
  showGameOver(0);
  UI.overRank.textContent='Welle '+CORE.winWave+' überstanden. Die Bestenliste erhält den Stand am Ende der Runde.';
  CR.btn.classList.remove('hidden');UI.overTitle.classList.add('core-win');
  sfx('levelup');
  if(isPointerLocked())document.exitPointerLock();
};
function coreEndless(){
  if(!CR.vict||state!=='paused')return;
  CR.vict=false;CR.btn.classList.add('hidden');UI.overTitle.classList.remove('core-win');
  sfx('ui');
  resumeGame();setHudVisible(true);
  showBanner('ENDLOS','Der Reaktor hält – wie lange noch?',3000);
}
/* Schaltfläche «Endlos weiterspielen» in der Abrechnung; «Zum Hauptmenü» schreibt nach einem Sieg zuerst die Bestenliste */
function coreUi(){
  if(CR.btn||!UI.btnAgain)return;
  CR.btn=el('button','btn btn-primary hidden','Endlos weiterspielen');
  CR.btn.type='button';CR.btn.id='btnEndless';
  CR.btn.addEventListener('click',coreEndless);
  UI.btnAgain.before(CR.btn);
  UI.btnAgain.addEventListener('click',()=>{if(CR.vict){CR.vict=false;addHighscore();}},true);
}
on('over',()=>{CR.vict=false;if(CR.btn){CR.btn.classList.add('hidden');UI.overTitle.classList.remove('core-win');}});
addMod('overTitle',t=>!rule('core')?t:(CR.vict?'Reaktor gehalten':(CR.hp<=0?'Reaktor gefallen':t)));
addMod('overRows',rows=>{
  if(!rule('core'))return rows;
  rows.push(['Reaktor',CR.hp>0?Math.ceil(CR.hp)+' / '+CR.max+' Leben':'gefallen in Welle '+G.wave]);
  rows.push(['Ausbau',CORE_UP_ORDER.filter(k=>CR.up[k]>0).map(k=>CORE_UP[k].name+(CORE_UP[k].cost.length>1?' '+CR.up[k]:'')).join(' · ')||'keiner']);
  rows.push(['Geräte am Ende',devs.size+turrets.size]);
  return rows;
});
addMod('startBanner',t=>rule('core')&&!G.wave&&isTouchActive()?'Baue Deckung und schütze den Reaktor im Lager':rule('core')&&!G.wave?'Bauphase – B: Mauern, Fallen und Türme · E am Reaktor: Terminal':t);
addMod('waveBanner',(t,w)=>{
  if(!coreOn())return t;
  const d=coreDirs(w),n=d.l.length;
  return t+' · '+(n===1?'eine Richtung':n+' Richtungen')+(d.boss>=0?' + Boss':'');
});
addMod('waveSub',t=>!coreOn()?t:(G.waveState==='inter'
  ?'Bauphase · Angriff in '+Math.max(0,Math.ceil(G.interT))+' s'+(isAuth()&&!isTouchActive()?' · Enter = sofort (+◆)':'')
  :'Angriff · '+(enemies.length+G.queue.length)+' Gegner übrig'));

/* ---------- Netz und Spielstand ---------- */
on('snap',x=>{
  if(!coreOn())return;
  x.cr=[Math.round(CR.hp),CR.max,Math.round(CR.sh),CR.up.armor,CR.up.cap,CR.up.shield,CR.up.pulse,(CR.pu?1:0)|(CR.won?2:0)];
});
on('snapApply',x=>{
  const a=x.cr;
  if(!Array.isArray(a)||a.length<8||!a.every(Number.isFinite))return;
  CR.max=clamp(Math.round(a[1]),1,1e6);CR.hp=clamp(a[0],0,CR.max);CR.sh=clamp(a[2],0,9999);
  CORE_UP_ORDER.forEach((k,i)=>{CR.up[k]=clamp(a[3+i]|0,0,CORE_UP[k].cost.length);});
  CR.pu=!!(a[7]&1);CR.won=!!(a[7]&2);
});
on('save',o=>{if(coreOn())o.core={hp:Math.round(CR.hp),up:Object.assign({},CR.up),won:CR.won?1:0};});
on('restore',o=>{
  const c=o.core;
  if(!c||typeof c!=='object'||!rule('core'))return;
  for(const k of CORE_UP_ORDER)CR.up[k]=clamp((c.up&&c.up[k])|0,0,CORE_UP[k].cost.length);
  CR.hp=Math.max(0,+c.hp||0);CR.won=!!c.won;
});

/* ---------- Bedienung am Reaktor: E tippen = Terminal, E halten = reparieren ---------- */
const coreLook=()=>coreOn()&&!!look&&look.t<4.6&&getB(look.x,look.y,look.z)===B.CORE;
INTERACT.push(()=>{
  if(!coreLook())return false;
  CR.eT=time;CR.fixT=0;
  return true;
});
{const prev=KEYUP.KeyE;KEYUP.KeyE=e=>{
  if(prev)prev(e);
  if(CR.eT>=0&&time-CR.eT<CORE.tap&&state==='playing'&&!P.dead)openInventory('core');
  CR.eT=-1;
};}
PROMPTS.push(input=>{
  if(!coreLook())return '';
  const info='Reaktor '+Math.ceil(CR.hp)+' / '+CR.max;
  const damaged=G.waveState==='inter'&&CR.hp<CR.max;
  return actionPrompt(input,'Terminal',info+'  ·  E  Terminal «Kern»'+
    (damaged?'  ·  E halten: reparieren (1 Metall = '+CORE.fix+')':''),
    info+(damaged?' · Tippen öffnet, halten repariert':' · Terminal öffnen'),'core');
});
function coreMarks(){
  const inter=G.waveState==='inter',w=coreNextWave(),sig=(inter?'i':'c')+w+'|'+worldSeed+'|'+CR.x+'|'+CR.z;
  if(CR.mkSig===sig)return;
  CR.mkSig=sig;CR.pil=[];
  clearMarkers('cd');
  if(!inter)return;                                                 /* Lichtsäulen und Marken stehen nur in der Bauphase */
  const d=coreDirs(w),add=(s,boss)=>{
    const a=coreAngle(s),x=clamp(CR.x+.5+Math.cos(a)*CORE.pillar,2,WX-2),z=clamp(CR.z+.5+Math.sin(a)*CORE.pillar,2,WZ-2);
    const y=Math.max(groundFeet(Math.floor(x),Math.floor(z)),SEA);
    CR.pil.push({x,y,z,boss});
    setMarker('cd'+CR.pil.length,{x,y:y+4,z,text:boss?'BOSS':'ANGRIFF',col:boss?'#ff5ac0':'#ff4a3d',map:false});
  };
  for(const s of d.l)add(s,false);
  if(d.boss>=0)add(d.boss,true);
}
on('update',dt=>{
  if(!coreOn())return;
  coreMarks();
  if(CR.eT<0)return;
  if(!keys.KeyE||P.dead||!coreLook()){CR.eT=-1;return;}
  if(time-CR.eT<CORE.tap)return;
  CR.fixT-=dt;
  if(CR.fixT>0)return;
  CR.fixT=.25;
  if(G.waveState!=='inter'){popup('Reparieren geht nur in der Bauphase','warn');CR.eT=-1;}
  else if(CR.hp>=CR.max){popup('Der Reaktor ist unbeschädigt','warn');CR.eT=-1;}
  else if((inv.mats[B.METAL]|0)<1){popup('Kein Metall zum Reparieren','warn');sfx('empty');CR.eT=-1;}
  else request('coreFix',{});
});

/* ---------- Anzeige ---------- */
on('hudSlow',()=>{
  if(!coreOn())return;
  const f=CR.max>0?CR.hp/CR.max:0,inter=G.waveState==='inter';
  setModeHud([
    {text:'REAKTOR  '+Math.ceil(CR.hp)+' / '+CR.max+(CR.sh>0?'  ·  Schild '+Math.ceil(CR.sh):''),bar:f,col:f<.3?'#ff5a4a':(f<.6?'#ffcf4a':'#4fe3ff')},
    {text:(inter?'Bauphase':'Angriff')+'  ·  ⚡ '+devUsed()+' / '+devMax()+(CR.up.pulse&&!inter&&!CR.pu?(isTouchActive()?'  ·  Impuls bereit':'  ·  N = Notimpuls'):'')}]);
});
on('minimap',(dot,c,k)=>{
  if(!coreOn())return;
  const cx=CR.x+.5,cz=CR.z+.5,d=coreDirs(coreNextWave());
  const at=(x,z)=>{let px=(x-P.x)*k,pz=(z-P.z)*k;const l=Math.hypot(px,pz);if(l>64){px*=64/l;pz*=64/l;}return [px,pz];};     /* ausserhalb: an den Kartenrand */
  const r=at(cx,cz);
  c.fillStyle='#000';c.fillRect(r[0]-5,r[1]-5,10,10);
  c.fillStyle='#4fe3ff';c.fillRect(r[0]-3.5,r[1]-3.5,7,7);
  const arrow=(s,col)=>{                                            /* Pfeil zeigt auf den Reaktor */
    const a=coreAngle(s),ux=Math.cos(a),uz=Math.sin(a),p=at(cx+ux*30,cz+uz*30);
    c.fillStyle=col;c.strokeStyle='#000';c.lineWidth=1;
    c.beginPath();c.moveTo(p[0]-ux*9,p[1]-uz*9);c.lineTo(p[0]+ux*3-uz*6,p[1]+uz*3+ux*6);c.lineTo(p[0]+ux*3+uz*6,p[1]+uz*3-ux*6);c.closePath();
    c.fill();c.stroke();
  };
  for(const s of d.l)arrow(s,'#ff4a3d');
  if(d.boss>=0)arrow(d.boss,'#ff5ac0');
});
FX.coreHit=d=>{
  if(!coreOn())return;
  const x=CR.x+.5,y=CR.y+1.4,z=CR.z+.5;
  burst(x,y,z,d.s?[.4,.7,1]:[1,.6,.2],d.s?8:12,5,null,{em:1});
  addLight(x,y,z,d.s?[.4,.7,1]:[1,.4,.2],10,.25);
  sfxAt(d.s?'zap':'thud',x,y,z,1.6);
  if(camDist(x,y,z)<14)addShake(.02,.1);
};
FX.coreDown=()=>{
  if(!coreOn())return;
  explosionFx(CR.x+.5,CR.y+1.5,CR.z+.5,8,'');
  burst(CR.x+.5,CR.y+1.5,CR.z+.5,[.4,.95,1],40,9,null,{em:1,grav:4});
  addLight(CR.x+.5,CR.y+2,CR.z+.5,[.5,.9,1],40,1.2);
};
FX.corePulse=()=>{
  if(!coreOn())return;
  const x=CR.x+.5,y=CR.y+.6,z=CR.z+.5;
  if(camDist(x,y,z)<90)for(let i=0;i<48;i++){
    const a=i/48*6.283;
    addParticle(x,y,z,Math.cos(a)*CORE.pulseR*2.2,1,Math.sin(a)*CORE.pulseR*2.2,.5,.16,[.6,.95,1],{em:1,grav:0});
  }
  addLight(x,y+1,z,[.5,.9,1],CORE.pulseR*2.4,.6);sfxAt('buff',x,y,z,1.6);
  if(camDist(x,y,z)<CORE.pulseR*2)addShake(.08,.2);
  showBanner('NOTIMPULS','Gegner am Reaktor sind zurückgeworfen und betäubt',2200);
};
on('draw',far=>{
  if(!coreOn())return;
  const x=CR.x+.5,z=CR.z+.5,y=CR.y,d=camDist(x,y+1.5,z);
  if(d<far){
    const f=CR.max>0?clamp(CR.hp/CR.max,0,1):1,col=f<.3?[1,.3,.2]:(f<.6?[1,.8,.3]:[.35,.9,1]),p=.75+.25*Math.sin(time*(f<.3?9:3));
    for(let i=0;i<3;i++){                                           /* drei Ringe, die um die Säule wandern */
      const h=(time*.45+i/3)%1,s=1.5-.3*Math.sin(h*Math.PI);
      boxYP(batGlow,x,y+.2+h*2.7,z,s,.05,s,[col[0]*p,col[1]*p,col[2]*p],time*.8+i,0,1);
    }
    boxYP(batGlow,x,y+3.25+Math.sin(time*2)*.06,z,.34,.34,.34,col,time*1.5,.6,1);
    if(CR.sh>0)for(let i=0;i<4;i++){                                /* Schutzschild: vier kreisende Platten */
      const a=time*1.3+i*Math.PI/2;
      boxYP(batGlow,x+Math.cos(a)*1.2,y+1.5+Math.sin(time*2+i)*.5,z+Math.sin(a)*1.2,.5,.9,.04,[.12,.3,.7],-a+Math.PI/2,0,1);
    }
    if(d<60){                                                       /* ein einziges Licht, das mit dem Zustand die Farbe wechselt */
      const L=CR.light||(CR.light={x:0,y:0,z:0,r:0,g:0,b:0,rad:13,t:0,max:.25});
      L.x=x;L.y=y+1.8;L.z=z;L.r=col[0];L.g=col[1];L.b=col[2];L.t=L.max;
      if(!lights.includes(L))lights.push(L);
    }
  }
  for(const q of CR.pil){                                           /* rote Lichtsäulen der nächsten Angriffsrichtungen */
    if(camDist(q.x,q.y,q.z)>far+60)continue;
    const w=(q.boss?1.1:.7)*(.85+.15*Math.sin(time*5+q.x)),col=q.boss?[.8,.14,.55]:[.8,.1,.07];
    boxAA(batGlow,q.x,q.y+24,q.z,w,48,w,col,1);
    boxAA(batGlow,q.x,q.y+.15,q.z,3.2,.12,3.2,[col[0]*.6,col[1]*.6,col[2]*.6],1);
  }
});

/* ---------- Inventar: Reiter «Kern» (E am Reaktor) ---------- */
INV_TABS.splice(Math.max(0,INV_TABS.findIndex(t=>t[0]==='shop')),0,['core','Kern']);
INV_EXTRA.core={
  show:()=>coreOn(),
  render(body){
    const inter=G.waveState==='inter',f=CR.max>0?clamp(CR.hp/CR.max,0,1):0,used=devUsed(),max=devMax(),w=coreNextWave();
    /* Reaktor */
    const s1=el('section','inv-sec'),h1=el('div','inv-sechead'),bar=el('div','core-bar'),fill=el('i'),stats=el('div','core-stats');
    const repair=isTouchActive()?'Am Reaktor «Terminal» gedrückt halten':'Am Reaktor E gedrückt halten';
    h1.append(el('h3','inv-sectitle','Reaktor'),el('div','inv-hint',inter?repair+' (1 Metall = '+CORE.fix+' Leben)':'Angriff läuft – repariert wird erst in der Bauphase'));
    fill.style.width=(f*100).toFixed(1)+'%';
    if(f<.3)fill.classList.add('low');
    bar.append(fill,el('span','',Math.ceil(CR.hp)+' / '+CR.max+' Leben'+(CR.sh>0?' · Schild '+Math.ceil(CR.sh):'')));
    const stat=(a,b,cls)=>{const d=el('div','core-stat'+(cls?' '+cls:''));d.append(el('span','',a),el('b','',b));stats.append(d);};
    stat('Energie','⚡ '+used+' / '+max,used>=max?'full':'');
    stat('Welle',G.wave+' / '+CORE.winWave);
    stat('Splitter','◆ '+fmt(PR.shards));
    stat('Prämie Welle '+w,'◆ '+Math.round((CORE.payBase+CORE.payWave*w)*Math.max(.5,1-.1*(playerCount()-1))));
    s1.append(h1,bar,stats);
    /* Ausbau */
    const s2=el('section','inv-sec'),h2=el('div','inv-sechead'),grid=el('div','inv-sgrid');
    h2.append(el('h3','inv-sectitle','Ausbau'),el('div','inv-hint','alle Spieler zahlen in dieselben Stufen ein'));
    for(const k of CORE_UP_ORDER){
      const U=CORE_UP[k],l=CR.up[k]|0,done=l>=U.cost.length,cost=done?0:corePrice(k,l),can=!done&&PR.shards>=cost;
      const card=el('div','inv-scard'+(can||done?'':' inv-cant')),top=el('div','inv-scard-top'),foot=el('div','inv-scard-foot');
      top.append(el('div','inv-sname',U.name),el('div','inv-sdesc',U.desc),_invPips(l,U.cost.length,'core-pips','core-pip'));
      foot.append(el('span','inv-sprice',done?'ausgebaut':'◆ '+fmt(cost)),_invBtn(can?'inv-cyan':'',done?'Fertig':'Kaufen',()=>{coreBuy(k);renderInventory();},!can));
      card.append(top,foot);
      grid.append(card);
    }
    s2.append(h2,grid);
    /* nächste Welle */
    const s3=el('section','inv-sec'),h3=el('div','inv-sechead'),d=coreDirs(w),V=VARIANTS[waveVariant(w)],n=d.l.length;
    h3.append(el('h3','inv-sectitle',inter?'Nächste Welle: '+w:'Laufende Welle: '+w));
    let txt='Angriff aus '+(n===1?'einer Richtung':n+' Richtungen')+(d.boss>=0?', der Boss kommt aus einer eigenen':'')+' – rote Lichtsäulen und Pfeile auf der Minikarte.';
    if(V)txt+=' '+V.name+'-Gegner darunter'+(V.immune==='fire'?': unempfindlich gegen die Flammenfalle.':(V.immune==='frost'?': unempfindlich gegen den Frost-Turm.':'.'));
    s3.append(h3,el('p','core-next',txt));
    /* Fallen und Türme */
    const s4=el('section','inv-sec'),h4=el('div','inv-sechead'),list=el('div','inv-list');
    const buildHint=isTouchActive()?'«Bau» antippen und die Leiste wischen':'B = Baumodus · Tasten 4–9';
    h4.append(el('h3','inv-sectitle','Fallen und Türme'),el('div','inv-hint',buildHint+' · höchstens '+CORE.range+' m vom Reaktor'));
    for(const k of DEV_ORDER){
      const D=DEVICES[k],row=el('div','inv-row core-dev'),info=el('div','inv-row-info');
      let cnt=k==='turret'?turrets.size:0;
      if(k!=='turret')for(const q of devs.values())if(q.k===k)cnt++;
      row.style.setProperty('--tc',D.css);
      info.append(iconLabel('b','',D.name,{spikes:'atk',mine:'curse',flamer:'fire',frost:'frost',turret:'turret',tesla:'bolt'}[k]),el('span','',D.desc));
      row.append(info,el('span','core-e',D.e?'⚡ '+D.e:'–'),el('span','core-cost',k==='turret'?'Automat':devCostText(k)),el('span','core-cnt',cnt+' gebaut'));
      list.append(row);
    }
    s4.append(h4,list);
    body.append(s1,s2,s3,s4);
  }
};
