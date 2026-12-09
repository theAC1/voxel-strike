'use strict';
/* ---------------- Flammenwerfer, Armbrust, Tesla-Kanone, Kettensäge (Issue #8) ----------------
   Die vier Waffen tragen sich beim Laden in die Tabellen aus 00-config.js und 09-audio.js ein.
   Feuerarten über FIRE_KIND: flame = Kegel im Dauerfeuer · chain = aufladen, dann Kettenblitz · saw = Nahkampf im Dauerfeuer.
   Die Armbrust ist kind 'proj' mit dem Projektil xbolt; seinen Einschlag übernimmt der Rechenwert 'projHit'.
   Netz: Schaden wie bei allen Waffen als Wunsch 'hit' (über hitEnemy, damit 'hitDmg' und der Haken 'hit' greifen).
     Wünsche   ign {l:[id…]} anzünden · xb {id} Bolzen steckt / {x,y,z} Bolzen liegt · stag {id} aus dem Tritt · zap {l:[x,y,z…]} Blitzbild
     Ereignisse pin {id,t} festgenagelt · fx zap {l,by} Blitz
     Dauerfeuer (Strahl, Säge, Aufladen) sehen Mitspieler über das Bit FLAG.FIRE im Spielerzustand – ohne eigene Nachrichten. */
Object.assign(WEAPONS,{
  flame:{name:'Flammenwerfer',short:'Flamme',slot:7,kind:'flame',dmg:9,cd:.1,auto:true,mag:100,res:300,reload:2.4,
    spread:0,bloom:0,kick:0,range:7,cone:.22,fuel:true,
    model:[[.02,0,.02,.08,.09,.44,'m'],[.34,0,.02,.045,.045,.30,'d'],[.50,0,.02,.075,.075,.07,'d'],[.545,0,-.03,.02,.02,.03,'g'],
      [.10,0,-.085,.10,.11,.24,'a'],[-.10,0,-.10,.05,.14,.07,'d'],[-.24,0,-.01,.06,.10,.14,'w']]},
  xbow:{name:'Armbrust',short:'Armbrust',slot:8,kind:'proj',proj:'xbolt',dmg:110,radius:0,bp:0,cd:.25,auto:false,
    mag:1,res:12,reload:1.2,spread:.002,bloom:0,kick:.030,head:2,sfx:'xbow',ads:{fov:40,style:'range',spr:.5},
    model:[[.02,0,0,.05,.06,.50,'w'],[.25,0,.02,.46,.028,.04,'d'],[.25,0,.02,.07,.05,.07,'m'],[.08,0,.038,.014,.014,.40,'a'],
      [.03,0,.03,.34,.008,.008,'d'],[-.10,0,-.09,.045,.13,.06,'w'],[-.27,0,-.02,.055,.10,.16,'w']]},
  /* slot -1: die Inventarkarte zeigt Taste 0 · cd = ganzer Takt (aufladen + entladen) */
  tesla:{name:'Tesla-Kanone',short:'Tesla',slot:-1,kind:'chain',dmg:60,cd:1,auto:true,mag:8,res:32,reload:2.1,
    spread:0,bloom:0,kick:.030,range:38,charge:.8,jumps:5,jump:7,fade:.8,wet:1.5,ads:{fov:50,style:'holo',spr:1},
    model:[[.02,0,0,.10,.12,.36,'m'],[.28,0,.01,.05,.05,.26,'d'],[.22,0,.01,.09,.09,.035,'g'],[.30,0,.01,.09,.09,.035,'g'],
      [.38,0,.01,.09,.09,.035,'g'],[.45,.035,.01,.02,.02,.10,'m'],[.45,-.035,.01,.02,.02,.10,'m'],[-.08,0,-.11,.06,.15,.08,'d'],
      [0,0,.085,.05,.035,.20,'a'],[-.22,0,0,.08,.11,.12,'d']]},
  /* 10 Zähne/s zu je 14 = 140 Schaden/s · cut = Faktor gegenüber der Spitzhacke an Pflanzen und Holz */
  saw:{name:'Kettensäge',short:'Säge',slot:0,kind:'saw',dmg:14,cd:.1,auto:true,mag:100,res:300,reload:1.8,
    spread:0,bloom:0,kick:0,range:2.6,cut:5,fuel:true,
    model:[[-.04,0,0,.13,.14,.24,'a'],[.30,0,0,.03,.10,.48,'m'],[.30,0,0,.018,.125,.50,'d'],[-.04,0,.10,.05,.04,.20,'d'],
      [-.18,0,-.02,.05,.12,.07,'d'],[.06,.08,0,.03,.03,.14,'d']]}
});
const ARS_IDS=['flame','xbow','tesla','saw'];
WEAPON_ORDER.push(...ARS_IDS);                       /* Plätze 8, 9, 0 – die Säge teilt sich die Taste 1 mit der Spitzhacke */
PROJ.xbolt={speed:46,grav:11,size:.04,life:4,col:[.2,.15,.1]};
PLAYER_PROJ.push('xbolt');
/* Beute: [Waffe, Gewicht (folgt der Welle), ab Welle, Gewicht ab dann] – seltener als die bestehenden Waffen */
const ARS_LOOT=[['xbow',0,4,1.1],['saw',0,6,.9],['flame',0,6,1],['tesla',0,9,.8]];
LOOT_WEAPONS.push(...ARS_LOOT);
const ARS={run:0,tick:0,chg:0,chgOn:false,sfxT:0,heat:0,heatKey:-1,fireT:0,warnT:0,carry:0,fuel:null,
  zaps:[],marks:[],markT:0,stuck:new Set(),bar:null};
