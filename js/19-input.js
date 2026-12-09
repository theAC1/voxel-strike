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
function clearKeys(){for(const k in keys)keys[k]=false;firing=false;fireEdge=false;aiming=false;W.aimThrow=false;}
function pauseGame(){
  if(state!=='playing')return;
  state='paused';clearKeys();stopGrapple();setScoreboard(false);
  showScreen('pause');
  if(isPointerLocked())document.exitPointerLock();
}
function resumeGame(){
  if(state!=='paused')return;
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
  if(isPointerLocked())return;
  clearKeys();stopGrapple();
  if(state==='playing')pauseGame();
}
function onMouseMove(e){
  if(state!=='playing'||!isPointerLocked())return;
  const mx=clamp(e.movementX||0,-300,300),my=clamp(e.movementY||0,-300,300);
  const s=.0022*SET.sens*Math.min(1,Math.tan(fovCur*Math.PI/360)/Math.tan(SET.fov*Math.PI/360));     /* im Visier feinfühliger */
  yaw-=mx*s;pitch=clamp(pitch-my*s,-1.55,1.55);
  swayX=clamp(swayX+mx*.00012,-.03,.03);swayY=clamp(swayY+my*.00012,-.03,.03);
}
function onKeyDown(e){
  const c=e.code;
  if(c==='Tab'||c==='Space'||c.startsWith('Arrow')||c==='F1'||c==='F3')e.preventDefault();
  if(e.target&&(e.target.tagName==='INPUT'||e.target.tagName==='SELECT'))return;
  keys[c]=true;
  if(invOpen&&state==='paused'&&!e.repeat&&(c==='KeyI'||c==='Escape')){closeInventory();return;}
  if(state!=='playing'||e.repeat)return;
  if(c.startsWith('Digit')){
    const n=(+c.slice(5)+9)%10;                                    /* 1–9 = Platz 0–8, 0 = Platz 9 */
    if(build.on){if(n>=0&&n<BUILD_LIST.length){build.mat=n;sfx('ui');}}
    else if(n>=0&&n<WEAPON_ORDER.length)switchWeapon(mod('slotWeapon',WEAPON_ORDER[n],n));
    return;
  }
  switch(c){
    case 'Space':P.jumpBuf=.13;break;
    case 'KeyQ':P.wantDash=true;break;
    case 'KeyF':startGrapple();break;
    case 'KeyE':interact();break;
    case 'KeyR':if(build.on){build.shape=(build.shape+1)%BUILD_SHAPES.length;sfx('ui');}else startReload();break;
    case 'KeyG':throwStart();break;
    case 'KeyV':cycleThrow();break;
    case 'KeyH':useMed();break;
    case 'KeyJ':useCell();break;
    case 'KeyI':openInventory();break;
    case 'KeyB':toggleBuild();break;
    case 'KeyX':switchWeapon(inv.last);break;
    case 'KeyT':P.flashlight=!P.flashlight;sfx('ui');break;
    case 'Tab':setScoreboard(true);break;
    case 'Enter':if(isAuth()&&G.waveState==='inter')G.interT=Math.min(G.interT,.4);break;
    case 'KeyP':case 'Escape':pauseGame();break;
    default:if(has(KEYDOWN,c))KEYDOWN[c](e);
  }
}
function onKeyUp(e){
  keys[e.code]=false;
  if(e.code==='KeyF')stopGrapple();
  if(e.code==='KeyG')throwRelease();
  if(e.code==='Tab')setScoreboard(false);
  if(has(KEYUP,e.code))KEYUP[e.code](e);
}
function bindInput(){
  document.addEventListener('pointerlockchange',onLockChange);
  document.addEventListener('mousemove',onMouseMove);
  document.addEventListener('mousedown',e=>{
    if(state!=='playing')return;
    if(!isPointerLocked()){if(e.target===canvas||e.target===document.body||UI.hud.contains(e.target))lockPointer();return;}
    if(e.button===0){firing=true;fireEdge=true;fireBufT=.18;}
    else if(e.button===2)aiming=true;
    else if(has(MOUSEDOWN,e.button)){e.preventDefault();MOUSEDOWN[e.button](e);}
  });
  document.addEventListener('mouseup',e=>{
    if(e.button===0)firing=false;
    else if(e.button===2)aiming=false;
  });
  document.addEventListener('contextmenu',e=>e.preventDefault());
  document.addEventListener('wheel',e=>{
    if(state!=='playing'||!e.deltaY)return;
    const dir=e.deltaY>0?1:-1;
    const ads=adsOf(inv.cur);
    if(build.on){build.mat=(build.mat+dir+BUILD_LIST.length)%BUILD_LIST.length;sfx('ui');}
    else if(W.zoom>.5&&ads&&ads.fov2){const z=dir<0?1:0;if(z!==W.zlvl){W.zlvl=z;sfx('ads');}}      /* Zielfernrohr: Zoomstufe */
    else if(W.zoom<.3)cycleWeapon(dir);
  },{passive:true});
  addEventListener('keydown',onKeyDown);
  addEventListener('keyup',onKeyUp);
  addEventListener('blur',clearKeys);
  addEventListener('resize',onResize);
}
