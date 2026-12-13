'use strict';
/* ---------------- Hardcore-Modus und Relikte (Issue #4) ----------------
   Relikte sind persönliche Zähler wie die Fähigkeiten: PR.relics, abgefragt über relic('k'). Sie wirken nur,
   wenn die Modusregel rule('relics') gilt. Nach jeder überstandenen Welle würfelt jeder Client seine Karten selbst.
   Wirkungen auf Gegner laufen über Wünsche an den Host: 'hit' (Bestand) sowie rburn, rboom, rpull, rcrate, rpact.
   Die Regeln des Modus selbst (ein Leben, Preise, Punkte …) stehen in MODES.hardcore und sind im Gerüst verdrahtet. */

/* rar = Seltenheit (Index in RARITY: 0 gewöhnlich, 1 selten, 3 legendär) · max = wie oft stapelbar · curse = Fluch
   tag = Kürzel für die Reliktleiste · desc(n) = Wirkung auf Stufe n · bad(n) = Nachteil eines Fluchs */
const RELIC_CATS={atk:'Angriff',def:'Schutz',move:'Bewegung',loot:'Beute',curse:'Fluch'};
const RELIC_CURSE_CSS='#ff4d6a';
const RELIC_WEIGHT=[60,30,0,10];                  /* Gewicht beim Würfeln je Seltenheit */
const _relX=['','','zweifach','dreifach','vierfach','fünffach'];
const RELICS={
  /* Angriff */
  rico:    {name:'Querschläger',   tag:'QS',cat:'atk',rar:1,max:3,desc:n=>'Kugeln springen '+(n>1?'bis zu '+n+'-mal':'einmal')+' zum nächsten Gegner in 6 m weiter (50 % Schaden)'},
  chain:   {name:'Kettenreaktion', tag:'KR',cat:'atk',rar:3,max:3,desc:n=>'Getötete Gegner explodieren (Radius '+String(2+.5*n).replace('.',',')+', '+(20+20*n)+' Schaden)'},
  last:    {name:'Letzte Kugel',   tag:'LK',cat:'atk',rar:0,max:3,desc:n=>'Der letzte Schuss im Magazin macht '+_relX[n+2]+'en Schaden (Magazine ab 2 Schuss)'},
  incend:  {name:'Brandsatz',      tag:'BS',cat:'atk',rar:0,max:3,desc:n=>'Jeder '+['','fünfte','vierte','dritte'][n]+' Treffer zündet den Gegner an'},
  headhunt:{name:'Kopfjäger',      tag:'KJ',cat:'atk',rar:1,max:1,desc:()=>'Ein Kill per Kopfschuss lädt die Waffe sofort nach'},
  twin:    {name:'Zwilling',       tag:'ZW',cat:'atk',rar:3,max:2,desc:n=>'Wurfgegenstände werden '+(n>1?'dreifach':'doppelt')+' geworfen, kosten aber nur einen'},
  frost:   {name:'Frostbiss',      tag:'FB',cat:'atk',rar:0,max:3,desc:n=>'Verlangsamte Gegner nehmen '+30*n+' % mehr Schaden durch deine Treffer'},
  /* Schutz */
  breath:  {name:'Zweiter Atem',   tag:'ZA',cat:'def',rar:3,max:2,desc:n=>(n>1?'Zweimal':'Einmal')+' je Welle überlebst du einen tödlichen Treffer mit 1 Leben und bist 2 s unverwundbar'},
  thorns:  {name:'Dornenhaut',     tag:'DH',cat:'def',rar:0,max:3,desc:n=>'Nahkämpfer nehmen '+40*n+' % ihres Schadens selbst'},
  shieldgen:{name:'Schildgenerator',tag:'SG',cat:'def',rar:1,max:3,desc:n=>'Der Schild lädt langsam von selbst ('+2*n+' pro Sekunde)'},
  leech:   {name:'Blutegel',       tag:'BE',cat:'def',rar:0,max:3,desc:n=>'Kills heilen '+3*n+' Leben'},
  kitchen: {name:'Feldküche',      tag:'FK',cat:'def',rar:1,max:3,desc:n=>'Medikits heilen voll und geben '+20*n+' Schild'},
  /* Bewegung */
  triple:  {name:'Dreifachsprung', tag:'DS',cat:'move',rar:3,max:2,desc:n=>n>1?'Zwei zusätzliche Luftsprünge':'Ein zusätzlicher Luftsprung'},
  phase:   {name:'Phasen-Dash',    tag:'PD',cat:'move',rar:1,max:3,desc:n=>'Der Dash schadet Gegnern, durch die du gleitest ('+60*n+' Schaden)'},
  stomp:   {name:'Stampfer',       tag:'ST',cat:'move',rar:0,max:3,desc:n=>'Landung aus über 6 m Höhe macht Flächenschaden ('+(40+40*n)+' Schaden im Umkreis von '+(3+n)+' m)'},
  hook:    {name:'Hakenmeister',   tag:'HM',cat:'move',rar:1,max:2,desc:n=>'Greifhaken lädt '+(n>1?'dreimal':'doppelt')+' so schnell und reisst kleine Gegner heran'},
  /* Beute */
  fever:   {name:'Splitterfieber', tag:'SF',cat:'loot',rar:0,max:3,desc:n=>'+'+50*n+' % Splitter'},
  magpie:  {name:'Elster',         tag:'EL',cat:'loot',rar:0,max:3,desc:n=>'Kisten, die du öffnest, geben '+(n>1?n+' zusätzliche Gegenstände':'einen zweiten Gegenstand')},
  discount:{name:'Rabatt',         tag:'RA',cat:'loot',rar:1,max:1,desc:()=>'Der Automat kostet wieder normal (hebt den Hardcore-Aufschlag auf)'},
  workshop:{name:'Werkstatt',      tag:'WS',cat:'loot',rar:0,max:3,desc:n=>'Waffen-Upgrades kosten '+Math.round((1-Math.pow(.7,n))*100)+' % weniger'},
  /* Flüche */
  glass:   {name:'Glaskanone',     tag:'GK',cat:'curse',rar:3,max:2,curse:true,desc:n=>'+'+60*n+' % Schaden',bad:n=>'Maximales Leben '+(n>1?'geviertelt':'halbiert')},
  powder:  {name:'Pulverfass',     tag:'PF',cat:'curse',rar:3,max:2,curse:true,desc:n=>'Explosionen +'+50*n+' % Radius',bad:n=>'Eigene Explosionen schaden dir '+(n>1?'vierfach':'doppelt')},
  hunger:  {name:'Hunger',         tag:'HU',cat:'curse',rar:3,max:2,curse:true,desc:n=>'Kills heilen '+6*n+' Leben',bad:()=>'Medikits wirken nicht mehr'},
  pact:    {name:'Blutpakt',       tag:'BP',cat:'curse',rar:3,max:2,curse:true,desc:n=>'Ab jetzt '+(3+n)+' Karten zur Wahl',bad:n=>'Jede Welle '+20*n+' % mehr Gegner'}
};
const RELIC_ORDER=Object.keys(RELICS);

