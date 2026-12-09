/* Bildschirmfotos zur Kernverteidigung (Issue #2). SC wird vor dem Aufruf eingesetzt:
   sed "s/__SC__/reaktor/" tools/test/kern-szenen.js > tools/test/.out/k.js && tools/test/run.sh tools/test/.out/k.js shot tools/test/.out/kern-reaktor.png 6000
   Szenen: reaktor · geraete · bauleiste · angriff · kern · sieg · niederlage */
const SC='__SC__';
window.isPointerLocked=()=>true;
const step=(n,dt)=>{for(let i=0;i<n;i++){time+=dt||.033;simUpdate(dt||.033);}};
/* Gerät ohne Kauf hinstellen (wie der Host nach einem geprüften Wunsch) */
function kPut(k,x,y,z,d){
  const D=DEVICES[k];
  DV.next={o:1,d:d|0,u:D.flat?getB(x,y,z):0};DV.grant=true;
  emitEv('edits',{l:[bIdx(x,y,z),D.b]});
  DV.grant=false;DV.next=null;
}
/* Blick vom Punkt (x,z) in Augenhöhe h auf den Reaktor */
function kView(dx,dz,h,pt){
  const x=CR.x+.5+dx,z=CR.z+.5+dz;
  resetPlayer(x,surfaceFeet(Math.floor(x),Math.floor(z))+(h||0),z);
  yaw=Math.atan2(-(CR.x+.5-x),-(CR.z+.5-z));pitch=pt||0;
  meshSome(9000,P.x,P.z);
}
/* Reihe von Geräten quer vor dem Reaktor, auf der Seite sx/sz */
function kRow(sx,sz){
  const y=CR.y,px=-sz,pz=sx,at=(a,s)=>[CR.x+sx*a+px*s,CR.z+sz*a+pz*s];
  const g=(a,s)=>{const p=at(a,s);return [p[0],groundFeet(p[0],p[1]),p[1]];};
  let q=g(5,-3);kPut('flamer',q[0],q[1],q[2],sx?(sx>0?0:2):(sz>0?1:3));
  q=g(5,-1);kPut('frost',q[0],q[1],q[2],0);
  q=g(5,1);kPut('tesla',q[0],q[1],q[2],0);
  q=g(5,3);kPut('turret',q[0],q[1],q[2],0);
  for(const s of [-2,-1,0])for(const a of [7,8]){q=g(a,s);kPut('spikes',q[0],q[1]-1,q[2],0);}
  for(const s of [1,2,3]){q=g(7,s);kPut('mine',q[0],q[1]-1,q[2],0);}
  return y;
}
const KSC={
  reaktor(){G.dayT=.22;kView(-9,-7,0,-.02);step(20);},
  geraete(){
    G.dayT=.2;
    const d=coreDirs(1),a=coreAngle(d.l[0]),sx=Math.round(Math.cos(a)),sz=Math.round(Math.sin(a))&&!sx?Math.round(Math.sin(a)):0;
    kRow(sx||0,sx?0:(sz||1));
    kView((sx||0)*11-(sx?0:3),(sx?0:(sz||1))*11-(sx?3:0),2,-.36);
    devs.forEach(v=>{if(v.k==='tesla')v.hp=55;});
    step(10);
  },
  bauleiste(){
    G.dayT=.2;PR.shards=90;inv.mats[B.METAL]=9;inv.mats[B.TURRET]=1;
    kView(-6,-5,0,-.35);build.on=true;build.mat=5;step(12);
  },
  angriff(){
    G.dayT=.24;PR.shards=75;CR.up.cap=1;
    const d=coreDirs(1),a=coreAngle(d.l[0]),sx=Math.round(Math.cos(a)),sz=sx?0:Math.round(Math.sin(a))||1;
    kRow(sx,sz);
    G.interT=0;step(3);P.hp=1e6;
    kView(sx*3-sz*9,sz*3+sx*9,3,-.3);yaw-=.5*(sx||sz);
    let i=0;
    for(const ty of ['walker','walker','runner','walker','brute','crawler','crawler','walker','shield','spitter']){
      const r=9+i*.9,s=(i%5-2)*1.3,x=CR.x+.5+sx*r-sz*s,z=CR.z+.5+sz*r+sx*s;
      enemies.push(makeEnemy(ty,x,groundFeet(Math.floor(x),Math.floor(z)),z,false,i===3?3:0));i++;
    }
    CR.hp=640;CR.up.shield=1;CR.sh=90;
    step(26);P.hp=100;
  },
  kern(){G.dayT=.2;PR.shards=260;CR.up.armor=1;CR.up.cap=2;CR.hp=930;G.wave=3;kRow(1,0);kView(-5,-4,0,-.1);step(4);openInventory('core');},
  sieg(){G.dayT=.2;G.wave=20;G.score=48210;G.kills=612;CR.up.armor=3;CR.up.cap=3;CR.up.shield=1;CR.hp=1380;CR.max=1750;kRow(1,0);kView(-8,-6,0,-.05);step(4);handleEv('coreWin',{n:20});},
  niederlage(){G.dayT=.6;G.wave=7;G.score=9120;kView(-8,-6,0,-.05);step(4);CR.hp=30;coreDamage(50);}
};
window.addEventListener('load',()=>setTimeout(()=>{
  try{
    NET.mode='solo';NET.id=1;beginRun(20261209,null,'core');meshSome(9000,P.x,P.z);loadCb=null;enterPlay();
    document.getElementById('banner').style.display='none';
    loot=[];
    KSC[SC]();
    for(const c of chunks)if(c.dirty)meshChunk(c);
  }catch(e){document.getElementById('__out').textContent='ERR '+e.message+'\n'+e.stack;document.getElementById('__out').style.cssText='position:fixed;z-index:999;top:0;left:0;background:#000;color:#f66;font:14px monospace';}
  window.simUpdate=function(){};            /* Szene einfrieren, nur noch zeichnen */
},600));
