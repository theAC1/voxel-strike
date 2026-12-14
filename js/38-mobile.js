'use strict';
/* ---------------- Android / Smartphone: Multi-Touch und Layout-Editor ---------------- */
const LS_TOUCH='voxelstrike.touchlayout';

/* Standard für zwei Daumen mit freier Bildschirmmitte.
   x, y = Bildschirm-Anteil (0..1) · s = Grösse (0.6..1.8) · a = Deckkraft (0.3..1.0) */
const MOB_DEF={
  joy:    {label:'Bewegungs-Stick',   x:.115,y:.74, s:1.0, a:.90},
  fire:   {label:'Feuer',             x:.815,y:.66, s:1.05,a:.92},
  fireL:  {label:'Zweites Feuer',     x:.085,y:.46, s:1.0, a:.86},
  aim:    {label:'Zielen / Visier',   x:.715,y:.56, s:1.0, a:.90},
  zoom:   {label:'Zoomstufe (4×/8×)', x:.635,y:.56, s:1.0, a:.92},
  jump:   {label:'Springen / Gleiter',x:.91, y:.54, s:1.0, a:.90},
  crouch: {label:'Ducken / Slide',    x:.72, y:.79, s:1.0, a:.90},
  reload: {label:'Nachladen / Form',  x:.82, y:.88, s:1.0, a:.90},
  dash:   {label:'Dash',              x:.91, y:.74, s:1.0, a:.88},
  thr:    {label:'Werfen (Granate)',  x:.80, y:.42, s:1.0, a:.88},
  thrType:{label:'Wurf-Typ',          x:.725,y:.40, s:1.0, a:.86},
  grap:   {label:'Greifhaken',        x:.90, y:.37, s:1.0, a:.88},
  use:    {label:'Benutzen',      x:.63, y:.35, s:1.0, a:.95},
  cls:    {label:'Klassenfähigkeit',  x:.265,y:.60, s:1.0, a:.90},
  cell:   {label:'Schildzelle',       x:.265,y:.73, s:1.0, a:.88},
  med:    {label:'Medikit',           x:.265,y:.85, s:1.0, a:.88},
  bld:    {label:'Baumodus',          x:.185,y:.46, s:1.0, a:.88},
  top:    {label:'Obere Leiste',      x:.52, y:.065,s:1.0, a:.90},
  slots:  {label:'Waffen- / Bauleiste',x:.50,y:.92, s:1.0, a:.92}
};
const MOB_IDS=Object.keys(MOB_DEF);

const MOB={
  el:null,joyZone:null,joyBase:null,joyKnob:null,look:null,
  fire:null,fireL:null,aim:null,zoom:null,jump:null,crouch:null,reload:null,
  dash:null,grap:null,thr:null,thrType:null,use:null,bld:null,cls:null,
  med:null,cell:null,top:null,pause:null,inv:null,invBadge:null,lamp:null,
  wave:null,coreN:null,ping:null,fs:null,
  items:{},layout:{},barTouch:null,
  joyId:null,joyOx:0,joyOy:0,joySprinting:false,
  lookId:null,lookX:0,lookY:0,lastLookT:0,
  fireId:null,fireX:0,fireY:0,fireLId:null,
  thrId:null,thrX:0,thrY:0,
  jumpId:null,grapId:null,useId:null,mineId:null,
  btnLookId:null,btnLookX:0,btnLookY:0,btnLookMoved:false,
  adsFireOn:false,useLatch:false,hint:{label:'',kind:''},
  gyroOn:false,gyroA:null,gyroB:null,gyroG:null,
  editing:false,editSel:'fire',editSnap:null,editBar:null,editBarBot:false,
  editName:null,editSize:null,editSizeV:null,editAlpha:null,editAlphaV:null,
  prevHudVis:false,ready:false,lastVibe:0
};

function mobVibe(ms){
  if(!SET.vibrate||!isTouchActive()||NET.headless)return;
  const now=performance.now();
  if(now-MOB.lastVibe<40)return;
  MOB.lastVibe=now;
  try{
    if(typeof window.AndroidLan?.touchFeedback==='function')window.AndroidLan.touchFeedback(ms>=12);
    else navigator.vibrate?.(ms||12);
  }catch(e){}
}
function mobTouchById(list,id){
  for(let i=0;i<list.length;i++)if(list[i].identifier===id)return list[i];
  return null;
}
function mobCloneLayout(src){
  const out={};
  for(const k of MOB_IDS){
    const d=MOB_DEF[k],v=src&&src[k];
    out[k]={
      x:clamp(v&&Number.isFinite(v.x)?v.x:d.x,.04,.96),
      y:clamp(v&&Number.isFinite(v.y)?v.y:d.y,.05,.95),
      s:clamp(v&&Number.isFinite(v.s)?v.s:d.s,.6,1.8),
      a:clamp(v&&Number.isFinite(v.a)?v.a:d.a,.3,1)
    };
  }
  return out;
}
function loadTouchLayout(){
  MOB.layout=mobCloneLayout(lsGet(LS_TOUCH));
}
function saveTouchLayout(){
  return lsSet(LS_TOUCH,MOB.layout);
}
function resetTouchLayout(quiet){
  if(!MOB.editing){
    try{localStorage.removeItem(LS_TOUCH);}catch(e){toast('Layout konnte nicht zurückgesetzt werden');return;}
  }
  MOB.layout=mobCloneLayout(null);
  applyTouchLayout();
  if(MOB.editing)mobEditSyncBar();
  if(!quiet)toast(MOB.editing?'Standard geladen · zum Übernehmen speichern':'Standardbelegung wiederhergestellt');
}
function resetTouchItem(id){
  if(!has(MOB_DEF,id))return;
  const d=MOB_DEF[id];
  MOB.layout[id]={x:mobStickRight()?1-d.x:d.x,y:d.y,s:d.s,a:d.a};
  applyTouchLayout();
  if(MOB.editing)mobEditSyncBar();
}
function mobScale(){
  return clamp(Math.min(innerWidth/685,innerHeight/365),.80,1);
}
function mobJoyRadius(){
  const c=MOB.layout.joy||MOB_DEF.joy;
  return 52*c.s*mobScale();
}
const mobStickRight=()=>MOB.layout.joy?.x>.5;
function mirrorTouchLayout(){
  if(!MOB.editing)return;
  for(const c of Object.values(MOB.layout))c.x=1-c.x;
  applyTouchLayout();mobEditSyncBar();sfx('ui');
}
/* Berücksichtigt die halbe Grösse nach der Skalierung und die Displayaussparungen. */
function mobAnchor(p,near,far,start,end){
  return 'clamp(calc(env(safe-area-inset-'+start+',0px) + '+near+'px),'+(p*100).toFixed(2)+'%,calc(100% - env(safe-area-inset-'+end+',0px) - '+far+'px))';
}
function applyTouchLayout(){
  if(!MOB.ready)return;
  // Der schwebende Stick folgt seiner Ruheposition auch beim Seitenwechsel.
  const joy=MOB.layout.joy||MOB_DEF.joy,right=mobStickRight();
  const zoneWidth=clamp((right?1-joy.x:joy.x)+mobJoyRadius()/innerWidth,.44,.64);
  const zoneTop=clamp(joy.y-mobJoyRadius()/innerHeight,0,.12);
  document.body.classList.toggle('stick-right',right);
  Object.assign(MOB.joyZone.style,{left:right?'auto':'0',right:right?'0':'auto',
    width:zoneWidth*100+'%',top:zoneTop*100+'%',height:(1-zoneTop)*100+'%'});
  // Grössen vor den Schreibzugriffen auslesen, damit ein Drag nur einen Layoutdurchlauf braucht.
  const bounds={};
  for(const id of MOB_IDS){
    const node=MOB.items[id];
    if(node)bounds[id]=[node.offsetWidth/2,node.offsetHeight/2];
  }
  const buildW=UI.buildBar.offsetWidth/2,buildH=UI.buildBar.offsetHeight/2;
  const ammoW=UI.weaponBox.offsetWidth/2,ammoH=UI.weaponBox.offsetHeight;
  for(const id of MOB_IDS){
    const node=MOB.items[id],c=MOB.layout[id]||MOB_DEF[id];
    if(!node)continue;
    const [w,h]=bounds[id],{x,y}=c;
    const s=Math.min(c.s*(id==='top'||id==='slots'?1:mobScale()),(innerWidth-8)/Math.max(2*w,1));
    if(id==='slots'){
      // Beide Leisten haben denselben Anker. Oberhalb bleibt Platz für die Munition.
      const dx=Math.ceil(Math.max(w*s,buildW*s,ammoW))+3,dy=Math.ceil(Math.max(h,buildH)*s)+3;
      const left=mobAnchor(x,dx,dx,'left','right'),top=mobAnchor(y,dy+ammoH+3,dy,'top','bottom');
      for(const bar of [UI.slots,UI.buildBar]){
        Object.assign(bar.style,{left,top,bottom:'auto',right:'auto',
          transform:'translate(-50%,-50%) scale('+s.toFixed(2)+')',opacity:c.a.toFixed(2)});
      }
      Object.assign(UI.weaponBox.style,{left,top:'calc('+top+' - '+(dy+Math.ceil(ammoH/2))+'px)',bottom:'auto',right:'auto'});
      continue;
    }
    const dx=Math.ceil(w*s)+2,dy=Math.ceil(h*s)+2;
    node.style.left=mobAnchor(x,dx,dx,'left','right');
    node.style.top=mobAnchor(y,dy,dy,'top','bottom');
    if(id==='joy'){
      MOB.homeLeft=node.style.left;MOB.homeTop=node.style.top;
      if(MOB.joyId!==null){node.style.left=MOB.joyOx+'px';node.style.top=MOB.joyOy+'px';}
    }
    node.style.transform='translate(-50%,-50%) scale('+s.toFixed(2)+')';
    node.style.opacity=c.a.toFixed(2);
  }
  /* Linker Feuer-Button gemäss Einstellung ein-/ausblenden */
  if(MOB.fireL)MOB.fireL.classList.toggle('hidden',!SET.leftFire&&!MOB.editing);
}
function mobClearInlineHUD(){
  for(const n of [UI.slots,UI.buildBar,UI.weaponBox]){
    if(!n)continue;
    n.style.left='';n.style.top='';n.style.bottom='';n.style.right='';n.style.transform='';n.style.opacity='';
  }
}