/* Töne: Flammenstrahl und Säge laufen als Schleife (je Takt neu angestossen), dazu Sehne, Aufladen, Entladen */
Object.assign(SFX,{
  flame:v=>{noise(.26,.13*v,700,2600);tone('sawtooth',64,48,.22,.035*v);},
  saw:v=>{tone('sawtooth',90+Math.random()*12,82,.16,.10*v);tone('square',182,168,.13,.035*v);noise(.13,.09*v,2600,1400);},
  xbow:v=>{tone('triangle',190,70,.12,.3*v);noise(.07,.2*v,3200,900);tone('sine',620,240,.08,.08*v,.01);},
  tcharge:v=>{const f=170+720*ARS.chg;tone('sawtooth',f,f*1.2,.13,.05*v);tone('sine',f*2,f*2.4,.13,.03*v);},
  tzap:v=>{noise(.22,.5*v,7000,900);tone('square',1900,140,.16,.15*v);tone('sawtooth',90,40,.26,.15*v);}
});

/* ---------- Gemeinsames ---------- */
const ARS_STILL=[0,0,0];                    /* Trefferrichtung ohne Rückstoss: Flamme und Säge schieben den Gegner nicht aus der Reichweite */
const arsFireproof=e=>!!(VARIANTS[e.v]&&VARIANTS[e.v].immune==='fire');
const arsSmall=e=>!ENEMY[e.type].boss&&ENEMY[e.type].hh<1.6;           /* Hetzer, Sprengling, Schwärmer, Kriecher */
const arsWet=e=>getB(Math.floor(e.x),Math.floor(e.y+.5),Math.floor(e.z))===B.WATER;
const arsPts=l=>Array.isArray(l)&&l.length>=6&&l.length<=21&&l.length%3===0&&l.every(Number.isFinite);
function arsMuzzle(){
  const m=W.muzzle;                                                 /* im Visier und ohne gezeichnete Waffe: neben dem Auge */
  if(W.zoom<=.85&&Math.hypot(m[0]-eyeX,m[1]-eyeY,m[2]-eyeZ)<1.6)return m;
  return [eyeX+viewDir[0]*.6+rightV[0]*.16-upV[0]*.1,eyeY+viewDir[1]*.6-upV[1]*.1,eyeZ+viewDir[2]*.6+rightV[2]*.16-upV[2]*.1];
}
function arsWarn(text){if(time>ARS.warnT){ARS.warnT=time+4;popup(text,'warn');}}
/* Ein Takt Dauerfeuer: Munition abziehen (use), Abklingzeit setzen. false = Taste los, leer oder am Nachladen.
   Der Rest des letzten Takts wird angerechnet, damit es bei jeder Bildrate zehn Takte je Sekunde bleiben */
function arsBurn(inst,d,use){
  if(!firing||W.reloading)return false;
  if(inst.mag<=0){
    if(!startReload()){sfx('empty');W.cd=.3;popup('Kein Brennstoff','warn');}
    return false;
  }
  computeViewBasis();
  if(use&&!buffOn('ammo'))inst.mag--;
  W.cd=d.cd+Math.max(W.cd,-.05);ARS.run=.22;ARS.tick++;
  return true;
}
/* Flammenzungen von der Mündung in Blickrichtung (eigener Strahl und der von Mitspielern) */
function flameJet(x,y,z,dx,dy,dz,n){
  if(particles.length>720||camDist(x,y,z)>80)return;
  for(let i=0;i<n;i++){
    const s=rr(12,16.5),c=Math.random(),o=rr(.1,.6);                  /* gestaffelt, damit der Strahl an der Mündung ansetzt */
    addParticle(x+dx*o,y+dy*o,z+dz*o,dx*s+rr(-1.3,1.3),dy*s+rr(-1.1,1.5),dz*s+rr(-1.3,1.3),rr(.3,.46),.07,
      c<.3?[1,.8,.3]:(c<.75?[1,.5,.1]:[.9,.25,.05]),{em:1,grav:-3,grow:1.2,hit:true});
  }
}