/* Laufzeitzustand (PR.relics selbst liegt in 02-state.js)
   pend = offene Wahlen [{w:Welle,c:[Karten]}] · pactBy = Blutpakt-Zähler der Gäste (nur Host) · crates = Kisten mit Elster-Bonus (nur Host) */
const RL={pend:[],open:false,openAt:0,hitN:0,breath:0,invT:-9,peakY:0,px:0,pz:0,wasDash:false,dashHit:null,pactBy:new Map(),crates:new Set()};

const relic=k=>rule('relics')?PR.relics[k]|0:0;
const relicOwned=()=>rule('relics')?RELIC_ORDER.filter(k=>PR.relics[k]>0):[];
function relicCount(){
  let n=0;
  if(rule('relics'))for(const k of RELIC_ORDER)n+=PR.relics[k]|0;
  return n;
}
const relicCss=k=>RELICS[k].curse?RELIC_CURSE_CSS:RARITY[RELICS[k].rar].css;
const relicFrost=e=>e.slowT>0?1+.3*relic('frost'):1;
const relicBoomR=()=>1+.5*relic('powder');
/* Letzte Kugel zählt nur bei Schusswaffen mit mindestens zwei Schuss im Magazin (sonst wäre jede Rakete die letzte) */
const relicLastShot=w=>!!w&&w.mag===0&&has(WEAPONS,w.id)&&WEAPONS[w.id].kind!=='melee'&&wstat(w).mag>1;
/* Blutpakt aller Spieler: eigener Zähler plus die gemeldeten der Gäste (gilt beim Host für das Wellenbudget) */
function relicPact(){
  if(!rule('relics'))return 0;
  let n=PR.relics.pact|0;
  for(const v of RL.pactBy.values())n+=v;
  return n;
}
/* Schaden eines Relikts an einem Gegner: über den Wunsch 'hit', der Host entscheidet */
function relicHit(e,dmg,dx,dz){
  if(!e||e.dead||!(dmg>0))return;
  dmg=Math.max(1,Math.round(dmg*relicFrost(e)));
  e.flash=.18;
  request('hit',{id:e.id,d:dmg,h:0,x:r2(dx||0),z:r2(dz||0)});
  dmgNumber(e.x,e.y+e.hh*.7,e.z,dmg,false);
}