function mobRestoreJoyHome(){
  if(!MOB.joyBase)return;
  const c=MOB.layout.joy||MOB_DEF.joy;
  const {x,y}=c;
  MOB.joyBase.style.left=MOB.homeLeft||(x*100).toFixed(2)+'%';
  MOB.joyBase.style.top=MOB.homeTop||(y*100).toFixed(2)+'%';
}
function mobEndUse(cancel){
  MOB.useId=null;MOB.useLatch=false;keys.KeyE=false;
  MOB.use.classList.remove('on','down');
  if(cancel){
    CR.eT=-1;DV.rep=null;
    if(CO.rev)stopRevive();
  }else if(has(KEYUP,'KeyE'))KEYUP.KeyE({code:'KeyE'});
}
function mobResetAll(){
  MOB.barTouch=null;
  if(MOB.useLatch||MOB.useId!==null)mobEndUse(true);
  MOB.hint.kind=MOB.hint.label='';
  MOB.joyId=MOB.lookId=MOB.fireId=MOB.fireLId=MOB.thrId=MOB.jumpId=MOB.grapId=MOB.useId=MOB.mineId=MOB.btnLookId=null;
  MOB.joySprinting=false;
  if(MOB.adsFireOn){MOB.adsFireOn=false;aiming=false;}
  W.aimThrow=false;
  MOB.useLatch=false;
  touchIn.f=0;touchIn.r=0;touchIn.sprint=false;
  setFireSource(4,false);
  setFireSource(8,false);
  if(aimMask&4)setAimSource(4,false);
  keys.Space=false;keys.KeyE=false;
  if(MOB.joyKnob)MOB.joyKnob.style.transform='translate(0px,0px)';
  if(MOB.joyBase){MOB.joyBase.classList.remove('active','sprint');mobRestoreJoyHome();}
  if(MOB.el)MOB.el.querySelectorAll('.tb.down').forEach(b=>b.classList.remove('down'));
}
function syncTouchUI(){
  const on=isTouchActive()||MOB.editing;
  if(UI.slots)UI.slots._active=null;
  document.body.classList.toggle('touch-ui',on);
  if(!on){mobResetAll();mobClearInlineHUD();}
  if(MOB.el)MOB.el.classList.toggle('hidden',!on);
  if(on)applyTouchLayout();
  mobUpdateRotate();
}
async function mobTryFullscreen(){
  if(!isTouchActive()&&!UI.tRotate.open)return;
  try{
    const d=document.documentElement;
    if(!document.fullscreenElement&&document.fullscreenEnabled)await d.requestFullscreen({navigationUI:'hide'});
    /* Viele Browser erlauben die Drehsperre erst nach dem Wechsel in den Vollbildmodus. */
    await screen.orientation?.lock?.('landscape');
  }catch(e){/* Systeme ohne Drehsperre zeigen weiter den Drehhinweis. */}
  mobUpdateRotate();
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
  if(!UI.tRotate)return;
  const block=innerHeight>innerWidth&&(isTouchDevice()||isTouchActive()||lanHasNative());
  if(!block){
    if(UI.tRotate.open)UI.tRotate.close();
    return;
  }
  if(state==='playing'&&!NET.headless)pauseGame();
  UI.rotateInfo.textContent=NET.mode!=='solo'&&state==='paused'?'Das LAN-Spiel läuft weiter. Drehe dein Gerät ins Querformat.':
    state==='paused'?'Spiel pausiert. Drehe dein Gerät ins Querformat.':'Voxel Strike läuft im Querformat.';
  UI.rotateFull.hidden=!!document.fullscreenElement||!document.fullscreenEnabled||lanHasNative();
  if(!UI.tRotate.open){
    clearKeys();
    UI.tRotate.showModal();
  }
}

/* Symbole und Text bleiben getrennt. Beim Wechsel in den Baumodus
   behalten alle Tasten ihre Position und eine eindeutige Beschriftung. */
const TOUCH_ICONS={
  pause:'M6 4h4v16H6ZM14 4h4v16h-4Z',
  bag:'M5 21V9l3-4h8l3 4v12ZM10 5V2h4v3M8 21v-8h8v8M5 11H2v7h3M19 11h3v7h-3',
  lamp:'M5 6h14l-4 6v9H9v-9ZM9 12h6M12 1v2M6 2l1 1M18 2l-1 1',
  screen:'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  jump:'M4 12l8-8 8 8h-5v6H9v-6ZM8 22h8',
  crouch:'M4 10l8 8 8-8h-5V4H9v6ZM5 22h14',
  dash:'M3 5l7 7-7 7h6l7-7-7-7ZM15 5l7 7-7 7',
  reload:'M20 10a8 8 0 1 0 0 5M20 4v6h-6',
  fire:'M14 2L4 14h7l-1 8 10-12h-7Z',
  aim:'M12 4a8 8 0 1 0 .01 0M12 1v6M12 17v6M1 12h6M17 12h6M12 12h.01',
  build:'M3 7l9-5 9 5v10l-9 5-9-5ZM3 7l9 5 9-5M12 12v10',
  remove:'M3 7l9-5 9 5M3 7v10l9 5V12ZM12 12l9-5M16 16l5 5M21 16l-5 5'
};
function mobIcon(button,key,solo=false){
  const icon=uiIcon(TOUCH_ICONS[key]);
  icon.classList.add('tb-icon');
  button.append(icon);
  if(solo)button.classList.add('tb-icon-only');
  return icon.firstChild;
}
function mobMeter(button,remaining,full){
  const pct=remaining>0&&full>0?Math.round(100*clamp(1-remaining/full,0,1)):-1;
  if(button._ready===pct)return;
  button._ready=pct;
  button.classList.toggle('timed',pct>=0);
  if(pct>=0)button.style.setProperty('--ready',pct+'%');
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
    if(MOB.editing)return;
    e.preventDefault();e.stopPropagation();
    lastTouchT=performance.now();initAudio();
    btn.classList.add('down');mobVibe(10);
    fn();
  },{passive:false});
  const up=()=>{btn.classList.remove('down');};
  btn.addEventListener('touchend',up,{passive:true});
  btn.addEventListener('touchcancel',up,{passive:true});
  btn.addEventListener('click',e=>{
    if(MOB.editing||performance.now()-lastTouchT<500)return;
    e.stopPropagation();initAudio();fn();
  });
}

