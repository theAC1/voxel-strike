'use strict';
/* ---------------- Oberfläche: HUD, Minikarte, Menüs ---------------- */
const $=id=>document.getElementById(id);
const UI={};
let currentScreen=null,menuRoot='main',bannerTimer=null,hmTimer=null,mapBase=null,mapBaseCtx=null,mapCtx=null,mapT=0,hudT=0,slowT=0,fpsAcc=0,fpsN=0,importSlot='1';
let mapPois=[],scopeRange=0;
const mapDirty=new Set(),nameTags=new Map();
function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
function setTxt(e,s){if(e._v!==s){e._v=s;e.textContent=s;}}
function setW(e,pct){const v=Math.round(clamp(pct,0,100));if(e._w!==v){e._w=v;e.style.width=v+'%';}}
const fmt=n=>Math.round(n).toLocaleString('de-CH');

/* Die Symbole teilen sich einen kleinen Atlas. Bezeichnungen bleiben als Text erhalten. */
const VARIANT_ICONS=['base','frost','dunes','fire','poison','crystal','autumn'];
const PIXEL_SYMBOLS=[
  ...VARIANT_ICONS,'trophy',
  'arsenal','helm','creature','bag','star','bolt','lock','check',
  'atk','def','move','loot','curse','medkit','cell','potion',
  'wall','mark','heal','pulse','map','tool','timer','crown',
  'save','home','play','gamepad','gear','turret','wifi','drone'
];
function pixelIcon(name){
  const pos=PIXEL_SYMBOLS.indexOf(name),icon=el('i','pixel-icon');
  icon.setAttribute('aria-hidden','true');
  icon.style.backgroundPosition=(pos%8*100/7)+'% '+Math.floor(pos/8)*100/(Math.ceil(PIXEL_SYMBOLS.length/8)-1)+'%';
  return icon;
}
function iconLabel(tag,cls,text,symbol){
  const label=el(tag,cls,text);
  label.prepend(pixelIcon(symbol));return label;
}