/* ---------- Rechenwerte ---------- */
addMod('maxHp',v=>v*Math.pow(.5,relic('glass')));
addMod('dmgOut',v=>v*(1+.6*relic('glass')));
addMod('shardGain',v=>v*(1+.5*relic('fever')));
addMod('price',v=>relic('discount')?v/Math.max(1,rule('priceMul')):v);
addMod('upgradeCost',v=>v*Math.pow(.7,relic('workshop')));
addMod('airJumps',v=>v+relic('triple'));
addMod('medHeal',v=>relic('hunger')?0:(relic('kitchen')?Math.max(v,maxHp()):v));
addMod('interT',v=>rule('relics')&&NET.mode!=='solo'?Math.max(v,30):v);       /* Koop: Zeit für die Reliktwahl */
addMod('waveBudget',v=>v*(1+.2*relicPact()));
addMod('hitDmg',(v,e,info)=>{
  const n=relic('last');
  if(n&&info&&relicLastShot(info.inst))v*=2+n;
  return v*relicFrost(e);
});
/* eigene Projektile: Pulverfass vergrössert den Radius, Glaskanone und Letzte Kugel den Schaden */
addMod('projOpts',(o,kind)=>{
  if(!rule('relics'))return o;
  if(o.r>0)o.r*=relicBoomR();
  if(kind==='rocket'||kind==='plasma'){                               /* Waffenschaden enthält die Glaskanone schon (dmgOut) */
    const n=relic('last');
    if(n&&relicLastShot(inv.weapons[inv.cur]))o.dmg*=2+n;
  }else if(o.dmg>0)o.dmg*=1+.6*relic('glass');
  return o;
});
addMod('boomDmgIn',(v,d,hostile)=>hostile?v:v*Math.pow(2,relic('powder')));
addMod('dmgIn',v=>rule('relics')&&time<RL.invT?0:v);                  /* Zweiter Atem: kurz unverwundbar */
addMod('surviveDeath',v=>{
  if(v||RL.breath>=relic('breath'))return v;
  RL.breath++;RL.invT=time+2;
  P.hp=1;P.burnT=0;P.poisonT=0;
  showBanner('ZWEITER ATEM','2 Sekunden unverwundbar',1800);sfx('buff');
  burst(P.x,P.y+1,P.z,[1,.85,.4],22,5,[0,1,0],{em:1,grav:2});
  return true;
});
addMod('startBanner',t=>rule('relics')&&!G.wave?'Ein Leben, kein Zurück – nach jeder Welle wählst du ein Relikt':t);
addMod('overRows',rows=>{
  if(!rule('relics'))return rows;
  const l=relicOwned().map(k=>RELICS[k].name+(PR.relics[k]>1?' ×'+PR.relics[k]:''));
  rows.push(['Relikte',l.length?l.join(' · '):'keine']);
  return rows;
});
addMod('scoreHead',h=>{if(rule('relics'))h.push('Relikte');return h;});
addMod('scoreRow',(r,o)=>{if(rule('relics'))r.push(o?o.rl|0:relicCount());return r;});

/* ---------- Treffer und Kills ---------- */
on('hit',(e,info)=>{
  if(!rule('relics'))return;
  const b=relic('incend');
  if(b&&++RL.hitN>=6-b){RL.hitN=0;request('rburn',{id:e.id});}
  const n=relic('rico');
  if(n&&info.inst&&has(WEAPONS,info.inst.id)&&WEAPONS[info.inst.id].kind==='hit')relicRicochet(e,info,n);
});
/* Querschläger: vom Trefferpunkt zum nächsten sichtbaren Gegner, je Stufe ein Sprung mehr */
function relicRicochet(e,info,n){
  const dmg=info.dmg/relicFrost(e)*.5,seen=[e];
  let x=info.x,y=info.y,z=info.z;
  for(let i=0;i<n;i++){
    let best=null,bd=6;
    for(const q of enemies){
      if(q.dead||seen.includes(q))continue;
      const cy=q.y+q.hh*.6,d=Math.hypot(q.x-x,cy-y,q.z-z)-q.hw;
      if(d<bd&&lineOfSight(x,y,z,q.x,cy,q.z)){bd=d;best=q;}
    }
    if(!best)return;
    const tx=best.x,ty=best.y+best.hh*.6,tz=best.z;
    addTracer(x,y,z,tx,ty,tz,[1,.8,.3],.03,.14);
    burst(tx,ty,tz,[1,.85,.4],4,3,null,{em:1});
    relicHit(best,dmg,tx-x,tz-z);
    seen.push(best);x=tx;y=ty;z=tz;
  }
}
on('myKill',d=>{
  if(!rule('relics'))return;
  const heal=3*relic('leech')+6*relic('hunger');
  if(heal&&!P.dead)healPlayer(heal);
  const c=relic('chain');
  if(c)request('rboom',{x:d.x,y:r2(d.y+ENEMY[d.ty].hh*.5),z:d.z,r:r2((2+.5*c)*relicBoomR()),dmg:20+20*c});
  if(d.h&&relic('headhunt'))relicReload();
});
/* Kopfjäger: Magazin sofort füllen (aus der Reserve, wie beim normalen Nachladen) */
function relicReload(){
  const w=inv.weapons[inv.cur];
  if(!w||WEAPONS[w.id].kind==='melee'||w.mag>=wstat(w).mag)return;
  if(WEAPONS[w.id].res!==Infinity&&w.res<=0)return;
  finishReload(w);
  sfx('reload');popup('Nachgeladen','ammo');
}
/* Dornenhaut: der Angreifer steht dort, wo der Treffer herkam */
on('meleeHit',d=>{
  const n=relic('thorns'),a=+d.a;
  if(!n||!(a>0))return;
  let best=null,bd=3;
  for(const e of enemies){
    if(e.dead)continue;
    const q=Math.hypot(e.x-d.x,e.z-d.z);
    if(q<bd){bd=q;best=e;}
  }
  if(!best)return;
  relicHit(best,a*.4*n,best.x-P.x,best.z-P.z);
  burst(best.x,best.y+best.hh*.6,best.z,[.7,1,.5],5,3,null,{em:1});
});
on('medUsed',()=>{
  const n=relic('kitchen');
  if(!n)return;
  P.armor=Math.min(maxArmor(),P.armor+20*n);
  popup('+'+20*n+' Schild','armor');
});