/* ---------- Flammenwerfer: Kegel 7 m, je Takt ein Treffer auf jeden Gegner darin ---------- */
FIRE_KIND.flame=(inst,d)=>{
  if(!arsBurn(inst,d,true))return;
  const st=wstat(inst),vd=viewDir,ox=eyeX,oy=eyeY,oz=eyeZ,tn=Math.tan(d.cone),ids=[];
  W.recoil=.25;G.stats.shots++;fire('shoot',inst,d);
  if(P.headWater){                                                  /* unter Wasser zündet nichts */
    const m=arsMuzzle();
    for(let i=0;i<3;i++)addParticle(m[0],m[1],m[2],vd[0]*3+rr(-1,1),rr(1,3),vd[2]*3+rr(-1,1),.6,.06,[.8,.92,1],{grav:-4});
    sfx('sizzle',.5);
  }else{
    sfx('flame');                                                   /* kein Mündungsfeuer: der Strahl selbst leuchtet */
    addLight(ox+vd[0]*2.5,oy+vd[1]*2.5,oz+vd[2]*2.5,[1,.55,.15],9,.14);
    /* Zusatz Sprengsatz zündet nur bei jedem fünften Takt, sonst gäbe es zehn Explosionen je Gegner und Sekunde */
    const hi=inst.affix==='boom'&&ARS.tick%5?Object.assign({},inst,{affix:null}):inst;
    for(const e of enemies){
      if(e.dead)continue;
      const ax=e.x-ox,az=e.z-oz,t0=ax*vd[0]+(e.y+e.hh*.5-oy)*vd[1]+az*vd[2];
      if(t0<=0||t0-e.hw>d.range)continue;
      const ty=clamp(oy+vd[1]*t0,e.y+.15,e.y+e.hh-.1),ay=ty-oy,t=ax*vd[0]+ay*vd[1]+az*vd[2];
      if(Math.hypot(ax-vd[0]*t,ay-vd[1]*t,az-vd[2]*t)>e.hw+.2+t*tn||!lineOfSight(ox,oy,oz,e.x,ty,e.z))continue;
      if(arsFireproof(e)){arsWarn('Glut-Gegner sind feuerfest');continue;}
      hitEnemy(e,st.dmg,false,ARS_STILL,e.x-vd[0]*e.hw,ty,e.z-vd[2]*e.hw,hi,false);
      ids.push(e.id);
    }
    if(ids.length){request('ign',{l:ids});G.stats.hits++;showHitmarker(false);}
    flameBlock(rayVoxel(ox,oy,oz,vd[0],vd[1],vd[2],d.range));
  }
  if(inst.mag<=0)startReload();
};
/* Block im Strahl: brennbare Blöcke fangen nach drei Takten Feuer, Sprengfässer gehen hoch.
   Bodenfeuer gibt es höchstens alle 1,5 s (FIRE.max ist klein) – es frisst sich dann selbst weiter */
function flameBlock(bh){
  if(!bh){ARS.heatKey=-1;return;}
  const t=getB(bh.x,bh.y,bh.z),key=bIdx(bh.x,bh.y,bh.z),burn=!!(BLOCKS[t]&&BLOCKS[t].burn);
  if(ARS.heatKey!==key){ARS.heatKey=key;ARS.heat=0;}
  if((!burn&&t!==B.BARREL)||++ARS.heat<3)return;
  ARS.heatKey=-1;
  if(t===B.BARREL){request('barrel',{x:bh.x,y:bh.y,z:bh.z});return;}
  request('edits',{l:[key,0]});
  if(time>ARS.fireT){ARS.fireT=time+1.5;request('fire',{x:bh.x+.5,y:bh.y,z:bh.z+.5,r:1.7,t:4,m:boomMul()});}
}
REQ.ign=(d,from)=>{
  if(!Array.isArray(d.l))return;
  for(let i=0;i<d.l.length&&i<32;i++){
    const e=enemies.find(q=>q.id===d.l[i]);
    if(e&&!e.dead)igniteEnemy(e,from,3);                            /* Glut-Gegner fangen kein Feuer */
  }
};

