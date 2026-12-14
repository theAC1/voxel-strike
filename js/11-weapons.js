'use strict';
/* ---------------- Waffen, Projektile, Explosionen ---------------- */
const adsOf=id=>(has(WEAPONS,id)&&WEAPONS[id].ads)||null;
const FIRE_KIND={};                 /* weitere Feuerarten: kind -> fn(inst,d,dt), aufgerufen, sobald die Waffe bereit ist */
/* Werte einer Waffe inkl. Seltenheit, Zusatz, Verbesserungsstufe, Fähigkeiten und Segen */
function wstat(w){
  const d=WEAPONS[w.id],lvl=w.lvl|0,big=(w.affix==='mag'?1.5:1)*(1+.06*lvl);
  return {dmg:mod('dmgOut',d.dmg*RARITY[w.rar].mul*(1+.10*lvl)*(1+.06*perk('power'))*(buffOn('dmg')?1.5:1),w),
    mag:Math.round(mod('magSize',(d.mag||0)*big,w)),reload:mod('reload',(d.reload||0)*(w.affix==='fast'?.6:1)*(1-.1*perk('hands')),w),
    resMax:d.res===Infinity?Infinity:Math.round((d.res||0)*big)};
}
function newWeapon(id,rar,affix,lvl){
  const w={id,rar:clamp(rar|0,0,3),affix:has(AFFIX,affix)?affix:null,lvl:clamp(lvl|0,0,UPGRADE_COST.length),mag:0,res:0};
  const s=wstat(w),d=WEAPONS[id];
  w.mag=s.mag;w.res=d.kind==='melee'||d.res===Infinity?0:Math.min(s.resMax,s.mag*2);
  return w;
}
function giveStartKit(){
  inv.weapons={pick:newWeapon('pick',0),pistol:newWeapon('pistol',0)};
  inv.cur='pistol';inv.last='pick';inv.throw={frag:2,molotov:1,frost:0};inv.thr='frag';inv.mats={};
  for(const b of BUILD_LIST)inv.mats[b]=0;
  inv.mats[B.PLANK]=24;inv.mats[B.BRICK]=12;inv.mats[B.PAD]=2;
  fire('startKit');
}
function addMat(b,n){inv.mats[b]=Math.min(999,(inv.mats[b]||0)+n);}
function switchWeapon(id){
  if(!has(inv.weapons,id)||P.dead)return;
  build.on=false;
  if(id===inv.cur)return;
  inv.last=inv.cur;inv.cur=id;
  W.switchT=.25*(1-.1*perk('hands'));W.reloading=false;W.mineKey=-1;W.mineP=0;W.zoom=0;W.zlvl=0;
  if(SET.adsToggle||(typeof isTouchActive==='function'&&isTouchActive()))aiming=false;
  sfx('ui');
}
function cycleWeapon(dir){
  const owned=WEAPON_ORDER.filter(id=>inv.weapons[id]);
  const i=owned.indexOf(inv.cur);
  switchWeapon(owned[(i+dir+owned.length)%owned.length]);
}
function startReload(){
  const inst=inv.weapons[inv.cur];
  if(!inst||W.reloading||P.dead)return false;
  const d=WEAPONS[inst.id],st=wstat(inst);
  if(d.kind==='melee'||inst.mag>=st.mag)return false;
  if(d.res!==Infinity&&inst.res<=0)return false;
  W.reloading=true;W.reloadT=W.reloadMax=st.reload;
  if(SET.adsToggle||(typeof isTouchActive==='function'&&isTouchActive()))aiming=false;
  sfx('reload');
  return true;
}
function finishReload(inst){
  const d=WEAPONS[inst.id],need=wstat(inst).mag-inst.mag;
  const take=d.res===Infinity?need:Math.min(need,inst.res);
  inst.mag+=take;
  if(d.res!==Infinity)inst.res-=take;
  W.reloading=false;
}
function updateWeapons(dt){
  W.cd-=dt;W.switchT-=dt;W.grenCd-=dt;
  W.flash=Math.max(0,W.flash-dt);W.recoil=Math.max(0,W.recoil-dt*6);W.swing=Math.max(0,W.swing-dt*3.2);
  W.bloom=Math.max(0,W.bloom-dt*.06);
  const inst=inv.weapons[inv.cur];
  if(!inst||P.dead){W.zoom=0;return;}
  const d=WEAPONS[inst.id],ads=d.ads;
  const want=aiming&&ads&&!W.reloading&&!build.on&&!W.aimThrow&&W.switchT<=0?1:0;
  if(want&&W.zoom<.02)sfx('ads');
  if(!want&&W.zoom<.05)W.zlvl=0;
  W.zoom+=(want-W.zoom)*Math.min(1,dt*(ads&&ads.style==='scope'?10:16));
  if(W.reloading){W.reloadT-=dt;if(W.reloadT<=0)finishReload(inst);}
  fireBufT-=dt;aimBufT-=dt;
  if(build.on||state!=='playing'||W.cd>0||W.switchT>0||W.aimThrow)return;
  if(has(FIRE_KIND,d.kind)){FIRE_KIND[d.kind](inst,d,dt);return;}
  if(d.kind==='melee'){if(firing||(fireEdge&&fireBufT>0)){fireEdge=false;meleeSwing(inst,d);}return;}
  if(W.reloading)return;
  /* Dauerfeuer: Taste halten oder kurzer Tipp (Touchpad) · Einzelfeuer: ein Klick, kurz gepuffert */
  if(d.auto?!(firing||(fireEdge&&fireBufT>0)):!(fireEdge&&(firing||fireBufT>0)))return;
  fireEdge=false;
  if(inst.mag>0)fireWeapon(inst,d);
  else if(!startReload()){sfx('empty');W.cd=.3;popup('Keine Munition','warn');}
}
function spreadDir(s){
  const a=Math.random()*Math.PI*2,r=Math.sqrt(Math.random())*s,x=Math.cos(a)*r,y=Math.sin(a)*r;
  const d=[viewDir[0]+rightV[0]*x+upV[0]*y,viewDir[1]+rightV[1]*x+upV[1]*y,viewDir[2]+rightV[2]*x+upV[2]*y];
  const l=Math.hypot(d[0],d[1],d[2]);
  return [d[0]/l,d[1]/l,d[2]/l];
}
function fireWeapon(inst,d){
  computeViewBasis();
  const st=wstat(inst),hs=Math.hypot(P.vx,P.vz);
  if(!buffOn('ammo'))inst.mag--;
  W.cd=d.cd;W.recoil=1;W.flash=.05;
  kick+=d.kick*(W.zoom>.5?.6:1);kickYaw+=(Math.random()-.5)*d.kick*.6;
  if(d.kick>=.06)fovPunch=Math.max(fovPunch,d.kick*28);
  addShake(d.kick*.25,.08);G.stats.shots++;
  fire('shoot',inst,d);
  sfx(d.sfx);
  addLight(eyeX+viewDir[0]*.8,eyeY+viewDir[1]*.8,eyeZ+viewDir[2]*.8,d.proj==='plasma'?[.3,.9,1]:[1,.8,.45],9,.07);
  /* Patronenhülse seitlich rechts auswerfen (Pistole, Gewehr, Schrotflinte, Sniper) */
  if(d.kind==='hit'&&!d.noShell){
    const sc=inst.id==='shotgun'?[.88,.18,.14]:[.94,.78,.28];
    const m=W.muzzle;
    addParticle(m[0]-viewDir[0]*.16+rightV[0]*.06,m[1]-.02,m[2]-viewDir[2]*.16+rightV[2]*.06,
      P.vx+rightV[0]*rr(1.6,2.8)-viewDir[0]*rr(.2,.7),P.vy+rr(1.2,2.2),P.vz+rightV[2]*rr(1.6,2.8)-viewDir[2]*rr(.2,.7),
      .45,inst.id==='shotgun'?.035:.025,sc,{grav:14});
  }
  let spread=d.spread+W.bloom;
  if(!P.grounded)spread*=1.8;else if(hs>6)spread*=1.4;
  if(P.hh<1.5)spread*=.6;
  if(d.ads)spread=lerp(spread,spread*d.ads.spr,W.zoom);                /* Zielen bündelt die Streuung */
  W.bloom=Math.min(.05,W.bloom+d.bloom);
  if(d.kind==='proj'){
    const dir=spreadDir(spread),sp=PROJ[d.proj].speed;
    launchProj(d.proj,[eyeX+dir[0]*.7+rightV[0]*.14-upV[0]*.1,eyeY+dir[1]*.7-upV[1]*.1,eyeZ+dir[2]*.7+rightV[2]*.14-upV[2]*.1],
      [dir[0]*sp,dir[1]*sp,dir[2]*sp],{dmg:st.dmg*(d.proj==='rocket'?boomMul():1),r:d.radius,bp:d.bp});
  }else{
    const segs=[];let best=0;
    // Alle Projektile einer Salve teilen sich einen Sprengsatz am ersten Einschlag.
    const salvo=d.pellets>1&&inst.affix==='boom'?{exploded:false}:null;
    for(let i=0;i<d.pellets;i++)best=Math.max(best,hitscan(spreadDir(spread),inst,d,st,segs,salvo));
    if(best>0){G.stats.hits++;showHitmarker(best>1);}
    request('shot',{l:segs});
  }
  if(inst.mag<=0)startReload();
}
/* Trefferabfrage für eine Kugel. Rückgabe: 0 = nichts, 1 = Treffer, 2 = Kopftreffer */
function hitscan(dir,inst,d,st,segs,salvo){
  const ox=eyeX,oy=eyeY,oz=eyeZ;
  const bh=rayVoxel(ox,oy,oz,dir[0],dir[1],dir[2],d.range),wallT=bh?bh.t:d.range;
  const hits=[];
  for(const e of enemies){
    if(e.dead)continue;
    const t=rayEnemy(e,ox,oy,oz,dir[0],dir[1],dir[2],.05);
    if(t>=0&&t<wallT)hits.push([t,e]);
  }
  hits.sort((a,b)=>a[0]-b[0]);
  const maxHits=d.pierce||1;
  let end=wallT,res=0;
  for(let i=0;i<hits.length&&i<maxHits;i++){
    const t=hits[i][0],e=hits[i][1],hy=oy+dir[1]*t,D=ENEMY[e.type];
    const head=!D.nohead&&hy>e.y+e.hh*.8;
    const fall=t<=d.fall[0]?1:(t>=d.fall[1]?.5:lerp(1,.5,(t-d.fall[0])/(d.fall[1]-d.fall[0])));
    /* Schildträger: Treffer von vorn prallen ab – Kopf treffen oder von der Seite angreifen */
    const blocked=!!D.shield&&!head&&dir[0]*Math.sin(e.yaw)+dir[2]*Math.cos(e.yaw)<-.3;
    hitEnemy(e,st.dmg*fall*(head?mod('headMul',d.head*(1+.12*perk('crit')),inst):1)*(blocked?.15:1),head,dir,ox+dir[0]*t,hy,oz+dir[2]*t,inst,blocked,salvo);
    res=Math.max(res,head?2:1);
  }
  if(hits.length>=maxHits)end=hits[maxHits-1][0];
  const ex=ox+dir[0]*end,ey=oy+dir[1]*end,ez=oz+dir[2]*end;
  res=Math.max(res,mod('hitscanPvp',0,{ox,oy,oz,dir,inst,d,st,wallT:end}));
  if(end===wallT&&bh)bulletHitBlock(bh,ex,ey,ez,inst,salvo);
  const m=W.zoom>.85&&d.ads&&d.ads.style!=='iron'?[ox+dir[0]*.6-upV[0]*.08,oy+dir[1]*.6-upV[1]*.08,oz+dir[2]*.6-upV[2]*.08]:W.muzzle;
  addTracer(m[0],m[1],m[2],ex,ey,ez,d.pierce?[.6,.9,1]:[1,.9,.5],d.pierce?.06:.03,d.pierce?.25:.07);
  segs.push(r2(m[0]),r2(m[1]),r2(m[2]),r2(ex),r2(ey),r2(ez));
  return res;
}
const BLOOD={walker:[.5,.12,.14],runner:[.6,.1,.1],spitter:[.5,.8,.2],bomber:[1,.5,.1],drone:[.6,.62,.7],brute:[.45,.1,.2],boss:[.7,.15,.5],
  crawler:[.4,.7,.2],shield:[.5,.12,.14],phantom:[.3,.9,.9],shaman:[.4,.8,.3],queen:[.5,.85,.2],warden:[.6,.62,.7]};
