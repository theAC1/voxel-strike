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
    case 'pick':{const l=loot.find(q=>q.id===d.id);if(l&&mod('pickOk',true,l,from))emitEv('lootDel',{id:l.id,by:from});break;}
    case 'shot':if(Array.isArray(d.l)&&d.l.length<=72&&d.l.every(Number.isFinite))emitEv('shot',{l:d.l,by:from,f:has(FLIGHT,d.f)?d.f:undefined});break;
    case 'proj':
      if(PLAYER_PROJ.includes(d.k)&&validVec(d.p)&&validVec(d.v))emitEv('proj',{k:d.k,p:d.p,v:d.v,by:from});
      break;
    case 'fire':spawnFire(d.x,d.y,d.z,Math.min(+d.r||0,4),Math.min(+d.t||0,8),from,d.m);break;
    case 'shrine':if(Number.isInteger(d.x)&&Number.isInteger(d.y)&&Number.isInteger(d.z))useShrine(d.x,d.y,d.z,from);break;
    case 'drop':{                                                    /* Waffe ablegen: als Beute vor den Spieler werfen */
      const w=d.w;
      if(!w||!has(WEAPONS,w.id)||w.id==='pick'||!validVec(d.p)||!validVec(d.v))break;
      spawnLoot([{k:'weapon',w:{id:w.id,rar:clamp(w.rar|0,0,3),affix:has(AFFIX,w.affix)?w.affix:null,lvl:clamp(w.lvl|0,0,UPGRADE_COST.length)},
        no:from,vx:clamp(d.v[0],-6,6),vy:3,vz:clamp(d.v[2],-6,6)}],clamp(d.p[0],1,WX-1),clamp(d.p[1],1,WY),clamp(d.p[2],1,WZ-1));
      break;
    }
    default:if(has(REQ,k))REQ[k](d,from);
  }
}
const validVec=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
const PLAYER_PROJ=['rocket','plasma','grenade','molotov','frost'];
/* Schrein: schenkt dem Spieler einen zufälligen Segen, braucht danach Zeit – und weckt manchmal einen Wächter */
function useShrine(x,y,z,from){
  if(getB(x,y,z)!==B.SHRINE)return;
  const i=bIdx(x,y,z);
  if((shrineCd.get(i)||0)>time){emitEv('msg',{to:from,t:'Der Schrein ruht noch '+Math.ceil(shrineCd.get(i)-time)+' s'});return;}
  shrineCd.set(i,time+SHRINE_CD);
  emitEv('buff',{to:from,k:pickRandom(Object.keys(BUFFS)),x:x+.5,y:y+.5,z:z+.5});
  if(Math.random()<.35){
    const ty=pickRandom(['walker','runner','shield','phantom'].filter(q=>ENEMY[q].from<=G.wave+2));
    if(spawnAround(ty,x+.5,y,z+.5,1,3.5,true))emitEv('msg',{to:from,t:'Ein Schreinwächter erwacht!'});
  }
}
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
      if(has(FLIGHT,d.f)){replayFlight(d);break;}
      for(let i=0;i+5<d.l.length;i+=6)addTracer(d.l[i],d.l[i+1],d.l[i+2],d.l[i+3],d.l[i+4],d.l[i+5],[1,.9,.5],.03,.07);
      if(d.by===-1){const t=turrets.get(d.ti);if(t)t.flash=.07;if(d.l.length>=3)sfxAt('turret',d.l[0],d.l[1],d.l[2],.8);}
      else if(d.l.length>=3)sfxAt('rifle',d.l[0],d.l[1],d.l[2],.7);
      break;
    case 'proj':
      if(d.by===NET.id||(d.by===0&&isAuth())||!validVec(d.p)||!validVec(d.v))break;
      addProj(d.k,d.p[0],d.p[1],d.p[2],d.v[0],d.v[1],d.v[2],{auth:false,team:d.by===0?'e':'p'});
      break;
    case 'fire':onFire(d);break;
    case 'buff':onBuff(d);break;
    case 'msg':if(d.to===NET.id)popup(String(d.t||'').slice(0,60),'warn');break;
    case 'dmg':
      if(d.to!==NET.id)break;
      damagePlayer(+d.a||0,+d.x,+d.z);
      if(d.st)applyStatus(d.st);
      if(d.kb&&!P.dead){const dx=P.x-d.x,dz=P.z-d.z,l=Math.hypot(dx,dz)||1;P.vx+=dx/l*d.kb;P.vz+=dz/l*d.kb;P.vy+=d.kb*.35;}
      fire('meleeHit',d);
      break;
    case 'banner':showBanner(String(d.a||''),String(d.b||''),+d.ms||2500);if(d.s)sfx(d.s);if(d.w)G.waveHit=false;break;
    case 'wave':onWaveClear(d);break;
    case 'fx':onFx(d);break;
    case 'over':endGame();break;
    default:if(has(EV,k))EV[k](d);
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
    case 'screech':sfxAt('screech',d.x,d.y,d.z,1.5);addShake(.05,.15);break;
    case 'blink':
      burst(d.x,d.y,d.z,[.3,.9,.9],10,3,null,{em:1,grav:0});
      if(Number.isFinite(d.x2+d.y2+d.z2)){burst(d.x2,d.y2,d.z2,[.3,.9,.9],10,3,null,{em:1,grav:0});addTracer(d.x,d.y,d.z,d.x2,d.y2,d.z2,[.2,.7,.7],.05,.25);}
      sfxAt('blink',d.x,d.y,d.z);break;
    case 'heal':
      if(Array.isArray(d.l))for(let i=0;i+2<d.l.length&&i<72;i+=3){
        addTracer(d.x,d.y,d.z,d.l[i],d.l[i+1],d.l[i+2],[.3,1,.4],.05,.45);burst(d.l[i],d.l[i+1],d.l[i+2],[.4,1,.5],6,2,null,{em:1,grav:-2});
      }
      addLight(d.x,d.y,d.z,[.3,1,.4],9,.4);sfxAt('heal',d.x,d.y,d.z);break;
    default:if(has(FX,d.k))FX[d.k](d);
  }
}

