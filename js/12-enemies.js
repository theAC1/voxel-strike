'use strict';
/* ---------------- Gegner: Erzeugung, KI je Typ, Schaden ----------------
   Die KI läuft nur bei der Authority (Einzelspieler oder Host). Mitspieler erhalten Schnappschüsse. */
let frameTargets=[];
function refreshTargets(){
  frameTargets=[{id:NET.id,x:P.x,y:P.y,z:P.z,hh:P.hh,dead:P.dead}];
  for(const o of NET.players.values())frameTargets.push({id:o.id,x:o.x,y:o.y,z:o.z,hh:1.8,dead:!!(o.fl&2)});
}
function allTargets(){return frameTargets;}
const playerCount=()=>1+NET.players.size;

function makeEnemy(type,x,y,z,elite){
  const D=ENEMY[type],sc=elite?1.2:1,lvl=Math.max(0,G.wave-1);
  const hp=D.hp*(1+.08*lvl)*(elite?2.5:1)*(type==='boss'?1+.5*(playerCount()-1):1);
  return {id:nextEnemyId++,type,x,y,z,vx:0,vy:0,vz:0,hw:D.hw*sc,hh:D.hh*sc,yaw:0,phase:Math.random()*6,hp,maxHp:hp,
    speed:D.speed*(.9+Math.random()*.2)*Math.min(1.35,1+.02*lvl),dmg:D.dmg*(1+.05*lvl),elite:!!elite,
    cd:1,flash:0,atk:0,fuse:0,kx:0,kz:0,stuckT:0,lostT:0,lastD:1e9,chkT:.8,strafe:1,strafeT:0,tgt:0,tgtT:0,
    groanT:2+Math.random()*5,t2:2+Math.random()*2,t3:9,orbit:1,gr:false,dead:false};
}
/* Freie Stelle 22–38 m von einem der Ziele entfernt, aber nicht direkt neben einem Spieler */
function findSpawnSpot(type,ts){
  const D=ENEMY[type];
  for(let tries=0;tries<16;tries++){
    const t=pickRandom(ts),a=Math.random()*Math.PI*2,r=22+Math.random()*16;
    const x=clamp(Math.round(t.x+Math.cos(a)*r),3,WX-4),z=clamp(Math.round(t.z+Math.sin(a)*r),3,WZ-4);
    let y=Math.max(groundFeet(x,z),SEA);
    if(D.fly)y+=7+Math.random()*5;
    if(overlaps(x+.5,y,z+.5,D.hw*1.2,D.hh*1.2))continue;
    if(frameTargets.some(q=>!q.dead&&Math.hypot(q.x-x,q.z-z)<14))continue;
    return [x+.5,y,z+.5];
  }
  return null;
}
function spawnEnemyNear(type,elite){
  const ts=frameTargets.filter(t=>!t.dead);
  if(!ts.length)return false;
  const p=findSpawnSpot(type,ts);
  if(!p)return null;
  const e=makeEnemy(type,p[0],p[1],p[2],elite);
  enemies.push(e);
  emitEv('fx',{k:'spawn',x:e.x,y:r2(e.y+e.hh/2),z:e.z});
  return e;
}
/* Gegner, die ihr Ziel nicht erreichen (abgehängt, in einer Grube, eingemauert), tauchen in der Nähe neu auf –
   so endet jede Welle */
