'use strict';
/* ---------------- Spieler: Bewegung, Kamera, Schaden ----------------
   Sprint · Ducken · Slide · Doppelsprung · Wandsprung · Hochziehen · Dash · Greifhaken · Schwimmen */
function computeViewBasis(alpha){
  const a=alpha===undefined?1:alpha;
  const ep=pitch+kick,ya=yaw+kickYaw,cp=Math.cos(ep),sp=Math.sin(ep),sy=Math.sin(ya),cy=Math.cos(ya);
  viewDir[0]=-sy*cp;viewDir[1]=sp;viewDir[2]=-cy*cp;
  rightV[0]=cy;rightV[1]=0;rightV[2]=-sy;
  upV[0]=sy*sp;upV[1]=cp;upV[2]=cy*sp;
  const jumpDist=(P.x-P.px)*(P.x-P.px)+(P.y-P.py)*(P.y-P.py)+(P.z-P.pz)*(P.z-P.pz);
  const useA=a<1&&jumpDist<16?a:1;
  eyeX=P.px+(P.x-P.px)*useA;
  eyeZ=P.pz+(P.z-P.pz)*useA;
  eyeY=P.py+(P.y-P.py)*useA+(P.peye+(P.eye-P.peye)*useA)+(SET.steady?0:bobU-landDip);
  if(!SET.steady&&shake>.001){eyeX+=(Math.random()*2-1)*shake;eyeY+=(Math.random()*2-1)*shake;eyeZ+=(Math.random()*2-1)*shake;}
}
function resetPlayer(x,y,z){
  Object.assign(P,{x,y,z,px:x,py:y,pz:z,peye:1.62,vx:0,vy:0,vz:0,hh:1.8,eye:1.62,grounded:false,hp:100,armor:0,dead:false,respawnT:0,
    crouchHeld:false,sliding:false,slideT:0,slideCd:0,airJumps:1,coyote:0,jumpBuf:0,wallT:0,dashT:0,dashCd:0,
    wantDash:false,mantleT:0,inWater:false,headWater:false,lastHitT:-99,sprinting:false,spawnX:x,spawnY:y,spawnZ:z,
    burnT:0,slowT:0,poisonT:0,dotT:0,prickT:0,onIce:false,onMud:false,onLava:false});
  Object.assign(P.grapple,{on:false,t:0,cd:0});
}
/* Quake-artige Beschleunigung: nur bis zur Wunschgeschwindigkeit in Wunschrichtung */
function playerAccel(wx,wz,wishSp,accel,dt){
  const add=wishSp-(P.vx*wx+P.vz*wz);
  if(add<=0)return;
  const a=Math.min(accel*wishSp*dt,add);
  P.vx+=wx*a;P.vz+=wz*a;
}
function updatePlayer(dt){
  P.px=P.x;P.py=P.y;P.pz=P.z;P.peye=P.eye;
  P.dashCd-=dt;P.slideCd-=dt;P.jumpBuf-=dt;P.grapple.cd-=dt;P.coyote-=dt;P.wallT-=dt;P.mantleT-=dt;
  if(P.dead){updateDead(dt);updateCamera(dt,0);return;}
  if(overlaps(P.x,P.y,P.z,P.hw,P.hh))P.y+=.25;                    /* aus Blöcken befreien */
  const inp=state==='playing';
  if(inp&&typeof updateKeyLook==='function')updateKeyLook(dt);
  let mf=inp?(keys.KeyW?1:0)-(keys.KeyS?1:0):0,mr=inp?(keys.KeyD?1:0)-(keys.KeyA?1:0):0;
  if(inp&&(touchIn.f||touchIn.r)){mf=clamp(mf+touchIn.f,-1,1);mr=clamp(mr+touchIn.r,-1,1);}
  const sy=Math.sin(yaw),cy=Math.cos(yaw);
  let wx=-sy*mf+cy*mr,wz=-cy*mf-sy*mr;
  const wl=Math.hypot(wx,wz),wmag=Math.min(1,wl);
  if(wl>0){wx/=wl;wz/=wl;}
  P.inWater=getB(Math.floor(P.x),Math.floor(P.y+.7),Math.floor(P.z))===B.WATER;
  P.headWater=getB(Math.floor(P.x),Math.floor(P.y+P.eye),Math.floor(P.z))===B.WATER;
  const crouch=inp&&!!keys.KeyC;
  updateStance(crouch,dt);
  const low=P.hh<1.5;
  P.sprinting=inp&&((keys.ShiftLeft||keys.ShiftRight)||touchIn.sprint)&&mf>.25&&!low&&!P.inWater&&W.zoom<.3&&!W.aimThrow;
  if(P.wantDash){P.wantDash=false;if(inp)tryDash(wx,wz);}
  handleJump(wx,wz,wl);
  if(P.dashT>0){
    P.dashT-=dt;P.vx=P.dashX*20;P.vz=P.dashZ*20;P.vy=0;
    if(P.dashT<=0){P.vx=P.dashX*9.5;P.vz=P.dashZ*9.5;}
    if(Math.random()<.7)addParticle(P.x,P.y+.9,P.z,rr(-1,1),rr(-1,1),rr(-1,1),.3,.08,[.6,.9,1],{em:1,grav:0});
  }else if(!mod('airMove',false,dt,inp)){                           /* airMove: ein Modul fliegt selbst (Gleiter) und meldet true */
    moveHorizontal(wx,wz,low,dt,wmag);
    updateGrapple(dt,inp);
    if(P.inWater){
      P.vy=(P.vy-7*dt)*Math.max(0,1-2.6*dt);
      const k=Math.max(0,1-1.5*dt);P.vx*=k;P.vz*=k;
      if(inp&&keys.Space)P.vy=Math.min(P.vy+26*dt,3.8);
      if(crouch)P.vy-=10*dt;
    }else{
      P.vy-=gravNow()*dt;
      if(P.wallT>0&&!P.grounded&&wl>0&&P.vy<-3.2)P.vy=-3.2;      /* an der Wand herabgleiten */
    }
    if(P.vy<-46)P.vy=-46;
  }
  const pvy=P.vy,res=moveEntity(P,dt);
  P.x=clamp(P.x,.35,WX-.35);P.z=clamp(P.z,.35,WZ-.35);
  postMove(res,pvy,mf,inp);
  const rg=perk('regen'),cap=Math.min(maxHp(),mod('regenCap',rule('regenBase')+10*rg));
  if(time-P.lastHitT>7-rg*.8&&P.hp<cap)P.hp=Math.min(cap,P.hp+(5+1.5*rg)*dt);
  updateStatus(dt);
  updateCamera(dt,mr);
}
function updateStance(crouch,dt){
  const hs=Math.hypot(P.vx,P.vz);
  if(crouch&&!P.crouchHeld&&P.grounded&&hs>5.8&&!P.sliding&&P.slideCd<=0&&!P.inWater){
    P.sliding=true;P.slideT=.95;
    const b=Math.max(hs,11)/hs;P.vx*=b;P.vz*=b;
    sfx('slide');
  }
  P.crouchHeld=crouch;
  if(P.sliding){
    P.slideT-=dt;
    if(!crouch||P.slideT<=0||hs<3||P.inWater){P.sliding=false;P.slideCd=.3;}
    else if(Math.random()<.5)addParticle(P.x,P.y+.05,P.z,rr(-1,1),rr(.5,1.5),rr(-1,1),.3,.07,[.8,.78,.7],{grav:4});
  }
  const want=(crouch||P.sliding)?1.15:1.8;
  if(want<P.hh)P.hh=want;
  else if(want>P.hh&&!overlaps(P.x,P.y,P.z,P.hw,want))P.hh=want;
}
function handleJump(wx,wz,wl){
  if(P.jumpBuf<=0||P.inWater)return;
  if(P.coyote>0){
    P.vy=8.8;P.coyote=0;P.grounded=false;P.jumpBuf=0;
    if(P.sliding){P.sliding=false;P.slideCd=.25;}
    sfx('jump');
  }else if(P.wallT>0){
    P.vy=8.6;P.vx=P.vx*.5+P.wallNx*7;P.vz=P.vz*.5+P.wallNz*7;
    P.wallT=0;P.jumpBuf=0;P.airJumps=mod('airJumps',1);
    burst(P.x-P.wallNx*.3,P.y+.3,P.z-P.wallNz*.3,[.85,.85,.85],6,2,null,{grav:4});
    sfx('jump');
  }else if(P.airJumps>0){
    P.airJumps--;P.vy=8.4;P.jumpBuf=0;
    if(wl>0){const sp=Math.max(Math.hypot(P.vx,P.vz),6);P.vx=lerp(P.vx,wx*sp,.7);P.vz=lerp(P.vz,wz*sp,.7);}
    burst(P.x,P.y,P.z,[.7,.9,1],10,2.2,[0,-1,0],{em:1,grav:2});
    sfx('djump');
  }
}
function moveHorizontal(wx,wz,low,dt,wmag){
  const hs=Math.hypot(P.vx,P.vz);
  let maxSp=(P.inWater?3.6:(low?2.7:(P.sprinting?7.6:5.2)))*(1+.04*perk('speed'))*(buffOn('haste')?1.25:1);
  if(W.zoom>.5)maxSp*=adsOf(inv.cur).style==='scope'?.5:.75;
  if(P.onMud&&P.grounded)maxSp*=.55;
  if(P.slowT>0)maxSp*=.6;
  maxSp=mod('moveSpeed',maxSp)*(wmag===undefined?1:wmag);
  const ice=P.onIce&&P.grounded;
  if(P.sliding){
    if(hs>0){const k=Math.max(0,hs-3.2*dt)/hs;P.vx*=k;P.vz*=k;}
    playerAccel(wx,wz,hs,1.8,dt);
  }else if(P.grounded){
    if(hs>0){const k=Math.max(0,hs-Math.max(hs,4.0)*(ice?.9:11.5)*dt)/hs;P.vx*=k;P.vz*=k;}
    playerAccel(wx,wz,maxSp,ice?2.4:16.5,dt);                         /* knackige Reaktion beim Anlaufen & Strafen; Eis bleibt glatt */
  }else{
    playerAccel(wx,wz,maxSp,P.inWater?5.5:(P.mantleT>0?13:4.2),dt);   /* flüssige Luftkontrolle & Hochziehen */
    const cap=P.grapple.on?26:18,s=Math.hypot(P.vx,P.vz);
    if(s>cap){P.vx*=cap/s;P.vz*=cap/s;}
  }
}
function postMove(res,pvy,mf,inp){
  const ub=res.grounded?getB(Math.floor(P.x),Math.floor(P.y-.5),Math.floor(P.z)):0,ufx=ub&&BLOCKS[ub]?BLOCKS[ub].fx:null;
  if(res.grounded&&!P.grounded){
    if(pvy<-8){landDip=Math.min(.35,-pvy*.014);sfx('land',clamp(-pvy/20,.2,1));}
    if(pvy<-22&&!P.inWater&&ufx!=='bounce')damagePlayer((-pvy-22)*4.5,P.x,P.z,true);
    fire('land',pvy);
  }
  P.grounded=res.grounded;
  P.onIce=ufx==='slip';P.onMud=ufx==='slow';P.onLava=ufx==='burn';
  if(P.grounded){
    P.airJumps=mod('airJumps',1);P.coyote=.14;
    if(ub===B.PAD){
      P.vy=19.5;P.grounded=false;P.coyote=0;fovPunch=10;
      burst(P.x,P.y,P.z,COL.plasma,14,4,[0,1,0],{em:1,grav:4});sfx('pad');
    }else if(ufx==='bounce'&&pvy<-5&&!P.crouchHeld){                 /* Pilzhut federt (Ducken = stehen bleiben) */
      P.vy=mod('bounce',clamp(-pvy*.85,8,17));P.grounded=false;P.coyote=0;
      burst(P.x,P.y,P.z,BLOCKS[B.CAP].col,8,3,[0,1,0],{grav:6});sfx('pad',.6);
    }
    if(ufx==='prick')prick();
  }
  if(res.bx||res.bz){
    const t=getB(Math.floor(P.x+res.bx*(P.hw+.3)),Math.floor(P.y+.6),Math.floor(P.z+res.bz*(P.hw+.3)));
    if(t&&BLOCKS[t]&&BLOCKS[t].fx==='prick')prick();
  }
  if(!P.grounded&&(res.bx||res.bz)){
    const l=Math.hypot(res.bx,res.bz);
    P.wallT=.22;P.wallNx=-res.bx/l;P.wallNz=-res.bz/l;
    if(inp&&(mf>.1||Math.abs(P.vx)+Math.abs(P.vz)>2.5))tryMantle(res);
  }
}
/* Kante bis zwei Blöcke Höhe: automatisch hochziehen */
function tryMantle(res){
  if(P.vy>7||P.vy<-14)return;
  const cx=Math.floor(P.x+res.bx*(P.hw+.35)),cz=Math.floor(P.z+res.bz*(P.hw+.35)),fy=Math.floor(P.y+.05);
  for(let h=0;h<=2;h++){
    const by=fy+h;
    if(solid(cx,by,cz)&&!solid(cx,by+1,cz)&&!solid(cx,by+2,cz)){
      const need=by+1-P.y;
      if(need>.25&&need<=2.3){const v=Math.sqrt(2*gravNow()*(need+.3));if(P.vy<v)P.vy=v;P.mantleT=.45;}
      return;
    }
  }
}
function tryDash(wx,wz){
  if(P.dashCd>0)return;
  let dx=wx,dz=wz;
  if(!dx&&!dz){dx=-Math.sin(yaw);dz=-Math.cos(yaw);}
  P.dashX=dx;P.dashZ=dz;P.dashT=.15;P.dashCd=mod('dashUse',dashCdMax());P.sliding=false;fovPunch=14;
  sfx('dash');
  fire('dash',dx,dz);
}
function startGrapple(){
  const g=P.grapple;
  if(g.on||g.cd>0||P.dead||state!=='playing')return;
  computeViewBasis();
  const h=rayVoxel(eyeX,eyeY,eyeZ,viewDir[0],viewDir[1],viewDir[2],48);
  if(mod('grapple',false,h))return;                               /* Modul hat den Haken verbraucht (z. B. Gegner herangerissen) */
  if(!h){sfx('empty');return;}
  g.on=true;g.t=0;g.x=eyeX+viewDir[0]*h.t;g.y=eyeY+viewDir[1]*h.t;g.z=eyeZ+viewDir[2]*h.t;
  sfx('grapple');
}
function stopGrapple(){const g=P.grapple;if(g.on){g.on=false;g.cd=2.5;}}
function updateGrapple(dt,inp){
  const g=P.grapple;
  if(!g.on)return;
  g.t+=dt;
  const dx=g.x-P.x,dy=g.y-(P.y+1),dz=g.z-P.z,d=Math.hypot(dx,dy,dz);
  if(d<1.8||g.t>4||!inp){stopGrapple();return;}
  const a=60*dt;
  P.vx+=dx/d*a;P.vy+=dy/d*a+gravNow()*dt*.8;P.vz+=dz/d*a;
  const sp=Math.hypot(P.vx,P.vy,P.vz);
  if(sp>24){const k=24/sp;P.vx*=k;P.vy*=k;P.vz*=k;}
  P.airJumps=mod('airJumps',1);
}
let lastStepCycle=0;
function updateCamera(dt,mr){
  const settle=SET.steady?0:Math.max(0,1-dt*10);
  swayX*=settle;swayY*=settle;
  const hs=Math.hypot(P.vx,P.vz);
  P.eye+=((P.dead?.4:(P.hh<1.5?(P.sliding?.72:1.0):1.62))-P.eye)*Math.min(1,dt*14);
  if(P.grounded&&hs>.5&&!P.sliding&&!P.dead){
    walkPhase+=dt*hs*1.75;
    bobU=mod('viewBob',SET.bob&&!SET.steady?Math.sin(walkPhase*2)*.04*Math.min(1,hs/5):0);
    const cyc=Math.floor(walkPhase/Math.PI);
    if(cyc!==lastStepCycle&&hs>1.3){
      lastStepCycle=cyc;
      const ub=P.inWater?B.WATER:getB(Math.floor(P.x),Math.floor(P.y-.4),Math.floor(P.z));
      if(typeof playStep==='function')playStep(ub,P.sprinting);
    }
  }else bobU*=Math.max(0,1-dt*8);
  if(typeof updateAudioEnv==='function')updateAudioEnv();
  landDip*=Math.max(0,1-dt*9);
  let rollT=-mr*.022*Math.min(1,hs/5)+(P.sliding?.07:0);
  if(P.wallT>0&&!P.grounded)rollT+=(P.wallNx*Math.cos(yaw)-P.wallNz*Math.sin(yaw))*.08;
  if(P.dead)rollT=.5;
  if(SET.steady)camRoll=0;else camRoll+=(rollT-camRoll)*Math.min(1,dt*9);
  shake=Math.max(0,shake-shake*Math.min(1,6*dt)-dt*.02);
  vig=Math.max(0,vig-dt*1.1);hitDirT-=dt;
  kick-=kick*Math.min(1,9*dt);kickYaw-=kickYaw*Math.min(1,9*dt);
  fovPunch*=Math.max(0,1-dt*5);
  let target=SET.steady?SET.fov:SET.fov+(P.sprinting?6:0)+(P.sliding?8:0)+clamp((hs-8)*1.2,0,12)+fovPunch;
  const ads=adsOf(inv.cur);
  if(ads&&inv.weapons[inv.cur])target=lerp(target,W.zlvl&&ads.fov2?ads.fov2:ads.fov,W.zoom);
  fovCur+=(target-fovCur)*Math.min(1,dt*12);
}