/* ---------- Bewegung ---------- */
on('dash',()=>{RL.dashHit=new Set();RL.px=P.x;RL.pz=P.z;});
/* Phasen-Dash: alle Gegner auf der Strecke seit dem letzten Schritt, jeder nur einmal je Dash */
function relicDashSweep(n){
  const ax=RL.px,az=RL.pz,vx=P.x-ax,vz=P.z-az,l2=vx*vx+vz*vz;
  if(!RL.dashHit)RL.dashHit=new Set();
  let any=false;
  for(const e of enemies){
    if(e.dead||RL.dashHit.has(e.id)||e.y>P.y+P.hh+.4||e.y+e.hh<P.y-.4)continue;
    const t=l2>0?clamp(((e.x-ax)*vx+(e.z-az)*vz)/l2,0,1):0;
    if(Math.hypot(e.x-ax-vx*t,e.z-az-vz*t)>e.hw+P.hw+.45)continue;
    RL.dashHit.add(e.id);any=true;
    relicHit(e,60*n,P.dashX,P.dashZ);
    burst(e.x,e.y+e.hh*.5,e.z,[.6,.9,1],8,4,null,{em:1,grav:0});
  }
  if(any)sfx('zap');
}
/* Stampfer: Fallhöhe = höchster Punkt seit dem letzten Bodenkontakt */
on('land',()=>{
  const n=relic('stomp');
  if(!n||P.dead||P.inWater||RL.peakY-P.y<=6)return;
  const R=3+n,dmg=40+40*n;
  for(const e of enemies){
    if(e.dead)continue;
    const dx=e.x-P.x,dz=e.z-P.z,d=Math.hypot(dx,e.y+e.hh*.5-P.y-.5,dz)-e.hw;
    if(d<R)relicHit(e,dmg*(1-clamp(d/R,0,1)*.5),dx,dz);
  }
  for(let i=0;i<18;i++){
    const a=i/18*6.283;
    addParticle(P.x+Math.cos(a)*.5,P.y+.15,P.z+Math.sin(a)*.5,Math.cos(a)*R*2.2,1.5,Math.sin(a)*R*2.2,.45,.14,[.85,.8,.7],{grav:6});
  }
  addLight(P.x,P.y+.5,P.z,[1,.8,.5],R*3,.25);addShake(.12,.25);sfx('explode',.45);
});
/* Hakenmeister: trifft der Haken zuerst einen kleinen Gegner, wird der herangerissen statt der Spieler gezogen */
addMod('grapple',(v,h)=>{
  if(v||!relic('hook'))return v;
  let best=null,bt=Math.min(h?h.t:48,34);
  for(const e of enemies){
    if(e.dead||!relicSmall(e))continue;
    const t=rayEnemy(e,eyeX,eyeY,eyeZ,viewDir[0],viewDir[1],viewDir[2],.3);
    if(t>=3&&t<bt){bt=t;best=e;}
  }
  if(!best)return v;
  request('rpull',{id:best.id});
  best.flash=.18;P.grapple.cd=2.5;
  addTracer(eyeX+rightV[0]*.2,eyeY-.2,eyeZ+rightV[2]*.2,best.x,best.y+best.hh*.6,best.z,[.75,.9,1],.04,.3);
  sfx('grapple');
  return true;
});
const relicSmall=e=>has(ENEMY,e.type)&&!ENEMY[e.type].boss&&e.hw<.45;
on('thrown',(k,pos,vel)=>{
  const n=relic('twin');
  if(!n||!has(THROW,k))return;
  const D=PROJ[THROW[k].proj];
  for(let i=1;i<=n;i++){                                              /* weitere Würfe fächern nach links und rechts auf */
    const a=(i%2?.16:-.16)*Math.ceil(i/2),c=Math.cos(a),s=Math.sin(a);
    launchProj(THROW[k].proj,pos.slice(),[vel[0]*c-vel[2]*s,vel[1],vel[0]*s+vel[2]*c],{dmg:D.dmg*boomMul(),r:D.r,bp:D.bp});
  }
});
on('crateOpen',(x,y,z)=>{const n=relic('magpie');if(n)request('rcrate',{x,y,z,n});});