function rescueLost(e,t,dt){
  const d=Math.hypot(t.x-e.x,t.z-e.z);
  const lost=d>62||(!ENEMY[e.type].fly&&((d<3&&Math.abs(t.y-e.y)>5)||e.stuckT>=12));
  e.lostT=lost?e.lostT+dt:0;
  if(e.lostT<8||e.type==='boss')return;
  const p=findSpawnSpot(e.type,[t]);
  if(!p)return;
  e.x=p[0];e.y=p[1];e.z=p[2];e.vx=e.vy=e.vz=0;e.kx=e.kz=0;e.lostT=0;e.stuckT=0;e.lastD=1e9;
  emitEv('fx',{k:'spawn',x:e.x,y:r2(e.y+e.hh/2),z:e.z});
}
function updateEnemies(dt){
  for(let i=0;i<enemies.length;i++)for(let j=i+1;j<enemies.length;j++){          /* nicht ineinander laufen */
    const a=enemies[i],c=enemies[j],dx=c.x-a.x,dz=c.z-a.z,d2=dx*dx+dz*dz,min=a.hw+c.hw+.1;
    if(d2<min*min&&d2>1e-6&&Math.abs(a.y-c.y)<2){
      const d=Math.sqrt(d2),push=(min-d)*.5/d;
      a.kx-=dx*push*2;a.kz-=dz*push*2;c.kx+=dx*push*2;c.kz+=dz*push*2;
    }
  }
  for(const e of enemies){
    if(e.dead)continue;
    e.flash=Math.max(0,e.flash-dt);e.atk=Math.max(0,e.atk-dt*2.2);e.cd-=dt;
    const t=pickTarget(e,dt);
    if(t){ENEMY_AI[e.type](e,t,dt);rescueLost(e,t,dt);}
    else{e.vx=0;e.vz=0;if(!ENEMY[e.type].fly){e.vy-=GRAV*dt;moveEntity(e,dt);}}
    if(e.y<-8)e.dead=true;
  }
  enemies=enemies.filter(e=>!e.dead);
}
function pickTarget(e,dt){
  e.tgtT-=dt;
  let t=frameTargets.find(q=>q.id===e.tgt&&!q.dead);
  if(!t||e.tgtT<=0){
    e.tgtT=.7;let best=1e9;t=null;
    for(const q of frameTargets){
      if(q.dead)continue;
      const d=Math.hypot(q.x-e.x,q.z-e.z);
      if(d<best){best=d;t=q;}
    }
    e.tgt=t?t.id:0;
  }
  return t;
}
/* Bodenbewegung auf das Ziel zu: Stufen überspringen, Festhängen erkennen, graben oder ausweichen.
   keep = Wunschabstand (Fernkämpfer) */
function groundMove(e,t,dt,keep){
  const dx=t.x-e.x,dz=t.z-e.z,d=Math.hypot(dx,dz)||1e-6;
  e.yaw=Math.atan2(dx,dz);
  let mx=dx/d,mz=dz/d,s=e.speed;
  if(keep){s=d>keep+6?e.speed:(d<keep-2?-e.speed*.7:0);}
  else if(d<e.hw+1)s=0;
  if(e.strafeT>0&&s>0){
    e.strafeT-=dt;
    const px=-mz*e.strafe+mx*.3,pz=mx*e.strafe+mz*.3,l=Math.hypot(px,pz);
    mx=px/l;mz=pz/l;
  }
  const wet=getB(Math.floor(e.x),Math.floor(e.y+.5),Math.floor(e.z))===B.WATER;
  if(wet)s*=.6;
  e.vx=mx*s+e.kx;e.vz=mz*s+e.kz;
  const gap=e.hw+.95-d;
  if(gap>0){e.vx-=dx/d*gap*8;e.vz-=dz/d*gap*8;}                    /* Abstand halten statt im Ziel zu stehen */
  const kd=Math.max(0,1-7*dt);e.kx*=kd;e.kz*=kd;
  if(wet)e.vy=Math.min(e.vy+30*dt,2.5);else e.vy-=GRAV*dt;
  if(e.vy<-40)e.vy=-40;
  const res=moveEntity(e,dt);
  e.x=clamp(e.x,1,WX-1);e.z=clamp(e.z,1,WZ-1);e.gr=res.grounded;
  if((res.bx||res.bz)&&s>0&&(res.grounded||wet))e.vy=wet?6:8.6;
  e.phase+=dt*(2+Math.abs(s)*2.1);
  e.chkT-=dt;
  if(e.chkT<=0){
    e.chkT=.8;
    e.stuckT=(s>0&&d>2.2&&d>e.lastD-.35)?e.stuckT+.8:0;
    e.lastD=d;
    if(e.stuckT>=.8&&!enemyDig(e,dx/d,dz/d)){e.strafe=Math.random()<.5?-1:1;e.strafeT=1.3;}
  }
  e.groanT-=dt;
  if(e.groanT<=0){e.groanT=3+Math.random()*6;if(Math.random()<.4)emitEv('fx',{k:'groan',x:r2(e.x),y:r2(e.y),z:r2(e.z)});}
  return d;
}
/* Block vor dem Gegner beschädigen. Weiche Blöcke kann jeder einreissen, harte nur Brocken und Koloss –
   wer lange festhängt, wird wütend und schlägt sich auch durch harte Blöcke */