function buildMobileHUD(){
  if(MOB.ready||!UI.hud)return;
  MOB.ready=true;
  loadTouchLayout();

  const root=el('div','touch-hud hidden');
  root.id='touchHud';

  /* Blickfeld-Fläche hinter den Tasten */
  const look=el('div','t-look');look.id='tLook';

  /* Virtueller Analog-Stick links */
  const jz=el('div','t-joy-zone');jz.id='tJoyZone';
  const jb=el('div','t-joy-base mob-item');jb.id='tJoyBase';jb.dataset.mob='joy';
  const jk=el('div','t-joy-knob');jk.id='tJoyKnob';
  jb.append(jk);

  /* Obere Leiste */
  const top=el('div','t-top mob-item');top.id='tTop';top.dataset.mob='top';
  const bPause=mobBtn('tb-sm','II');
  const bInv=mobBtn('tb-sm tb-inv','INV');
  const invBadge=el('i','tb-badge hidden');bInv.append(invBadge);
  const bLamp=mobBtn('tb-sm','LICHT');
  const bWave=mobBtn('tb-sm tb-accent hidden','▶ Welle');
  const bCoreN=mobBtn('tb-sm tb-warn hidden','Impuls');
  const bPing=mobBtn('tb-sm hidden','Ping');
  const bFs=mobBtn('tb-sm','VOLL');
  for(const [button,label] of [[bPause,'Pause'],[bInv,'Inventar'],[bLamp,'Licht'],[bWave,'Welle starten'],[bCoreN,'Impuls'],[bPing,'Ping'],[bFs,'Vollbild']]){
    button.setAttribute('aria-label',label);
  }
  top.append(bPause,bInv,bLamp,bWave,bCoreN,bPing,bFs);

  /* Alle frei positionierbaren Einzel-Buttons */
  const mk=(id,cls,lbl,sub)=>{const b=mobBtn(cls+' mob-item',lbl,sub);b.dataset.mob=id;return b;};
  const bFire   =mk('fire','tb-fire','FEUER');
  const bFireL  =mk('fireL','tb-firel','FEUER');
  const bAim    =mk('aim','tb-aim','ZIEL');
  const bZoom   =mk('zoom','tb-zoom hidden','4×');
  const bJump   =mk('jump','tb-jump','▲');
  const bCrouch =mk('crouch','tb-crouch','▼');
  const bReload =mk('reload','tb-reload','↻');
  const bDash   =mk('dash','tb-dash','DASH');
  const bGrap   =mk('grap','tb-grap','HAKEN');
  const bThrow  =mk('thr','tb-throw','Gran.','2');
  const bThrType=mk('thrType','tb-thrtype','TYP');
  const bUse    =mk('use','tb-use hidden','BENUTZEN');
  const bMed    =mk('med','tb-pill tb-heal','+ Med','0');
  const bCell   =mk('cell','tb-pill tb-shield','◆ Zelle','0');
  const bBuild  =mk('bld','tb-pill tb-build','Bau');
  const bCls    =mk('cls','tb-pill tb-cls hidden','★ Klasse');

  for(const button of [bFire,bFireL,bAim,bZoom,bJump,bCrouch,bReload,bDash,bGrap,bThrow,bThrType,bUse,bMed,bCell,bBuild,bCls]){
    button.setAttribute('aria-label',MOB_DEF[button.dataset.mob].label);
  }

  mobIcon(bPause,'pause',true);mobIcon(bInv,'bag');mobIcon(bLamp,'lamp',true);mobIcon(bFs,'screen',true);
  mobIcon(bJump,'jump',true);mobIcon(bCrouch,'crouch',true);
  mobIcon(bReload,'reload');mobIcon(bDash,'dash');
  MOB.firePath=mobIcon(bFire,'fire');MOB.aimPath=mobIcon(bAim,'aim');

  /* Layout-Editor-Raster & schwebende Steuerleiste */
  const grid=el('div','t-edit-grid');
  const fovGuide=el('div','t-fov-guide');
  fovGuide.append(el('span','','Sichtfeld (FoV)'));
  grid.append(fovGuide);

  const bar=el('div','t-edit-bar');bar.id='touchEditBar';
  const head=el('div','te-row te-head');
  const nm=el('b','te-name','Feuer');
  const bFlip=el('button','btn btn-xs','Unten');bFlip.type='button';bFlip.title='Leiste oben/unten';
  const bMirror=el('button','btn btn-xs','Spiegeln');bMirror.type='button';bMirror.id='touchMirror';
  bMirror.onclick=mirrorTouchLayout;
  const bOne=el('button','btn btn-xs','Taste ↺');bOne.type='button';bOne.setAttribute('aria-label','Gewählte Taste zurücksetzen');
  const bAll=el('button','btn btn-xs','Alle ↺');bAll.type='button';bAll.setAttribute('aria-label','Alle Tasten zurücksetzen');
  const bCancel=el('button','btn btn-xs','Abbrechen');bCancel.type='button';
  const bSave=el('button','btn btn-xs btn-primary','Speichern');bSave.type='button';
  head.append(nm,bFlip,bMirror,bOne,bAll,bCancel,bSave);

  const sliders=el('div','te-row te-sliders');
  const mkSl=(lbl,min,max,step)=>{
    const w=el('label','te-sl'),v=el('b','','100 %'),inp=document.createElement('input');
    inp.type='range';inp.className='range range-primary range-xs';
    inp.min=min;inp.max=max;inp.step=step;
    w.append(el('span','',lbl),inp,v);
    return {w,inp,v};
  };
  const slSize=mkSl('Grösse','0.6','1.8','0.05');
  const slAlpha=mkSl('Deckkraft','0.3','1','0.05');
  sliders.append(slSize.w,slAlpha.w);
  bar.append(head,sliders);

  root.append(look,grid,jz,jb,top,bFire,bFireL,bAim,bZoom,bJump,bCrouch,bReload,bDash,bGrap,bThrow,bThrType,bUse,bMed,bCell,bBuild,bCls,bar);
  UI.hud.append(root);

  Object.assign(MOB,{
    el:root,joyZone:jz,joyBase:jb,joyKnob:jk,look,
    fire:bFire,fireL:bFireL,aim:bAim,zoom:bZoom,jump:bJump,crouch:bCrouch,reload:bReload,
    dash:bDash,grap:bGrap,thr:bThrow,thrType:bThrType,use:bUse,bld:bBuild,cls:bCls,
    med:bMed,cell:bCell,top,pause:bPause,inv:bInv,invBadge,lamp:bLamp,
    wave:bWave,coreN:bCoreN,ping:bPing,fs:bFs,
    editBar:bar,editName:nm,editSize:slSize.inp,editSizeV:slSize.v,editAlpha:slAlpha.inp,editAlphaV:slAlpha.v,
    items:{
      joy:jb,fire:bFire,fireL:bFireL,aim:bAim,zoom:bZoom,jump:bJump,crouch:bCrouch,reload:bReload,
      dash:bDash,grap:bGrap,thr:bThrow,thrType:bThrType,use:bUse,cls:bCls,cell:bCell,med:bMed,
      bld:bBuild,top,slots:UI.slots
    }
  });
  if(UI.slots)UI.slots.dataset.mob='slots';

  bindMobileControls();
  bindMobileHUDDelegation();
  bindTouchEditor(bFlip,bOne,bAll,bCancel,bSave);
  // Einblendungen und Ausrüstungswechsel ändern Breiten auch ohne Fensterdrehung.
  if(window.ResizeObserver){
    const observer=new ResizeObserver(()=>{
      if(MOB.editing||isTouchActive())applyTouchLayout();
    });
    for(const item of [...Object.values(MOB.items),UI.buildBar,UI.weaponBox])observer.observe(item);
  }
  syncTouchUI();
}

