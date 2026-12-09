/* Bildschirmfotos zur Expedition (Issue #3). SC wird vor dem Aufruf eingesetzt:
   sed "s/__SC__/lager/" tools/test/expedition-szenen.js > tools/test/.out/e.js && tools/test/run.sh tools/test/.out/e.js shot tools/test/.out/exp-lager.png 6000
   Szenen: lager · tafel · werkbank · nest · kopfgeld · kristall · traeger · abwurf · mast · boss · beutel · nacht · abrechnung */
const SC='__SC__';
window.isPointerLocked=()=>true;
const step=(n,dt)=>{for(let i=0;i<n;i++){time+=dt||.033;simUpdate(dt||.033);}};
let rs=4711;Math.random=()=>{rs=(rs*1664525+1013904223)>>>0;return rs/4294967296;};
addMod('dmgIn',()=>0);
/* Spieler d Meter vor einen Punkt stellen (auf der Seite zum Lager, seitlich um `side` versetzt) und hinsehen */
function eLook(x,y,z,d,up,side){
  let dx=EXP.camp.x-x,dz=EXP.camp.z-z;const l=Math.hypot(dx,dz)||1;dx/=l;dz/=l;
  const px=Math.floor(clamp(x+dx*d-dz*(side||0),4,WX-5)),pz=Math.floor(clamp(z+dz*d+dx*(side||0),4,WZ-5));
  P.x=px+.5;P.z=pz+.5;P.y=Math.max(groundFeet(px,pz),SEA)+(up||0);P.vx=P.vy=P.vz=0;
  if(overlaps(P.x,P.y,P.z,P.hw,1.8))P.y=surfaceFeet(px,pz)+(up||0);
  const ex=x-P.x,ey=y-(P.y+P.eye),ez=z-P.z;
  yaw=Math.atan2(-ex,-ez);pitch=Math.atan2(ey,Math.hypot(ex,ez));
  meshSome(9000,P.x,P.z);
}
function eTake(k,lv,rank){
  const X=G.exp;X.rep=RANKS[(rank||3)-1].rep+1;X.rank=rankOf(X.rep);X.oc=0;G.dayT=.18;EXP.pd=.18;
  X.offers=[expOffer(k,lv||2,expBiomes(),[])];
  const b=EXP.camp.bd;P.x=b[0]+2.5;P.z=b[2]+1.5;P.y=groundFeet(b[0]+2,b[2]+1);
  request('mTake',{i:0});
  return X.act;
}
/* ebener Platz ohne Bäume, r0–r1 Meter vom Lager */
function eFlat(r0,r1){
  for(let r=r0;r<=r1;r+=4)for(let a=0;a<6.28;a+=.2){
    const x=Math.round(EXP.camp.x+Math.cos(a)*r),z=Math.round(EXP.camp.z+Math.sin(a)*r);
    if(x<16||z<16||x>WX-16||z>WZ-16)continue;
    const y=groundFeet(x,z);let ok=y>SEA+1;
    for(let dx=-6;dx<=6&&ok;dx+=2)for(let dz=-6;dz<=6&&ok;dz+=2)if(Math.abs(groundFeet(x+dx,z+dz)-y)>1||surfaceFeet(x+dx,z+dz)!==groundFeet(x+dx,z+dz))ok=false;
    if(ok)return [x,z];
  }
  return [Math.round(EXP.camp.x+r0),Math.round(EXP.camp.z)];
}
const eOpen=(x,z,r)=>{let n=0,t=0;for(let dx=-r;dx<=r;dx+=2)for(let dz=-r;dz<=r;dz+=2){t++;if(surfaceFeet(Math.floor(x+dx),Math.floor(z+dz))===groundFeet(Math.floor(x+dx),Math.floor(z+dz)))n++;}return n/t;};
function eStock(){for(const k of RES_ORDER)inv.res[k]=2+((k.length*3)%6);inv.res.gland=0;inv.mats[B.GLASS]=4;inv.mats[B.METAL]=2;}
const ESC={
  lager(){const c=EXP.camp,s=c.sp,dx=(c.x-.5-s[0])/3,dz=(c.z-.5-s[1])/3,px=Math.round(s[0]-dx*5+dz*1.5),pz=Math.round(s[1]-dz*5-dx*1.5);G.dayT=.2;
    P.x=px+.5;P.z=pz+.5;P.y=groundFeet(px,pz);const ex=c.x-dx-P.x,ez=c.z-dz-P.z;yaw=Math.atan2(-ex,-ez);pitch=-.02;meshSome(9000,P.x,P.z);step(2);},
  tafel(){const X=G.exp;X.rep=8;X.rank=3;X.oc=1;X.day=2;expRollOffers();const a=eTake('nest',2,3);a.pts[3]=1;a.prog=1;expRollOffers();
    const b=EXP.camp.bd;P.x=b[0]+2.5;P.z=b[2]+1.5;step(2);openInventory('exm');},
  werkbank(){const X=G.exp;X.rep=8;X.rank=3;X.bp=['glider','tesla'];eStock();inv.weapons.rifle=newWeapon('rifle',1,null,0);switchWeapon('rifle');step(20);
    inv.weapons.rifle.ammoT='slow';inv.weapons.rifle.ammoN=34;const b=EXP.camp.bn;P.x=b[0]+2.5;P.z=b[2]+1.5;P.y=groundFeet(b[0]+2,b[2]+1);step(2);openInventory('exb');},
  nest(){const m=eTake('nest',2,2),p=m.pts;eLook(p[0]+.5,p[1]+1,p[2]+.5,9,1.2,2);step(8);
    for(let i=0;i<4;i++){eLook(p[0]+.5,p[1]+1,p[2]+.5,9,1.2,2);for(const e of enemies)if(e.type==='nest')e.t2=0;step(12);}
    eLook(p[0]+.5,p[1]+1,p[2]+.5,9,1.2,2);for(const e of enemies){e.cd=9;}step(1);},
  kopfgeld(){const m=eTake('bounty',2,2);eLook(m.x,m.y+1.5,m.z,10,.5,0);step(6);const e=EXP.el;
    if(e){e.speed=0;e.cd=9;eLook(e.x,e.y+e.hh*.6,e.z,8,.3,0);step(4);e.x=m.x;e.z=m.z;eLook(e.x,e.y+e.hh*.6,e.z,8,.3,0);step(1);}},
  kristall(){const m=eTake('geode',1,2),p=m.pts;eLook(p[0]+.5,p[1]+.5,p[2]+.5,6,.6,1.5);EXP.gd=1;step(2);},
  traeger(){const m=eTake('geode',1,2),p=m.pts;
    const o=newRemote(2,'Mira');NET.mode='host';NET.players.set(2,o);NET.names.set(2,'Mira');
    const dx=EXP.camp.x-p[0],dz=EXP.camp.z-p[2],l=Math.hypot(dx,dz);
    o.x=o.tx=p[0]+.5+dx/l*9;o.z=o.tz=p[2]+.5+dz/l*9;o.y=o.ty=groundFeet(Math.floor(o.x),Math.floor(o.z));o.w='rifle';o.yaw=Math.atan2(-dx,-dz);
    EXP.gd=1;request('mUse',{x:p[0],y:p[1],z:p[2]});m.st='carry';m.by=2;m.t=99;o.fl=FLAG.CARRY;G.exp.act=m;
    eLook(o.x,o.y+1.4,o.z,-6,.4,1.5);step(3);o.x=o.tx;o.z=o.tz;eLook(o.x,o.y+1.4,o.z,-6,.4,1.5);step(1);},
  abwurf(){let m=eTake('drop',2,3);for(let i=0;i<14&&eOpen(m.x,m.z,14)<.9;i++){request('mQuit',{});m=eTake('drop',2,3);}
    P.x=m.x;P.z=m.z;P.y=m.y;step(3);m.t=47;m.lim=96;
    for(let i=0;i<3;i++)expSpawn(pickRandom(EXP_BROOD[1]),{x:m.x,y:m.y,z:m.z},false,'exK');
    eLook(m.x,m.y+.4,m.z,19,6,0);step(2);m.t=47;},
  mast(){const m=eTake('mast',3,4),p=m.pts;eLook(p[0]+.5,p[1]+2,p[2]+.5,2,0,0);request('mUse',{x:p[0],y:p[1],z:p[2]});enemies=[];
    const q=[p[0],p[1],p[2]];eLook(q[0]+.5,q[1]+2.6,q[2]+.5,8,.6,2);step(2);enemies=[];},
  boss(){const X=G.exp;X.rep=18;X.rank=5;G.dayT=.2;EXP.pd=.2;expRollOffers();const b=EXP.camp.bd;P.x=b[0]+2.5;P.z=b[2]+1.5;request('mTake',{i:0});
    const m=X.act;eLook(m.x,m.y+3,m.z,16,.5,0);step(6);const e=EXP.el;if(e){e.speed=0;e.cd=9;eLook(e.x,e.y+e.hh*.55,e.z,14,.5,0);step(2);e.x=m.x;e.z=m.z;eLook(e.x,e.y+e.hh*.55,e.z,14,.5,0);step(1);}},
  beutel(){G.exp.rep=4;G.exp.rank=2;G.dayT=.2;const f=eFlat(34,70),x=f[0],z=f[1];
    P.x=x+.5;P.z=z+.5;P.y=groundFeet(x,z);inv.res={dust:3,frost:2};
    request('mBag',{c:{dust:3,frost:2}});setMarker('exbag',{x:P.x,y:P.y+1.2,z:P.z,text:'Dein Beutel',col:'#e0b060',until:time+300,edge:true});
    spawnLoot([{k:'res',b:'frost',n:1,vx:0,vz:0}],P.x+1.4,P.y+.4,P.z-1.2);spawnLoot([{k:'res',b:'ember',n:1,vx:0,vz:0}],P.x+2.2,P.y+.4,P.z+.6);
    spawnLoot([{k:'res',b:'gland',n:1,vx:0,vz:0}],P.x-1.5,P.y+.4,P.z+.9);spawnLoot([{k:'res',b:'dust',n:1,vx:0,vz:0}],P.x-.4,P.y+.4,P.z-1.8);
    const gy=P.y;P.x+=9;step(40);for(const l of loot){l.age=5;l.req=9;}eLook(x+.5,gy+.5,z+.5,5,.3,1);step(1);},
  nacht(){eTake('nest',1,3);G.dayT=.62;EXP.pd=.62;const f=eFlat(50,90),x=f[0],z=f[1];
    for(let i=0;i<50;i++){P.x=x+.5;P.z=z+.5;P.y=groundFeet(x,z);EXP.roamT=0;step(15);}
    enemies=enemies.filter(q=>Math.hypot(q.x-P.x,q.z-P.z)>7);
    let e=enemies[0];for(const q of enemies)if(Math.hypot(q.x-P.x,q.z-P.z)<Math.hypot(e.x-P.x,e.z-P.z))e=q;
    P.x=x+.5;P.z=z+.5;P.y=groundFeet(x,z);if(e){const ex=e.x-P.x,ez=e.z-P.z;yaw=Math.atan2(-ex,-ez);pitch=0;}meshSome(9000,P.x,P.z);step(1);},
  abrechnung(){const X=G.exp;X.rep=21;X.rank=5;X.n=11;X.day=7;X.fin=1;G.stats.time=3012;EXP.deaths=2;G.kills=186;EXP.sc=expScore();EXP.place=1;expShowEnd();}
};
window.addEventListener('load',()=>setTimeout(()=>{
  try{
    NET.mode='solo';NET.id=1;beginRun(20261209,null,'expedition');meshSome(9000,P.x,P.z);loadCb=null;enterPlay();
    document.getElementById('banner').style.display='none';
    loot=[];
    ESC[SC]();
    updateHUD(.25);updateHUD(.25);
    document.getElementById('banner').style.display='none';
    for(const c of chunks)if(c.dirty)meshChunk(c);
  }catch(e){document.getElementById('__out').textContent='ERR '+e.message+'\n'+e.stack;document.getElementById('__out').style.cssText='position:fixed;z-index:999;top:0;left:0;background:#000;color:#f66;font:14px monospace';}
  window.simUpdate=function(){};            /* Szene einfrieren, nur noch zeichnen */
},600));