function enemyDig(e,mx,mz){
  const D=ENEMY[e.type];
  const cx=Math.floor(e.x+mx*(e.hw+.6)),cz=Math.floor(e.z+mz*(e.hw+.6));
  for(let h=Math.ceil(e.hh)-1;h>=0;h--){
    const y=Math.floor(e.y+.1)+h,t=getB(cx,y,cz);
    if(!t||t===B.WATER||t===B.BEDROCK||!inWorld(cx,y,cz))continue;
    if(!(BLOCKS[t].soft||D.smash||e.stuckT>=4))continue;
    e.atk=1;
    hitBlockAuth(cx,y,cz,t,D.smash?4:1.5);
    return true;
  }
  return false;
}
function hitBlockAuth(x,y,z,t,amt){
  const i=bIdx(x,y,z),v=(blockDmg.get(i)||0)+amt;
  emitEv('fx',{k:'chip',x:x+.5,y:y+.5,z:z+.5,b:t});
  if(v<BLOCKS[t].hp*2){blockDmg.set(i,v);return;}
  blockDmg.delete(i);
  if(t===B.BARREL)explodeBarrel(x,y,z,0);
  else if(t===B.CRATE)openCrate(x,y,z);
  else emitEv('edits',{l:[i,0]});
}
function tryMelee(e,t,d){
  const D=ENEMY[e.type];
  if(e.cd>0||d>e.hw+D.reach-.3||Math.abs(t.y-e.y)>e.hh+.6)return;
  const heavy=!!D.smash;
  e.cd=heavy?1.5:1;e.atk=1;
  emitEv('dmg',{to:t.id,a:Math.round(e.dmg),x:r2(e.x),z:r2(e.z),kb:heavy?9:3});
}
/* Ballistischer Wurf, der ein stehendes Ziel genau trifft */
function lobAt(e,t,kind,fromY,flatSpeed){
  const D=PROJ[kind],ox=e.x,oy=e.y+fromY,oz=e.z,dx=t.x-ox,dy=t.y+1-oy,dz=t.z-oz;
  const T=Math.max(.25,Math.hypot(dx,dz)/flatSpeed);
  enemyProj(kind,[ox,oy,oz],[dx/T,dy/T+.5*D.grav*T,dz/T],e.dmg*(kind==='rock'?1:1.6));
}
const ENEMY_AI={
  walker(e,t,dt){tryMelee(e,t,groundMove(e,t,dt));},
  brute(e,t,dt){tryMelee(e,t,groundMove(e,t,dt));},
  runner(e,t,dt){
    const d=groundMove(e,t,dt);
    e.t2-=dt;
    if(e.t2<=0&&e.gr&&d>4&&d<9){                                 /* Sprungangriff */
      e.t2=2.4;e.vy=7.5;
      e.kx+=(t.x-e.x)/d*7;e.kz+=(t.z-e.z)/d*7;
    }
    tryMelee(e,t,d);
  },
  spitter(e,t,dt){
    const los=lineOfSight(e.x,e.y+1.4,e.z,t.x,t.y+1,t.z);
    const d=groundMove(e,t,dt,los?10:0);                          /* ohne Sicht rückt er nach */
    e.t2-=dt;
    if(e.t2<=0&&d<28&&los){
      e.t2=2.2+Math.random();e.atk=1;
      lobAt(e,t,'spit',1.4,15);
      emitEv('fx',{k:'spit',x:r2(e.x),y:r2(e.y),z:r2(e.z)});
    }
    tryMelee(e,t,d);
  },
  bomber(e,t,dt){
    const d=groundMove(e,t,dt);
    if(e.fuse>0||d<2.4||(e.stuckT>=1.6&&d<7)){
      if(e.fuse===0)emitEv('fx',{k:'fuse',x:r2(e.x),y:r2(e.y),z:r2(e.z)});
      e.fuse+=dt/.55;
      if(e.fuse>=1){e.dead=true;doBoom({x:e.x,y:e.y+.6,z:e.z,r:4.2,dmg:e.dmg,bp:.55,k:''},0);}
    }
  },
  drone(e,t,dt){
    const dx=t.x-e.x,dz=t.z-e.z,d=Math.hypot(dx,dz)||1e-6,mx=dx/d,mz=dz/d;
    e.yaw=Math.atan2(dx,dz);
    e.t3-=dt;
    if(e.t3<=0){e.t3=2+Math.random()*2;e.orbit=Math.random()<.5?-1:1;}
    const los=lineOfSight(e.x,e.y+.2,e.z,t.x,t.y+1,t.z);
    e.blind=los?0:(e.blind||0)+dt;
    const hunt=e.blind>2.5;                                       /* Ziel unter einem Dach: tief anfliegen */
    const rad=clamp((d-(hunt?2:8))*.5,-1,1),wy=hunt?t.y+1.2:t.y+4.5+Math.sin(time*1.3+e.id)*1.2;
    const vx=(mx*rad-mz*e.orbit*.5)*e.speed,vz=(mz*rad+mx*e.orbit*.5)*e.speed;
    let vy=clamp((wy-e.y)*2,-4,4);
    if(solid(Math.floor(e.x+vx*.4),Math.floor(e.y),Math.floor(e.z+vz*.4)))vy=4;
    const k=Math.min(1,dt*3);
    e.vx+=(vx-e.vx)*k+e.kx;e.vz+=(vz-e.vz)*k+e.kz;e.vy+=(vy-e.vy)*k;
    e.kx*=Math.max(0,1-8*dt);e.kz*=Math.max(0,1-8*dt);
    moveEntity(e,dt);
    e.x=clamp(e.x,1,WX-1);e.z=clamp(e.z,1,WZ-1);
    e.t2-=dt;
    if(e.t2<=0&&d<30&&los){
      e.t2=1.6+Math.random()*.8;e.atk=1;
      const ax=t.x-e.x,ay=t.y+1-e.y-.2,az=t.z-e.z,l=Math.hypot(ax,ay,az)||1,sp=PROJ.bolt.speed;
      enemyProj('bolt',[e.x,e.y+.2,e.z],[ax/l*sp,ay/l*sp,az/l*sp],e.dmg);
      emitEv('fx',{k:'bolt',x:r2(e.x),y:r2(e.y),z:r2(e.z)});
    }
  },
  boss(e,t,dt){
    const d=groundMove(e,t,dt);
    if(e.fuse>0){                                                 /* Ausholen zum Bodenschlag */
      e.fuse+=dt/.7;e.atk=1;
      if(e.fuse>=1){e.fuse=0;e.cd=3;doBoom({x:e.x,y:e.y+.5,z:e.z,r:6.5,dmg:e.dmg,bp:.35,k:''},0);}
    }else if(e.cd<=0&&d<4.6)e.fuse=.01;
    e.t2-=dt;
    if(e.t2<=0&&d>7&&d<48){e.t2=3.4;e.atk=1;lobAt(e,t,'rock',3.4,20);}
    e.t3-=dt;
    if(e.t3<=0){
      e.t3=14;
      emitEv('fx',{k:'roar',x:r2(e.x),y:r2(e.y),z:r2(e.z)});
      for(let i=0;i<2+playerCount();i++){
        const a=Math.random()*6.28,x=e.x+Math.cos(a)*2.5,z=e.z+Math.sin(a)*2.5,y=e.y+.5;
        if(!overlaps(x,y,z,.3,1.6))enemies.push(makeEnemy('runner',x,y,z,false));
      }
    }
  }
};

