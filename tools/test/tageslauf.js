/* Tägliche Herausforderung (Issue #13): Abnahme.
   Aufruf: tools/test/run.sh tageslauf.js dump x 40000 · Das «Heute» kommt aus dailyNow(), das Skript stellt die Uhr selbst.
   Es räumt Tagesliste, Profil, Spielstände und Bestwerte am Ende wieder weg. */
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
  const realNow=dailyNow,realRandom=Math.random;
  const D1='2026-12-09',D2='2026-12-10';
  const day=(d,h)=>{const t=Date.parse(d+'T'+(h||'12:00:00')+'Z');dailyNow=()=>t;};
  const boot=()=>{loadCb=null;enterPlay();};
  const blank=()=>{dailyReset();for(const id of SAVE_IDS)deleteSave(id);};
  const solo=()=>{NET.mode='solo';NET.id=1;NET.ws=null;NET.players.clear();NET.ready=false;};
  /* Herausforderung des Tages d mit eigenem Modus und eigenen Sonderregeln (Welt und Ausrüstung wie am Tag) */
  const run=(d,muts,mode)=>{day(d);startDaily(Object.assign(dailySetup(d),muts?{muts}:{},mode?{mode}:{}));boot();};
  const nextWave=()=>{G.waveState='inter';G.interT=0;step(1);};
  const clearWave=hold=>{enemies=[];G.queue=[];step(1);if(hold!==false)G.interT=1e6;};
  const kitNow=()=>JSON.stringify([Object.keys(inv.weapons).sort(),inv.cur,inv.throw,BUILD_LIST.map(b=>inv.mats[b]),PR.med,PR.cell,PR.cls,P.armor]);
  const fp=()=>{let h=0;for(let i=0;i<blocks.length;i+=61)h=(Math.imul(h,31)+blocks[i])|0;return h;};
  /* ebene Prüffläche hoch über der Welt */
  const AY=52,CX=WX>>1,CZ=WZ>>1;
  const place=()=>{P.x=CX+.5;P.z=CZ+.5;P.y=AY+1;P.vx=P.vy=P.vz=0;P.dashT=0;P.dead=false;yaw=0;pitch=0;kick=0;kickYaw=0;step(2);};
  const arena=()=>{
    for(let x=CX-12;x<=CX+12;x++)for(let z=CZ-12;z<=CZ+12;z++){gset(x,AY,z,B.BRICK);for(let y=AY+1;y<WY;y++)gset(x,y,z,0);}
    enemies=[];loot=[];projs=[];fires=[];G.interT=1e6;G.waveState='inter';G.queue=[];
    place();
  };
  const foe=(ty,dx,dz)=>{const e=makeEnemy(ty||'walker',P.x+dx,AY+1,P.z+dz,false,0);e.speed=0;e.dmg=0;e.cd=99;e.t2=e.t3=e.t4=99;e.hp=e.maxHp=1e6;enemies.push(e);return e;};
  /* fester Ersatz für Math.random(): gleiche Folge, zählt die Aufrufe */
  let calls=0;
  const fake=s=>{let a=s;calls=0;Math.random=()=>{calls++;a=(Math.imul(a,1103515245)+12345)&0x7fffffff;return a/0x80000000;};};
  const unfake=()=>{Math.random=realRandom;};
  SET.autosave=false;SET.name='Juna';

  /* ================= Tabellen und Datum ================= */
  T('tabellen: zehn sonderregeln, schlüssel, modi aus MODES abgeleitet',()=>{
    eq(MUT_ORDER.length,10);eq(LS.daily,'voxelstrike.daily');
    eq(MUT_ORDER.map(k=>MUTATORS[k].name).join(' | '),'Nur Kopfschüsse | Leichte Schwerkraft | Doppelte Bosse | Kein Automat | Sprengstoffwoche | Ewige Nacht | Zerbrechlich | Pazifist am Bau | Eine Variante | Schnelle Wellen');
    for(const k of MUT_ORDER)ok(MUTATORS[k].desc.length>10,'Beschreibung '+k);
    eq(dailyModes().join(),'waves,core,hardcore','heute spielbare Modi mit Wellen');
    MODES.core.soon=true;const noCore=dailyModes().join();delete MODES.core.soon;
    eq(noCore,'waves,hardcore','ein gesperrter Modus fällt weg');
    const withExp=dailyModes().join();
    ok(!MODES.expedition.soon&&!withExp.includes('expedition'),'Expedition hat keine Wellen');
    ok(!has(MODES,'daily')&&MODE_ORDER.length===4,'kein eigener Modus');
    ok(DAILY_KITS.length>=8&&DAILY_KITS.every(k=>k.w.every(id=>has(WEAPONS,id))),'Ausrüstungen kennen ihre Waffen');
    eq(typeof dailyNoDevices,'function');eq(dailyNoDevices(),false);
    return DAILY_KITS.length+' Ausrüstungen';
  });
  T('setup: allein aus dem datum, zwei verschiedene regeln, tag für tag anders',()=>{
    const a=dailySetup(D1),b=dailySetup(D1);
    eq(JSON.stringify(a),JSON.stringify(b),'zweimal gefragt');eq(a.seed,dailySeed(D1));ok(a.seed>0&&Number.isInteger(a.seed),'Seed');
    let n0=dayNum(D1),prev=null,modes=new Set(),muts=new Set(),kits=new Set();
    for(let i=0;i<120;i++){
      const S=dailySetup(dayOf(n0+i));
      ok(S.muts.length===2&&S.muts[0]!==S.muts[1]&&S.muts.every(k=>has(MUTATORS,k)),'zwei verschiedene Sonderregeln am '+S.date);
      ok(dailyModes().includes(S.mode)&&S.variant>=1&&S.variant<VARIANTS.length,'Modus und Variante am '+S.date);
      if(prev){ok(S.seed!==prev.seed,'Seed wechselt');ok(S.muts.join()!==prev.muts.join(),'Sonderregeln wechseln');ok(S.kit!==prev.kit,'Ausrüstung wechselt');}
      ok(S.mode!=='core'||!S.muts.includes('pacifist'),'Kernverteidigung ohne Bauverbot am '+S.date);prev=S;modes.add(S.mode);S.muts.forEach(k=>muts.add(k));kits.add(DAILY_KITS.indexOf(S.kit));
    }
    eq(modes.size,3,'alle drei Modi kommen vor');eq(muts.size,10,'alle Sonderregeln kommen vor');eq(kits.size,DAILY_KITS.length,'alle Ausrüstungen kommen vor');
    return a.mode+' · '+a.muts.join('+')+' · '+kitText(a);
  });
  T('datum: UTC, wechsel um mitternacht',()=>{
    day(D1,'23:59:59');eq(dailyToday(),D1);
    day(D2,'00:00:00');eq(dailyToday(),D2);
    day(D1,'00:00:00');eq(dailyToday(),D1);
    eq(dayOf(dayNum(D1)+1),D2);ok(validDay(D1)&&!validDay('2026-02-30')&&!validDay('heute')&&!validDay(''),'Datum prüfen');
    eq(fmtDay(D1),'09.12.2026');eq(weekday(D1),'Mittwoch');
    dailyNow=realNow;ok(/^\d{4}-\d\d-\d\d$/.test(dailyToday()),'echte Uhr');
    eq(dailyToday(),new Date().toISOString().slice(0,10),'heute nach UTC');
    return dailyToday();
  });

  /* ================= Derselbe Tag, der nächste Tag ================= */
  /* Ein Start samt der ersten zehn Wellen. noise = der Spieler verhält sich anders: andere Tageszeit, anderer Ort, andere Kills,
     verbrauchter freier Zufall – der Tag muss derselbe bleiben */
  const capture=noise=>{
    worldSeed=0;                                                      /* Welt entsteht in jedem Fall neu */
    if(noise)for(let i=0;i<137;i++)Math.random();
    startDaily();boot();
    const r={seed:worldSeed,fp:fp(),mode:G.mode,muts:G.muts.join(),kit:kitNow(),spawn:[P.x,P.y,P.z].map(r2).join(),hp:P.hp+'/'+maxHp(),waves:[]};
    if(noise)G.dayT=(G.dayT+.41)%1;
    for(let w=1;w<=10;w++){
      if(noise){for(let i=0;i<w*3;i++)Math.random();P.x=clamp(P.x+9,8,WX-8);P.z=clamp(P.z-7,8,WZ-8);P.y=surfaceFeet(Math.floor(P.x),Math.floor(P.z));}
      nextWave();eq(G.wave,w,'Welle');
      const q=G.queue.slice();
      const W={q:q.join(),ev:G.event,el:q.map((t,i)=>runRnd('elite',w,q.length-i)<.1?1:0).join(''),va:q.map((t,i)=>Math.floor(runRnd('variant',w,q.length-i)*10)).join(''),
        sup:JSON.stringify(dailySupply(w))};
      if(noise){wait(2.4);for(const e of enemies.slice(0,2))damageEnemy(e,1e7,false,0,0,NET.id);step(2);}
      P.hp=maxHp();
      clearWave();
      if(rule('relics')){W.rel=RL.pend.map(p=>p.c.join('/')).join('|');while(RL.pend.length){relicTake(RL.pend[0].c[0]);RL.pend.shift();}}
      if(noise)wait(1.2);
      r.waves.push(W);
    }
    return r;
  };
  let A=null,B2=null,C=null;
  T('gleicher tag: zwei unabhängige starts ergeben dieselbe welt, ausrüstung, regeln und dieselben zehn wellen',()=>{
    day(D1);blank();A=capture(0);
    blank();SET.name='Mika';localStorage.removeItem(LS.hs);          /* «anderer Browser»: leerer Speicher, anderer Name, anderes Verhalten */
    B2=capture(1);SET.name='Juna';
    for(const k of ['seed','fp','mode','muts','kit','spawn','hp'])eq(B2[k],A[k],k);
    eq(A.seed,dailySeed(D1)>>>0,'Seed der Welt');eq(A.mode,dailySetup(D1).mode);eq(A.muts,dailySetup(D1).muts.join());
    for(let w=0;w<10;w++)for(const k of ['q','ev','el','va','sup','rel'])eq(B2.waves[w][k],A.waves[w][k],'Welle '+(w+1)+' '+k);
    ok(A.waves.some(W=>W.ev),'unter zehn Wellen ist mindestens ein Wetter-Ereignis');
    ok(A.mode!=='hardcore'||A.waves.every(W=>W.rel&&W.rel.split('/').length>=3),'Reliktkarten nach jeder Welle');
    eq(Math.random,realRandom,'Math.random steht wieder');
    return A.mode+' · '+A.muts+' · Welle 1: '+A.waves[0].q+' · Wetter: '+A.waves.map(W=>W.ev||'-').join(' ');
  });
  T('nächster tag: alles anders',()=>{
    day(D2);C=capture(0);
    ok(C.seed!==A.seed&&C.fp!==A.fp,'andere Welt');ok(C.muts!==A.muts,'andere Sonderregeln');ok(C.kit!==A.kit,'andere Ausrüstung');
    eq(C.muts,dailySetup(D2).muts.join());
    const dq=C.waves.filter((W,i)=>W.q!==A.waves[i].q).length,ds=C.waves.filter((W,i)=>W.sup!==A.waves[i].sup).length;
    ok(dq>=8,'andere Wellen ('+dq+'/10)');ok(ds>=8,'andere Versorgungskisten ('+ds+'/10)');
    ok(C.waves.map(W=>W.ev).join()!==A.waves.map(W=>W.ev).join(),'anderes Wetter');
    eq(Object.keys(DAILY.list.days).sort().join(),D1+','+D2,'je Tag ein Eintrag');
    return C.mode+' · '+C.muts+' · Wellen anders: '+dq+'/10';
  });
  T('versorgungskiste: inhalt des tages, auch wenn sie erst in der nächsten welle landet',()=>{
    blank();run(D1,['rush'],'waves');
    eq(loot.length,0,'kein Gewehr am Startpunkt');
    nextWave();clearWave(false);
    const p=projs.find(q=>q.kind==='supply');ok(p&&p.dw===1,'Kiste merkt sich ihre Welle');
    ok(G.interT<=2,'Schnelle Wellen: '+G.interT);
    // Nur die Ladung dieses Abwurfs prüfen. Inzwischen kann ein Gegner eigene Beute verlieren.
    let n=0,previous;
    while(projs.includes(p)&&n++<600){previous=new Set(loot.map(l=>l.id));step(1);P.hp=maxHp();}
    const cargo=loot.filter(l=>!previous.has(l.id));
    ok(G.wave>=2,'die nächste Welle läuft schon');
    const exp=dailySupply(1),got=cargo.filter(l=>l.k==='weapon');
    eq(got.length,1,'eine Waffe in der Kiste');
    eq(JSON.stringify(got[0].w),JSON.stringify(exp[0].w),'Waffe der Kiste');
    eq(cargo.map(l=>l.k).join(),exp.map(l=>l.k).join(),'Inhalt der Kiste');
    eq(JSON.stringify(dailySupply(1)),JSON.stringify(exp),'zweimal gefragt');
    return weaponLabel(exp[0].w)+' + '+exp.slice(1).map(l=>l.k).join(',');
  });

  /* ================= Sonderregeln ================= */
  const shown=k=>{
    pauseGame();
    const scr=document.querySelector('[data-screen=pause]'),box=$('dailyPause');
    ok(!scr.classList.contains('hidden')&&!box.classList.contains('hidden'),'Pausenmenü zeigt die Herausforderung');
    ok(box.textContent.includes(MUTATORS[k].name),'«'+MUTATORS[k].name+'» steht im Pausenmenü');
    ok($('dailyHud').textContent.includes(MUTATORS[k].name)&&!$('dailyHud').classList.contains('hidden'),'… und im HUD');
    resumeGame();eq(state,'playing');
  };
  T('regel «nur kopfschüsse»: körper halb, kopf doppelt, gegner ohne kopf unverändert',()=>{
    run(D1,['heads'],'waves');arena();shown('heads');
    const e=foe('walker',0,-5),b=foe('bomber',3,-5),inst=inv.weapons.pistol;
    eq(mod('hitDmg',100,e,{head:false,inst}),50);eq(mod('hitDmg',100,e,{head:true,inst}),200);eq(mod('hitDmg',100,b,{head:false,inst}),100,'Sprengling hat keinen Kopf');
    let hp=e.hp;hitEnemy(e,80,false,[0,0,-1],e.x,e.y+1,e.z,inst,false);eq(hp-e.hp,40,'Körpertreffer');
    hp=e.hp;hitEnemy(e,80,true,[0,0,-1],e.x,e.y+1.8,e.z,inst,false);eq(hp-e.hp,160,'Kopftreffer');
    return '80 Schaden -> 40 Körper, 160 Kopf';
  });
  T('regel «leichte schwerkraft»: 60 % für spieler und gegner',()=>{
    run(D1,['lowgrav'],'waves');arena();shown('lowgrav');
    near(gravNow(),GRAV*.6,1e-9,'gravNow');
    const e=foe('walker',4,-4);e.y=AY+6;P.y=AY+6;P.vy=0;P.grounded=false;e.vy=0;e.gr=false;
    step(1,.02);
    near(P.vy,-GRAV*.6*.02,1e-6,'Spieler fällt');near(e.vy,-GRAV*.6*.02,1e-6,'Gegner fällt');
    return 'vy nach 20 ms: '+P.vy.toFixed(3)+' statt '+(-GRAV*.02).toFixed(3);
  });
  T('regel «doppelte bosse»: jede boss-welle bringt zwei',()=>{
    run(D1,['bosses'],'waves');shown('bosses');
    const b=w=>buildWaveQueue(w,1).filter(t=>ENEMY[t].boss).join();
    eq(b(5),'boss,boss');eq(b(10),'queen,queen');eq(b(15),'warden,warden');eq(b(4),'');
    const q=buildWaveQueue(5,1);ok(q.indexOf('boss')===3&&q[4]==='boss','beide Bosse nach den ersten drei Gegnern');
    ok(/zweimal/.test(mod('waveBanner','Boss-Welle: Koloss!',G.wave=5)),'Ansage');G.wave=0;
    return 'Welle 5: '+b(5)+' · 10: '+b(10)+' · 15: '+b(15);
  });
  T('regel «kein automat»: automaten sind aus',()=>{
    run(D1,['noshop'],'waves');arena();shown('noshop');
    gset(CX,AY+2,CZ-2,B.VENDOR);step(2);
    ok(look&&getB(look.x,look.y,look.z)===B.VENDOR,'Blick auf den Automaten');
    interact();ok(!invOpen&&state==='playing','E öffnet nichts');
    ok(/ausser Betrieb/.test(promptExtra()),'Hinweis: '+promptExtra());
    for(const it of SHOP)ok(/Kein Automat/.test(mod('shopLock',null,it.k)||''),'Artikel '+it.k+' gesperrt');
    gset(CX,AY+2,CZ-2,0);
    return SHOP.length+' Artikel gesperrt';
  });
  T('regel «sprengstoffwoche»: doppelte würfe, +30 % radius',()=>{
    run(D1,['boom'],'waves');shown('boom');
    const K=dailySetup(D1).kit;
    for(const k of THROW_ORDER){eq(throwMax(k),(THROW[k].max+perk('boom'))*2,'Platz für '+k);eq(inv.throw[k],(K.thr[k]|0)*2,'Start mit '+k);}
    near(mod('projOpts',{r:5,dmg:150,bp:.75},'grenade').r,6.5,1e-9,'Radius Granate');
    eq(mod('projOpts',{r:0,dmg:110,bp:0},'xbolt').r,0,'Bolzen ohne Radius');
    arena();inv.thr='frag';inv.throw.frag=2;launchProj('grenade',[P.x,P.y+1.5,P.z],[0,2,-8],{dmg:150,r:PROJ.grenade.r,bp:PROJ.grenade.bp});
    near(projs[projs.length-1].r,PROJ.grenade.r*1.3,1e-9,'geworfene Granate');
    return 'Granaten bis '+throwMax('frag')+', Radius '+PROJ.grenade.r+' -> '+projs[projs.length-1].r;
  });
  T('regel «ewige nacht»: es bleibt nacht',()=>{
    run(D1,['night'],'waves');shown('night');
    eq(G.dayT,.75,'Mitternacht beim Start');G.interT=1e6;wait(40);eq(G.dayT,.75,'nach 40 s');
    ok(Math.sin(G.dayT*Math.PI*2)<0,'Nacht');ok(mod('waveNight',false,1)&&mod('waveNight',false,9),'jede Welle zählt als Nachtwelle');
    return 'Uhr steht auf '+Math.round((G.dayT*24+6)%24)+' Uhr';
  });
  T('regel «zerbrechlich»: 50 leben, doppelter schild',()=>{
    run(D1,['fragile'],'waves');shown('fragile');
    eq(maxHp(),50);eq(maxArmor(),200);eq(P.hp,50,'Start mit 50 Leben');
    P.armor=0;applyLoot({k:'armor'});applyLoot({k:'armor'});applyLoot({k:'armor'});applyLoot({k:'armor'});eq(P.armor,140,'Schild über 100');
    healPlayer(999);eq(P.hp,50,'Heilung endet bei 50');
    return maxHp()+' Leben, '+maxArmor()+' Schild';
  });
  T('regel «pazifist am bau»: kein geschütz, andere blöcke schon',()=>{
    run(D2,['pacifist'],'waves');arena();shown('pacifist');     /* Ausrüstung von D2 enthält ein Geschütz */
    eq(dailySetup(D2).kit.turret,1,'Tag mit Geschütz in der Ausrüstung');eq(inv.mats[B.TURRET],0,'ohne Geschütz');ok(inv.mats[B.METAL]>=18,'dafür Metall');
    eq(dailyNoDevices(),true);ok(/Pazifist/.test(mod('shopLock',null,'turret')),'Geschütz am Automaten gesperrt');eq(mod('shopLock',null,'ammo'),null,'Munition bleibt');
    inv.mats[B.TURRET]=2;pitch=-.9;build.on=true;build.shape=0;build.mat=BUILD_LIST.indexOf(B.TURRET);step(2);
    ok(build.cells.length===1,'Bauplatz gefunden');
    const b0=G.stats.built;firing=true;build.cd=0;step(3);firing=false;
    eq(inv.mats[B.TURRET],2,'Geschütz bleibt im Rucksack');eq(G.stats.built,b0,'nichts gebaut');eq(turrets.size,0,'kein Geschütz in der Welt');
    eq(mod('canPlace',true,B.PLANK),true);
    build.mat=BUILD_LIST.indexOf(B.PLANK);build.cd=0;step(1);firing=true;step(2);firing=false;build.on=false;
    ok(G.stats.built>b0,'Holz lässt sich setzen');
    return 'Geschütz gesperrt, Holz gesetzt ('+(G.stats.built-b0)+')';
  });
  T('regel «eine variante»: alle gegner dieselbe',()=>{
    run(D1,['variant'],'waves');arena();shown('variant');
    const v=DAILY.cur.variant;ok(v>=1&&v<VARIANTS.length,'Variante des Tages');
    ok($('dailyPause').textContent.includes(VARIANTS[v].name+'-Gegner'),'Pausenmenü nennt die Variante');
    G.wave=1;
    for(let i=0;i<40;i++){const e=makeEnemy(ENEMY_TYPES[i%6],8+i*6,30,8+i*5,false);eq(e.v,v,'Gegner '+i);}
    eq(makeEnemy('boss',CX,AY+1,CZ,false).v,0,'Bosse bleiben ohne Variante');
    G.wave=0;
    return 'alle '+VARIANTS[v].name;
  });
  T('regel «schnelle wellen»: keine pause',()=>{
    run(D1,['rush'],'waves');shown('rush');
    eq(G.interT,MODES.waves.firstT,'Zeit vor der ersten Welle bleibt');
    nextWave();clearWave(false);ok(G.interT<=2&&G.interT>0,'Pause '+G.interT);
    const w=G.wave;wait(2.2);eq(G.wave,w+1,'nächste Welle nach 2 s');
    return 'Pause 2 s statt '+MODES.waves.interT+' s';
  });

  /* ================= Wertung ================= */
  /* paid = was die Herausforderung über profGain() gutschreibt (das Profil selbst zahlt daneben Wellen und Erfolge aus) */
  const paid=[],pg=profGain,dc=dailyClose;let closing=false;
  T('wertung: nur der erste versuch zählt, weitere sind training',()=>{
    blank();profReset();profGain=n=>{if(closing&&n>0)paid.push(n);pg(n);};dailyClose=d=>{closing=true;try{return dc(d);}finally{closing=false;}};
    const d='2027-01-10';
    run(d);ok(DAILY.rated,'erster Start ist gewertet');eq(PR.cls,'rekrut');
    let e=dailyEntry(d);ok(e&&!e.done&&e.s===0,'Eintrag ab dem Start');
    G.wave=3;G.score=5400;G.kills=21;G.stats.time=191;fire('waveClear',3,false);
    eq(e.s,5400,'Zwischenstand nach der Welle');ok(!e.done,'noch offen');
    G.score=6100;endGame();
    eq(e.done,1);eq(e.s,6100);eq(e.w,3);eq(e.t,191);eq(e.n,'Juna');eq(e.mk,12,'10 Marken + 2 für den ersten Tag der Serie');
    eq(paid.join(),'12','über profGain gutgeschrieben');ok(PROF.marks>=12&&JSON.parse(localStorage.getItem(LS.prof)).marks===PROF.marks,'Marken liegen im Profil');
    ok(/Herausforderung10\.01\.2027 · gewertet/.test($('overStats').textContent)&&/Serie1 Tag in Folge/.test($('overStats').textContent)&&/Marken für die Herausforderung\+12/.test($('overStats').textContent),'Abrechnung: '+$('overStats').textContent);
    ok(!$('dailyOver').classList.contains('hidden')&&$('dailyOver').querySelector('input').value.length>=20,'Ergebnis-Code in der Abrechnung');
    /* zweiter Versuch am selben Tag */
    run(d);ok(!DAILY.rated,'zweiter Start ist Training');ok($('dailyHud').textContent.includes('Training'),'HUD sagt Training');
    G.wave=9;G.score=99000;fire('waveClear',9,false);endGame();
    e=dailyEntry(d);eq(e.s,6100,'gewertetes Ergebnis bleibt');eq(e.tb,99000,'bestes Training');eq(e.tw,9);eq(e.mk,12);eq(paid.join(),'12','Training bringt keine Marken der Herausforderung');
    ok(/10\.01\.2027 · Training/.test($('overStats').textContent)&&/Gewerteter Versuch6.100 Punkte/.test($('overStats').textContent),'Abrechnung nennt das Training');ok($('dailyOver').classList.contains('hidden'),'kein Code fürs Training');
    eq(dailyRows(d).length,1);eq(dailyRows(d)[0].s,6100);eq(Object.keys(DAILY.list.days).length,1);
    eq(JSON.parse(localStorage.getItem(LS.daily)).days[d].s,6100,'liegt im Speicher');
    return 'gewertet 6100, Training 99000 zählt nicht';
  });
  T('serie und bestwert: tage in folge, 2 marken je tag',()=>{
    const play=(d,score)=>{run(d);ok(DAILY.rated,d+' gewertet');G.wave=2;G.score=score;endGame();return dailyEntry(d).mk;};
    eq(dailyStreak('2027-01-10'),1);
    day('2027-01-11');eq(dailyStreak(),1,'heute noch offen: Serie läuft bis gestern');
    eq(play('2027-01-11',900),14);eq(dailyStreak(),2);
    eq(play('2027-01-12',15000),16);eq(dailyStreak(),3);
    day('2027-01-14');eq(dailyStreak(),0,'ein Tag ausgelassen');
    eq(play('2027-01-14',700),12);eq(dailyStreak(),1);
    eq(paid.join(),'12,14,16,12','12 vom ersten Tag, dann 14, 16 und nach der Lücke wieder 12');
    const b=dailyBest();eq(b.s,15000);eq(b.d,'2027-01-12');
    DAILY.list.days['2027-01-13']={n:'x',s:1,w:1,t:1,k:0,m:'waves',ts:1,done:1,mk:0,tb:0,tw:0};
    eq(dailyStreak(),5,'Lücke geschlossen: fünf Tage');delete DAILY.list.days['2027-01-13'];
    for(let i=0;i<30;i++)DAILY.list.days[dayOf(dayNum('2027-02-01')+i)]={n:'x',s:1,w:1,t:1,k:0,m:'waves',ts:1,done:i<29?1:0,mk:0,tb:0,tw:0};
    eq(dailyClose('2027-03-02'),10+2*15,'Serienbonus endet bei 15 Tagen');
    return 'Marken '+paid.join(', ')+' · Bestwert '+b.s;
  });
  T('offener eintrag: zählt mit dem letzten stand, sobald er sich nicht mehr fortsetzen lässt',()=>{
    blank();const d='2027-04-01';
    run(d,null,'waves');G.wave=4;G.score=3300;fire('waveClear',4,false);
    ok(saveGame('run',true),'unterbrochen');
    state='menu';dailySweep();ok(!dailyEntry(d).done,'unterbrochener Versuch bleibt offen');
    deleteSave('run');dailySweep();
    eq(dailyEntry(d).done,1,'ohne Stand abgeschlossen');eq(dailyEntry(d).s,3300);eq(dailyEntry(d).mk,12);
    return 'abgeschlossen mit 3300 Punkten';
  });

  /* ================= Ergebnis-Code ================= */
  T('code: hin und zurück, anderer browser',()=>{
    blank();const d='2027-05-20';
    SET.name='Jürg Müller';run(d);G.wave=17;G.score=123456;G.stats.time=1834;endGame();SET.name='Juna';
    const code=$('dailyOver').querySelector('input').value,r=dailyReadCode(code);
    eq(JSON.stringify(r),JSON.stringify({d,n:'Jürg Müller',s:123456,w:17,t:1834}));
    ok(/^[2-9A-HJ-NP-Z]{5}(-[2-9A-HJ-NP-Z]{1,5})+$/.test(code),'nur gut abtippbare Zeichen: '+code);ok(!/[01IO]/.test(code),'ohne 0, 1, I, O');
    blank();                                                         /* «anderer Browser» mit leerer Liste */
    const a=dailyAddCode(code);ok(a.ok,a.msg);
    eq(JSON.stringify(dailyRows(d)),JSON.stringify([{me:false,open:false,n:'Jürg Müller',s:123456,w:17,t:1834}]));
    ok(dailyAddCode(' '+code.toLowerCase().replace(/-/g,' ')+' ').msg.includes('schon in der Liste'),'klein und mit Leerzeichen gelesen, doppelt erkannt');
    eq(JSON.parse(localStorage.getItem(LS.daily)).fr[d].length,1,'liegt im Speicher');
    /* eigener Lauf daneben: Liste sortiert nach Punkten */
    run(d);G.wave=20;G.score=200000;endGame();
    eq(dailyRows(d).map(q=>q.n+(q.me?'*':'')).join(),'Juna*,Jürg Müller');
    ok(/eigener Code/.test(dailyAddCode($('dailyOver').querySelector('input').value).msg),'eigener Code');
    for(const q of [{d,n:'A',s:0,w:0,t:0},{d:'2031-07-04',n:'ÄÖÜäöü 12345 xy',s:268435455,w:1023,t:65535},{d,n:'',s:7,w:1,t:9}]){
      const c=dailyCode(q),b=dailyReadCode(c);
      eq(JSON.stringify(b),JSON.stringify({d:q.d,n:cleanName(q.n),s:q.s,w:q.w,t:q.t}),'Code '+c);
    }
    return code+' ('+code.replace(/-/g,'').length+' Zeichen)';
  });
  T('code: verändert, anderes datum, unsinn -> verständliche ablehnung',()=>{
    const d='2027-05-20',code=dailyCode({d,n:'Rahel',s:48210,w:11,t:902}),raw=code.replace(/-/g,'');
    let n=0;
    for(let i=0;i<raw.length;i++)for(let k=1;k<32;k+=5){                /* jedes Zeichen gegen sechs andere getauscht */
      const c=raw.slice(0,i)+CODE_ABC[(CODE_ABC.indexOf(raw[i])+k)%32]+raw.slice(i+1),r=dailyReadCode(c);
      ok(r.err,'veränderter Code angenommen: '+c);ok(/Prüfsumme|Spielversion/.test(r.err),'Meldung: '+r.err);n++;
    }
    const sw=raw.slice(0,6)+raw[7]+raw[6]+raw.slice(8);
    ok(raw[6]===raw[7]||dailyReadCode(sw).err,'Zeichendreher');
    ok(/zu kurz/.test(dailyReadCode(raw.slice(0,12)).err),'abgeschnitten');ok(dailyReadCode(raw.slice(0,-1)).err,'ein Zeichen fehlt');ok(dailyReadCode(raw+'A').err,'ein Zeichen zu viel');
    ok(/«O»/.test(dailyReadCode('O'+raw.slice(1)).err)&&/0 und 1/.test(dailyReadCode('0'+raw.slice(1)).err),'verwechselbare Zeichen');
    ok(/einfügen/.test(dailyReadCode('  ').err),'leer');ok(dailyReadCode(null).err&&dailyReadCode('<script>').err,'Unsinn');
    const before=JSON.stringify(DAILY.list);
    let r=dailyAddCode(raw.slice(0,8)+(raw[8]==='A'?'B':'A')+raw.slice(9));ok(!r.ok&&/Prüfsumme/.test(r.msg),r.msg);
    day('2027-05-21');r=dailyAddCode(code);
    ok(!r.ok&&r.msg.includes('20.05.2027')&&r.msg.includes('21.05.2027'),'anderes Datum: '+r.msg);
    eq(JSON.stringify(DAILY.list),before,'Liste unverändert');
    day(d);r=dailyAddCode(code);ok(r.ok&&/Rahel/.test(r.msg),r.msg);
    r=dailyAddCode(dailyCode({d,n:'Rahel',s:50000,w:12,t:950}));ok(r.ok,'neues Ergebnis desselben Namens ersetzt das alte');
    eq(DAILY.list.fr[d].filter(q=>q.n==='Rahel').length,1);eq(DAILY.list.fr[d].find(q=>q.n==='Rahel').s,50000);
    return n+' veränderte Codes abgelehnt';
  });

  /* ================= Spielstand ================= */
  T('spielstand: unterbrechen und fortsetzen, kein zweites laden – auch über «überleben»',()=>{
    blank();const d='2027-06-03';
    run(d,['boom','fragile'],'waves');ok(DAILY.rated,'gewertet');
    eq(MODES.waves.saves,'free');eq(rule('saves'),'suspend','Regel der Herausforderung');
    SET.autosave=true;nextWave();clearWave();SET.autosave=false;
    ok(readSave('run')&&!readSave('auto'),'Autosave landet in der unterbrochenen Runde');
    nextWave();clearWave();eq(G.wave,2);
    G.score=4321;inv.throw.frag=9;P.armor=180;P.hp=40;
    const a1=runRnd('probe',2),a2=runRnd('probe',2);ok(a1!==a2,'Strom läuft weiter');
    nextWave();eq(G.wave,3);                                          /* mitten in Welle 3 unterbrechen */
    const q3=G.queue.join(),b1=runRnd('probe',3);
    eq(saveGame('1',true),false,'freie Plätze gibt es nicht');ok(saveGame('run',true),'unterbrechen');
    const a3=runRnd('probe',2),sv=readSave('run');
    ok(sv&&sv.mode==='waves'&&sv.ext.daily.d===d&&sv.ext.daily.r===1&&sv.ext.daily.m.join()==='boom,fragile','Herausforderung liegt im Stand');
    ok(has(sv.ext.daily.rs,'probe:2')&&has(sv.ext.daily.rs,'probe:3'),'Stand der Zufallsströme liegt im Stand');
    ok(dailySuspended(d),'als unterbrochen erkannt');eq(latestSave().ts,sv.ts,'«Fortsetzen» im Hauptmenü findet ihn');
    startSolo('waves');boot();eq(G.daily,'','dazwischen ein gewöhnliches Spiel');ok(readSave('run'),'der Stand bleibt liegen');
    loadSlot('run');boot();
    eq(G.daily,d);eq(G.muts.join(),'boom,fragile');ok(DAILY.rated,'weiter gewertet');eq(G.mode,'waves');eq(G.wave,2,'laufende Welle beginnt neu');eq(G.score,4321);
    eq(maxHp(),50);near(P.hp,40,.5,'Leben');eq(P.armor,180,'Schild über 100 bleibt');eq(inv.throw.frag,9,'Würfe über dem gewöhnlichen Platz bleiben');
    eq(runRnd('probe',2),a3,'Strom einer überstandenen Welle läuft weiter');eq(runRnd('probe',3),b1,'Strom der abgebrochenen Welle beginnt neu');
    nextWave();eq(G.queue.join(),q3,'Welle 3 ist dieselbe');
    eq(readSave('run'),null,'Stand ist nach dem Fortsetzen gelöscht');ok(!dailySuspended(d),'nicht mehr unterbrochen');
    G.score=7;loadSlot('run');eq(G.score,7,'zweites Laden ändert nichts');eq(state,'playing');
    eq(Object.keys(DAILY.list.days).join(),d,'weiterhin ein Eintrag');
    G.score=5000;endGame();eq(dailyEntry(d).s,5000);eq(dailyEntry(d).done,1);
    return 'Welle 2, 4321 Punkte fortgesetzt';
  });
  T('spielstand: training bleibt training, ende der runde löscht den stand',()=>{
    const d='2027-06-03';
    run(d,null,'waves');ok(!DAILY.rated,'Training');nextWave();clearWave();ok(saveGame('run',true),'unterbrechen');
    ok(!dailySuspended(d),'ein Training gilt nicht als unterbrochener gewerteter Versuch');
    loadSlot('run');boot();ok(G.daily===d&&!DAILY.rated,'Training fortgesetzt');
    ok(saveGame('run',true),'nochmals unterbrechen');endGame();eq(readSave('run'),null,'Game Over löscht den Stand');
    return 'ok';
  });

  /* ================= Ausserhalb der Herausforderung ================= */
  T('ausserhalb: regeln und rechenwerte wie vorher',()=>{
    blank();solo();startSolo('waves');boot();arena();
    eq(G.daily,'');eq(G.muts.length,0);eq(rule('saves'),'free');eq(gravNow(),GRAV);eq(maxHp(),100);eq(maxArmor(),100);eq(throwMax('frag'),THROW.frag.max);
    eq(kitNow(),JSON.stringify([['pick','pistol'],'pistol',{frag:2,molotov:1,frost:0},BUILD_LIST.map(b=>b===B.PLANK?24:(b===B.BRICK?12:(b===B.PAD?2:b===B.LAMP?6:0))),1,0,'rekrut',0]),'Startausrüstung');
    ok($('dailyHud').classList.contains('hidden')&&$('dailyPause').classList.contains('hidden'),'HUD und Pausenmenü ohne Herausforderung');
    const e=foe('walker',0,-5);
    eq(mod('hitDmg',100,e,{head:false}),100);eq(mod('hitDmg',100,e,{head:true}),100);
    eq(mod('canPlace',true,B.TURRET),true);eq(dailyNoDevices(),false);eq(mod('shopLock',null,'turret'),null);eq(mod('shopLock',null,'ammo'),null);
    eq(mod('projOpts',{r:5,dmg:1,bp:0},'grenade').r,5);eq(mod('interT',15,3),15);eq(mod('waveNight',true,3),true);eq(mod('waveNight',false,7),false);
    eq(JSON.stringify(mod('eventCtx',[4,true],6)),'[4,true]');const it=[{k:'ammo'}];eq(mod('supplyLoot',it,{}),it,'Kiste unverändert');
    eq(buildWaveQueue(5,1).filter(t=>ENEMY[t].boss).length,1);
    G.dayT=.2;wait(5);ok(G.dayT>.2,'die Uhr läuft');
    ok(saveGame('1',true)&&readSave('1'),'freie Spielstände');eq(readSave('1').ext.daily,undefined,'nichts im Stand');deleteSave('1');
    gset(CX,AY+2,CZ-2,B.VENDOR);step(2);interact();ok(invOpen,'Automat öffnet');closeInventory();gset(CX,AY+2,CZ-2,0);
    startSolo('waves');ok(loot.some(l=>l.k==='weapon'&&l.w.id==='rifle'),'Gewehr am Startpunkt');
    eq(Object.keys(DAILY.list.days).length,0,'kein Eintrag in der Tagesliste');
    return 'ok';
  });
  T('ausserhalb: wellen, varianten, wetter und relikte würfeln wie vorher mit Math.random()',()=>{
    solo();startSolo('waves');boot();G.event='';
    /* Stand vor #13, Zeile für Zeile */
    const refQueue=(w,n)=>{
      const night=Math.sin(G.dayT*Math.PI*2)<0;
      const q=[],types=Object.keys(WAVE_WEIGHT).filter(t=>ENEMY[t].from<=w),weights=types.map(t=>WAVE_WEIGHT[t]*(t==='phantom'&&night?3:1));
      let budget=mod('waveBudget',(7+w*4.5)*(1+.6*(n-1))*rule('budgetMul'),w,n);
      if(w%5===0)budget*=.6;
      while(budget>0&&q.length<140){const t=types[weightedIndex(weights)],k=ENEMY[t].pack||1;for(let i=0;i<k;i++)q.push(t);budget-=ENEMY[t].cost*k;}
      if(w%5===0)q.splice(Math.min(3,q.length),0,bossOfWave(w));
      return mod('waveQueue',q,w,n);
    };
    const refVar=(x,z)=>{
      const v=(BIOMES[biomeAt(Math.floor(x),Math.floor(z))]||BIOMES[0]).variant;
      if(v)return Math.random()<.7?v:0;
      const wv=waveVariant(G.wave);
      return wv&&Math.random()<Math.min(.5,.14+.04*(G.wave-rule('variantFrom')))?wv:0;
    };
    const refEvent=w=>{
      const rnd=Math.random;
      if(!rule('waves')||w<WX_FROM||w%5===0||rnd()>=WX_CHANCE)return '';
      const bi=biomeAt(P.x,P.z),night=Math.sin((G.dayT+Math.max(0,G.interT)/DAY_LENGTH)*Math.PI*2)<-.3;
      return EVENT_IDS[weightedIndex(EVENT_IDS.map(id=>{const E=EVENTS[id];return E.night?(night?3:0):(E.biome.includes(bi)?3:1);}),rnd)];
    };
    const refRelic=w=>{
      const free=k=>(PR.relics[k]|0)<RELICS[k].max,n=3+clamp(PR.relics.pact|0,0,RELICS.pact.max),boss=w%5===0,out=[];
      if(w%3===0){const cs=RELIC_ORDER.filter(k=>RELICS[k].curse&&free(k));if(cs.length)out.push(pickRandom(cs));}
      let pool=RELIC_ORDER.filter(k=>!RELICS[k].curse&&free(k)&&(!boss||RELICS[k].rar>=1));
      for(let pass=0;pass<2;pass++){
        while(out.length<n&&pool.length)out.push(pool.splice(weightedIndex(pool.map(k=>RELIC_WEIGHT[RELICS[k].rar])),1)[0]);
        pool=RELIC_ORDER.filter(k=>!RELICS[k].curse&&free(k)&&!out.includes(k));
      }
      for(let i=out.length-1;i>0;i--){const j=(Math.random()*(i+1))|0,t=out[i];out[i]=out[j];out[j]=t;}
      return out;
    };
    /* beide mit derselben Zufallsfolge: gleiches Ergebnis und gleich viele Aufrufe */
    const same=(name,a,b,s)=>{fake(s);const x=JSON.stringify(a()),ca=calls;fake(s);const y=JSON.stringify(b()),cb=calls;unfake();eq(x,y,name+' (Folge '+s+')');eq(ca,cb,name+': Aufrufe von Math.random()');return ca;};
    let n=0;
    try{
      for(const dt of [.1,.7])for(let w=1;w<=14;w++){G.dayT=dt;n+=same('Welle '+w,()=>buildWaveQueue(w,1),()=>refQueue(w,1),w*7+3);}
      for(const w of [1,5,9]){G.wave=w;n+=same('Varianten Welle '+w,()=>{const l=[];for(let i=0;i<300;i++)l.push(rollVariant(9+i*.8,240-i*.7));return l;},()=>{const l=[];for(let i=0;i<300;i++)l.push(refVar(9+i*.8,240-i*.7));return l;},w+11);}
      G.wave=0;
      for(const dt of [.2,.8])for(let s=1;s<=40;s++){G.dayT=dt;n+=same('Wetter',()=>[3,4,6,7,8,9,11].map(w=>rollEvent(w)),()=>[3,4,6,7,8,9,11].map(refEvent),s*13);}
      fake(5);const v=runRnd('elite',3,5),c1=calls;fake(5);const v2=Math.random();unfake();eq(v,v2,'runRnd ist Math.random()');eq(c1,1,'genau ein Aufruf');
      eq(runGen('queue',3),realRandom,'runGen gibt Math.random');eq(Object.keys(DAILY.rs).length,0,'kein Strom angelegt');
      solo();startSolo('hardcore');boot();
      for(let w=1;w<=12;w++)n+=same('Relikte Welle '+w,()=>relicRoll(w),()=>refRelic(w),w*5+1);
    }finally{unfake();}
    return n+' Zufallszahlen im Gleichschritt';
  });
  T('nur einzelspieler: beim hosten und im gehosteten stand keine herausforderung',()=>{
    blank();const d='2027-07-01';day(d);
    const out=[];NET.mode='host';NET.id=1;NET.ws={readyState:1,send:s=>out.push(s),close(){}};
    DAILY.next=dailySetup(d);beginRun(DAILY.next.seed,null,DAILY.next.mode);boot();
    eq(G.daily,'','Host ohne Herausforderung');eq(DAILY.next,null);eq(Object.keys(DAILY.list.days).length,0,'kein Eintrag');
    solo();run(d,null,'waves');nextWave();clearWave();ok(saveGame('run',true),'unterbrochen');const sv=readSave('run');
    NET.mode='host';NET.ws={readyState:1,send:s=>out.push(s),close(){}};
    beginRun(sv.seed>>>0,sv);boot();
    eq(G.daily,'','gehosteter Stand läuft als gewöhnliches Spiel');eq(G.wave,1);eq(readSave('run'),null,'der Stand ist verbraucht');
    solo();
    startDaily();ok(NET.mode==='solo'&&G.daily===d,'startDaily() ist immer Einzelspieler');
    return 'ok';
  });

  /* ================= Oberfläche ================= */
  T('oberfläche: karte im hauptmenü, bildschirm, mitternacht, code-feld, start',()=>{
    blank();solo();const d='2027-08-15',d2='2027-08-16',S=dailySetup(d),S2=dailySetup(d2);day(d,'23:59:30');
    const card=$('dailyCard'),scr=document.querySelector('[data-screen=daily]'),tick=()=>{card._sig='';DAILY.chk=-1e9;fire('frame',.016);};
    ok(card&&card.closest('[data-screen=main]')&&card.tagName==='BUTTON','Karte im Hauptmenü');
    state='menu';showScreen('main');tick();
    for(const t of [fmtDay(d),MODES[S.mode].name,MUTATORS[S.muts[0]].name,MUTATORS[S.muts[1]].name,'Tägliche Herausforderung','versuch ist offen'])ok(card.textContent.toLowerCase().includes(t.toLowerCase()),'Karte zeigt «'+t+'»: '+card.textContent);
    card.click();ok(!scr.classList.contains('hidden'),'Bildschirm «Herausforderung»');
    const body=$('dailyBody');
    for(const t of [kitText(S),MODES[S.mode].name,MUTATORS[S.muts[0]].name,mutDesc(S.muts[1],S),'Rekrut','Tagesliste','Serie'])ok(body.textContent.includes(t),'Bildschirm zeigt «'+t+'»');
    ok(scr.textContent.includes(fmtDay(d))&&/Mitternacht UTC/.test(scr.textContent),'Datum und Wechsel');
    eq($('dailyGo').textContent,'Gewerteten Versuch starten');
    /* Code eines Freundes über das Feld */
    const send=v=>{$('dailyCodeIn').value=v;$('dailyCodeIn').form.dispatchEvent(new Event('submit',{cancelable:true}));};
    send('ABCDE-FGHJK-LMNPQ-RSTUV');ok(scr.querySelector('.daily-msg.err')&&/Prüfsumme/.test(scr.querySelector('.daily-msg').textContent),'Meldung bei falschem Code');
    send(dailyCode({d,n:'Timo',s:31400,w:9,t:701}));
    ok(scr.querySelector('.daily-msg.ok'),'Meldung bei gültigem Code');ok(/Timo/.test(scr.querySelector('.daily-table').textContent)&&/31.400/.test(scr.querySelector('.daily-table').textContent),'Freund steht in der Tagesliste');
    /* Mitternacht bei offenem Bildschirm */
    day(d2,'00:00:05');tick();
    ok(scr.textContent.includes(fmtDay(d2))&&!scr.textContent.includes(fmtDay(d)),'Bildschirm wechselt auf den neuen Tag');
    ok(card.textContent.includes(fmtDay(d2))&&card.textContent.includes(MUTATORS[S2.muts[0]].name),'Karte wechselt auf den neuen Tag');
    ok(!/Timo/.test($('dailyBody').textContent),'Liste des neuen Tages ist leer');
    /* Start über den Knopf, danach Training */
    $('dailyGo').click();eq(state,'loading');boot();ok(G.daily===d2&&DAILY.rated&&NET.mode==='solo','gewerteter Versuch läuft');
    eq(Object.keys(inv.weapons).sort().join(),['pick','pistol'].concat(S2.kit.w).sort().join(),'Ausrüstung des Tages');eq(PR.cls,'rekrut');
    G.wave=6;G.score=20500;G.stats.time=444;endGame();
    state='menu';openDaily();
    eq($('dailyGo').textContent,'Training starten');ok(/20.500/.test(scr.querySelector('.daily-table').textContent)&&/\(du\)/.test(scr.querySelector('.daily-table').textContent),'eigenes Ergebnis in der Liste');
    ok(scr.querySelector('.daily-code input').value===dailyCode(Object.assign({d:d2},dailyEntry(d2))),'eigener Code zum Kopieren');
    tick();ok(/Heute gewertet/.test(card.textContent)&&/20.500/.test(card.textContent),'Karte zeigt das Ergebnis');
    scr.querySelector('[data-back]').click();ok(scr.classList.contains('hidden')&&!document.querySelector('[data-screen=main]').classList.contains('hidden'),'zurück ins Hauptmenü');
    /* unterbrochener Versuch: der Knopf setzt fort */
    day('2027-08-17');openDaily();$('dailyGo').click();boot();nextWave();clearWave();G.score=880;saveGame('run',true);
    state='menu';openDaily();eq($('dailyGo').textContent,'Gewerteten Versuch fortsetzen');
    $('dailyGo').click();boot();ok(G.daily==='2027-08-17'&&DAILY.rated&&G.score>=880,'fortgesetzt');endGame();
    return 'ok';
  });

  /* ================= Aufräumen ================= */
  T('aufräumen: tagesliste, profil, spielstände und bestwerte des prüflaufs entfernt',()=>{
    dailyNow=realNow;profGain=pg;dailyClose=dc;Math.random=realRandom;
    PF.dirty=false;PF.hold=true;                                      /* nichts schreibt das Profil mehr zurück */
    profSet(null);DAILY.list=dailyClean(null);localStorage.clear();
    for(const k in keep)if(k!==LS.prof&&k!==LS.daily)localStorage.setItem(k,keep[k]);
    eq(localStorage.getItem(LS.daily),null,'keine Tagesliste mehr im Speicher');eq(localStorage.getItem(LS.prof),null,'kein Profil mehr im Speicher');
    eq(readSave('run'),null,'keine unterbrochene Runde');
    return 'Speicher wie vorher, '+Object.keys(keep).filter(k=>k!==LS.prof&&k!==LS.daily).length+' fremde Einträge behalten';
  });
  o.textContent=L.join('\n')+'\nJS-FEHLER:\n'+__err.join('\n');
},800));