/* ---------- Wellen (Authority) ---------- */
const WAVE_WEIGHT={walker:5,runner:3,spitter:2,bomber:2,drone:2,brute:1,crawler:1.6,shield:1.5,phantom:1.1,shaman:.8};
const bossOfWave=w=>BOSS_ORDER[(Math.floor(w/5)-1)%BOSS_ORDER.length];
function buildWaveQueue(w,n){
  const night=mod('waveNight',Math.sin(G.dayT*Math.PI*2)<0,w),rnd=runGen('queue',w);   /* nachts kommen mehr Phantome */
  const q=[],types=Object.keys(WAVE_WEIGHT).filter(t=>ENEMY[t].from<=w),weights=types.map(t=>WAVE_WEIGHT[t]*(t==='phantom'&&night?3:1));
  let budget=mod('waveBudget',(7+w*4.5)*(1+.6*(n-1))*rule('budgetMul'),w,n);
  if(w%5===0)budget*=.6;
  while(budget>0&&q.length<140){
    const t=types[weightedIndex(weights,rnd)],k=ENEMY[t].pack||1;
    for(let i=0;i<k;i++)q.push(t);
    budget-=ENEMY[t].cost*k;
  }
  if(w%5===0)q.splice(Math.min(3,q.length),0,bossOfWave(w));
  return mod('waveQueue',q,w,n);
}
function startWave(){
  G.wave++;G.waveState='combat';G.spawnT=1;
  G.queue=buildWaveQueue(G.wave,playerCount());
  const boss=G.wave%5===0,wv=VARIANTS[waveVariant(G.wave)];
  fire('waveStart',G.wave);
  emitEv('banner',{a:'WELLE '+G.wave,b:mod('waveBanner',boss?'Boss-Welle: '+ENEMY[bossOfWave(G.wave)].name+'!':G.queue.length+' Gegner im Anmarsch'+(wv?' · '+wv.name+'-Gegner darunter':''),G.wave),ms:2800,s:'horn',w:1});
}
// Beim Rückzug bleiben Gegner im Gewölbe. Sie gehören zu keiner Welle.
const waveAlive=()=>enemies.reduce((n,e)=>n+(!e.vr&&!e.dead?1:0),0);
function updateWaves(dt){
  if(NET.headless&&!NET.players.size)return;                          /* Headless-Server wartet, bis mindestens 1 Spieler da ist */
  if(G.waveState==='inter'){
    G.interT-=dt;
    if(G.interT<=0)startWave();
    return;
  }
  if(G.queue.length){
    // Keine Verstärkung aus der Oberwelt, solange alle in einem Raum kämpfen.
    const live=frameTargets.filter(t=>!t.dead&&!t.core);
    if(live.length&&live.every(t=>{
      const i=inVault(t.x,t.y+.4,t.z)-1;
      return i>=0&&G.vaults[i]?.a>=0;
    }))return;
    G.spawnT-=dt;
    const pressure=rule('wavePressure');
    const maxAlive=Math.min(30,(5+G.wave*1.4+(pressure?.extra??0))*(1+.4*(playerCount()-1)));
    if(G.spawnT>0||waveAlive()>=maxAlive)return;
    const t=G.queue[0],D=ENEMY[t],elite=!D.boss&&!D.pack&&G.wave>=rule('eliteFrom')&&runRnd('elite',G.wave,G.queue.length)<mod('eliteChance',Math.min(.2,.04+G.wave*.006));
    const e=spawnEnemyNear(t,elite);
    G.spawnT=e?Math.max(.6,(1.35-G.wave*.04)*(pressure?.interval??1)):.6;
    if(!e)return;
    // Nur reguläre Wellengegner verstärken. Bosse und Gewölbe behalten ihre eigenen Werte.
    if(pressure&&!D.boss){e.hp=e.maxHp=e.maxHp*pressure.hp;e.dmg*=pressure.dmg;}
    G.queue.shift();
    if(D.boss){G.bossId=e.id;emitEv('banner',{a:D.name.toUpperCase(),b:'Der Boss ist erschienen',ms:3200,s:'boss'});}
  }else if(!waveAlive())waveCleared();
}
function waveCleared(){
  G.waveState='inter';
  G.interT=mod('interT',(G.wave+1)%5===0&&rule('bossT')?rule('bossT'):rule('interT'),G.wave);
  emitEv('wave',{n:G.wave});
  if(rule('supply')){
    const alive=frameTargets.filter(t=>!t.dead),t=alive.length?pickRandom(alive):frameTargets[0];
    if(t){
      const a=Math.random()*6.28,x=clamp(t.x+Math.cos(a)*7,4,WX-4),z=clamp(t.z+Math.sin(a)*7,4,WZ-4);
      addProj('supply',x,WY+26,z,0,-9,0,{auth:true,team:'e'});
      emitEv('proj',{k:'supply',p:[r2(x),WY+26,r2(z)],v:[0,-9,0],by:0});
    }
  }
  fire('waveCleared',G.wave);
  if(SET.autosave)saveGame('auto',true);
}
function onWaveClear(d){
  const n=+d.n||G.wave,flawless=!G.waveHit,bonus=Math.round(120*n*(flawless?1.5:1)*rule('scoreMul'));
  G.wave=n;G.score+=bonus;
  showBanner('Welle '+n+' überstanden','+'+bonus+' Punkte'+(flawless?' · MAKELLOS':'')+(rule('supply')?' · Versorgungskiste im Anflug':''),3600);
  sfx('clear');
  if(!P.dead)gainXp(mod('waveXp',20+n*8+(flawless?15:0),n));
  fire('waveClear',n,flawless);
}
function checkAllDead(){
  if(NET.mode==='solo'||G.over||rule('respawn')==='always'||(NET.headless&&!NET.players.size))return;
  if(frameTargets.every(t=>t.dead||t.core))emitEv('over',{});
}

