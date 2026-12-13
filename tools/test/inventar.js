/* Inventar mit allen Expedition-Reitern. Auch schmal prüfen, z. B.
   tools/test/run.sh inventar.js dump x 40000 640,360 */
window.addEventListener('load',()=>setTimeout(()=>{
  const log=[],out=document.getElementById('__out');
  const ok=(value,why)=>{if(!value)throw new Error(why);};
  const test=(name,fn)=>{try{fn();log.push('OK  '+name);}catch(e){log.push('ERR '+name+' · '+e.message+' '+e.stack.split('\n')[1]);}};
  const q=selector=>document.querySelector('#inv '+selector);
  const click=selector=>{const b=q(selector);ok(b&&!b.disabled,'nicht bedienbar '+selector);b.click();};
  const keys=code=>q('.inv-active').dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true,cancelable:true}));
  const weapon=id=>q('[data-weapon="'+id+'"]');
  const checkLayout=()=>{
    const tab=q('.inv-active'),rail=q('.inv-tabs').getBoundingClientRect(),r=tab.getBoundingClientRect();
    ok(q('.inv-body').getAttribute('aria-labelledby')===tab.id,'falsches Panel '+invTab);
    ok(r.left>=rail.left-1&&r.right<=rail.right+1,'Reiter abgeschnitten '+invTab);
    const close=q('.inv-close').getBoundingClientRect();
    ok(close.right<=innerWidth&&close.top>=0&&close.height>=40,'Schliessen nicht erreichbar');
    for(const sel of ['.inv-head','.inv-body']){
      const e=q(sel);
      ok(e.clientWidth>=240&&e.scrollWidth<=e.clientWidth+1,'Breite '+invTab+' '+sel);
    }
    ok(q('.inv-body').clientHeight>=140,'Inhalt zu klein');
    for(const b of _invBody.querySelectorAll('button:enabled')){
      const r=b.getBoundingClientRect();
      if(r.width)ok(r.left>=0&&r.right<=innerWidth&&r.height>=40,'Knopf '+b.textContent+' '+r.width+' × '+r.height);
    }
  };
  test('Expedition mit acht Reitern',()=>{
    beginRun(349,null,'expedition');meshSome(5000,P.x,P.z);loadCb=null;enterPlay();
    SET.touchMode='on';syncTouchUI();giveGlider();giveDrone();PR.pts=12;PR.shards=700;
    for(const id of WEAPON_ORDER)inv.weapons[id]=newWeapon(id,2,'mag',2);
    inv.cur='rifle';
    openInventory('weapons',true);
    ok(invOpen&&state==='paused','öffnet nicht');
    ok(q('.inv-tabs').children.length===8,'Tabs fehlen');
    for(const [id] of INV_TABS.filter(t=>_invTabOk(t[0]))){setInvTab(id);checkLayout();}
    ok(invTab==='shop','Automat fehlt');
  });
  test('Pfeiltasten, erster und letzter Reiter',()=>{
    keys('ArrowRight');ok(invTab==='weapons','kein Umlauf nach rechts');
    keys('ArrowLeft');ok(invTab==='shop','kein Umlauf nach links');
    keys('Home');ok(invTab==='weapons','kein Sprung zum Anfang');
    keys('End');ok(invTab==='shop'&&document.activeElement===q('.inv-active'),'Fokus am Ende');
    const next=q('.inv-arrow:last-child');
    if(next.offsetWidth){click('.inv-arrow:first-child');ok(!next.disabled,'Pfeile nicht aktualisiert');}
    keys('Home');checkLayout();
  });
  test('Vergleich und Vorschau kosten nichts',()=>{
    const before=JSON.stringify(inv.weapons),sh=PR.shards;
    click('[data-action=compare]');
    ok(!weapon('rifle').querySelector('.inv-stat em'),'Vergleich mit sich selbst');
    ok(weapon('pistol').querySelector('.inv-stat em'),'Vergleich fehlt');
    click('[data-action=upgrade]');
    const w=inv.weapons.rifle,expected=Math.round(wstat({...w,lvl:w.lvl+1}).dmg)-Math.round(wstat(w).dmg);
    ok(weapon('rifle').querySelector('.inv-stat em').textContent==='+'+expected,'abweichende Vorschau');
    ok(!/NaN|Infinity/.test(_invBody.textContent),'keine endlosen Zahlen anzeigen');
    ok(PR.shards===sh&&JSON.stringify(inv.weapons)===before,'Vorschau hat Gegenstände verändert');
  });
  test('Verbessern, Fokus und Scrollposition',()=>{
    const w=inv.weapons.rifle,c=upgradeCost(w),sh=PR.shards,level=w.lvl;
    const btn=q('[data-action=upgrade-rifle]');btn.focus();
    const y=_invBody.scrollTop;btn.click();
    ok(w.lvl===level+1&&PR.shards===sh-c,'Preis oder Stufe falsch');
    ok(Math.abs(_invBody.scrollTop-y)<2&&document.activeElement===q('[data-action=upgrade-rifle]'),'Fokus oder Position verloren');
    _invBody.scrollTop=10000;
    click('#invTab-bag');ok(_invBody.scrollTop===0,'falsche Scrollposition im nächsten Reiter');
  });
  test('Rucksack, Fähigkeiten und Geräte',()=>{
    P.hp=40;PR.med=1;PR.useCd=0;renderInventory();
    click('.inv-bag .inv-btn.inv-pri');ok(P.hp===90&&PR.med===0,'Medikit nicht verbraucht');
    const n=PR.pts;
    click('.inv-pts');click('[data-action=perk-vital]');
    ok(PR.pts===n-1&&perk('vital')===1,'Fähigkeit nicht vergeben');
    click('#invTab-gear');ok(q('.gear-row'),'Geräte fehlen');
    click('#invTab-drone');click('.dr-btn');ok(droneTotal()===1,'Drohne unverändert');
  });
  test('Automat schützt volle Bestände',()=>{
    const s=PR.shards;PR.med=medMax();setInvTab('shop');
    ok(q('[data-action=buy-med]').disabled,'Medikit trotz vollem Rucksack');
    PR.med=0;renderInventory();click('[data-action=buy-med]');
    ok(PR.med===1&&PR.shards===s-priceOf(SHOP.find(i=>i.k==='med')),'Kauf abweichend');
    for(const w of Object.values(inv.weapons))w.res=wstat(w).resMax;
    const old=PR.shards;renderInventory();click('[data-action=buy-ammo]');
    ok(PR.shards===old&&invTab==='weapons','Splitter ohne Wirkung abgezogen');
  });
  test('Schliessen und nur vorhandene Reiter zulassen',()=>{
    click('.inv-close');ok(state==='playing'&&!invOpen,'Schliessen fehlgeschlagen');
    openInventory('shop',false);ok(invTab==='weapons'&&!q('#invTab-shop'),'Shop ausserhalb des Automaten');
    closeInventory();
    for(const [mode,tab] of [['core','core'],['hardcore','relics']]){
      beginRun(349,null,mode);meshSome(5000,P.x,P.z);loadCb=null;enterPlay();
      openInventory(tab);setInvTab(tab);checkLayout();ok(invTab===tab,'fehlt '+tab);closeInventory();
    }
  });
  out.textContent=log.join('\n')+'\nJS-FEHLER:\n'+__err.join('\n');
},800));