/* ---------- Armbrust: Bolzen trifft genau einen Gegner oder bleibt liegen ---------- */
addMod('projHit',(done,p)=>{
  if(done||p.kind!=='xbolt')return done;
  const sp=Math.hypot(p.vx,p.vy,p.vz)||1,dir=[p.vx/sp,p.vy/sp,p.vz/sp],bx=p.x-dir[0]*.7,by=p.y-dir[1]*.7,bz=p.z-dir[2]*.7;
  let best=null,bt=.78;                                             /* getroffenen Gegner wiederfinden: Strahl kurz vor dem Einschlag */
  for(const e of enemies){
    if(e.dead)continue;
    const t=rayEnemy(e,bx,by,bz,dir[0],dir[1],dir[2],PROJ.xbolt.size);
    if(t>=0&&t<bt){bt=t;best=e;}
  }
  const lie={x:r2(p.x-dir[0]*.25),y:r2(p.y-dir[1]*.25),z:r2(p.z-dir[2]*.25)};
  if(!best){request('xb',lie);sfxAt('thud',p.x,p.y,p.z,.7);return true;}
  const D=ENEMY[best.type],inst=inv.weapons.xbow||null,head=!D.nohead&&p.y>best.y+best.hh*.8;
  const blocked=!!D.shield&&!head&&dir[0]*Math.sin(best.yaw)+dir[2]*Math.cos(best.yaw)<-.3;
  const hm=WEAPONS.xbow.head*(1+.12*perk('crit'));
  request('xb',blocked?lie:{id:best.id});                           /* vor dem Treffer: stirbt der Gegner daran, fällt der Bolzen heraus */
  hitEnemy(best,p.dmg*(head?(inst?mod('headMul',hm,inst):hm):1)*(blocked?.15:1),head,dir,p.x,p.y,p.z,inst,blocked);
  G.stats.hits++;showHitmarker(head);
  return true;
});
function dropBolts(x,y,z,n){
  if(loot.reduce((c,l)=>c+(l.b==='bolt'?1:0),0)>=40)return;          /* Obergrenze: Wünsche dürfen die Welt nicht zumüllen */
  spawnLoot([{k:'ammo',b:'bolt',n:clamp(n|0,1,12),vx:0,vy:0,vz:0}],x,y,z);
}
REQ.xb=d=>{
  if(Number.isFinite(d.id)){                                        /* steckt im Gegner: festnageln; fällt beim Tod heraus */
    const e=enemies.find(q=>q.id===d.id);
    if(!e||e.dead)return;
    e.bolts=Math.min(12,(e.bolts|0)+1);ARS.stuck.add(e);
    if(arsSmall(e))e.t2=Math.max(e.t2,1.5);                         /* kein Sprungangriff, solange er festhängt */
    emitEv('pin',{id:e.id,t:ENEMY[e.type].boss?.4:1.5});
  }else if(Number.isFinite(d.x)&&Number.isFinite(d.y)&&Number.isFinite(d.z))dropBolts(clamp(d.x,1,WX-1),clamp(d.y,1,WY),clamp(d.z,1,WZ-1),1);
};
EV.pin=d=>{
  const e=enemies.find(q=>q.id===d.id);
  if(!e||e.dead)return;
  e.pinT=clamp(+d.t||0,0,1.5);e.bolt=1;
  burst(e.x,e.y+e.hh*.55,e.z,[.75,.7,.6],6,3);sfxAt('thud',e.x,e.y+1,e.z,.9);
};
/* Festgenagelt (Bolzen) oder aus dem Tritt (Säge): Gegner kommt kaum vom Fleck */
addMod('enemySpeed',(v,e)=>e.pinT>0?v*(ENEMY[e.type].boss?.6:.04):v);
/* Bolzen als Beute (Art ammo, Zusatz b:'bolt'): nur für die Armbrust, eigenes Modell */
addMod('lootCan',(v,l)=>{
  if(l.b!=='bolt')return v;
  const w=inv.weapons.xbow;
  return !!w&&w.res<wstat(w).resMax;
});
addMod('lootApply',(done,l)=>{
  if(done||l.b!=='bolt')return done;
  const w=inv.weapons.xbow,n=clamp(l.n|0,1,12);
  if(w)w.res=Math.min(wstat(w).resMax,w.res+n);
  popup('+'+n+' Bolzen','ammo');sfx('pickup');
  return true;
});
function drawBolt(bt,x,y,z,yw,pt){
  const cp=Math.cos(pt),fx=cp*Math.sin(yw),fy=-Math.sin(pt),fz=cp*Math.cos(yw);
  boxYP(bt,x,y,z,.035,.035,.62,COL.gunW,yw,pt);
  boxYP(bt,x+fx*.33,y+fy*.33,z+fz*.33,.055,.055,.09,COL.steel,yw,pt);
  boxYP(bt,x-fx*.26,y-fy*.26,z-fz*.26,.10,.012,.11,COL.red,yw,pt);
  boxYP(bt,x-fx*.26,y-fy*.26,z-fz*.26,.012,.10,.11,COL.red,yw,pt);
}
addMod('lootDraw',(done,l)=>{
  if(done||l.b!=='bolt')return done;
  drawBolt(batOpaque,l.x,l.y+.2,l.z,l.id*1.7,.9);                    /* steckt schräg im Boden */
  boxAA(batGlow,l.x,l.y+.7,l.z,.03,1.4,.03,[.2,.16,.06],1);
  return true;
});