function bindMobileControls(){
  /* Kameradrehung: DPI-normalisiert, präzises Feinzielen + flotte Flick-Kurve + Spike-Schutz */
  const mobApplyLook=(dx,dy,mult)=>{
    const v=Math.hypot(dx,dy);
    if(v<.35||v>220)return;
    const dpi=390/clamp(Math.min(innerWidth,innerHeight),320,760);
    const nv=v*dpi;
    /* Langsam (<4 px): 0.90× für präzise Headshots · Schnell (>8 px): sanft bis 1.85× für 180°-Wende */
    const curve=nv<4?.90:clamp(.90+(nv-4)*.045,.90,1.85);
    const k=1.32*dpi*curve*(mult||1);
    MOB.lastLookT=performance.now();
    applyLookDelta(dx*k,dy*k,SET.touchSens);
  };
  /* Hilfsfunktion: Kampf-Buttons rechts erlauben nahtloses Mit-Zielen beim Ziehen (>4 px) */
  const attachBtnLook=(btn,onDown,onUp)=>{
    let tid=null,lx=0,ly=0,moved=false;
    btn.addEventListener('touchstart',e=>{
      if(MOB.editing||state!=='playing')return;
      e.preventDefault();e.stopPropagation();
      lastTouchT=performance.now();initAudio();
      const t=e.changedTouches[0];
      tid=t.identifier;lx=t.clientX;ly=t.clientY;moved=false;
      btn.classList.add('down');mobVibe(10);
      if(onDown)onDown(t);
    },{passive:false});
    btn.addEventListener('touchmove',e=>{
      if(MOB.editing||tid===null||state!=='playing')return;
      const t=mobTouchById(e.changedTouches,tid);
      if(!t)return;
      e.preventDefault();
      const dx=t.clientX-lx,dy=t.clientY-ly;
      if(!moved&&Math.hypot(dx,dy)<4)return;
      moved=true;
      mobApplyLook(dx,dy,.92);
      lx=t.clientX;ly=t.clientY;
    },{passive:false});
    const end=e=>{
      if(tid===null||!mobTouchById(e.changedTouches,tid))return;
      const id=tid;tid=null;btn.classList.remove('down');
      if(onUp)onUp(id);
    };
    btn.addEventListener('touchend',end,{passive:true});
    btn.addEventListener('touchcancel',end,{passive:true});
  };

  /* --- Linker Vollflächen-Floating-Joystick (mit sanftem Anchor-Follow & Sprint-Hysterese) --- */
  const setJoy=(tx,ty)=>{
    const JR=mobJoyRadius();
    let dx=tx-MOB.joyOx,dy=ty-MOB.joyOy,d=Math.hypot(dx,dy);
    /* Zieht der Daumen weit über den Rand, folgt die Stick-Basis sanft mit -> sofortige Richtungswechsel! */
    if(d>JR*1.18){
      const pull=d-JR*1.18,nx=dx/d,ny=dy/d;
      const r=MOB.joyZone.getBoundingClientRect();
      MOB.joyOx=clamp(MOB.joyOx+nx*pull,r.left+36,Math.max(r.left+36,r.right-36));
      MOB.joyOy=clamp(MOB.joyOy+ny*pull,r.top+36,Math.max(r.top+36,r.bottom-36));
      MOB.joyBase.style.left=MOB.joyOx.toFixed(1)+'px';
      MOB.joyBase.style.top=MOB.joyOy.toFixed(1)+'px';
      dx=tx-MOB.joyOx;dy=ty-MOB.joyOy;d=Math.hypot(dx,dy);
    }
    const cd=Math.min(d,JR),ux=d>0?dx/d:0,uy=d>0?dy/d:0;
    const sc=(MOB.layout.joy||MOB_DEF.joy).s*mobScale();
    MOB.joyKnob.style.transform='translate('+(ux*cd/sc).toFixed(1)+'px,'+(uy*cd/sc).toFixed(1)+'px)';
    const n=cd/JR;
    if(n<.10){touchIn.r=0;touchIn.f=0;MOB.joySprinting=false;touchIn.sprint=false;}
    else{
      const mag=(n-.10)/.90;
      touchIn.r=ux*mag;touchIn.f=-uy*mag;
      if(MOB.joySprinting)MOB.joySprinting=n>=.68&&touchIn.f>.50;
      else MOB.joySprinting=n>=.80&&touchIn.f>.62;
      touchIn.sprint=MOB.joySprinting;
    }
    MOB.joyBase.classList.toggle('sprint',touchIn.sprint);
  };
  MOB.joyZone.addEventListener('touchstart',e=>{
    if(MOB.editing||state!=='playing')return;
    e.preventDefault();e.stopPropagation();
    lastTouchT=performance.now();initAudio();
    if(MOB.joyId!==null)return;
    const t=e.changedTouches[0];
    MOB.joyId=t.identifier;
    const r=MOB.joyZone.getBoundingClientRect();
    const ox=clamp(t.clientX,r.left+36,Math.max(r.left+36,r.right-36));
    const oy=clamp(t.clientY,r.top+36,Math.max(r.top+36,r.bottom-36));
    MOB.joyOx=ox;MOB.joyOy=oy;
    MOB.joyBase.style.left=ox.toFixed(1)+'px';MOB.joyBase.style.top=oy.toFixed(1)+'px';
    MOB.joyBase.classList.add('active');
    setJoy(t.clientX,t.clientY);
  },{passive:false});
  MOB.joyZone.addEventListener('touchmove',e=>{
    if(MOB.editing||MOB.joyId===null)return;
    const t=mobTouchById(e.changedTouches,MOB.joyId);
    if(!t)return;
    e.preventDefault();
    setJoy(t.clientX,t.clientY);
  },{passive:false});
  const endJoy=e=>{
    if(MOB.joyId===null||(e&&!mobTouchById(e.changedTouches,MOB.joyId)))return;
    MOB.joyId=null;MOB.joySprinting=false;touchIn.f=0;touchIn.r=0;touchIn.sprint=false;
    MOB.joyKnob.style.transform='translate(0px,0px)';
    MOB.joyBase.classList.remove('active','sprint');
    mobRestoreJoyHome();                                              /* kein teurer 19-Element-Reflow! */
  };
  MOB.joyZone.addEventListener('touchend',endJoy,{passive:true});
  MOB.joyZone.addEventListener('touchcancel',endJoy,{passive:true});

  /* --- Rechte Blickfläche --- */
  MOB.look.addEventListener('touchstart',e=>{
    if(MOB.editing||state!=='playing')return;
    e.preventDefault();
    lastTouchT=performance.now();initAudio();
    if(MOB.lookId!==null)return;
    const t=e.changedTouches[0];
    MOB.lookId=t.identifier;MOB.lookX=t.clientX;MOB.lookY=t.clientY;
  },{passive:false});
  MOB.look.addEventListener('touchmove',e=>{
    if(MOB.editing||MOB.lookId===null||state!=='playing')return;
    const t=mobTouchById(e.changedTouches,MOB.lookId);
    if(!t)return;
    e.preventDefault();
    mobApplyLook(t.clientX-MOB.lookX,t.clientY-MOB.lookY,1);
    MOB.lookX=t.clientX;MOB.lookY=t.clientY;
  },{passive:false});
  const endLook=e=>{if(MOB.lookId!==null&&(!e||mobTouchById(e.changedTouches,MOB.lookId)))MOB.lookId=null;};
  MOB.look.addEventListener('touchend',endLook,{passive:true});
  MOB.look.addEventListener('touchcancel',endLook,{passive:true});

  /* --- Haupt-Feuer-Button rechts (halten + beim Ziehen mitzielen) --- */
  MOB.fire.addEventListener('touchstart',e=>{
    if(MOB.editing||state!=='playing')return;
    e.preventDefault();e.stopPropagation();
    lastTouchT=performance.now();initAudio();
    if(MOB.fireId!==null)return;
    const t=e.changedTouches[0];
    MOB.fireId=t.identifier;MOB.fireX=t.clientX;MOB.fireY=t.clientY;
    MOB.fire.classList.add('down');mobVibe(14);
    if(SET.adsFire&&!aiming&&!build.on&&adsOf(inv.cur)){aiming=true;MOB.adsFireOn=true;}
    setFireSource(4,true);
  },{passive:false});
  MOB.fire.addEventListener('touchmove',e=>{
    if(MOB.editing||MOB.fireId===null||state!=='playing')return;
    const t=mobTouchById(e.changedTouches,MOB.fireId);
    if(!t)return;
    e.preventDefault();
    mobApplyLook(t.clientX-MOB.fireX,t.clientY-MOB.fireY,.92);
    MOB.fireX=t.clientX;MOB.fireY=t.clientY;
  },{passive:false});
  const endFire=e=>{
    if(MOB.fireId===null||(e&&!mobTouchById(e.changedTouches,MOB.fireId)))return;
    MOB.fireId=null;MOB.fire.classList.remove('down');
    if(MOB.adsFireOn){MOB.adsFireOn=false;aiming=false;}
    setFireSource(4,false);
  };
  MOB.fire.addEventListener('touchend',endFire,{passive:true});
  MOB.fire.addEventListener('touchcancel',endFire,{passive:true});

  /* --- Linker Feuer-Button (ohne Kameradrehung) --- */
  MOB.fireL.addEventListener('touchstart',e=>{
    if(MOB.editing||state!=='playing')return;
    e.preventDefault();e.stopPropagation();
    lastTouchT=performance.now();initAudio();
    if(MOB.fireLId!==null)return;
    MOB.fireLId=e.changedTouches[0].identifier;
    MOB.fireL.classList.add('down');mobVibe(14);
    setFireSource(8,true);
  },{passive:false});
  const endFireL=e=>{
    if(MOB.fireLId===null||(e&&!mobTouchById(e.changedTouches,MOB.fireLId)))return;
    MOB.fireLId=null;MOB.fireL.classList.remove('down');
    setFireSource(8,false);
  };
  MOB.fireL.addEventListener('touchend',endFireL,{passive:true});
  MOB.fireL.addEventListener('touchcancel',endFireL,{passive:true});

  /* --- Zielen / im Baumodus Abbauen (erlaubt nahtloses Mit-Zielen beim Ziehen) --- */
  attachBtnLook(MOB.aim,t=>{
    if(build.on){if(MOB.mineId===null){MOB.mineId=t.identifier;setAimSource(4,true);}}
    else aiming=!aiming;
  },id=>{
    if(MOB.mineId===id){MOB.mineId=null;setAimSource(4,false);}
  });
  MOB.aim.addEventListener('click',e=>{
    if(MOB.editing||performance.now()-lastTouchT<500||state!=='playing')return;
    e.stopPropagation();
    if(!build.on)aiming=!aiming;
  });

  mobTap(MOB.zoom,()=>{
    if(state!=='playing')return;
    const ads=adsOf(inv.cur);
    if(ads&&ads.fov2){W.zlvl=W.zlvl?0:1;sfx('ads');}
  });

  /* --- Springen / Gleiter (halten = Space + nahtloses Mit-Zielen beim Ziehen) --- */
  attachBtnLook(MOB.jump,t=>{
    if(MOB.jumpId===null)MOB.jumpId=t.identifier;
    keys.Space=true;P.jumpBuf=.17;
  },id=>{
    if(MOB.jumpId===id){MOB.jumpId=null;keys.Space=false;}
  });

  /* --- Greifhaken (halten) --- */
  MOB.grap.addEventListener('touchstart',e=>{
    if(MOB.editing||state!=='playing')return;
    e.preventDefault();e.stopPropagation();
    lastTouchT=performance.now();initAudio();
    if(MOB.grapId===null)MOB.grapId=e.changedTouches[0].identifier;
    MOB.grap.classList.add('down');mobVibe(12);
    startGrapple();
  },{passive:false});
  const endGrap=e=>{
    if(MOB.grapId!==null&&e&&!mobTouchById(e.changedTouches,MOB.grapId))return;
    MOB.grapId=null;MOB.grap.classList.remove('down');stopGrapple();
  };
  MOB.grap.addEventListener('touchend',endGrap,{passive:true});
  MOB.grap.addEventListener('touchcancel',endGrap,{passive:true});

  /* --- Werfen (halten = Flugbahn + beim Ziehen zielen, loslassen = werfen) --- */
  MOB.thr.addEventListener('touchstart',e=>{
    if(MOB.editing||state!=='playing')return;
    e.preventDefault();e.stopPropagation();
    lastTouchT=performance.now();initAudio();
    if(MOB.thrId!==null)return;
    const t=e.changedTouches[0];
    MOB.thrId=t.identifier;MOB.thrX=t.clientX;MOB.thrY=t.clientY;
    MOB.thr.classList.add('down');mobVibe(10);
    throwStart();
  },{passive:false});
  MOB.thr.addEventListener('touchmove',e=>{
    if(MOB.editing||MOB.thrId===null||state!=='playing')return;
    const t=mobTouchById(e.changedTouches,MOB.thrId);
    if(!t)return;
    e.preventDefault();
    mobApplyLook(t.clientX-MOB.thrX,t.clientY-MOB.thrY,.85);
    MOB.thrX=t.clientX;MOB.thrY=t.clientY;
  },{passive:false});
  const endThr=e=>{
    if(MOB.thrId===null||(e&&!mobTouchById(e.changedTouches,MOB.thrId)))return;
    MOB.thrId=null;MOB.thr.classList.remove('down');
    const released=e?.type==='touchend'&&state==='playing';
    if(released)throwRelease();
    else W.aimThrow=false;
  };
  MOB.thr.addEventListener('touchend',endThr,{passive:true});
  MOB.thr.addEventListener('touchcancel',endThr,{passive:true});

  /* Aufheben und Geräte-Reparatur laufen nach einem Tipp bis zum Abschluss.
     Am Reaktor öffnet ein kurzer Tipp das Terminal, gedrückt halten repariert. */
  const startUse=id=>{
    if(MOB.useId!==null||!MOB.hint.kind||P.dead||W.aimThrow)return;
    mobVibe(12);
    if(MOB.useLatch){mobEndUse(true);return;}
    MOB.useId=id;MOB.use.classList.add('down');
    keys.KeyE=true;
    interact();
    if(MOB.useId===null)return; // Menü hat die Eingabe bereits beendet.
    if(CO.rev)MOB.useLatch='revive';
    else if(DV.rep&&MOB.hint.kind==='device')MOB.useLatch='device';
    if(MOB.useLatch)MOB.use.classList.add('on');
  };
  const pressUse=e=>{
    if(MOB.editing||state!=='playing'||!isTouchActive())return;
    e.preventDefault();e.stopPropagation();
    lastTouchT=performance.now();initAudio();
    startUse(e.changedTouches[0].identifier);
  };
  const endUse=e=>{
    if(MOB.useId===null||!mobTouchById(e.changedTouches,MOB.useId))return;
    if(e.type==='touchcancel'||!MOB.useLatch){mobEndUse(e.type==='touchcancel');return;}
    MOB.useId=null;MOB.use.classList.remove('down');
  };
  const clickUse=e=>{
    if(MOB.editing||performance.now()-lastTouchT<500||state!=='playing'||!isTouchActive())return;
    e.stopPropagation();startUse(-1);
    if(MOB.useId===-1){
      if(!MOB.useLatch)mobEndUse(false);
      else{MOB.useId=null;MOB.use.classList.remove('down');}
    }
  };
  for(const target of [MOB.use,UI.prompt]){
    target.addEventListener('touchstart',pressUse,{passive:false});
    target.addEventListener('touchend',endUse,{passive:true});
    target.addEventListener('touchcancel',endUse,{passive:true});
    target.addEventListener('click',clickUse);
  }

  /* --- Kampf-Tasten mit Look-Through (Ducken & Dash) + übrige Tipp-Tasten --- */
  attachBtnLook(MOB.crouch,()=>{keys.KeyC=!keys.KeyC;},null);
  attachBtnLook(MOB.dash,()=>{P.wantDash=true;},null);
  mobTap(MOB.reload,()=>{
    if(state!=='playing')return;
    if(build.on){build.shape=(build.shape+1)%BUILD_SHAPES.length;sfx('ui');}
    else startReload();
  });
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

  /* Globaler Anti-Stuck-Touch-Watchdog: räumt verwaiste Multi-Touch-IDs auf Android WebView sofort ab */
  const sanitizeTouches=e=>{
    if(!isTouchActive()||MOB.editing)return;
    const alive=e.touches;
    const bar=MOB.barTouch;
    if(bar&&!mobTouchById(alive,bar.id)&&!mobTouchById(e.changedTouches,bar.id))MOB.barTouch=null;
    if(MOB.joyId!==null&&!mobTouchById(alive,MOB.joyId))endJoy();
    if(MOB.lookId!==null&&!mobTouchById(alive,MOB.lookId))endLook();
    if(MOB.fireId!==null&&!mobTouchById(alive,MOB.fireId))endFire();
    if(MOB.fireLId!==null&&!mobTouchById(alive,MOB.fireLId))endFireL();
    if(MOB.thrId!==null&&!mobTouchById(alive,MOB.thrId)){
      endThr(mobTouchById(e.changedTouches,MOB.thrId)?e:null);
    }
    if(MOB.jumpId!==null&&!mobTouchById(alive,MOB.jumpId)){MOB.jumpId=null;MOB.jump.classList.remove('down');keys.Space=false;}
    if(MOB.grapId!==null&&!mobTouchById(alive,MOB.grapId))endGrap();
    if(MOB.useId!==null&&!mobTouchById(alive,MOB.useId)){
      if(mobTouchById(e.changedTouches,MOB.useId))endUse(e);
      else mobEndUse(true);
    }
    if(MOB.mineId!==null&&!mobTouchById(alive,MOB.mineId)){MOB.mineId=null;setAimSource(4,false);}
  };
  window.addEventListener('touchend',sanitizeTouches,{capture:true,passive:true});
  window.addEventListener('touchcancel',sanitizeTouches,{capture:true,passive:true});

  UI.tRotate.addEventListener('cancel',e=>e.preventDefault());
  // Auch wenn der Browser den Dialog über seine eigene Zurück-Geste schliesst.
  UI.tRotate.addEventListener('close',mobUpdateRotate);
  UI.rotateFull.addEventListener('click',mobTryFullscreen);
  document.addEventListener('fullscreenchange',mobUpdateRotate);
}