/* Konturen in einem gemeinsamen Raster, ohne Icon-Font oder externes Laden. */
function uiIcon(path){
  const ns='http://www.w3.org/2000/svg',icon=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
  icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');
  p.setAttribute('d',path);icon.append(p);return icon;
}
function equipmentIcon(id){
  const icon=el('i','equipment-icon'),pos=WEAPON_ORDER.indexOf(id);
  icon.setAttribute('aria-hidden','true');
  icon.style.backgroundPosition=pos%4*100/3+'% '+Math.floor(pos/4)*100/3+'%';
  return icon;
}
function menuIcons(){
  const symbols={btnVsSolo:'atk',multi:'wifi',btnProfile:'helm',btnSkins:'loot',
    saves:'save',scores:'trophy',controls:'gamepad',settings:'gear',
    btnResume:'play',btnInv:'bag',btnAtlas:'map',btnQuit:'home',btnAgain:'home',
    btnHostNew:'helm',btnHostVs:'atk',btnHostLoad:'save',btnJoin:'wifi'};
  for(const b of document.querySelectorAll('.mainnav button,[data-screen=pause] button,[data-screen=multi] button,#btnAgain')){
    const key=b.id||b.dataset.go;
    if(symbols[key])b.prepend(pixelIcon(symbols[key]));
  }
  UI.btnNew.prepend(uiIcon('M5 3L20 12 5 21Z'));
  UI.btnContinue.prepend(uiIcon('M4 10a8 8 0 1 1 1 7M4 4v6h6M12 8v5l3 2'));
  for(const b of UI.setTabs.children)b.prepend(pixelIcon(b.dataset.settab==='general'?'tool':'mark'));
  UI.guideTouch.prepend(pixelIcon('mark'));UI.guideKeys.prepend(pixelIcon('move'));
}
function initUI(){
  document.querySelectorAll('[id]').forEach(e=>{UI[e.id]=e;});
  WEAPON_ORDER.forEach((id,i)=>{
    const s=el('div','slot');
    s.append(el('b','',String(i+1)),equipmentIcon(id),el('span','',WEAPONS[id].short));
    UI.slots.append(s);
  });
  document.querySelectorAll('[data-go]').forEach(b=>b.addEventListener('click',()=>{sfx('ui');showScreen(b.dataset.go);}));
  document.querySelectorAll('[data-back]').forEach(b=>b.addEventListener('click',()=>{sfx('ui');menuBack();}));
  menuIcons();
  bindSettings();document.body.classList.toggle('steady',SET.steady);
  mapCtx=UI.minimap.getContext('2d');
  mapBase=document.createElement('canvas');mapBase.width=WX;mapBase.height=WZ;
  mapBaseCtx=mapBase.getContext('2d');
  UI.importFile.addEventListener('change',()=>{
    const f=UI.importFile.files[0];
    UI.importFile.value='';
    if(f)importSave(f,importSlot,(ok,err)=>{toast(ok?'Spielstand importiert':err||'Datei ist kein gültiger Spielstand');renderSaves();});
  });
}
function showScreen(name){
  if(!name||state!=='paused')pausedFrame=false;
  if(currentScreen==='multi'&&name!=='multi'&&NET.mode==='solo'&&NET.ws){
    netClose();lanStopServing();NET.headless=false;setMpStatus('');
  }
  if(UI.confirmAction.open)UI.confirmAction.close();
  currentScreen=name;
  if(name&&QCOMM.open)closeQuickComm();
  UI.hud.inert=!!name;
  document.querySelectorAll('.screen').forEach(s=>s.classList.toggle('hidden',s.dataset.screen!==name));
  UI.menu.classList.toggle('hidden',!name);
  UI.menu.classList.toggle('is-lobby',name!=='main'&&name!=='skins'&&state==='menu');
  UI.menu.classList.toggle('is-loading',name==='loading');
  UI.menu.classList.toggle('is-main',name==='main');
  UI.menu.classList.toggle('is-studio',name==='skins');
  if(name==='main'||name==='pause')menuRoot=name;
  if(name==='saves')renderSaves();
  if(name==='mode')renderModes();
  if(name==='controls')showGuide(isTouchActive());
  if(name==='scores')renderScores();
  if(name==='main')refreshMain();
  if(name==='pause')refreshPause();
  const screen=name&&UI.menu.querySelector('.screen:not(.hidden)');
  if(screen){
    screen.scrollTop=0;
    for(const box of screen.querySelectorAll('.lan-body,.set-tab,#saveList,#scoreList,#dailyBody,#profBody,#roundReport'))box.scrollTop=0;
    screen.tabIndex=-1;
    screen.focus({preventScroll:true});
  }
}
/* Dieselben Wege für Zurück, Escape und die Systemtaste auf Android. */
function menuBack(){
  if(UI.tRotate.open)return true;
  if(NET.reconnEl){NET.reconnEl.querySelector('button').click();return true;}
  if(UI.confirmAction.open){UI.confirmAction.close();return true;}
  if(MOB.editing){closeTouchEditor(false);return true;}
  if(QCOMM.open){closeQuickComm();return true;}
  if(state==='playing'){if(NET.headless)lanHeadlessBack();else pauseGame();return true;}
  switch(currentScreen){
    case 'updates':showScreen(gameUpdates.back);break;
    case 'inventory':closeInventory();break;
    case 'atlas':closeAtlas();break;
    case 'pause':case 'expEnd':resumeGame();break;
    case 'class':showScreen(PF.pickKind==='join'?'multi':'mode');break;
    case 'mode':showScreen(modeKind==='host'?'multi':'main');break;
    case 'vslobby':
      if(VS_CFG.inMatch){showScreen(null);vsShowEndOverlay();}
      else showScreen(VS_CFG.lobbyKind==='host'?'multi':'main');
      break;
    case 'message':UI.msgBtn.click();break;
    case 'over':case 'loading':case 'relics':return true;
    case null:return !!(isVs()&&VS.winner);
    case 'main':return false;
    default:showScreen(menuRoot);
  }
  return true;
}
function confirmAction(title,text,label,go,saveLabel,save){
  const d=UI.confirmAction;
  UI.confirmTitle.textContent=title;
  UI.confirmText.textContent=text;
  UI.confirmCancel.onclick=()=>d.close();
  UI.confirmYes.textContent=label;
  UI.confirmYes.onclick=()=>{d.close();go();};
  UI.confirmSave.classList.toggle('hidden',!save);
  UI.confirmSave.textContent=saveLabel||'';
  UI.confirmSave.onclick=save?()=>{d.close();save();}:null;
  d.showModal();
}
function quitRun(){
  const suspend=rule('saves')==='suspend',host=NET.mode==='host';
  const can=NET.mode!=='client'&&rule('saves')!=='none'&&!P.dead&&!G.over;
  const slot=suspend?'run':'auto',last=can&&readSave(slot);
  const leave=returnToTitle;
  const hint=can?(suspend?'Unterbrechen sichert die Runde zum einmaligen Fortsetzen.':'Dein Fortschritt wird im automatischen Speicherplatz gesichert.')+
    (last?' Dabei wird «'+saveSummary(last)+'» ersetzt.':'')+(G.waveState==='combat'?' Beim Laden beginnt die aktuelle Welle von vorn.':'')
    :(NET.mode==='client'?'Du verlässt das laufende Spiel.':'Der aktuelle Fortschritt wird nicht gespeichert.');
  confirmAction(NET.headless?'Server beenden?':'Zum Hauptmenü?',(host?'Damit endet die Sitzung für alle Spieler. ':'')+hint,can?'Ohne Speichern':'Verlassen',leave,
    suspend?'Unterbrechen und verlassen':'Speichern und verlassen',can?()=>{if(saveGame(slot))leave();}:null);
}
function saveSummary(d){
  const m=has(MODES,d.mode)?d.mode:'waves';
  return (d.ext&&d.ext.daily?'Tageslauf':MODES[m].name)+' · '+(d.wave?(m==='expedition'?'Rang ':'Welle ')+d.wave:'Start');
}
function setHudVisible(v){UI.hud.classList.toggle('hidden',!v);}
function showLoading(text){showScreen('loading');UI.loadText.textContent=text;UI.loadBar.value=0;}
function setLoadProgress(f){UI.loadBar.value=Math.round(clamp(f,0,1)*100);}
function showMessage(title,text,btn,cb){
  UI.msgTitle.textContent=title;UI.msgText.textContent=text;UI.msgBtn.textContent=btn||'OK';
  UI.msgBtn.onclick=()=>{sfx('ui');if(cb)cb();else showScreen(menuRoot);};
  showScreen('message');
}
function setMpStatus(text,isError){
  UI.mpStatus.classList.toggle('hidden',!text);
  UI.mpStatus.classList.toggle('alert-error',!!isError);
  UI.mpStatus.textContent=text||'';
  if(text&&currentScreen==='multi')UI.mpStatus.scrollIntoView({block:'nearest'});
}
function latestSave(forHost=false){
  let best=null;
  for(const id of SAVE_IDS){const d=readSave(id);if(d&&!(forHost&&d.ext?.daily)&&(!best||d.ts>best.ts))best=d;}
  return best;
}
function refreshMain(){
  const last=latestSave();
  UI.btnContinue.disabled=!last;
  UI.btnContinue.title=last?saveSummary(last):'Noch kein Spielstand';
  if(UI.continueInfo)UI.continueInfo.textContent=last?saveSummary(last):'Noch kein Spielstand';
  const release='Beta '+VERSION;
  document.title='Voxel Strike · '+release;
  UI.buildLabel.textContent=release;
  UI.profileCount.textContent=MARK_SIGN+' '+fmt(PROF.marks);
  const platform=lanHasNative()?'Android  /  Offline & LAN':location.protocol==='file:'?'Offline':'LAN  /  '+location.host;
  UI.mainFoot.replaceChildren(el('span','compact-version',release+' · '),platform);
  gameUpdates.footer();
}
function refreshPause(){
  const mp=NET.mode!=='solo';
  UI.btnSaveMenu.classList.toggle('hidden',NET.mode==='client'||rule('saves')==='none');
  const suspend=rule('saves')==='suspend';
  UI.btnSaveMenu.replaceChildren(pixelIcon(suspend?'timer':'save'),suspend?'Runde unterbrechen':'Speichern');
  UI.btnInv.disabled=P.dead;
  UI.btnAtlas.classList.toggle('hidden',!!isVs());
  UI.pauseTitle.textContent=mp?'Menü – das Spiel läuft weiter':'Pause';
  UI.inviteBox.classList.toggle('hidden',NET.mode!=='host');
  if(NET.mode!=='host')return;
  UI.inviteBox.replaceChildren(el('div','','Mitspieler öffnen im Browser (gleiches Netzwerk):'));
  const urls=NET.invite.length?NET.invite:['http://<IP dieses PCs>:8080'];
  for(const u of urls)UI.inviteBox.append(el('code','',u),el('br'));
  UI.inviteBox.append(el('div','muted',(1+NET.players.size)+' Spieler verbunden'));
}