function impactBonus(inst,x,y,z,salvo){
  if(inst?.affix!=='boom'||salvo?.exploded)return;
  if(salvo)salvo.exploded=true;
  request('boom',{x:r2(x),y:r2(y),z:r2(z),r:1.9,dmg:22,bp:0,k:'plasma'});
}
function hitEnemy(e,dmg,head,dir,x,y,z,inst,blocked,salvo){
  dmg=Math.max(1,Math.round(mod('hitDmg',dmg,e,{head,inst,blocked})));
  e.flash=.18;
  const shield=crystalShield(e),shown=mod('enemyDmg',dmg,e,NET.id);
  request('hit',{id:e.id,d:dmg,h:head?1:0,x:r2(dir[0]),z:r2(dir[2])});
  if(shield&&!blocked)burst(x,y,z,[.75,.55,1],6,3,null,{em:.9});
  else if(blocked)burst(x,y,z,[1,.85,.4],5,4,null,{em:1});
  else burst(x,y,z,BLOOD[e.type]||BLOOD.walker,head?9:5,2.6);
  dmgNumber(x,y,z,Math.round(shown),head);
  sfx(blocked?'ping':(head?'head':'hit'));
  if(head)G.stats.heads++;
  impactBonus(inst,x,y,z,salvo);
  fire('hit',e,{dmg,head,inst,blocked,x,y,z,dir});
}
function bulletHitBlock(bh,x,y,z,inst,salvo){
  const t=getB(bh.x,bh.y,bh.z),bd=BLOCKS[t];
  if(!bd)return;
  burst(x+bh.nx*.03,y+bh.ny*.03,z+bh.nz*.03,bd.col,6,2.6,[bh.nx,bh.ny,bh.nz]);
  if(t===B.METAL||t===B.ORE)burst(x,y,z,[1,.85,.4],3,4,[bh.nx,bh.ny,bh.nz],{em:1});
  if(t===B.GLASS){request('edits',{l:[bIdx(bh.x,bh.y,bh.z),0]});sfxAt('glass',x,y,z);}
  else if(t===B.BARREL)request('barrel',{x:bh.x,y:bh.y,z:bh.z});
  impactBonus(inst,x,y,z,salvo);
}

