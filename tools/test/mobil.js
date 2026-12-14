window.addEventListener('load',()=>setTimeout(()=>{
  const o=document.getElementById('__out'),L=[];
  const log=(...a)=>L.push(a.join(' '));
  const step=(n,dt)=>{for(let i=0;i<n;i++){time+=dt||.033;simUpdate(dt||.033);}};
  const assert=(c,m)=>{if(!c)throw new Error(m||'Assertion fehlgeschlagen');};
  const T=(name,fn)=>{try{const r=fn();log('OK  '+name+(r!==undefined?' -> '+r:''));}catch(e){log('ERR '+name+': '+e.message+' | '+String(e.stack).split('\n').slice(1,4).join(' < '));}};
  const mkTouch=(target,id,x,y)=>new Touch({identifier:id,target,clientX:x,clientY:y,pageX:x,pageY:y,screenX:x,screenY:y});
  const fireTouch=(el,type,id,x,y)=>{
    const t=mkTouch(el,id,x,y);
    const ev=new TouchEvent(type,{cancelable:true,bubbles:true,touches:type==='touchend'||type==='touchcancel'?[]:[t],targetTouches:type==='touchend'||type==='touchcancel'?[]:[t],changedTouches:[t]});
    el.dispatchEvent(ev);
  };

  T('start',()=>{
    startSolo();meshSome(5000,P.x,P.z);loadCb=null;enterPlay();
    inv.weapons.rifle=newWeapon('rifle',1);
    inv.weapons.sniper=newWeapon('sniper',1);
    P.hp=1e5;step(5);
    assert(state==='playing','state='+state);
    assert(!isTouchActive(),'Desktop-Test darf nicht im Touch-Modus starten');
    return 'desktop ready';
  });

  T('Waffenwechsel bei gehaltenem W und Shift',()=>{
    const press=(type,code)=>dispatchEvent(new KeyboardEvent(type,{code,shiftKey:true}));
    switchWeapon('pistol');
    try{
      press('keydown','KeyW');press('keydown','ShiftLeft');step(5);
      press('keydown','Digit3');step(2);
      assert(inv.cur==='rifle'&&P.sprinting,'Wechsel im Sprint');
    }finally{
      for(const code of ['Digit3','ShiftLeft','KeyW'])press('keyup',code);
    }
  });

  T('tastatur gleichzeitig: WASD + Pfeile + K/L',()=>{
    const x0=P.x,z0=P.z,yaw0=yaw,pitch0=pitch,mag0=inv.weapons.rifle.mag;
    switchWeapon('rifle');step(12);
    dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}));
    dispatchEvent(new KeyboardEvent('keydown',{code:'ArrowLeft'}));
    dispatchEvent(new KeyboardEvent('keydown',{code:'ArrowUp'}));
    dispatchEvent(new KeyboardEvent('keydown',{code:'KeyL'}));
    dispatchEvent(new KeyboardEvent('keydown',{code:'KeyK'}));
    step(15);
    dispatchEvent(new KeyboardEvent('keyup',{code:'KeyK'}));
    dispatchEvent(new KeyboardEvent('keyup',{code:'KeyL'}));
    dispatchEvent(new KeyboardEvent('keyup',{code:'ArrowUp'}));
    dispatchEvent(new KeyboardEvent('keyup',{code:'ArrowLeft'}));
    dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW'}));
    const dist=Math.hypot(P.x-x0,P.z-z0);
    assert(dist>.5,'Keine Bewegung mit WASD: '+dist);
    assert(yaw>yaw0+.3,'Pfeil links hat Kamera nicht gedreht: '+yaw0+'->'+yaw);
    assert(pitch>pitch0+.1,'Pfeil hoch hat Kamera nicht gehoben: '+pitch0+'->'+pitch);
    assert(inv.weapons.rifle.mag<mag0,'Taste K hat nicht geschossen');
    assert(W.zoom>.2,'Taste L hat nicht gezielt: zoom='+W.zoom);
    return 'dist='+dist.toFixed(2)+' dyaw='+(yaw-yaw0).toFixed(2)+' mag='+mag0+'->'+inv.weapons.rifle.mag;
  });

  T('touchpad tipp-klick (Auto-Waffe & Spitzhacke im selben Frame)',()=>{
    const prevLock=window.isPointerLocked;
    window.isPointerLocked=()=>true;
    switchWeapon('rifle');step(15);
    const mag0=inv.weapons.rifle.mag;
    document.dispatchEvent(new MouseEvent('mousedown',{button:0,bubbles:true}));
    document.dispatchEvent(new MouseEvent('mouseup',{button:0,bubbles:true}));
    step(2);
    assert(inv.weapons.rifle.mag===mag0-1,'Auto-Waffe hat kurzen Touchpad-Tipp verschluckt: '+mag0+'->'+inv.weapons.rifle.mag);

    switchWeapon('pick');step(15);
    W.swing=0;
    document.dispatchEvent(new MouseEvent('mousedown',{button:0,bubbles:true}));
    document.dispatchEvent(new MouseEvent('mouseup',{button:0,bubbles:true}));
    step(1);
    assert(W.swing>0,'Spitzhacke hat kurzen Touchpad-Tipp verschluckt');
    window.isPointerLocked=prevLock;
    return 'rifle & pick tap ok';
  });

  T('touchpad zielen umschalten (adsToggle)',()=>{
    const prevLock=window.isPointerLocked;
    window.isPointerLocked=()=>true;
    SET.adsToggle=true;
    switchWeapon('rifle');step(15);
    assert(!aiming,'aiming anfangs aus');
    document.dispatchEvent(new MouseEvent('mousedown',{button:2,bubbles:true}));
    document.dispatchEvent(new MouseEvent('mouseup',{button:2,bubbles:true}));
    assert(aiming,'Rechtsklick-Tipp muss Zielen einschalten');
    step(15);
    assert(W.zoom>.6,'Zoom aktiv: '+W.zoom);
    document.dispatchEvent(new MouseEvent('mousedown',{button:2,bubbles:true}));
    document.dispatchEvent(new MouseEvent('mouseup',{button:2,bubbles:true}));
    assert(!aiming,'Zweiter Tipp muss Zielen ausschalten');
    /* Waffenwechsel beendet Umschalt-Zielen ebenfalls */
    document.dispatchEvent(new MouseEvent('mousedown',{button:2,bubbles:true}));
    document.dispatchEvent(new MouseEvent('mouseup',{button:2,bubbles:true}));
    assert(aiming,'erneut an');
    switchWeapon('pistol');
    assert(!aiming,'Waffenwechsel muss Umschalt-Zielen beenden');
    SET.adsToggle=false;
    window.isPointerLocked=prevLock;
    return 'adsToggle ok';
  });

  T('touchpad zwei-finger-scroll geglaettet',()=>{
    switchWeapon('pistol');step(15);
    const cur0=inv.cur;
    /* Drei winzige Scroll-Events (je 5 px) duerfen noch nicht umschalten */
    for(let i=0;i<3;i++)document.dispatchEvent(new WheelEvent('wheel',{deltaY:5,cancelable:true}));
    assert(inv.cur===cur0,'Winzige Scroll-Events schalteten zu frueh um');
    /* Weiter bis ueber Schwelle (50 px) -> genau 1 Schritt */
    for(let i=0;i<10;i++)document.dispatchEvent(new WheelEvent('wheel',{deltaY:5,cancelable:true}));
    assert(inv.cur!==cur0,'Scroll ueber Schwelle hat Waffe nicht gewechselt');
    const cur1=inv.cur;
    /* Pinch-to-Zoom (ctrlKey) wird ignoriert */
    document.dispatchEvent(new WheelEvent('wheel',{deltaY:120,ctrlKey:true,cancelable:true}));
    assert(inv.cur===cur1,'Pinch-Zoom darf Waffe nicht wechseln');
    return cur0+'->'+cur1;
  });

  T('android touch-modus aktivieren & HUD pruefen',()=>{
    SET.touchMode='on';syncTouchUI();
    assert(isTouchActive(),'isTouchActive muss true sein');
    assert(document.body.classList.contains('touch-ui'),'body.touch-ui fehlt');
    assert(!MOB.el.classList.contains('hidden'),'touchHud nicht sichtbar');
    updateHUD(.033);
    assert(!UI.prompt.textContent.includes('Maus einzufangen'),'Maus-Hinweis darf im Touch-Modus nicht erscheinen');
    return 'touch-ui aktiv';
  });

  T('Kamera startet bei 2 und Touch ist unabhängig von der Maus',()=>{
    const mouse=SET.sens,touch=SET.touchSens,original=yaw;
    const turn=()=>{
      const before=yaw;
      fireTouch(MOB.look,'touchstart',9,500,200);
      fireTouch(MOB.look,'touchmove',9,520,200);
      fireTouch(MOB.look,'touchend',9,520,200);
      return before-yaw;
    };
    try{
      assert(mouse===2&&touch===2,'Standardwerte');
      const d=turn();SET.sens=1;
      assert(d>0&&Math.abs(turn()-d)<1e-6,'Mausregler beeinflusst Touch');
      SET.touchSens=1;
      assert(Math.abs(2*turn()-d)<1e-6,'Touchregler');
    }finally{SET.sens=mouse;SET.touchSens=touch;yaw=original;}
  });

  T('android analog-stick bewegung + auto-sprint',()=>{
    const r=MOB.joyZone.getBoundingClientRect();
    const cx=r.left+74,cy=r.bottom-76;
    const x0=P.x,z0=P.z;
    fireTouch(MOB.joyZone,'touchstart',10,cx,cy);
    fireTouch(MOB.joyZone,'touchmove',10,cx,cy-52);
    assert(touchIn.f>.9,'Stick vorwaerts: '+touchIn.f);
    assert(touchIn.sprint,'Auto-Sprint bei vollem Ausschlag aktiv');
    step(15);
    const sprinting=P.sprinting;
    fireTouch(MOB.joyZone,'touchend',10,cx,cy-52);
    assert(touchIn.f===0&&!touchIn.sprint,'Stick nach Loslassen zentriert');
    const d=Math.hypot(P.x-x0,P.z-z0);
    assert(d>1,'Stick hat Spieler nicht bewegt: '+d);
    assert(sprinting,'Spieler sprintete nicht mit vollem Stick');
    return 'dist='+d.toFixed(2)+' sprint='+sprinting;
  });

  T('android blick + schiessen mit mitzielen (multi-touch)',()=>{
    switchWeapon('rifle');step(15);
    const yaw0=yaw,mag0=inv.weapons.rifle.mag;
    fireTouch(MOB.look,'touchstart',20,500,200);
    fireTouch(MOB.look,'touchmove',20,580,180);
    fireTouch(MOB.look,'touchend',20,580,180);
    const yaw1=yaw;
    assert(Math.abs(yaw1-yaw0)>.1,'Blickflaeche hat Kamera nicht gedreht');
    /* Feuer halten + beim Halten Finger ziehen -> schiesst UND dreht Kamera */
    fireTouch(MOB.fire,'touchstart',21,740,300);
    fireTouch(MOB.fire,'touchmove',21,700,300);
    step(10);
    fireTouch(MOB.fire,'touchend',21,700,300);
    assert(inv.weapons.rifle.mag<mag0,'Touch-Feuer hat nicht geschossen');
    assert(Math.abs(yaw-yaw1)>.05,'Ziehen auf Feuer-Button hat nicht mitgezielt');
    return 'dyaw1='+(yaw1-yaw0).toFixed(2)+' dyaw2='+(yaw-yaw1).toFixed(2)+' mag='+mag0+'->'+inv.weapons.rifle.mag;
  });

  T('android aktions-tasten: sprung, zielen, sniper-zoom, bauen, slot-tipp',()=>{
    /* Sprung / Gleiter halten */
    fireTouch(MOB.jump,'touchstart',30,750,240);
    assert(keys.Space&&P.jumpBuf>0,'Jump-Button setzt Space/jumpBuf');
    fireTouch(MOB.jump,'touchend',30,750,240);
    assert(!keys.Space,'Jump loslassen gibt Space frei');

    /* Sniper Zielen + 4x/8x Zoom-Button */
    switchWeapon('sniper');step(15);
    fireTouch(MOB.aim,'touchstart',31,680,310);
    fireTouch(MOB.aim,'touchend',31,680,310);
    assert(aiming,'Touch-Ziel schaltet aiming ein');
    step(20);updateHUD(.033);
    assert(!MOB.zoom.classList.contains('hidden'),'Sniper Zoom-Button sichtbar');
    const z0=W.zlvl;
    fireTouch(MOB.zoom,'touchstart',32,620,310);
    fireTouch(MOB.zoom,'touchend',32,620,310);
    assert(W.zlvl!==z0,'Zoom-Button wechselt 4x/8x');

    /* Slot direkt antippen */
    const s1=UI.slots.children[0];
    s1.click();
    assert(inv.cur==='pick'||inv.cur==='saw','Slot 1 antippen waehlt Werkzeug: '+inv.cur);

    /* Baumodus umschalten & Material antippen */
    fireTouch(MOB.bld,'touchstart',34,120,180);
    fireTouch(MOB.bld,'touchend',34,120,180);
    assert(build.on,'Bau-Button schaltet Baumodus ein');
    slowT=.2;updateHUD(.017);
    assert(!UI.buildBar.classList.contains('hidden')&&UI.slots.classList.contains('hidden'),'Materialleiste im ersten Bild');
    assert(MOB.fire.firstElementChild.textContent==='BAUEN','Feuer-Button heisst im Baumodus BAUEN');
    const m1=UI.buildBar.querySelectorAll('.mat')[1];
    if(m1){m1.click();assert(build.mat===1,'Bau-Material 2 angetippt');}
    fireTouch(MOB.bld,'touchstart',36,120,180);
    fireTouch(MOB.bld,'touchend',36,120,180);
    assert(!build.on,'Bau-Button schaltet Baumodus wieder aus');

    /* Pause-Button */
    fireTouch(MOB.pause,'touchstart',37,350,20);
    fireTouch(MOB.pause,'touchend',37,350,20);
    assert(state==='paused','Pause-Button pausiert Spiel');
    resumeGame();
    assert(state==='playing','resumeGame setzt fort');

    /* Touch-Modus sauber abschalten */
    SET.touchMode='off';syncTouchUI();
    assert(!isTouchActive()&&MOB.el.classList.contains('hidden'),'Touch-Modus sauber aus');
    return 'alle Touch-Aktionen ok';
  });

  T('Touch-Anzeigen für Dash, Haken und Nachladen',()=>{
    const mode=SET.touchMode,dash=P.dashCd,grap=P.grapple.cd,prev={reloading:W.reloading,reloadT:W.reloadT,reloadMax:W.reloadMax};
    try{
      SET.touchMode='on';syncTouchUI();
      P.dashCd=dashCdMax()/2;P.grapple.cd=1.25;W.reloading=true;W.reloadT=1;W.reloadMax=2;
      updateMobileHUD();
      const buttons=[MOB.dash,MOB.grap,MOB.reload];
      for(const b of buttons)assert(b.classList.contains('timed')&&b.style.getPropertyValue('--ready')==='50%',b.dataset.mob);
      P.dashCd=P.grapple.cd=0;W.reloading=false;updateMobileHUD();
      assert(buttons.every(b=>!b.classList.contains('timed')),'Anzeige nach Ablauf');
    }finally{P.dashCd=dash;P.grapple.cd=grap;Object.assign(W,prev);SET.touchMode=mode;syncTouchUI();}
  });
  T('einstellungen reiter steuerung + linker feuer-button + layout-editor',()=>{
    /* Reiter Steuerung in Einstellungen pruefen */
    const tabCtrl=UI.setTabs.querySelector('[data-settab="controls"]');
    assert(!!tabCtrl,'Reiter Steuerung fehlt');
    tabCtrl.click();
    assert(!UI.setTabControls.classList.contains('hidden'),'Steuerung-Tab nicht sichtbar');
    assert(UI.setTabGeneral.classList.contains('hidden'),'Allgemein-Tab nicht ausgeblendet');

    /* Linker Feuer-Button (COD-Mobile-Stil) schiesst */
    SET.touchMode='on';SET.leftFire=true;syncTouchUI();
    switchWeapon('rifle');step(15);
    const mag0=inv.weapons.rifle.mag;
    fireTouch(MOB.fireL,'touchstart',40,70,170);
    step(8);
    fireTouch(MOB.fireL,'touchend',40,70,170);
    assert(inv.weapons.rifle.mag<mag0,'Linker Feuer-Button hat nicht geschossen');

    /* Layout-Editor oeffnen, Button verschieben, Groesse + Deckkraft aendern, speichern */
    openTouchEditor();
    assert(MOB.editing&&document.body.classList.contains('touch-edit'),'Editor nicht aktiv');
    mobEditSelect('fire');
    const fx0=MOB.layout.fire.x,fy0=MOB.layout.fire.y;
    MOB.fire.dispatchEvent(new PointerEvent('pointerdown',{pointerId:9,clientX:fx0*innerWidth,clientY:fy0*innerHeight,bubbles:true,cancelable:true}));
    dispatchEvent(new PointerEvent('pointermove',{pointerId:9,clientX:fx0*innerWidth-80,clientY:fy0*innerHeight-40,bubbles:true,cancelable:true}));
    dispatchEvent(new PointerEvent('pointerup',{pointerId:9,clientX:fx0*innerWidth-80,clientY:fy0*innerHeight-40,bubbles:true,cancelable:true}));
    assert(MOB.layout.fire.x<fx0-.02&&MOB.layout.fire.y<fy0-.02,'Drag hat Position nicht geaendert');
    MOB.editSize.value='1.45';MOB.editSize.dispatchEvent(new Event('input'));
    MOB.editAlpha.value='0.65';MOB.editAlpha.dispatchEvent(new Event('input'));
    assert(Math.abs(MOB.layout.fire.s-1.45)<.01,'Groesse nicht uebernommen: '+MOB.layout.fire.s);
    assert(Math.abs(MOB.layout.fire.a-.65)<.01,'Deckkraft nicht uebernommen: '+MOB.layout.fire.a);
    closeTouchEditor(true);
    assert(!MOB.editing,'Editor nach Speichern noch offen');

    /* Aus localStorage neu laden und Standard wiederherstellen pruefen */
    MOB.layout={};loadTouchLayout();
    assert(Math.abs(MOB.layout.fire.s-1.45)<.01&&MOB.layout.fire.x<fx0-.02,'Gespeichertes Layout ging verloren');
    const saved=localStorage.getItem(LS_TOUCH);
    openTouchEditor();resetTouchLayout(true);closeTouchEditor(false);loadTouchLayout();
    assert(localStorage.getItem(LS_TOUCH)===saved&&MOB.layout.fire.s===1.45,'Standard und Abbrechen hat die Belegung entfernt');
    openTouchEditor();MOB.layout.fire.s=1.6;
    const set=Storage.prototype.setItem;
    try{
      Storage.prototype.setItem=()=>{throw new Error('Testfehler');};
      closeTouchEditor(true);
      assert(MOB.editing&&MOB.layout.fire.s===1.6,'Fehler beim Speichern schliesst den Editor');
    }finally{Storage.prototype.setItem=set;}
    closeTouchEditor(false);
    resetTouchLayout(true);
    assert(Math.abs(MOB.layout.fire.x-MOB_DEF.fire.x)<.001&&Math.abs(MOB.layout.fire.s-MOB_DEF.fire.s)<.001,'Standard wiederherstellen fehlgeschlagen');

    SET.touchMode='off';syncTouchUI();
    return 'editor + save + reset ok';
  });

  T('Bedienhilfe mit eigenem Rückweg für den Editor',()=>{
    SET.touchMode='on';syncTouchUI();showScreen('controls');
    assert(!UI.touchGuide.classList.contains('hidden')&&UI.keyGuide.classList.contains('hidden'),'Touch-Ansicht fehlt');
    UI.guidePad.querySelector('[data-key=map]').click();
    assert(UI.guideTitle.textContent.includes('Ziele'),'Karte im Tastenbild');
    UI.guideEdit.click();assert(MOB.editing,'Layout öffnen');
    menuBack();assert(!MOB.editing&&currentScreen==='controls','Layout-Rückweg');
    UI.guideKeys.click();assert(!UI.keyGuide.classList.contains('hidden'),'Tastatur');
    SET.touchMode='off';syncTouchUI();
  });

  T('Systemabbruch verbraucht nichts, Loslassen genau einmal',()=>{
    SET.touchMode='on';syncTouchUI();state='playing';showScreen(null);build.on=false;
    P.dead=false;W.grenCd=0;inv.thr='frost';inv.throw.frost=2;
    fireTouch(MOB.thr,'touchstart',88,690,180);
    assert(W.aimThrow,'Vorschau fehlt');
    fireTouch(MOB.thr,'touchcancel',88,690,180);
    assert(!W.aimThrow&&inv.throw.frost===2&&MOB.thrId===null,'ungewollter Wurf');
    fireTouch(MOB.thr,'touchstart',89,690,180);
    fireTouch(MOB.thr,'touchend',89,690,180);
    assert(!W.aimThrow&&inv.throw.frost===1,'Loslassen nicht genau einmal');
    aiming=true;SET.adsFire=true;inv.cur='rifle';
    fireTouch(MOB.fire,'touchstart',90,690,180);fireTouch(MOB.fire,'touchend',90,690,180);
    assert(aiming,'Manuelle Visierauswahl verloren');
    SET.adsFire=false;clearKeys();
  });

  T('steuerung v4.6: 120hz-interpolation, spike-filter, look-through & stuck-watchdog',()=>{
    /* 1. Sub-Frame-Interpolation zwischen P.px und P.x */
    P.px=100;P.py=20;P.pz=100;P.peye=1.62;
    P.x=102;P.y=20;P.z=100;P.eye=1.62;shake=0;bobU=0;landDip=0;
    computeViewBasis(.5);
    assert(Math.abs(eyeX-101)<.01,'Sub-Frame-Interpolation erwartet eyeX=101, war: '+eyeX);

    /* 2. Desktop Mouse-Spike-Rejector */
    mouseAvg=10;lockAt=0;
    assert(filterMouseDelta(12,4,5000)!==null,'Normale Mausbewegung muss durchkommen');
    assert(filterMouseDelta(260,0,5010)===null,'Korrupter 260-px-Spike muss verworfen werden');

    /* 3. Mobile Look-Through auf Jump + Anti-Stuck-Touch-Watchdog */
    SET.touchMode='on';syncTouchUI();
    state='playing';
    const yaw0=yaw;
    fireTouch(MOB.jump,'touchstart',71,750,240);
    fireTouch(MOB.jump,'touchmove',71,800,240);
    assert(Math.abs(yaw-yaw0)>.05,'Ziehen auf Jump-Button muss Kamera mitdrehen');
    /* Simuliere verlorenes touchend am Button -> globaler Watchdog mit leerer touches-Liste raeumt Space ab */
    const ghost=mkTouch(document.body,99,10,10);
    window.dispatchEvent(new TouchEvent('touchend',{cancelable:true,bubbles:true,touches:[],changedTouches:[ghost]}));
    assert(!keys.Space&&MOB.jumpId===null,'Anti-Stuck-Watchdog muss haengendes Space abraeumen');

    SET.touchMode='off';syncTouchUI();
    return 'interp + spike + lookThrough + watchdog ok';
  });

  const use=type=>fireTouch(MOB.use,type,43,510,165);
  const showAction=()=>{hudPrompt();updateMobileHUD();};
  T('Kurzer Tipp öffnet auch am beschädigten Kern das Terminal, nur Halten repariert',()=>{
    SET.touchMode='on';syncTouchUI();
    beginRun(471384,null,'core');loadCb=null;enterPlay();
    P.x=CR.x+2.5;P.z=CR.z+.5;P.y=surfaceFeet(P.x|0,P.z|0)+.05;
    P.vx=P.vy=P.vz=0;yaw=Math.PI/2;pitch=0;
    inv.mats[B.METAL]=3;CR.hp=CR.max-100;step(3);showAction();
    assert(coreLook()&&MOB.hint.kind==='core'&&!MOB.use.classList.contains('hidden'),'Terminal fehlt');
    use('touchstart');use('touchcancel');step(2);
    assert(!keys.KeyE&&!invOpen&&CR.eT<0&&inv.mats[B.METAL]===3,'Systemabbruch führte eine Aktion aus');
    use('touchstart');step(2);use('touchend');
    assert(invOpen&&invTab==='core'&&inv.mats[B.METAL]===3&&!keys.KeyE,'Tipp auf Terminal');
    closeInventory();showAction();use('touchstart');step(24);use('touchend');
    assert(!invOpen&&CR.hp>CR.max-100&&inv.mats[B.METAL]<3&&!keys.KeyE&&!MOB.useLatch,'Reparatur');
  });
  T('Aufheben bleibt nach dem Loslassen aktiv und endet mit Erfolg oder zweitem Tipp',()=>{
    NET.mode='host';
    const guest={id:2,name:'Lio',fl:FLAG.DEAD|FLAG.DOWN,x:P.x+1,y:P.y,z:P.z};
    NET.players.set(2,{...guest,tx:guest.x,ty:guest.y,tz:guest.z});
    const original=request,events=[];
    try{
      window.request=(k,d)=>{if(k==='revive')events.push(d.p);};
      for(const cancel of [true,false]){
        showAction();assert(MOB.hint.kind==='revive','Aufheben fehlt');
        use('touchstart');use('touchend');showAction();
        assert(CO.rev&&keys.KeyE&&MOB.useLatch==='revive','Abbruch beim Wechsel des Hinweises');
        if(cancel){use('touchstart');use('touchend');}
        else for(let i=0;i<300&&CO.rev;i++){updateRevive(1/60);showAction();}
        assert(!CO.rev&&!keys.KeyE&&!MOB.useLatch,'Eingabe blieb aktiv');
      }
      assert(events.join(',')==='0,2,0,1','Nachrichten '+events);
    }finally{window.request=original;NET.players.delete(2);NET.mode='solo';clearKeys();}
  });
  T('Reine Hinweise zeigen keinen Benutzen-Knopf',()=>{
    look=null;inv.gear.glider=true;P.gliding=false;P.grounded=false;P.inWater=false;P.vy=-10;GL.lock=0;
    showAction();
    assert(UI.prompt.textContent.includes('Gleiter')&&!UI.prompt.textContent.includes('Leertaste')&&MOB.use.classList.contains('hidden'),'Gleiter-Hinweis');
  });
  T('Haptik respektiert Schalter, Mindestabstand und Touch-Modus',()=>{
    const calls=[],vibrate=SET.vibrate;
    try{
      window.AndroidLan={touchFeedback:strong=>calls.push(strong)};
      MOB.lastVibe=-100;SET.vibrate=false;mobVibe(12);
      SET.vibrate=true;mobVibe(8);mobVibe(12);
      MOB.lastVibe=-100;mobVibe(14);
      SET.touchMode='off';MOB.lastVibe=-100;mobVibe(12);
      assert(calls.join(',')==='false,true','Unerwartete Rückmeldung '+calls);
    }finally{delete window.AndroidLan;SET.touchMode='on';SET.vibrate=vibrate;}
  });
  o.textContent=L.join('\n')+'\nJS-FEHLER:\n'+__err.join('\n');
},800));