/* ---------- Einstellungen ---------- */
function bindSettings(){
  const range=(id,key,label,show)=>{
    const inp=UI[id];
    inp.value=SET[key];UI[label].textContent=show(SET[key]);
    inp.addEventListener('input',()=>{SET[key]=+inp.value;UI[label].textContent=show(SET[key]);applySettings();});
  };
  range('setSens','sens','vSens',v=>v.toFixed(2));
  if(UI.setTouchSens)range('setTouchSens','touchSens','vTouchSens',v=>v.toFixed(2));
  range('setFov','fov','vFov',v=>v+'°');
  range('setVol','vol','vVol',v=>Math.round(v*100)+' %');
  range('setMus','mus','vMus',v=>Math.round(v*100)+' %');
  range('setDist','dist','vDist',v=>v+' m');
  UI.setScale.value=String(SET.scale);
  UI.setScale.addEventListener('change',()=>{SET.scale=clamp(+UI.setScale.value||1,.5,1);applySettings();onResize();});
  for(const [id,key] of [['setBloom','bloom'],['setDrs','drs'],['setBob','bob'],['setSteady','steady'],['setAutosave','autosave'],['setAdsToggle','adsToggle'],['setLeftFire','leftFire'],['setVibrate','vibrate'],['setAdsFire','adsFire'],['setAimAssist','aimAssist']]){
    if(!UI[id])continue;
    UI[id].checked=SET[key];
    UI[id].addEventListener('change',()=>{
      SET[key]=UI[id].checked;applySettings();
      if(key==='vibrate'&&SET.vibrate)mobVibe(12);
      if(key==='bloom'||key==='drs'){if(!SET.drs)drsScale=1;onResize();}
      if(key==='leftFire'&&typeof syncTouchUI==='function')syncTouchUI();
    });
  }
  if(UI.setTouchMode){
    UI.setTouchMode.value=SET.touchMode;
    UI.setTouchMode.addEventListener('change',()=>{
      SET.touchMode=UI.setTouchMode.value;
      applySettings();
      if(typeof syncTouchUI==='function')syncTouchUI();
    });
  }
  if(UI.setGyro){
    UI.setGyro.value=SET.gyro;
    UI.setGyro.addEventListener('change',()=>{SET.gyro=UI.setGyro.value;applySettings();if(typeof mobSyncGyro==='function')mobSyncGyro();});
  }
  if(UI.setFpsCap){
    UI.setFpsCap.value=String(SET.fpsCap);
    UI.setFpsCap.addEventListener('change',()=>{SET.fpsCap=+UI.setFpsCap.value||0;applySettings();});
  }
  /* Reiter in den Einstellungen (Allgemein / Steuerung) */
  if(UI.setTabs){
    const switchSetTab=tab=>{
      UI.setTabs.querySelectorAll('[data-settab]').forEach(b=>{
        b.setAttribute('aria-pressed',String(b.dataset.settab===tab));
      });
      if(UI.setTabGeneral)UI.setTabGeneral.classList.toggle('hidden',tab!=='general');
      if(UI.setTabControls)UI.setTabControls.classList.toggle('hidden',tab!=='controls');
    };
    UI.setTabs.querySelectorAll('[data-settab]').forEach(b=>b.addEventListener('click',()=>{sfx('ui');switchSetTab(b.dataset.settab);}));
    switchSetTab('general');
  }
  UI.mpName.value=SET.name;
  UI.mpName.addEventListener('change',()=>{SET.name=cleanName(UI.mpName.value);UI.mpName.value=SET.name;saveSettings();});
  if(location.protocol.startsWith('http'))UI.mpAddr.value=location.host;
}
function applySettings(){document.body.classList.toggle('steady',SET.steady);applyVolume();saveSettings();}