/* ---------- Tesla-Kanone: Kette vom Gegner im Fadenkreuz zum jeweils nächsten in Sprungweite ---------- */
function teslaChain(d){
  computeViewBasis();
  const ox=eyeX,oy=eyeY,oz=eyeZ,vd=viewDir,bh=rayVoxel(ox,oy,oz,vd[0],vd[1],vd[2],d.range),list=[];
  let cur=null,bt=bh?bh.t:d.range;
  for(const e of enemies){
    if(e.dead)continue;
    const t=rayEnemy(e,ox,oy,oz,vd[0],vd[1],vd[2],.3);
    if(t>=0&&t<bt){bt=t;cur=e;}
  }
  while(cur&&list.length<d.jumps){
    list.push(cur);
    const cx=cur.x,cy=cur.y+cur.hh*.6,cz=cur.z;
    let best=null,bd=d.jump;
    for(const e of enemies){
      if(e.dead||list.includes(e))continue;
      const dd=Math.hypot(e.x-cx,e.y+e.hh*.6-cy,e.z-cz);
      if(dd<bd&&lineOfSight(cx,cy,cz,e.x,e.y+e.hh*.6,e.z)){bd=dd;best=e;}
    }
    cur=best;
  }
  return {list,end:[ox+vd[0]*bt,oy+vd[1]*bt,oz+vd[2]*bt]};
}
FIRE_KIND.chain=(inst,d,dt)=>{
  if(!firing||W.reloading)return;
  if(inst.mag<=0){
    if(!startReload()){sfx('empty');W.cd=.3;popup('Keine Zellen','warn');}
    return;
  }
  ARS.chgOn=true;ARS.chg+=dt/d.charge;ARS.sfxT-=dt;
  if(ARS.sfxT<=0){ARS.sfxT=.09;sfx('tcharge');}
  if(ARS.chg<1)return;
  /* Entladung. Der Schild des Schildträgers hält den Blitz nicht auf: kein «blocked» wie beim Schuss */
  const st=wstat(inst),c=teslaChain(d),m=arsMuzzle(),pts=[r2(m[0]),r2(m[1]),r2(m[2])];
  let dmg=st.dmg,px=eyeX,pz=eyeZ;
  ARS.chg=0;
  if(!buffOn('ammo'))inst.mag--;
  W.cd=Math.max(.05,d.cd-d.charge);W.recoil=1;kick+=d.kick;addShake(.03,.1);G.stats.shots++;fire('shoot',inst,d);
  for(const e of c.list){
    const y=e.y+e.hh*.6;
    pts.push(r2(e.x),r2(y),r2(e.z));
    hitEnemy(e,dmg*(arsWet(e)?d.wet:1),false,[e.x-px,0,e.z-pz],e.x,y,e.z,inst,false);
    dmg*=d.fade;px=e.x;pz=e.z;
  }
  if(c.list.length){G.stats.hits++;showHitmarker(false);}
  else pts.push(r2(c.end[0]),r2(c.end[1]),r2(c.end[2]));
  arsZap(pts);
  request('zap',{l:pts});
  if(inst.mag<=0)startReload();
};
function arsZap(l){
  ARS.zaps.push({p:l,t:.3,max:.3});
  if(ARS.zaps.length>12)ARS.zaps.shift();
  for(let i=3;i+2<l.length;i+=3){burst(l[i],l[i+1],l[i+2],COL.plasma,7,4,null,{em:1,grav:3});addLight(l[i],l[i+1],l[i+2],[.4,.8,1],8,.2);}
  sfxAt('tzap',l[0],l[1],l[2],1.2);
}
REQ.zap=(d,from)=>{if(arsPts(d.l))emitEv('fx',{k:'zap',l:d.l,by:from});};
FX.zap=d=>{if(d.by!==NET.id&&arsPts(d.l))arsZap(d.l);};                 /* der Schütze hat seinen Blitz schon */
/* Gezackter Blitz zwischen zwei Punkten, flackert mit der Zeit */
function drawZap(x1,y1,z1,x2,y2,z2,k,seed){
  const L=Math.hypot(x2-x1,y2-y1,z2-z1),n=clamp(Math.round(L/1.1),2,9),j=Math.min(.45,L*.09);
  let ax=x1,ay=y1,az=z1;
  for(let s=1;s<=n;s++){
    const f=s/n,o=s<n?j*2:0;
    const bx=lerp(x1,x2,f)+(hash3(s,seed,1,7)-.5)*o,by=lerp(y1,y2,f)+(hash3(s,seed,2,7)-.5)*o,bz=lerp(z1,z2,f)+(hash3(s,seed,3,7)-.5)*o;
    const w=clamp(camDist(ax,ay,az)/7,.25,1);                          /* nah an der Kamera schmaler, sonst deckt der Blitz das Bild zu */
    segBox(batGlow,ax,ay,az,bx,by,bz,(.03+.06*k)*w,[.6*k,.88*k,k],1);
    segBox(batGlow,ax,ay,az,bx,by,bz,.2*k*w,[.07*k,.18*k,.32*k],1);
    ax=bx;ay=by;az=bz;
  }
}