/* ---------- Schaden und Tod (Authority) ---------- */
function damageEnemy(e,dmg,head,dx,dz,by,km){
  if(e.dead||!(dmg>0))return;
  e.hp-=dmg;e.flash=.18;
  const l=Math.hypot(dx,dz)||1,k=clamp(dmg*.09*(km||1)/(e.hw*e.hw*11),0,9);
  e.kx=clamp(e.kx+dx/l*k,-10,10);e.kz=clamp(e.kz+dz/l*k,-10,10);
  if(e.hp<=0)killEnemy(e,by,head);
}
function killEnemy(e,by,head){
  e.dead=true;
  if(e.id===G.bossId)G.bossId=0;
  emitEv('kill',{id:e.id,ty:e.type,x:r2(e.x),y:r2(e.y),z:r2(e.z),by,h:head?1:0,el:e.elite?1:0});
  const items=rollLoot(e.type==='boss'?'boss':(e.elite?'elite':'enemy'),e.x,e.z);
  if(items.length)spawnLoot(items,e.x,e.y+e.hh*.5,e.z);
  if(e.type==='bomber')doBoom({x:e.x,y:e.y+.6,z:e.z,r:3.4,dmg:70,bp:.3,k:'barrel'},by);
}
const GIB_COLS={walker:[[.36,.60,.30],[.20,.36,.44],[.5,.12,.14]],runner:[[.72,.66,.52],[.45,.20,.18]],
  spitter:[[.50,.56,.26],[.66,.80,.30]],bomber:[[.30,.20,.20],[1,.4,.1]],drone:[[.26,.28,.34],[.6,.62,.7]],
  brute:[[.44,.36,.40],[.30,.30,.34]],boss:[[.24,.22,.30],[.36,.34,.44],[1,.3,.6]]};
