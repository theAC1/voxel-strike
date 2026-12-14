/* Profil, Klassen, Freischaltungen (Issue #12): Abnahme samt Netz, Export und Import.
   Aufruf: tools/test/run.sh profil.js dump x 40000 · Das Skript räumt sein Profil, seine Spielstände und Bestwerte am Ende wieder weg. */
window.isPointerLocked=()=>true;
window.addEventListener('load',()=>setTimeout(()=>{
  const o=document.getElementById('__out'),L=[];
  const log=(...a)=>L.push(a.join(' '));
  const step=(n,dt)=>{for(let i=0;i<n;i++){time+=dt||.033;simUpdate(dt||.033);}};
  const wait=s=>step(Math.ceil(s/.033));
  const T=(name,fn)=>{try{const r=fn();log('OK  '+name+(r!==undefined?' -> '+r:''));}catch(e){log('ERR '+name+': '+e.message+' | '+String(e.stack).split('\n').slice(1,3).join(' < '));}};
  const ok=(c,msg)=>{if(!c)throw new Error('erwartet: '+msg);};
  const eq=(a,b,msg)=>{if(a!==b)throw new Error((msg||'Wert')+': erwartet '+JSON.stringify(b)+', ist '+JSON.stringify(a));};
  const near=(a,b,tol,msg)=>{if(!(Math.abs(a-b)<=tol))throw new Error((msg||'Wert')+': erwartet '+b+' ±'+tol+', ist '+a);};
  const keep={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);keep[k]=localStorage.getItem(k);}
  let out=[];const fake={readyState:1,send:s=>out.push(JSON.parse(s)),close(){}};
  const evs=(k,from)=>out.slice(from||0).filter(m=>m.t==='e'&&m.k===k).map(m=>m.d);
  const req=(from,k,d)=>onNetMessage({t:'q',from,k,d});
  const gp=(id,x,y,z,fl)=>onNetMessage({t:'p',from:id,d:[x,y,z,0,0,'rifle',fl||0,100,0,0,1]});
  const hud=()=>{render();updateHUD(.3);updateHUD(.3);};
  /* ebene Prüffläche hoch über der Welt */
  const AY=52,CX=WX>>1,CZ=WZ>>1;
  const place=()=>{P.x=CX+.5;P.z=CZ+.5;P.y=AY+1;P.vx=P.vy=P.vz=0;P.dashT=0;P.dashCd=0;P.dead=false;yaw=0;pitch=0;kick=0;kickYaw=0;P.burnT=P.poisonT=P.slowT=0;step(2);};
  const arena=()=>{
    for(let x=CX-16;x<=CX+16;x++)for(let z=CZ-16;z<=CZ+16;z++){gset(x,AY,z,B.BRICK);for(let y=AY+1;y<WY;y++)gset(x,y,z,0);}
    enemies=[];loot=[];projs=[];fires=[];G.interT=1e6;G.waveState='inter';G.queue=[];
    place();
  };
  const foe=(dx,dz,hp)=>{const e=makeEnemy('walker',P.x+dx,AY+1,P.z+dz,false,0);e.speed=0;e.dmg=0;e.cd=99;e.t2=e.t3=e.t4=99;e.hp=e.maxHp=hp||1e6;enemies.push(e);return e;};
  const solo=()=>{NET.mode='solo';NET.id=1;NET.ws=null;NET.players.clear();NET.ready=false;};
  const pick=c=>{PF.next=c||null;PF.nextT=performance.now();};
  const run=(c,mode)=>{solo();pick(c);startSolo(mode);meshSome(600,P.x,P.z);loadCb=null;enterPlay();arena();};
  const own=(...ids)=>{for(const id of ids){ok(has(UNLOCK_BY,id),'Freischaltung '+id);PROF.un[id]=1;}};
  const fresh=m=>{profReset();PROF.marks=PROF.total=m||0;};
  const canon=v=>JSON.stringify(v,(k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.keys(x).sort().reduce((r,q)=>{r[q]=x[q];return r;},{}):x);
  const waves=(a,b)=>{for(let n=a;n<=b;n++){G.waveHit=true;onWaveClear({n});}};      /* mit Treffer: der Erfolg «Makellos» bleibt aus dem Spiel */
  const classes=()=>own('cls_sniper','cls_medic','cls_storm');
  const kit=()=>JSON.stringify([Object.keys(inv.weapons).sort(),inv.cur,inv.throw,BUILD_LIST.map(b=>inv.mats[b]),PR.med,PR.cell,P.armor,P.hp,maxHp(),maxArmor()]);
  const key=()=>KEYDOWN[CLS.key]({});
  const FOUR=CLASS_ORDER.filter(c=>CLASSES[c].abil);
  let starts=0,kit0='';on('start',()=>starts++);

  /* ================= Tabellen ================= */
  T('tabellen: vier klassen plus rekrut, preise, erfolge',()=>{
    eq(CLASS_ORDER.join(),'rekrut,pionier,sniper,medic,storm');eq(FOUR.length,4);eq(LS.prof,'voxelstrike.profile');
    ok(CLASSES.rekrut.free&&!CLASSES.rekrut.abil&&CLASSES.pionier.free&&!CLASSES.sniper.free&&!CLASSES.medic.free&&!CLASSES.storm.free,'frei sind Rekrut und Pionier');
    eq(FOUR.map(c=>CLASSES[c].abil.cd).join(),'45,60,60,50');
    const cost=k=>UNLOCKS.filter(u=>u.kind===k).map(u=>u.cost).join();
    eq(cost('class'),'40,40,40');eq(cost('rank'),'60,120,60,120,60,120,60,120');eq(cost('kit'),'30');eq(cost('shop'),'50');eq(cost('relics'),'40,40');eq(cost('color'),'15,15,15,15,15,15,15,15');
    eq(RELIC_PACKS.map(p=>Object.keys(p.relics).length).join(),'6,6');
    ok(ACHIEVEMENTS.length>=30,'mindestens 30 Erfolge');eq(new Set(ACHIEVEMENTS.map(a=>a.id)).size,ACHIEVEMENTS.length,'Kennungen eindeutig');
    for(const a of ACHIEVEMENTS)ok(a.goal>0&&a.marks>=5&&a.marks<=25&&a.name&&a.desc,'Erfolg '+a.id);
    eq(MARK_SRC.map(s=>s[2]).join(),'2,10,6,8');eq(MARK_HARD,1.5);eq(CLS.key,'KeyZ');
    return UNLOCKS.length+' Freischaltungen, '+ACHIEVEMENTS.length+' Erfolge';
  });

  /* ================= Rekrut ================= */
  T('rekrut: start und regeln wie ohne das modul',()=>{
    fresh();
    ok(Array.isArray(HOOKS.startKit)&&HOOKS.startKit.length===1,'ein Hörer an startKit');
    const h=HOOKS.startKit;HOOKS.startKit=[];run(null);kit0=kit();HOOKS.startKit=h;
    run(null);eq(PR.cls,'rekrut');eq(kit(),kit0,'Ausrüstung');
    eq(Object.keys(inv.weapons).sort().join(),'pick,pistol');eq(JSON.stringify(inv.throw),'{"frag":2,"molotov":1,"frost":0}');eq(inv.mats[B.PLANK],24);eq(inv.mats[B.TURRET],0);
    const col=TEAM_COLS[0],e=foe(0,-6);
    eq(mod('mineSpeed',1),1);eq(mod('dashUse',2.2),2.2);eq(mod('viewBob',.03),.03);eq(mod('reviveT',3,NET.id),3);eq(mod('headMul',2),2);
    eq(mod('price',100,'turret'),100);eq(mod('price',100,{k:'dev_x',dev:true}),100);eq(mod('enemyDmg',10,e,1),10);eq(mod('playerCol',col,{id:1}),col);eq(mod('moveSpeed',5),5);
    const n=out.length,cd=PR.ablCd;key();eq(PR.ablCd,cd,'Taste ohne Wirkung');eq(PROF.cnt.abils||0,0);
    tryDash(1,0);const d1=P.dashCd;near(d1,dashCdMax(),.001,'Dash');wait(.5);ok(P.dashCd>0,'keine zweite Ladung');
    hud();ok($('abClass').classList.contains('hidden'),'kein Feld für die Sonderfähigkeit');eq(UI.abDash.children[1].textContent,'Dash');
    setScoreboard(true);renderScoreboard();ok(!UI.scoreboard.textContent.includes('Klasse'),'Punktetafel ohne Spalte Klasse');setScoreboard(false);
    /* auch mit allem, was es zu kaufen gibt, startet der Rekrut gleich */
    for(const u of UNLOCKS)PROF.un[u.id]=1;
    run(null);eq(kit(),kit0,'Ausrüstung mit allen Freischaltungen');
    return 'kit='+kit0;
  });

  /* ================= Grundsatz ================= */
  T('grundsatz: keine freischaltung erhöht schaden oder leben',()=>{
    /* Messwerte einer frischen Runde je Klasse: Leben, Schild-Obergrenze, alle Rechenwerte für ausgeteilten und erlittenen Schaden */
    const probe=()=>{
      const r=[];
      for(const c of CLASS_ORDER){
        run(c);eq(PR.cls,c);
        const e=foe(0,-6,1000);e.hp=100;                                /* unter einem Viertel: auch «Gnadenstoss» müsste sich zeigen */
        const v=[maxHp(),P.hp,maxArmor(),mod('dmgOut',100),mod('hitDmg',100,e,{head:false,inst:inv.weapons[inv.cur],blocked:false}),mod('headMul',2,inv.weapons[inv.cur]),
          mod('boomMul',1),mod('enemyDmg',100,e,NET.id),mod('dmgIn',100,false),mod('regenCap',60),mod('medHeal',50)];
        for(const id of WEAPON_ORDER)v.push(wstat(newWeapon(id,0)).dmg);
        const h0=e.hp;damageEnemy(e,40,false,0,-1,NET.id);v.push(h0-e.hp);
        r.push(v.map(x=>Math.round(x*1000)/1000).join(','));
      }
      return r.join(' | ');
    };
    fresh();classes();
    const base=probe(),bad=[];
    for(const u of UNLOCKS){                                             /* jede Freischaltung einzeln, samt ihrer Voraussetzungen */
      fresh();classes();
      for(let q=u;q;q=q.need?UNLOCK_BY[q.need]:null)own(q.id);
      if(u.kind==='color')PROF.col=u.col;
      if(probe()!==base)bad.push(u.id);
    }
    fresh();for(const u of UNLOCKS)own(u.id);                           /* und alle zusammen, im Hardcore mit beiden Relikt-Paketen im Pool */
    if(probe()!==base)bad.push('alle zusammen');
    eq(bad.join(),'','Freischaltungen mit Wirkung auf Schaden oder Leben');
    return UNLOCKS.length+' Freischaltungen einzeln und gemeinsam geprüft, je '+CLASS_ORDER.length+' Klassen · Messwerte Rekrut: '+base.split(' | ')[0];
  });

  /* ================= Profil: Speicher, Export, Import ================= */
  T('profil: speichern, neu laden, kaufen',()=>{
    fresh(100);
    ok(!profBuy('rank3_pionier'),'Rang 3 vor Rang 2');ok(!profBuy('rank2_sniper'),'Rang ohne Klasse');ok(!profBuy('gibtsnicht'),'unbekannt');
    ok(profBuy('cls_sniper')&&profBuy('rank2_pionier'),'Kauf');eq(PROF.marks,0);ok(!profBuy('col_eis'),'ohne Marken');
    cntAdd('kills',7);profSave();
    const raw=localStorage.getItem(LS.prof);ok(raw&&JSON.parse(raw).un.cls_sniper===1,'steht im Browser-Speicher');
    profSet(null);eq(profOwns('cls_sniper'),false);
    profLoad();ok(profOwns('cls_sniper')&&profOwns('rank2_pionier')&&PROF.cnt.kills===7&&PROF.marks===0,'nach dem Laden wieder da');eq(classRankOf('pionier'),2);eq(classRankOf('sniper'),1);
    return 'gespeichert '+raw.length+' Zeichen';
  });
  T('profil: export und import, kaputte dateien',()=>{
    fresh(77);own('cls_medic','rank2_medic','col_kobalt','pack1');PROF.col=5;PROF.cls='medic';PROF.cnt.wave=9;PROF.ach.wave5=123;PROF.total=200;profSave();
    const txt=profExportText(),was=canon(PROF);
    ok(JSON.parse(txt).kind==='profil','Kopf der Datei');
    profReset();eq(localStorage.getItem(LS.prof),null);eq(PROF.marks,0);
    ok(profImportText(txt),'Import');eq(canon(PROF),was,'Profil nach dem Import');ok(localStorage.getItem(LS.prof),'gleich gespeichert');
    const r=[];
    for(const bad of ['','{','null','[]','42','"x"','{"profile":null}','{"profile":{"v":2,"marks":5}}','{"profile":{"v":1,"marks":"viel"}}','{"profile":{"v":1}}','{"v":1,"marks":null}'])
      r.push(profImportText(bad)?'ANGENOMMEN '+bad:'');
    eq(r.join(''),'','kaputte Dateien abgelehnt');eq(canon(PROF),was,'Profil bleibt nach kaputten Dateien');
    /* gültige Hülle, unsinniger Inhalt: wird zurechtgestutzt */
    ok(profImportText(JSON.stringify({profile:{v:1,marks:1e12,total:-5,cls:'storm',col:3,un:{rank3_sniper:1,rank2_pionier:1,quatsch:1,__proto__:1},cnt:{kills:-9,wave:'x',fremd:5,score:1e300},ach:{wave5:1,fremd:1},paid:[['<script>',1],['abc123',2,3,4,5],7]}})),'Import mit Unsinn');
    eq(PROF.marks,999999);eq(PROF.cls,'rekrut','gesperrte Klasse');eq(PROF.col,-1,'nicht gekaufte Farbe');eq(Object.keys(PROF.un).join(),'rank2_pionier','nur bekannte Freischaltungen mit Voraussetzung');
    eq(JSON.stringify(PROF.cnt),'{"kills":0,"score":1000000000}');eq(Object.keys(PROF.ach).join(),'wave5');eq(JSON.stringify(PROF.paid),'[["abc123",2,3,4,5]]');
    return 'Datei '+txt.length+' Zeichen';
  });
  T('spielstand-datei: schalter «profil mitnehmen»',()=>{
    const box=$('profCarry');ok(box&&box.type==='checkbox'&&$('profCarryRow').parentNode===UI.saveList.parentNode,'Schalter im Bildschirm Spielstände');
    fresh(12);own('shop');profSave();const mine=JSON.stringify(PROF);
    const d={v:2,x:1};
    box.checked=false;box.dispatchEvent(new Event('change'));fire('export',d);eq(d.profile,undefined,'ohne Schalter kein Profil in der Datei');
    box.checked=true;box.dispatchEvent(new Event('change'));fire('export',d);eq(JSON.stringify(d.profile),mine,'mit Schalter liegt es in der Datei');
    const file=JSON.parse(JSON.stringify(d));
    fresh(0);box.checked=false;box.dispatchEvent(new Event('change'));
    const a=JSON.parse(JSON.stringify(file));fire('import',a);eq(a.profile,undefined,'Profil kommt nie in den Speicherplatz');eq(PROF.marks,0,'ohne Schalter bleibt das eigene Profil');
    box.checked=true;box.dispatchEvent(new Event('change'));
    const b=JSON.parse(JSON.stringify(file));fire('import',b);eq(b.profile,undefined);eq(JSON.stringify(PROF),mine,'mit Schalter übernommen');
    const c={v:2,profile:{v:9}};fire('import',c);eq(JSON.stringify(PROF),mine,'beschädigtes Profil in der Datei: eigenes bleibt');
    box.checked=false;box.dispatchEvent(new Event('change'));
    return 'export und import über die Ereignisse der Spielstand-Dateien';
  });

  /* ================= Klassenwahl ================= */
  T('klassenwahl: zweiter schritt nach dem modus, letzte klasse vorgewählt',()=>{
    fresh();solo();const s0=starts;
    openModeScreen('solo');
    const card=[...document.querySelectorAll('.modeCard')].find(b=>!b.disabled);card.click();
    const scr=document.querySelector('[data-screen=class]');
    ok(scr&&!scr.classList.contains('hidden'),'Bildschirm Klasse wählen');eq(starts,s0,'noch kein Lauf');eq(PF.sel,'rekrut','ohne Vorgeschichte: Rekrut');
    let cards=[...scr.querySelectorAll('.cls-card')];eq(cards.length,5);
    eq(cards.map(c=>c.classList.contains('cls-locked')?1:0).join(''),'00111','gesperrt: Scharfschütze, Sanitäter, Sturmsoldat');
    ok($('clsCols').classList.contains('hidden'),'Einzelspieler ohne Farbwahl');
    cards[2].click();eq(PF.sel,'rekrut','gesperrte Klasse nicht wählbar');
    ok(cards[2].querySelector('button').disabled,'ohne Marken kein Kauf');
    PROF.marks=45;renderClassScreen();cards=[...scr.querySelectorAll('.cls-card')];cards[2].querySelector('button').click();
    ok(profOwns('cls_sniper')&&PROF.marks===5,'Klasse im Wahlbildschirm freigeschaltet');
    cards=[...scr.querySelectorAll('.cls-card')];cards[1].click();eq(PF.sel,'pionier');
    ok(/Pionier/.test($('clsGo').textContent),'Knopf nennt die Klasse: '+$('clsGo').textContent);
    $('clsGo').click();eq(starts,s0+1,'Lauf beginnt');eq(PR.cls,'pionier');eq(PROF.cls,'pionier');eq(G.mode,'waves');
    loadCb=null;enterPlay();
    openClassScreen('solo','hardcore');eq(PF.sel,'pionier','letzte Klasse vorgewählt');showScreen(null);
    /* Host: gleicher Schritt, dazu die Farbe · Gast: wählt vor dem Beitritt */
    const real=netConnect;let nc=[];netConnect=(addr,role)=>{nc.push(role);};
    try{
      solo();openModeScreen('host');[...document.querySelectorAll('.modeCard')].find(b=>!b.disabled).click();
      ok(!scr.classList.contains('hidden')&&!$('clsCols').classList.contains('hidden'),'Host: Klassenwahl mit Farbe');eq(nc.length,0);
      scr.querySelectorAll('.cls-card')[2].click();$('clsGo').click();eq(nc.join(),'host');eq(PF.next,'sniper');
      nc=[];showScreen('multi');UI.btnJoin.click();
      ok(!scr.classList.contains('hidden'),'Gast: erst die Klasse');eq(nc.length,0,'noch nicht verbunden');eq(PF.sel,'sniper');
      $('clsGo').click();eq(nc.join(),'join','Beitritt nach der Wahl');eq(PF.next,'sniper');
    }finally{netConnect=real;PF.next=null;}
    return 'Karten '+cards.length+', Start als '+CLASSES[PR.cls].name;
  });

  /* ================= Startausrüstung ================= */
  T('startausrüstung je klasse, startpaket «vorrat», nicht für geladene stände',()=>{
    fresh();classes();const r=[],base=JSON.parse(kit0);
    run('pionier');eq(inv.mats[B.TURRET],1,'1 Geschütz');ok(inv.mats[B.PLANK]===44&&inv.mats[B.BRICK]===22&&inv.mats[B.METAL]===4,'1 Baupaket');eq(PR.med,base[4]);r.push('Pionier: Geschütz + Baupaket');
    run('sniper');ok(inv.weapons.sniper&&inv.cur==='sniper'&&inv.weapons.pistol&&inv.weapons.pick,'Präzisionsgewehr in der Hand');r.push('Scharfschütze: '+WEAPONS.sniper.name);
    run('medic');eq(PR.med,base[4]+2,'2 Medikits mehr');r.push('Sanitäter: '+PR.med+' Medikits');
    run('storm');ok(inv.weapons.shotgun&&inv.cur==='shotgun','Schrotflinte');eq(P.armor,50,'50 Schild');eq(maxHp(),base[8]);r.push('Sturmsoldat: Schrotflinte, Schild '+P.armor);
    own('vorrat');
    run('storm');eq(PR.med,base[4]+1,'Vorrat: 1 Medikit');eq(inv.throw.frag,3,'Vorrat: 1 Splittergranate');
    run('medic');eq(PR.med,base[4]+3);
    run(null);eq(kit(),kit0,'Rekrut bleibt wie bisher');
    /* gesperrte Klasse fällt auf Rekrut zurück */
    fresh();run('storm');eq(PR.cls,'rekrut','gesperrte Klasse');eq(kit(),kit0);
    /* Spielstand: Klasse reist mit, die Ausrüstung wird nicht noch einmal verteilt */
    classes();own('vorrat');
    run('storm');PR.med=0;inv.throw.frag=0;P.armor=7;PR.ablCd=30;PF.earn[0]=2;const rid=PF.rid,d=JSON.parse(JSON.stringify(snapshotGame())),seed=d.seed>>>0;
    eq(d.ext.prof.c,'storm');
    solo();pick('medic');beginRun(seed,JSON.parse(JSON.stringify(d)));loadCb=null;enterPlay();
    eq(PR.cls,'storm','Klasse aus dem Stand');eq(PR.med,0,'kein Medikit dazu');eq(inv.throw.frag,0);ok(P.armor<=7,'kein neuer Schild: '+P.armor);eq(PR.ablCd,30);eq(PF.rid,rid);eq(PF.earn[0],2);
    delete d.ext.prof;
    solo();pick('medic');beginRun(seed,JSON.parse(JSON.stringify(d)));loadCb=null;enterPlay();
    eq(PR.cls,'rekrut','Stand ohne Klasse ist ein Rekrut');eq(PR.med,0);ok(!inv.weapons.sniper,'keine Ausrüstung der gewählten Klasse');
    d.ext.prof={c:'zauberer',cd:'x',id:{},e:'nein',r:5};
    solo();beginRun(seed,JSON.parse(JSON.stringify(d)));loadCb=null;enterPlay();eq(PR.cls,'rekrut','kaputter Eintrag im Stand');eq(PR.ablCd,0);
    return r.join(' · ');
  });

  /* ================= Vorteile ================= */
  T('vorteile: pionier baut schneller ab, geräte 20 % günstiger',()=>{
    fresh();classes();
    const hits=()=>{const x=CX+3,z=CZ;gset(x,AY+1,z,B.BRICK);W.mineKey=-1;let n=0;while(getB(x,AY+1,z)===B.BRICK&&n<20){mineBlock({x,y:AY+1,z,t:1,nx:0,ny:1,nz:0});step(1);n++;}return n;};
    run(null);const h0=hits(),it=SHOP.find(q=>q.k==='turret'),am=SHOP.find(q=>q.k==='ammo'),p0=priceOf(it),a0=priceOf(am);
    run('pionier');const h1=hits();
    eq(h0,4);eq(h1,3,'50 % schneller: 3 statt 4 Schläge');eq(mod('mineSpeed',1),1.5);
    eq(p0,60);eq(priceOf(it),48,'Geschütz 20 % günstiger');eq(priceOf(am),a0,'Munition bleibt');
    eq(mod('price',100,{k:'dev_falle',dev:true}),80,'Geräte anderer Module');eq(mod('price',100,{k:'x'}),100);eq(mod('price',100,null),100);
    PR.shards=48;const n=inv.mats[B.TURRET];ok(buyItem('turret'),'Kauf zum Preis des Pioniers');eq(PR.shards,0);eq(inv.mats[B.TURRET],n+1);
    return 'Schläge '+h0+' -> '+h1+', Geschütz '+p0+' -> 48 Splitter';
  });
  T('vorteile: scharfschütze +15 % kopfschuss, visier wackelt nicht',()=>{
    fresh();classes();
    run(null);const m0=mod('headMul',2);
    run('sniper');near(mod('headMul',2),m0*1.15,1e-9,'Kopfschuss');
    W.zoom=0;eq(mod('viewBob',.04),.04,'ohne Visier wippt der Blick');W.zoom=1;eq(mod('viewBob',.04),0,'im Visier nicht');
    /* echter Lauf im Visier: bobU bleibt 0, ein Schuss verreisst nicht zur Seite */
    aiming=true;wait(.6);keys.KeyW=true;let mx=0;for(let i=0;i<40;i++){step(1);mx=Math.max(mx,Math.abs(bobU));}keys.KeyW=false;
    ok(W.zoom>.9,'im Visier: '+W.zoom);eq(mx,0,'Wippen im Visier');
    place();aiming=true;wait(.6);W.cd=0;firing=true;fireEdge=true;step(1);firing=false;eq(kickYaw,0,'kein seitliches Verreissen');aiming=false;wait(.4);
    keys.KeyW=true;mx=0;for(let i=0;i<40;i++){step(1);mx=Math.max(mx,Math.abs(bobU));}keys.KeyW=false;ok(!SET.bob||mx>0,'ohne Visier wippt es wie bisher');
    return 'Kopfschuss-Faktor '+m0+' -> '+mod('headMul',2).toFixed(2);
  });
  T('vorteile: sturmsoldat hat zwei dash-ladungen',()=>{
    fresh();classes();run('storm');
    tryDash(1,0);ok(P.dashT>0,'erster Dash');near(P.dashCd,CLS.dashGap,.001,'kurze Pause statt Abklingzeit');
    hud();eq(UI.abDash.children[1].textContent,'Dash ×0');
    wait(.4);ok(P.dashCd<=0,'Pause vorbei');hud();eq(UI.abDash.children[1].textContent,'Dash ×1','eine Ladung übrig');
    tryDash(0,1);near(P.dashCd,dashCdMax(),.001,'zweiter Dash löst die Abklingzeit aus');
    const cd=P.dashCd;wait(.4);tryDash(1,0);ok(P.dashCd<cd&&P.dashCd>0,'dritter Dash wartet');
    wait(2.5);hud();eq(UI.abDash.children[1].textContent,'Dash ×2','beide Ladungen wieder da');
    tryDash(1,0);near(P.dashCd,CLS.dashGap,.001);
    return 'Dash, '+CLS.dashGap+' s Pause, Dash, dann '+dashCdMax().toFixed(1)+' s';
  });

  /* ================= Sonderfähigkeiten ================= */
  T('taste und abklingzeit, rang 2 = −20 %',()=>{
    fresh();classes();run('medic');
    hud();ok(!$('abClass').classList.contains('hidden')&&/Heilfeld/.test($('abClass').textContent)&&/bereit/.test($('abClass').textContent),'Feld im HUD: '+$('abClass').textContent);
    key();eq(PR.ablCd,60,'Abklingzeit Rang 1');eq(PROF.cnt.abils,1);
    const n=PF.auras.length;key();eq(PF.auras.length,n,'während der Abklingzeit gesperrt');eq(PROF.cnt.abils,1);
    wait(3);near(PR.ablCd,57,.1,'läuft ab');hud();ok(/5[67] s/.test($('abClass').textContent)&&$('abClass').classList.contains('cd'),'Restzeit im HUD: '+$('abClass').textContent);
    P.dead=true;PR.ablCd=0;key();eq(PR.ablCd,0,'tot: keine Fähigkeit');P.dead=false;
    own('rank2_medic');run('medic');key();eq(PR.ablCd,48,'Abklingzeit Rang 2');
    const e=new KeyboardEvent('keydown',{code:'KeyZ',bubbles:true});PR.ablCd=0;PF.auras.length=0;PF.host.clear();window.dispatchEvent(e);
    eq(PF.auras.length,1,'echter Tastendruck KeyZ');
    return 'Rang 1: 60 s, Rang 2: 48 s';
  });
  T('pionier: Brustwehr mit Licht, Seitenflügeln und verstärktem Rang 3',()=>{
    fresh();classes();run('pionier');
    const cnt=b=>{let n=0;for(let x=CX-6;x<=CX+6;x++)for(let z=CZ-6;z<=CZ+6;z++)for(let y=AY+1;y<AY+5;y++)if(getB(x,y,z)===b)n++;return n;};
    const mats=JSON.stringify(inv.mats);
    key();eq(PR.ablCd,45);step(1);
    eq(cnt(B.RAMPART),15,'Brustwehr und Flügel');eq(cnt(B.LAMP),2,'Laternen');eq(JSON.stringify(inv.mats),mats,'kostet kein Material');
    const z=CZ-2;
    eq(getB(CX,AY+1,z),B.RAMPART);eq(getB(CX,AY+2,z),B.AIR,'Durchblick');
    for(const sign of [-1,1]){
      eq(getB(CX+2*sign,AY+1,CZ),B.RAMPART,'Flügel');
      eq(getB(CX+2*sign,AY+3,z),B.LAMP,'Licht');
    }
    ok(!solid(Math.floor(P.x),AY+1,Math.floor(P.z))&&!solid(Math.floor(P.x),AY+2,Math.floor(P.z)),'Spieler steht frei');
    /* nach Osten gedreht steht sie quer zur Blickrichtung */
    own('rank2_pionier','rank3_pionier');run('pionier');yaw=-Math.PI/2;key();eq(PR.ablCd,36);step(1);
    eq(cnt(B.ARMOUR),15,'Rang 3: Metall');eq(cnt(B.RAMPART),0);for(let zz=CZ-1;zz<=CZ+1;zz++)eq(getB(CX+2,AY+1,zz),B.ARMOUR,'quer zum Blick');
    /* kein Platz: nichts gebaut, keine Abklingzeit */
    run('pionier');for(let x=CX-3;x<=CX+3;x++)for(let y=AY+1;y<=AY+4;y++)gset(x,y,CZ-2,B.GLASS);
    key();step(1);eq(PR.ablCd,0,'ohne Platz keine Abklingzeit');eq(cnt(B.ARMOUR),0);
    return 'Wand steht, Material unberührt';
  });
  T('scharfschütze: markieren im blickfeld, durch wände, +25 % schaden, 8 s / 12 s',()=>{
    fresh();classes();run('sniper');
    const a=foe(0,-10,1000),b=foe(3,-14,1000),c=foe(0,12,1000),far=foe(0,-120,1000);
    for(let x=CX-4;x<=CX+6;x++)for(let y=AY+1;y<=AY+4;y++)gset(x,y,CZ-12,B.BRICK);       /* b steht hinter einer Mauer */
    step(1);key();
    ok(a.cMark>time&&b.cMark>time,'vorne und hinter der Mauer markiert');ok(!(c.cMark>time),'hinter dem Spieler nicht');ok(!(far.cMark>time),'ausser Reichweite nicht');
    near(a.cMark-time,8,.05,'Dauer');eq(PR.ablCd,60);
    const m=markers.get('cm'+b.id);ok(m&&m.ent===b,'Marke folgt dem Gegner');
    hud();ok(m.el&&m.el.style.display!=='none'&&m.el.classList.contains('cmk'),'Marke im Bild trotz Mauer');
    render();ok(batGlow.n>0,'Umriss im Leucht-Stapel');
    let h=a.hp;damageEnemy(a,100,false,0,-1,NET.id);near(h-a.hp,125,.001,'+25 % auf Markierte');
    h=c.hp;damageEnemy(c,100,false,0,-1,NET.id);near(h-c.hp,100,.001,'andere unverändert');
    h=b.hp;damageEnemy(b,100,false,0,-1,-1);near(h-b.hp,125,.001,'gilt auch für Geschütze');
    wait(8.2);hud();ok(!(a.cMark>time)&&!markers.has('cm'+a.id),'nach 8 s vorbei');h=a.hp;damageEnemy(a,100,false,0,-1,NET.id);near(h-a.hp,100,.001);
    enemies=[];PR.ablCd=0;const n=PROF.cnt.abils;key();eq(PR.ablCd,0,'ohne Gegner im Blick keine Abklingzeit');eq(PROF.cnt.abils,n);
    own('rank2_sniper','rank3_sniper');run('sniper');const d=foe(0,-10,1000);step(1);key();near(d.cMark-time,12,.05,'Rang 3: 12 s');eq(PR.ablCd,48);
    return 'markiert 2 von 4, Schaden 100 -> 125';
  });
  T('sanitäter: heilfeld 6 s, 8 leben pro sekunde, 5 m · rang 3: 7 m, löscht feuer und gift',()=>{
    fresh();classes();run('medic');
    P.hp=10;P.lastHitT=time;key();eq(PF.auras.length,1);eq(PF.auras[0].r,5);
    wait(1);near(P.hp,18,.5,'8 Leben in einer Sekunde');
    P.x+=6;const h=P.hp;wait(1);near(P.hp,h,.01,'ausserhalb von 5 m keine Heilung');P.x-=6;
    P.burnT=5;step(1);ok(P.burnT>0,'Rang 1 löscht nicht');P.burnT=0;
    P.hp=10;P.lastHitT=time;wait(4.2);const h2=P.hp;wait(2);near(P.hp,h2,.01,'nach 6 s vorbei');eq(PF.auras.length,0);
    near(h2-10,8*(6-1-1-.033),1.2,'Heilung über die Restzeit von knapp 4 s');
    own('rank2_medic','rank3_medic');run('medic');key();eq(PF.auras[0].r,7,'Rang 3: 7 m');
    P.x+=6;P.hp=10;P.lastHitT=time;P.burnT=5;P.poisonT=5;step(2);ok(P.hp>10,'heilt auf 6 m');eq(P.burnT,0,'Feuer gelöscht');eq(P.poisonT,0,'Gift gelöscht');
    render();
    return 'Heilung '+(h2-10).toFixed(1)+' in der Restzeit';
  });
  T('sturmsoldat: adrenalin 6 s, 30 % schneller, ohne nachladen · rang 3: +20 % lauftempo',()=>{
    fresh();classes();
    const shots=s=>{const w=inv.weapons.rifle=newWeapon('rifle',0);switchWeapon('rifle');wait(1);w.mag=30;const n=G.stats.shots;firing=true;fireEdge=true;step(Math.round(s/.005),.005);firing=false;return [G.stats.shots-n,w.mag];};
    run('storm');const a=shots(2);
    run('storm');inv.weapons.rifle=newWeapon('rifle',0);switchWeapon('rifle');wait(1);const sp0=mod('moveSpeed',5);
    key();near(PR.buffs.adren,6,.01,'Dauer');eq(PR.ablCd,50);
    const b=shots(2);
    near(b[0]/a[0],1.3,.08,'Feuerrate');eq(b[1],30,'Magazin bleibt voll');ok(a[1]<30,'ohne Adrenalin leert es sich');eq(mod('moveSpeed',5),sp0,'Rang 1: Lauftempo unverändert');
    hud();ok($('abClass').classList.contains('on'),'HUD zeigt die laufende Fähigkeit');
    wait(3.2);ok(!(PR.buffs.adren>0),'nach 6 s vorbei');const c=shots(1);ok(c[1]<30,'danach wieder Munition');
    /* leeres Magazin: sofort voll */
    run('storm');const w=inv.weapons.shotgun;w.mag=0;key();eq(w.mag,wstat(w).mag,'leeres Magazin sofort gefüllt');
    own('rank2_storm','rank3_storm');run('storm');const sp=mod('moveSpeed',5);key();near(mod('moveSpeed',5),sp*1.2,1e-9,'Rang 3: +20 % Lauftempo');eq(PR.ablCd,40);
    wait(6.2);near(mod('moveSpeed',5),sp,1e-9,'endet mit dem Adrenalin');
    return 'Schüsse in 2 s: '+a[0]+' -> '+b[0];
  });

  /* ================= Automat ================= */
  T('automat: gleiter und drohne ab welle 4, mit freischaltung von beginn an, nicht in der expedition',()=>{
    fresh();run(null);
    const card=k=>{openInventory('shop',true);const i=SHOP.findIndex(q=>q.k===k),c=document.querySelectorAll('#inv .inv-scard')[i],r=[c.querySelector('button').disabled,c.querySelector('.inv-sdesc').textContent];closeInventory();return r;};
    PR.shards=500;G.wave=0;
    ok(typeof mod('shopLock',null,'glider')==='string'&&typeof mod('shopLock',null,'drone')==='string','gesperrt vor Welle 4');
    for(const it of SHOP)if(it.k!=='glider'&&it.k!=='drone')eq(mod('shopLock',null,it.k),null,'frei: '+it.k);
    let c=card('glider');ok(c[0]&&/Welle 4/.test(c[1]),'Karte gesperrt mit Grund: '+c[1]);
    c=card('ammo');ok(!c[0],'Munition kaufbar');
    G.wave=3;ok(card('glider')[0],'Welle 3: gesperrt');
    G.wave=4;eq(mod('shopLock',null,'glider'),null);c=card('glider');ok(!c[0]&&c[1]===SHOP.find(q=>q.k==='glider').desc,'ab Welle 4 kaufbar');
    G.wave=0;own('shop');eq(mod('shopLock',null,'glider'),null,'mit Freischaltung von Beginn an');eq(mod('shopLock',null,'drone'),null);ok(!card('glider')[0],'Karte frei');
    delete PROF.un.shop;G.mode='expedition';eq(mod('shopLock',null,'glider'),null,'Expedition: keine Sperre');G.mode='waves';
    ok(typeof mod('shopLock',null,'glider')==='string','zurück im Überleben wieder gesperrt');
    return 'Sperre in Anzeige und Kauf über den Rechenwert shopLock';
  });

  /* ================= Relikt-Pakete ================= */
  T('relikt-pakete: nur im pool, wenn der host sie besitzt',()=>{
    fresh();run(null,'hardcore');eq(RELIC_ORDER.length,24,'ohne Paket');eq(Object.keys(RELICS).length,24);
    own('pack1');run(null,'hardcore');eq(RELIC_ORDER.length,30,'mit einem Paket');ok(has(RELICS,'overclock')&&!has(RELICS,'magnet'),'nur das gekaufte');
    const seen=new Set();for(let i=0;i<300;i++)for(const k of relicRoll(1+i%9))seen.add(k);
    ok(Object.keys(RELIC_PACKS[0].relics).every(k=>seen.has(k)),'alle sechs kommen in der Wahl vor: '+[...seen].filter(k=>has(RELIC_PACKS[0].relics,k)));
    ok(relicCanTake('drum'),'wählbar');PR.relics={drum:2,steady:1};
    near(mod('headMul',2),2*1.15,1e-9,'Ruhige Hand wirkt');hud();eq(relicCount(),3);
    run(null,'waves');eq(RELIC_ORDER.length,24,'ausserhalb des Hardcore nicht im Pool');
    own('pack2');run(null,'hardcore');eq(RELIC_ORDER.length,36);
    /* Gast: der Pool folgt dem Host, nicht dem eigenen Profil */
    NET.mode='client';NET.id=2;NET.ready=true;const g=[G.wave,0,0,30,.1,0,{rp:1}];
    onNetMessage({t:'s',p:[[1,P.x+2,P.y,P.z,0,0,'rifle',0,100,0,0,1]],e:[],g});eq(RELIC_ORDER.length,30,'Gast übernimmt die Pakete des Hosts');
    g[6]={rp:'x'};onNetMessage({t:'s',p:[],e:[],g});eq(RELIC_ORDER.length,24,'kaputter Wert: keine Pakete');
    solo();fresh();run(null,'hardcore');eq(RELIC_ORDER.length,24);
    /* Host meldet seine Pakete im Schnappschuss */
    own('pack2');run(null,'hardcore');NET.mode='host';NET.ws=fake;
    const s=gameSnap();eq(s[6].rp,2,'Schnappschuss trägt die Pakete');
    solo();run(null,'waves');
    return '24 / 30 / 36 Relikte';
  });

  /* ================= Marken ================= */
  const boss=(id,ty)=>onKill({id,ty:ty||'boss',x:P.x,y:P.y,z:P.z-5,by:NET.id,h:0,el:0,v:0});
  T('marken: abrechnung am rundenende nach tabelle',()=>{
    fresh();classes();run('pionier');
    waves(1,3);boss(7001);fire('missionDone');fire('vaultCleared');
    eq(PF.earn.join(),'3,1,1,1');eq(PROF.marks-PF.achRun.reduce((s,q)=>s+q[1],0),0,'vor dem Ende nur Erfolge');
    const ach=()=>PF.achRun.reduce((s,q)=>s+q[1],0);
    endGame();
    eq(state,'over');eq(PF.bill.sum,3*2+10+6+8,'3 Wellen, 1 Boss, 1 Auftrag, 1 Gewölbe');eq(PROF.marks,30+ach());eq(PROF.last,30+ach());
    const t=UI.overStats.textContent;
    ok(/Marken · 3 Wellen\+6/.test(t)&&/Marken · 1 Boss\+10/.test(t)&&/Marken · 1 Auftrag\+6/.test(t)&&/Marken · 1 Gewölbe\+8/.test(t),'Abrechnung im Game-Over-Bildschirm: '+t);
    ok(t.includes('Marken diese Runde+'+(30+ach()))&&t.includes('Marken im Profil'+PROF.marks)&&t.includes('KlassePionier'),'Summe und Klasse');
    const m=PROF.marks;eq(profSettle(),0,'zweite Abrechnung zahlt nichts');eq(PROF.marks,m);
    ok(JSON.parse(localStorage.getItem(LS.prof)).marks===m,'gespeichert');
    return 'Wellen 6 + Boss 10 + Auftrag 6 + Gewölbe 8 = 30, Erfolge +'+ach()+' ('+PF.achRun.map(q=>q[0]).join(',')+')';
  });
  T('marken: hardcore ×1,5, auch auf erfolge',()=>{
    fresh();run(null,'hardcore');
    waves(1,3);boss(7002);fire('missionDone');fire('vaultCleared');RL.pend=[];
    eq(JSON.stringify(PF.achRun),'[["boss1",8]]','Erfolg «Riesentöter» 5 × 1,5 gerundet');
    endGame();
    eq(PF.bill.m.join(),'9,15,9,12');eq(PF.bill.sum,45);eq(PROF.marks,53);
    ok(UI.overStats.textContent.includes('Hardcore ×1,5'),'Hinweis in der Abrechnung');
    return '9 + 15 + 9 + 12 = 45, Erfolg +8';
  });
  T('marken: ein spielstand zahlt nie doppelt, verlassen rechnet ab',()=>{
    fresh();run(null);
    waves(1,2);const d=JSON.parse(JSON.stringify(snapshotGame())),seed=d.seed>>>0;
    eq(profSettle(),4,'Verlassen nach zwei Wellen');eq(PROF.marks,4);                  /* so rechnet der Knopf «Zum Hauptmenü» ab, bevor die Seite neu lädt */
    solo();beginRun(seed,JSON.parse(JSON.stringify(d)));loadCb=null;enterPlay();arena();
    eq(PF.earn[0],2,'Zähler aus dem Stand');waves(3,3);endGame();
    eq(PF.bill.sum,2,'nach dem Laden zählt nur die neue Welle');eq(PROF.marks,6);
    solo();beginRun(seed,JSON.parse(JSON.stringify(d)));loadCb=null;enterPlay();arena();endGame();
    eq(PROF.marks,6,'derselbe Stand noch einmal geladen: nichts');
    run(null);waves(1,1);endGame();eq(PROF.marks,8,'ein neuer Lauf zählt wieder');ok(PROF.paid.length<=8,'Liste der Läufe bleibt kurz');
    return '4 beim Verlassen + 2 nach dem Laden + 0 beim zweiten Laden';
  });

  /* ================= Netz: Host ================= */
  T('netz, host: klasse und farbe der gäste geprüft, alle sehen sie',()=>{
    fresh();classes();own('col_kobalt');PROF.col=5;SET.name='Host';
    run('pionier');NET.mode='host';NET.id=1;NET.ws=fake;out=[];
    for(const [id,name] of [[2,'Gast'],[3,'Drei'],[4,'Vier'],[5,'Fünf']])onNetMessage({t:'join',from:id,name});
    eq(evs('cls').pop().l.join(),'1,1,5','beim Beitritt geht die Liste an alle');
    let n=out.length;
    req(2,'cls',{c:3,col:2});eq(JSON.stringify(PF.pc.get(2)),'[3,2]','Sanitäter in Limette');eq(evs('cls',n).pop().l.join(),'1,1,5,2,3,2','Liste an alle');
    req(3,'cls',{c:'storm',col:99});eq(JSON.stringify(PF.pc.get(3)),'[0,-1]','kaputte Werte: Rekrut und Standardfarbe');
    req(4,'cls',{c:17.5,col:-4});eq(JSON.stringify(PF.pc.get(4)),'[0,-1]');
    req(5,'cls',{c:3,col:2});eq(JSON.stringify(PF.pc.get(5)),'[3,2]','dieselbe Klasse und Farbe mehrfach erlaubt');
    req(2,'cls',{c:4,col:0});eq(JSON.stringify(PF.pc.get(2)),'[3,2]','je Beitritt nur einmal');
    req(9,'cls',{c:1,col:1});ok(!PF.pc.has(9),'Unbekannte bekommen keinen Eintrag');
    for(const bad of [null,7,'x',[],{c:null},{col:{}}])req(3,'cls',bad);
    gp(2,P.x+3,P.y,P.z);gp(3,P.x-3,P.y,P.z-3);gp(4,P.x,P.y,P.z-6);gp(5,P.x+2,P.y,P.z-6);step(5);
    eq(clsOf(2),'medic');eq(clsOf(3),'rekrut');eq(clsOf(1),'pionier');
    eq(mod('playerCol',TEAM_COLS[2],NET.players.get(2)),COLORS[2].rgb,'Farbe des Gastes');eq(mod('playerCol',TEAM_COLS[3],NET.players.get(3)),TEAM_COLS[3],'Standardfarbe aus der Spielernummer');
    eq(mod('nameTag','Gast',NET.players.get(2)),'Gast · Sanitäter');eq(mod('nameTag','Drei',NET.players.get(3)),'Drei');
    setScoreboard(true);renderScoreboard();const t=UI.scoreboard.textContent;setScoreboard(false);
    ok(/Klasse/.test(t)&&/Pionier/.test(t)&&/Sanitäter/.test(t)&&/Rekrut/.test(t),'Punktetafel zeigt die Klassen: '+t.slice(0,200));
    hud();
    eq(reviveT(2),COOP.reviveT/2,'Sanitäter hebt doppelt so schnell auf');eq(reviveT(3),COOP.reviveT);eq(reviveT(1),COOP.reviveT);
    n=out.length;onNetMessage({t:'leave',from:5});ok(!PF.pc.has(5),'Eintrag weg');eq(evs('cls',n).pop().l.join(),'1,1,5,2,3,2,3,0,-1,4,0,-1');
    return 'Liste '+evs('cls').pop().l.join(' ');
  });
  T('netz, host: heilfeld, markierung und medikit der gäste wirken für das team',()=>{
    let n=out.length;P.hp=10;P.lastHitT=time;
    req(3,'aura',{t:0});eq(evs('aura',n).length,0,'ein Rekrut hat kein Heilfeld');
    req(2,'aura',{t:0});const a=evs('aura',n);eq(a.length,1);ok(Math.abs(a[0].x-(P.x+3))<.01&&a[0].r===5&&a[0].t===6&&a[0].by===2,'Ereignis mit Ort und Dauer: '+JSON.stringify(a[0]));
    wait(1);near(P.hp,18,.6,'der Host steht im Feld des Gastes');
    req(2,'aura',{t:1});eq(evs('aura',n).length,1,'Abklingzeit gilt beim Host');
    gp(2,P.x+3,P.y,P.z,FLAG.DEAD);PF.host.clear();req(2,'aura',{t:0});eq(evs('aura',n).length,1,'tot: kein Feld');gp(2,P.x+3,P.y,P.z);
    /* Markierung eines Gastes */
    onNetMessage({t:'join',from:6,name:'Sechs'});req(6,'cls',{c:2,col:-1});gp(6,P.x-3,P.y,P.z);step(3);
    const e1=foe(0,-8,1000),e2=foe(2,-9,1000),e3=foe(-2,-9,1000);step(1);n=out.length;
    req(3,'mark',{l:[e1.id],t:0});eq(evs('mark',n).length,0,'nur der Scharfschütze markiert');
    req(6,'mark',{l:[e1.id,e2.id,e1.id,987654,'x',null],t:0});const m=evs('mark',n);eq(m.length,1);eq(m[0].l.join(),e1.id+','+e2.id,'nur echte Gegner, jeder einmal');eq(m[0].t,8);
    ok(e1.cMark>time&&e2.cMark>time&&!(e3.cMark>time),'Zustand am Gegner');ok(markers.has('cm'+e1.id),'der Host sieht die Marke des Gastes');
    let h=e1.hp;req(3,'hit',{id:e1.id,d:100,h:0,x:0,z:-1});near(h-e1.hp,125,.001,'Treffer eines anderen Gastes +25 %');
    h=e2.hp;damageEnemy(e2,100,false,0,-1,NET.id);near(h-e2.hp,125,.001,'Treffer des Hosts +25 %');
    h=e3.hp;req(3,'hit',{id:e3.id,d:100,h:0,x:0,z:-1});near(h-e3.hp,100,.001,'nicht markiert: unverändert');
    req(6,'mark',{l:[e3.id],t:1});eq(evs('mark',n).length,1,'Abklingzeit gilt beim Host');
    PF.host.clear();for(const bad of [{},{l:'x'},{l:new Array(100).fill(e1.id)},{l:[{}],t:'x'}])req(6,'mark',bad);eq(evs('mark',n).length,1,'kaputte Wünsche ohne Wirkung');
    PF.host.clear();req(6,'mark',{l:[e3.id],t:1});eq(evs('mark',n).pop().t,12,'Rang 3 des Gastes: 12 s');
    /* Medikit des Sanitäters heilt Mitspieler in 5 m zur Hälfte */
    n=out.length;P.hp=10;P.lastHitT=time;PF.auras.length=0;
    req(3,'mheal',{a:25});eq(evs('mheal',n).length,0,'nur der Sanitäter');
    req(2,'mheal',{a:25});eq(evs('mheal',n).length,1);near(P.hp,35,.3,'Host in 3 m: +25');
    wait(1);gp(2,P.x+9,P.y,P.z);P.hp=10;P.lastHitT=time;req(2,'mheal',{a:1e9});eq(evs('mheal',n).pop().a,100,'gedeckelt');near(P.hp,10,.3,'ausserhalb von 5 m keine Heilung');
    /* eigener Sanitäter als Host: das halbe Medikit geht als Ereignis an alle */
    solo();run('medic');NET.mode='host';NET.ws=fake;out=[];P.hp=20;PR.med=1;useMed();
    const mh=evs('mheal');eq(mh.length,1);eq(mh[0].a,Math.round(mod('medHeal',50)/2),'halber Wert');near(P.hp,70,.5,'sich selbst voll, nicht doppelt');
    solo();run('medic');out=[];P.hp=20;PR.med=1;useMed();eq(PF.auras.length,0);eq(out.length,0,'allein: kein Wunsch');
    return 'aura '+JSON.stringify(a[0]);
  });

  /* ================= Netz: Gast ================= */
  T('netz, gast: beitritt meldet klasse und farbe, heilfeld, markierung, medikit',()=>{
    fresh();classes();own('col_eis');PROF.col=4;const base=JSON.parse(kit0);
    solo();pick('medic');NET.mode='client';NET.id=2;NET.ws=fake;out=[];
    const g=[0,0,0,30,.1,0,{}];
    onNetMessage({t:'init',seed:worldSeed,mode:'waves',edits:[],g,spawn:[CX+.5,AY+1,CZ+.5],roster:[[1,'Host'],[2,'Gast'],[3,'Drei']],loot:[]});
    ok(NET.ready,'Welt übernommen');eq(PR.cls,'medic','gewählte Klasse');eq(PR.med,base[4]+2,'Startausrüstung auch als Gast');
    const q=out.find(m=>m.t==='q'&&m.k==='cls');eq(JSON.stringify(q&&q.d),'{"c":3,"col":4}','Wunsch cls gleich nach dem Beitritt');
    loadCb=null;enterPlay();arena();
    const snap=e=>onNetMessage({t:'s',p:[[1,P.x+2,P.y,P.z,0,0,'rifle',0,100,0,0,1],[3,P.x-2,P.y,P.z,0,0,'rifle',0,100,0,0,1]],e:e||[],g});
    snap();step(2);
    onNetMessage({t:'e',k:'cls',d:{l:[1,1,5,2,3,4,3,0,-1]}});
    eq(clsOf(1),'pionier');eq(clsOf(3),'rekrut');eq(clsOf(2),'medic');ok(!PF.pc.has(2),'der eigene Eintrag kommt aus dem Lauf');
    eq(mod('playerCol',TEAM_COLS[1],NET.players.get(1)),COLORS[5].rgb,'Farbe des Hosts');
    setScoreboard(true);renderScoreboard();ok(/Pionier/.test(UI.scoreboard.textContent)&&/Sanitäter/.test(UI.scoreboard.textContent),'Punktetafel');setScoreboard(false);
    for(const bad of [{},{l:'x'},{l:[1,'a',{}]},{l:[1,99,99,3,-1,1e9]}])onNetMessage({t:'e',k:'cls',d:bad});
    eq(clsOf(1),'rekrut','kaputte Liste: Rekrut');eq(mod('playerCol',TEAM_COLS[1],NET.players.get(1)),TEAM_COLS[1]);
    onNetMessage({t:'e',k:'cls',d:{l:[1,1,5,2,3,4,3,0,-1]}});
    /* eigenes Heilfeld: Wunsch an den Host, geheilt wird erst mit dessen Ereignis */
    let n=out.length;P.hp=10;P.lastHitT=time;key();
    ok(out.slice(n).some(m=>m.t==='q'&&m.k==='aura'&&m.d.t===0),'Wunsch aura');eq(PF.auras.length,0,'noch kein Feld');eq(PR.ablCd,60);
    onNetMessage({t:'e',k:'aura',d:{x:P.x+2,y:P.y,z:P.z,r:5,t:6,c:0,by:2}});eq(PF.auras.length,1);wait(1);near(P.hp,18,.6,'Gast heilt sich im Feld');
    for(const bad of [{},{x:'a',y:1,z:1},{x:1,y:2,z:3,r:1e9,t:-5},{x:P.x,y:P.y,z:P.z,r:'x',t:{}}])onNetMessage({t:'e',k:'aura',d:bad});
    step(3);render();ok(PF.auras.length<=8,'kaputte Ereignisse ohne Ausnahme');PF.auras.length=0;
    /* Markierung des Hosts kommt beim Gast an */
    snap([[901,0,P.x,P.y,P.z-8,0,100,0],[902,0,P.x+3,P.y,P.z-8,0,100,0]]);step(2);
    onNetMessage({t:'e',k:'mark',d:{l:[901,555],t:8,by:1}});
    const e=enemies.find(x=>x.id===901);ok(e&&e.cMark>time&&markers.has('cm901')&&!markers.has('cm902'),'Marke am Gegner des Schnappschusses');
    hud();ok(markers.get('cm901').el.classList.contains('cmk'),'Marke im Bild');
    for(const bad of [{},{l:'x'},{l:[901],t:'x'},{l:[{}]}])onNetMessage({t:'e',k:'mark',d:bad});
    /* Medikit: der eigene Wunsch, und das Ereignis eines anderen Sanitäters */
    n=out.length;P.hp=20;P.lastHitT=time;PR.med=1;useMed();ok(out.slice(n).some(m=>m.t==='q'&&m.k==='mheal'&&m.d.a===25),'Wunsch mheal mit dem halben Wert');
    const h=P.hp;onNetMessage({t:'e',k:'mheal',d:{x:P.x,y:P.y,z:P.z,a:25,by:2}});near(P.hp,h,.2,'das eigene Medikit heilt nicht doppelt');
    P.hp=20;onNetMessage({t:'e',k:'mheal',d:{x:P.x+3,y:P.y,z:P.z,a:25,by:3}});near(P.hp,45,.3,'Medikit eines Mitspielers: +25');
    P.hp=20;onNetMessage({t:'e',k:'mheal',d:{x:P.x+9,y:P.y,z:P.z,a:25,by:3}});near(P.hp,20,.3,'zu weit weg');
    for(const bad of [{},{x:'a'},{x:P.x,y:P.y,z:P.z,a:'viel',by:3}])onNetMessage({t:'e',k:'mheal',d:bad});
    return 'cls '+JSON.stringify(q.d);
  });
  T('netz, gast: marken im eigenen browser, auch wenn der host geht',()=>{
    eq(PROF.marks,0);G.waveHit=true;
    onNetMessage({t:'e',k:'wave',d:{n:1}});G.waveHit=true;onNetMessage({t:'e',k:'wave',d:{n:2}});
    onNetMessage({t:'e',k:'kill',d:{id:7005,ty:'boss',x:P.x,y:P.y,z:P.z-6,by:1,h:0,el:0,v:0}});
    eq(PF.earn.join(),'2,1,0,0','Wellen und Boss des Teams zählen für jeden');
    const m0=PROF.marks;                                              /* nur der Erfolg «Riesentöter» ist schon da */
    onNetMessage({t:'e',k:'over',d:{}});eq(state,'over');eq(PF.bill.sum,14);eq(PROF.marks,m0+14,'2 Wellen + 1 Boss beim Gast');
    ok(UI.overStats.textContent.includes('Marken · 2 Wellen+4'),'Abrechnung des Gastes');
    /* neuer Beitritt, der Host geht mitten in der Runde */
    solo();pick('pionier');NET.mode='client';NET.id=2;NET.ws=fake;
    onNetMessage({t:'init',seed:worldSeed,mode:'waves',edits:[],g:[0,0,0,30,.1,0,{}],spawn:[CX+.5,AY+1,CZ+.5],roster:[[1,'Host'],[2,'Gast']],loot:[]});
    loadCb=null;enterPlay();eq(PR.cls,'pionier');G.waveHit=true;onNetMessage({t:'e',k:'wave',d:{n:1}});
    const m1=PROF.marks;fire('frame',.016);eq(PROF.marks,m1,'solange der Host da ist, wird nicht abgerechnet');
    NET.ws=null;NET.mode='solo';NET.players.clear();fire('frame',.016);eq(PROF.marks,m1+2,'Host weg: abgerechnet');
    fire('frame',.016);eq(PROF.marks,m1+2,'nur einmal');
    solo();
    return 'Gast: 14 Marken am Rundenende, 2 beim Abgang des Hosts';
  });

  /* ================= Erfolge ================= */
  T('erfolge: jeder zähler hat eine quelle im spiel',()=>{
    fresh();classes();run('pionier');
    const kill=(o)=>fire('myKill',Object.assign({id:1,ty:'walker',x:P.x,y:P.y,z:P.z-3,by:NET.id,h:0,el:0,v:0},o));
    const feed={
      kills:()=>kill(),heads:()=>kill({h:1}),headWave:()=>kill({h:1}),
      airKills:()=>{const g=P.grounded;P.grounded=false;P.inWater=false;kill();P.grounded=g;},
      longKills:()=>kill({x:P.x+60}),combo:()=>{G.maxCombo=7;kill();},multi:()=>{G.multiN=3;kill();},
      turretKills:()=>{const e=foe(0,-5,5);damageEnemy(e,50,false,0,-1,-1);},
      wave:()=>fire('waveClear',6,false),waveNoTurret:()=>fire('waveClear',6,false),flawless:()=>fire('waveClear',6,true),
      waveHard:()=>{G.mode='hardcore';fire('waveClear',6,false);G.mode='waves';},waveCore:()=>{G.mode='core';fire('waveClear',6,false);G.mode='waves';},
      classBits:()=>fire('waveClear',5,false),
      bosses:()=>boss(7101),bossBits:()=>boss(7102,'queen'),
      score:()=>{G.score=4321;fire('waveClear',1,false);},level:()=>{PR.lvl=4;fire('waveClear',1,false);},
      biomes:()=>step(2),built:()=>{G.stats.built+=3;step(1);},mined:()=>{G.stats.mined+=2;step(1);},looted:()=>{G.stats.looted+=4;step(1);},
      crates:()=>fire('crateOpen',1,2,3),buffs:()=>{PR.buffs.regen=30;step(1);},shards:()=>addShards(25),
      glide:()=>{                                                     /* echter Flug mit dem Gleiter */
        inv.gear.glider=1;resetPlayer(CX+.5,AY+40,CZ+.5);P.vx=10;P.airJumps=0;P.coyote=0;GL.lock=0;GL.hold=0;P.hp=1e6;
        keys.Space=true;for(let i=0;i<40&&!P.gliding;i++)step(1);ok(P.gliding,'Gleiter öffnet');step(40);keys.Space=false;delete inv.gear.glider;place();
      },
      abils:()=>{PR.ablCd=0;key();},
      revives:()=>{NET.mode='host';EV.revive({id:2,by:NET.id,p:1});NET.mode='solo';},
      relics:()=>{G.mode='hardcore';PR.relics={rico:2,leech:1};fire('hudSlow');PR.relics={};G.mode='waves';},
      missions:()=>fire('missionDone'),vaults:()=>fire('vaultCleared'),marksTotal:()=>profGain(3)
    };
    /* je Zähler: leeres Profil, eine Handlung im Spiel, der Zähler muss stehen */
    const none=[],dead=[],seen=[];
    for(const k in ACH_BY){
      if(!has(feed,k)){none.push(k);continue;}
      PROF.cnt={};PROF.ach={};PF.run.bio=0;PF.kid=0;PR.lvl=1;
      feed[k]();
      if(!(PROF.cnt[k]>0))dead.push(k);else seen.push(k+'='+PROF.cnt[k]);
    }
    eq(none.join(),'','Zähler ohne Prüfung');eq(dead.join(),'','Zähler, die sich nicht bewegen');
    eq(Object.keys(feed).sort().join(),Object.keys(ACH_BY).sort().join(),'Prüfung deckt genau die Zähler der Erfolge');
    PROF.cnt={};boss(7201);boss(7202,'queen');boss(7202,'queen');eq(PROF.cnt.bosses,2,'derselbe Kill zählt einmal');eq(PROF.cnt.bossBits,3,'Boss-Arten als Bits');
    PROF.cnt={};fire('waveClear',5,false);eq(PROF.cnt.classBits,1,'Bit der Klasse Pionier');
    run(null);PROF.cnt={};fire('waveClear',9,false);eq(PROF.cnt.classBits,undefined,'der Rekrut zählt nicht als Klasse');
    turrets.set(1,{x:0,y:0,z:0,cd:9});step(1);turrets.delete(1);fire('waveClear',16,false);ok((PROF.cnt.waveNoTurret|0)<16,'mit Geschütz kein «Handarbeit»: '+PROF.cnt.waveNoTurret);
    return seen.join(' ');
  });
  T('erfolge: fortschritt, einmal marken, anzeige im profil',()=>{
    const r=[];
    for(const a of ACHIEVEMENTS){
      fresh();state='menu';
      if(a.bits)PROF.cnt[a.k]=(1<<(a.goal-1))-1;else PROF.cnt[a.k]=a.goal-1;
      achCheck(a.k);if(PROF.ach[a.id])r.push(a.id+' zu früh');
      openProfile('ach');
      const card=[...document.querySelectorAll('.ach')][ACHIEVEMENTS.indexOf(a)],txt=card.textContent,w=card.querySelector('.ach-bar i').style.width;
      if(!txt.includes(a.name)||!txt.includes(fmt(a.goal-1)+' / '+fmt(a.goal))||w!==Math.round((a.goal-1)/a.goal*100)+'%')r.push(a.id+' Anzeige: '+txt+' '+w);
      if(a.bits)cntBit(a.k,a.goal-1);else if(a.best)cntMax(a.k,a.goal);else cntAdd(a.k,1);
      const others=ACHIEVEMENTS.filter(b=>b.k===a.k&&b.goal<=a.goal&&b!==a).reduce((s,b)=>s+b.marks,0)+(a.k!=='marksTotal'&&PROF.total>=ACH_BY.marksTotal[0].goal?ACH_BY.marksTotal[0].marks:0);
      if(!PROF.ach[a.id])r.push(a.id+' nicht erreicht');
      if(PROF.marks!==a.marks+others)r.push(a.id+' Marken '+PROF.marks+' statt '+(a.marks+others));
      const m=PROF.marks;if(a.bits)cntBit(a.k,a.goal-1);else if(a.best)cntMax(a.k,a.goal+1);else cntAdd(a.k,1);
      if(PROF.marks!==m)r.push(a.id+' zahlt doppelt');
      profRender();if(!document.querySelectorAll('.ach')[ACHIEVEMENTS.indexOf(a)].classList.contains('done'))r.push(a.id+' nicht als erreicht gezeigt');
    }
    eq(r.join(' ; '),'','Erfolge');
    eq(document.querySelectorAll('.ach').length,ACHIEVEMENTS.length,'jeder Erfolg hat eine Karte mit Balken');
    return ACHIEVEMENTS.length+' Erfolge: Stand knapp vor dem Ziel, erreicht, Marken einmal';
  });

  /* ================= Bildschirm «Profil» ================= */
  T('bildschirm profil: marken, klassen, freischaltungen, farben',()=>{
    fresh(300);state='menu';PF.tab='classes';showScreen('main');
    const btn=$('btnProfile');ok(btn&&btn.parentNode.classList.contains('mainnav'),'Knopf im Hauptmenü');
    btn.click();const scr=document.querySelector('[data-screen=profile]');ok(!scr.classList.contains('hidden'),'Bildschirm offen');
    eq($('profMarks').textContent,'300');eq(scr.querySelectorAll('.prof-tab').length,3);eq(scr.querySelectorAll('.cls-card').length,5);
    const buy=txt=>{const b=[...scr.querySelectorAll('button')].find(x=>x.textContent.includes(txt)&&!x.disabled);ok(b,'Knopf «'+txt+'»');b.click();};
    buy('Freischalten');ok(profOwns('cls_sniper'),'erste gesperrte Klasse gekauft');eq($('profMarks').textContent,'260');
    buy('Rang 2');ok(profOwns('rank2_pionier'),'Rang 2 des Pioniers');eq(PROF.marks,200);
    buy('Rang 3');ok(profOwns('rank3_pionier'),'Rang 3 des Pioniers');eq(PROF.marks,80);ok(/höchster Rang/.test(scr.querySelectorAll('.cls-card')[1].textContent),'Karte zeigt den höchsten Rang');
    buy('Kobalt');ok(profOwns('col_kobalt')&&PROF.col===5,'Farbe gekauft und gewählt');eq(PROF.marks,65);
    scr.querySelector('.prof-col.std').click();eq(PROF.col,-1,'zurück zur Standardfarbe');
    scr.querySelectorAll('.prof-tab')[1].click();eq(PF.tab,'unlocks');eq(scr.querySelectorAll('.prof-row').length,4,'Vorrat, Automat, zwei Relikt-Pakete');
    buy('Freischalten');ok(profOwns('vorrat'),'Startpaket gekauft');eq(PROF.marks,35);
    ok([...scr.querySelectorAll('.prof-row button')].filter(b=>!b.disabled).length===0,'für 35 Marken gibt es hier nichts mehr');
    ok(scr.querySelector('#profFile')&&[...scr.querySelectorAll('button')].some(b=>/exportieren/.test(b.textContent))&&[...scr.querySelectorAll('button')].some(b=>/importieren/.test(b.textContent)),'Export und Import');
    eq(JSON.parse(localStorage.getItem(LS.prof)).marks,35,'jeder Kauf ist gespeichert');
    [...scr.querySelectorAll('button')].find(b=>b.textContent==='Zurück').click();ok(scr.classList.contains('hidden'),'zurück ins Hauptmenü');
    ok($('profKey')&&/Sonderfähigkeit/.test($('profKey').parentNode.textContent),'Taste steht in der Steuerung');
    return 'Marken 300 -> '+PROF.marks;
  });
  /* ================= Aufräumen ================= */
  T('aufräumen: profil, spielstände und bestwerte des prüflaufs entfernt',()=>{
    PF.dirty=false;PF.hold=true;                                      /* nichts schreibt das Profil mehr zurück */
    profSet(null);localStorage.clear();
    for(const k in keep)if(k!==LS.prof)localStorage.setItem(k,keep[k]);
    eq(localStorage.getItem(LS.prof),null,'kein Profil mehr im Speicher');
    return 'Speicher wie vorher, '+Object.keys(keep).length+' fremde Einträge behalten';
  });
  o.textContent=L.join('\n')+'\nJS-FEHLER:\n'+__err.join('\n');
},800));
