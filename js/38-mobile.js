'use strict';
/* ---------------- Android / Smartphone: Multi-Touch-Steuerung und mobiles HUD ---------------- */
const MOB={
  el:null,joyZone:null,joyBase:null,joyKnob:null,look:null,
  fire:null,aim:null,zoom:null,jump:null,crouch:null,reload:null,
  dash:null,grap:null,thr:null,thrType:null,use:null,bld:null,cls:null,
  med:null,cell:null,top:null,pause:null,inv:null,invBadge:null,lamp:null,
  wave:null,coreN:null,ping:null,fs:null,rotate:null,
  joyId:null,joyOx:0,joyOy:0,
  lookId:null,lookX:0,lookY:0,
  fireId:null,fireX:0,fireY:0,
  thrId:null,thrX:0,thrY:0,
  jumpId:null,grapId:null,useId:null,mineId:null,
  rotDismiss:false,ready:false
};

function mobTouchById(list,id){
  for(let i=0;i<list.length;i++)if(list[i].identifier===id)return list[i];
  return null;
}
function mobResetAll(){
  MOB.joyId=MOB.lookId=MOB.fireId=MOB.thrId=MOB.jumpId=MOB.grapId=MOB.useId=MOB.mineId=null;
  touchIn.f=0;touchIn.r=0;touchIn.sprint=false;
  setFireSource(4,false);
  if(aimMask&4)setAimSource(4,false);
  keys.Space=false;keys.KeyE=false;
  if(MOB.joyKnob)MOB.joyKnob.style.transform='translate(0px,0px)';
  if(MOB.joyBase)MOB.joyBase.classList.remove('active','sprint');
  if(MOB.el)MOB.el.querySelectorAll('.tb.down').forEach(b=>b.classList.remove('down'));
}
function syncTouchUI(){
  const on=isTouchActive();
  document.body.classList.toggle('touch-ui',on);
  if(!on)mobResetAll();
  if(MOB.el)MOB.el.classList.toggle('hidden',!on);
  mobUpdateRotate();
}
function mobTryFullscreen(){
  if(!isTouchActive())return;
  try{
    const el=document.documentElement;
    if(!document.fullscreenElement&&el.requestFullscreen){
      const p=el.requestFullscreen({navigationUI:'hide'});
      if(p&&p.catch)p.catch(()=>{});
    }
    if(screen.orientation&&screen.orientation.lock){
      const p=screen.orientation.lock('landscape');
      if(p&&p.catch)p.catch(()=>{});
    }
  }catch(e){}
}
function mobToggleFullscreen(){
  try{
    if(document.fullscreenElement){
      const p=document.exitFullscreen&&document.exitFullscreen();
      if(p&&p.catch)p.catch(()=>{});
    }else mobTryFullscreen();
  }catch(e){}
}
function mobUpdateRotate(){
  if(!MOB.rotate)return;
  const show=isTouchActive()&&state==='playing'&&!MOB.rotDismiss&&innerHeight>innerWidth*1.05;
  MOB.rotate.classList.toggle('hidden',!show);
}

/* Hilfsfunktionen für Touch-Buttons */
function mobBtn(cls,label,sub){
  const b=el('button','tb '+cls);
  b.type='button';
  b.append(el('span','tb-lbl',label));
  if(sub!==undefined)b.append(el('small','tb-sub',sub));
  return b;
}
function mobTap(btn,fn){
  btn.addEventListener('touchstart',e=>{
    e.preventDefault();e.stopPropagation();
    lastTouchT=performance.now();initAudio();
    btn.classList.add('down');
    fn();
  },{passive:false});
  const up=()=>{btn.classList.remove('down');};
  btn.addEventListener('touchend',up,{passive:true});
  btn.addEventListener('touchcancel',up,{passive:true});
  btn.addEventListener('click',e=>{
    if(performance.now()-lastTouchT<500)return;
    e.stopPropagation();initAudio();fn();
  });
}