/* Waffenleiste und Bauleiste direkt antippbar */
function bindMobileHUDDelegation(){
  function bindBar(bar,selector,building){
    const enabled=()=>!MOB.editing&&isTouchActive()&&state==='playing'&&!!build.on===building;
    function choose(item){
      if(!enabled()||!item||!bar.contains(item))return;
      const i=Array.prototype.indexOf.call(item.parentElement.children,item);
      if(building){build.mat=i;sfx('ui');}
      else if(inv.weapons[WEAPON_ORDER[i]])switchWeapon(WEAPON_ORDER[i]);
      else return;
      mobVibe(8);
    }
    // Bei gehaltenem Stick erzeugt der zweite Finger keinen synthetischen Klick.
    bar.addEventListener('touchstart',e=>{
      const t=e.changedTouches[0],item=t.target.closest(selector);
      if(!enabled()||!item||MOB.barTouch)return;
      const row=item.parentElement,manual=e.touches.length>1;
      if(manual&&e.cancelable)e.preventDefault();
      const scale=manual?row.getBoundingClientRect().width/row.offsetWidth:1;
      MOB.barTouch={bar,item,id:t.identifier,x:t.clientX,y:t.clientY,scroll:row.scrollLeft,manual,scale};
    },{passive:false});
    const track=e=>{
      const g=MOB.barTouch;
      if(g?.bar!==bar)return;
      const t=mobTouchById(e.changedTouches,g.id);
      if(!t)return;
      const row=g.item.parentElement,dx=t.clientX-g.x;
      if(!row||Math.hypot(dx,t.clientY-g.y)>10||row.scrollLeft!==g.scroll)g.drag=true;
      // Ein Finger scrollt nativ. Mit Stick blockiert der Browser das Scrollen.
      if(e.type==='touchmove'){
        if(g.manual&&g.drag&&row)row.scrollLeft=g.scroll-dx/g.scale;
        return;
      }
      MOB.barTouch=null;
      if(e.type==='touchcancel')return;
      if(e.cancelable)e.preventDefault();
      if(!g.drag)choose(g.item);
    };
    bar.addEventListener('touchmove',track,{passive:true});
    bar.addEventListener('touchend',track,{passive:false});
    bar.addEventListener('touchcancel',track,{passive:true});
    bar.addEventListener('click',e=>{
      if(e.pointerType==='touch'||e.sourceCapabilities?.firesTouchEvents)return;
      choose(e.target.closest(selector));
    });
  }
  bindBar(UI.slots,'.slot',false);
  bindBar(UI.buildBar,'.mat',true);
}