/* ---------- Simulationsschritt ---------- */
on('update',dt=>{
  if(!rule('relics'))return;
  const g=relic('shieldgen'),hk=relic('hook'),ph=relic('phase'),dashing=P.dashT>0;
  if(g&&!P.dead)P.armor=Math.min(maxArmor(),P.armor+2*g*dt);
  if(hk)P.grapple.cd-=dt*hk;
  if(ph&&!P.dead&&(dashing||RL.wasDash))relicDashSweep(ph);
  RL.wasDash=dashing;RL.px=P.x;RL.pz=P.z;
  if(P.grounded||P.inWater||P.dead||P.y>RL.peakY)RL.peakY=P.y;
  /* Koop: wer bis zur nächsten Welle nicht gewählt hat, bekommt eine Zufallskarte */
  while(RL.pend.length&&G.waveState==='combat'&&G.wave>RL.pend[0].w)relicAutoPick();
});
/* Hakenmeister beim Host: Gegner fliegt auf den Spieler zu, der ihn gepackt hat */
on('updateAuth',dt=>{
  if(!rule('relics'))return;
  for(const e of enemies){
    if(!(e.rpT>0)||e.dead)continue;
    e.rpT-=dt;
    const t=frameTargets.find(q=>q.id===e.rpBy&&!q.dead);
    if(!t){e.rpT=0;continue;}
    const dx=t.x-e.x,dy=t.y+.3-e.y,dz=t.z-e.z,d=Math.hypot(dx,dy,dz);
    if(d<2.4){e.rpT=0;continue;}
    const s=Math.min(22*dt,d-2.2),nx=e.x+dx/d*s,ny=e.y+dy/d*s,nz=e.z+dz/d*s;
    if(!overlaps(nx,ny,nz,e.hw,e.hh)){e.x=nx;e.y=ny;e.z=nz;}
    else if(!overlaps(nx,e.y+1.1,nz,e.hw,e.hh)){e.x=nx;e.y+=1.1;e.z=nz;}
    else e.rpT=0;
    e.vy=0;e.kx=0;e.kz=0;e.stuckT=0;e.lostT=0;
  }
});

/* ---------- Wünsche an den Host (Nutzdaten werden geprüft) und Effekte ---------- */
REQ.rburn=(d,from)=>{                                                /* Brandsatz */
  if(!rule('relics'))return;
  const e=enemies.find(q=>q.id===d.id);
  if(e&&!e.dead)igniteEnemy(e,from,4);
};
REQ.rboom=(d,from)=>{                                                /* Kettenreaktion: kurz verzögert, damit Ketten sichtbar laufen */
  if(!rule('relics'))return;
  const x=+d.x,y=+d.y,z=+d.z;
  if(!isFinite(x+y+z))return;
  const r=clamp(+d.r||0,.5,8),dmg=clamp(+d.dmg||0,0,200);
  timers.push({t:.14,fn:()=>{
    for(const e of enemies){
      if(e.dead)continue;
      const dd=Math.hypot(e.x-x,e.y+e.hh/2-y,e.z-z)-e.hw;
      if(dd<r)damageEnemy(e,dmg*(1-clamp(dd/r,0,1)*.5),false,e.x-x,e.z-z,from,1.4);
    }
    emitEv('fx',{k:'rboom',x:r2(x),y:r2(y),z:r2(z),r});
  }});
};
REQ.rpull=(d,from)=>{                                                /* Hakenmeister */
  if(!rule('relics'))return;
  const e=enemies.find(q=>q.id===d.id);
  if(e&&!e.dead&&relicSmall(e)){e.rpT=.9;e.rpBy=from;}
};
REQ.rcrate=(d,from)=>{                                               /* Elster: Zugabe, solange die Kiste noch steht – je Kiste einmal */
  if(!rule('relics')||!Number.isInteger(d.x)||!Number.isInteger(d.y)||!Number.isInteger(d.z)||getB(d.x,d.y,d.z)!==B.CRATE)return;
  const i=bIdx(d.x,d.y,d.z);
  if(RL.crates.has(i))return;
  RL.crates.add(i);
  const items=[];
  for(let k=clamp(d.n|0,1,RELICS.magpie.max);k>0;k--)items.push(Math.random()<.3?rollWeapon('crate',.2):rollMisc());
  spawnLoot(items,d.x+.5,d.y+.5,d.z+.5);
};
REQ.rpact=(d,from)=>{                                                /* Blutpakt eines Gastes */
  if(!rule('relics')||from===NET.id)return;
  RL.pactBy.set(from,clamp(d.n|0,0,RELICS.pact.max));
};
FX.rboom=d=>{
  if(!Number.isFinite(d.x+d.y+d.z))return;
  const r=clamp(+d.r||2.5,.5,8);
  burst(d.x,d.y,d.z,[1,.6,.2],Math.round(r*6),r*3,null,{em:1,grav:5});
  burst(d.x,d.y,d.z,[1,.9,.5],Math.round(r*3),r*1.6,null,{em:1,grav:2});
  smokePuff(d.x,d.y+.3,d.z,Math.round(r*1.5),r*.4);
  addLight(d.x,d.y,d.z,[1,.55,.2],r*4,.3);
  addShake(clamp((r*3-camDist(d.x,d.y,d.z))*.01,0,.08),.2);
  sfxAt('explode',d.x,d.y,d.z,.7);
};