/* ---------- Spitzhacke: Nahkampf und Abbau ---------- */
function meleeSwing(inst,d){
  computeViewBasis();
  W.cd=d.cd;W.swing=1;sfx('swing');
  const ox=eyeX,oy=eyeY,oz=eyeZ;
  let best=null,bt=d.range;
  for(const e of enemies){
    if(e.dead)continue;
    const t=rayEnemy(e,ox,oy,oz,viewDir[0],viewDir[1],viewDir[2],.35);
    if(t>=0&&t<bt){bt=t;best=e;}
  }
  const bh=rayVoxel(ox,oy,oz,viewDir[0],viewDir[1],viewDir[2],4.6);
  if(best&&(!bh||bt<bh.t)){
    hitEnemy(best,wstat(inst).dmg,false,viewDir,ox+viewDir[0]*bt,oy+viewDir[1]*bt,oz+viewDir[2]*bt,null);
    G.stats.hits++;showHitmarker(false);addShake(.02);sfx('thud');
  }else if(mod('meleePvp',false,{ox,oy,oz,inst,d,bh})){
    G.stats.hits++;showHitmarker(false);addShake(.02);sfx('thud');
  }else if(bh)mineBlock(bh);
}
function mineBlock(bh){
  const t=getB(bh.x,bh.y,bh.z),bd=BLOCKS[t];
  if(!bd)return;
  const key=bIdx(bh.x,bh.y,bh.z);
  if(W.mineKey!==key){W.mineKey=key;W.mineP=0;}
  burst(eyeX+viewDir[0]*bh.t+bh.nx*.03,eyeY+viewDir[1]*bh.t+bh.ny*.03,eyeZ+viewDir[2]*bh.t+bh.nz*.03,bd.col,5,2.2,[bh.nx,bh.ny,bh.nz]);
  sfx('thud',.7);addShake(.012);
  if(bd.hp===Infinity)return;
  W.mineP+=mod('mineSpeed',1);
  if(W.mineP>=bd.hp){W.mineKey=-1;W.mineP=0;harvestBlock(bh.x,bh.y,bh.z,t);}
}
function harvestBlock(x,y,z,t){
  if(t===B.CRATE){fire('crateOpen',x,y,z);request('open',{x,y,z});return;}
  if(mod('harvest',false,bIdx(x,y,z),t))return;                   /* ein Modul baut diesen Block selbst ab (Geräte) */
  request('edits',{l:[bIdx(x,y,z),0]});
  const give=BLOCKS[t].give;
  if(give){addMat(give[0],give[1]);popup('+'+give[1]+' '+MAT_NAMES[give[0]],'mat');}
  if(BLOCKS[t].shards)addShards(BLOCKS[t].shards);
  G.stats.mined++;
  sfx(t===B.GLASS?'glass':'breakB');
  fire('harvest',[x,y,z],t);
}
/* ---------- Wurfgegenstände: G halten = Flugbahn anzeigen, loslassen = werfen ---------- */
function throwStart(){
  if(P.dead||state!=='playing'||W.grenCd>0||build.on)return;
  if(!(inv.throw[inv.thr]>0)){
    const k=THROW_ORDER.find(q=>inv.throw[q]>0);
    if(!k){popup('Keine Wurfgegenstände','warn');sfx('empty');return;}
    inv.thr=k;
  }
  W.aimThrow=true;
  if(SET.adsToggle||(typeof isTouchActive==='function'&&isTouchActive()))aiming=false;
}
function throwPath(){
  computeViewBasis();
  const D=PROJ[THROW[inv.thr].proj];
  return {D,pos:[eyeX+viewDir[0]*.5,eyeY+viewDir[1]*.5-.1,eyeZ+viewDir[2]*.5],
    vel:[viewDir[0]*D.speed+P.vx*.5,viewDir[1]*D.speed+4+P.vy*.3,viewDir[2]*D.speed+P.vz*.5]};
}
function throwRelease(){
  if(!W.aimThrow)return;
  W.aimThrow=false;
  if(P.dead||state!=='playing'||!(inv.throw[inv.thr]>0))return;
  const t=throwPath(),D=t.D;
  inv.throw[inv.thr]--;W.grenCd=.6;W.swing=1;
  launchProj(THROW[inv.thr].proj,t.pos,t.vel,{dmg:D.dmg*boomMul(),r:D.r,bp:D.bp});
  sfx('throw');
  fire('thrown',inv.thr,t.pos,t.vel);
}
function cycleThrow(){
  const i=THROW_ORDER.indexOf(inv.thr);
  for(let k=1;k<=THROW_ORDER.length;k++){
    const id=THROW_ORDER[(i+k)%THROW_ORDER.length];
    if(inv.throw[id]>0||k===THROW_ORDER.length){selectThrow(id);return;}
  }
}
/* Vorschau der Flugbahn als Punktkette (bis zum ersten Aufprall) */
function drawThrowArc(){
  if(!W.aimThrow||P.dead)return;
  const t=throwPath(),p=t.pos.slice(),v=t.vel.slice(),h=.045,c=inv.thr==='molotov'?[1,.5,.12]:(inv.thr==='frost'?[.4,.8,1]:[.5,1,.4]);
  for(let i=0;i<70;i++){
    v[1]-=t.D.grav*h;
    const sp=Math.hypot(v[0],v[1],v[2]),hit=rayVoxel(p[0],p[1],p[2],v[0]/sp,v[1]/sp,v[2]/sp,sp*h);
    if(hit){
      const x=p[0]+v[0]/sp*hit.t,y=p[1]+v[1]/sp*hit.t,z=p[2]+v[2]/sp*hit.t;
      boxAA(batGlow,x+hit.nx*.03,y+hit.ny*.03,z+hit.nz*.03,hit.nx?.04:.5,hit.ny?.04:.5,hit.nz?.04:.5,[c[0]*.6,c[1]*.6,c[2]*.6],1);
      return;
    }
    p[0]+=v[0]*h;p[1]+=v[1]*h;p[2]+=v[2]*h;
    if(i%2===1)boxAA(batGlow,p[0],p[1],p[2],.05,.05,.05,[c[0]*.7,c[1]*.7,c[2]*.7],1);
  }
}