/* ---------- Spielstände und Bestenliste ---------- */
function renderSaves(){
  const inGame=menuRoot==='pause';
  UI.savesHint.textContent=inGame
    ?'Im laufenden Spiel kannst du speichern. Zum Laden zuerst ins Hauptmenü wechseln.'
    :'Export und Import übertragen Spielstände zwischen Geräten.';
  UI.saveList.replaceChildren();
  const susp=inGame&&rule('saves')==='suspend';
  if(susp)UI.savesHint.textContent='«Unterbrechen» sichert deine Runde für eine einmalige Fortsetzung. Es gibt einen gemeinsamen Platz für Hardcore und Tageslauf.';
  for(const id of SAVE_IDS){
    const d=readSave(id),row=el('div','saveRow'),info=el('div'),btns=el('div','row');
    if(id==='run'&&!d&&!susp)continue;                              /* unterbrochene Runde nur zeigen, wenn es eine gibt */
    info.append(iconLabel('b','',id==='auto'?'Automatischer Spielstand':(id==='run'?'Unterbrochene Runde':'Speicherplatz '+id),
      id==='run'?'timer':d?'save':'base'),
      el('span','',d?saveSummary(d)+' · '+fmt(d.score)+' Punkte · '+new Date(d.ts).toLocaleString('de-CH'):'leer'));
    const add=(label,cls,fn)=>{const b=el('button','btn btn-sm '+cls,label);b.addEventListener('click',()=>{sfx('ui');fn();});btns.append(b);};
    const replace=fn=>d?confirmAction('Stand ersetzen?',saveSummary(d)+' · '+fmt(d.score)+' Punkte. Der bisherige Stand geht verloren.','Ersetzen',fn):fn();
    if(inGame&&!susp&&id!=='auto'&&id!=='run')add('Speichern','btn-primary',()=>replace(()=>{saveGame(id);renderSaves();}));
    if(susp&&id==='run')add('Unterbrechen','btn-primary',quitRun);
    if(!inGame&&d)add(id==='run'?'Fortsetzen':'Laden','btn-primary',()=>loadSlot(id));
    if(d&&id!=='run')add('Export','',()=>exportSave(id));
    if(!inGame&&id!=='run')add('Import','',()=>replace(()=>{importSlot=id;UI.importFile.click();}));
    if(d)add('Löschen','btn-ghost',()=>confirmAction('Stand löschen?',saveSummary(d)+' · '+fmt(d.score)+' Punkte. Löschen lässt sich nicht rückgängig machen.','Löschen',()=>{deleteSave(id);renderSaves();}));
    row.append(info,btns);UI.saveList.append(row);
  }
}
function makeTable(head,rows){
  const t=el('table','table table-sm'),th=el('tr');
  for(const h of head)th.append(el('th','',h));
  if(head.some(Boolean))t.append(th);
  for(const r of rows){
    const tr=el('tr');
    r.forEach((c,i)=>tr.append(el('td',i>0&&typeof c==='number'?'num':'',typeof c==='number'?fmt(c):String(c))));
    t.append(tr);
  }
  return t;
}
function renderScores(){
  renderScoreTabs();
  const l=getHighscores().filter(e=>e.gm===scoreMode);
  if(!l.length){UI.scoreList.replaceChildren(el('p','muted','Noch keine Einträge in diesem Modus.'));return;}
  UI.scoreList.replaceChildren(makeTable(['#','Name','Punkte','Welle','Kills','Kombo','Modus','Datum'],
    l.map((e,i)=>[String(i+1),cleanName(e.name),e.score|0,e.wave|0,e.kills|0,e.combo|0,String(e.mode||''),new Date(e.ts||0).toLocaleDateString('de-CH')])));
}
function showGameOver(rank){
  const s=G.stats,acc=s.shots?Math.round(s.hits/s.shots*100):0,m=Math.floor(s.time/60),sec=Math.floor(s.time%60);
  UI.btnRetry.classList.toggle('hidden',NET.mode!=='solo'||!G.over||!!G.daily||isVs());
  UI.overRank.textContent=rank?'Platz '+rank+' in der Bestenliste!':'';
  UI.overTitle.textContent=mod('overTitle','Game Over');
  UI.overStats.replaceChildren(makeTable(['',''],mod('overRows',[
    ['Modus',MODES[G.mode].name],['Punkte',G.score],['Erreichte Welle',G.wave],['Kills',G.kills],['Höchste Kombo',G.maxCombo],
    ['Stufe',PR.lvl],['Trefferquote',acc+' %'],['Kopftreffer',s.heads],['Blöcke gebaut',s.built],['Blöcke abgebaut',s.mined],
    ['Beute gesammelt',s.looted],['Spielzeit',m+':'+String(sec).padStart(2,'0')]])));
  setHudVisible(false);
  showScreen('over');
}

