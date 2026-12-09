/* Bildschirmfotos der Wetter-Ereignisse: SC = Kennung aus EVENTS, mit angehängter 0 dieselbe Stelle ohne Ereignis.
   Aufruf: sed "s/__SC__/sand/" tools/test/wetter-szenen.js > tools/test/.out/wb.js && tools/test/run.sh tools/test/.out/wb.js shot bild.png 6000 */
const SC='__SC__';
window.isPointerLocked=()=>true;
const step=(n,dt)=>{for(let i=0;i<n;i++){time+=dt||.033;simUpdate(dt||.033);}};
function findBiome(b,minR,rough){
  let best=null,bd=1e9;
  for(let z=14;z<WZ-14;z+=2)for(let x=14;x<WX-14;x+=2){
    if(biomeMap[x+z*WX]!==b)continue;
    let ok=true;for(const [dx,dz] of [[8,0],[-8,0],[0,8],[0,-8]])if(biomeMap[x+dx+(z+dz)*WX]!==b)ok=false;
    if(!ok||surfaceFeet(x,z)<=SEA)continue;
    for(let dz=-5;dz<=5&&ok&&!rough;dz++)for(let dx=-5;dx<=5;dx++)if(surfaceFeet(x+dx,z+dz)!==groundFeet(x+dx,z+dz)||Math.abs(groundFeet(x+dx,z+dz)-groundFeet(x,z))>2){ok=false;break;}   /* frei von Bäumen, eben */
    if(!ok)continue;
    const d=Math.abs(Math.hypot(x-WX/2,z-WZ/2)-(minR||50));
    if(d<bd){bd=d;best=[x,z];}
  }
  return best||(rough?null:findBiome(b,minR,true));
}
function foe(ty,dist,ang,v,el){
  const a=yaw+(ang||0),x=P.x-Math.sin(a)*dist,z=P.z-Math.cos(a)*dist;
  const e=makeEnemy(ty,x,groundFeet(x|0,z|0)+(ENEMY[ty].fly?3.5:0),z,!!el,v||0);e.yaw=Math.atan2(P.x-x,P.z-z);e.speed=0;e.dmg=0;e.cd=1e9;e.t2=e.t3=e.t4=1e9;
  enemies.push(e);return e;
}
window.addEventListener('load',()=>setTimeout(()=>{
  try{
    NET.mode='solo';NET.id=1;beginRun(20261209,null,'waves');meshSome(9000,P.x,P.z);loadCb=null;enterPlay();
    document.getElementById('banner').style.display='none';
    loot=[];
    const flash=/blitz/.test(SC),id=SC.replace(/0$|blitz$/g,''),on=!/0$/.test(SC),E=EVENTS[id];
    const p=findBiome(id==='blood'?BIOME.MEADOW:E.biome[0],40);
    G.dayT=id==='blood'?.57:.22;G.wave=3;G.waveState='combat';G.queue=new Array(9).fill('walker');G.spawnT=1e9;G.score=12480;G.kills=41;
    for(const w of ['rifle','shotgun'])inv.weapons[w]=newWeapon(w,w==='rifle'?2:1,null,1);
    switchWeapon('rifle');PR.lvl=4;PR.xp=120;PR.shards=86;P.armor=45;P.hp=1e6;
    /* Blick über offenes Gelände: unter vier Richtungen die mit der weitesten freien Sicht */
    let best=0,bd=-1;
    for(let k=0;k<8;k++){const a=k*Math.PI/4;let d=0;for(;d<60;d+=2){const x=Math.floor(p[0]-Math.sin(a)*d),z=Math.floor(p[1]-Math.cos(a)*d);if(x<4||z<4||x>WX-5||z>WZ-5||Math.abs(surfaceFeet(x,z)-surfaceFeet(p[0],p[1]))>5)break;}if(d>bd){bd=d;best=a;}}
    P.x=p[0]+.5;P.z=p[1]+.5;P.y=surfaceFeet(p[0],p[1]);P.vx=P.vy=P.vz=0;yaw=best;pitch=id==='blood'?.3:(id==='storm'?.12:.04);
    if(id==='blood'){const a=G.dayT*Math.PI*2;yaw=Math.atan2(Math.cos(a),.35);}       /* zum Mond schauen */
    meshSome(9000,P.x,P.z);
    foe('walker',6,-.3,on?E.variant:0);foe('runner',11,.12,on?E.variant:0);foe('shield',17,-.08);foe('brute',24,.2);foe('walker',32,-.16);foe('phantom',44,.04);
    if(on){G.event=id;wx.id=id;G.eventT=1;wx.boltT=wx.rockT=1e9;}
    step(100);
    if(on&&id==='storm'){
      const at=(d,a)=>{const x=Math.floor(P.x-Math.sin(yaw+a)*d),z=Math.floor(P.z-Math.cos(yaw+a)*d);return {x:x+.5,y:hTop[x+z*WX]+1,z:z+.5};};
      onFx(Object.assign({k:'wxw',r:3},at(9,.28)));step(14);
      if(flash){onFx(Object.assign({k:'wxb'},at(22,-.2)));step(3);}
    }
    if(on&&id==='ash'){
      const at=(d,a)=>{const x=P.x-Math.sin(yaw+a)*d,z=P.z-Math.cos(yaw+a)*d;return [x,hTop[Math.floor(x)+Math.floor(z)*WX]+1,z];};
      const f=at(9,-.25);rockHit(f[0],f[1],f[2]);step(25);
      for(const [d,a] of [[12,.2],[16,-.05],[8,.42]]){const q=at(d,a);onFx({k:'wxa',x:q[0],y:q[1],z:q[2]});step(8);}
    }
    P.hp=82;
    for(const c of chunks)if(c.dirty)meshChunk(c);
    updateHUD(.03);hudSlow();drawMinimap();
  }catch(e){document.getElementById('__out').textContent='ERR '+e.message+'\n'+e.stack;document.getElementById('__out').style.cssText='position:fixed;z-index:999;top:0;left:0;background:#000;color:#f66;font:14px monospace';}
  window.simUpdate=function(){};            /* Szene einfrieren, nur noch zeichnen */
},600));