/* ---------- Interaktiver Layout-Editor ---------- */
function mobEditSelect(id){
  if(!has(MOB_DEF,id))return;
  MOB.editSel=id;
  for(const k of MOB_IDS){
    const n=MOB.items[k];
    if(n)n.classList.toggle('edit-sel',k===id);
  }
  mobEditSyncBar();
}
function mobEditSyncBar(){
  const id=MOB.editSel,c=MOB.layout[id]||MOB_DEF[id];
  if(!c)return;
  MOB.editName.textContent=MOB_DEF[id].label;
  MOB.editSize.value=c.s.toFixed(2);
  MOB.editSizeV.textContent=Math.round(c.s*100)+' %';
  MOB.editAlpha.value=c.a.toFixed(2);
  MOB.editAlphaV.textContent=Math.round(c.a*100)+' %';
}
function openTouchEditor(){
  if(!MOB.ready||MOB.editing)return;
  MOB.editing=true;MOB.editFrom=currentScreen;
  MOB.editSnap=mobCloneLayout(MOB.layout);
  MOB.prevHudVis=!UI.hud.classList.contains('hidden');
  mobResetAll();
  UI.menu.classList.add('hidden');UI.hud.inert=false;
  setHudVisible(true);
  document.body.classList.add('touch-ui','touch-edit');
  MOB.el.classList.remove('hidden');
  /* Alle konfigurierbaren Schaltflächen im Editor sichtbar schalten */
  for(const k of ['zoom','use','cls','fireL'])if(MOB.items[k])MOB.items[k].classList.remove('hidden');
  // Auch vor dem ersten Spiel einen greifbaren Streifen und echte HUD-Werte zeigen.
  hudSlots();hudWeapon();drawMinimap();
  UI.slots.classList.remove('hidden');
  applyTouchLayout();
  mobEditSelect(MOB.editSel||'fire');
  sfx('ui');
}
function closeTouchEditor(save){
  if(!MOB.editing)return;
  if(save){
    if(!saveTouchLayout()){toast('Layout konnte nicht gespeichert werden. Prüfe den freien Speicher.');return;}
    toast('Touch-Layout gespeichert');
  }
  else if(MOB.editSnap){MOB.layout=mobCloneLayout(MOB.editSnap);}
  MOB.editSnap=null;
  MOB.editing=false;
  document.body.classList.remove('touch-edit');
  for(const k of MOB_IDS){const n=MOB.items[k];if(n)n.classList.remove('edit-sel','dragging');}
  setHudVisible(MOB.prevHudVis);hudSlots();
  syncTouchUI();
  if(MOB.editFrom==='controls'){showScreen('controls');showGuide(true);return;}
  showScreen('settings');
  /* Direkt wieder auf den Reiter Steuerung zurückkehren */
  if(UI.setTabs){
    const b=UI.setTabs.querySelector('[data-settab="controls"]');
    if(b)b.click();
  }
}
function bindTouchEditor(bFlip,bOne,bAll,bCancel,bSave){
  bFlip.addEventListener('click',()=>{
    MOB.editBarBot=!MOB.editBarBot;
    MOB.editBar.classList.toggle('bottom',MOB.editBarBot);
    bFlip.textContent=MOB.editBarBot?'Oben':'Unten';
    sfx('ui');
  });
  bOne.addEventListener('click',()=>{sfx('ui');resetTouchItem(MOB.editSel);});
  bAll.addEventListener('click',()=>{sfx('ui');resetTouchLayout();});
  bCancel.addEventListener('click',()=>{sfx('ui');closeTouchEditor(false);});
  bSave.addEventListener('click',()=>{sfx('ui');closeTouchEditor(true);});

  MOB.editSize.addEventListener('input',()=>{
    if(!MOB.editing)return;
    const c=MOB.layout[MOB.editSel];if(!c)return;
    c.s=clamp(+MOB.editSize.value||1,.6,1.8);
    MOB.editSizeV.textContent=Math.round(c.s*100)+' %';
    applyTouchLayout();
  });
  MOB.editAlpha.addEventListener('input',()=>{
    if(!MOB.editing)return;
    const c=MOB.layout[MOB.editSel];if(!c)return;
    c.a=clamp(+MOB.editAlpha.value||.9,.3,1);
    MOB.editAlphaV.textContent=Math.round(c.a*100)+' %';
    applyTouchLayout();
  });

  /* Freies Verschieben per Finger oder Maus für jedes Element in MOB.items */
  let dragId=null,dragPid=null,offX=0,offY=0;
  const startDrag=e=>{
    if(!MOB.editing)return;
    if(MOB.editBar.contains(e.target))return;
    const target=e.target&&e.target.closest?e.target.closest('[data-mob]'):null;
    if(!target)return;
    const id=target.dataset.mob;
    if(!has(MOB_DEF,id))return;
    e.preventDefault();e.stopPropagation();
    if(dragId!==null)return;
    mobEditSelect(id);
    dragId=id;dragPid=e.pointerId;
    const c=MOB.layout[id];
    offX=c.x*innerWidth-e.clientX;
    offY=c.y*innerHeight-e.clientY;
    target.classList.add('dragging');
    try{target.setPointerCapture(e.pointerId);}catch(err){}
  };
  const moveDrag=e=>{
    if(!MOB.editing||!dragId||e.pointerId!==dragPid)return;
    e.preventDefault();
    const c=MOB.layout[dragId];if(!c)return;
    const r=MOB.items[dragId].getBoundingClientRect();
    const dx=Math.min(.5,(r.width/2+4)/innerWidth),dy=Math.min(.5,(r.height/2+4)/innerHeight);
    c.x=clamp((e.clientX+offX)/Math.max(1,innerWidth),dx,1-dx);
    c.y=clamp((e.clientY+offY)/Math.max(1,innerHeight),dy,1-dy);
    applyTouchLayout();
  };
  const endDrag=e=>{
    if(!dragId||e.pointerId!==dragPid)return;
    const n=MOB.items[dragId];
    if(n)n.classList.remove('dragging');
    dragId=null;dragPid=null;
  };
  UI.hud.addEventListener('pointerdown',startDrag,true);
  addEventListener('pointermove',moveDrag);
  addEventListener('pointerup',endDrag);
  addEventListener('pointercancel',endDrag);
}