function buildMobileHUD(){
  if(MOB.ready||!UI.hud)return;
  MOB.ready=true;
  const root=el('div','touch-hud hidden');
  root.id='touchHud';

  /* Blickfeld-Fläche rechts/Mitte hinter den Tasten */
  const look=el('div','t-look');look.id='tLook';

  /* Virtueller Analog-Stick links */
  const jz=el('div','t-joy-zone');jz.id='tJoyZone';
  const jb=el('div','t-joy-base');jb.id='tJoyBase';
  const jk=el('div','t-joy-knob');jk.id='tJoyKnob';
  jb.append(jk);jz.append(jb);

  /* Obere Leiste: Pause, Inventar, Licht, Welle, Vollbild, Ping, Impuls */
  const top=el('div','t-top');top.id='tTop';
  const bPause=mobBtn('tb-sm','II');
  const bInv=mobBtn('tb-sm tb-inv','INV');
  const invBadge=el('i','tb-badge hidden');bInv.append(invBadge);
  const bLamp=mobBtn('tb-sm','LICHT');
  const bWave=mobBtn('tb-sm tb-accent hidden','▶ Welle');
  const bCoreN=mobBtn('tb-sm tb-warn hidden','Impuls');
  const bPing=mobBtn('tb-sm hidden','Ping');
  const bFs=mobBtn('tb-sm','VOLL');
  top.append(bPause,bInv,bLamp,bWave,bCoreN,bPing,bFs);

  /* Schnell-Items links über dem Stick */
  const quick=el('div','t-quick');
  const bMed=mobBtn('tb-pill tb-heal','+ Med','0');
  const bCell=mobBtn('tb-pill tb-shield','◆ Zelle','0');
  const bBuild=mobBtn('tb-pill tb-build','Bau');
  const bCls=mobBtn('tb-pill tb-cls hidden','★');
  quick.append(bMed,bCell,bBuild,bCls);

  /* Kampf- & Bewegungs-Buttons rechts */
  const act=el('div','t-act');
  const bFire=mobBtn('tb-fire','FEUER');
  const bAim=mobBtn('tb-aim','ZIEL');
  const bZoom=mobBtn('tb-zoom hidden','4×');
  const bJump=mobBtn('tb-jump','▲');
  const bCrouch=mobBtn('tb-crouch','▼');
  const bReload=mobBtn('tb-reload','↻');
  const bDash=mobBtn('tb-dash','DASH');
  const bGrap=mobBtn('tb-grap','HAKEN');
  const bThrow=mobBtn('tb-throw','WURF','2');
  const bThrType=mobBtn('tb-thrtype','TYP');
  const bUse=mobBtn('tb-use hidden','BENUTZEN');
  act.append(bFire,bAim,bZoom,bJump,bCrouch,bReload,bDash,bGrap,bThrow,bThrType,bUse);

  /* Hochformat-Hinweis (nicht blockierend) */
  const rot=el('div','t-rotate hidden');rot.id='tRotate';
  const rotTxt=el('span','','Querformat empfohlen · Vollbild');
  const rotX=el('button','t-rotx','×');rotX.type='button';
  rot.append(rotTxt,rotX);

  root.append(look,jz,top,quick,act,rot);
  UI.hud.append(root);

  Object.assign(MOB,{
    el:root,joyZone:jz,joyBase:jb,joyKnob:jk,look,
    fire:bFire,aim:bAim,zoom:bZoom,jump:bJump,crouch:bCrouch,reload:bReload,
    dash:bDash,grap:bGrap,thr:bThrow,thrType:bThrType,use:bUse,bld:bBuild,cls:bCls,
    med:bMed,cell:bCell,top,pause:bPause,inv:bInv,invBadge,lamp:bLamp,
    wave:bWave,coreN:bCoreN,ping:bPing,fs:bFs,rotate:rot
  });

  bindMobileControls();
  bindMobileHUDDelegation();
  syncTouchUI();
}