/* ---------- Punkte und Kombos ---------- */
const comboMult=()=>1+Math.min(8,Math.floor(G.combo/4))*.25;
const MULTI_NAMES=['','','DOPPELKILL','DREIFACHKILL','VIERFACHKILL','MEGAKILL'];
function addKillScore(d){
  const D=ENEMY[d.ty];
  G.kills++;G.combo++;G.comboT=5;G.maxCombo=Math.max(G.maxCombo,G.combo);
  let pts=D.pts*(d.el?2:1)*(d.v?1.15:1);
  gainXp(pts/5);
  const tags=[];
  if(d.h){pts*=1.5;tags.push('KOPFSCHUSS');}
  if(!P.grounded&&!P.inWater){pts*=1.25;tags.push('LUFTKILL');}
  if(P.sliding){pts*=1.25;tags.push('SLIDE');}
  if(Math.hypot(d.x-P.x,d.z-P.z)>45){pts*=1.25;tags.push('WEITSCHUSS');}
  G.multiN=time-G.multiT<1.6?G.multiN+1:1;G.multiT=time;
  if(G.multiN>=2){pts+=60*G.multiN;tags.push(MULTI_NAMES[Math.min(5,G.multiN)]);sfx('streak');}
  const total=Math.round(pts*comboMult()*rule('scoreMul'));
  G.score+=total;
  if(typeof showHitmarker==='function')showHitmarker(!!d.h,true);
  sfx('killConfirm',.85);
  popup('+'+total+(tags.length?'  '+tags.join(' · '):''),d.h?'hs':'score');
  if(G.combo%4===0)sfx('combo');
  const w=inv.weapons[inv.cur];
  if(w&&w.affix==='vamp'&&!P.dead)healPlayer(8);
  fire('myKill',d);
}