/* ---------- Projektile ----------
   auth = dieses Gerät entscheidet über den Einschlag (eigene Schüsse; Gegnerprojektile beim Host) */
function addProj(kind,x,y,z,vx,vy,vz,o){
  if(!has(PROJ,kind))return null;
  const D=PROJ[kind];
  const p={id:nextProjId++,kind,x,y,z,vx,vy,vz,life:D.life,auth:!!o.auth,team:o.team||'p',
    dmg:o.dmg!==undefined?o.dmg:(D.dmg||0),r:o.r!==undefined?o.r:(D.r||0),bp:o.bp!==undefined?o.bp:(D.bp||0),st:o.st||'',bounces:0,rest:false,dead:false};
  projs.push(p);
  return p;
}
function launchProj(kind,pos,vel,o){
  addProj(kind,pos[0],pos[1],pos[2],vel[0],vel[1],vel[2],mod('projOpts',Object.assign({auth:true,team:'p'},o),kind));
  request('proj',{k:kind,p:pos.map(r2),v:vel.map(r2)});
}
function enemyProj(kind,pos,vel,dmg,st){
  vel=mod('enemyAim',vel,kind);
  addProj(kind,pos[0],pos[1],pos[2],vel[0],vel[1],vel[2],{auth:true,team:'e',dmg,st});
  emitEv('proj',{k:kind,p:pos.map(r2),v:vel.map(r2),by:0});
}
function updateProjs(dt){
  for(const p of projs){
    const D=PROJ[p.kind];
    p.life-=dt;
    if(!p.rest)stepProj(p,D,dt);
    if(!p.dead&&p.life<=0){if(D.fuse)projImpact(p);p.dead=true;}
    if(!p.dead&&D.trail&&Math.random()<.8){
      if(D.trail==='smoke')addParticle(p.x,p.y,p.z,rr(-.4,.4),rr(.2,1),rr(-.4,.4),.7,.16,[.5,.5,.5],{grav:-1,grow:.5});
      else addParticle(p.x,p.y,p.z,rr(-.6,.6),rr(-.6,.6),rr(-.6,.6),.25,.06,D.col,{em:1,grav:0});
    }
  }
  projs=projs.filter(p=>!p.dead);
}
function stepProj(p,D,dt){
  fire('projStep',p,D,dt);
  p.vy-=D.grav*dt;
  if(p.kind==='supply'&&p.vy<-9)p.vy=-9;
  const sp=Math.hypot(p.vx,p.vy,p.vz)||1e-6,dist=sp*dt,dx=p.vx/sp,dy=p.vy/sp,dz=p.vz/sp;
  const h=rayVoxel(p.x,p.y,p.z,dx,dy,dz,dist);
  let t=h?h.t:dist,direct=false;
  if(p.auth&&p.team==='p'){
    for(const e of enemies){
      if(e.dead)continue;
      const te=rayEnemy(e,p.x,p.y,p.z,dx,dy,dz,D.size);
      if(te>=0&&te<=t){t=te;direct=true;}
    }
  }else if(p.auth&&p.kind!=='supply'){
    for(const q of allTargets()){
      if(q.dead)continue;
      const tq=rayBox(p.x,p.y,p.z,dx,dy,dz,q.x-.35,q.y,q.z-.35,q.x+.35,q.y+q.hh,q.z+.35);
      if(tq>=0&&tq<=t){t=tq;direct=true;}
    }
  }
  if(h&&!direct&&D.bounce){
    p.x+=dx*Math.max(0,t-.03);p.y+=dy*Math.max(0,t-.03);p.z+=dz*Math.max(0,t-.03);
    p.vx*=h.nx?-.45:.72;p.vy*=h.ny?-.4:.72;p.vz*=h.nz?-.45:.72;
    p.bounces++;
    if(p.bounces>=6||Math.hypot(p.vx,p.vy,p.vz)<1.6){p.rest=true;p.vx=p.vy=p.vz=0;}
    else sfxAt('thud',p.x,p.y,p.z,.4);
  }else if(h||direct){
    p.x+=dx*t;p.y+=dy*t;p.z+=dz*t;
    projImpact(p);p.dead=true;
  }else{p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;}
  if(p.y<-10)p.dead=true;
}
function projImpact(p){
  if(!p.auth)return;
  if(mod('projHit',false,p))return;
  if(p.kind==='supply'){
    spawnLoot(mod('supplyLoot',rollLoot('supply',p.x,p.z),p),p.x,p.y+.6,p.z);
    emitEv('boom',{x:r2(p.x),y:r2(p.y),z:r2(p.z),r:2,dmg:0,by:-1,k:'supply'});
    return;
  }
  const d={x:r2(p.x),y:r2(p.y),z:r2(p.z),r:p.r,dmg:Math.round(p.dmg),bp:p.bp,k:''};
  if(p.team==='p'){
    if(p.kind==='molotov'){d.k='molotov';d.r=2;request('fire',{x:d.x,y:d.y,z:d.z,r:p.r,t:7,m:boomMul()});}
    else d.k=p.kind==='plasma'?'plasma':(p.kind==='frost'?'frost':'');
    request('boom',d);
  }else{
    d.k=p.kind==='spit'?'acid':(p.kind==='bolt'?'bolt':(p.kind==='ember'?'ember':''));
    if(p.st)d.st=p.st;
    doBoom(d,0);
    if(p.kind==='ember')spawnFire(p.x,p.y,p.z,2.2,4.5,0,1);
  }
}