function bindMobileControls(){
  /* --- Linker Analog-Joystick --- */
  const JR=52;
  const setJoy=(tx,ty)=>{
    const dx=tx-MOB.joyOx,dy=ty-MOB.joyOy,d=Math.hypot(dx,dy);
    const cd=Math.min(d,JR),ux=d>0?dx/d:0,uy=d>0?dy/d:0;
    const kx=ux*cd,ky=uy*cd;
    MOB.joyKnob.style.transform='translate('+kx.toFixed(1)+'px,'+ky.toFixed(1)+'px)';
    const n=cd/JR;
    if(n<.12){touchIn.r=0;touchIn.f=0;touchIn.sprint=false;}
    else{
      const mag=(n-.12)/.88;
      touchIn.r=ux*mag;touchIn.f=-uy*mag;
      touchIn.sprint=n>=.80&&touchIn.f>.62;
    }
    MOB.joyBase.classList.toggle('sprint',touchIn.sprint);
  };
  MOB.joyZone.addEventListener('touchstart',e=>{
    if(state!=='playing')return;
    e.preventDefault();e.stopPropagation();
    lastTouchT=performance.now();initAudio();
    if(MOB.joyId!==null)return;
    const t=e.changedTouches[0];
    MOB.joyId=t.identifier;
    const r=MOB.joyZone.getBoundingClientRect();
    /* Zentrum schwebt leicht zum Daumen, bleibt aber im unteren linken Bereich */
    const bx=clamp(t.clientX-r.left,58,Math.max(58,r.width-58));
    const by=clamp(t.clientY-r.top,58,Math.max(58,r.height-58));
    MOB.joyBase.style.left=bx+'px';MOB.joyBase.style.top=by+'px';
    MOB.joyOx=r.left+bx;MOB.joyOy=r.top+by;
    MOB.joyBase.classList.add('active');
    setJoy(t.clientX,t.clientY);
  },{passive:false});
  MOB.joyZone.addEventListener('touchmove',e=>{
    if(MOB.joyId===null)return;
    const t=mobTouchById(e.changedTouches,MOB.joyId);
    if(!t)return;
    e.preventDefault();
    setJoy(t.clientX,t.clientY);
  },{passive:false});
  const endJoy=e=>{
    if(MOB.joyId===null)return;
    if(!mobTouchById(e.changedTouches,MOB.joyId))return;
    MOB.joyId=null;touchIn.f=0;touchIn.r=0;touchIn.sprint=false;
    MOB.joyKnob.style.transform='translate(0px,0px)';
    MOB.joyBase.classList.remove('active','sprint');
  };
  MOB.joyZone.addEventListener('touchend',endJoy,{passive:true});
  MOB.joyZone.addEventListener('touchcancel',endJoy,{passive:true});

  /* --- Rechte Blickfläche --- */
  MOB.look.addEventListener('touchstart',e=>{
    if(state!=='playing')return;
    e.preventDefault();
    lastTouchT=performance.now();initAudio();
    if(MOB.lookId!==null)return;
    const t=e.changedTouches[0];
    MOB.lookId=t.identifier;MOB.lookX=t.clientX;MOB.lookY=t.clientY;
  },{passive:false});
  MOB.look.addEventListener('touchmove',e=>{
    if(MOB.lookId===null||state!=='playing')return;
    const t=mobTouchById(e.changedTouches,MOB.lookId);
    if(!t)return;
    e.preventDefault();
    applyLookDelta((t.clientX-MOB.lookX)*1.45,(t.clientY-MOB.lookY)*1.45);
    MOB.lookX=t.clientX;MOB.lookY=t.clientY;
  },{passive:false});
  const endLook=e=>{if(MOB.lookId!==null&&mobTouchById(e.changedTouches,MOB.lookId))MOB.lookId=null;};
  MOB.look.addEventListener('touchend',endLook,{passive:true});
  MOB.look.addEventListener('touchcancel',endLook,{passive:true});

  /* --- Feuer-Button (halten + beim Ziehen mitzielen) --- */
  MOB.fire.addEventListener('touchstart',e=>{
    if(state!=='playing')return;
    e.preventDefault();e.stopPropagation();
    lastTouchT=performance.now();initAudio();
    if(MOB.fireId!==null)return;
    const t=e.changedTouches[0];
    MOB.fireId=t.identifier;MOB.fireX=t.clientX;MOB.fireY=t.clientY;
    MOB.fire.classList.add('down');
    setFireSource(4,true);
  },{passive:false});
  MOB.fire.addEventListener('touchmove',e=>{
    if(MOB.fireId===null||state!=='playing')return;
    const t=mobTouchById(e.changedTouches,MOB.fireId);
    if(!t)return;
    e.preventDefault();
    applyLookDelta((t.clientX-MOB.fireX)*1.35,(t.clientY-MOB.fireY)*1.35);
    MOB.fireX=t.clientX;MOB.fireY=t.clientY;
  },{passive:false});
  const endFire=e=>{
    if(MOB.fireId===null||!mobTouchById(e.changedTouches,MOB.fireId))return;
    MOB.fireId=null;MOB.fire.classList.remove('down');
    setFireSource(4,false);
  };
  MOB.fire.addEventListener('touchend',endFire,{passive:true});
  MOB.fire.addEventListener('touchcancel',endFire,{passive:true});

  /* --- Zielen (Umschalten) / im Baumodus: Abbauen (halten) --- */
  MOB.aim.addEventListener('touchstart',e=>{
    if(state!=='playing')return;
    e.preventDefault();e.stopPropagation();
    lastTouchT=performance.now();initAudio();
    MOB.aim.classList.add('down');
    if(build.on){
      if(MOB.mineId===null){MOB.mineId=e.changedTouches[0].identifier;setAimSource(4,true);}
    }else{
      aiming=!aiming;
    }
  },{passive:false});
  const endAim=e=>{
    MOB.aim.classList.remove('down');
    if(MOB.mineId!==null&&mobTouchById(e.changedTouches,MOB.mineId)){
      MOB.mineId=null;setAimSource(4,false);
    }
  };
  MOB.aim.addEventListener('touchend',endAim,{passive:true});
  MOB.aim.addEventListener('touchcancel',endAim,{passive:true});
  MOB.aim.addEventListener('click',e=>{
    if(performance.now()-lastTouchT<500||state!=='playing')return;
    e.stopPropagation();
    if(!build.on)aiming=!aiming;
  });

  /* Zielfernrohr-Zoomstufe (4× / 8×) */
  mobTap(MOB.zoom,()=>{
    if(state!=='playing')return;
    const ads=adsOf(inv.cur);
    if(ads&&ads.fov2){W.zlvl=W.zlvl?0:1;sfx('ads');}
  });

  /* --- Springen / Gleiter (halten = Space) --- */
  MOB.jump.addEventListener('touchstart',e=>{
    if(state!=='playing')return;
    e.preventDefault();e.stopPropagation();
    lastTouchT=performance.now();initAudio();
    if(MOB.jumpId===null)MOB.jumpId=e.changedTouches[0].identifier;
    MOB.jump.classList.add('down');
    keys.Space=true;P.jumpBuf=.13;
  },{passive:false});
  const endJump=e=>{
    if(MOB.jumpId!==null&&!mobTouchById(e.changedTouches,MOB.jumpId))return;
    MOB.jumpId=null;MOB.jump.classList.remove('down');keys.Space=false;
  };
  MOB.jump.addEventListener('touchend',endJump,{passive:true});
  MOB.jump.addEventListener('touchcancel',endJump,{passive:true});

  /* --- Greifhaken (halten) --- */
  MOB.grap.addEventListener('touchstart',e=>{
    if(state!=='playing')return;
    e.preventDefault();e.stopPropagation();
    lastTouchT=performance.now();initAudio();
    if(MOB.grapId===null)MOB.grapId=e.changedTouches[0].identifier;
    MOB.grap.classList.add('down');
    startGrapple();
  },{passive:false});
  const endGrap=e=>{
    if(MOB.grapId!==null&&!mobTouchById(e.changedTouches,MOB.grapId))return;
    MOB.grapId=null;MOB.grap.classList.remove('down');stopGrapple();
  };
  MOB.grap.addEventListener('touchend',endGrap,{passive:true});
  MOB.grap.addEventListener('touchcancel',endGrap,{passive:true});

  /* --- Werfen (halten = Flugbahn + beim Ziehen zielen, loslassen = werfen) --- */
  MOB.thr.addEventListener('touchstart',e=>{
    if(state!=='playing')return;
    e.preventDefault();e.stopPropagation();
    lastTouchT=performance.now();initAudio();
    if(MOB.thrId!==null)return;
    const t=e.changedTouches[0];
    MOB.thrId=t.identifier;MOB.thrX=t.clientX;MOB.thrY=t.clientY;
    MOB.thr.classList.add('down');
    throwStart();
  },{passive:false});
  MOB.thr.addEventListener('touchmove',e=>{
    if(MOB.thrId===null||state!=='playing')return;
    const t=mobTouchById(e.changedTouches,MOB.thrId);
    if(!t)return;
    e.preventDefault();
    applyLookDelta((t.clientX-MOB.thrX)*1.2,(t.clientY-MOB.thrY)*1.2);
    MOB.thrX=t.clientX;MOB.thrY=t.clientY;
  },{passive:false});
  const endThr=e=>{
    if(MOB.thrId===null||!mobTouchById(e.changedTouches,MOB.thrId))return;
    MOB.thrId=null;MOB.thr.classList.remove('down');
    throwRelease();
  };
  MOB.thr.addEventListener('touchend',endThr,{passive:true});
  MOB.thr.addEventListener('touchcancel',endThr,{passive:true});

  /* --- Interagieren (halten für Koop-Aufheben & Reparieren) --- */
  MOB.use.addEventListener('touchstart',e=>{
    if(state!=='playing')return;
    e.preventDefault();e.stopPropagation();
    lastTouchT=performance.now();initAudio();
    if(MOB.useId===null)MOB.useId=e.changedTouches[0].identifier;
    MOB.use.classList.add('down');
    keys.KeyE=true;interact();
  },{passive:false});
  const endUse=e=>{
    if(MOB.useId!==null&&!mobTouchById(e.changedTouches,MOB.useId))return;
    MOB.useId=null;MOB.use.classList.remove('down');keys.KeyE=false;
    if(has(KEYUP,'KeyE'))KEYUP.KeyE({code:'KeyE'});
  };
  MOB.use.addEventListener('touchend',endUse,{passive:true});
  MOB.use.addEventListener('touchcancel',endUse,{passive:true});
  MOB.use.addEventListener('click',e=>{
    if(performance.now()-lastTouchT<500||state!=='playing')return;
    e.stopPropagation();interact();
  });

  /* --- Einfache Tipp-Tasten --- */
  mobTap(MOB.crouch,()=>{if(state==='playing')keys.KeyC=!keys.KeyC;});
  mobTap(MOB.reload,()=>{
    if(state!=='playing')return;
    if(build.on){build.shape=(build.shape+1)%BUILD_SHAPES.length;sfx('ui');}
    else startReload();
  });
  mobTap(MOB.dash,()=>{if(state==='playing')P.wantDash=true;});
  mobTap(MOB.thrType,()=>{if(state==='playing')cycleThrow();});
  mobTap(MOB.bld,()=>{if(state==='playing')toggleBuild();});
  mobTap(MOB.cls,()=>{if(state==='playing'&&typeof useAbility==='function')useAbility();});
  mobTap(MOB.med,()=>{if(state==='playing')useMed();});
  mobTap(MOB.cell,()=>{if(state==='playing')useCell();});
  mobTap(MOB.pause,()=>{if(state==='playing')pauseGame();});
  mobTap(MOB.inv,()=>{if(state==='playing')openInventory();});
  mobTap(MOB.lamp,()=>{if(state==='playing'){P.flashlight=!P.flashlight;sfx('ui');}});
  mobTap(MOB.wave,()=>{if(state==='playing'&&isAuth()&&G.waveState==='inter')G.interT=Math.min(G.interT,.4);});
  mobTap(MOB.coreN,()=>{if(state==='playing'&&has(KEYDOWN,'KeyN'))KEYDOWN.KeyN({code:'KeyN'});});
  mobTap(MOB.ping,()=>{if(state==='playing'&&has(MOUSEDOWN,1))MOUSEDOWN[1]({button:1,preventDefault(){}});});
  mobTap(MOB.fs,mobToggleFullscreen);

  /* Hochformat-Banner */
  MOB.rotate.addEventListener('click',e=>{
    if(e.target.classList.contains('t-rotx')){MOB.rotDismiss=true;mobUpdateRotate();}
    else mobTryFullscreen();
  });
}