/* ---------- Kettensäge: läuft nur bei gehaltener Taste, ein Brennstoff je zwei Takte ---------- */
FIRE_KIND.saw=(inst,d)=>{
  if(!arsBurn(inst,d,ARS.tick%2===0))return;
  const vd=viewDir,ox=eyeX,oy=eyeY,oz=eyeZ;
  W.recoil=.15+Math.random()*.3;addShake(.004,.03);sfx('saw');
  let best=null,bt=d.range;
  for(const e of enemies){
    if(e.dead)continue;
    const t=rayEnemy(e,ox,oy,oz,vd[0],vd[1],vd[2],.35);
    if(t>=0&&t<bt){bt=t;best=e;}
  }
  const bh=rayVoxel(ox,oy,oz,vd[0],vd[1],vd[2],d.range+.6);
  if(best&&(!bh||bt<bh.t)){
    ARS.carry=0;
    hitEnemy(best,wstat(inst).dmg,false,ARS_STILL,ox+vd[0]*bt,oy+vd[1]*bt,oz+vd[2]*bt,null);     /* wie die Spitzhacke ohne Waffenzusatz */
    if(arsSmall(best))request('stag',{id:best.id});
    showHitmarker(false);addShake(.01,.05);
  }else if(bh)sawBlock(bh,d);
  else ARS.carry=0;
  if(inst.mag<=0)startReload();
};
const sawCuts=t=>PLANT_BLOCKS.has(t)||t===B.PLANK||t===B.CRATE;
/* Pflanzen, Holz und Kisten fünfmal so schnell wie die Spitzhacke; der Überschuss eines Takts zählt für den nächsten Block */
function sawBlock(bh,d){
  const t=getB(bh.x,bh.y,bh.z),bd=BLOCKS[t];
  if(!bd)return;
  const x=eyeX+viewDir[0]*bh.t+bh.nx*.03,y=eyeY+viewDir[1]*bh.t+bh.ny*.03,z=eyeZ+viewDir[2]*bh.t+bh.nz*.03,key=bIdx(bh.x,bh.y,bh.z);
  if(!sawCuts(t)){                                                  /* harte Blöcke bleiben Sache der Spitzhacke */
    burst(x,y,z,[1,.85,.4],3,4,[bh.nx,bh.ny,bh.nz],{em:1});
    arsWarn('Dafür braucht es die Spitzhacke');
    W.mineKey=-1;W.mineP=0;ARS.carry=0;
    return;
  }
  if(W.mineKey!==key){W.mineKey=key;W.mineP=ARS.carry;}
  burst(x,y,z,bd.col,4,3,[bh.nx,bh.ny,bh.nz]);
  W.mineP+=d.cut*d.cd/WEAPONS.pick.cd;ARS.carry=0;
  if(W.mineP<bd.hp)return;
  ARS.carry=Math.min(W.mineP-bd.hp,1);W.mineKey=-1;W.mineP=0;
  harvestBlock(bh.x,bh.y,bh.z,t);
}
REQ.stag=d=>{
  const e=enemies.find(q=>q.id===d.id);
  if(!e||e.dead||!arsSmall(e))return;
  e.cd=Math.max(e.cd,.6);e.t2=Math.max(e.t2,.6);e.pinT=Math.max(e.pinT||0,.25);
};
/* Brennstoff: Flammenwerfer und Kettensäge haben je einen Tank, teilen sich aber die Reserve */
function syncFuel(){
  const a=inv.weapons.flame,b=inv.weapons.saw,f=ARS.fuel;
  if(!a||!b){ARS.fuel=null;return;}
  const ma=wstat(a).resMax,mb=wstat(b).resMax;
  let pool=Math.max(a.res,b.res);                                   /* neu zusammengekommen (Fund, Upgrade, Spielstand) */
  if(f&&f.a===a&&f.b===b){
    const da=a.res-f.ra,db=b.res-f.rb;
    pool=f.pool+Math.min(da,0)+Math.min(db,0)+Math.max(da,db,0);      /* Verbrauch zählt einzeln, Nachschub nur einmal */
  }
  pool=clamp(pool,0,Math.max(ma,mb));
  a.res=Math.min(ma,pool);b.res=Math.min(mb,pool);
  ARS.fuel={a,b,ra:a.res,rb:b.res,pool};
}

