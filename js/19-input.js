'use strict';
/* ---------------- Eingabe: Maus (Raw Input + Spike-Filter), Tastatur, Touchpad, Pointer Lock ---------------- */
let fireBufT=0,aimBufT=0,fireMask=0,aimMask=0,wheelAcc=0,wheelT=0,wheelCdT=0;
let touchSeen=false,lastTouchT=0;
let lockAt=0,mouseAvg=12;
const touchPointer=window.matchMedia?.('(pointer: coarse)');
function isTouchDevice(){
  return !!touchPointer?.matches||
    ('ontouchstart' in window&&(navigator.maxTouchPoints||0)>0&&Math.min(innerWidth,innerHeight)<=1024);
}
function isTouchActive(){
  if(SET.touchMode==='on')return true;
  if(SET.touchMode==='off')return false;
  return isTouchDevice()||touchSeen;
}
function isPointerLocked(){return !!canvas&&document.pointerLockElement===canvas;}
/* Raw-Mouse-Input (unadjustedMovement) bevorzugen, mit automatischem Fallback für ältere Browser */
function lockPointer(){
  if(isTouchActive()||!canvas||!canvas.requestPointerLock)return;
  try{
    const p=canvas.requestPointerLock({unadjustedMovement:true});
    if(p&&typeof p.catch==='function'){
      p.catch(()=>{
        try{
          const p2=canvas.requestPointerLock();
          if(p2&&typeof p2.catch==='function')p2.catch(()=>{});
        }catch(e2){}
      });
    }
  }catch(e){
    try{
      const p2=canvas.requestPointerLock();
      if(p2&&typeof p2.catch==='function')p2.catch(()=>{});
    }catch(e2){}
  }
}
function clearKeys(){
  for(const k in keys)keys[k]=false;
  P.wantDash=false;P.jumpBuf=0;
  if(MOB.ready)mobResetAll();
  fireMask=0;aimMask=0;firing=false;fireEdge=false;aiming=false;aimEdge=false;fireBufT=0;aimBufT=0;W.aimThrow=false;
  touchIn.f=0;touchIn.r=0;touchIn.sprint=false;
}
function setFireSource(bit,down){
  if(down){fireMask|=bit;firing=true;fireEdge=true;fireBufT=.18;}
  else{fireMask&=~bit;if(!fireMask)firing=false;}
}
function setAimSource(bit,down){
  if(SET.adsToggle&&!build.on&&bit!==4){
    if(down)aiming=!aiming;
    return;
  }
  if(down){aimMask|=bit;aiming=true;aimEdge=true;aimBufT=.18;}
  else{aimMask&=~bit;if(!aimMask)aiming=false;}
}
function pauseGame(){
  if(state!=='playing')return;
  state='paused';clearKeys();stopGrapple();setScoreboard(false);
  showScreen('pause');
  if(isPointerLocked())document.exitPointerLock();
}
function resumeGame(){
  if(state!=='paused'||UI.tRotate.open)return;
  state='playing';invOpen=false;
  showScreen(null);
  lockPointer();
}
/* Inventar (Taste I) bzw. Automat (E am Automaten). Im Einzelspieler pausiert das Spiel so lange */
function openInventory(tab,shop){
  if(state!=='playing'||P.dead)return;
  invOpen=true;invShop=!!shop;
  if(tab)invTab=tab;
  else if(PR.pts>0)invTab='perks';
  else if(invTab==='shop')invTab='weapons';
  state='paused';clearKeys();stopGrapple();setScoreboard(false);
  renderInventory();
  showScreen('inventory');
  sfx('ui');
  if(isPointerLocked())document.exitPointerLock();
}
function closeInventory(){
  if(!invOpen)return;
  sfx('ui');
  resumeGame();
}
function onLockChange(){
  if(isPointerLocked()){
    lockAt=performance.now();mouseAvg=12;
    return;
  }
  if(isTouchActive())return;
  clearKeys();stopGrapple();
  if(state==='playing')pauseGame();
}
function applyLookDelta(mx,my,sensitivity=SET.sens){
  mx=clamp(mx||0,-280,280);my=clamp(my||0,-280,280);
  const s=.0022*sensitivity*Math.min(1,Math.tan(fovCur*Math.PI/360)/Math.tan(SET.fov*Math.PI/360));     /* im Visier feinfühliger */
  yaw-=mx*s;pitch=clamp(pitch-my*s,-1.55,1.55);
  swayX=clamp(swayX+mx*.00010,-.028,.028);swayY=clamp(swayY+my*.00010,-.028,.028);
}
function updateKeyLook(dt){
  const ky=(keys.ArrowLeft?1:0)-(keys.ArrowRight?1:0),kp=(keys.ArrowUp?1:0)-(keys.ArrowDown?1:0);
  if(!ky&&!kp)return;
  const z=Math.min(1,Math.tan(fovCur*Math.PI/360)/Math.tan(SET.fov*Math.PI/360));
  const sp=2.35*SET.sens*z;
  yaw+=ky*sp*dt;pitch=clamp(pitch+kp*sp*.75*dt,-1.55,1.55);
}
/* Filtert korrupte Chromium-PointerLock-Spikes und summiert High-Polling-Mäuse (500–1000 Hz) sauber */
function filterMouseDelta(mx,my,now){
  const mag=Math.hypot(mx,my);
  if(mag<1e-4)return null;
  if(now-lockAt<75&&mag>75)return null;                               /* erster Sprung direkt nach Pointer Lock */
  if(mag>150&&mag>Math.max(20,mouseAvg)*5.5)return null;              /* unnatürlicher Treiber-/Browser-Spike */
  mouseAvg=mouseAvg*.88+Math.min(mag,80)*.12;
  return [mx,my];
}
function onMouseMove(e){
  if(state!=='playing'||!isPointerLocked())return;
  const now=performance.now();
  let sx=0,sy=0;
  const list=typeof e.getCoalescedEvents==='function'?e.getCoalescedEvents():null;
  if(list&&list.length>1){
    for(let i=0;i<list.length;i++){
      const r=filterMouseDelta(list[i].movementX||0,list[i].movementY||0,now);
      if(r){sx+=r[0];sy+=r[1];}
    }
  }else{
    const r=filterMouseDelta(e.movementX||0,e.movementY||0,now);
    if(r){sx=r[0];sy=r[1];}
  }
  if(sx||sy)applyLookDelta(sx,sy);
}
function onKeyDown(e){
  if(UI.tRotate.open){if(e.code==='Escape')e.preventDefault();return;}
  const c=e.code;
  if(c==='Escape'&&!e.repeat){
    if(menuBack())e.preventDefault();
    return;
  }
  if(UI.confirmAction.open||MOB.editing||e.target?.matches?.('input,select,textarea,[contenteditable]'))return;
  if(state!=='playing'){
    if(!e.repeat&&((currentScreen==='inventory'&&c==='KeyI')||(currentScreen==='pause'&&c==='KeyP')||(currentScreen==='atlas'&&c==='KeyM')))menuBack();
    return;
  }
  if(e.ctrlKey||e.metaKey||e.altKey||NET.headless)return;
  if(c==='Tab'||c==='Space'||c.startsWith('Arrow')||c==='F1'||c==='F3'||c.startsWith('Key')||c.startsWith('Digit'))e.preventDefault();
  keys[c]=true;
  if(e.repeat)return;
  if(c.startsWith('Digit')){
    const n=(+c.slice(5)+9)%10;                                    /* 1–9 = Platz 0–8, 0 = Platz 9 */
    if(build.on){if(n>=0&&n<BUILD_LIST.length){build.mat=n;sfx('ui');}}
    else if(n>=0&&n<WEAPON_ORDER.length)switchWeapon(mod('slotWeapon',WEAPON_ORDER[n],n));
    return;
  }
  switch(c){
    case 'Space':P.jumpBuf=.17;break;
    case 'KeyQ':P.wantDash=true;break;
    case 'KeyF':startGrapple();break;
    case 'KeyE':interact();break;
    case 'KeyR':if(build.on){build.shape=(build.shape+1)%BUILD_SHAPES.length;sfx('ui');}else startReload();break;
    case 'KeyG':throwStart();break;
    case 'KeyV':cycleThrow();break;
    case 'KeyH':useMed();break;
    case 'KeyJ':useCell();break;
    case 'KeyK':setFireSource(2,true);break;
    case 'KeyL':setAimSource(2,true);break;
    case 'KeyI':openInventory();break;
    case 'KeyB':toggleBuild();break;
    case 'KeyX':switchWeapon(inv.last);break;
    case 'KeyT':P.flashlight=!P.flashlight;sfx('ui');break;
    case 'Tab':setScoreboard(true);break;
    case 'Enter':if(isAuth()&&G.waveState==='inter')G.interT=Math.min(G.interT,.4);break;
    case 'KeyP':pauseGame();break;
    default:if(has(KEYDOWN,c))KEYDOWN[c](e);
  }
}
function onKeyUp(e){
  keys[e.code]=false;
  if(state!=='playing')return;
  if(e.code==='KeyF')stopGrapple();
  if(e.code==='KeyG')throwRelease();
  if(e.code==='KeyK')setFireSource(2,false);
  if(e.code==='KeyL')setAimSource(2,false);
  if(e.code==='Tab')setScoreboard(false);
  if(has(KEYUP,e.code))KEYUP[e.code](e);
}
function bindInput(){
  document.addEventListener('pointerlockchange',onLockChange);
  document.addEventListener('mousemove',onMouseMove);
  document.addEventListener('mousedown',e=>{
    if(state!=='playing')return;
    if(performance.now()-lastTouchT<600)return;                      /* synthetische Mausklicks nach Touch ignorieren */
    if(isTouchActive())return;
    if(!isPointerLocked()){if(e.target===canvas||e.target===document.body||UI.hud.contains(e.target))lockPointer();return;}
    if(e.button===0)setFireSource(1,true);
    else if(e.button===2)setAimSource(1,true);
    else if(has(MOUSEDOWN,e.button)){e.preventDefault();MOUSEDOWN[e.button](e);}
  });
  document.addEventListener('mouseup',e=>{
    if(e.button===0)setFireSource(1,false);
    else if(e.button===2)setAimSource(1,false);
  });
  document.addEventListener('contextmenu',e=>e.preventDefault());
  document.addEventListener('wheel',e=>{
    if(state!=='playing'||!e.deltaY)return;
    e.preventDefault();
    if(e.ctrlKey)return;                                           /* Pinch-Zoom auf Touchpads nicht an den Browser weiterreichen */
    const now=performance.now();
    if(now-wheelT>180)wheelAcc=0;
    wheelT=now;
    wheelAcc+=e.deltaY;
    const thr=55;
    if(Math.abs(wheelAcc)<thr)return;
    if(now-wheelCdT<110){wheelAcc=0;return;}                       /* Entprellung gegen Doppel-Sprünge beim schnellen Scrollen */
    const dir=wheelAcc>0?1:-1;
    wheelAcc=0;wheelCdT=now;
    const ads=adsOf(inv.cur);
    if(build.on){build.mat=(build.mat+dir+BUILD_LIST.length)%BUILD_LIST.length;sfx('ui');}
    else if(W.zoom>.5&&ads&&ads.fov2){const z=dir<0?1:0;if(z!==W.zlvl){W.zlvl=z;sfx('ads');}}      /* Zielfernrohr: Zoomstufe */
    else if(W.zoom<.3)cycleWeapon(dir);
  },{passive:false});
  addEventListener('keydown',onKeyDown);
  addEventListener('keyup',onKeyUp);
  addEventListener('blur',clearKeys);
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden){lastT=performance.now();return;}
    clearKeys();
    if(NET.mode==='solo'&&state==='playing')pauseGame();
  });
  addEventListener('resize',onResize);
}