/* Waffenleiste, Bauleiste und Hinweis-Banner direkt antippbar machen */
function bindMobileHUDDelegation(){
  const pickSlot=e=>{
    if(!isTouchActive()||state!=='playing')return;
    const s=e.target&&e.target.closest?e.target.closest('.slot'):null;
    if(!s||!s.parentNode)return;
    e.preventDefault();e.stopPropagation();
    const i=Array.prototype.indexOf.call(s.parentNode.children,s);
    if(i>=0&&i<WEAPON_ORDER.length)switchWeapon(mod('slotWeapon',WEAPON_ORDER[i],i));
  };
  UI.slots.addEventListener('touchstart',pickSlot,{passive:false});
  UI.slots.addEventListener('click',pickSlot);

  const pickMat=e=>{
    if(!isTouchActive()||state!=='playing'||!build.on)return;
    const m=e.target&&e.target.closest?e.target.closest('.mat'):null;
    if(!m||!m.parentNode)return;
    e.preventDefault();e.stopPropagation();
    const i=Array.prototype.indexOf.call(m.parentNode.children,m);
    if(i>=0&&i<BUILD_LIST.length){build.mat=i;sfx('ui');}
  };
  UI.buildBar.addEventListener('touchstart',pickMat,{passive:false});
  UI.buildBar.addEventListener('click',pickMat);

  /* Hinweis in der Mitte (z. B. Kiste, Automat, Schrein) antippbar */
  const tapPrompt=e=>{
    if(!isTouchActive()||state!=='playing')return;
    e.preventDefault();e.stopPropagation();
    interact();
  };
  UI.prompt.addEventListener('touchstart',tapPrompt,{passive:false});
  UI.prompt.addEventListener('click',tapPrompt);
}