/* ---------- Ablauf ---------- */
function newRun(seed,size=EXP_SIZE,wide=true){
  const layoutChanged=wideVaults!==wide;
  wideVaults=wide;
  const resized=resizeWorld(worldSize(G.mode,size));
  resetRunState();
  if(resized||layoutChanged||mod('regen',seed!==worldSeed||edits.size>0||mod('regenWorld',false),seed)){genWorld(seed);markAllDirty();rebuildMinimap();}
  giveStartKit();
  const s=spawnPoint();
  resetPlayer(s[0],s[1],s[2]);
  yaw=Math.PI*.25;pitch=0;
}
function simUpdate(dt,skipNet){
  G.stats.time+=dt;
  if(isAuth())G.dayT=(G.dayT+dt/DAY_LENGTH)%1;
  refreshTargets();
  if(!NET.headless){
    updateLook();
    updatePlayer(dt);
    updateWeapons(dt);
    updateBuild(dt);
    updateProgress(dt);
  }
  fire('update',dt);
  if(!NET.headless)updateAmbience(dt);
  updateFires(dt);
  updateTurrets(dt);
  if(isAuth()){updateEnemies(dt);if(rule('waves'))updateWaves(dt);fire('updateAuth',dt);checkAllDead();}
  else updateEnemiesRemote(dt);
  updateRemotePlayers(dt);
  updateProjs(dt);
  updateLoot(dt);
  if(!NET.headless)updateFx(dt);
  updateTimers(dt);
  G.comboT-=dt;
  if(G.comboT<=0)G.combo=0;
  if(!skipNet)netTick(dt);
}
function endGame(){
  if(G.over)return;
  G.over=true;state='over';firing=false;aiming=false;W.aimThrow=false;invOpen=false;
  fire('over');
  const rank=addHighscore();
  showGameOver(rank);
  if(document.exitPointerLock)document.exitPointerLock();
}
