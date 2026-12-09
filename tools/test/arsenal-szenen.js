/* Bildschirmfotos zu Issue #8 (Muster wie szenen.js). Aufruf:
     sed "s/__SC__/leiste/" tools/test/arsenal-szenen.js > tools/test/.out/sc.js && tools/test/run.sh tools/test/.out/sc.js shot tools/test/.out/leiste.png 6000
   Szenen: leiste (elf Plätze, Flammenstrahl) · tesla (Blitzkette) · holo (Marken im Visier, Ladebalken) · armbrust (Visier, Bolzen) · saege · gast (Mitspieler mit Strahl und Ladung) */
const SC='__SC__';
window.isPointerLocked=()=>true;
const step=(n,dt)=>{for(let i=0;i<n;i++){time+=dt||.033;simUpdate(dt||.033);}};
function stand(x,z,up,yw,pt){P.x=x+.5;P.z=z+.5;P.y=groundFeet(x,z)+(up||0);P.vx=P.vy=P.vz=0;yaw=yw||0;pitch=pt||0;meshSome(8000,P.x,P.z);}
function foe(ty,dist,ang,v){
  const a=yaw+(ang||0),x=P.x-Math.sin(a)*dist,z=P.z-Math.cos(a)*dist;
  const e=makeEnemy(ty,x,groundFeet(x|0,z|0),z,false,v||0);e.yaw=Math.atan2(P.x-x,P.z-z);e.speed=0;e.dmg=0;e.cd=99;e.t2=e.t3=e.t4=99;e.hp=e.maxHp=5000;
  enemies.push(e);return e;
}
function base(cur){
  G.dayT=.22;G.wave=9;G.waveState='combat';G.queue=new Array(9).fill('walker');G.spawnT=999;G.score=12480;G.kills=41;G.combo=6;G.comboT=4;
  for(const id of WEAPON_ORDER)inv.weapons[id]=newWeapon(id,id==='tesla'?3:1,null,0);
  PR.lvl=4;PR.xp=120;PR.shards=86;P.armor=45;P.hp=82;
  stand(WX/2+3,WZ/2+3,0,.6,-.04);
  switchWeapon(cur);step(12);
}
const SCN={
  leiste(){base('flame');foe('walker',4.5,-.12);foe('runner',5.5,.1);foe('walker',6,.2,3);firing=true;step(6);for(let i=0;i<16;i++){render();step(1);}},     /* render: Mündung der Waffe nachführen */
  tesla(){base('tesla');foe('shield',7,0);foe('walker',9,.35);foe('runner',9,-.4);foe('walker',12,.1);foe('spitter',13,-.2);firing=true;step(26);firing=false;step(2);},
  holo(){base('tesla');foe('shield',7,0);foe('walker',9,.35);foe('runner',9,-.4);foe('walker',12,.1);foe('spitter',13,-.2);aiming=true;step(20);firing=true;step(14);},
  armbrust(){base('xbow');const e=foe('walker',9,0);foe('brute',16,.25);pitch=-.02;firing=true;fireEdge=true;step(2);firing=false;step(12);
    pitch=-.3;yaw+=.35;inv.weapons.xbow.mag=1;W.reloading=false;W.cd=0;firing=true;fireEdge=true;step(2);firing=false;step(30);yaw-=.35;pitch=-.04;
    inv.weapons.xbow.mag=1;W.reloading=false;aiming=true;step(20);},
  saege(){base('saw');foe('runner',1.9,0);firing=true;step(14);},
  gast(){base('pistol');NET.mode='host';NET.id=1;NET.ws={readyState:1,send(){},close(){}};
    const add=(id,w,ang,d,yw)=>{onNetMessage({t:'join',from:id,name:'Gast '+id});const a=yaw+ang;
      onNetMessage({t:'p',from:id,d:[P.x-Math.sin(a)*d,P.y,P.z-Math.cos(a)*d,yw,0,w,FLAG.FIRE,80,0,0,1]});};
    add(2,'flame',-.35,6,yaw-1.5);add(3,'tesla',.1,5,yaw+1.2);add(4,'saw',.45,4.5,yaw+2.4);step(40);
    arsZap([P.x-Math.sin(yaw)*8,P.y+1.4,P.z-Math.cos(yaw)*8,P.x-Math.sin(yaw+.4)*11,P.y+1.2,P.z-Math.cos(yaw+.4)*11,P.x-Math.sin(yaw-.2)*14,P.y+1.6,P.z-Math.cos(yaw-.2)*14]);step(2);}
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
