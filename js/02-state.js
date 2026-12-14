'use strict';
/* ---------------- Gemeinsamer Spielzustand ----------------
   Die Simulation mutiert diese Objekte bewusst direkt (Spielschleife, 60 Hz). */
let state='menu';                    /* menu | loading | playing | paused | over */
let worldReady=false;
let time=0,lastDt=0.016;

/* ---------- Erweiterungspunkte ----------
   Module (Modi, Relikte, Geräte, …) hängen sich hier ein, statt gemeinsame Funktionen zu ändern.
   on/fire    = Ereignisse ohne Rückgabe, z. B. 'update', 'kill', 'save' (Liste siehe js/24-modes.js)
   addMod/mod = Rechenwerte, die mehrere Module verändern dürfen, z. B. 'maxHp', 'price' */
const HOOKS={},MODS={};
function on(name,fn){(HOOKS[name]||(HOOKS[name]=[])).push(fn);}
function fire(name,a,b,c){const l=HOOKS[name];if(l)for(let i=0;i<l.length;i++)l[i](a,b,c);}
function addMod(name,fn){(MODS[name]||(MODS[name]=[])).push(fn);}
function mod(name,v,a,b){const l=MODS[name];if(l)for(let i=0;i<l.length;i++)v=l[i](v,a,b);return v;}
const gravNow=()=>mod('gravity',GRAV);     /* Schwerkraft für Spieler und Gegner */
const REQ={},EV={},FX={};                 /* weitere Wünsche fn(d,from), Ereignisse fn(d) und Effekte fn(d) */
const KEYDOWN={},KEYUP={},MOUSEDOWN={};   /* weitere Tasten: e.code -> fn(e) · Maustasten: e.button -> fn(e) */
const INTERACT=[],PROMPTS=[];             /* Taste E: fn() -> true, wenn behandelt · Hinweis unten: fn() -> Text oder '' */
const BUY={};                             /* weitere Automaten-Artikel: k -> fn() -> true, wenn geliefert (Eintrag in SHOP ergänzen) */
/* Bits im Spielerzustand, den Mitspieler sehen (o.fl) */
const FLAG={CROUCH:1,DEAD:2,DOWN:4,GLIDE:8,CARRY:16,DRONE:32,DRONE_OFF:64,FIRE:128};

/* Einstellungen (werden in localStorage gespeichert) */
const SET={sens:2,touchSens:2,fov:80,vol:.7,mus:.5,dist:200,bloom:true,scale:1,drs:false,bob:true,steady:false,name:'Spieler',autosave:true,adsToggle:false,touchMode:'auto',leftFire:true,vibrate:true,adsFire:false,aimAssist:true,gyro:'off',fpsCap:0};

/* Kamera */
let yaw=0,pitch=0,kick=0,kickYaw=0,shake=0,camRoll=0,fovCur=80,fovPunch=0,bobU=0,walkPhase=0,landDip=0;
let eyeX=0,eyeY=0,eyeZ=0;
const viewDir=[0,0,-1],rightV=[1,0,0],upV=[0,1,0];
let lastMVP=null;

/* Spieler */
const P={x:0,y:0,z:0,px:0,py:0,pz:0,peye:1.62,vx:0,vy:0,vz:0,hw:.3,hh:1.8,eye:1.62,grounded:false,hp:100,armor:0,dead:false,respawnT:0,
  crouchHeld:false,sliding:false,slideT:0,slideCd:0,airJumps:1,coyote:0,jumpBuf:0,wallT:0,wallNx:0,wallNz:0,
  dashT:0,dashCd:0,dashX:0,dashZ:0,wantDash:false,inWater:false,headWater:false,lastHitT:-99,sprinting:false,
  grapple:{on:false,x:0,y:0,z:0,t:0,cd:0},flashlight:false,spawnX:0,spawnY:0,spawnZ:0,
  burnT:0,slowT:0,poisonT:0,dotT:0,prickT:0,onIce:false,onMud:false,onLava:false,biome:0};

/* Inventar */
const inv={weapons:{},cur:'pistol',last:'pick',throw:{frag:2,molotov:1,frost:0},thr:'frag',mats:{},gear:{},res:{}};   /* gear = Geräte (Gleiter, Drohne) · res = Biom-Rohstoffe */
/* Fortschritt: Stufe, Erfahrung, Fähigkeitspunkte, Splitter (Währung), Medikits, Schildzellen, laufende Segen, Relikte */
const PR={lvl:1,xp:0,pts:0,perks:{},shards:0,med:1,cell:0,buffs:{},useCd:0,relics:{}};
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
const G={mode:'waves',wave:0,waveState:'inter',interT:12,queue:[],spawnT:0,waveHit:false,dayT:.07,event:'',eventT:0,
  score:0,kills:0,combo:0,comboT:0,maxCombo:0,multiT:0,multiN:0,bossId:0,over:false,
  stats:{shots:0,hits:0,heads:0,built:0,mined:0,looted:0,dmgTaken:0,time:0}};

/* Eingabe */
const keys={};
const touchIn={f:0,r:0,sprint:false};
let firing=false,fireEdge=false,aiming=false,aimEdge=false;

/* Effekte am Bildschirm */
let vig=0,hitDirT=0,hitDirA=0;

function resetRunState(){
  enemies=[];projs=[];loot=[];particles=[];tracers=[];lights=[];timers=[];fires=[];blockDmg.clear();shrineCd.clear();
  nextEnemyId=1;nextLootId=1;nextProjId=1;
  Object.assign(G,{wave:0,waveState:'inter',interT:12,queue:[],spawnT:0,waveHit:false,dayT:.07,event:'',eventT:0,
    score:0,kills:0,combo:0,comboT:0,maxCombo:0,multiT:0,multiN:0,bossId:0,over:false,
    stats:{shots:0,hits:0,heads:0,built:0,mined:0,looted:0,dmgTaken:0,time:0}});
  Object.assign(W,{cd:0,reloading:false,reloadT:0,swing:0,recoil:0,switchT:0,flash:0,bloom:0,zoom:0,zlvl:0,grenCd:0,aimThrow:false,mineKey:-1,mineP:0});
  Object.assign(PR,{lvl:1,xp:0,pts:0,perks:{},shards:0,med:1,cell:0,buffs:{},useCd:0});
  Object.assign(build,{on:false,mat:0,shape:0,cd:0,cells:[],rot:0});
  clearKeys();hitDirT=0;bobU=0;walkPhase=0;landDip=0;fovCur=SET.fov;
  P.flashlight=false;swayX=0;swayY=0;
  kick=0;kickYaw=0;shake=0;camRoll=0;fovPunch=0;vig=0;firing=false;fireEdge=false;aiming=false;aimEdge=false;
  touchIn.f=0;touchIn.r=0;touchIn.sprint=false;
  inv.gear={};inv.res={};
  fire('reset');                      /* G.mode bleibt stehen: der Modus wird vor newRun() gesetzt */
}