/* ---------- Explosion (nur Authority): Gegnerschaden, Blockzerstörung, Kettenreaktionen ---------- */
function doBoom(d,by){
  const x=+d.x,y=+d.y,z=+d.z;
  if(!isFinite(x+y+z))return;
  const r=clamp(+d.r||0,0,8),dmg=clamp(+d.dmg||0,0,400),bp=clamp(+d.bp||0,0,1),k=typeof d.k==='string'?d.k:'';
  if(k==='frost'&&by!==0){                                          /* Frostgranate: Gegner im Umkreis erstarren */
    for(const e of enemies){
      if(e.dead||(VARIANTS[e.v]&&VARIANTS[e.v].immune==='frost'))continue;
      if(Math.hypot(e.x-x,e.y+e.hh/2-y,e.z-z)-e.hw<r)e.slowT=Math.max(e.slowT||0,ENEMY[e.type].boss?3:6);
    }
  }
  if(dmg>0&&(by!==0||k==='barrel')){
    for(const e of enemies){
      if(e.dead)continue;
      const dd=Math.hypot(e.x-x,e.y+e.hh/2-y,e.z-z)-e.hw;
      if(dd<r)damageEnemy(e,dmg*(1-clamp(dd/r,0,1)*.75),false,e.x-x,e.z-z,by,1.6);
    }
  }
  if(bp>0){
    const R=r*bp,out=[];
    for(let by2=Math.floor(y-R);by2<=y+R;by2++)for(let bz=Math.floor(z-R);bz<=z+R;bz++)for(let bx=Math.floor(x-R);bx<=x+R;bx++){
      const t=getB(bx,by2,bz);
      if(!t||FIXED_BLOCKS.has(t)||!inWorld(bx,by2,bz))continue;
      const dd=Math.hypot(bx+.5-x,by2+.5-y,bz+.5-z);
      if(dd>R||(t===B.METAL&&dd>R*.5)||(dd>R*.7&&Math.random()<.4))continue;
      if(t===B.BARREL){const cx=bx,cy=by2,cz=bz;timers.push({t:.1+Math.random()*.2,fn:()=>explodeBarrel(cx,cy,cz,by)});}
      else if(t===B.CRATE)openCrate(bx,by2,bz);
      else out.push(bIdx(bx,by2,bz),0);
    }
    if(out.length)emitEv('edits',{l:out});
  }
  fire('boomAuth',{x,y,z,r,dmg,by,k});
  emitEv('boom',{x,y,z,r,dmg,by,k,st:typeof d.st==='string'?d.st:''});
}
function explodeBarrel(x,y,z,by){
  if(getB(x,y,z)!==B.BARREL)return;
  emitEv('edits',{l:[bIdx(x,y,z),0]});
  doBoom({x:x+.5,y:y+.5,z:z+.5,r:5,dmg:150,bp:.75,k:'barrel'},by);
}
/* Explosion kommt bei jedem Spieler an: Effekt + eigener Schaden/Rückstoss */
function onBoom(d){
  explosionFx(d.x,d.y,d.z,d.r,d.k);
  fire('boom',d);
  if(d.by===-1||!(d.dmg>0)||P.dead)return;
  const dx=P.x-d.x,dy=P.y+.9-d.y,dz=P.z-d.z,dist=Math.hypot(dx,dy,dz),reach=d.r+.5;
  if(dist>=reach)return;
  const hostile=d.by===0||d.k==='barrel'||(rule('pvp')&&d.by>0&&d.by!==NET.id),mine=d.by===NET.id;
  if(!hostile&&!mine)return;
  // Der minimale Aufwärtsanteil von 0.4 darf nahe am Zentrum den Impuls nicht vervielfachen.
  const f=1-clamp(dist/reach,0,1),kb=(hostile?9:17)*f/Math.max(dist,.4);
  P.vx+=dx*kb;P.vy+=Math.max(dy,.4)*kb+3*f;P.vz+=dz*kb;P.grounded=false;      /* Raketensprung */
  damagePlayer(mod('boomDmgIn',Math.min(70,d.dmg*f*(hostile?1:.3)),d,hostile),d.x,d.z,!hostile);
  if(hostile&&d.st)applyStatus(d.st);
  else if(d.k==='ember')applyStatus('burn',2);
}

