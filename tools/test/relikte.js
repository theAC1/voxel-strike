/* Hardcore-Modus und Relikte (Issue #4): Abnahmepunkte im Einzelspieler und als Mehrspieler-Schleife.
   Aufruf: tools/test/run.sh relikte.js dump x 30000 */
window.isPointerLocked=()=>true;
window.addEventListener('load',()=>setTimeout(()=>{
  const o=document.getElementById('__out'),L=[];
  const log=(...a)=>L.push(a.join(' '));
  const step=(n,dt)=>{for(let i=0;i<n;i++){time+=dt||.033;simUpdate(dt||.033);}};
  const T=(name,fn)=>{try{const r=fn();log('OK  '+name+(r!==undefined?' -> '+r:''));}catch(e){log('ERR '+name+': '+e.message+' | '+String(e.stack).split('\n').slice(1,4).join(' < '));}};
  const ok=(c,msg)=>{if(!c)throw new Error(msg||'Bedingung verletzt');};
  const eq=(a,b,msg)=>{if(a!==b)throw new Error((msg||'Wert')+': erwartet '+JSON.stringify(b)+', ist '+JSON.stringify(a));};
  const near=(a,b,tol,msg)=>{if(!(Math.abs(a-b)<=tol))throw new Error((msg||'Wert')+': erwartet '+b+' ±'+tol+', ist '+a);};
  /* Ebene Prüffläche hoch über der Welt: Gegner und Spieler stehen auf gleicher Höhe, nichts verdeckt die Sicht */
  const AY=52;
  const place=()=>{const cx=WX>>1,cz=WZ>>1;P.x=cx+.5;P.z=cz+.5;P.y=AY+1;P.vx=P.vy=P.vz=0;P.dashT=0;P.dashCd=0;P.dead=false;yaw=0;pitch=0;kick=0;kickYaw=0;
    P.grapple.on=false;P.grapple.cd=0;P.burnT=P.poisonT=P.slowT=0;step(2);};
  const arena=()=>{
    const cx=WX>>1,cz=WZ>>1;
    for(let x=cx-16;x<=cx+16;x++)for(let z=cz-16;z<=cz+16;z++){gset(x,AY,z,B.BRICK);for(let y=AY+1;y<WY;y++)gset(x,y,z,0);}
    enemies=[];loot=[];projs=[];fires=[];G.interT=1e6;G.waveState='inter';G.queue=[];
    place();
  };
  const start=mode=>{NET.mode='solo';NET.id=1;NET.ws=null;NET.players.clear();startSolo(mode);meshSome(5000,P.x,P.z);loadCb=null;enterPlay();arena();};
  const rel=r=>{PR.relics=Object.assign({},r);};
  /* stehender Gegner relativ zum Spieler (Blickrichtung bei yaw=0 ist −z) */
  const foe=(ty,dx,dz,hp)=>{const e=makeEnemy(ty,P.x+dx,AY+1,P.z+dz,false,0);e.speed=0;e.dmg=0;e.cd=99;e.t2=e.t3=e.t4=99;if(hp){e.hp=e.maxHp=hp;}enemies.push(e);return e;};
  const clear=()=>{enemies=[];loot=[];projs=[];fires=[];timers=[];P.hp=maxHp();P.armor=0;place();};
  const waveDone=()=>{G.interT=0;step(2);ok(G.waveState==='combat','Welle läuft nicht');G.queue=[];enemies=[];step(1);G.interT=1e6;return G.wave;};
  const curses=c=>c.filter(k=>RELICS[k].curse).length;
  const relScreen=()=>document.querySelector('[data-screen=relics]');

  /* ================= Überleben bleibt unverändert ================= */
  T('überleben: relikte wirkungslos',()=>{
    start();
    eq(G.mode,'waves');
    const all={};for(const k in RELICS)all[k]=RELICS[k].max;
    rel(all);
    eq(relic('glass'),0);eq(relicCount(),0);eq(maxHp(),100);eq(priceOf(SHOP.find(q=>q.k==='med')),15);eq(mod('airJumps',1),1);
    eq(mod('interT',15,1),15);eq(mod('waveBudget',100,3,1),100);eq(mod('boomDmgIn',10,{},false),10);eq(upgradeCost({lvl:0}),20);
    eq(mod('hitDmg',100,{slowT:5},{inst:{id:'pistol',mag:0}}),100);eq(wstat(inv.weapons.pistol).dmg,25);eq(mod('medHeal',50),50);
    const s=PR.shards;addShards(10);eq(PR.shards-s,10);
    projs=[];launchProj('grenade',[P.x,P.y+2,P.z],[0,5,-5],{dmg:150,r:5,bp:.75});eq(projs[0].r,5);eq(projs[0].dmg,150);projs=[];
    eq(_invTabOk('relics'),false,'Reiter sichtbar');
    eq(mod('scoreHead',['a']).length,1);eq(mod('scoreRow',['a'],null).length,1);
    ok(!mod('overRows',[]).some(r=>r[0]==='Relikte'),'Relikte im Game Over');
    const w=waveDone();
    eq(RL.pend.length,0,'Reliktwahl in Überleben');fire('frame',.016);eq(RL.open,false);eq(state,'playing');
    updateHUD(.3);ok(document.getElementById('relicBar').classList.contains('hidden'),'Reliktleiste sichtbar');
    enemies=[];const e=foe('walker',0,-4);step(45);G.combo=0;const sc=G.score;request('hit',{id:e.id,d:9999,h:0});
    eq(G.score-sc,50,'Punkte je Kill');
    return 'welle='+w+' interT='+rule('interT')+' preis×'+rule('priceMul');
  });

  /* ================= Hardcore: Regeln und Reliktwahl ================= */
  T('hardcore starten',()=>{
    eq(MODES.hardcore.soon,undefined);
    showScreen('mode');const b=[...document.querySelectorAll('.modeCard')].find(q=>q.textContent.includes('Hardcore'));ok(b&&!b.disabled,'Moduskarte gesperrt');
    start('hardcore');
    eq(G.mode,'hardcore');eq(rule('relics'),true);eq(rule('respawn'),'never');eq(rule('saves'),'suspend');
    eq(priceOf(SHOP.find(q=>q.k==='med')),23);eq(mod('interT',15,1),15,'Solo-Pause');
    eq(relicCount(),0);eq(Object.keys(RELICS).length,24);
    return state+' modus='+G.mode+' relikte='+Object.keys(RELICS).length;
  });
  T('Hardcore erhöht nur den Druck der Wellen',()=>{
    const oldSpot=findSpawnSpot;
    try{
      findSpawnSpot=()=>[P.x+10,P.y,P.z];
      G.wave=1;G.waveState='combat';G.queue=buildWaveQueue(1,1);
      eq(G.queue.length,18,'erste Welle');
      for(let i=0;i<10;i++){G.spawnT=0;updateWaves(.01);}
      eq(waveAlive(),9,'gleichzeitige Gegner');
      const e=enemies[0],base=makeEnemy('walker',e.x,e.y,e.z,false,e.v);
      near(e.hp,base.hp*1.12,.001);near(e.dmg,base.dmg*1.15,.001);
      eq(e.hp,e.maxHp);
      enemies=[];G.queue=['walker'];G.spawnT=0;updateWaves(.01);
      near(G.spawnT,1.31*.85,.001,'Abstand');
      enemies=[];G.queue=['boss'];G.spawnT=0;updateWaves(.01);
      eq(enemies[0].hp,ENEMY.boss.hp,'Bossleben');
      G.mode='waves';eq(rule('wavePressure'),null);eq(buildWaveQueue(1,1).length,12,'Überleben');
    }finally{
      findSpawnSpot=oldSpot;G.mode='hardcore';G.wave=0;G.bossId=0;arena();
    }
  });
  T('tabelle RELICS',()=>{
    const tags=new Set(),r=[0,0,0,0];let cu=0,m3=0;
    for(const k in RELICS){
      const D=RELICS[k];
      ok(D.name&&D.tag&&has(RELIC_CATS,D.cat)&&D.max>=1&&D.max<=3&&[0,1,3].includes(D.rar),'Eintrag '+k);
      for(let n=1;n<=D.max;n++){ok(typeof D.desc(n)==='string'&&D.desc(n).length>8&&!/undefined|NaN/.test(D.desc(n)),'Text '+k+' '+n);if(D.curse)ok(D.bad(n).length>8&&!/undefined|NaN/.test(D.bad(n)),'Nachteil '+k);}
      ok(!!D.curse===(D.cat==='curse'));tags.add(D.tag);r[D.rar]++;if(D.curse)cu++;if(D.max===3)m3++;
    }
    eq(tags.size,24,'Kürzel doppelt');eq(cu,4);
    return 'gewöhnlich/selten/legendär='+(r[0])+'/'+r[1]+'/'+(r[3]-cu)+' flüche='+cu+' dreifach stapelbar='+m3;
  });
  T('karten würfeln',()=>{
    let n=0;
    for(let w=1;w<=30;w++)for(let i=0;i<150;i++){
      const c=relicRoll(w);n++;
      eq(c.length,3,'Welle '+w);eq(new Set(c).size,3,'doppelte Karte');
      eq(curses(c),w%3===0?1:0,'Flüche in Welle '+w);
      if(w%5===0)ok(c.every(k=>RELICS[k].curse||RELICS[k].rar>=1),'gewöhnliche Karte nach Boss-Welle '+w);
    }
    rel({pact:1});eq(relicRoll(4).length,4);eq(curses(relicRoll(6)),1);
    rel({pact:2});eq(relicRoll(4).length,5);
    const all={};for(const k in RELICS)all[k]=RELICS[k].max;
    rel(all);eq(relicRoll(3).length,0,'alles ausgereizt');
    delete all.leech;all.glass=1;rel(all);
    const c=relicRoll(3);eq(c.slice().sort().join(),'glass,leech');eq(relicRoll(4).join(),'leech');
    /* Boss-Welle, aber nur noch Gewöhnliche frei: wird aufgefüllt */
    rel(Object.assign({},all,{leech:0,thorns:0,fever:0}));eq(relicRoll(5).length,3);
    rel({});
    return n+' Würfe';
  });
  T('welle 1: drei Karten, Wahl wirkt, HUD und Inventar',()=>{
    eq(G.wave,0);
    const w=waveDone();eq(w,1);
    eq(RL.pend.length,1);const c=RL.pend[0].c.slice();eq(c.length,3);eq(new Set(c).size,3);eq(curses(c),0);
    eq(RL.open,false);const t0=G.stats.time;
    fire('frame',.016);
    eq(RL.open,true);eq(state,'paused');ok(!relScreen().classList.contains('hidden'),'Bildschirm nicht sichtbar');
    const btns=[...document.querySelectorAll('#relPick button.rel-card')];eq(btns.length,3);
    eq(new Set(btns.map(b=>b.querySelector('.rel-name').textContent)).size,3);
    tick(.033);eq(G.stats.time,t0,'Einzelspieler pausiert nicht');
    btns[1].click();eq(relicCount(),0,'Klicksperre');                 /* direkt nach dem Öffnen gilt ein Klick noch nicht */
    RL.openAt=0;btns[1].click();
    eq(PR.relics[c[1]],1);eq(relicCount(),1);eq(RL.open,false);eq(state,'playing');eq(RL.pend.length,0);
    ok(relScreen().classList.contains('hidden'),'Bildschirm bleibt offen');
    updateHUD(.3);const bar=document.getElementById('relicBar');
    ok(!bar.classList.contains('hidden')&&bar.children.length===1&&bar.textContent.includes(RELICS[c[1]].tag),'Reliktleiste');
    openInventory('relics');eq(invTab,'relics');
    ok([...document.querySelectorAll('#inv .inv-tab')].some(q=>q.textContent==='Relikte'),'Reiter fehlt');
    ok(document.querySelector('#inv .rel-grid:not(.rel-rest)').textContent.includes(RELICS[c[1]].name),'Relikt nicht im Inventar');
    eq(document.querySelectorAll('#inv .rel-rest .rel-card').length,23);
    closeInventory();eq(state,'playing');
    return 'karten='+c.join(',')+' gewählt='+c[1];
  });
  T('welle 2 und 3: Taste wählt, dritte Welle mit genau einem Fluch, Wahl im Spielstand',()=>{
    eq(waveDone(),2);eq(curses(RL.pend[0].c),0);fire('frame',.016);eq(RL.open,true);
    const c2=RL.pend[0].c[2];RL.openAt=0;dispatchEvent(new KeyboardEvent('keydown',{code:'Digit3'}));
    eq(RL.open,false);ok(PR.relics[c2]>=1,'Taste 3');eq(relicCount(),2);
    eq(waveDone(),3);const c=RL.pend[0].c.slice();eq(c.length,3);eq(curses(c),1);
    const d=readSave('run');ok(d,'kein Autosave als unterbrochene Runde');
    eq(d.ext.relics.pend.length,1);eq(d.ext.relics.pend[0].c.join(),c.join());eq(Object.keys(d.ext.relics.own).length,Object.keys(PR.relics).length);
    fire('frame',.016);const cu=c.findIndex(k=>RELICS[k].curse);
    ok(document.querySelectorAll('#relPick button.rel-card')[cu].classList.contains('rel-curse')&&document.querySelectorAll('#relPick .rel-bad').length===1,'Fluch nicht gekennzeichnet');
    RL.openAt=0;relicPick(cu);eq(PR.relics[c[cu]],1);eq(state,'playing');
    return 'welle 3: '+c.join(',')+' fluch='+c[cu];
  });

  /* ================= Die 24 Relikte, je Stufe ================= */
  T('glaskanone',()=>{
    const r=[];
    for(const n of [1,2]){rel({glass:n});P.hp=100;eq(maxHp(),[0,50,25][n]);near(wstat(inv.weapons.pistol).dmg,25*(1+.6*n),.01);
      projs=[];launchProj('grenade',[P.x,P.y+2,P.z],[0,5,-5],{dmg:150,r:5,bp:.75});near(projs[0].dmg,150*(1+.6*n),.01);projs=[];r.push(maxHp()+'LP/'+wstat(inv.weapons.pistol).dmg);}
    rel({});P.hp=100;RL.pend=[{w:9,c:['glass']}];relicAutoPick();eq(PR.relics.glass,1);eq(P.hp,50,'Leben nicht gekappt');
    rel({});clear();return r.join(' ');
  });
  T('splitterfieber rabatt werkstatt',()=>{
    const r=[];
    for(const n of [1,2,3]){rel({fever:n});const s=PR.shards;addShards(10);eq(PR.shards-s,10+5*n);}
    rel({});const med=SHOP.find(q=>q.k==='med'),wk=SHOP.find(q=>q.k==='weapon');eq(priceOf(med),23);eq(priceOf(wk),135);
    rel({discount:1});eq(priceOf(med),15);eq(priceOf(wk),90);
    PR.shards=100;ok(buyItem('frag')||true);
    for(const n of [0,1,2,3]){rel({workshop:n});r.push(UPGRADE_COST.map((c,l)=>upgradeCost({lvl:l})).join('/'));eq(upgradeCost({lvl:0}),[20,14,10,7][n]);}
    rel({workshop:1});inv.weapons.rifle=newWeapon('rifle',1,null,0);PR.shards=14;eq(upgradeWeapon('rifle'),true);eq(PR.shards,0);
    rel({});return 'upgradekosten '+r.join(' | ');
  });
  T('dreifachsprung',()=>{
    clear();const r=[];
    for(const n of [0,1,2]){
      rel({triple:n});place();let jumps=0;
      P.jumpBuf=.13;step(1);ok(!P.grounded,'kein Absprung');
      for(let i=0;i<6;i++){step(4);const vy=P.vy;P.jumpBuf=.13;step(1);if(P.vy>vy+3)jumps++;}
      eq(jumps,1+n,'Luftsprünge');r.push(jumps);step(60);
    }
    rel({});return 'Luftsprünge je Stufe '+r.join('/');
  });
  T('feldküche hunger blutegel',()=>{
    clear();const r=[];
    for(const n of [1,2,3]){rel({kitchen:n});P.hp=10;P.armor=0;PR.med=1;PR.useCd=0;eq(useMed(),true);eq(P.hp,maxHp());eq(P.armor,20*n);r.push('küche'+n+':'+P.hp+'LP+'+P.armor);}
    for(const n of [1,2]){rel({hunger:n,kitchen:3});P.hp=10;P.armor=0;PR.med=1;PR.useCd=0;eq(useMed(),false);eq(P.hp,10);eq(PR.med,1,'Medikit verbraucht');
      const e=foe('walker',0,-4);P.hp=10;request('hit',{id:e.id,d:9999,h:0});eq(P.hp,10+6*n,'Hunger heilt');r.push('hunger'+n+':+'+6*n);}
    for(const n of [1,2,3]){rel({leech:n});const e=foe('walker',0,-4);P.hp=10;request('hit',{id:e.id,d:9999,h:0});eq(P.hp,10+3*n,'Blutegel');}
    rel({leech:3,hunger:2});const e=foe('walker',0,-4);P.hp=10;request('hit',{id:e.id,d:9999,h:0});eq(P.hp,31);
    rel({});clear();return r.join(' ');
  });
  T('letzte kugel',()=>{
    clear();const r=[];
    for(const n of [1,2,3]){
      rel({last:n});
      eq(mod('hitDmg',100,{slowT:0},{inst:{id:'pistol',mag:0,rar:0,lvl:0}}),100*(2+n));eq(mod('hitDmg',100,{slowT:0},{inst:{id:'pistol',mag:3,rar:0,lvl:0}}),100);
      eq(mod('hitDmg',100,{slowT:0},{inst:null}),100,'Nahkampf');eq(mod('hitDmg',100,{slowT:0},{inst:{id:'pick',mag:0,rar:0,lvl:0}}),100);
      const e=foe('brute',0,-6,1e6),w=inv.weapons.pistol;inv.cur='pistol';w.mag=2;W.bloom=0;W.reloading=false;
      let h=e.hp;kick=0;fireWeapon(w,WEAPONS.pistol);const d1=h-e.hp;h=e.hp;kick=0;fireWeapon(w,WEAPONS.pistol);const d2=h-e.hp;      /* kick=0: Rückstoss soll den zweiten Schuss nicht zum Kopftreffer machen */
      eq(d1,25,'vorletzter Schuss');eq(d2,25*(2+n),'letzter Schuss');r.push(d1+'→'+d2);W.reloading=false;w.mag=12;enemies=[];
    }
    /* Projektilwaffen: Plasma ja, Rakete (ein Schuss im Magazin) nein */
    rel({last:1});inv.weapons.plasma=newWeapon('plasma',0,null,0);inv.weapons.rocket=newWeapon('rocket',0,null,0);
    inv.cur='plasma';inv.weapons.plasma.mag=0;eq(mod('projOpts',{dmg:30,r:1.8,bp:0},'plasma').dmg,90);inv.weapons.plasma.mag=7;eq(mod('projOpts',{dmg:30,r:1.8,bp:0},'plasma').dmg,30);
    inv.cur='rocket';inv.weapons.rocket.mag=0;eq(mod('projOpts',{dmg:170,r:4.6,bp:.8},'rocket').dmg,170);
    inv.cur='pistol';rel({});clear();return 'pistole '+r.join(' ');
  });
  T('brandsatz',()=>{
    clear();const r=[];
    for(const n of [1,2,3]){
      rel({incend:n});RL.hitN=0;const e=foe('brute',0,-5,1e6),at=6-n;
      for(let i=1;i<=at*2;i++){e.burnT=0;hitEnemy(e,10,false,[0,0,-1],e.x,e.y+1,e.z,inv.weapons.pistol,false);eq(e.burnT>0,i%at===0,'Treffer '+i+' Stufe '+n);}
      eq(e.burnBy,NET.id);r.push('jeder '+at+'.');enemies=[];
    }
    rel({incend:1});const e=foe('walker',0,-5,300);RL.hitN=4;hitEnemy(e,10,false,[0,0,-1],e.x,e.y+1,e.z,null,false);const h=e.hp;step(40);ok(e.hp<h,'brennt nicht weiter');
    rel({});clear();return r.join(' ');
  });
  T('querschläger',()=>{
    clear();const r=[];
    for(const n of [0,1,2,3]){
      rel({rico:n});const a=foe('walker',0,-5,1e6),b=foe('walker',3,-5,1e6),c=foe('walker',6,-5,1e6),d=foe('walker',9,-5,1e6),f=foe('walker',-9,-5,1e6);
      hitEnemy(a,100,false,[0,0,-1],a.x,a.y+1,a.z+a.hw,inv.weapons.pistol,false);
      const l=[a,b,c,d,f].map(e=>Math.round(1e6-e.hp));
      eq(l.join(),[[100,0,0,0,0],[100,50,0,0,0],[100,50,50,0,0],[100,50,50,50,0]][n].join(),'Stufe '+n);r.push(l.join('/'));enemies=[];
    }
    rel({rico:3});const a=foe('walker',0,-5,1e6),b=foe('walker',3,-5,1e6);
    hitEnemy(a,100,false,[0,0,-1],a.x,a.y+1,a.z,null,false);eq(1e6-b.hp,0,'Nahkampf springt');
    enemies=[];const a2=foe('walker',0,-5,1e6),b2=foe('walker',3,-5,1e6);for(let y=AY+1;y<AY+5;y++)for(let z=-7;z<=-3;z++)gset(Math.floor(P.x)+2,y,Math.floor(P.z)+z,B.BRICK);
    hitEnemy(a2,100,false,[0,0,-1],a2.x-.3,a2.y+1,a2.z,inv.weapons.pistol,false);eq(1e6-b2.hp,0,'springt durch die Wand');
    rel({});arena();return r.join(' | ');
  });
  T('kopfjäger',()=>{
    clear();rel({headhunt:1});inv.cur='pistol';const w=inv.weapons.pistol;
    let e=foe('walker',0,-4);w.mag=3;request('hit',{id:e.id,d:9999,h:0});eq(w.mag,3,'ohne Kopfschuss');
    e=foe('walker',0,-4);W.reloading=true;W.reloadT=1;request('hit',{id:e.id,d:9999,h:1});eq(w.mag,wstat(w).mag);eq(W.reloading,false);
    inv.weapons.rifle=newWeapon('rifle',0,null,0);inv.cur='rifle';const rf=inv.weapons.rifle;rf.mag=1;rf.res=10;
    e=foe('walker',0,-4);request('hit',{id:e.id,d:9999,h:1});eq(rf.mag,11);eq(rf.res,0,'Reserve');
    inv.cur='pistol';rel({});clear();return 'magazin voll nach Kopfschuss-Kill';
  });
  T('zwilling',()=>{
    clear();const r=[];P.hp=1e6;
    for(const n of [0,1,2])for(const k of THROW_ORDER){
      rel({twin:n});projs=[];inv.throw[k]=3;inv.thr=k;W.grenCd=0;throwStart();ok(W.aimThrow,'zielt nicht');throwRelease();
      eq(projs.length,1+n,k+' Stufe '+n);eq(inv.throw[k],2,'Kosten');eq(new Set(projs.map(p=>r2(p.vx)+','+r2(p.vz))).size,1+n,'gleiche Flugbahn');
      if(k==='frag')r.push(projs.length+' Würfe');projs=[];
    }
    rel({});clear();return r.join(' ');
  });
  T('frostbiss',()=>{
    clear();
    for(const n of [1,2,3]){rel({frost:n});eq(Math.round(mod('hitDmg',100,{slowT:3},{inst:null})),100+30*n);eq(mod('hitDmg',100,{slowT:0},{inst:null}),100);}
    rel({frost:2});const e=foe('brute',0,-5,1e6);e.slowT=5;let h=e.hp;hitEnemy(e,50,false,[0,0,-1],e.x,e.y+1,e.z,inv.weapons.pistol,false);eq(h-e.hp,80);
    rel({frost:1,rico:1});const b=foe('walker',3,-5,1e6);b.slowT=5;h=e.hp;hitEnemy(e,100,false,[0,0,-1],e.x,e.y+1,e.z,inv.weapons.pistol,false);eq(h-e.hp,130);eq(1e6-b.hp,65,'Querschläger auf verlangsamten Gegner');
    rel({});clear();return '+30/60/90 %';
  });
  T('dornenhaut',()=>{
    clear();const r=[];
    for(const n of [1,2,3]){rel({thorns:n});P.hp=1e6;const e=foe('walker',0,-1.4,1e6),far=foe('walker',8,0,1e6);
      handleEv('dmg',{to:NET.id,a:20,x:r2(e.x),z:r2(e.z),kb:3,st:''});eq(1e6-e.hp,8*n);eq(1e6-far.hp,0);
      handleEv('dmg',{to:2,a:20,x:r2(e.x),z:r2(e.z),kb:3,st:''});eq(1e6-e.hp,8*n,'Treffer auf Mitspieler');r.push(8*n);enemies=[];place();}
    rel({thorns:1});for(const d of [{to:NET.id},{to:NET.id,a:'x',x:null},{to:NET.id,a:5,x:NaN,z:NaN}])handleEv('dmg',d);
    rel({});clear();return 'von 20 Schaden zurück: '+r.join('/');
  });
  T('schildgenerator',()=>{
    clear();const r=[];
    for(const n of [1,2,3]){rel({shieldgen:n});P.armor=0;step(30);near(P.armor,2*n*.99,.05);r.push(P.armor.toFixed(2));P.armor=maxArmor()-.01;step(3);eq(P.armor,maxArmor());}
    rel({});clear();return 'nach 1 s: '+r.join('/');
  });
  T('phasen-dash',()=>{
    const r=[];
    for(const n of [0,1,2,3]){
      clear();rel({phase:n});const e=foe('walker',0,-2.5,1e6),side=foe('walker',4,-2.5,1e6),z0=P.z;
      tryDash(0,-1);ok(P.dashT>0,'kein Dash');step(10);
      ok(z0-P.z>2.6,'Dash zu kurz: '+(z0-P.z));eq(1e6-e.hp,60*n,'Stufe '+n);eq(1e6-side.hp,0);r.push(60*n);
    }
    rel({});clear();return r.join('/');
  });
  T('stampfer',()=>{
    const r=[];
    for(const n of [1,2,3]){
      clear();rel({stomp:n});const e=foe('walker',2,0,1e6),far=foe('walker',3+n+1.5,0,1e6);
      P.y+=4;step(40);ok(P.grounded,'nicht gelandet');eq(1e6-e.hp,0,'Stampfer aus 4 m');
      P.hp=100;P.y+=8;step(45);ok(P.grounded,'nicht gelandet');const d=1e6-e.hp,R=3+n,dmg=40+40*n;
      ok(d>dmg*.5&&d<=dmg,'Schaden '+d+' bei Stufe '+n);eq(1e6-far.hp,0,'ausserhalb des Radius');eq(P.hp,100,'Fallschaden');r.push(d+' (Radius '+R+')');
    }
    clear();rel({});const e=foe('walker',2,0,1e6);P.y+=8;step(45);eq(1e6-e.hp,0,'ohne Relikt');
    clear();return r.join(' ');
  });
  T('hakenmeister',()=>{
    const r=[];
    for(const n of [0,1,2]){clear();rel({hook:n});P.grapple.cd=2.5;step(30);near(P.grapple.cd,2.5-.99*(1+n),.02);r.push('cd nach 1 s '+P.grapple.cd.toFixed(2));}
    clear();rel({hook:1});let e=foe('walker',0,-12,1e6);startGrapple();
    ok(e.rpT>0,'kleiner Gegner nicht gepackt');eq(P.grapple.on,false);ok(P.grapple.cd>0,'kein Cooldown');
    const z0=P.z;step(40);const d=Math.hypot(e.x-P.x,e.z-P.z);ok(d<3.2,'nicht herangerissen: '+d.toFixed(1));near(P.z,z0,.3,'Spieler wurde gezogen');r.push('herangerissen auf '+d.toFixed(1)+' m');
    clear();const b=foe('brute',0,-12,1e6);startGrapple();ok(!(b.rpT>0),'Brocken gepackt');
    clear();rel({});e=foe('walker',0,-12,1e6);startGrapple();ok(!(e.rpT>0),'ohne Relikt gepackt');
    rel({});clear();return r.join(' · ');
  });
  T('elster',()=>{
    clear();const x=Math.floor(P.x)+3,z=Math.floor(P.z),r=[];
    for(const n of [1,2,3]){
      rel({magpie:n});gset(x,AY+1,z,B.CRATE);loot=[];RL.crates.clear();
      fire('crateOpen',x,AY+1,z);eq(loot.length,n,'Zugabe');fire('crateOpen',x,AY+1,z);eq(loot.length,n,'zweimal je Kiste');
      request('open',{x,y:AY+1,z});ok(loot.length>=n+2,'Kiste selbst');eq(getB(x,AY+1,z),0);r.push('+'+n);
    }
    /* über die echten Wege: Taste E und Spitzhacke */
    rel({magpie:1});gset(x,AY+1,z,B.CRATE);loot=[];RL.crates.clear();
    let seen=0;const cnt=()=>seen++;on('crateOpen',cnt);
    look={x,y:AY+1,z,t:2,nx:-1,ny:0,nz:0};interact();eq(seen,1,'Taste E');ok(loot.length>=3);
    gset(x,AY+1,z,B.CRATE);harvestBlock(x,AY+1,z,B.CRATE);eq(seen,2,'Spitzhacke');
    rel({});loot=[];gset(x,AY+1,z,B.CRATE);fire('crateOpen',x,AY+1,z);eq(loot.length,0,'ohne Relikt');gset(x,AY+1,z,0);
    clear();return r.join('/');
  });
  T('kettenreaktion',()=>{
    const r=[];
    for(const n of [1,2,3]){
      clear();rel({chain:n});const a=foe('walker',0,-5),b=foe('brute',1.6,-5,1e6);
      request('hit',{id:a.id,d:9999,h:0});eq(1e6-b.hp,0,'ohne Verzögerung');step(8);
      const d=1e6-b.hp,dmg=20+20*n;ok(d>dmg*.5&&d<=dmg,'Schaden '+d+' bei Stufe '+n);r.push(Math.round(d));
    }
    /* Kette: Kriecher in einer Reihe, jeder Kill zündet den nächsten */
    clear();rel({chain:1});P.hp=100;const l=[];for(let i=0;i<5;i++)l.push(foe('crawler',i*1.9,-6));
    const k=G.kills;request('hit',{id:l[0].id,d:9999,h:0});step(40);eq(G.kills-k,5,'Kette');eq(P.hp,100,'eigener Schaden');
    clear();rel({chain:1,powder:1});const a=foe('walker',0,-5),far=foe('brute',3.6,-5,1e6);request('hit',{id:a.id,d:9999,h:0});step(8);ok(1e6-far.hp>0,'Pulverfass vergrössert die Kettenreaktion nicht');
    rel({});clear();return 'Schaden auf 1,6 m: '+r.join('/')+' · Kette 5 Kills';
  });
  T('pulverfass',()=>{
    clear();const r=[];
    for(const n of [1,2]){
      rel({powder:n});projs=[];launchProj('grenade',[P.x,P.y+2,P.z],[0,5,-5],{dmg:150,r:5,bp:.75});eq(projs[0].r,5*(1+.5*n));eq(projs[0].dmg,150);projs=[];
      eq(mod('boomDmgIn',10,{},false),10*Math.pow(2,n));eq(mod('boomDmgIn',10,{},true),10,'fremde Explosion');r.push('r×'+(1+.5*n));
    }
    const hurt=n=>{rel({powder:n});place();P.hp=500;P.armor=0;onBoom({x:P.x,y:P.y+.9,z:P.z-2,r:5,dmg:100,by:NET.id,k:''});return 500-P.hp;};
    const d0=hurt(0),d1=hurt(1),d2=hurt(2);near(d1,d0*2,.01);near(d2,d0*4,.01);ok(d0>0);
    rel({powder:1});place();P.hp=500;onBoom({x:P.x,y:P.y+.9,z:P.z-2,r:5,dmg:100,by:0,k:''});const dh=500-P.hp;
    rel({});place();P.hp=500;onBoom({x:P.x,y:P.y+.9,z:P.z-2,r:5,dmg:100,by:0,k:''});eq(500-P.hp,dh,'feindliche Explosion');
    /* echte Granate: grösserer Radius trifft, was vorher ausser Reichweite stand */
    const reach=n=>{clear();rel({powder:n});P.hp=1e6;const e=foe('brute',0,-6.4,1e6);request('boom',{x:P.x,y:AY+1.5,z:P.z,r:5*(1+.5*n),dmg:150,bp:0,k:''});return 1e6-e.hp;};
    eq(reach(0),0);ok(reach(1)>0,'Radius');
    rel({});clear();return r.join(' ')+' · eigener Schaden '+d0.toFixed(1)+'→'+d1.toFixed(1)+'→'+d2.toFixed(1);
  });
  T('blutpakt',()=>{
    clear();const r=[];
    for(const n of [0,1,2]){rel({pact:n});eq(relicRoll(1).length,3+n);near(mod('waveBudget',100,3,1),100*(1+.2*n),.001);r.push((3+n)+' Karten');}
    const q=n=>{rel({pact:n});let s=0;for(let i=0;i<60;i++)s+=buildWaveQueue(8,1).length;return s/60;};
    const q0=q(0),q2=q(2);ok(q2>q0*1.25,'Wellen nicht grösser: '+q0.toFixed(1)+' → '+q2.toFixed(1));
    rel({});return r.join('/')+' · Gegner Welle 8: '+q0.toFixed(1)+' → '+q2.toFixed(1);
  });
  T('zweiter atem',()=>{
    clear();rel({breath:2});RL.breath=0;RL.invT=-9;
    P.hp=20;P.burnT=3;damagePlayer(999,P.x,P.z);eq(P.hp,1);eq(P.dead,false);eq(state,'playing');eq(P.burnT,0);
    damagePlayer(999,P.x,P.z);eq(P.hp,1,'nicht unverwundbar');step(45);damagePlayer(5,P.x,P.z,true);ok(P.hp>=1&&!P.dead,'1,5 s');
    step(20);P.hp=40;damagePlayer(999,P.x,P.z);eq(P.hp,1,'zweite Ladung');eq(RL.breath,2);
    fire('waveClear',G.wave,true);eq(RL.breath,0,'lädt je Welle nicht neu');RL.pend=[];
    rel({});clear();return 'überlebt zweimal je Welle';
  });
  T('gestapelt: alle Relikte auf Höchststufe',()=>{
    clear();const all={};for(const k in RELICS)all[k]=RELICS[k].max;rel(all);eq(relicCount(),Object.values(all).reduce((a,b)=>a+b,0));
    P.hp=maxHp();for(const id of WEAPON_ORDER)inv.weapons[id]=newWeapon(id,2,'boom',2);
    for(let i=0;i<8;i++)foe(ENEMY_TYPES[i%6],-6+i*1.7,-7);
    for(const id of WEAPON_ORDER){switchWeapon(id);step(12);firing=true;fireEdge=true;step(14);firing=false;step(3);}
    P.hp=1e6;for(const k of THROW_ORDER){inv.throw[k]=2;inv.thr=k;W.grenCd=0;throwStart();step(2);throwRelease();step(80);}
    tryDash(0,-1);step(10);P.y+=9;step(50);startGrapple();step(20);render();updateHUD(.3);
    eq(document.getElementById('relicBar').children.length,24);
    openInventory('relics');eq(document.querySelectorAll('#inv .rel-grid:not(.rel-rest) .rel-card').length,24);closeInventory();
    const row=mod('overRows',[]).find(q=>q[0]==='Relikte');ok(row&&row[1].includes('Querschläger ×3')&&row[1].includes('Kopfjäger'),'Game-Over-Zeile');
    rel({});clear();return 'kills='+G.kills+' relikte in der Leiste=24';
  });

  /* ================= Spielstand, Tod, Bestenliste ================= */
  T('spielstand: sichern, laden, kaputte Daten',()=>{
    rel({rico:2,glass:1,pact:1});RL.pend=[{w:3,c:['leech','pact','fever']}];P.hp=40;
    const d=JSON.parse(JSON.stringify(snapshotGame()));ok(validSave(d));
    newRun(d.seed);eq(relicCount(),0);eq(RL.pend.length,0);restoreGame(d);
    eq(JSON.stringify(PR.relics),'{"rico":2,"glass":1,"pact":1}');eq(JSON.stringify(RL.pend),'[{"w":3,"c":["leech","pact","fever"]}]');eq(maxHp(),50);eq(P.hp,40);
    const bad=[{own:{rico:99,evil:5,glass:-3,leech:'x',constructor:2},pend:[{w:'x',c:['nope','leech','leech',5,null,'__proto__']},null,7,{c:'abc'},{w:2,c:[]},{w:1e12,c:['fever']},{w:1,c:['rico']}]},
      'text',null,7,[],{own:null,pend:{}},{own:[1,2],pend:[[]]}];
    const r=[];
    for(const b of bad){const x=JSON.parse(JSON.stringify(d));x.ext.relics=b;x.player.hp=100;newRun(x.seed);restoreGame(x);r.push(JSON.stringify(PR.relics)+JSON.stringify(RL.pend));}
    eq(r[0],'{"rico":3}[{"w":0,"c":["leech"]},{"w":9999,"c":["fever"]},{"w":1,"c":["rico"]}]');eq(relicPending(),null,'ausgereizte Karte bleibt wählbar');for(let i=1;i<r.length;i++)eq(r[i],'{}[]','kaputter Stand '+i);
    const x=JSON.parse(JSON.stringify(d));delete x.ext;newRun(x.seed);restoreGame(x);eq(relicCount(),0);
    x.ext={relics:{own:{glass:2}}};x.player.hp=100;newRun(x.seed);restoreGame(x);eq(maxHp(),25);eq(P.hp,25,'Leben über dem Maximum');
    /* derselbe Stand in Überleben: Relikte bleiben draussen */
    const wv=JSON.parse(JSON.stringify(d));wv.mode='waves';G.mode='waves';newRun(wv.seed);restoreGame(wv);eq(JSON.stringify(PR.relics),'{}');eq(maxHp(),100);G.mode='hardcore';
    return 'ok, kaputt[0]='+r[0];
  });
  T('unterbrechen: nur ein Stand, nach dem Laden weg',()=>{
    newRun(worldSeed);arena();rel({rico:2,leech:1});G.wave=4;G.score=1234;
    eq(saveGame('1',true),false,'freier Speicherplatz');eq(saveGame('2',true),false);
    eq(saveGame('run',true),true);const d=readSave('run');ok(d&&d.mode==='hardcore'&&d.ext.relics.own.rico===2,'Stand unvollständig');
    showScreen('pause');showScreen('saves');const rows=[...document.querySelectorAll('#saveList .saveRow')];
    ok(rows.some(q=>q.textContent.includes('Unterbrochene Runde')&&q.textContent.includes('Unterbrechen')),'Unterbrechen fehlt');
    ok(!rows.some(q=>[...q.querySelectorAll('button')].some(b=>b.textContent==='Speichern')),'freie Plätze nicht gesperrt');showScreen(null);
    beginRun(d.seed>>>0,d);meshSome(5000,P.x,P.z);loadCb=null;enterPlay();
    eq(readSave('run'),null,'Stand nach dem Laden noch da');eq(G.mode,'hardcore');eq(PR.relics.rico,2);eq(G.wave,4);eq(G.score,1234);
    return 'modus='+G.mode+' welle='+G.wave+' relikte='+relicCount();
  });
  T('tod im einzelspieler: runde zu ende, eigene bestenliste ×1,5',()=>{
    arena();rel({rico:2,leech:1,glass:1});G.interT=1e6;
    const e=foe('walker',0,-4);step(45);G.combo=0;const sc=G.score;request('hit',{id:e.id,d:9999,h:0});eq(G.score-sc,75,'Punkte je Kill ×1,5');
    eq(saveGame('auto',true),true);ok(readSave('run'),'Autosave');
    const hs0=getHighscores(),hc0=hs0.filter(q=>q.gm==='hardcore').length,wv0=hs0.filter(q=>q.gm==='waves').length;
    G.score=999999;P.hp=5;damagePlayer(999,P.x,P.z);
    eq(P.dead,true);eq(state,'over');eq(G.over,true);eq(readSave('run'),null,'unterbrochene Runde überlebt den Tod');
    const hs=getHighscores(),top=hs.filter(q=>q.gm==='hardcore')[0];
    ok(hs.filter(q=>q.gm==='hardcore').length===Math.min(10,hc0+1)&&top.score===999999,'kein Hardcore-Eintrag');eq(hs.filter(q=>q.gm==='waves').length,wv0,'Überleben-Liste verändert');
    ok(bestScore('hardcore')===999999&&!getHighscores().some(q=>q.gm==='waves'&&q.score===999999));
    const txt=document.getElementById('overStats').textContent;ok(txt.includes('Hardcore')&&txt.includes('Relikte')&&txt.includes('Querschläger ×2 · Blutegel · Glaskanone'),'Relikt-Liste im Game Over: '+txt.slice(-80));
    scoreMode='hardcore';showScreen('scores');ok(document.getElementById('scoreList').textContent.includes('999'),'Bestenliste Hardcore');
    ok([...document.querySelectorAll('#scoreTabs button')].some(b=>b.textContent==='Hardcore'),'Reiter in der Bestenliste');
    /* Eintrag des Prüflaufs wieder entfernen */
    lsSet(LS.hs,getHighscores().filter(q=>q.score!==999999));
    return 'state='+state+' platz 1 hardcore='+top.score;
  });

  /* ================= Mehrspieler: Host ================= */
  let out=[];const fake={readyState:1,send:s=>out.push(JSON.parse(s)),close(){}};
  const kinds=l=>{const c={};for(const m of l){const k=m.t+(m.k?':'+m.k:'');c[k]=(c[k]||0)+1;}return Object.keys(c).sort().map(k=>k+'×'+c[k]).join(' ');};
  const gp=(x,fl,rl)=>{const d=[P.x+(x||4),P.y,P.z+2,.5,0,'rifle',fl||0,80,120,3,4];if(rl!==undefined)d.push(rl);return {t:'p',from:2,d};};
  let hostMsgs=[],seed=0;
  T('host: hardcore mit gast, 30 s pause, relikt-zahl im spielerzustand',()=>{
    start('hardcore');NET.mode='host';NET.id=1;NET.ws=fake;seed=worldSeed;out=[];
    onNetMessage({t:'join',from:2,name:'Gast'});eq(NET.players.size,1);eq(out.find(m=>m.t==='init').mode,'hardcore');
    eq(mod('interT',15,1),30);
    onNetMessage(gp(4,0));eq(NET.players.get(2).rl,0,'ohne Feld');
    for(const [v,want] of [[7,7],['abc',0],[1e9,99],[-4,0],[null,0],[{},0],[3.9,3]]){onNetMessage(gp(4,0,v));eq(NET.players.get(2).rl,want,'Relikt-Zahl '+JSON.stringify(v));}
    rel({rico:2,leech:1});out=[];step(6);const s=out.filter(m=>m.t==='s').pop();ok(s,'kein Schnappschuss');
    eq(s.p[0].length,13);eq(s.p[0][12],3);eq(s.p[1][12],3,'Gast im Schnappschuss');
    setScoreboard(true);const sb=document.getElementById('scoreboard');ok(sb.textContent.includes('Relikte'),'Spalte fehlt');
    eq([...sb.querySelectorAll('tr')].map(q=>q.lastChild.textContent).join(),'Relikte,3,3');setScoreboard(false);
    return 'interT='+mod('interT',15,1)+' schnappschuss='+JSON.stringify(s.p[1]).length+' Zeichen je Spieler';
  });
  T('host: wünsche eines gastes, auch kaputte',()=>{
    rel({});enemies=[];const a=foe('walker',0,-5,1e6),b=foe('brute',3,-5,1e6),c=foe('walker',-6,-6,1e6),r=[];
    onNetMessage({t:'q',from:2,k:'rburn',d:{id:a.id}});ok(a.burnT>0&&a.burnBy===2,'rburn');
    out=[];onNetMessage({t:'q',from:2,k:'rboom',d:{x:a.x,y:a.y+1,z:a.z,r:2.5,dmg:40}});a.burnT=0;const h=a.hp;step(8);ok(h-a.hp>20,'rboom');ok(out.some(m=>m.t==='e'&&m.k==='fx'&&m.d.k==='rboom'),'Effekt für alle');
    onNetMessage({t:'q',from:2,k:'rboom',d:{x:a.x,y:a.y+1,z:a.z,r:1e9,dmg:1e9}});const h2=a.hp;step(8);ok(h2-a.hp<=200,'Schaden nicht begrenzt');
    onNetMessage(gp(-6,0));step(2);onNetMessage({t:'q',from:2,k:'rpull',d:{id:c.id}});ok(c.rpT>0&&c.rpBy===2,'rpull');
    const d0=Math.hypot(c.x-NET.players.get(2).tx,c.z-NET.players.get(2).tz);step(40);const g=NET.players.get(2),d1=Math.hypot(c.x-g.x,c.z-g.z);ok(d1<3.4&&d1<d0,'Gegner nicht beim Gast: '+d1.toFixed(1));
    onNetMessage({t:'q',from:2,k:'rpull',d:{id:b.id}});ok(!(b.rpT>0),'Brocken');
    const x=Math.floor(P.x)+3,z=Math.floor(P.z)+3;gset(x,AY+1,z,B.CRATE);loot=[];
    onNetMessage({t:'q',from:2,k:'rcrate',d:{x,y:AY+1,z,n:99}});eq(loot.length,3,'rcrate begrenzt');onNetMessage({t:'q',from:2,k:'rcrate',d:{x,y:AY+1,z,n:1}});eq(loot.length,3);
    onNetMessage({t:'q',from:2,k:'rcrate',d:{x:x+1,y:AY+1,z,n:1}});eq(loot.length,3,'ohne Kiste');gset(x,AY+1,z,0);
    for(const [v,want] of [[1,1],[2,2],[99,2],['x',0],[-3,0],[{},0],[1,1]]){onNetMessage({t:'q',from:2,k:'rpact',d:{n:v}});eq(relicPact(),want,'rpact '+JSON.stringify(v));}
    rel({pact:1});eq(relicPact(),2);near(mod('waveBudget',100,3,2),140,.001);rel({});
    onNetMessage({t:'q',from:9,k:'rpact',d:{n:2}});eq(relicPact(),1,'unbekannter Absender');
    for(const k of ['rburn','rboom','rpull','rcrate','rpact'])for(const d of [null,undefined,7,'x',[],{},{id:'x'},{id:null,x:'a',y:{},z:[]},{x:1e99,y:-1e99,z:NaN,r:'x',dmg:{}},{x:1.5,y:2,z:3},{x:-5,y:9999,z:1e9,n:{}},{n:null},{id:{toString(){throw new Error('böse');}}}]){
      try{onNetMessage({t:'q',from:2,k,d});}catch(er){r.push('Ausnahme bei '+k+' '+JSON.stringify(d)+': '+er.message);}
    }
    step(10);ok(!r.length,r.join(' ; '));
    onNetMessage({t:'leave',from:2});eq(relicPact(),0,'Blutpakt nach dem Verlassen');onNetMessage({t:'join',from:2,name:'Gast'});
    return 'keine Ausnahme, pact='+relicPact();
  });
  T('host: jeder wählt für sich, das spiel läuft weiter, zufallskarte',()=>{
    enemies=[];rel({});onNetMessage(gp(4,0,1));
    G.interT=0;step(2);eq(G.waveState,'combat');out=[];G.queue=[];enemies=[];step(1);
    eq(G.waveState,'inter');eq(G.interT,30,'Pause im Koop');ok(out.some(m=>m.t==='e'&&m.k==='wave'),'Ereignis wave');
    ok(!out.some(m=>m.t==='e'&&/relic|card/i.test(JSON.stringify(m))),'Karten gehen übers Netz');
    eq(RL.pend.length,1);fire('frame',.016);eq(RL.open,true);eq(state,'paused');
    ok(document.querySelector('#relPick .rel-timer').textContent.includes('30 s'),'Zeit fehlt');
    const t0=G.stats.time,i0=G.interT;tick(.033);tick(.033);ok(G.stats.time>t0&&G.interT<i0,'Spiel steht im Koop');
    onNetMessage(gp(5,0,2));step(3);ok(out.some(m=>m.t==='s'),'kein Schnappschuss während der Wahl');
    G.interT=.05;step(4);eq(G.waveState,'combat');eq(RL.pend.length,0);eq(relicCount(),1,'Zufallskarte');eq(RL.open,false);eq(state,'playing');
    ok(!relicOwned().some(k=>RELICS[k].curse),'Zufall verteilt Fluch');
    G.queue=[];enemies=[];step(1);G.interT=1e6;RL.pend=[];
    return 'zufallskarte='+relicOwned()[0];
  });
  T('host: ausgeschieden, rückkehr nach der welle mit halbem leben',()=>{
    rel({});RL.pend=[];enemies=[];loot=[];onNetMessage(gp(4,0,0));step(2);P.hp=50;damagePlayer(999,P.x,P.z);      /* loot=[]: herumliegende Heilung würde das Ergebnis verfälschen */
    eq(P.dead,true);step(800);/* Koop: erst 25 s am Boden, dann ausgeschieden */eq(P.respawnT,Infinity);eq(G.over,false);eq(state,'playing');step(30);eq(P.dead,true,'steigt von selbst wieder ein');
    G.interT=0;onNetMessage(gp(4,0,0));step(2);eq(G.waveState,'combat');G.queue=[];enemies=[];step(1);
    eq(P.dead,false);eq(P.hp,50);eq(RL.pend.length,1,'Rückkehrer wählt nicht');G.interT=1e6;RL.pend=[];
    rel({glass:1});damagePlayer(999,P.x,P.z);eq(P.dead,true);fire('waveClear',G.wave,false);eq(P.hp,25,'halbes Leben mit Glaskanone');RL.pend=[];rel({});
    /* alle am Boden: Schluss */
    P.hp=100;const hs=getHighscores();onNetMessage(gp(4,FLAG.DEAD,0));step(2);damagePlayer(999,P.x,P.z);step(2);eq(G.over,true,'alle tot, Runde läuft weiter');eq(state,'over');
    lsSet(LS.hs,hs);
    return 'hp nach Rückkehr 50 / 25';
  });

  /* ================= Mehrspieler: Gast ================= */
  T('gast: eigener würfel, wahl, meldungen an den host',()=>{
    start('hardcore');NET.mode='host';NET.id=1;NET.ws=fake;out=[];rel({rico:1,fever:2});
    onNetMessage({t:'join',from:2,name:'Gast'});onNetMessage(gp(4,0,5));foe('walker',0,-6,1e6);step(8);
    hostMsgs=out.filter(m=>!m.to||m.to===2);out=[];
    NET.players.clear();NET.names.clear();NET.mode='client';NET.id=2;NET.ready=false;enemies=[];loot=[];
    onNetMessage(hostMsgs.find(m=>m.t==='init'));meshSome(5000,P.x,P.z);if(loadCb){const cb=loadCb;loadCb=null;cb();}
    eq(G.mode,'hardcore');eq(state,'playing');eq(relicCount(),0,'Gast erbt Relikte des Hosts');
    for(const m of hostMsgs)if(m.t!=='init')onNetMessage(m);
    eq(NET.players.get(1).rl,3,'Relikt-Zahl des Hosts');
    setScoreboard(true);ok(/Relikte/.test(document.getElementById('scoreboard').textContent));setScoreboard(false);
    out=[];onNetMessage({t:'e',k:'wave',d:{n:3}});eq(RL.pend.length,1);eq(curses(RL.pend[0].c),1);eq(out.length,0,'Würfeln erzeugt Netzverkehr');
    RL.pend[0].c=['pact','leech','fever'];fire('frame',.016);eq(RL.open,true);RL.openAt=0;relicPick(0);
    eq(PR.relics.pact,1);eq(JSON.stringify(out.filter(m=>m.t==='q')),'[{"t":"q","k":"rpact","d":{"n":1}}]');
    out=[];NET.sendT=0;step(3);const p=out.filter(m=>m.t==='p').pop();eq(p.d.length,12);eq(p.d[11],1,'Relikt-Zahl im Zustand');
    onNetMessage({t:'e',k:'wave',d:{n:4}});eq(RL.pend[0].c.length,4,'Blutpakt: vier Karten');RL.pend=[];
    return 'gast meldet '+kinds(out);
  });
  T('gast: reliktwirkungen laufen als wünsche',()=>{
    enemies=[];P.hp=maxHp();const mk=(id,dx,dz)=>{const D=ENEMY.walker,e={id,type:'walker',v:0,sz:1,x:P.x+dx,y:P.y,z:P.z+dz,tx:P.x+dx,ty:P.y,tz:P.z+dz,hw:D.hw,hh:D.hh,phase:0,flash:0,elite:false,dead:false,hp:100,maxHp:100,atk:0,fuse:0,yaw:0,burnT:0,slowT:0};enemies.push(e);return e;};
    const a=mk(901,0,-5),b=mk(902,3,-5);
    rel({incend:3,rico:1,chain:1,thorns:1,hook:1,magpie:2,phase:1});RL.hitN=2;out=[];
    hitEnemy(a,40,false,[0,0,-1],a.x,a.y+1,a.z,inv.weapons.pistol,false);
    handleEv('kill',{id:b.id,ty:'walker',x:b.x,y:b.y,z:b.z,by:2,h:0,el:0,v:0});
    const c=mk(903,0,-1.4);handleEv('dmg',{to:2,a:20,x:c.x,z:c.z,kb:0,st:''});
    const d=mk(904,0,-12);yaw=0;pitch=0;P.grapple.cd=0;startGrapple();
    fire('crateOpen',5,6,7);
    const q=out.filter(m=>m.t==='q'),ks=q.map(m=>m.k+':'+JSON.stringify(m.d));
    ok(q.some(m=>m.k==='rburn'&&m.d.id===901),'rburn');ok(q.some(m=>m.k==='hit'&&m.d.id===902&&m.d.d===20),'Querschläger als hit');
    ok(q.some(m=>m.k==='rboom'&&m.d.dmg===40&&m.d.r===2.5),'rboom');ok(q.some(m=>m.k==='hit'&&m.d.id===903&&m.d.d===8),'Dornenhaut als hit');
    ok(q.some(m=>m.k==='rpull'&&m.d.id===901),'rpull packt den vordersten');ok(!q.some(m=>m.k==='rpull'&&m.d.id===904),'rpull durch einen Gegner hindurch');ok(q.some(m=>m.k==='rcrate'&&m.d.n===2&&m.d.x===5),'rcrate');
    /* Effekt des Hosts und Rückkehr als Gast */
    onNetMessage({t:'e',k:'fx',d:{k:'rboom',x:P.x,y:P.y,z:P.z-4,r:2.5}});for(const bad of [{k:'rboom'},{k:'rboom',x:'a',y:null,z:{}},{k:'rboom',x:1,y:2,z:3,r:'x'}])onNetMessage({t:'e',k:'fx',d:bad});
    rel({});RL.pend=[];P.hp=30;damagePlayer(999,P.x,P.z);eq(P.dead,true);step(800);/* Koop: erst 25 s am Boden, dann ausgeschieden */eq(P.respawnT,Infinity);eq(state,'playing');
    onNetMessage({t:'e',k:'wave',d:{n:5}});eq(P.dead,false);eq(P.hp,50);eq(RL.pend.length,1);
    eq(saveGame('run',true),false,'Gast speichert');RL.pend=[];render();updateHUD(.3);
    return ks.join(' ').slice(0,260);
  });
  o.textContent=L.join('\n')+'\nJS-FEHLER:\n'+__err.join('\n');
},800));