/* HUD-Zustand der Touch-Buttons aktualisieren */
function updateMobileHUD(){
  if(!MOB.ready||MOB.editing||!isTouchActive()||state!=='playing')return;
  const b=build.on;
  setTxt(MOB.fire.firstElementChild,b?'BAUEN':'FEUER');
  setTxt(MOB.fireL.firstElementChild,b?'BAUEN':'FEUER');
  setTxt(MOB.aim.firstElementChild,b?'ABBAU':'ZIEL');
  if(MOB.buildMode!==b){
    MOB.buildMode=b;
    MOB.el.classList.toggle('building',b);
    MOB.firePath.setAttribute('d',TOUCH_ICONS[b?'build':'fire']);
    MOB.aimPath.setAttribute('d',TOUCH_ICONS[b?'remove':'aim']);
    setTxt(MOB.reload.firstElementChild,b?'FORM':'↻');
    MOB.reload.setAttribute('aria-label',b?'Bauform wechseln':'Nachladen');
    MOB.fire.setAttribute('aria-label',b?'Bauen':'Feuer');
    MOB.aim.setAttribute('aria-label',b?'Abbauen':'Visier');
  }
  mobMeter(MOB.dash,P.dashCd,dashCdMax());
  mobMeter(MOB.grap,P.grapple.on?0:P.grapple.cd,2.5);
  mobMeter(MOB.reload,W.reloading?W.reloadT:0,W.reloadMax);
  MOB.aim.classList.toggle('on',!b&&aiming);
  MOB.crouch.classList.toggle('on',!!keys.KeyC||P.sliding);
  MOB.bld.classList.toggle('on',b);
  MOB.lamp.classList.toggle('on',P.flashlight);
  MOB.dash.classList.toggle('cd',P.dashCd>0);
  MOB.grap.classList.toggle('cd',P.grapple.cd>0&&!P.grapple.on);
  MOB.grap.classList.toggle('on',P.grapple.on);

  const ads=adsOf(inv.cur),showZoom=!b&&W.zoom>.5&&ads&&!!ads.fov2;
  MOB.zoom.classList.toggle('hidden',!showZoom);
  if(showZoom)setTxt(MOB.zoom.firstElementChild,W.zlvl?'8×':'4×');

  const tn=inv.throw[inv.thr]|0;
  const tLbl=inv.thr==='frag'?'Gran.':(inv.thr==='molotov'?'Molo.':'Frost');
  setTxt(MOB.thr.firstElementChild,tLbl);
  setTxt(MOB.thr.lastElementChild,String(tn));
  MOB.thr.classList.toggle('cd',tn<=0);
  MOB.thr.classList.toggle('on',W.aimThrow);

  setTxt(MOB.med.lastElementChild,String(PR.med|0));
  MOB.med.classList.toggle('cd',PR.med<=0);
  setTxt(MOB.cell.lastElementChild,String(PR.cell|0));
  MOB.cell.classList.toggle('cd',PR.cell<=0);

  MOB.invBadge.classList.toggle('hidden',PR.pts<=0);
  if(PR.pts>0)setTxt(MOB.invBadge,String(PR.pts));

  const wave=isAuth()&&G.waveState==='inter'&&rule('waves'),core=G.mode==='core',ping=coopOn();
  const fs=innerWidth>=720&&document.fullscreenEnabled&&!lanHasNative();
  const topSig=(wave?1:0)|(core?2:0)|(ping?4:0)|(fs?8:0);
  if(topSig!==MOB.topSig){
    MOB.topSig=topSig;
    MOB.wave.classList.toggle('hidden',!wave);
    MOB.coreN.classList.toggle('hidden',!core);
    MOB.ping.classList.toggle('hidden',!ping);
    MOB.fs.classList.toggle('hidden',!fs);
    applyTouchLayout();
  }

  const ab=typeof CLASSES!=='undefined'&&PR.cls&&CLASSES[PR.cls]?CLASSES[PR.cls].abil:null;
  MOB.cls.classList.toggle('hidden',!ab);
  if(ab){
    const cd=Math.ceil(PR.ablCd||0);
    setTxt(MOB.cls.firstElementChild,cd>0?cd+'s':'★ '+ab.short.slice(0,6));
    MOB.cls.classList.toggle('cd',cd>0);
  }

  const {kind,label}=MOB.hint;
  const showUse=!!kind&&!P.dead&&!W.aimThrow;
  if(MOB.useLatch&&(!showUse||MOB.useLatch!==kind||(kind==='revive'?!CO.rev:!DV.rep)))mobEndUse(true);
  MOB.use.classList.toggle('hidden',!showUse);
  MOB.use.classList.toggle('on',!!MOB.useLatch);
  if(showUse)setTxt(MOB.use.firstElementChild,MOB.useLatch?'Abbrechen':label);
}