/* ---------- Meldungen ---------- */
on('reset',()=>{
  for(const h of hitDirs)h.el.remove();
  hitDirs.length=0;
  UI.killfeed.replaceChildren();UI.popups.replaceChildren();UI.dmgNums.replaceChildren();UI.toasts.replaceChildren();
  UI.banner.classList.remove('show');UI.hitmarker.classList.remove('show');
  slowT=mapT=0;
});
function popup(text,cls){
  if(!UI.popups)return;
  while(UI.popups.childElementCount>7)UI.popups.firstElementChild.remove();
  const d=el('div','pop'+(cls?' '+cls:''),text);
  d.style.left=(Math.random()*160-80)+'px';
  UI.popups.append(d);
  setTimeout(()=>d.remove(),1500);
}
function toast(text){
  if(!UI.toasts||NET.headless&&lanHeadlessNotice(text))return;
  const d=el('div','',text);
  UI.toasts.append(d);
  setTimeout(()=>d.remove(),3600);
}
function showBanner(main,sub,ms){
  UI.bannerMain.textContent=main;UI.bannerSub.textContent=sub||'';
  UI.banner.classList.add('show');
  if(bannerTimer)clearTimeout(bannerTimer);
  bannerTimer=setTimeout(()=>UI.banner.classList.remove('show'),ms||2500);
}
function showHitmarker(head,kill){
  UI.hitmarker.classList.toggle('head',!!head);
  UI.hitmarker.classList.toggle('kill',!!kill);
  UI.hitmarker.classList.remove('show');
  void UI.hitmarker.offsetWidth;
  UI.hitmarker.classList.add('show');
  if(hmTimer)clearTimeout(hmTimer);
  hmTimer=setTimeout(()=>UI.hitmarker.classList.remove('show','kill'),kill?170:115);
}
/* Mehrere gleichzeitige Schadensrichtungs-Bögen, drehen dynamisch mit der Blickrichtung mit */
const hitDirs=[];
function pushHitDir(sx,sz,dmg){
  if(!UI.hitdir||!Number.isFinite(sx+sz))return;
  for(const h of hitDirs){
    if(Math.hypot(h.sx-sx,h.sz-sz)<3){h.t=1.15;h.s=Math.min(1.4,Math.max(h.s,.7+dmg*.02));return;}
  }
  while(hitDirs.length>=4){const old=hitDirs.shift();old.el.remove();}
  const d=el('i','hd-arc');
  UI.hitdir.append(d);
  hitDirs.push({sx,sz,t:1.15,s:clamp(.7+(dmg||10)*.02,.7,1.4),el:d});
}
function updateHitDirs(dt){
  if(!UI.hitdir)return;
  if(!hitDirs.length){
    UI.hitdir.style.opacity=String(clamp(hitDirT,0,1));
    UI.hitdir.style.transform='rotate('+hitDirA.toFixed(2)+'rad)';
    return;
  }
  UI.hitdir.style.opacity='1';
  UI.hitdir.style.transform='';
  const cy=Math.cos(yaw),sy=Math.sin(yaw);
  for(let i=hitDirs.length-1;i>=0;i--){
    const h=hitDirs[i];
    h.t-=dt;
    if(h.t<=0){h.el.remove();hitDirs.splice(i,1);continue;}
    const dx=h.sx-P.x,dz=h.sz-P.z;
    const a=Math.atan2(dx*cy-dz*sy,-dx*sy-dz*cy);
    h.el.style.opacity=String(clamp(h.t/.9,0,1));
    h.el.style.transform='rotate('+a.toFixed(2)+'rad) scale('+h.s.toFixed(2)+')';
  }
}
function worldToScreen(x,y,z){
  const m=lastMVP;
  if(!m)return null;
  const w=m[3]*x+m[7]*y+m[11]*z+m[15];
  if(w<.1)return null;
  return [((m[0]*x+m[4]*y+m[8]*z+m[12])/w*.5+.5)*innerWidth,(1-((m[1]*x+m[5]*y+m[9]*z+m[13])/w*.5+.5))*innerHeight];
}
function dmgNumber(x,y,z,n,head){
  const p=worldToScreen(x,y+.3,z);
  if(!p||UI.dmgNums.childElementCount>24)return;
  const d=el('div','dn'+(head?' head':''),String(n));
  d.style.left=(p[0]+rr(-14,14))+'px';d.style.top=(p[1]+rr(-8,8))+'px';
  UI.dmgNums.append(d);
  setTimeout(()=>d.remove(),700);
}
function killFeed(d){
  if(d.by===0)return;
  while(UI.killfeed.childElementCount>4)UI.killfeed.firstElementChild.remove();
  const me=d.by===NET.id,row=el('div',me?'kf-me':'');
  const wTag=me&&inv.cur&&WEAPONS[inv.cur]?' ['+WEAPONS[inv.cur].short+']':'';
  row.append(el('b','',me?'Du':(d.by<0?'Geschütz':(NET.names.get(d.by)||'Spieler'))),
    el('span','kf-w',wTag),' ✕ '+enemyLabel(d.ty,d.v|0,d.el)+' ');
  if(d.h)row.append(el('em','','✦ Kopfschuss'));
  UI.killfeed.append(row);
  setTimeout(()=>row.remove(),4500);
}