/* ---------- Feuerflächen (Molotow, Glut-Gegner, Feuerbälle) ----------
   by = Verursacher (0 = Gegner). Gegnerschaden und Abbrennen von Blöcken rechnet die Authority,
   der eigene Schaden wird bei jedem Spieler lokal berechnet (10-player.js) */
function spawnFire(x,y,z,r,t,by,m){
  if(!isFinite(+x+ +y+ +z))return;
  emitEv('fire',{x:r2(+x),y:r2(+y),z:r2(+z),r:clamp(+r||0,.5,4.5),t:clamp(mod('fireT',+t||0),.5,9),by:by|0,m:clamp(+m||1,1,1.6)});
}
function onFire(d){
  if(!Number.isFinite(d.x+d.y+d.z+d.r+d.t))return;
  if(fires.length>=FIRE.max)fires.shift();
  const f={x:d.x,y:d.y,z:d.z,r:d.r,t:d.t,max:d.t,by:d.by|0,m:+d.m||1,tick:0,spots:[]};
  for(let i=0;i<14;i++){                                            /* Flammenpunkte auf dem Boden verteilen */
    const a=i*2.4,rad=d.r*Math.sqrt((i+.5)/14)*.92,sx=d.x+Math.cos(a)*rad,sz=d.z+Math.sin(a)*rad,bx=Math.floor(sx),bz=Math.floor(sz);
    for(let yy=Math.floor(d.y+1.5);yy>=d.y-3;yy--)if(solid(bx,yy,bz)&&!solid(bx,yy+1,bz)){f.spots.push([sx,yy+1,sz]);break;}
  }
  if(!f.spots.length)f.spots.push([d.x,d.y,d.z]);
  fires.push(f);
  addLight(d.x,d.y+.6,d.z,[1,.55,.15],d.r*4,.4);
}
function igniteEnemy(e,by,dur){
  if(VARIANTS[e.v]&&VARIANTS[e.v].immune==='fire')return false;
  e.burnT=Math.max(e.burnT||0,dur);e.burnBy=by;
  return true;
}
function updateFires(dt){
  const auth=isAuth();
  for(const f of fires){
    f.t-=dt;f.tick-=dt;
    if(camDist(f.x,f.y,f.z)<70){
      for(let i=f.t>1?2:1;i>0;i--){
        const s=pickRandom(f.spots);
        addParticle(s[0]+rr(-.35,.35),s[1]+.1,s[2]+rr(-.35,.35),rr(-.3,.3),rr(1.4,3.2),rr(-.3,.3),.3+Math.random()*.4,.15+Math.random()*.15,
          Math.random()<.5?[1,.78,.22]:[1,.38,.08],{em:1,grav:-2});
      }
      if(Math.random()<dt*3)smokePuff(f.x+rr(-1,1),f.y+1.4,f.z+rr(-1,1),1,.7);
      if(Math.random()<dt*2.2)sfxAt('fire',f.x,f.y,f.z,.7);
    }
    if(!auth||f.tick>0)continue;
    f.tick=FIRE.tick;
    if(f.by!==0)for(const e of enemies){
      if(e.dead||Math.hypot(e.x-f.x,e.z-f.z)>f.r+e.hw||e.y>f.y+2.4||e.y+e.hh<f.y-1)continue;
      if(igniteEnemy(e,f.by,3))damageEnemy(e,FIRE.dps*FIRE.tick*f.m,false,0,0,f.by,0);
    }
    for(let i=0;i<2;i++){                                            /* brennbare Blöcke im Umkreis fressen */
      const a=Math.random()*6.283,rad=Math.random()*f.r;
      const bx=Math.floor(f.x+Math.cos(a)*rad),by2=Math.floor(f.y+rr(-1,2.6)),bz=Math.floor(f.z+Math.sin(a)*rad),t=getB(bx,by2,bz);
      if(t===B.BARREL)explodeBarrel(bx,by2,bz,f.by);
      else if(t&&BLOCKS[t]&&BLOCKS[t].burn&&inWorld(bx,by2,bz))emitEv('edits',{l:[bIdx(bx,by2,bz),0]});
    }
  }
  fires=fires.filter(f=>f.t>0);
}

