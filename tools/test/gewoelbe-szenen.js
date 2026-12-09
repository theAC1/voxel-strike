/* Bildschirmfotos zu den Gewölben (Issue #11). SC wird vor dem Aufruf eingesetzt:
   sed "s/__SC__/eingang/" tools/test/gewoelbe-szenen.js > tools/test/.out/g.js && tools/test/run.sh tools/test/.out/g.js shot tools/test/.out/gewoelbe-eingang.png 6000
   Szenen: eingang · eingang1 … eingang4 (die vier Gewölbe der Welt) · treppe · kampf · fallen · dunkel · vorrat · waechter · schatz · karte · karteoben */
const SC='__SC__';
window.isPointerLocked=()=>true;
const step=(n,dt)=>{for(let i=0;i<n;i++){time+=dt||.033;simUpdate(dt||.033);}};
const GS={i:0,V:null,S:null};
/* Spieler auf (x,z) mit den Füssen auf y stellen und auf (tx,ty,tz) blicken */
function gView(x,y,z,tx,ty,tz){
  resetPlayer(x,y,z);
  const dx=tx-x,dy=ty-(y+P.eye),dz=tz-z;
  yaw=Math.atan2(-dx,-dz);pitch=Math.atan2(dy,Math.hypot(dx,dz));
  meshSome(9000,P.x,P.z);
}
const gRoom=k=>GS.V.rooms.find(R=>R.k===k);
const gKill=()=>{for(const e of enemies.slice())if(!e.dead)damageEnemy(e,1e7,false,0,0,1,0);};
/* Räume bis vor Raum n räumen, ohne dass Beute liegen bleibt */
function gClear(n){
  const V=GS.V,S=GS.S;
  for(let r=0;r<n;r++){
    const R=V.rooms[r];
    resetPlayer(R.cx+.5,R.y0,R.cz+.5);step(14);
    for(let k=0;S.a===r&&k<300;k++){step(8);P.x=R.cx+.5;P.z=R.cz+.5;P.y=R.y0;P.hp=maxHp();gKill();}
    enemies=[];
  }
  loot=[];P.hp=maxHp();P.armor=50;P.poisonT=P.burnT=P.slowT=0;fires=[];projs=[];
}
/* Standort knapp hinter der Tür zum Eingang hin, Blick in den Raum */
function gDoorView(R,up,side){
  const D=R.doors[0],u=D.u,h=u[0]?R.hx:R.hz;
  gView(R.cx+.5+u[0]*(h-.8)-u[1]*(side||0),R.y0,R.cz+.5+u[1]*(h-.8)+u[0]*(side||0),R.cx+.5,R.y0+(up===undefined?.9:up),R.cz+.5);
}
function gEntrance(i){
  const V=vaults[i],d=V.d,pp=[-d[1],d[0]];
  G.dayT=.2;
  const T=[V.ent[0]-d[0]*2,V.f+1.6,V.ent[2]-d[1]*2];
  let best=null;                                                      /* Standort mit freiem Blick auf den Stollenmund suchen */
  for(const q of [[10,5],[10,-5],[12,0],[8,3],[8,-3],[14,6],[14,-6],[7,0],[6,2],[6,-2]]){
    const x=V.ent[0]+d[0]*q[0]+pp[0]*q[1],z=V.ent[2]+d[1]*q[0]+pp[1]*q[1],y=groundFeet(Math.floor(x),Math.floor(z));
    if(y>SEA&&Math.abs(y-V.f)<5&&!overlaps(x,y,z,.3,1.8)&&lineOfSight(x,y+1.6,z,V.ent[0],V.f+1.6,V.ent[2])){best=[x,y,z];break;}
  }
  if(!best)best=[V.ent[0]+d[0]*7,V.f+2,V.ent[2]+d[1]*7];
  gView(best[0],best[1]+.1,best[2],T[0],T[1],T[2]);
  step(20);
}
const GSC={
  eingang(){gEntrance(GS.i);},
  eingang1(){gEntrance(0);},eingang2(){gEntrance(1);},eingang3(){gEntrance(2);},eingang4(){gEntrance(3);},
  treppe(){
    const V=GS.V,d=V.d,q=V.st.Q-5;
    gView(V.st.x+.5+d[0]*q,V.fy+Math.max(0,q-2)+1,V.st.z+.5+d[1]*q,V.st.x+.5+d[0]*2,V.fy+2,V.st.z+.5+d[1]*2);step(12);
  },
  kampf(){
    const R=gRoom('combat');
    gClear(R.i);gDoorView(R,1.1,-2);
    P.x=R.cx+.5+R.doors[0].u[0]*2;P.z=R.cz+.5+R.doors[0].u[1]*2;step(55);
    gView(P.x,R.y0,P.z,R.cx+.5-R.doors[0].u[0]*2,R.y0+1.1,R.cz+.5-R.doors[0].u[1]*2);P.hp=74;
  },
  fallen(){
    const R=gRoom('trap');
    gClear(R.i);gDoorView(R,-.6);step(6);
    for(const t of GS.V.traps){const dv=devs.get(t[0]);if(dv&&dv.k==='flamer'&&Math.abs(dv.x-R.cx)<7&&Math.abs(dv.z-R.cz)<7){dv.cd=9;spawnFire(dv.x+DEV_DIR[dv.d][0]*1.4,dv.y-.3,dv.z+DEV_DIR[dv.d][1]*1.4,1.15,9,-1,1);spawnFire(dv.x+DEV_DIR[dv.d][0]*3.2,dv.y-.3,dv.z+DEV_DIR[dv.d][1]*3.2,1.15,9,-1,1);break;}}
    P.hp=maxHp();
  },
  dunkel(){
    const R=gRoom('dark'),D=R.doors[0],u=D.u,h=u[0]?R.hx:R.hz;
    gClear(R.i);
    gView(R.cx+.5+u[0]*(h-.5),R.y0,R.cz+.5+u[1]*(h-.5),R.cx+.5,R.y0+1,R.cz+.5);
    P.flashlight=true;step(34);P.hp=maxHp();
  },
  vorrat(){const R=gRoom('store');gClear(R.i);gDoorView(R,.5);step(8);},
  waechter(){
    const R=gRoom('guard'),u=R.doors[0].u;
    gClear(R.i);
    gView(R.cx+.5+u[0]*2,R.y0,R.cz+.5+u[1]*2,R.cx+.5-u[0]*2,R.y0+1.6,R.cz+.5-u[1]*2);
    step(70);
    const e=enemies.find(q=>q.vg);
    if(e){e.x=R.cx+.5-u[0]*2.5;e.z=R.cz+.5-u[1]*2.5;e.va=5;e.cd=5;e.speed=0;e.hp=e.maxHp*.72;e.yaw=Math.atan2(u[0],u[1]);}
    FX.vtPool({x:R.cx+.5-u[0]*.5-u[1]*2,y:R.y0,z:R.cz+.5-u[1]*.5+u[0]*2});
    gView(R.cx+.5+u[0]*3,R.y0,R.cz+.5+u[1]*3,R.cx+.5-u[0]*2.5,R.y0+1.9,R.cz+.5-u[1]*2.5);step(2);P.hp=maxHp();
  },
  schatz(){
    const V=GS.V,R=gRoom('treasure'),p=idxToXYZ(V.chest),u=R.doors[0].u;
    gClear(R.i);
    gView(p[0]+.5+u[0]*2.6,R.y0,p[2]+.5+u[1]*2.6,p[0]+.5,p[1]+.55,p[2]+.5);step(6);
  },
  /* Minikarte unter Tage: mehrere Räume besucht, einer läuft, die Schatzkammer noch zu */
  karte(){
    const V=GS.V,R=gRoom('guard');
    gClear(R.i);
    const u=R.doors[0].u;
    gView(R.cx+.5+u[0]*2,R.y0,R.cz+.5+u[1]*2,R.cx+.5-u[0]*3,R.y0+1.4,R.cz+.5-u[1]*3);step(60);
    P.hp=maxHp();
    UI.minimap.style.cssText='width:450px;height:450px';                /* dreifach vergrössert, damit der Grundriss im Bild lesbar ist */
  },
  karteoben(){
    const V=GS.V;
    for(const S of G.vaults)S.e=1;
    G.vaults[(GS.i+1)%4].o=1;
    gEntrance(GS.i);
    UI.minimap.style.cssText='width:450px;height:450px';
  }
};
window.addEventListener('load',()=>setTimeout(()=>{
  try{
    NET.mode='solo';NET.id=1;beginRun(1,null,'waves');meshSome(9000,P.x,P.z);loadCb=null;enterPlay();
    G.interT=9999;loot=[];
    GS.i=vaults.findIndex(V=>['combat','trap','dark'].every(k=>V.rooms.some(R=>R.k===k)));
    GS.V=vaults[GS.i];GS.S=G.vaults[GS.i];
    GSC[SC]();
    document.getElementById('banner').style.display='none';
    for(let k=0;k<40;k++)fire('frame',.1);                              /* Dunkelheit einschwingen */
    for(const c of chunks)if(c.dirty)meshChunk(c);
  }catch(e){document.getElementById('__out').textContent='ERR '+e.message+'\n'+e.stack;document.getElementById('__out').style.cssText='position:fixed;z-index:999;top:0;left:0;background:#000;color:#f66;font:14px monospace';}
  window.simUpdate=function(){};            /* Szene einfrieren, nur noch zeichnen */
},600));