/* ---------- HUD je Frame ---------- */
function updateHUD(dt){
  const now=performance.now();                                    /* echte Zeit: dt ist für die Simulation gedeckelt */
  fpsN++;
  if(now-fpsAcc>=500){
    const fps=Math.round(fpsN*1000/(now-fpsAcc));
    setTxt(UI.fps,fps+' FPS'+(NET.mode!=='solo'?' · '+NET.hz+' Hz':''));
    fpsAcc=now;fpsN=0;
  }
  if(state==='menu'||state==='loading'||state==='over')return;
  /* Bei 90/120 FPS DOM-Updates auf max. 60 Hz entkoppeln (spart WebView-Compositor-Zeit) */
  hudT+=dt;
  if(dt<.015&&hudT<1/60)return;
  const hdt=hudT;hudT=0;
  setTxt(UI.hWave,G.wave?String(G.wave):'–');setTxt(UI.hScore,fmt(G.score));setTxt(UI.hKills,String(G.kills));
  setTxt(UI.hWaveSub,mod('waveSub',!rule('waves')?'':(G.waveState==='inter'
    ?'Nächste Welle in '+Math.max(0,Math.ceil(G.interT))+' s'+(isAuth()&&!isTouchActive()?' · Enter = sofort':'')
    :(enemies.length+G.queue.length)+' Gegner übrig')));
  UI.hCombo.classList.toggle('on',G.combo>=2);
  setTxt(UI.hComboX,'×'+comboMult().toFixed(2)+'  ·  '+G.combo+' Kills');setW(UI.hComboBar,G.comboT/5*100);
  setW(UI.hpFill,P.hp/maxHp()*100);setTxt(UI.hpText,Math.ceil(P.hp)+' / '+maxHp());
  setW(UI.armorFill,P.armor/maxArmor()*100);
  if(UI.armorText)setTxt(UI.armorText,Math.ceil(P.armor)+' / '+maxArmor());
  const low=P.hp<30&&!P.dead?.3+(SET.steady?0:.12*Math.sin(time*5)):0;
  UI.vignette.style.opacity=String(Math.min(.95,vig+low));
  /* Zustandsfarbe über dem Bild: Feuer orange, Gift grün, Frost blau */
  const tint=P.dead?'':(P.burnT>0?'burn':(P.poisonT>0?'poison':(P.slowT>0?'slow':'')));
  if(UI.tint._v!==tint){UI.tint._v=tint;UI.tint.className=tint;}
  updateHitDirs(hdt);
  hudWeapon();
  hudAbilities();
  hudPrompt();
  slowT-=hdt;
  // Die aktive Leiste und die Modellansicht müssen im selben Bild wechseln.
  if(slowT<=0||UI.slots._selection!==(build.on?build.mat:inv.cur)){slowT=.2;hudSlow();}
  mapT-=hdt;
  if(mapT<=0){mapT=isTouchActive()?.18:.1;drawMinimap();}
  hudNameTags();
  fire('hud',hdt);
}
function hudWeapon(){
  const inst=inv.weapons[inv.cur];
  if(!inst)return;
  const d=WEAPONS[inst.id],melee=d.kind==='melee';
  setTxt(UI.ammoText,build.on?'BAU':(melee?'—':(W.reloading?'…':(buffOn('ammo')?'∞':String(inst.mag)))));
  setTxt(UI.ammoRes,build.on||melee?'':(d.res===Infinity?'/ ∞':'/ '+inst.res));
  UI.reloadBar.style.opacity=W.reloading?'1':'0';
  if(W.reloading)setW(UI.reloadFill,(1-W.reloadT/W.reloadMax)*100);
  setTxt(UI.weaponName,build.on?BUILD_SHAPES[build.shape]+' · '+MAT_NAMES[BUILD_LIST[build.mat]]:(inst.rar?RARITY[inst.rar].name+' · ':'')+d.name+(inst.lvl?' +'+inst.lvl:''));
  UI.weaponName.style.color=build.on?'var(--accent)':RARITY[inst.rar].css;
  setTxt(UI.weaponAffix,!build.on&&inst.affix?AFFIX[inst.affix].name+' – '+AFFIX[inst.affix].desc:'');
  /* Visier-Overlay je Waffe; Kimme und Korn (iron) zeigt weiter das Fadenkreuz */
  const ads=d.ads,optic=ads&&ads.style!=='iron'&&!build.on,zoomed=optic?W.zoom:0,cls=optic?'s-'+ads.style:'';
  if(UI.scope._v!==cls){UI.scope._v=cls;UI.scope.className=cls;}
  UI.scope.style.opacity=String(zoomed>.5?(zoomed-.5)*2:0);
  UI.crosshair.style.opacity=zoomed>.5||P.dead||W.aimThrow?'0':'1';
  if(zoomed>.5)setTxt(UI.scopeInfo,(scopeRange?scopeRange+' m':'– m')+(ads.fov2?'  ·  '+(W.zlvl?'8×':'4×')+(isTouchActive()?'':'  Mausrad'):''));
  UI.crosshair.classList.toggle('build',build.on);
  let spread=melee||build.on?0:(d.spread+W.bloom)*(P.grounded?(Math.hypot(P.vx,P.vz)>6?1.4:1):1.8)*(ads?lerp(1,ads.spr,W.zoom):1);
  if(d.kind==='proj')spread=.01;
  UI.crosshair.style.setProperty('--gap',(5+spread*430).toFixed(1)+'px');
  const hp=look?BLOCKS[getB(look.x,look.y,look.z)]:null,mining=W.mineP>0&&hp&&hp.hp!==Infinity&&W.mineKey>=0;
  UI.mineBar.style.opacity=mining?'1':'0';
  if(mining)setW(UI.mineBar.firstElementChild,W.mineP/hp.hp*100);
}
function hudAbilities(){
  const g=P.grapple;
  UI.abDash.classList.toggle('cd',P.dashCd>0);setW(UI.abDash.lastElementChild,(1-clamp(P.dashCd/dashCdMax(),0,1))*100);
  UI.abGrap.classList.toggle('cd',g.cd>0&&!g.on);UI.abGrap.classList.toggle('on',g.on);
  setW(UI.abGrap.lastElementChild,(1-clamp(g.cd/2.5,0,1))*100);
  const tn=inv.throw[inv.thr]|0;
  setTxt(UI.hGren,tn+' '+THROW[inv.thr].short);
  UI.hGren.style.color=THROW[inv.thr].css;
  UI.abGren.classList.toggle('cd',tn<=0);UI.abGren.classList.toggle('on',W.aimThrow);
  setTxt(UI.hMed,PR.med+' Medikit');UI.abMed.classList.toggle('cd',PR.med<=0);
  setTxt(UI.hCell,PR.cell+' Zelle');UI.abCell.classList.toggle('cd',PR.cell<=0);
  UI.abLamp.classList.toggle('on',P.flashlight);
}
/* Nur bedienbare Ziele bekommen einen Touch-Knopf. Aus dem Wortlaut eines
   Hinweises lässt sich nicht ableiten, ob eine laufende Aktion fertig ist. */