/* ---------- Reliktwahl ---------- */
/* Karten für die überstandene Welle w: alle verschieden, jede dritte Welle genau ein Fluch, nach Boss-Wellen mindestens selten */
function relicRoll(w){
  const free=k=>(PR.relics[k]|0)<RELICS[k].max,n=3+clamp(PR.relics.pact|0,0,RELICS.pact.max),boss=w%5===0,out=[],rnd=runGen('relic',w);
  if(w%3===0){
    const cs=RELIC_ORDER.filter(k=>RELICS[k].curse&&free(k));
    if(cs.length)out.push(cs[(rnd()*cs.length)|0]);
  }
  let pool=RELIC_ORDER.filter(k=>!RELICS[k].curse&&free(k)&&(!boss||RELICS[k].rar>=1));
  for(let pass=0;pass<2;pass++){
    while(out.length<n&&pool.length)out.push(pool.splice(weightedIndex(pool.map(k=>RELIC_WEIGHT[RELICS[k].rar]),rnd),1)[0]);
    pool=RELIC_ORDER.filter(k=>!RELICS[k].curse&&free(k)&&!out.includes(k));     /* zu wenig Seltene übrig: mit Gewöhnlichen auffüllen */
  }
  for(let i=out.length-1;i>0;i--){const j=(rnd()*(i+1))|0,t=out[i];out[i]=out[j];out[j]=t;}
  return out;
}
const relicCanTake=k=>has(RELICS,k)&&(PR.relics[k]|0)<RELICS[k].max;
function relicTake(k,auto){
  if(!relicCanTake(k))return false;
  const D=RELICS[k],n=PR.relics[k]=(PR.relics[k]|0)+1;
  if(k==='glass')P.hp=Math.min(P.hp,maxHp());
  if(k==='pact'&&!isAuth())request('rpact',{n});
  sfx(D.curse?'buff':'perk');
  toast((auto?'Zufallskarte: ':'Relikt: ')+D.name+(n>1?' (Stufe '+n+')':''));
  relicHud();
  return true;
}
/* Erste offene Wahl mit noch gültigen Karten (frühere Wahlen können ein Relikt ausgereizt haben) */
function relicPending(){
  while(RL.pend.length){
    const p=RL.pend[0];
    p.c=p.c.filter(relicCanTake);
    if(p.c.length)return p;
    RL.pend.shift();
  }
  return null;
}
function relicAutoPick(){
  const p=relicPending();
  if(p){
    RL.pend.shift();
    const safe=p.c.filter(k=>!RELICS[k].curse);                       /* der Zufall verteilt keine Flüche, wenn es anders geht */
    relicTake(pickRandom(safe.length?safe:p.c),true);
  }
  relicRefreshPick();
}
function relicPick(i){
  const p=relicPending();
  if(!RL.open||!p||performance.now()-RL.openAt<350)return;            /* kurze Sperre gegen einen Klick, der noch dem Schiessen galt */
  if(!relicTake(p.c[i]))return;
  RL.pend.shift();
  relicRefreshPick();
}
function relicOpenPick(){
  if(RL.open||state!=='playing'||G.over||!relicPending())return;
  RL.open=true;
  state='paused';clearKeys();stopGrapple();setScoreboard(false);
  relicRenderPick();
  showScreen('relics');
  sfx('rare');
  if(isPointerLocked())document.exitPointerLock();
}
/* Nach einer Wahl: nächste offene Wahl zeigen oder den Bildschirm schliessen */
function relicRefreshPick(){
  if(!RL.open)return;
  if(relicPending()){relicRenderPick();return;}
  RL.open=false;
  if(state==='paused'&&!invOpen)resumeGame();
}
on('waveClear',n=>{
  if(NET.headless)return;
  /* Hardcore-Koop: wer ausgeschieden ist, kehrt nach überstandener Welle mit halbem Leben zurück */
  if(rule('respawn')==='never'&&P.dead&&!G.over&&NET.mode!=='solo'){
    respawnPlayer();
    P.hp=Math.max(1,Math.round(maxHp()*.5));
    showBanner('ZURÜCK IM KAMPF','Welle überstanden – du kehrst mit halbem Leben zurück',2600);
  }
  if(!rule('relics'))return;
  RL.breath=0;
  if(G.over||P.dead)return;
  const c=relicRoll(n);
  if(c.length)RL.pend.push({w:n,c});
  while(RL.pend.length>3)relicAutoPick();
});
on('frame',()=>{
  if(RL.open)relicTimer();
  else if(RL.pend.length&&state==='playing')relicOpenPick();
});
addEventListener('keydown',e=>{
  if(!RL.open||state!=='paused'||e.repeat)return;
  const m=/^(?:Digit|Numpad)([1-9])$/.exec(e.code);
  if(m)relicPick(+m[1]-1);
});