/* ---------- Schaden, Tod, Wiedereinstieg ---------- */
function damagePlayer(d,sx,sz,self){
  if(NET.headless||P.dead||G.over||!(d>0))return;
  if(P.dashT>0&&!self)return;                                     /* Dash macht kurz unverwundbar */
  if(buffOn('guard'))d*=.6;
  d=mod('dmgIn',d,self);
  if(!(d>0))return;
  const ab=Math.min(P.armor,d*.7);
  P.armor-=ab;P.hp-=d-ab;
  P.lastHitT=time;G.waveHit=true;G.stats.dmgTaken+=d;
  vig=Math.min(1,vig+.3+d*.012);addShake(.03+d*.002,.14);sfx('hurt');
  if(!self){
    const dx=sx-P.x,dz=sz-P.z,cy=Math.cos(yaw),sy=Math.sin(yaw);
    hitDirA=Math.atan2(dx*cy-dz*sy,-dx*sy-dz*cy);hitDirT=1;
    if(typeof pushHitDir==='function')pushHitDir(sx,sz,d);
  }
  if(P.hp<=0&&!mod('surviveDeath',false)){P.hp=0;playerDied();}     /* surviveDeath: Modul setzt P.hp selbst und meldet true */
}
function healPlayer(n){P.hp=Math.min(maxHp(),P.hp+n);}
function prick(){
  if(time-P.prickT<.5)return;
  P.prickT=time;damagePlayer(4,P.x,P.z,true);
}
/* Zustände: Brennen, Gift, Verlangsamung. st kommt von Gegnertreffern, Feuerflächen und Lava */
function applyStatus(st,dur){
  if(NET.headless||P.dead)return;
  if(st==='burn')P.burnT=Math.max(P.burnT,dur||3);
  else if(st==='slow')P.slowT=Math.max(P.slowT,dur||3);
  else if(st==='poison')P.poisonT=Math.max(P.poisonT,dur||4);
}
function updateStatus(dt){
  P.slowT=Math.max(0,P.slowT-dt);
  if(P.inWater)P.burnT=0;
  let inFire=0;
  if(!P.dead)for(const f of fires){
    if(Math.hypot(f.x-P.x,f.z-P.z)<f.r&&Math.abs(f.y-P.y)<2.4){inFire=f.by===0?16:9;break;}
  }
  if(inFire||P.onLava)P.burnT=Math.max(P.burnT,2);
  if(PR.buffs.regen>0)healPlayer(6*dt);
  if(P.burnT<=0&&P.poisonT<=0){P.dotT=0;return;}
  P.dotT+=dt;
  if(P.dotT<.5)return;
  P.dotT=0;
  let d=0;
  if(P.burnT>0){d+=3+inFire*.5+(P.onLava?10:0);P.burnT=Math.max(0,P.burnT-.5);}
  if(P.poisonT>0){d+=2.5;P.poisonT=Math.max(0,P.poisonT-.5);}
  damagePlayer(d,P.x,P.z,true);
  if(P.burnT>0)burst(P.x,P.y+1,P.z,[1,.5,.1],4,2,null,{em:1,grav:-3});
}
function playerDied(){
  P.dead=true;firing=false;aiming=false;build.on=false;W.aimThrow=false;stopGrapple();
  if(mod('goDown',false))return;                                  /* Koop: erst «am Boden», ein Modul ruft playerDied() später erneut */
  sfx('death');
  fire('died');
  const r=rule('respawn');
  if(NET.mode==='solo'&&r!=='always'){endGame();return;}
  if(r==='never'){P.respawnT=Infinity;showBanner('AUSGESCHIEDEN','Deine Mitspieler kämpfen weiter',3200);return;}
  P.respawnT=mod('respawnT',12);
  showBanner('AM BODEN','Wiedereinstieg in '+Math.ceil(P.respawnT)+' Sekunden',3000);
}
function updateDead(dt){
  P.vx=0;P.vz=0;P.vy-=gravNow()*dt;moveEntity(P,dt);
  if(G.over)return;
  P.respawnT-=dt;
  if(P.respawnT<=0)respawnPlayer();
}
function respawnPlayer(){
  let x=P.spawnX,y=P.spawnY,z=P.spawnZ;
  for(const o of NET.players.values()){if(!(o.fl&2)){x=o.x;y=o.y+.1;z=o.z;break;}}
  if(overlaps(x,y,z,P.hw,1.8))y=surfaceFeet(Math.floor(x),Math.floor(z));
  P.x=x;P.y=y;P.z=z;P.vx=P.vy=P.vz=0;P.hp=Math.round(maxHp()*.7);P.armor=0;P.dead=false;P.lastHitT=time;
  P.burnT=P.slowT=P.poisonT=0;
  fire('respawn');
  showBanner('ZURÜCK IM KAMPF','',1800);
}
