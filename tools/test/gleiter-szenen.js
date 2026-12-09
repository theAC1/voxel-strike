/* Bildschirmfotos zum Gleiter (Issue #9). SC wird vor dem Aufruf eingesetzt:
   sed "s/__SC__/flug/" tools/test/gleiter-szenen.js > tools/test/.out/g.js && tools/test/run.sh tools/test/.out/g.js shot tools/test/.out/gleiter-flug.png 6000
   Szenen: flug · aufwind · sturz · mitspieler · geraete · automat · steuerung */
const SC='__SC__';
window.isPointerLocked=()=>true;
const step=(n,dt)=>{for(let i=0;i<n;i++){time+=dt||.033;simUpdate(dt||.033);}};
function gFindBiome(b){
  let best=null,bd=1e9;
  for(let z=16;z<WZ-16;z+=3)for(let x=16;x<WX-16;x+=3){
    if(biomeMap[x+z*WX]!==b)continue;
    let ok=true;for(const [dx,dz] of [[10,0],[-10,0],[0,10],[0,-10]])if(biomeMap[x+dx+(z+dz)*WX]!==b)ok=false;
    if(!ok)continue;
    const d=Math.abs(Math.hypot(x-WX/2,z-WZ/2)-60);
    if(d<bd){bd=d;best=[x,z];}
  }
  return best||[WX>>1,WZ>>1];
}
function gFly(x,z,up,yw,pt,warm){
  inv.gear.glider=1;G.interT=40;enemies=[];P.hp=100;
  resetPlayer(x+.5,groundFeet(x,z)+up,z+.5);P.airJumps=0;yaw=yw;pitch=0;
  meshSome(9000,P.x,P.z);
  keys.Space=true;step(warm||40);pitch=pt||0;step(14);
}
const GSC={
  flug(){const p=gFindBiome(BIOME.MEADOW);G.dayT=.2;gFly(p[0],p[1],26,.8,-.02);},
  aufwind(){
    const p=gFindBiome(BIOME.ASH);G.dayT=.2;
    let b=null,bd=1e9;
    for(let i=0;i<blocks.length;i+=5)if(blocks[i]===B.LAVA){const q=idxToXYZ(i);if(getB(q[0],q[1]+1,q[2])!==B.AIR)continue;const d=Math.hypot(q[0]-p[0],q[2]-p[1]);if(d<bd){bd=d;b=q;}}
    const q=b||[p[0],0,p[1]];
    inv.gear.glider=1;G.interT=40;enemies=[];
    resetPlayer(q[0]+.5,q[1]+11,q[2]+.5);P.airJumps=0;yaw=.8;pitch=0;meshSome(9000,P.x,P.z);
    keys.Space=true;step(30);P.x=q[0]+.5;P.z=q[2]+.5;for(let i=0;i<25;i++){P.x=q[0]+.5;P.z=q[2]+.5;step(1);}pitch=-.25;step(1);P.x=q[0]+.5;P.z=q[2]+.5;
  },
  sturz(){const p=gFindBiome(BIOME.SNOW);G.dayT=.3;gFly(p[0],p[1],40,2.2,-.8,30);yaw+=.5;step(6);},
  mitspieler(){
    const p=gFindBiome(BIOME.MEADOW);G.dayT=.22;
    P.x=p[0]+.5;P.z=p[1]+.5;P.y=groundFeet(p[0],p[1])+7;yaw=.6;pitch=.12;meshSome(9000,P.x,P.z);P.vx=P.vy=P.vz=0;
    const fx=-Math.sin(yaw),fz=-Math.cos(yaw),rx=Math.cos(yaw),rz=-Math.sin(yaw);
    const mk=(id,nm,d,r,h,yw,pt,gr)=>{const o=newRemote(id,nm);o.x=o.tx=P.x+fx*d+rx*r;o.z=o.tz=P.z+fz*d+rz*r;o.y=o.ty=P.y+h;o.yaw=yw;o.pitch=pt;o.fl=FLAG.GLIDE;o.gr=gr;o.w='rifle';NET.players.set(id,o);NET.names.set(id,nm);};
    mk(2,'Mira',7,-1.6,1.2,yaw+1.2,-.1,0);mk(3,'Jonas',11,3.2,2.6,yaw-2.3,-.35,-1.6);mk(4,'Lena',16,-5,4.5,yaw+.2,.1,1.2);
  },
  geraete(){GSC.flug();keys.Space=false;P.gliding=false;openInventory('gear');},
  automat(){GSC.flug();keys.Space=false;P.gliding=false;inv.gear={};PR.shards=140;openInventory('shop',true);},
  steuerung(){state='paused';showScreen('controls');}
};
window.addEventListener('load',()=>setTimeout(()=>{
  try{
    NET.mode='solo';NET.id=1;beginRun(20261209,null,'waves');meshSome(9000,P.x,P.z);loadCb=null;enterPlay();
    document.getElementById('banner').style.display='none';
    loot=[];
    GSC[SC]();
    for(const c of chunks)if(c.dirty)meshChunk(c);
  }catch(e){document.getElementById('__out').textContent='ERR '+e.message+'\n'+e.stack;document.getElementById('__out').style.cssText='position:fixed;z-index:999;top:0;left:0;background:#000;color:#f66;font:14px monospace';}
  window.simUpdate=function(){};            /* Szene einfrieren, nur noch zeichnen */
},600));
