/* Feldkarte und Echo-Route – gegen echte Welten, Eingabeereignisse und Speicherstände. */
window.addEventListener('load',()=>setTimeout(()=>{
  const out=[],ok=(c,m)=>{if(!c)throw new Error(m);};
  const T=(name,f)=>{try{f();out.push('OK  '+name);}catch(e){out.push('ERR '+name+' '+e.stack);}};
  const boot=(seed,mode,save)=>{
    NET.mode='solo';NET.id=1;beginRun(seed,save,mode);loadCb=null;enterPlay();
  };
  const key=(code,el=window)=>el.dispatchEvent(new KeyboardEvent('keydown',{code,cancelable:true,bubbles:true}));
  const scan=(i,seconds)=>{
    const q=ATLAS.sites[i];P.x=q.x;P.z=q.z;P.y=q.y;
    for(let n=0;n<seconds*60;n++)fire('update',1/60);
  };
  T('Drei verschiedene, freie Standorte je Insel',()=>{
    for(const seed of [0,1,39,1977,7777,54321,1234567,2147483647]){
      boot(seed,'waves');
      ok(ATLAS.sites.length===3&&new Set(ATLAS.sites.map(q=>q.bio)).size===3,'Biomwahl '+seed);
      for(const q of ATLAS.sites){
        ok(Number.isFinite(q.y)&&q.y>SEA&&!overlaps(q.x,q.y,q.z,.3,1.8),'Standort blockiert '+seed);
        ok(getB(q.x|0,q.y-1,q.z|0)!==B.LAVA,'Standort in Lava');
      }
      const kit=loot.find(q=>q.starter);
      ok(kit&&(kit.x-P.x)*-Math.sin(yaw)+(kit.z-P.z)*-Math.cos(yaw)>3,'Ausrüstung liegt hinter Spieler');
    }
  });
  T('Tastatur, Volle Karte, Markierung, Menüpfad und Eingabesperre',()=>{
    boot(7777,'expedition');key('KeyW');key('KeyM');
    ok(currentScreen==='atlas'&&state==='paused'&&!keys.KeyW,'öffnet oder pausiert nicht');
    key('ArrowRight',UI.atlasMap);key('Enter',UI.atlasMap);
    ok(ATLAS.pin.x>P.x&&markers.has('atlas'),'Tastatur-Markierung');
    UI.atlasClear.click();ok(!ATLAS.pin&&!markers.has('atlas'),'Löschen');
    const rect=UI.atlasMap.getBoundingClientRect();
    UI.atlasMap.dispatchEvent(new MouseEvent('click',{clientX:rect.x+rect.width*.05,clientY:rect.y+rect.height*.95}));
    ok(Math.abs(ATLAS.pin.x-WX*.05)<2&&Math.abs(ATLAS.pin.z-WZ*.95)<2,'Klick umgerechnet');
    UI.atlasHome.click();ok(ATLAS.pin.x===EXP.camp.x,'Lager');
    key('KeyM');ok(state==='playing','M beendet Karte');
    pauseGame();UI.btnAtlas.click();key('Escape');
    ok(state==='paused'&&currentScreen==='pause','falsche Rückkehr aus Pause');
    menuBack();UI.atlasOpen.click();ok(currentScreen==='atlas','Minikarte');
    UI.atlasRoute.querySelector('button').click();key('Escape');
    ok(state==='playing'&&ATLAS.pin.x===ATLAS.sites[0].x,'Echo nicht gewählt');
  });
  T('Scan abbrechen, fertigstellen, kein Doppelbonus',()=>{
    const sh=PR.shards;
    scan(0,2);ok(ATLAS.scan>1&&ATLAS.bits===0,'zu früh');
    P.x+=6;fire('update',.1);ok(ATLAS.scan===0,'nicht abgebrochen');
    scan(0,3);ok(ATLAS.bits===1&&PR.shards===sh+10&&ATLAS.pin,'Prämie fehlt');
    scan(0,4);ok(PR.shards===sh+10,'Doppelbonus');
  });
  T('Fortsetzen, Auto-Navigation, Skin dauerhaft freigeschaltet',()=>{
    const d=JSON.parse(JSON.stringify(snapshotGame())),sites=JSON.stringify(ATLAS.sites),pin=JSON.stringify(ATLAS.pin);
    boot(233,'core');ok(!echoActive()&&!ATLAS.pin,'Moduswechsel');
    boot(d.seed,d.mode,d);
    ok(ATLAS.bits===1&&JSON.stringify(ATLAS.sites)===sites&&JSON.stringify(ATLAS.pin)===pin,'Fortsetzen');
    scan(1,3);scan(2,3);
    ok(ATLAS.bits===7&&!ATLAS.pin,'Routenabschluss');
    const skin=WEAPON_SKINS.find(s=>s.id==='aurora');
    ok(cosSkinOpen(skin),'Skin fehlt');COS.stats.routes=0;cosLoad();ok(cosSkinOpen(skin),'Skin nicht gespeichert');
    scan(2,4);ok(COS.stats.routes===1,'doppelt gezählt');
  });
  T('Keine Echo-Boni in Hardcore, Tageslauf oder Arena',()=>{
    boot(7777,'hardcore');ok(!echoActive(),'Hardcore');
    startDaily();loadCb=null;enterPlay();ok(!echoActive(),'Tageslauf');
    boot(7777,'vs');key('KeyM');ok(!echoActive()&&currentScreen===null,'PvP');
  });
  T('Echo-Töne folgen dem Scan, Abbruch hinterlässt keine Töne oder Wiederholungen',()=>{
    boot(7777,'waves');
    const calls=[],orig=sfx;
    try{
      window.sfx=(name,...args)=>{if(name.startsWith('echo'))calls.push(name);orig(name,...args);};
      scan(1,1);P.x+=9;fire('update',1/60);
      ok(calls.join(',')==='echoFirst','Beim Abbruch '+calls);
      calls.length=0;
      scan(1,4);scan(2,4);scan(0,4);
      ok(calls.join(',')==='echoFirst,echoSecond,echoFound,echoFirst,echoSecond,echoFound,echoFirst,echoSecond,echoRoute',calls);
    }finally{window.sfx=orig;}
  });
  T('Gestörte Karte und ungültige Altstände',()=>{
    boot(7777,'waves');atlasPin(4,8);
    G.waveState='combat';G.event=Object.keys(EVENTS).find(k=>EVENTS[k].noMap);
    openAtlas();atlasMarker();ok(UI.atlasHome.disabled&&!markers.has('atlas'),'Sandsturm');
    closeAtlas();G.event='';atlasClear();
    fire('restore',{atlas:{pin:[false,99]}},false);ok(!ATLAS.pin,'Pin mit falschem Typ');
    fire('restore',{atlas:{pin:[12,77],bits:7}},true);ok(!ATLAS.pin&&!ATLAS.bits,'alter Generator');
  });
  $('__out').textContent=out.join('\n')+'\nJS-FEHLER:\n'+__err.join('\n');
},300));