/* ---------- Geschütze (Baublock): zielen überall, schiessen nur bei der Authority ---------- */
function updateTurrets(dt){
  if(!turrets.size)return;
  const auth=isAuth();
  for(const [idx,t] of turrets){
    t.cd-=dt;t.flash=Math.max(0,(t.flash||0)-dt);
    const oy=t.y+.75,fire=auth&&t.cd<=0;
    let best=null,bd=TURRET.range;
    for(const e of enemies){
      if(e.dead)continue;
      const d=Math.hypot(e.x-t.x,e.y+e.hh*.6-oy,e.z-t.z);
      if(d<bd&&(!fire||lineOfSight(t.x,oy,t.z,e.x,e.y+e.hh*.6,e.z))){bd=d;best=e;}
    }
    if(fire)t.cd=TURRET.cd;
    if(!best)continue;
    const dx=best.x-t.x,dy=best.y+best.hh*.6-oy,dz=best.z-t.z;
    t.yaw=Math.atan2(dx,dz);t.pitch=Math.atan2(dy,Math.hypot(dx,dz));
    if(!fire)continue;
    emitEv('shot',{l:[r2(t.x+dx/bd*.5),r2(oy+dy/bd*.5),r2(t.z+dz/bd*.5),r2(best.x),r2(best.y+best.hh*.6),r2(best.z)],by:-1,ti:idx});
    damageEnemy(best,TURRET.dmg,false,dx,dz,-1,.3);
  }
}