function actionPrompt(input,label,desktop,touch,kind='tap'){
  if(!input)return desktop;
  input.label=label;input.kind=kind;
  return touch;
}
function tapPrompt(input,label,text=label){
  return actionPrompt(input,label,'E  '+text,text);
}
function hudPrompt(){
  let text='';
  const input=isTouchActive()?MOB.hint:null;
  if(input)input.kind=input.label='';
  if(P.dead)text=mod('deadPrompt',G.over?'':(P.respawnT===Infinity?'Ausgeschieden – du schaust zu':'Wiedereinstieg in '+Math.max(0,Math.ceil(P.respawnT))+' s'));
  else if((text=promptExtra(input))){/* Hinweis eines Moduls */}
  else if(look&&look.t<4.6&&getB(look.x,look.y,look.z)===B.CRATE)text=tapPrompt(input,'Kiste öffnen');
  else if(look&&look.t<4.6&&getB(look.x,look.y,look.z)===B.SHRINE)text=tapPrompt(input,'Schrein','Schrein berühren');
  else if(look&&look.t<4.6&&getB(look.x,look.y,look.z)===B.VENDOR)text=tapPrompt(input,'Automat','Automat öffnen  ·  ◆ '+PR.shards);
  else if(W.aimThrow)text=isTouchActive()?'Loslassen: '+THROW[inv.thr].name+' werfen':'G loslassen: '+THROW[inv.thr].name+' werfen  ·  V wechseln';
  else if(state==='playing'&&!isPointerLocked()&&!isTouchActive())text='Ins Spiel klicken, um die Maus einzufangen';
  UI.prompt.classList.toggle('show',!!text);
  UI.prompt.classList.toggle('interactive',!!input?.kind&&!W.aimThrow);
  if(text)setTxt(UI.prompt,text);
}
function promptExtra(input){
  for(const f of PROMPTS){const t=f(input);if(t)return t;}
  return '';
}
/* seltener aktualisierte Teile: Waffenleiste, Bauleiste, Boss, Uhr, Punktetafel */
function hudSlots(){
  UI.slots._selection=build.on?build.mat:inv.cur;
  WEAPON_ORDER.forEach((id,i)=>{
    const s=UI.slots.children[i],w=inv.weapons[id];
    s.classList.toggle('own',!!w);s.classList.toggle('cur',id===inv.cur&&!build.on);
    s.style.setProperty('--rarity',w?RARITY[w.rar].css:'');
  });
  UI.buildBar.classList.toggle('hidden',!build.on);
  UI.slots.classList.toggle('hidden',build.on);
  if(build.on){
    UI.buildBar.classList.toggle('dv',!!rule('devices'));
    renderBuildBar();
  }
  if(isTouchActive()&&!MOB.editing){
    const bar=build.on?UI.buildBar.querySelector('.mats'):UI.slots;
    const id=build.on?build.mat:inv.cur;
    if(bar&&bar._active!==id){
      const cur=bar.querySelector('.cur');
      if(cur&&cur.offsetWidth){
        bar._active=id;
        bar.scrollLeft=cur.offsetLeft+(cur.offsetWidth-bar.clientWidth)/2;
      }
    }
  }
}
function hudSlow(){
  hudSlots();
  const boss=G.bossId?enemies.find(e=>e.id===G.bossId):null;
  UI.bossBar.classList.toggle('hidden',!boss);
  if(boss){setW(UI.bossFill,boss.hp/boss.maxHp*100);setTxt(UI.bossName,enemyLabel(boss.type,boss.v,false).toUpperCase());}
  const h=(G.dayT*24+6)%24,day=Math.floor(G.stats.time/DAY_LENGTH)+1;
  setTxt(UI.hClock,'Tag '+day+' · '+String(Math.floor(h)).padStart(2,'0')+':'+String(Math.floor(h%1*6)*10).padStart(2,'0')+' Uhr');
  setTxt(UI.hBiome,(BIOMES[P.biome]||BIOMES[0]).name);
  hudProgress();
  fire('hudSlow');
  if(!UI.scoreboard.classList.contains('hidden'))renderScoreboard();
}
/* Stufe, Erfahrung, Splitter, Segen und Zustände */
function hudProgress(){
  setTxt(UI.hLvl,'Stufe '+PR.lvl);
  setW(UI.xpFill,PR.lvl>=MAX_LEVEL?100:PR.xp/xpNeed(PR.lvl)*100);
  setTxt(UI.hShards,'◆ '+fmt(PR.shards));
  UI.hPts.classList.toggle('hidden',PR.pts<=0);
  if(PR.pts>0)setTxt(UI.hPts,'I  ·  '+PR.pts+(PR.pts===1?' Fähigkeitspunkt':' Fähigkeitspunkte'));
  const chips=[];
  for(const k in PR.buffs)if(PR.buffs[k]>0&&has(BUFFS,k))chips.push([BUFFS[k].name+' '+Math.ceil(PR.buffs[k])+' s',BUFFS[k].css]);
  if(P.burnT>0)chips.push(['Brennt','#ff8b3d']);
  if(P.poisonT>0)chips.push(['Vergiftet','#8be04a']);
  if(P.slowT>0)chips.push(['Verlangsamt','#8fdcff']);
  if(P.onMud&&P.grounded)chips.push(['Schlamm','#b09a7a']);
  const sig=chips.map(c=>c[0]).join('|');
  if(UI.statusRow._sig!==sig){
    UI.statusRow._sig=sig;
    UI.statusRow.replaceChildren(...chips.map(c=>{const d=el('span','chip',c[0]);d.style.borderColor=d.style.color=c[1];return d;}));
  }
  /* Entfernungsmesser im Visier */
  if(W.zoom>.5){
    const h2=rayVoxel(eyeX,eyeY,eyeZ,viewDir[0],viewDir[1],viewDir[2],220);
    let r=h2?h2.t:0;
    for(const e of enemies){const t=rayEnemy(e,eyeX,eyeY,eyeZ,viewDir[0],viewDir[1],viewDir[2],.1);if(t>=0&&(!r||t<r))r=t;}
    scopeRange=Math.round(r);
  }
}
function renderBuildBar(){
  const list=BUILD_LIST.join(',');
  if(UI.buildBar._list===list){
    const mats=UI.buildBar.firstElementChild;
    BUILD_LIST.forEach((b,i)=>{
      const m=mats.children[i];
      m.classList.toggle('cur',i===build.mat);
      if(!m.classList.contains('dev')){
        const n=inv.mats[b]||0;setTxt(m.firstElementChild,String(n));m.classList.toggle('none',!n);
      }
    });
    setTxt(UI.buildBar.lastElementChild.querySelector('kbd'),BUILD_SHAPES[build.shape]);
    return;
  }
  // Eine laufende Wischgeste beim Verbrauch von Material nicht unterbrechen.
  UI.buildBar._list=list;
  const mats=el('div','mats');
  BUILD_LIST.forEach((b,i)=>{
    const n=inv.mats[b]||0,m=el('div','mat'+(i===build.mat?' cur':'')+(n?'':' none'));
    m.append(el('b','',String(n)),el('span','mat-num',i<9?(i+1)+' ':''),MAT_NAMES[b]);
    mats.append(m);
  });
  const hint=el('div','hint');
  hint.append('Form: ',el('kbd','',BUILD_SHAPES[build.shape]),' · ',el('kbd','','R'),' Form · ',el('kbd','','Linksklick'),' bauen · ',
    el('kbd','','Rechtsklick'),' abbauen · ',el('kbd','','B'),' beenden');
  UI.buildBar.replaceChildren(mats,hint);
}
function setScoreboard(v){
  UI.scoreboard.classList.toggle('hidden',!v);
  if(v)renderScoreboard();
}
function renderScoreboard(){
  const rows=[mod('scoreRow',[cleanName(SET.name)+' (du)',G.score,G.kills,PR.lvl,hpPct()+' %'],null)];
  for(const o of NET.players.values())rows.push(mod('scoreRow',[o.name,o.score,o.kills,o.lvl||1,(o.fl&2?0:Math.ceil(o.hp))+' %'],o));
  if(typeof VS!=='undefined'&&isVs()&&VS.bots.length){
    for(const b of VS.bots)rows.push(mod('scoreRow',[b.name,0,VS.kills[b.id]|0,1,(b.fl&2?0:Math.ceil(b.hp))+' %'],b));
  }
  rows.sort((a,b)=>b[1]-a[1]);
  const kids=[el('h3','',MODES[G.mode].name+' · '+mod('waveLabel','Welle '+G.wave)+' · '+(NET.mode==='solo'?'Einzelspieler':'Koop')),makeTable(mod('scoreHead',['Spieler','Punkte','Kills','Stufe','Leben']),rows)];
  if(NET.mode==='host'&&NET.invite.length)kids.push(el('div','inv','Einladung: '+NET.invite.join('  ·  ')));
  UI.scoreboard.replaceChildren(...kids);
}
function hudNameTags(){
  for(const [id,t] of nameTags)if(!NET.players.has(id)){t.remove();nameTags.delete(id);}
  for(const o of NET.players.values()){
    let t=nameTags.get(o.id);
    if(!t){t=el('div','tag');t.append(el('span'),el('i'));UI.nameTags.append(t);nameTags.set(o.id,t);}
    const p=camDist(o.x,o.y,o.z)<90?worldToScreen(o.x,o.y+2.15,o.z):null;
    t.style.display=p?'':'none';
    if(!p)continue;
    t.style.left=p[0].toFixed(0)+'px';t.style.top=p[1].toFixed(0)+'px';
    setTxt(t.firstElementChild,mod('nameTag',o.name+(o.fl&2?' (am Boden)':''),o));
    setW(t.lastElementChild,o.hp);
  }
}