/* Kill kommt bei allen an: Effekte, Kill-Feed, Punkte für den Schützen */
function onKill(d){
  if(!has(ENEMY,d.ty)||!Number.isFinite(d.x+d.y+d.z))return;
  const D=ENEMY[d.ty];
  const e=enemies.find(q=>q.id===d.id);
  if(e)e.dead=true;
  if(!isAuth())enemies=enemies.filter(q=>!q.dead);
  gibs(d.x,d.y+D.hh*.5,d.z,GIB_COLS[d.ty],d.ty==='boss'?40:(d.ty==='brute'?20:10),d.ty==='boss'?7:4);
  sfxAt(d.ty==='boss'?'boss':'kill',d.x,d.y,d.z);
  if(d.ty==='boss')addLight(d.x,d.y+2,d.z,[1,.3,.6],30,.8);
  killFeed(d);
  if(d.by===NET.id)addKillScore(d);
}
/* Mitspieler: Gegner aus Schnappschüssen weich nachführen */
function updateEnemiesRemote(dt){
  const k=Math.min(1,dt*12);
  for(const e of enemies){
    const px=e.x,pz=e.z;
    e.x+=(e.tx-e.x)*k;e.y+=(e.ty-e.y)*k;e.z+=(e.tz-e.z)*k;
    e.phase+=dt*2+Math.hypot(e.x-px,e.z-pz)*2.1;
    e.flash=Math.max(0,e.flash-dt);
  }
}
