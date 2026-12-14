/* Optionaler Praxistest mit echten Chromium-Touch-Ereignissen (Playwright-Core). */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist','--no-sandbox']});
  const errors=[];
  try{
    if(process.env.SHOTS)fs.mkdirSync(path.join(__dirname,'.out'),{recursive:true});
    const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:2});
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>Object.defineProperty(document,'fullscreenEnabled',{value:false}));
    const url=pathToFileURL(process.env.WEB_FILE||path.join(__dirname,'../../index.html')).href;
    if(process.env.WEB_FILE){
      await page.context().setOffline(true);
      page.on('request',r=>{
        if(r.url()!==url&&!/^(data|blob):/.test(r.url()))errors.push('Externe Ressource '+r.url().slice(0,200));
      });
    }
    await page.goto(url);
    await page.waitForFunction(()=>worldReady);
    await page.waitForFunction(()=>UI.tRotate.open&&currentScreen==='main');
    await page.keyboard.press('Escape');
    await page.touchscreen.tap(55,150);
    assert.ok(await page.evaluate(()=>UI.tRotate.matches(':modal')&&currentScreen==='main'&&!UI.menu.inert));
    await page.evaluate(()=>UI.tRotate.close());
    await page.waitForFunction(()=>UI.tRotate.matches(':modal'),null,{timeout:3000});
    await page.setViewportSize({width:844,height:390});
    await page.waitForFunction(()=>!UI.tRotate.open);
    console.log('OK  Start im Hochformat zeigt nur den Drehhinweis, Querformat gibt das Menü frei');
    const cdp=await page.context().newCDPSession(page);
    const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    const tap=sel=>page.locator(sel).tap({timeout:5000});
    const shot=async name=>{
      if(process.env.SHOTS)await page.screenshot({path:path.join(__dirname,'.out',name+'.png'),scale:'css'});
    };
    const swipe=async(x,y,dx,dy=0)=>{
      await touch('touchStart',{id:1,x,y});
      for(let i=1;i<=6;i++)await touch('touchMove',{id:1,x:x+dx*i/6,y:y+dy*i/6});
      await touch('touchEnd');await page.waitForTimeout(380);
    };
    await page.evaluate(()=>{SET.scale=.6;SET.fpsCap=30;SET.bloom=false;SET.dist=75;onResize();});
    assert.equal(await page.evaluate(()=>isTouchActive()),true);
    await shot('finger-main');
    await page.setViewportSize({width:568,height:320});
    const panels=await page.evaluate(()=>{
      const failures=[];
      for(const screen of ['main','mode','daily','multi','settings','saves','controls']){
        if(screen==='daily')openDaily();
        else if(screen==='mode')openModeScreen('solo');
        else showScreen(screen);
        const el=document.querySelector('.screen:not(.hidden)');
        const rect=el.getBoundingClientRect();
        if(currentScreen!==screen||rect.left<-.5||rect.right>innerWidth+.5||rect.top<-.5||rect.bottom>innerHeight+.5||
          el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1)failures.push(screen);
      }
      showScreen('main');
      return failures;
    });
    assert.deepEqual(panels,[],'Menürand auf kompaktem Handy');
    console.log('OK  Sieben Menüs im Querformat mit 568 × 320 Pixeln');
    await tap('#btnSkins');await tap('#skinCreatures');await tap('#bookPrev');
    await tap('#bookVariants button:last-child');await tap('#bookPhase');
    assert.ok(await page.evaluate(()=>{
      const box=UI.bookPanel.parentElement;
      return BOOK.type==='warden'&&BOOK.variant===6&&BOOK.wounded&&
        UI.bookVariants.querySelectorAll('.pixel-icon').length===7&&
        box.scrollWidth<=box.clientWidth+1&&box.scrollHeight<=box.clientHeight+1&&
        UI.bookRule.getBoundingClientRect().bottom<=box.getBoundingClientRect().bottom+1;
    }),'Sturmvogt mit Goldlaub und zweiter Phase vollständig sichtbar');
    await shot('finger-goldlaub');
    await tap('#skinHelms');await tap('#skinHelmGrid button:last-child');
    assert.ok(await page.evaluate(()=>UI.skinTitle.textContent==='Waldkrone'&&UI.skinApply.disabled));
    await tap('[data-screen=skins] [data-back]');
    console.log('OK  Sammlung mit 7 Symbolen, Phasenwechsel und gesperrter Helm-Vorschau');
    await tap('#btnNew');await tap('[data-mode=waves]');
    await page.evaluate(()=>Promise.all([...document.querySelectorAll('#clsList img')].map(img=>img.decode())));
    await tap('#clsList .cls-card:nth-child(2)');
    await tap('#clsList .cls-card:nth-child(4) .cls-head');
    assert.ok(await page.evaluate(()=>PF.inspect==='medic'&&PF.sel==='pionier'&&
      UI.clsDetails.textContent.includes('Heilfeld')&&UI.clsGo.textContent.includes('Pionier')&&
      document.querySelectorAll('#clsList img').length===5&&
      UI.clsGo.getBoundingClientRect().bottom<=innerHeight));
    await shot('finger-klassen');
    await page.evaluate(()=>{menuBack();menuBack();});
    console.log('OK  Alle Porträts geladen, Vorschau wechselt die gewählte Klasse nicht');
    await page.setViewportSize({width:844,height:390});
    await tap('.mainnav [data-go=controls]');
    await shot('finger-guide');
    const stick=await page.locator('#guidePad [data-key=joy]').boundingBox();
    const mid={id:1,x:stick.x+stick.width/2,y:stick.y+stick.height/2};
    await touch('touchStart',mid);
    await touch('touchMove',{...mid,y:mid.y-48});
    await page.waitForFunction(()=>UI.guidePadHint.textContent==='Sprint',null,{timeout:3000});
    await touch('touchEnd');
    await tap('#guidePad [data-key=map]');await tap('#guideEdit');await page.evaluate(()=>menuBack());
    assert.equal(await page.evaluate(()=>currentScreen),'controls');
    await tap('.guide-head [data-back]');
    await tap('.mainnav [data-go=settings]');
    await tap('[data-settab=controls]');
    await tap('#btnEditTouch');
    await shot('finger-editor');
    const bar=await page.locator('#slots').boundingBox();
    assert.ok(bar.width>80&&bar.height>25,'Leiste im Editor war zu klein');
    await swipe(bar.x+bar.width/2,bar.y+bar.height/2,-48,-20);
    assert.ok(await page.evaluate(()=>MOB.layout.slots.x<.47&&MOB.editSel==='slots'));
    console.log('OK  Leiste lässt sich vor der ersten Partie verschieben');
    const overflow=await page.evaluate(()=>{
      const saved=MOB.layout.slots,errors=[];
      try{
        for(const x of [.04,.96])for(const y of [.05,.95]){
          MOB.layout.slots={...saved,x,y,s:1.8};applyTouchLayout();
          for(const el of [UI.slots,UI.weaponBox]){
            const r=el.getBoundingClientRect();
            if(!r.width||!r.height||r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight)errors.push([el.id,x,y,r.toJSON()]);
          }
          if(UI.weaponBox.getBoundingClientRect().bottom>UI.slots.getBoundingClientRect().top)errors.push('Überlappung');
        }
      }finally{MOB.layout.slots=saved;applyTouchLayout();}
      return errors;
    });
    assert.deepEqual(overflow,[],'Leiste und Munition mit maximaler Grösse');
    console.log('OK  Leiste mit 180 % in allen vier Ecken');
    await page.evaluate(()=>{menuBack();menuBack();});
    await tap('#btnNew');await tap('[data-mode=expedition]');await tap('#clsGo');
    await page.waitForFunction(()=>state==='playing'&&!UI.hud.inert);
    await shot('finger-expedition');
    const start=await page.evaluate(()=>[P.x,P.z,yaw]);
    const j={id:1,x:96,y:281},look={id:2,x:456,y:190},f={id:3,x:687,y:258};
    await touch('touchStart',j);
    await touch('touchStart',j,look);
    await touch('touchStart',j,look,f);
    j.y-=61;look.x+=42;
    await touch('touchMove',j,look,f);
    await page.waitForFunction(()=>touchIn.sprint&&firing&&MOB.lookId!==null,null,{timeout:3000});
    await page.waitForFunction(([x,z,y])=>Math.hypot(P.x-x,P.z-z)>.1&&Math.abs(yaw-y)>.02&&G.stats.shots>0,start,{timeout:4000});
    await touch('touchCancel');
    assert.ok(await page.evaluate(()=>!MOB.joyId&&!MOB.fireId&&!MOB.lookId&&!firing&&!touchIn.f&&!touchIn.sprint));
    console.log('OK  Drei Finger · Laufen, Kamera und Aktion zugleich, sauberer Abbruch');
    await page.evaluate(()=>{switchWeapon('pistol');hudSlots();UI.slots.scrollLeft=0;});
    const sprint=async()=>{
      j.y=281;await touch('touchStart',j);
      j.y-=65;await touch('touchMove',j);
    };
    const barFinger=async(selector,dx=0)=>{
      const box=await page.locator(selector).boundingBox();
      const finger={id:2,x:box.x+box.width/2,y:box.y+box.height/2};
      await touch('touchStart',j,finger);
      if(dx){finger.x+=dx;await touch('touchMove',j,finger);}
      await touch('touchEnd',finger);
    };
    await sprint();
    await barFinger('#slots .slot:first-child');
    assert.ok(await page.evaluate(()=>inv.cur==='pick'&&MOB.joyId!==null&&touchIn.sprint),'Wechsel im Sprint');
    await touch('touchEnd');
    console.log('OK  Zweiter Finger wechselt den Slot bei gehaltenem Sprint');
    await tap('#atlasOpen');
    await page.waitForFunction(()=>currentScreen==='atlas');
    await shot('finger-atlas');
    await tap('.echo-site:nth-child(2)');
    assert.ok(await page.evaluate(()=>ATLAS.pin?.x===ATLAS.sites[1].x));
    await tap('#atlasBack');
    if(process.env.WEB_FILE){
      const expected=await page.evaluate(()=>{pauseGame();saveGame('1',true);return readSave('1');});
      const ready=page.waitForEvent('download');
      await page.evaluate(()=>exportSave('1'));
      const download=await ready;
      assert.equal(download.suggestedFilename(),'voxel-strike-1.json');
      const actual=JSON.parse(fs.readFileSync(await download.path(),'utf8'));
      assert.equal(actual.mode,'expedition');assert.equal(actual.seed,expected.seed);
      assert.deepEqual(actual.ext.atlas,expected.ext.atlas);
      await download.delete();await page.evaluate(()=>resumeGame());
      console.log('OK  Offline-Datei mit Spielstandexport und Kartenmarkierung');
    }
    await page.evaluate(()=>{
      for(const id of WEAPON_ORDER)inv.weapons[id]=newWeapon(id,1);
      switchWeapon('pick');hudSlow();UI.slots.scrollLeft=0;
    });
    const b=await page.locator('#slots').boundingBox();
    await sprint();
    await barFinger('#slots .slot:nth-child(2)',-80);
    assert.ok(await page.evaluate(()=>UI.slots.scrollLeft>5&&inv.cur==='pick'&&touchIn.sprint),'Wischen im Sprint');
    await touch('touchEnd');
    await page.evaluate(()=>{UI.slots.scrollLeft=0;});
    await swipe(b.x+b.width-18,b.y+b.height/2,-b.width*.75);
    const s=await page.evaluate(()=>[UI.slots.scrollLeft,inv.cur]);
    console.log('Waffenleiste nach Wischen',s);
    assert.ok(s[0]>5&&s[1]==='pick','Wischen hat nicht gescrollt oder eine Waffe gewählt');
    await page.evaluate(()=>{switchWeapon('sniper');hudSlow();});
    await tap('[data-mob=aim]');
    await page.waitForFunction(()=>W.zoom>.7,null,{timeout:4000});
    await tap('[data-mob=zoom]');
    assert.equal(await page.evaluate(()=>W.zlvl),1);
    await tap('[data-mob=aim]');
    await tap('[data-mob=bld]');
    await page.waitForFunction(()=>build.on&&!UI.buildBar.classList.contains('hidden'));
    await shot('finger-build');
    const mats=await page.locator('#buildBar .mats').boundingBox();
    await swipe(mats.x+mats.width-20,mats.y+mats.height/2,-mats.width*.7);
    assert.ok(await page.evaluate(()=>UI.buildBar.querySelector('.mats').scrollLeft>5&&build.mat===0),'Materialleiste');
    console.log('OK  Karte, Wischen, Wahl der Zoomstufe und Materialleiste');
    await page.evaluate(()=>{UI.buildBar.querySelector('.mats').scrollLeft=0;});
    await sprint();
    await barFinger('#buildBar .mat:nth-child(2)');
    assert.ok(await page.evaluate(()=>build.mat===1&&touchIn.sprint),'Materialwechsel im Sprint');
    await page.setViewportSize({width:390,height:844});
    await page.waitForFunction(()=>UI.tRotate.open&&state==='paused');
    await touch('touchCancel'); // Der physische Kontakt endet beim Drehen.
    await page.keyboard.press('Escape');
    const rotated=await page.evaluate(()=>[UI.tRotate.open,MOB.joyId,touchIn.f,state,innerWidth,innerHeight]);
    assert.deepEqual(rotated,[true,null,0,'paused',390,844],'Eingabe nach Drehen und Escape');
    await page.setViewportSize({width:640,height:360});
    await page.waitForFunction(()=>!UI.tRotate.open&&currentScreen==='pause');
    await shot('finger-pause');
    await page.evaluate(()=>resumeGame());
    await tap('#tTop [aria-label="Inventar"]');
    await page.waitForFunction(()=>currentScreen==='inventory');await shot('finger-bag');
    await page.evaluate(()=>menuBack());
    assert.ok(await page.evaluate(()=>state==='playing'&&!UI.hud.inert));
    console.log('OK  Drehen unter Eingabe, Pausenmenü und Inventar');
    await page.evaluate(()=>{pauseGame();showScreen('settings');openTouchEditor();});
    await tap('#touchMirror');await shot('finger-mirror-editor');
    await tap('#touchEditBar .btn-primary');
    await page.evaluate(()=>{menuBack();resumeGame();});
    assert.ok(await page.evaluate(()=>mobStickRight()&&state==='playing'&&lsGet(LS_TOUCH).joy.x>.5));
    const pos=await page.locator('#tJoyBase').boundingBox();
    const right={id:4,x:pos.x+pos.width/2,y:pos.y+pos.height/2};
    await touch('touchStart',right);
    await touch('touchMove',{...right,y:right.y-64});
    await page.waitForFunction(()=>touchIn.sprint&&MOB.joyId!==null,null,{timeout:3000});
    await touch('touchEnd');await shot('finger-mirror');
    assert.ok(await page.evaluate(()=>!touchIn.sprint&&MOB.joyId===null&&UI.atlasOpen.getBoundingClientRect().x<90));
    console.log('OK  Spiegeln mit rechtem Stick, Eingabefläche und Minikarte');
    await page.setViewportSize({width:568,height:320});
    await page.evaluate(()=>{
      beginRun(471384,null,'core');loadCb=null;enterPlay();
      if(!build.on)toggleBuild();
      build.mat=0;hudSlow();updateMobileHUD();applyTouchLayout();
    });
    await page.waitForFunction(()=>UI.buildBar.classList.contains('dv'));
    const devices=page.locator('#buildBar.dv .mats'),d=await devices.boundingBox();
    assert.ok(d.y>210&&d.height<65&&d.width<240,'Geräteleiste verdeckt das Sichtfeld');
    await swipe(d.x+d.width-18,d.y+d.height/2,-d.width*.75);
    const remain=await page.evaluate(()=>{
      const mats=UI.buildBar.firstElementChild,offset=mats.scrollLeft;
      inv.mats[B.PLANK]++;hudSlow();
      return offset>10&&mats===UI.buildBar.firstElementChild&&mats.scrollLeft===offset;
    });
    assert.ok(remain,'Materialwechsel setzt die Scrollposition zurück');
    await shot('finger-core');
    console.log('OK  Geräte im Querformat, freies Sichtfeld und stabile Wischposition');
    await page.evaluate(()=>{
      if(build.on)toggleBuild();
      P.x=CR.x+2.5;P.z=CR.z+.5;P.y=surfaceFeet(P.x|0,P.z|0)+.05;
      P.vx=P.vy=P.vz=0;yaw=Math.PI/2;pitch=0;
      inv.mats[B.METAL]=3;CR.hp=CR.max-100;
    });
    await page.waitForFunction(()=>coreLook()&&MOB.hint.kind==='core');
    await shot('finger-terminal');
    await tap('[data-mob=use]');
    await page.waitForFunction(()=>invOpen&&invTab==='core');
    assert.ok(await page.evaluate(()=>inv.mats[B.METAL]===3&&!keys.KeyE));
    await page.evaluate(()=>menuBack());
    await page.waitForFunction(()=>MOB.hint.kind==='core');
    await tap('#prompt');
    await page.waitForFunction(()=>invOpen&&invTab==='core');
    await page.evaluate(()=>menuBack());
    await page.waitForFunction(()=>MOB.hint.kind==='core');
    const terminal=await page.locator('[data-mob=use]').boundingBox();
    await touch('touchStart',{id:7,x:terminal.x+terminal.width/2,y:terminal.y+terminal.height/2});
    await page.waitForFunction(()=>inv.mats[B.METAL]<3,null,{timeout:5000});
    await touch('touchEnd');
    assert.ok(await page.evaluate(()=>!invOpen&&!keys.KeyE&&CR.hp>CR.max-100));
    console.log('OK  Reaktor · Terminal antippen und zum Reparieren halten');
    const session=await page.evaluate(()=>[performance.timeOrigin,worldSeed,PF.rid]);
    await tap('#tTop [aria-label="Pause"]');
    await tap('#btnQuit');await tap('#confirmSave');
    await page.waitForFunction(()=>currentScreen==='main'&&state==='menu'&&!UI.btnContinue.disabled);
    await shot('finger-saved');
    await tap('#btnContinue');
    await page.waitForFunction(()=>state==='playing'&&G.mode==='core');
    assert.deepEqual(await page.evaluate(()=>[performance.timeOrigin,worldSeed,PF.rid]),session);
    console.log('OK  Speichern und mit derselben Runde ohne Neuladen zurück ins Spiel');
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
