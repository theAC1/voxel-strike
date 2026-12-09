'use strict';
/* ---------------- Gemeinsamer Spielzustand ----------------
   Die Simulation mutiert diese Objekte bewusst direkt (Spielschleife, 60 Hz). */
let state='menu';                    /* menu | loading | playing | paused | over */
let worldReady=false;
let time=0,lastDt=0.016;

/* Einstellungen (werden in localStorage gespeichert) */
const SET={sens:1,fov:80,vol:.7,dist:150,bloom:true,scale:1,bob:true,name:'Spieler',autosave:true};

/* Kamera */
let yaw=0,pitch=0,kick=0,kickYaw=0,shake=0,camRoll=0,fovCur=80,fovPunch=0,bobU=0,walkPhase=0,landDip=0;
let eyeX=0,eyeY=0,eyeZ=0;
const viewDir=[0,0,-1],rightV=[1,0,0],upV=[0,1,0];
let lastMVP=null;

/* Spieler */
const P={x:0,y:0,z:0,vx:0,vy:0,vz:0,hw:.3,hh:1.8,eye:1.62,grounded:false,hp:100,armor:0,dead:false,respawnT:0,
  crouchHeld:false,sliding:false,slideT:0,slideCd:0,airJumps:1,coyote:0,jumpBuf:0,wallT:0,wallNx:0,wallNz:0,
  dashT:0,dashCd:0,dashX:0,dashZ:0,wantDash:false,inWater:false,headWater:false,lastHitT:-99,sprinting:false,
  grapple:{on:false,x:0,y:0,z:0,t:0,cd:0},flashlight:false,spawnX:0,spawnY:0,spawnZ:0,
  burnT:0,slowT:0,poisonT:0,dotT:0,prickT:0,onIce:false,onMud:false,onLava:false,biome:0};

/* Inventar */
const inv={weapons:{},cur:'pistol',last:'pick',throw:{frag:2,molotov:1,frost:0},thr:'frag',mats:{}};
/* Fortschritt: Stufe, Erfahrung, Fähigkeitspunkte, Splitter (Währung), Medikits, Schildzellen, laufende Segen */
const PR={lvl:1,xp:0,pts:0,perks:{},shards:0,med:1,cell:0,buffs:{},useCd:0};
/* Laufzeitzustand der Waffe in der Hand */
const W={cd:0,reloading:false,reloadT:0,reloadMax:1,swing:0,recoil:0,switchT:0,flash:0,bloom:0,zoom:0,zlvl:0,grenCd:0,aimThrow:false,
  mineKey:-1,mineP:0,muzzle:[0,0,0]};
const build={on:false,mat:0,shape:0,cd:0,cells:[],rot:0};

/* Welt-Objekte */
let enemies=[],projs=[],loot=[],particles=[],tracers=[],lights=[],timers=[],fires=[];
const shrineCd=new Map();           /* idx -> Spielzeit, ab der der Schrein wieder bereit ist (nur Authority) */
let nextEnemyId=1,nextLootId=1,nextProjId=1;
const blockDmg=new Map();

/* Partie */
const G={wave:0,waveState:'inter',interT:12,queue:[],spawnT:0,waveHit:false,dayT:.07,
  score:0,kills:0,combo:0,comboT:0,maxCombo:0,multiT:0,multiN:0,bossId:0,over:false,
  stats:{shots:0,hits:0,heads:0,built:0,mined:0,looted:0,dmgTaken:0,time:0}};

/* Eingabe */
const keys={};
let firing=false,fireEdge=false,aiming=false;

/* Effekte am Bildschirm */
let vig=0,hitDirT=0,hitDirA=0;

function resetRunState(){
  enemies=[];projs=[];loot=[];particles=[];tracers=[];lights=[];timers=[];fires=[];blockDmg.clear();shrineCd.clear();
  nextEnemyId=1;nextLootId=1;nextProjId=1;
  Object.assign(G,{wave:0,waveState:'inter',interT:12,queue:[],spawnT:0,waveHit:false,dayT:.07,
    score:0,kills:0,combo:0,comboT:0,maxCombo:0,multiT:0,multiN:0,bossId:0,over:false,
    stats:{shots:0,hits:0,heads:0,built:0,mined:0,looted:0,dmgTaken:0,time:0}});
  Object.assign(W,{cd:0,reloading:false,reloadT:0,swing:0,recoil:0,switchT:0,flash:0,bloom:0,zoom:0,zlvl:0,grenCd:0,aimThrow:false,mineKey:-1,mineP:0});
  Object.assign(PR,{lvl:1,xp:0,pts:0,perks:{},shards:0,med:1,cell:0,buffs:{},useCd:0});
  Object.assign(build,{on:false,mat:0,shape:0,cd:0,cells:[],rot:0});
  kick=0;kickYaw=0;shake=0;camRoll=0;fovPunch=0;vig=0;firing=false;fireEdge=false;aiming=false;
}