/* ---------- Ablauf, Spielstand ---------- */
on('reset',()=>{
  PR.relics={};
  Object.assign(RL,{pend:[],open:false,hitN:0,breath:0,invT:-9,peakY:0,wasDash:false,dashHit:null});
  RL.pactBy.clear();RL.crates.clear();
  relicHud();
});
on('start',()=>{RL.peakY=P.y;RL.px=P.x;RL.pz=P.z;});
on('respawn',()=>{RL.peakY=P.y;});
on('playerLeave',id=>RL.pactBy.delete(id));
on('rejoin',()=>{if(relic('pact'))request('rpact',{n:relic('pact')});});
on('over',()=>{
  RL.pend=[];RL.open=false;
  /* ein Leben: mit dem Ende der Runde verfällt auch die unterbrochene Runde (bei Gästen liegt dort ihr eigener Stand) */
  if(rule('saves')==='suspend'&&NET.mode!=='client'&&ownSuspend(readSave('run')))deleteSave('run');
});
on('save',o=>{
  if(rule('relics'))o.relics={own:Object.assign({},PR.relics),pend:RL.pend.map(p=>({w:p.w,c:p.c.slice()}))};
});
on('restore',o=>{
  PR.relics={};RL.pend=[];
  const r=o.relics;
  if(!rule('relics')||!r||typeof r!=='object')return;
  if(r.own&&typeof r.own==='object')for(const k of RELIC_ORDER){
    const n=clamp(r.own[k]|0,0,RELICS[k].max);
    if(n)PR.relics[k]=n;
  }
  if(Array.isArray(r.pend))for(const p of r.pend.slice(0,12)){
    if(RL.pend.length>=3||!p||typeof p!=='object'||!Array.isArray(p.c))continue;
    const c=[...new Set(p.c.filter(k=>has(RELICS,k)))].slice(0,3+RELICS.pact.max);
    if(c.length)RL.pend.push({w:clamp(Math.floor(+p.w)||0,0,9999),c});
  }
  P.hp=clamp(P.hp,1,maxHp());                                         /* Glaskanone: Leben wurde vor den Relikten geladen */
});

