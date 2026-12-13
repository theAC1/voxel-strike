/* Querformat, Menüs, erneuter Start, Profildateien und der gemeinsame Unterbrechungsplatz. */
window.addEventListener('load',()=>setTimeout(()=>{
  const lines=[],check=(x,msg)=>{if(!x)throw Error(msg);};
  const T=(name,test)=>{
    try{test();lines.push('OK  '+name);}
    catch(e){lines.push('ERR '+name+' · '+e.message+' · '+e.stack.split('\n')[1]);}
  };
  const key=code=>dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true,cancelable:true}));
  const start=(mode='waves',save=null)=>{
    NET.mode='solo';beginRun(save?.seed??worldSeed,save,mode);loadCb=null;enterPlay();
  };
  const keysToKeep=[...SAVE_IDS.map(id=>LS.save+id),LS.prof,LS.hs,LS_COS,LS.set,LS.daily];
  const stored=keysToKeep.map(k=>[k,localStorage.getItem(k)]);
  const originalSet=Storage.prototype.setItem;
  try{
    for(const id of SAVE_IDS)deleteSave(id);
    T('Menüs lassen Tab und Texteingabe in Ruhe',()=>{
      showScreen('main');
      check(key('Tab'),'Tab blockiert');
      check(key('ArrowLeft')&&!keys.ArrowLeft,'Kamerasteuerung in einem Menü');
      openModeScreen('host');UI.modeList.querySelector('[data-mode=vs]').click();
      check(currentScreen==='vslobby'&&VS_CFG.lobbyKind==='host','Arena muss die Lobby öffnen');
      key('Escape');check(currentScreen==='multi','Zurück aus der Lobby');
      UI.mpAddr.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW',bubbles:true}));
      check(!keys.KeyW,'Lauftaste beim Tippen');
      key('Escape');check(currentScreen==='main','Hauptmenü');
    });
    T('Startmaterial ist vor der Figur sichtbar',()=>{
      start();const kit=loot.find(q=>q.starter);
      check(kit&&Math.hypot(P.x-kit.x,P.z-kit.z)>2,'Ausrüstung fehlt');
      check((P.x-kit.x)*Math.sin(yaw)+(P.z-kit.z)*Math.cos(yaw)>3,'Startausrüstung hinter der Figur');
      check(!UI.hud.inert,'HUD blockiert');
    });
    T('Abbrechen lässt Fortschritt und Marken unberührt',()=>{
      PF.earn[0]+=3;
      const paid=JSON.stringify(PROF.paid),marks=PROF.marks;
      pauseGame();UI.btnQuit.click();
      check(UI.confirmAction.open&&!UI.confirmSave.classList.contains('hidden'),'Dialog fehlt');
      key('Escape');
      check(!UI.confirmAction.open&&state==='paused'&&currentScreen==='pause','Abbruch');
      check(PROF.marks===marks&&paid===JSON.stringify(PROF.paid),'zu frühe Abrechnung');
      check(!readSave('auto'),'Abbruch hat gespeichert');
      UI.btnInv.click();check(currentScreen==='inventory'&&UI.hud.inert,'Inventar aus Pause');
      key('Escape');check(state==='playing'&&!invOpen&&!UI.hud.inert,'Zurück aus Inventar');
    });
    T('Hochformat sperrt Touch, leert Eingaben und erhält den Pausenbildschirm',()=>{
      const width=Object.getOwnPropertyDescriptor(window,'innerWidth');
      const height=Object.getOwnPropertyDescriptor(window,'innerHeight');
      const size=(w,h)=>{
        Object.defineProperty(window,'innerWidth',{value:w,configurable:true});
        Object.defineProperty(window,'innerHeight',{value:h,configurable:true});
        mobUpdateRotate();
      };
      try{
        SET.touchMode='on';syncTouchUI();touchIn.f=1;keys.KeyW=true;MOB.joyId=3;
        size(360,760);
        check(UI.tRotate.open&&state==='paused'&&!keys.KeyW&&!touchIn.f&&MOB.joyId==null,'Drehen');
        key('Escape');key('KeyP');resumeGame();check(UI.tRotate.open&&state==='paused','Umgehung per Taste oder automatischer Fortsetzung');
        size(760,360);
        check(!UI.tRotate.open&&state==='paused'&&currentScreen==='pause','Zurückdrehen');
      }finally{
        Object.defineProperty(window,'innerWidth',width);Object.defineProperty(window,'innerHeight',height);
        SET.touchMode='off';syncTouchUI();
      }
      resumeGame();
    });
    T('Ruhige Kamera bleibt nach einem Sprint stabil',()=>{
      SET.steady=true;P.vx=10;P.sprinting=true;P.grounded=true;bobU=.18;landDip=.3;shake=.3;
      swayX=.1;swayY=.1;camRoll=.1;fovCur=SET.fov;fovPunch=14;
      updateCamera(1/60,1);computeViewBasis(1);
      check(eyeY===P.y+P.eye&&eyeX===P.x&&eyeZ===P.z,'Kamera versetzt');
      check(!swayX&&!swayY&&!camRoll&&fovCur===SET.fov,'Kippen oder Sprint-Zoom');
      SET.steady=false;
    });
    T('Eindeutige Kennungen trotz identischem Zeitstempel und Spielzufall',()=>{
      const now=Date.now,rnd=Math.random;
      try{
        Date.now=()=>1764723999000;Math.random=()=>.31;
        const ids=new Set(Array.from({length:100},newRid));
        check(ids.size===100&&[...ids].every(id=>/^[a-z0-9]{4,12}$/.test(id)),'Kennungen kollidieren');
      }finally{Date.now=now;Math.random=rnd;}
    });
    T('Fremde Hardcore-Runde überlebt Autosave und Niederlage',()=>{
      start('hardcore');G.wave=4;G.score=520;check(saveGame('run',true),'Unterbrechen');
      const old=readSave('run');start('hardcore');G.score=725;
      check(!ownSuspend(old)&&!saveGame('auto',true),'Autosave hat den alten Lauf ersetzt');
      endGame();check(readSave('run')?.score===520,'Stand beim falschen Tod gelöscht');
      start(null,old);check(!readSave('run')&&G.score===520,'Fortsetzung');
      check(saveGame('auto',true),'Auto-Speicher wieder verfügbar');G.score=780;
      check(saveGame('auto',true)&&readSave('run').score===780,'Auto-Speicher des laufenden Spiels');
      endGame();check(!readSave('run'),'Tod muss eigenen Stand löschen');
    });
    T('Erneut spielen übernimmt Modus und Klasse, keine alten Tasten',()=>{
      PF.next='pionier';PF.nextT=performance.now();start('waves');G.score=333;G.kills=5;
      keys.KeyW=true;endGame();
      check(!UI.btnRetry.classList.contains('hidden'),'Kein Neustartknopf');UI.btnRetry.click();
      check(state==='loading'&&!G.over&&!G.score&&!G.kills,'Punkte mitgenommen');
      check(PR.cls==='pionier'&&G.mode==='waves','Klasse oder Modus');
      check(!keys.KeyW,'Taste hängt im nächsten Spiel');loadCb=null;enterPlay();
    });
    T('Adrenalin und beide Dash-Ladungen werden wiederhergestellt',()=>{
      PR.cls='storm';PR.buffs.adren=3.55;PR.ablCd=37.25;PF.adr=true;PF.dc=1.52;P.dashCd=.37;
      const d=snapshotGame();start(null,d);
      check(PR.cls==='storm'&&PR.buffs.adren===3.55&&PF.adr,'Adrenalin');
      check(PF.dc===1.52&&P.dashCd===.37&&PR.ablCd===37.25,'Abklingzeiten');
      d.ext.prof.adr=NaN;d.ext.prof.dc=1e9;start(null,d);
      check(!PF.adr&&PF.dc<=dashCdMax(),'Grenzen beim Import');
    });
    T('Neue Sammlung nur nach Anlegen speichern',()=>{
      pauseGame();showScreen('main');UI.btnSkins.click();
      const i=WEAPON_SKINS.findIndex(s=>s.id==='aurora');
      COS.stats.routes=0;COS.wskin='std';UI.skinGunGrid.children[i].click();
      check(UI.skinApply.disabled&&COS.wskin==='std','gesperrte Vorschau');
      renderStudio();check(!STUDIO.dirty&&gl.getError()===gl.NO_ERROR,'WebGL-Vorschau');
      cosBump('routes',1);renderSkinsScreen();check(!UI.skinApply.disabled,'Freischaltung');
      UI.skinApply.click();check(COS.wskin==='aurora'&&lsGet(LS_COS).wskin==='aurora','Anlegen');
      UI.skinHelms.click();UI.skinRotateRight.click();renderStudio();
      check(STUDIO.helms&&gl.getError()===gl.NO_ERROR,'Helmvorschau');
    });
    T('Profil überträgt Sammlung und bleibt bei Fehlern intakt',()=>{
      const d=profExportText(),marks=PROF.marks;
      COS.stats.routes=0;COS.wskin='std';
      check(profImportText(d)&&COS.wskin==='aurora'&&COS.stats.routes===1,'Export oder Import');
      const legacy=JSON.parse(d);delete legacy.cosmetics;
      check(profImport(legacy)&&COS.wskin==='aurora','Alter Import hat die Sammlung gelöscht');
      const changed=JSON.parse(d);changed.profile.marks=marks+100;changed.cosmetics.wskin='std';
      Storage.prototype.setItem=function(k,v){if(k===LS.prof)throw Error('voll');originalSet.call(this,k,v);};
      try{check(!profImport(changed),'Speicherfehler ignoriert');}finally{Storage.prototype.setItem=originalSet;}
      check(PROF.marks===marks&&COS.wskin==='aurora'&&lsGet(LS_COS).wskin==='aurora','unvollständiger Import');
    });
    T('Android-Export übergibt gültige JSON-Dateien',()=>{
      const files=[];window.AndroidLan={saveJson:(name,s)=>files.push([name,JSON.parse(s)])};
      try{
        start();saveGame('1',true);profExportFile();exportSave('1');
        check(files[0][0]==='voxel-strike-profil.json'&&files[0][1].kind==='profil','Profildatei');
        check(files[1][0]==='voxel-strike-1.json'&&validSave(files[1][1]),'Spielstanddatei');
      }finally{delete window.AndroidLan;}
    });
    const leave=save=>{
      if(state==='playing')pauseGame();
      UI.btnQuit.click();(save?UI.confirmSave:UI.confirmYes).click();
      check(currentScreen==='main'&&state==='menu'&&!UI.confirmAction.open&&UI.hud.classList.contains('hidden'),'Hauptmenü fehlt');
    };
    T('Speichern und direkt zum Titel · Grafik bleibt, Fortsetzen holt die richtige Welt',()=>{
      for(const id of SAVE_IDS)deleteSave(id);
      start('expedition');
      const id=PF.rid,seed=worldSeed,context=gl,ac=AC;
      PR.shards=207;G.score=719;ATLAS.bits=2;atlasPin(37.5,69.5,false);
      setBlock(52,45,37,B.PLANK);inv.mats[B.BRICK]=31;
      leave(true);
      check(context===gl&&ac===AC&&!UI.btnContinue.disabled,'Grafik oder Fortsetzen');
      check(G.score===0&&!ATLAS.bits&&!ATLAS.pin&&!invOpen&&!PR.shards&&!G.daily&&!G.over,'Laufreste');
      UI.btnContinue.click();loadCb=null;enterPlay();
      check(worldSeed===seed&&G.mode==='expedition'&&PF.rid===id&&G.score===719&&PR.shards===207,'Falscher Lauf');
      check(getB(52,45,37)===B.PLANK&&ATLAS.bits===2&&ATLAS.pin.x===37.5&&ATLAS.pin.z===69.5&&inv.mats[B.BRICK]===31,'Weltstand');
      leave(false);
    });
    T('Neue Partie erzeugt eine frische Insel ohne Inventar oder Reste der Arena',()=>{
      start('vs');const id=PF.rid,seed=worldSeed;
      VS.finished=true;vsShowEndOverlay();
      VS.winEl.querySelector('button:last-child').click();
      check(state==='menu'&&currentScreen==='main'&&!VS.on&&VS.winEl.classList.contains('hidden'),'Arena-Ende');
      startSolo('waves');loadCb=null;enterPlay();
      check(G.mode==='waves'&&worldSeed!==seed&&PF.rid!==id&&!VS.on&&!VS.bots.length,'Neue Insel');
      check(!G.score&&!G.kills&&!P.dead&&!PR.pts&&!ATLAS.pin&&inv.cur==='pistol','Inventar und Werte');
      endGame();UI.btnAgain.click();
      check(currentScreen==='main'&&state==='menu'&&!G.over,'Wellenende');
    });
    T('Tagesversuch übersteht die Rückkehr zum Titel, Abschluss zählt einmal',()=>{
      dailyReset();deleteSave('run');startDaily();loadCb=null;enterPlay();
      const date=G.daily;G.score=120;leave(true);
      check(dailySuspended(date)&&!dailyEntry(date).done,'Wertung vor der Fortsetzung');
      dailyResume();loadCb=null;enterPlay();
      check(G.daily===date&&G.score===120&&!readSave('run'),'Unterbrechung nicht verbraucht');
      leave(false);
      const marks=PROF.marks;
      dailyRenderCard();returnToTitle();
      check(dailyEntry(date).done&&dailyEntry(date).s===120&&PROF.marks===marks,'Doppelte oder fehlende Wertung');
    });
  }finally{
    Storage.prototype.setItem=originalSet;
    for(const [k,v] of stored)if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v);
    $('__out').textContent=lines.join('\n')+'\nJS-FEHLER:\n'+__err.join('\n');
  }
},500));