/* ---------- Tasten, Zustand, Takt ---------- */
addMod('slotWeapon',(id,n)=>n===0&&inv.cur==='pick'&&has(inv.weapons,'saw')?'saw':id);     /* 1 nochmals: Spitzhacke -> Säge */
addMod('flags',v=>v|(ARS.run>0||ARS.chg>.05?FLAG.FIRE:0));
on('reset',()=>{
  Object.assign(ARS,{run:0,tick:0,chg:0,chgOn:false,sfxT:0,heat:0,heatKey:-1,fireT:0,warnT:0,carry:0,fuel:null,zaps:[],marks:[],markT:0});
  ARS.stuck.clear();
});
on('update',dt=>{
  for(const w of ARS_LOOT)w[1]=G.wave>=w[2]?w[3]:0;
  if(ARS.run>0)ARS.run-=dt;else ARS.carry=0;
  if(!ARS.chgOn)ARS.chg=Math.max(0,ARS.chg-dt*2.5);
  ARS.chgOn=false;
  if(inv.cur==='xbow')W.flash=0;                                    /* die Armbrust hat kein Mündungsfeuer */
  syncFuel();
  for(const e of enemies)if(e.pinT>0){e.pinT-=dt;e.kx=e.kz=0;}
  for(const z of ARS.zaps)z.t-=dt;
  if(ARS.zaps.length&&ARS.zaps[0].t<=0)ARS.zaps=ARS.zaps.filter(z=>z.t>0);
  if(ARS.run>0&&inv.cur==='flame'&&!P.dead&&!P.headWater){
    const m=arsMuzzle();
    flameJet(m[0],m[1],m[2],viewDir[0],viewDir[1],viewDir[2],3);
  }
  /* Mitspieler im Dauerfeuer: Strahl, Sägenlärm, Funken */
  for(const o of NET.players.values()){
    if(!(o.fl&FLAG.FIRE)||o.fl&FLAG.DEAD||!ARS_IDS.includes(o.w))continue;
    const g=remoteMuzzle(o);
    o.arsT=(o.arsT||0)-dt;
    if(o.w==='flame')flameJet(g[0],g[1],g[2],g[3],g[4],g[5],1);
    if(o.arsT>0)continue;
    o.arsT=.12;
    if(o.w==='flame'){sfxAt('flame',g[0],g[1],g[2]);addLight(g[0]+g[3]*2.5,g[1]+g[4]*2.5,g[2]+g[5]*2.5,[1,.55,.15],9,.16);}
    else if(o.w==='saw'){sfxAt('saw',g[0],g[1],g[2]);burst(g[0],g[1],g[2],[1,.85,.4],1,3,null,{em:1});}
    else if(o.w==='tesla')sfxAt('tcharge',g[0],g[1],g[2],.6);
  }
  /* Holo-Visier der Tesla-Kanone: zeigt, wohin der Blitz springen würde */
  ARS.markT-=dt;
  if(inv.cur!=='tesla'||W.zoom<.5||P.dead)ARS.marks=[];
  else if(ARS.markT<=0){ARS.markT=.1;ARS.marks=teslaChain(WEAPONS.tesla).list;}
});
/* Bolzen fallen heraus, sobald ihr Gegner tot ist (nur Host/Solo) */
on('updateAuth',()=>{
  for(const e of ARS.stuck){
    if(!e.dead)continue;
    ARS.stuck.delete(e);
    if(e.y>-5)dropBolts(e.x,e.y+.4,e.z,e.bolts);
  }
});
/* Mündung der Waffe eines Mitspielers samt Blickrichtung (wie drawRemotePlayer die Waffe hält) */
function remoteMuzzle(o){
  const cp=Math.cos(o.pitch),sy=Math.sin(o.yaw),cy=Math.cos(o.yaw),dx=-sy*cp,dy=Math.sin(o.pitch),dz=-cy*cp;
  const f=.35+muzzleZ(WEAPONS[o.w]),h=o.fl&FLAG.CROUCH?.55:1;
  return [o.x+dx*f-cy*.3,o.y+.75*h+.58+dy*f,o.z+dz*f+sy*.3,dx,dy,dz];
}

