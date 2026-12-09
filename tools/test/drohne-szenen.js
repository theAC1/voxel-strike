/* Bildschirmfotos zur Begleit-Drohne (Issue #10). SC wird vor dem Aufruf eingesetzt:
   sed "s/__SC__/blick/" tools/test/drohne-szenen.js > tools/test/.out/d.js && tools/test/run.sh tools/test/.out/d.js shot tools/test/.out/drohne-blick.png 6000
   Szenen: blick · sammeln · waechter · marke · warnung · mitspieler · ausfall · reiter · limit · geraete · automat */
const SC='__SC__';
window.isPointerLocked=()=>true;
const step=(n,dt)=>{for(let i=0;i<n;i++){time+=dt||.033;simUpdate(dt||.033);}};
function dFindBiome(b){
  let best=null,bd=1e9;
  for(let z=16;z<WZ-16;z+=3)for(let x=16;x<WX-16;x+=3){
    if(biomeMap[x+z*WX]!==b)continue;
    let ok=true,h=hTop[x+z*WX];
    for(const [dx,dz] of [[8,0],[-8,0],[0,8],[0,-8],[5,5],[-5,-5],[5,-5],[-5,5]])if(biomeMap[x+dx+(z+dz)*WX]!==b||Math.abs(hTop[x+dx+(z+dz)*WX]-h)>1)ok=false;
    if(!ok)continue;
    const d=Math.abs(Math.hypot(x-WX/2,z-WZ/2)-50);
    if(d<bd){bd=d;best=[x,z];}
  }
  return best||[WX>>1,WZ>>1];
}
const LV=l=>Object.assign({collect:0,guard:0,scout:0,carry:0},l||{});
/* Spieler auf eine ebene Wiese, Drohne mit den genannten Stufen */
function dStand(lines,yw,pt){
  const p=dFindBiome(BIOME.MEADOW);G.dayT=.22;G.interT=1e9;enemies=[];loot=[];P.hp=100;
  resetPlayer(p[0]+.5,groundFeet(p[0],p[1]),p[1]+.5);yaw=yw||0;pitch=pt||0;
  meshSome(9000,P.x,P.z);
  inv.gear.drone={lines:LV(lines),hp:DRONE.hp,downT:0};PR.shards=260;
  step(30);
}
const fwd=(d,r)=>[P.x-Math.sin(yaw)*d+Math.cos(yaw)*(r||0),P.z-Math.cos(yaw)*d-Math.sin(yaw)*(r||0)];
function dFoe(type,d,r,o){
  const q=fwd(d,r),e=makeEnemy(type,q[0],groundFeet(Math.floor(q[0]),Math.floor(q[1])),q[1],false,0);
  e.speed=0;e.hp=e.maxHp=1e5;e.cd=1e9;e.t2=e.t3=e.t4=1e9;Object.assign(e,o||{});enemies.push(e);return e;
}
function dLoot(k,d,r,o){const q=fwd(d,r);onLootAdd({l:[Object.assign({id:nextLootId++,k,x:q[0],y:groundFeet(Math.floor(q[0]),Math.floor(q[1])),z:q[1],age:1},o||{})]});}
const DSC={
  /* eigene Drohne über der rechten Schulter: sie steht fast senkrecht über dem Auge, zu sehen ist sie beim Blick steil nach oben */
  blick(){dStand({guard:2,scout:1},.6,0);pitch=1.12;step(4);},
  sammeln(){
    dStand({collect:2},.6,-.25);inv.weapons.rifle=newWeapon('rifle',0);inv.weapons.rifle.res=0;
    dLoot('ammo',9,-2);dLoot('ammo',12,3);dLoot('grenade',10,1,{t:'frag',n:1});dLoot('mats',11,-4,{b:B.PLANK,n:5});dLoot('shard',13,0,{n:5});dLoot('ammo',7,4);
    step(7);pitch=.1;
  },
  waechter(){
    dStand({guard:3},.6,.05);const e=dFoe('walker',7,1.2);dFoe('runner',10,-3);
    DR.gunT=0;step(1);e.flash=.18;
  },
  marke(){dStand({scout:2},.6,0);dFoe('brute',11,0);dFoe('walker',13,5);step(10);},
  warnung(){dStand({scout:3},.6,0);dFoe('walker',-6,2.5);dFoe('walker',14,-2);step(10);},
  /* Mitspieler mit Drohnen: Leuchtpunkt nach stärkster Linie, einer am Boden (Drohne gelandet), einer mit zerstörter Drohne */
  mitspieler(){
    dStand({},.6,.2);delete inv.gear.drone;DR.pos.clear();NET.mode='host';
    const mk=(id,nm,d,r,yw,fl,l)=>{const q=fwd(d,r),o=newRemote(id,nm);o.x=o.tx=q[0];o.z=o.tz=q[1];o.y=o.ty=groundFeet(Math.floor(q[0]),Math.floor(q[1]));o.yaw=yw;o.pitch=0;o.fl=fl;o.w='rifle';o.hp=fl&FLAG.DEAD?0:100;
      NET.players.set(id,o);NET.names.set(id,nm);if(l!==undefined)DR.cfg.set(id,l);};
    mk(2,'Mira',7,2.6,yaw+2.6,FLAG.DRONE,3<<2);mk(3,'Jonas',5,-.3,yaw+3.3,FLAG.DRONE,3<<4|1);mk(4,'Lena',4.5,1.3,yaw-2.4,FLAG.DRONE|FLAG.DEAD|FLAG.DOWN,2);mk(5,'Tim',7.5,-4,yaw+2.9,FLAG.DRONE|FLAG.DRONE_OFF,0);
    step(20);
  },
  ausfall(){dStand({guard:1},.6,0);inv.gear.drone.hp=0;inv.gear.drone.downT=17.3;step(2);},
  reiter(){dStand({collect:2,guard:1},.6,0);inv.gear.drone.hp=41;PR.shards=95;openInventory('drone');},
  limit(){dStand({collect:3,guard:2,carry:1},.6,0);PR.shards=400;openInventory('drone');},
  geraete(){dStand({scout:1},.6,0);inv.gear.glider=1;openInventory('gear');},
  automat(){dStand(null,.6,0);inv.gear={};DR.pos.clear();PR.shards=140;openInventory('shop',true);}
};
window.addEventListener('load',()=>setTimeout(()=>{
  try{
    NET.mode='solo';NET.id=1;beginRun(20261209,null,'waves');meshSome(9000,P.x,P.z);loadCb=null;enterPlay();
    document.getElementById('banner').style.display='none';
    loot=[];
    DSC[SC]();
    for(const c of chunks)if(c.dirty)meshChunk(c);
  }catch(e){document.getElementById('__out').textContent='ERR '+e.message+'\n'+e.stack;document.getElementById('__out').style.cssText='position:fixed;z-index:999;top:0;left:0;background:#000;color:#f66;font:14px monospace';}
  window.simUpdate=function(){};            /* Szene einfrieren, nur noch zeichnen */
},600));
