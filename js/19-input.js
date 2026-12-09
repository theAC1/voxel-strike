'use strict';
/* ---------------- Eingabe: Maus, Tastatur, Pointer Lock ---------------- */
let fireBufT=0;
function isPointerLocked(){return !!canvas&&document.pointerLockElement===canvas;}
function lockPointer(){
  if(!canvas||!canvas.requestPointerLock)return;
  try{
    const p=canvas.requestPointerLock();
    if(p&&typeof p.catch==='function')p.catch(()=>{/* Hinweis im HUD fordert zum Klicken auf */});
  }catch(e){/* Browser verweigert Pointer Lock – Hinweis im HUD */}
}
function clearKeys(){for(const k in keys)keys[k]=false;firing=false;fireEdge=false;aiming=false;}
function pauseGame(){
  if(state!=='playing')return;
  state='paused';clearKeys();stopGrapple();setScoreboard(false);
  showScreen('pause');
  if(isPointerLocked())document.exitPointerLock();
}
function resumeGame(){
  if(state!=='paused')return;
  state='playing';
  showScreen(null);
  lockPointer();
}
function onLockChange(){
  if(isPointerLocked())return;
  clearKeys();stopGrapple();
  if(state==='playing')pauseGame();
}
function onMouseMove(e){
  if(state!=='playing'||!isPointerLocked())return;
  const mx=clamp(e.movementX||0,-300,300),my=clamp(e.movementY||0,-300,300);
  const s=.0022*SET.sens*(1-W.zoom*.72);
  yaw-=mx*s;pitch=clamp(pitch-my*s,-1.55,1.55);
  swayX=clamp(swayX+mx*.00012,-.03,.03);swayY=clamp(swayY+my*.00012,-.03,.03);
}
function onKeyDown(e){
  const c=e.code;
  if(c==='Tab'||c==='Space'||c.startsWith('Arrow')||c==='F1'||c==='F3')e.preventDefault();
  if(e.target&&(e.target.tagName==='INPUT'||e.target.tagName==='SELECT'))return;
  keys[c]=true;
  if(state!=='playing'||e.repeat)return;
  if(c.startsWith('Digit')){
    const n=+c.slice(5)-1;
    if(build.on){if(n>=0&&n<BUILD_LIST.length){build.mat=n;sfx('ui');}}
    else if(n>=0&&n<WEAPON_ORDER.length)switchWeapon(WEAPON_ORDER[n]);
    return;
  }
  switch(c){
    case 'Space':P.jumpBuf=.13;break;
    case 'KeyQ':P.wantDash=true;break;
    case 'KeyF':startGrapple();break;
    case 'KeyE':interact();break;
    case 'KeyR':if(build.on){build.shape=(build.shape+1)%BUILD_SHAPES.length;sfx('ui');}else startReload();break;
    case 'KeyG':throwGrenade();break;
    case 'KeyB':toggleBuild();break;
    case 'KeyX':switchWeapon(inv.last);break;
    case 'KeyT':P.flashlight=!P.flashlight;sfx('ui');break;
    case 'Tab':setScoreboard(true);break;
    case 'Enter':if(isAuth()&&G.waveState==='inter')G.interT=Math.min(G.interT,.4);break;
    case 'KeyP':case 'Escape':pauseGame();break;
  }
}
function onKeyUp(e){
  keys[e.code]=false;
  if(e.code==='KeyF')stopGrapple();
  if(e.code==='Tab')setScoreboard(false);
}
function bindInput(){
  document.addEventListener('pointerlockchange',onLockChange);
  document.addEventListener('mousemove',onMouseMove);
  document.addEventListener('mousedown',e=>{
    if(state!=='playing')return;
    if(!isPointerLocked()){if(e.target===canvas||e.target===document.body||UI.hud.contains(e.target))lockPointer();return;}
    if(e.button===0){firing=true;fireEdge=true;fireBufT=.18;}
    else if(e.button===2)aiming=true;
  });
  document.addEventListener('mouseup',e=>{
    if(e.button===0)firing=false;
    else if(e.button===2)aiming=false;
  });
  document.addEventListener('contextmenu',e=>e.preventDefault());
  document.addEventListener('wheel',e=>{
    if(state!=='playing'||!e.deltaY)return;
    const dir=e.deltaY>0?1:-1;
    if(build.on){build.mat=(build.mat+dir+BUILD_LIST.length)%BUILD_LIST.length;sfx('ui');}
    else cycleWeapon(dir);
  },{passive:true});
  addEventListener('keydown',onKeyDown);
  addEventListener('keyup',onKeyUp);
  addEventListener('blur',clearKeys);
  addEventListener('resize',onResize);
}