/* ---------- Minikarte ---------- */
function mapColor(x,z){
  const top=hTop[x+z*WX],t=blocks[bIdx(x,top,z)];
  if(blocks[bIdx(x,SEA,z)]===B.WATER&&top<SEA)return [30+top*2,90+top*3,150+top*4];
  const c=(BLOCKS[t]||BLOCKS[B.STONE]).col,west=x>0?hTop[x-1+z*WX]:top;
  const f=(.62+top/WY*.5+clamp((top-west)*.09,-.18,.18))*255;
  return [c[0]*f,c[1]*f,c[2]*f];
}
function rebuildMinimap(){
  if(!mapBaseCtx)return;
  const img=mapBaseCtx.createImageData(WX,WZ),d=img.data;
  for(let z=0;z<WZ;z++)for(let x=0;x<WX;x++){
    const c=mapColor(x,z),i=(x+z*WX)*4;
    d[i]=c[0];d[i+1]=c[1];d[i+2]=c[2];d[i+3]=255;
  }
  mapBaseCtx.putImageData(img,0,0);
  mapDirty.clear();
  /* Automaten und Schreine für die Minikarte merken (einmal je Welt) */
  mapPois=[];
  for(let i=0;i<blocks.length;i++){
    const t=blocks[i];
    if(t===B.VENDOR||t===B.SHRINE){const p=idxToXYZ(i);mapPois.push([p[0]+.5,p[2]+.5,t]);}
  }
}
function mapMark(x,z){mapDirty.add(x+z*WX);}
function flushMapEdits(){
  if(mapDirty.size){
    for(const i of mapDirty){const x=i%WX,z=(i/WX)|0,col=mapColor(x,z);mapBaseCtx.fillStyle='rgb('+(col[0]|0)+','+(col[1]|0)+','+(col[2]|0)+')';mapBaseCtx.fillRect(x,z,1,1);}
    mapDirty.clear();
  }
}
function drawMinimap(){
  const c=mapCtx,S=150,k=1.7;
  flushMapEdits();
  c.save();
  c.clearRect(0,0,S,S);
  c.beginPath();c.arc(S/2,S/2,S/2-1,0,Math.PI*2);c.clip();
  c.fillStyle='#16324a';c.fillRect(0,0,S,S);
  c.translate(S/2,S/2);c.rotate(yaw);
  c.imageSmoothingEnabled=false;
  c.drawImage(mapBase,-P.x*k,-P.z*k,WX*k,WZ*k);
  const dot=(x,z,col,s)=>{c.fillStyle=col;c.fillRect((x-P.x)*k-s/2,(z-P.z)*k-s/2,s,s);};
  for(const q of mapPois){
    if(Math.hypot(q[0]-P.x,q[1]-P.z)>52)continue;
    dot(q[0],q[1],'#000',8);dot(q[0],q[1],q[2]===B.VENDOR?'#3ff0d0':'#c07bff',6);
  }
  for(const t of turrets.values())dot(t.x,t.z,'#9fb4c8',4);
  for(const l of loot)if(l.k==='weapon')dot(l.x,l.z,RARITY[l.w.rar].css,4);
  for(const p of projs)if(p.kind==='supply')dot(p.x,p.z,'#ffd23f',7);
  for(const e of enemies){const b=ENEMY[e.type].boss;dot(e.x,e.z,b?'#ff5ac0':(e.elite?'#c77dff':'#ff3b30'),b?8:(e.type==='brute'?6:(e.type==='crawler'?3:4)));}
  if(!isVs())for(const o of NET.players.values())dot(o.x,o.z,'#4fe3ff',6);
  fire('minimap',dot,c,k);
  c.restore();
  c.fillStyle='#fff';c.strokeStyle='#000';c.lineWidth=1;
  c.beginPath();c.moveTo(S/2,S/2-7);c.lineTo(S/2+5,S/2+5);c.lineTo(S/2,S/2+2);c.lineTo(S/2-5,S/2+5);c.closePath();c.fill();c.stroke();
}
