'use strict';
/* ---------------- Spielregeln: Wünsche/Ereignisse, Wellen, Punkte, Ablauf ----------------
   request() = Wunsch eines Spielers an die Authority · emitEv() = Ereignis der Authority an alle */
function handleReq(k,d,from){
  if(!d||typeof d!=='object')return;
  switch(k){
    case 'hit':{
      const e=enemies.find(q=>q.id===d.id);
      if(e)damageEnemy(e,clamp(+d.d||0,0,1200),!!d.h,+d.x||0,+d.z||0,from);
      break;
    }
    case 'boom':doBoom(d,from);break;
    case 'barrel':if(Number.isInteger(d.x)&&Number.isInteger(d.y)&&Number.isInteger(d.z))explodeBarrel(d.x,d.y,d.z,from);break;
    case 'open':if(Number.isInteger(d.x)&&Number.isInteger(d.y)&&Number.isInteger(d.z))openCrate(d.x,d.y,d.z);break;
    case 'edits':reqEdits(d.l);break;
    case 'pick':{const l=loot.find(q=>q.id===d.id);if(l)emitEv('lootDel',{id:l.id,by:from});break;}
    case 'shot':if(Array.isArray(d.l)&&d.l.length<=72&&d.l.every(Number.isFinite))emitEv('shot',{l:d.l,by:from});break;
    case 'proj':
      if((d.k==='rocket'||d.k==='plasma'||d.k==='grenade')&&validVec(d.p)&&validVec(d.v))emitEv('proj',{k:d.k,p:d.p,v:d.v,by:from});
      break;
  }
}
const validVec=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
function handleEv(k,d){
  if(!d||typeof d!=='object')return;
  switch(k){
    case 'kill':onKill(d);break;
    case 'boom':onBoom(d);break;
    case 'edits':onEdits(d);break;
    case 'lootAdd':onLootAdd(d);break;
    case 'lootDel':onLootDel(d);break;
    case 'shot':
      if(d.by===NET.id||!Array.isArray(d.l))break;
      for(let i=0;i+5<d.l.length;i+=6)addTracer(d.l[i],d.l[i+1],d.l[i+2],d.l[i+3],d.l[i+4],d.l[i+5],[1,.9,.5],.03,.07);
      if(d.l.length>=3)sfxAt('rifle',d.l[0],d.l[1],d.l[2],.7);
      break;
    case 'proj':
      if(d.by===NET.id||(d.by===0&&isAuth())||!validVec(d.p)||!validVec(d.v))break;
      addProj(d.k,d.p[0],d.p[1],d.p[2],d.v[0],d.v[1],d.v[2],{auth:false,team:d.by===0?'e':'p'});
      break;
    case 'dmg':
      if(d.to!==NET.id)break;
      damagePlayer(+d.a||0,+d.x,+d.z);
      if(d.kb&&!P.dead){const dx=P.x-d.x,dz=P.z-d.z,l=Math.hypot(dx,dz)||1;P.vx+=dx/l*d.kb;P.vz+=dz/l*d.kb;P.vy+=d.kb*.35;}
      break;
    case 'banner':showBanner(String(d.a||''),String(d.b||''),+d.ms||2500);if(d.s)sfx(d.s);if(d.w)G.waveHit=false;break;
    case 'wave':onWaveClear(d);break;
    case 'fx':onFx(d);break;
    case 'over':endGame();break;
  }
}
function onFx(d){
  switch(d.k){
    case 'chip':burst(d.x,d.y,d.z,(BLOCKS[d.b]||BLOCKS[B.STONE]).col,5,2.2);sfxAt('thud',d.x,d.y,d.z,.6);break;
    case 'spawn':smokePuff(d.x,d.y,d.z,5,.8,[.5,.45,.55]);break;
    case 'groan':sfxAt('groan',d.x,d.y,d.z);break;
    case 'spit':sfxAt('spit',d.x,d.y,d.z);break;
    case 'bolt':sfxAt('bolt',d.x,d.y,d.z);break;
    case 'fuse':sfxAt('fuse',d.x,d.y,d.z,1.5);break;
    case 'roar':sfxAt('boss',d.x,d.y,d.z,1.5);addShake(.08,.2);break;
    case 'crate':burst(d.x,d.y,d.z,[.9,.75,.3],12,4,null,{em:1});burst(d.x,d.y,d.z,BLOCKS[B.CRATE].col,8,3);sfxAt('crate',d.x,d.y,d.z);break;
  }
}

