/* Bildschirmfotos zur täglichen Herausforderung (Issue #13). SC wird vor dem Aufruf eingesetzt:
   sed "s/__SC__/liste/" tools/test/tageslauf-szenen.js > tools/test/.out/t.js && tools/test/run.sh tools/test/.out/t.js shot tools/test/.out/tageslauf-liste.png 6000
   Szenen: menue · offen · liste · hud · pause · abrechnung · automat
   Die Uhr steht auf dem 9. Dezember 2026; Tagesliste und Profil der Szene werden nie gespeichert. */
const SC='__SC__';
window.isPointerLocked=()=>true;
const step=(n,dt)=>{for(let i=0;i<n;i++){time+=dt||.033;simUpdate(dt||.033);}};
const TD='2026-12-09';
function tSetup(){
  const t=Date.parse(TD+'T17:24:00Z');
  dailyNow=()=>t;
  window.lsSet=()=>true;PF.hold=true;                                /* nichts landet im Speicher */
  SET.name='Juna';
  profSet(profClean({v:1,marks:86,total:240}));
  DAILY.list=dailyClean(null);
}
/* eine Woche Vorgeschichte und drei Freunde von heute */
function tHistory(today){
  const n=dayNum(TD),S=[[18400,8,612],[9200,5,371],[26150,11,845],[14900,7,540],[31800,12,930]];
  S.forEach((q,i)=>{const d=dayOf(n-1-i);DAILY.list.days[d]={n:'Juna',s:q[0],w:q[1],t:q[2],k:q[1]*9,m:dailySetup(d).mode,ts:1,done:1,mk:12+2*(4-i),tb:0,tw:0};});
  if(today)DAILY.list.days[TD]={n:'Juna',s:22750,w:9,t:701,k:88,m:dailySetup(TD).mode,ts:1,done:1,mk:22,tb:30120,tw:11};
  DAILY.list.fr[TD]=[{n:'Mika',s:27300,w:10,t:812},{n:'Rahel',s:19880,w:8,t:655},{n:'Timo',s:8450,w:5,t:402}];
}
function tRun(muts,mode){
  startDaily(Object.assign(dailySetup(TD),muts?{muts}:{},mode?{mode}:{}));meshSome(9000,P.x,P.z);loadCb=null;enterPlay();
  document.getElementById('banner').style.display='none';
  loot=[];enemies=[];G.interT=40;
}
const TSC={
  menue(){tHistory(false);showScreen('main');dailyRenderCard();},
  offen(){tHistory(false);openDaily();},
  liste(){tHistory(true);openDaily();},
  hud(){tHistory(false);tRun();yaw=.6;pitch=-.05;G.wave=3;G.score=6120;G.kills=27;step(12);},
  pause(){tHistory(false);tRun();step(6);pauseGame();},
  abrechnung(){
    tHistory(false);tRun();G.wave=9;G.score=22750;G.kills=88;PR.lvl=7;G.stats.time=701;
    for(let w=1;w<=9;w++){G.waveHit=true;fire('waveClear',w,false);}
    if(typeof RL==='object')RL.pend=[];
    endGame();
  },
  automat(){
    tHistory(false);tRun(['noshop','pacifist'],'waves');
    const x=Math.floor(P.x),y=Math.floor(P.y),z=Math.floor(P.z);                   /* ein Automat drei Schritte vor dem Spieler */
    for(let d=1;d<=3;d++)for(let h=0;h<3;h++)setBlock(x,y+h,z-d,0);
    setBlock(x,y,z-3,B.METAL);setBlock(x,y+1,z-3,B.VENDOR);
    P.x=x+.5;P.z=z+.5;yaw=0;pitch=-.08;
    step(8);
  }
};
window.addEventListener('load',()=>setTimeout(()=>{
  try{
    tSetup();
    TSC[SC]();
    for(const c of chunks)if(c.dirty)meshChunk(c);
  }catch(e){document.getElementById('__out').textContent='ERR '+e.message+'\n'+e.stack;document.getElementById('__out').style.cssText='position:fixed;z-index:999;top:0;left:0;background:#000;color:#f66;font:12px monospace;white-space:pre-wrap';}
  window.simUpdate=function(){};            /* Szene einfrieren, nur noch zeichnen */
},600));
