/* Bildschirmfotos zu Profil und Klassen (Issue #12). SC wird vor dem Aufruf eingesetzt:
   sed "s/__SC__/wahl/" tools/test/profil-szenen.js > tools/test/.out/p.js && tools/test/run.sh tools/test/.out/p.js shot tools/test/.out/profil-wahl.png 6000
   Szenen: menue · wahl · wahlhost · klassen · freischaltungen · erfolge · hud · markieren · heilfeld · barrikade · tafel · abrechnung · automat · steuerung · staende
   Das Profil der Szene wird nie gespeichert (PF.hold). */
const SC='__SC__';
window.isPointerLocked=()=>true;
const step=(n,dt)=>{for(let i=0;i<n;i++){time+=dt||.033;simUpdate(dt||.033);}};
/* ein Profil mitten im Spielerleben: einiges gekauft, einige Erfolge */
function pProfile(){
  PF.hold=true;
  profSet(profClean({v:1,marks:134,total:486,cls:'sniper',col:4,last:37,
    un:{cls_sniper:1,rank2_sniper:1,cls_medic:1,rank2_pionier:1,rank3_pionier:1,vorrat:1,pack1:1,col_eis:1,col_karmin:1},
    cnt:{kills:812,heads:164,headWave:7,airKills:25,longKills:11,combo:23,multi:4,turretKills:58,wave:12,waveNoTurret:6,flawless:2,bosses:3,bossBits:3,score:68400,level:11,
      biomes:5,built:500,mined:241,looted:300,crates:31,buffs:15,shards:3620,glide:410,abils:37,classBits:3,revives:4,waveHard:6,relics:5,marksTotal:486},
    ach:{kills1:1,kills2:1,heads:1,airkills:1,combo:1,multi:1,wave5:1,wave10:1,boss1:1,built:1,looted:1,buffs:1,hard5:1,marks:1}}));
}
function pRun(c,mode){
  NET.mode='solo';NET.id=1;PF.next=c;PF.nextT=performance.now();
  beginRun(20261209,null,mode||'waves');meshSome(9000,P.x,P.z);loadCb=null;enterPlay();
  document.getElementById('banner').style.display='none';
  loot=[];enemies=[];G.interT=40;G.dayT=.2;
}
function pFoe(ty,dx,dz){const x=P.x+dx,z=P.z+dz,e=makeEnemy(ty,x,groundFeet(Math.floor(x),Math.floor(z)),z,false,0);e.speed=0;e.dmg=0;e.cd=99;e.t2=e.t3=e.t4=99;enemies.push(e);return e;}
function pGuests(){
  NET.mode='host';NET.ws={readyState:1,send(){},close(){}};SET.name='Juna';
  [[2,'Mika',3,2,4,-6],[3,'Rahel',2,6,-4,-7],[4,'Timo',4,0,1,-9],[5,'Gast',0,-1,-7,-5]].forEach(q=>{
    onNetMessage({t:'join',from:q[0],name:q[1]});onNetMessage({t:'q',from:q[0],k:'cls',d:{c:q[2],col:q[3]}});
    const x=P.x+q[4],z=P.z+q[5];
    onNetMessage({t:'p',from:q[0],d:[x,groundFeet(Math.floor(x),Math.floor(z)),z,Math.PI,0,'rifle',0,100,2400*q[0],9*q[0],4]});
  });
  step(20);
}
const PSC={
  menue(){showScreen('main');},
  wahl(){openClassScreen('solo','waves');PF.sel='sniper';renderClassScreen();},
  wahlhost(){openClassScreen('host','hardcore');PF.sel='medic';renderClassScreen();},
  klassen(){openProfile('classes');},
  freischaltungen(){openProfile('unlocks');},
  erfolge(){openProfile('ach');},
  hud(){PROF.un.cls_storm=1;pRun('storm');yaw=.6;pitch=-.05;step(10);tryDash(0,0);step(14);KEYDOWN[CLS.key]({});step(30);},
  markieren(){
    pRun('sniper');yaw=.6;pitch=-.02;step(6);
    const f=(d,s)=>[-Math.sin(yaw)*d+Math.cos(yaw)*s,-Math.cos(yaw)*d-Math.sin(yaw)*s];
    for(const [ty,d,s] of [['walker',9,-2],['brute',13,2.5],['walker',17,0],['spitter',22,-5]]){const q=f(d,s);pFoe(ty,q[0],q[1]);}
    step(2);KEYDOWN[CLS.key]({});step(8);
  },
  heilfeld(){pRun('medic');pGuests();yaw=0;pitch=-.32;P.hp=46;P.lastHitT=time;step(4);onNetMessage({t:'q',from:2,k:'aura',d:{t:0}});KEYDOWN[CLS.key]({});step(45);},
  barrikade(){pRun('pionier');yaw=.6;pitch=-.12;step(6);KEYDOWN[CLS.key]({});step(4);P.x+=Math.sin(yaw)*3.2;P.z+=Math.cos(yaw)*3.2;step(12);},
  tafel(){pRun('sniper');pGuests();yaw=0;pitch=-.1;G.wave=6;G.score=18250;G.kills=74;PR.lvl=7;step(6);setScoreboard(true);renderScoreboard();},
  abrechnung(){
    pRun('sniper','hardcore');G.wave=7;G.score=41200;G.kills=133;PR.lvl=9;
    for(let n=1;n<=7;n++){G.waveHit=true;fire('waveClear',n,false);}
    onKill({id:9101,ty:'boss',x:P.x,y:P.y,z:P.z-6,by:NET.id,h:0,el:0,v:0});RL.pend=[];
    endGame();
  },
  automat(){pRun('pionier');PR.shards=260;G.wave=2;openInventory('shop',true);},
  steuerung(){showScreen('controls');},
  staende(){showScreen('saves');}
};
window.addEventListener('load',()=>setTimeout(()=>{
  try{
    pProfile();
    PSC[SC]();
    for(const c of chunks)if(c.dirty)meshChunk(c);
  }catch(e){document.getElementById('__out').textContent='ERR '+e.message+'\n'+e.stack;document.getElementById('__out').style.cssText='position:fixed;z-index:999;top:0;left:0;background:#000;color:#f66;font:14px monospace';}
  window.simUpdate=function(){};            /* Szene einfrieren, nur noch zeichnen */
},600));
