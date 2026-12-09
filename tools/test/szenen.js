/* Szenen für Bildschirmfotos: SC wird von shot.sh eingesetzt */
const SC='__SC__';
window.isPointerLocked=()=>true;
const step=(n,dt)=>{for(let i=0;i<n;i++){time+=dt||.033;simUpdate(dt||.033);}};
function findBiome(b,minR){
  let best=null,bd=1e9;
  for(let z=12;z<WZ-12;z+=3)for(let x=12;x<WX-12;x+=3){
    if(biomeMap[x+z*WX]!==b)continue;
    let ok=true;for(const [dx,dz] of [[8,0],[-8,0],[0,8],[0,-8]])if(biomeMap[x+dx+(z+dz)*WX]!==b)ok=false;
    if(!ok||surfaceFeet(x,z)<=SEA)continue;
    const d=Math.abs(Math.hypot(x-WX/2,z-WZ/2)-(minR||50));
    if(d<bd){bd=d;best=[x,z];}
  }
  return best;
}
function stand(x,z,up,yw,pt){P.x=x+.5;P.z=z+.5;P.y=groundFeet(x,z)+(up||0);P.vx=P.vy=P.vz=0;yaw=yw||0;pitch=pt||0;meshSome(8000,P.x,P.z);}
function foe(ty,dist,ang,v,el){
  const a=yaw+(ang||0),x=P.x-Math.sin(a)*dist,z=P.z-Math.cos(a)*dist;
  const e=makeEnemy(ty,x,groundFeet(x|0,z|0)+(ENEMY[ty].fly?3.5:0),z,!!el,v||0);e.yaw=Math.atan2(P.x-x,P.z-z);e.speed=0;e.dmg=0;e.cd=99;e.t2=e.t3=e.t4=99;
  enemies.push(e);return e;
}
function findBlock(b){for(let i=0;i<blocks.length;i++)if(blocks[i]===b)return idxToXYZ(i);return null;}
const SCN={
  hud(){
    G.dayT=.22;G.wave=3;G.waveState='combat';G.queue=new Array(9).fill('walker');G.spawnT=999;G.score=12480;G.kills=41;G.combo=6;G.comboT=4;
    for(const id of ['rifle','shotgun','sniper'])inv.weapons[id]=newWeapon(id,id==='rifle'?2:1,id==='rifle'?'vamp':null,id==='rifle'?2:0);
    switchWeapon('rifle');PR.lvl=4;PR.xp=120;PR.shards=86;PR.pts=1;P.armor=45;P.hp=82;
    stand(WX/2+3,WZ/2+3,0,.6,-.02);
    foe('walker',7,-.25);foe('runner',9,.2);foe('shield',6,.05);foe('spitter',12,-.1);foe('crawler',5,.35);foe('drone',10,-.4);
    step(8);
  },
  dot(){SCN.hud();aiming=true;step(20);},
  scope(){SCN.hud();enemies=[];switchWeapon('sniper');foe('brute',38,0);foe('walker',30,.06);step(12);aiming=true;step(25);},
  holo(){SCN.hud();inv.weapons.plasma=newWeapon('plasma',3,'mag',3);switchWeapon('plasma');step(12);aiming=true;step(20);},
  range(){SCN.hud();inv.weapons.rocket=newWeapon('rocket',2,null,1);switchWeapon('rocket');step(12);aiming=true;step(20);},
  iron(){SCN.hud();switchWeapon('pistol');step(12);aiming=true;step(20);},
  throw(){SCN.hud();inv.throw.molotov=3;inv.thr='molotov';pitch=.12;throwStart();step(4);},
  fire(){SCN.hud();G.dayT=.62;enemies=[];for(let i=0;i<5;i++)foe('walker',7+i*.5,-.3+i*.15);spawnFire(P.x-Math.sin(yaw)*7.5,P.y,P.z-Math.cos(yaw)*7.5,3.4,7,NET.id,1);P.hp=115;step(45);},
  frostg(){SCN.hud();enemies=[];for(let i=0;i<5;i++)foe('runner',6+i*.5,-.3+i*.15);doBoom({x:P.x-Math.sin(yaw)*7,y:P.y+.5,z:P.z-Math.cos(yaw)*7,r:6,dmg:5,bp:0,k:'frost'},NET.id);step(6);},
  zoo(){
    G.dayT=.25;stand(WX/2,WZ/2,0,.6,-.05);
    const ts=['walker','runner','spitter','bomber','crawler','shield','phantom','shaman','brute'];
    ts.forEach((t,i)=>foe(t,8.5,-.62+i*.155));foe('drone',9,-.3);step(3);
  },
  variants(){G.dayT=.25;stand(WX/2,WZ/2,0,.6,-.05);[0,1,2,3,4].forEach((v,i)=>foe('walker',6,-.4+i*.2,v));[1,2,3,4].forEach((v,i)=>foe('brute',9,-.3+i*.2,v,i===0));step(3);},
  bosses(){G.dayT=.25;stand(WX/2,WZ/2,0,.6,.1);foe('boss',15,-.45);foe('queen',13,0);const w=foe('warden',13,.45);w.y+=2;G.bossId=enemies[1].id;step(3);},
  inv_weapons(){SCN.hud();inv.weapons.plasma=newWeapon('plasma',3,'mag',4);openInventory('weapons');},
  inv_bag(){SCN.hud();PR.buffs.dmg=31;inv.mats[B.TURRET]=2;openInventory('bag');},
  inv_perks(){SCN.hud();PR.pts=3;PR.perks={vital:2,power:1,boom:1};openInventory('perks');},
  inv_shop(){SCN.hud();PR.shards=140;openInventory('shop',true);},
  swamp(){const p=findBiome(BIOME.SWAMP);G.dayT=.2;stand(p[0],p[1],9,.8,-.38);},
  ash(){const p=findBiome(BIOME.ASH);G.dayT=.2;stand(p[0],p[1],10,.8,-.4);},
  shroom(){const p=findBiome(BIOME.SHROOM);G.dayT=.2;stand(p[0],p[1],11,.8,-.4);},
  shroomnight(){const p=findBiome(BIOME.SHROOM);G.dayT=.75;stand(p[0],p[1],6,.8,-.25);P.flashlight=false;},
  snow(){const p=findBiome(BIOME.SNOW);G.dayT=.2;stand(p[0],p[1],10,.8,-.4);},
  desert(){const p=findBiome(BIOME.DESERT);G.dayT=.2;stand(p[0],p[1],10,.8,-.4);},
  autumn(){const p=findBiome(BIOME.AUTUMN);G.dayT=.2;stand(p[0],p[1],9,.8,-.4);},
  camp(){const v=findBlock(B.VENDOR)||[WX/2,0,WZ/2];let b=null,bd=1e9;for(let i=0;i<blocks.length;i++)if(blocks[i]===B.VENDOR){const q=idxToXYZ(i),d=Math.hypot(q[0]-WX/2,q[2]-WZ/2);if(d<bd){bd=d;b=q;}}
    G.dayT=.2;const dx=WX/2-b[0],dz=WZ/2-b[2],l=Math.hypot(dx,dz);stand(Math.round(b[0]+dx/l*6),Math.round(b[2]+dz/l*6),0,Math.atan2(dx,dz),-.05);},
  shrine(){const b=findBlock(B.SHRINE);G.dayT=.2;stand(b[0]+4,b[2]+4,1,Math.atan2(4,4),-.2);},
  turret(){SCN.hud();enemies=[];const a=yaw,x=Math.floor(P.x-Math.sin(a)*4),z=Math.floor(P.z-Math.cos(a)*4),y=surfaceFeet(x,z);request('edits',{l:[bIdx(x,y,z),B.TURRET]});meshSome(5000,P.x,P.z);foe('walker',12,.3);foe('runner',13,.15);step(14);},
  over(){SCN.hud();}
};
window.addEventListener('load',()=>setTimeout(()=>{
  try{
    startSolo();meshSome(9000,P.x,P.z);loadCb=null;enterPlay();
    document.getElementById('banner').style.display='none';
    loot=[];
    SCN[SC]();
    for(const c of chunks)if(c.dirty)meshChunk(c);
  }catch(e){document.getElementById('__out').textContent='ERR '+e.message+'\n'+e.stack;document.getElementById('__out').style.cssText='position:fixed;z-index:999;top:0;left:0;background:#000;color:#f66;font:14px monospace';}
  window.simUpdate=function(){};            /* Szene einfrieren, nur noch zeichnen */
},600));