/* ---------- Oberfläche: Auswahl-Bildschirm, Reliktleiste, Inventar-Reiter ---------- */
let _relBox=null,_relBar=null,_relTimer=null;
function relicInitUi(){
  const menu=document.getElementById('menu'),hud=document.getElementById('hud');
  if(_relBox||!menu||!hud)return;
  const sec=el('section','screen hidden rel-screen');
  sec.dataset.screen='relics';
  _relBox=el('div');_relBox.id='relPick';
  sec.append(_relBox);menu.append(sec);
  _relBar=el('div','hidden');_relBar.id='relicBar';
  hud.append(_relBar);
}
function _relPips(n,max){
  const w=el('span','rel-pips');
  for(let i=0;i<max;i++)w.append(el('i',i<n?'on':''));
  return w;
}
const RELIC_ICONS={
  rico:'move',chain:'bolt',last:'arsenal',incend:'fire',headhunt:'mark',twin:'atk',frost:'frost',
  breath:'pulse',thorns:'poison',shieldgen:'def',leech:'heal',kitchen:'medkit',
  phase:'move',triple:'bolt',stomp:'base',hook:'tool',fever:'crystal',magpie:'loot',discount:'star',workshop:'wall',
  overclock:'timer',steady:'mark',fuse:'fire',drum:'arsenal',bulwark:'def',pharmacy:'medkit',burner:'fire'
};
/* Karte eines Relikts auf Stufe n. tag = 'button' für die Auswahl, sonst 'div' */
function relicCard(k,n,tag){
  const D=RELICS[k],own=PR.relics[k]|0,c=el(tag||'div','rel-card'+(D.curse?' rel-curse':'')+(n>0?'':' rel-none'));
  c.style.setProperty('--rc',relicCss(k));
  const head=el('div','rel-head'),ttl=el('div','rel-ttl');
  ttl.append(el('b','rel-name',D.name),el('span','rel-meta',D.curse?'Fluch':RELIC_CATS[D.cat]+' · '+RARITY[D.rar].name));
  const emblem=pixelIcon(RELIC_ICONS[k]||D.cat);
  emblem.classList.add('rel-tag');
  head.append(emblem,ttl);
  c.append(head,el('p','rel-desc',D.desc(Math.max(1,n))));
  if(D.bad)c.append(el('p','rel-bad','Nachteil: '+D.bad(Math.max(1,n))));
  const foot=el('div','rel-foot');
  foot.append(_relPips(n,D.max),el('span','rel-stage',tag==='button'?(own?'Stufe '+own+' → '+n:(D.max>1?'neu · bis Stufe '+D.max:'neu')):(n?'Stufe '+n+' / '+D.max:'bis Stufe '+D.max)));
  c.append(foot);
  return c;
}
function relicChip(k){
  const n=PR.relics[k]|0,s=el('span','rel-chip'+(RELICS[k].curse?' rel-curse':''),RELICS[k].tag);
  s.style.setProperty('--rc',relicCss(k));
  s.title=RELICS[k].name;
  if(n>1)s.append(el('i','',String(n)));
  return s;
}
/* Koop: das Spiel läuft weiter, die Zeit bis zur nächsten Welle steht über den Karten */
function relicTimer(){
  if(_relTimer&&NET.mode!=='solo')setTxt(_relTimer,'Das Spiel läuft weiter · nächste Welle in '+Math.max(0,Math.ceil(G.interT))+' s – danach entscheidet der Zufall');
}
function relicRenderPick(){
  const p=relicPending();
  if(!_relBox||!p)return;
  RL.openAt=performance.now();
  const head=el('header','rel-pickhead'),cards=el('div','rel-cards'+(p.c.length>4?' rel-many':''));
  _relTimer=el('p','rel-timer',NET.mode==='solo'?'Das Spiel ist angehalten, bis du gewählt hast':'');
  head.append(el('h2','','Relikt wählen'),
    el('p','','Welle '+p.w+' · Dein Relikt bleibt bis zum Rundenende'+(RL.pend.length>1?' · noch '+RL.pend.length+' Wahlen offen':'')),_relTimer);
  p.c.forEach((k,i)=>{
    const c=relicCard(k,(PR.relics[k]|0)+1,'button');
    c.type='button';
    if(!isTouchActive())c.prepend(el('kbd','rel-key',String(i+1)));
    c.addEventListener('click',()=>relicPick(i));
    cards.append(c);
  });
  const foot=el('footer','rel-pickfoot'),own=relicOwned();
  foot.append(el('span','',own.length?'Deine Relikte':'Noch keine Relikte'),...own.map(relicChip));
  _relBox.replaceChildren(head,cards,foot);
  relicTimer();
}
function relicHud(){
  if(!_relBar)return;
  const own=relicOwned(),sig=own.map(k=>k+PR.relics[k]).join('|');
  if(_relBar._sig===sig)return;
  _relBar._sig=sig;
  _relBar.classList.toggle('hidden',!own.length);
  _relBar.replaceChildren(...own.map(relicChip));
}
on('hudSlow',relicHud);
INV_TABS.push(['relics','Relikte']);
INV_EXTRA.relics={
  show:()=>rule('relics'),
  render(body){
    const own=relicOwned(),rest=RELIC_ORDER.filter(k=>!(PR.relics[k]>0));
    const ban=el('div','rel-banner');
    ban.append(el('b','',String(own.length)),own.length
      ?' '+(own.length===1?'Relikt':'Relikte')+' · '+relicCount()+(relicCount()===1?' Stufe':' Stufen')+' – sie gelten bis zum Ende der Runde'
      :' Relikte – nach jeder überstandenen Welle wählst du eines von drei');
    body.append(ban);
    if(own.length){
      const g=el('div','rel-grid');
      for(const k of own)g.append(relicCard(k,PR.relics[k]|0));
      body.append(g);
    }
    if(rest.length){
      const g=el('div','rel-grid rel-rest');
      for(const k of rest)g.append(relicCard(k,0));
      body.append(el('h3','rel-sub','Noch nicht gefunden'),g);
    }
  }
};
relicInitUi();
