/* Biome, Schwellenwerte, LAN-Abbildung und Sammlung. */
window.addEventListener('load',()=>setTimeout(()=>{
  const lines=[],ok=(x,m)=>{if(!x)throw Error(m);};
  const test=(name,fn)=>{
    try{fn();lines.push('OK  '+name);}
    catch(e){lines.push('ERR '+name+' · '+e.message+' · '+e.stack.split('\n')[1]);}
  };
  const data=cosData(),before=localStorage.getItem(LS_COS);
  const foe=v=>makeEnemy('walker',P.x+4,P.y,P.z,false,v);
  try{
    test('Sechs Biom-Varianten, gültige Ressourcen und drei Bits im Protokoll',()=>{
      ok(VARIANTS.length===7&&BOOK_RULES.length===7,'Varianten fehlen');
      for(let i=1;i<VARIANTS.length;i++){
        ok(BIOMES.some(b=>b.variant===i)&&has(RESOURCES,RES_VARIANT[i]),VARIANTS[i].name);
        ok((((i&7)<<5)>>5)===i,'LAN-Breite');
      }
      ok(RES_VARIANT[BIOMES[BIOME.ROCK].variant]==='dust','Kristallstaub');
      ok(RES_VARIANT[BIOMES[BIOME.AUTUMN].variant]==='resin','Harz');
    });
    test('Kristallpanzer absorbiert nur über halbem Leben und spielt einen Bruch ab',()=>{
      const e=foe(5),f=FX.phase;e.hp=e.maxHp=100;
      let bursts=0;FX.phase=d=>{if(d.v===5)bursts++;};
      try{
        damageEnemy(e,40,false,0,0,1);ok(e.hp===70&&crystalShield(e)&&!bursts,'Schutz');
        damageEnemy(e,28,false,0,0,1);ok(e.hp===49&&!crystalShield(e)&&bursts===1,'Bruch');
        damageEnemy(e,10,false,0,0,1);ok(e.hp===39&&bursts===1,'Zweite Phase');
        e.hp=50;ok(mod('enemyDmg',20,e,1)===20,'Grenzwert');
        const plain=foe(0);ok(mod('enemyDmg',20,plain,1)===20,'Basisform verändert');
      }finally{FX.phase=f;}
    });
    test('Goldlaub beschleunigt unter halbem Leben und Frost wirkt weiterhin',()=>{
      const e=foe(6),speed=espeed(e);
      e.hp=e.maxHp*.501;ok(espeed(e)===speed,'zu früh');
      e.hp=e.maxHp*.5;ok(Math.abs(espeed(e)/speed-1.25)<1e-5,'kein Ansturm');
      e.slowT=1;ok(Math.abs(espeed(e)/speed-.5)<1e-5,'Frost ignoriert');
      e.hp=e.maxHp;e.slowT=0;ok(espeed(e)===speed,'Heilung');
    });
    test('Gast erkennt beide Varianten und Lebensphasen, auch knapp über der Hälfte',()=>{
      const ws=NET.ws,old=enemies;let snap;
      try{
        NET.ws={readyState:1,send:s=>{snap=JSON.parse(s);}};
        enemies=[foe(5),foe(6),foe(6),foe(5)];
        for(let i=0;i<4;i++){enemies[i].hp=i<2?50.001:50;enemies[i].maxHp=100;}
        sendSnapshot();enemies=[];clientOnSnap(snap);
        ok(enemies.map(e=>e.v).join()==='5,6,6,5','Varianten');
        ok(enemies.map(enemyWounded).join()==='false,false,true,true','Lebensphasen');
      }finally{NET.ws=ws;enemies=old;}
    });
    test('Arten und Varianten werden pro Spieler geführt, ohne PvP oder Gebäude zu zählen',()=>{
      Object.assign(COS,cosClean({stats:{}}));
      fire('pvpMyKill',{ty:'runner',v:6});fire('myKill',{ty:'nest',v:5});
      ok(Object.keys(COS.book).length===0&&COS.stats.variants===0,'falscher Eintrag');
      const helm=HELM_STYLES.find(h=>h.id==='grove');
      for(let v=1;v<=5;v++)fire('myKill',{ty:'runner',v});
      fire('myKill',{ty:'runner',v:1});
      ok(!cosHelmOpen(helm)&&COS.book.runner===6,'Doppelt gezählt');
      fire('myKill',{ty:'boss',v:6,h:1});
      ok(cosHelmOpen(helm)&&COS.stats.heads===1&&COS.book.boss===1,'Waldkrone fehlt');
      COS.helm='grove';cosSave();
      ok(lsGet(LS_COS).book.runner===6,'Speicherung');
      const copy=cosClean(JSON.parse(profExportText()).cosmetics);
      ok(copy.helm==='grove'&&copy.book.runner===6,'Export');
      ok(cosClean({helm:'grove',stats:{variants:99999}}).helm==='std','ungültige Maske');
      ok(cosClean({helm:'std',stats:{kills:20}}).stats.variants===0,'altes Profil');
    });
    test('Drehbare Vorschau für 13 Arten in 7 Formen, ohne Eingriff in die Welt',()=>{
      const old=[nextEnemyId,enemies.length,inv.cur,COS.helm,COS.wskin,PR.lvl].join();
      UI.btnSkins.click();UI.skinCreatures.click();
      ok(BOOK_TYPES.length===13&&STUDIO.book&&UI.bookType.length===13,'Auswahl');
      const buttons=[...UI.bookVariants.children];
      ok(buttons.length===VARIANTS.length&&new Set(buttons.map(b=>b.querySelector('.pixel-icon').style.backgroundPosition)).size===buttons.length,'Biom-Symbole');
      const key=k=>document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:k,bubbles:true,cancelable:true}));
      buttons[0].focus();key('ArrowLeft');
      ok(BOOK.variant===6&&document.activeElement===buttons[6]&&buttons[6].getAttribute('aria-pressed')==='true','zur letzten Form');
      key('ArrowRight');ok(BOOK.variant===0&&document.activeElement===buttons[0],'zur ersten Form');
      key('End');key('Home');ok(BOOK.variant===0&&document.activeElement===buttons[0],'Anfang und Ende');
      for(const type of BOOK_TYPES)for(let v=0;v<VARIANTS.length;v++){
        BOOK.type=type;BOOK.variant=v;bookRender();
        batOpaque.n=batGlow.n=0;bookModel(1.35);
        ok(batOpaque.n>0&&UI.bookInfo.textContent.length>10&&UI.skinTitle.textContent.includes(ENEMY[type].name),type);
        for(const b of [batOpaque,batGlow])ok(b.a.subarray(0,b.n).every(Number.isFinite),type+' ungültige Koordinaten');
      }
      BOOK.type='walker';UI.bookVariants.children[5].click();renderStudio();
      const n=batOpaque.n;UI.bookPhase.click();renderStudio();
      ok(batOpaque.n<n&&BOOK.wounded&&!STUDIO.dirty&&gl.getError()===gl.NO_ERROR,'Modellwechsel');
      UI.bookNext.click();ok(BOOK.type==='runner','vor');UI.bookPrev.click();ok(BOOK.type==='walker','zurück');
      UI.skinHelms.click();ok(!STUDIO.book&&UI.bookPanel.classList.contains('hidden'),'Rückweg');
      ok(old===[nextEnemyId,enemies.length,inv.cur,COS.helm,COS.wskin,PR.lvl].join(),'Spiel verändert');
    });
  }finally{
    Object.assign(COS,data);
    if(before===null)localStorage.removeItem(LS_COS);else localStorage.setItem(LS_COS,before);
    $('__out').textContent=lines.join('\n')+'\nJS-FEHLER:\n'+__err.join('\n');
  }
},600));
