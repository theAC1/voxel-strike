'use strict';
/* Nur freie Streuner der Expedition. Wellen, Aufträge und Gewölbe haben eigene Ziele.
   Sichtweite bei Tag/Nacht, maximale Verfolgung ab Reviermitte, Gedächtnis in Sekunden. */
const WILD={
  walker: [18,24,29,3],runner:[26,32,40,4],crawler:[13,21,25,2],
  spitter:[26,30,36,3],bomber:[18,22,27,2],shield:[20,25,30,3],
  brute:[16,21,27,4],drone:[30,35,44,4],shaman:[23,27,32,3],phantom:[0,33,42,4]
};
// Auch nachts Platz für Aufträge und Beschwörungen lassen.
const WILD_CAP=58,LANTERN_R=10;
const wildGround=new Set([B.GRASS,B.DIRT,B.STONE,B.SAND,B.SNOW,B.MUD,B.ASH,B.BASALT,B.ICE,B.MYCEL,B.MOSS,B.SANDSTONE]);
// Das Licht muss den Punkt erreichen. Der letzte Block des Strahls darf die Lichtquelle selbst sein.
function lanternLight(x,y,z){
  for(const p of lamps.values()){
    if(p[3]!==B.LAMP)continue;
    const dx=p[0]-x,dy=p[1]-y,dz=p[2]-z,d=Math.hypot(dx,dy,dz);
    if(d>=LANTERN_R)continue;
    if(d<.6)return true;
    const hit=rayVoxel(x,y,z,dx/d,dy/d,dz/d,d);
    if(!hit||hit.x===Math.floor(p[0])&&hit.y===Math.floor(p[1])&&hit.z===Math.floor(p[2]))return true;
  }
  return false;
}
function wildSpot(x,z,ty,initial){
  if(x<5||z<5||x>=WX-5||z>=WZ-5||expCampD(x,z)<EXP_CAMP_R+7)return null;
  const y=groundFeet(x,z),D=ENEMY[ty],h=y+(D.fly?6:0);
  if(y<SEA||!wildGround.has(getB(x,y-1,z))||getB(x,y,z)!==B.AIR||h+D.hh*1.1>=WY)return null;
  x+=.5;z+=.5;
  if(overlaps(x,h,z,D.hw*1.1,D.hh*1.1)||inVault(x,h+.3,z)||lanternLight(x,y+.5,z))return null;
  for(const t of frameTargets){
    if(t.dead)continue;
    const d=Math.hypot(x-t.x,z-t.z);
    if(d<(initial?32:48)||(!initial&&d<100&&lineOfSight(t.x,t.y+1.5,t.z,x,h+D.hh*.7,z)))return null;
  }
  return [x,h,z];
}
function wildHome(e,rnd=Math.random){
  e.homeX=e.x;e.homeZ=e.z;e.yaw=rnd()*Math.PI*2;
  e.idleT=rnd()*3;e.walk=false;e.senseT=rnd()*.35;e.memory=0;e.tgt=0;
}
function wildGroup(initial,limit,rnd,area){
  const night=expNight(),types=EXP_ROAM.slice(0,G.exp.rank).flat();
  const needPhantom=night&&!initial&&!enemies.some(e=>e.exR&&!e.dead&&e.type==='phantom');
  if(night)types.push('phantom','phantom','phantom');
  for(let n=0;n<48;n++){
    // Bei Wasser, Steilhängen oder belegten Revieren auf die ganze Insel ausweichen.
    let x,z;
    if(area&&n<24){
      const a=area.angle+(rnd()-.5)*area.arc,r=area.min+rnd()*area.width;
      x=Math.floor(area.x+Math.cos(a)*r);z=Math.floor(area.z+Math.sin(a)*r);
      if(x<5||z<5||x>=WX-5||z>=WZ-5)continue;
    }else{x=Math.floor(rnd()*WX);z=Math.floor(rnd()*WZ);}
    const bi=biomeAt(x,z);
    const local=[['walker','runner'],['runner','bomber'],['walker','shield'],['brute','drone'],
      ['crawler','spitter'],['bomber','runner'],['crawler','shaman'],['crawler','walker']][bi].filter(t=>types.includes(t));
    const pool=local.length&&rnd()<.45?local:types,ty=needPhantom?'phantom':pool[Math.floor(rnd()*pool.length)];
    if(enemies.some(e=>!e.dead&&Math.hypot(x-e.x,z-e.z)<20))continue;
    const spot=wildSpot(x,z,ty,initial);
    if(!spot)continue;
    const count=Math.min(limit,ty==='crawler'?2+(night?1:0):ty==='walker'&&rnd()<.45?2:1);
    let added=0;
    for(let i=0;i<count;i++){
      const p=i?wildSpot(x+(i===1?3:-3),z+Math.floor(rnd()*5)-2,ty,initial):spot;
      if(!p)continue;
      const e=makeEnemy(ty,...p,false,ty==='phantom'?0:undefined);
      e.hp=e.maxHp=e.maxHp*1.1;e.dmg*=1.08;
      e.exR=1;wildHome(e,rnd);
      enemies.push(e);added++;
    }
    return added;
  }
  return 0;
}
function wildLimit(){
  return Math.min(WILD_CAP,Math.round((38+G.exp.rank*2+(expNight()?10:0))*WX/EXP_SIZE));
}
const wildInterval=()=>expNight()?16:26;
function seedWildlife(){
  refreshTargets();
  const rnd=mulberry32(worldSeed^0x6ac198),cap=wildLimit();
  const seedGroup=area=>{
    const room=cap-enemies.length;
    if(room>0)wildGroup(true,room,rnd,area);
  };
  // Reviere auf alle Ausgänge verteilen. Der Schutzkreis des Lagers bleibt frei.
  const arc=Math.PI/4,offset=rnd()*arc;
  for(let i=0;i<8;i++)seedGroup({x:EXP.camp.x,z:EXP.camp.z,angle:offset+i*arc,arc,min:39,width:32});
  // Einige Expeditionen führen direkt zum Lift, andere zu einer Echo-Station.
  const sites=[...ATLAS.sites,...FRONTIER.mines,...[...FRONTIER.finds.values()].filter(f=>f.y>SEA)];
  for(const p of rndShuffle(sites,rnd).slice(0,8)){
    seedGroup({x:p.x,z:p.z,angle:0,arc:Math.PI*2,min:10,width:10});
  }
  for(let i=0;i<cap&&enemies.length<cap;i++)seedGroup();
  EXP.roamT=wildInterval();
}
function expRoam(dt){
  if((EXP.roamT-=dt)>0)return;
  EXP.roamT=wildInterval();
  const room=wildLimit()-enemies.filter(e=>e.exR&&!e.dead).length;
  if(room<=0||enemies.length>=62)return;
  // Nachschub bevorzugt dünn besiedelte Wege. Keine Gruppe direkt im Blickfeld.
  const walkers=frameTargets.filter(t=>!t.dead&&!t.core&&t.y>=SEA&&!inVault(t.x,t.y+.4,t.z));
  const focus=walkers.length?pickRandom(walkers):null;
  const sparse=focus&&enemies.filter(e=>!e.dead&&Math.hypot(e.x-focus.x,e.z-focus.z)<80).length<6;
  const area=sparse?{x:focus.x,z:focus.z,angle:0,arc:Math.PI*2,min:50,width:35}:null;
  wildGroup(false,Math.min(room,2,62-enemies.length),Math.random,area);
}
function wildWalk(e,x,z,speed,dt){
  const dx=x-e.x,dz=z-e.z,l=Math.hypot(dx,dz);
  if(l>.5&&speed>0)e.yaw=Math.atan2(dx,dz);else speed=0;
  e.vx=speed*Math.sin(e.yaw)+e.kx;e.vz=speed*Math.cos(e.yaw)+e.kz;
  const nx=e.x+Math.sin(e.yaw)*(e.hw+.45),nz=e.z+Math.cos(e.yaw)*(e.hw+.45);
  const fly=ENEMY[e.type].fly;
  if(!fly){
    const floor=getB(Math.floor(nx),Math.floor(e.y-.5),Math.floor(nz));
    if((!floor&&!solid(Math.floor(nx),Math.floor(e.y-1.5),Math.floor(nz)))||floor===B.LAVA||floor===B.WATER){
      e.vx=e.vz=0;e.idleT=0;
    }
    e.vy=Math.max(-38,e.vy-gravNow()*dt);
  }else e.vy=clamp(groundFeet(e.x,e.z)+6-e.y,-2,2);
  const r=moveEntity(e,dt);e.gr=r.grounded;
  if(r.bx||r.bz){e.idleT=0;if(speed&&e.gr)e.vy=8.2;}
  e.kx*=Math.max(0,1-7*dt);e.kz*=Math.max(0,1-7*dt);
  e.phase+=dt*(.55+speed*2);
}
function wildSense(e,night,range){
  let target=null,best=Infinity;
  for(const t of frameTargets){
    if(t.dead||t.core||expCampD(t.x,t.z)<EXP_CAMP_R||inVault(t.x,t.y+.4,t.z))continue;
    const d=Math.hypot(t.x-e.x,t.y-e.y,t.z-e.z);
    const reach=range[night?1:0]+(e.tgt===t.id?6:0);
    if(d>reach||d>=best||Math.hypot(t.x-e.homeX,t.z-e.homeZ)>range[2])continue;
    if(!lineOfSight(e.x,e.y+e.hh*.72,e.z,t.x,t.y+1,t.z))continue;
    best=d;target=t;
  }
  if(target){
    if(!e.tgt)enemyCall(e,1.35);
    e.tgt=target.id;e.lastX=target.x;e.lastZ=target.z;e.memory=range[3];
  }
  e.seen=!!target;
}
// Ein Treffer lenkt einen ruhenden Streuner kurz zur Quelle, auch ausserhalb seiner Sichtweite.
on('enemyDmg',(e,d,by)=>{
  if(e.homeX===undefined||e.tgt||!by)return;
  const t=frameTargets.find(q=>q.id===by&&!q.dead);
  if(!t||expCampD(t.x,t.z)<EXP_CAMP_R||inVault(t.x,t.y+.4,t.z))return;
  e.lastX=t.x;e.lastZ=t.z;e.memory=WILD[e.type][3];e.senseT=0;
});
function updateRoamer(e,dt){
  const night=expNight(),range=WILD[e.type],home=Math.hypot(e.x-e.homeX,e.z-e.homeZ);
  if(e.y<0){e.dead=true;return;}
  if((e.senseT-=dt)<=0){
    e.senseT=.32;
    if(e.type==='phantom'&&!night&&hTop[Math.floor(e.x)+Math.floor(e.z)*WX]<e.y+e.hh)igniteEnemy(e,0,.6);
    if(home>=range[2]){e.memory=0;e.seen=false;}
    else wildSense(e,night,range);
  }
  const t=e.seen&&frameTargets.find(q=>q.id===e.tgt&&!q.dead);
  if(t&&(expCampD(t.x,t.z)<EXP_CAMP_R||inVault(t.x,t.y+.4,t.z))){
    e.seen=false;e.memory=0;
  }else if(t&&home<range[2]){
    ENEMY_AI[e.type](e,t,dt);return;
  }
  e.fuse=0;
  if((e.memory-=dt)>0&&home<range[2]){
    wildWalk(e,e.lastX,e.lastZ,espeed(e)*.66,dt);return;
  }
  if(e.tgt){e.returning=true;e.tgt=0;e.seen=false;}
  if(home>7||expCampD(e.x,e.z)<EXP_CAMP_R+1)e.returning=true;
  if(home<2)e.returning=false;
  if(e.returning){wildWalk(e,e.homeX,e.homeZ,espeed(e)*.55,dt);return;}
  if((e.idleT-=dt)<=0){
    e.walk=!e.walk;e.idleT=e.walk?rr(2,4):rr(2,6);
    const a=rr(0,6.283);e.patrolX=e.homeX+Math.sin(a)*5;e.patrolZ=e.homeZ+Math.cos(a)*5;
  }
  wildWalk(e,e.patrolX??e.x,e.patrolZ??e.z,e.walk?Math.min(1.3,espeed(e)*.32):0,dt);
}