/* ---------- Touch-Zielhilfe (sanfte Magnetik nahe Fadenkreuz) ---------- */
function mobAimAssist(dt){
  if(!isTouchActive()||!SET.aimAssist||MOB.editing||state!=='playing'||P.dead||build.on||W.aimThrow)return;
  const inst=inv.weapons[inv.cur];
  if(!inst||WEAPONS[inst.id].kind==='melee')return;
  computeViewBasis();
  let best=null,bestDot=.9945;                                        /* ~6° Kegel rund ums Fadenkreuz */
  const check=(tx,ty,tz)=>{
    const dx=tx-eyeX,dy=ty-eyeY,dz=tz-eyeZ,d=Math.hypot(dx,dy,dz);
    if(d<1.5||d>44)return;
    const dot=(dx*viewDir[0]+dy*viewDir[1]+dz*viewDir[2])/d;
    if(dot>bestDot&&lineOfSight(eyeX,eyeY,eyeZ,tx,ty,tz)){bestDot=dot;best=[dx,dy,dz,d];}
  };
  for(const e of enemies)if(!e.dead)check(e.x,e.y+e.hh*.68,e.z);
  if(G.mode==='vs'){
    const pool=typeof vsTargetPool==='function'?vsTargetPool():[...NET.players.values()].filter(o=>!(o.fl&FLAG.DEAD));
    for(const o of pool)check(o.x,o.y+1.25,o.z);
  }
  if(!best)return;
  const tYaw=Math.atan2(-best[0],-best[2]);
  const tPitch=Math.asin(clamp(best[1]/best[3],-1,1));
  const dy=Math.atan2(Math.sin(tYaw-yaw),Math.cos(tYaw-yaw));
  const dp=tPitch-pitch;
  /* Kämpft nie gegen aktives Wegdrehen des Daumens an */
  const activeDrag=performance.now()-MOB.lastLookT<90?.35:1;
  const pull=Math.min(1,dt*(firing||W.zoom>.4?4.2:2.1)*activeDrag);
  yaw+=dy*pull;
  pitch=clamp(pitch+dp*pull*.85,-1.55,1.55);
}

/* ---------- Gyroskop-Feinzielen ---------- */
function mobOnOrient(e){
  if(!MOB.gyroOn||!isTouchActive()||MOB.editing||state!=='playing'||P.dead){MOB.gyroA=null;return;}
  if(SET.gyro==='off'||(SET.gyro==='ads'&&W.zoom<.25)){MOB.gyroA=null;return;}
  if(e.alpha===null||e.beta===null||e.gamma===null)return;
  if(MOB.gyroA===null){MOB.gyroA=e.alpha;MOB.gyroB=e.beta;MOB.gyroG=e.gamma;return;}
  let da=e.alpha-MOB.gyroA;if(da>180)da-=360;if(da<-180)da+=360;
  const db=e.beta-MOB.gyroB,dg=e.gamma-MOB.gyroG;
  MOB.gyroA=e.alpha;MOB.gyroB=e.beta;MOB.gyroG=e.gamma;
  const ang=(screen.orientation&&screen.orientation.angle)||0;
  let dyaw=da,dpitch=db;
  if(ang===90){dyaw=da;dpitch=-dg;}
  else if(ang===270||ang===-90){dyaw=da;dpitch=dg;}
  if(Math.hypot(dyaw,dpitch)<.06||Math.abs(dyaw)>20||Math.abs(dpitch)>20)return;
  const k=.012*(SET.touchSens||1)*Math.min(1,Math.tan(fovCur*Math.PI/360)/Math.tan(SET.fov*Math.PI/360));
  yaw+=dyaw*k;
  pitch=clamp(pitch+dpitch*k,-1.55,1.55);
}
function mobSyncGyro(){
  const want=SET.gyro!=='off';
  if(want&&!MOB.gyroOn){
    if(typeof DeviceOrientationEvent!=='undefined'&&typeof DeviceOrientationEvent.requestPermission==='function'){
      DeviceOrientationEvent.requestPermission().then(r=>{if(r==='granted'){MOB.gyroOn=true;addEventListener('deviceorientation',mobOnOrient);}}).catch(()=>{});
    }else{
      MOB.gyroOn=true;MOB.gyroA=null;addEventListener('deviceorientation',mobOnOrient);
    }
  }else if(!want&&MOB.gyroOn){
    MOB.gyroOn=false;MOB.gyroA=null;removeEventListener('deviceorientation',mobOnOrient);
  }
}

/* Automatische Touch-Erkennung & Vollbild-Hilfe */
document.addEventListener('touchstart',e=>{
  lastTouchT=performance.now();
  initAudio();
  if(SET.touchMode==='auto'&&!touchSeen&&!MOB.editing){
    const t=e.target;
    if(t===canvas||(UI.hud&&UI.hud.contains(t))){touchSeen=true;syncTouchUI();}
  }
},{capture:true,passive:true});

on('update',mobAimAssist);
on('hud',updateMobileHUD);
on('start',mobTryFullscreen);
on('enter',mobUpdateRotate);
on('reset',mobResetAll);
on('died',mobResetAll);
addEventListener('blur',mobResetAll);
addEventListener('resize',()=>{if(MOB.ready){if(isTouchActive()||MOB.editing)applyTouchLayout();mobUpdateRotate();}});
document.addEventListener('visibilitychange',()=>{if(document.hidden)mobResetAll();});

window.addEventListener('load',()=>{
  buildMobileHUD();
  mobSyncGyro();
  if(UI.btnEditTouch)UI.btnEditTouch.addEventListener('click',openTouchEditor);
  if(UI.btnResetTouch)UI.btnResetTouch.addEventListener('click',()=>{
    sfx('ui');
    confirmAction('Touch-Layout zurücksetzen?','Deine gespeicherten Positionen, Grössen und Deckkraftwerte werden ersetzt.','Zurücksetzen',()=>resetTouchLayout());
  });
  for(const id of ['btnContinue','btnResume']){
    if(UI[id])UI[id].addEventListener('click',mobTryFullscreen);
  }
  if(UI.modeList)UI.modeList.addEventListener('click',e=>{
    if(e.target&&e.target.closest&&e.target.closest('button'))mobTryFullscreen();
  });
});