/* ---------- Wellen (Authority) ---------- */
const WAVE_WEIGHT={walker:5,runner:3,spitter:2,bomber:2,drone:2,brute:1};
function buildWaveQueue(w,n){
  const q=[],types=Object.keys(WAVE_WEIGHT).filter(t=>ENEMY[t].from<=w),weights=types.map(t=>WAVE_WEIGHT[t]);
  let budget=(7+w*4.5)*(1+.6*(n-1));
  if(w%5===0)budget*=.6;
  while(budget>0&&q.length<140){
    const t=types[weightedIndex(weights)];
    q.push(t);budget-=ENEMY[t].cost;
  }
  if(w%5===0)q.splice(Math.min(3,q.length),0,'boss');
  return q;
}
function startWave(){
  G.wave++;G.waveState='combat';G.spawnT=1;
  G.queue=buildWaveQueue(G.wave,playerCount());
  const boss=G.wave%5===0;
  emitEv('banner',{a:'WELLE '+G.wave,b:boss?'Boss-Welle!':G.queue.length+' Gegner im Anmarsch',ms:2800,s:'horn',w:1});
}
function updateWaves(dt){
  if(G.waveState==='inter'){
    G.interT-=dt;
    if(G.interT<=0)startWave();
    return;
  }
  if(G.queue.length){
    G.spawnT-=dt;
    const maxAlive=Math.min(38,(7+G.wave*2)*(1+.4*(playerCount()-1)));
    if(G.spawnT>0||enemies.length>=maxAlive)return;
    const t=G.queue[0],elite=t!=='boss'&&G.wave>=4&&Math.random()<Math.min(.2,.04+G.wave*.006);
    const e=spawnEnemyNear(t,elite);
    G.spawnT=e?Math.max(.25,.8-G.wave*.03):.3;
    if(!e)return;
    G.queue.shift();
    if(t==='boss'){G.bossId=e.id;emitEv('banner',{a:'KOLOSS',b:'Der Boss ist erschienen',ms:3200,s:'boss'});}
  }else if(!enemies.length)waveCleared();
}
function waveCleared(){
  G.waveState='inter';G.interT=15;
  emitEv('wave',{n:G.wave});
  const alive=frameTargets.filter(t=>!t.dead),t=alive.length?pickRandom(alive):frameTargets[0];
  const a=Math.random()*6.28,x=clamp(t.x+Math.cos(a)*7,4,WX-4),z=clamp(t.z+Math.sin(a)*7,4,WZ-4);
  addProj('supply',x,WY+26,z,0,-9,0,{auth:true,team:'e'});
  emitEv('proj',{k:'supply',p:[r2(x),WY+26,r2(z)],v:[0,-9,0],by:0});
  if(SET.autosave)saveGame('auto',true);
}
function onWaveClear(d){
  const n=+d.n||G.wave,flawless=!G.waveHit,bonus=Math.round(120*n*(flawless?1.5:1));
  G.wave=n;G.score+=bonus;
  showBanner('Welle '+n+' überstanden','+'+bonus+' Punkte'+(flawless?' · MAKELLOS':'')+' · Versorgungskiste im Anflug',3600);
  sfx('clear');
}
function checkAllDead(){
  if(NET.mode==='solo'||G.over)return;
  if(frameTargets.every(t=>t.dead))emitEv('over',{});
}

/* ---------- Punkte und Kombos ---------- */
const comboMult=()=>1+Math.min(8,Math.floor(G.combo/4))*.25;
const MULTI_NAMES=['','','DOPPELKILL','DREIFACHKILL','VIERFACHKILL','MEGAKILL'];
function addKillScore(d){
  const D=ENEMY[d.ty];
  G.kills++;G.combo++;G.comboT=5;G.maxCombo=Math.max(G.maxCombo,G.combo);
  let pts=D.pts*(d.el?2:1);
  const tags=[];
  if(d.h){pts*=1.5;tags.push('KOPFSCHUSS');}
  if(!P.grounded&&!P.inWater){pts*=1.25;tags.push('LUFTKILL');}
  if(P.sliding){pts*=1.25;tags.push('SLIDE');}
  if(Math.hypot(d.x-P.x,d.z-P.z)>45){pts*=1.25;tags.push('WEITSCHUSS');}
  G.multiN=time-G.multiT<1.2?G.multiN+1:1;G.multiT=time;
  if(G.multiN>=2){pts+=60*G.multiN;tags.push(MULTI_NAMES[Math.min(5,G.multiN)]);}
  const total=Math.round(pts*comboMult());
  G.score+=total;
  popup('+'+total+(tags.length?'  '+tags.join(' · '):''),d.h?'hs':'score');
  if(G.combo%4===0)sfx('combo');
  const w=inv.weapons[inv.cur];
  if(w&&w.affix==='vamp'&&!P.dead)healPlayer(8);
}

/* ---------- Ablauf ---------- */
function newRun(seed){
  resetRunState();
  if(seed!==worldSeed||edits.size>0){genWorld(seed);markAllDirty();rebuildMinimap();}
  giveStartKit();
  const s=spawnPoint();
  resetPlayer(s[0],s[1],s[2]);
  yaw=Math.PI*.25;pitch=0;
}
function simUpdate(dt){
  G.stats.time+=dt;
  if(isAuth())G.dayT=(G.dayT+dt/DAY_LENGTH)%1;
  refreshTargets();
  updateLook();
  updatePlayer(dt);
  updateWeapons(dt);
  updateBuild(dt);
  if(isAuth()){updateEnemies(dt);updateWaves(dt);checkAllDead();}
  else updateEnemiesRemote(dt);
  updateRemotePlayers(dt);
  updateProjs(dt);
  updateLoot(dt);
  updateFx(dt);
  G.comboT-=dt;
  if(G.comboT<=0)G.combo=0;
  netTick(dt);
}
function endGame(){
  if(G.over)return;
  G.over=true;state='over';firing=false;aiming=false;
  const rank=addHighscore();
  showGameOver(rank);
  if(document.exitPointerLock)document.exitPointerLock();
}