/* ---------- Zeichnen (Haken draw) ---------- */
on('draw',far=>{
  for(const p of projs){
    if(p.kind!=='xbolt')continue;
    const sp=Math.hypot(p.vx,p.vy,p.vz)||1;
    drawBolt(batOpaque,p.x,p.y,p.z,Math.atan2(p.vx,p.vz),-Math.asin(clamp(p.vy/sp,-1,1)));
  }
  for(const e of enemies){                                            /* Bolzen steckt in der Brust, bis der Gegner fällt */
    if(!e.bolt||e.dead||camDist(e.x,e.y,e.z)>Math.min(far,60))continue;
    const s=Math.sin(e.yaw),c=Math.cos(e.yaw);
    drawBolt(batOpaque,e.x+s*(e.hw+.12),e.y+e.hh*.62,e.z+c*(e.hw+.12),e.yaw+Math.PI+.25,-.15);
  }
  for(const z of ARS.zaps){
    const k=z.t/z.max,p=z.p,seed=Math.floor(time*30);
    for(let i=0;i+5<p.length;i+=3)drawZap(p[i],p[i+1],p[i+2],p[i+3],p[i+4],p[i+5],k,seed+i);
  }
  for(let i=0;i<ARS.marks.length;i++){
    const e=ARS.marks[i],pv=ARS.marks[i-1],y=e.y+e.hh+.35+Math.sin(time*5+i)*.04,k=1-i*.13;
    if(e.dead)continue;
    boxYP(batGlow,e.x,y,e.z,.17,.17,.17,[.15*k,.75*k,k],time*3,.8,1);
    if(pv&&!pv.dead)segBox(batGlow,pv.x,pv.y+pv.hh*.6,pv.z,e.x,e.y+e.hh*.6,e.z,.025,[.04,.16,.24],1);
  }
  const lk=inv.cur==='saw'&&!build.on&&!P.dead?look:null;
  if(lk&&lk.t<=WEAPONS.saw.range+.6&&sawCuts(getB(lk.x,lk.y,lk.z)))outlineBox(batOpaque,lk.x,lk.y,lk.z,1.01,[.05,.05,.06],1);
  /* Ladung an der Mündung: eigene Waffe im Waffenbild, Mitspieler in der Welt */
  if(inv.cur==='tesla'&&ARS.chg>0&&W.zoom<=.85&&!P.dead){
    const m=arsMuzzle(),s=.03+.1*ARS.chg*(.8+.2*Math.sin(time*40)),g=.3+.7*ARS.chg;
    boxAA(batVMGlow,m[0],m[1],m[2],s,s,s,[.3*g,.8*g,g],1);
  }
  for(const o of NET.players.values()){
    if(o.w!=='tesla'||!(o.fl&FLAG.FIRE)||o.fl&FLAG.DEAD)continue;
    const g=remoteMuzzle(o),s=.14+.05*Math.sin(time*40+o.id);
    boxAA(batGlow,g[0],g[1],g[2],s,s,s,[.3,.8,1],1);
  }
});

/* ---------- HUD: Ladebalken der Tesla-Kanone, Plätze der Waffenleiste ---------- */
on('hud',()=>{
  const b=ARS.bar;
  if(!b)return;
  const on=inv.cur==='tesla'&&ARS.chg>0&&!P.dead;
  b.style.opacity=on?'1':'0';
  if(on)setW(b.firstElementChild,ARS.chg*100);
});
window.addEventListener('load',()=>{
  if(!UI.slots||!UI.hud)return;                                     /* initUI lief schon (21-main.js hängt früher am selben Ereignis) */
  const kids=UI.slots.children,saw=kids[WEAPON_ORDER.indexOf('saw')];
  for(const id of ARS_IDS){
    const s=kids[WEAPON_ORDER.indexOf(id)];
    if(!s)continue;
    s.classList.add('ars');                                         /* neue Plätze erscheinen erst mit der Waffe (css/arsenal.css) */
    s.firstElementChild.textContent=String(WEAPONS[id].slot+1);
  }
  if(saw&&kids[0]){kids[0].style.order='-2';saw.style.order='-1';}  /* Säge neben die Spitzhacke: beide liegen auf Taste 1 */
  ARS.bar=el('div');ARS.bar.id='arsCharge';ARS.bar.append(el('i'));
  UI.hud.append(ARS.bar);
});