/* HUD-Zustand der Touch-Buttons aktualisieren */
function updateMobileHUD(){
  if(!MOB.ready||!isTouchActive()||state!=='playing')return;
  const b=build.on;
  setTxt(MOB.fire.firstElementChild,b?'BAUEN':'FEUER');
  setTxt(MOB.aim.firstElementChild,b?'ABBAU':'ZIEL');
  setTxt(MOB.reload.firstElementChild,b?'FORM':'↻');
  MOB.aim.classList.toggle('on',!b&&aiming);
  MOB.crouch.classList.toggle('on',!!keys.KeyC||P.sliding);
  MOB.bld.classList.toggle('on',b);
  MOB.lamp.classList.toggle('on',P.flashlight);
  MOB.dash.classList.toggle('cd',P.dashCd>0);
  MOB.grap.classList.toggle('cd',P.grapple.cd>0&&!P.grapple.on);
  MOB.grap.classList.toggle('on',P.grapple.on);

  /* Zoom-Stufe im Zielfernrohr */
  const ads=adsOf(inv.cur),showZoom=!b&&W.zoom>.5&&ads&&!!ads.fov2;
  MOB.zoom.classList.toggle('hidden',!showZoom);
  if(showZoom)setTxt(MOB.zoom.firstElementChild,W.zlvl?'8×':'4×');

  /* Wurfgegenstand */
  const tn=inv.throw[inv.thr]|0;
  const tLbl=inv.thr==='frag'?'Gran.':(inv.thr==='molotov'?'Molo.':'Frost');
  setTxt(MOB.thr.firstElementChild,tLbl);
  setTxt(MOB.thr.lastElementChild,String(tn));
  MOB.thr.classList.toggle('cd',tn<=0);
  MOB.thr.classList.toggle('on',W.aimThrow);

  /* Medikit & Schildzelle */
  setTxt(MOB.med.lastElementChild,String(PR.med|0));
  MOB.med.classList.toggle('cd',PR.med<=0);
  setTxt(MOB.cell.lastElementChild,String(PR.cell|0));
  MOB.cell.classList.toggle('cd',PR.cell<=0);

  /* Inventar-Punkte */
  MOB.invBadge.classList.toggle('hidden',PR.pts<=0);
  if(PR.pts>0)setTxt(MOB.invBadge,String(PR.pts));

  /* Nächste Welle / Kernimpuls / Koop-Ping */
  MOB.wave.classList.toggle('hidden',!(isAuth()&&G.waveState==='inter'&&rule('waves')));
  MOB.coreN.classList.toggle('hidden',G.mode!=='core');
  MOB.ping.classList.toggle('hidden',NET.mode==='solo');

  /* Klassenfähigkeit */
  const ab=typeof CLASSES!=='undefined'&&PR.cls&&CLASSES[PR.cls]?CLASSES[PR.cls].abil:null;
  MOB.cls.classList.toggle('hidden',!ab);
  if(ab){
    const cd=Math.ceil(PR.ablCd||0);
    setTxt(MOB.cls.firstElementChild,cd>0?cd+'s':'★ '+ab.short.slice(0,6));
    MOB.cls.classList.toggle('cd',cd>0);
  }

  /* Kontext-Button «Benutzen»: erscheint, wenn ein Objekt/Mitspieler in Reichweite ist */
  const pt=UI.prompt&&UI.prompt.classList.contains('show')?(UI.prompt._v||''):'';
  const showUse=!!pt&&!P.dead&&!W.aimThrow;
  MOB.use.classList.toggle('hidden',!showUse);
  if(showUse){
    const clean=pt.replace(/^[A-Z]\s+/,'').split('·')[0].trim();
    setTxt(MOB.use.firstElementChild,clean.length>14?clean.slice(0,13)+'…':(clean||'BENUTZEN'));
  }

  mobUpdateRotate();
}

/* Automatische Touch-Erkennung & Vollbild-Hilfe beim Start */
document.addEventListener('touchstart',e=>{
  lastTouchT=performance.now();
  initAudio();
  if(SET.touchMode==='auto'&&!touchSeen){
    const t=e.target;
    if(t===canvas||(UI.hud&&UI.hud.contains(t))){touchSeen=true;syncTouchUI();}
  }
},{capture:true,passive:true});

on('hud',updateMobileHUD);
on('start',mobTryFullscreen);
on('reset',mobResetAll);
on('died',mobResetAll);
addEventListener('blur',mobResetAll);
addEventListener('resize',()=>{if(MOB.ready)mobUpdateRotate();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)mobResetAll();});

window.addEventListener('load',()=>{
  buildMobileHUD();
  /* Beim Start/Fortsetzen auf Smartphones optional Vollbild + Querformat anfragen */
  for(const id of ['btnContinue','btnResume']){
    if(UI[id])UI[id].addEventListener('click',mobTryFullscreen);
  }
  if(UI.modeList)UI.modeList.addEventListener('click',e=>{
    if(e.target&&e.target.closest&&e.target.closest('button'))mobTryFullscreen();
  });
});
