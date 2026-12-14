'use strict';
window.isPointerLocked=()=>true;
window.addEventListener('load',()=>setTimeout(()=>{
  const lines=[];
  const T=(name,f)=>{try{f();lines.push('OK  '+name);}catch(e){lines.push('ERR '+name+' '+e.message);}};
  const ok=(v,m)=>{if(!v)throw Error(m);};
  const start=(seed,save)=>{beginRun(seed,save,'expedition');loadCb=null;enterPlay();};
  const step=n=>{refreshTargets();for(let i=0;i<n;i++)updateEnemies(1/30);};
  start(816312);
  T('Bei Spielbeginn bewohnt, auch in der Ferne',()=>{
    ok(WX===EXP_SIZE&&WZ===EXP_SIZE&&DAY_LENGTH===1200,'Grösse oder Tageslänge');
    ok(enemies.length===40&&enemies.every(e=>e.exR&&!e.tgt&&e.type!=='phantom'),'Startgruppe');
    const distances=enemies.map(e=>Math.hypot(P.x-e.x,P.z-e.z));
    ok(Math.min(...distances)>=32&&Math.max(...distances)>120,'Verteilung');
    ok(enemies.filter(e=>expCampD(e.x,e.z)<80).length>=8,'kaum Reviere am Lager');
    ok(enemies.filter(e=>expCampD(e.x,e.z)>120).length>=8,'kaum Reviere in der Ferne');
    for(const e of enemies){
      const d=ENEMY[e.type],v=variantOf(e);
      ok(Math.abs(e.hp-d.hp*(v?.hp??1)*1.1)<.001&&e.hp===e.maxHp,'Leben '+e.type);
      ok(Math.abs(e.dmg-d.dmg*(v?.dmg??1)*1.08)<.001,'Stärke '+e.type);
    }
    step(120);
    ok(enemies.some(e=>Math.hypot(e.x-e.homeX,e.z-e.homeZ)>.6)&&enemies.every(e=>!e.tgt),'Patrouillen');
  });
  T('Begrenzter Nachschub, erstes Phantom in der Nacht',()=>{
    ok(EXP.roamT===26&&wildLimit()===40,'Tagesrhythmus');
    expRoam(26);ok(enemies.length===40,'Überbevölkerung');
    enemies=[];expRoam(25);
    ok(!enemies.length,'zu früh');expRoam(1.1);
    ok(enemies.length>=1&&enemies.length<=2&&enemies.every(e=>Math.hypot(P.x-e.x,P.z-e.z)>=48),'Abstand oder Menge');
    G.dayT=.75;ok(wildLimit()===50,'Nachtlimit');expRoam(26);ok(enemies.some(e=>e.type==='phantom'),'kein Phantom');
    const n=enemies.length;ok(EXP.roamT===16,'Nachtrhythmus');expRoam(15);ok(n===enemies.length,'zu schnell');G.dayT=.25;
  });
  T('Gegnerrufe im Bestiarium',()=>{
    const old=BOOK.type,voices=new Set();
    try{
      for(const k of BOOK_TYPES){
        const v=SFX['call_'+k];ok(typeof v==='function'&&!voices.has(v),'Ruf fehlt für '+k);
        voices.add(v);BOOK.type=k;bookRender();UI.bookCall.click();
        if(WILD[k])ok(UI.bookInfo.textContent.includes(WILD[k][1]+' m'),'Sichtweite fehlt für '+k);
      }
    }finally{BOOK.type=old;bookRender();}
  });
  T('Laternen aus dem Rucksack',()=>{
    const m=inv.mats,w=m[B.PLANK],b=m[B.BRICK],l=m[B.LAMP];
    openInventory('bag');document.getElementById('craftLantern').click();closeInventory();
    ok(l===6&&m[B.LAMP]===8&&m[B.PLANK]===w-2&&m[B.BRICK]===b-1,'Kosten');
  });
  for(let x=36;x<108;x++)for(let z=38;z<59;z++){
    gset(x,50,z,B.GRASS);for(let y=51;y<WY;y++)gset(x,y,z,0);updTop(x,z);
  }
  const foe=(type,x)=>{
    Object.assign(P,{x:50.5,y:51,z:48.5,dead:false});
    const e=makeEnemy(type,x+.5,51,48.5,false,0);
    Object.assign(e,{exR:1,homeX:e.x,homeZ:e.z,idleT:9,senseT:0,memory:0});
    enemies=[e];step(1);return e;
  };
  const wall=t=>{for(let y=51;y<56;y++)for(let z=45;z<=51;z++)setBlock(55,y,z,t);};
  T('Artspezifische Sichtweite bei Tag und Nacht',()=>{
    ok(foe('walker',67).tgt===NET.id&&!foe('walker',69).tgt&&foe('runner',74).tgt===NET.id&&!foe('crawler',65).tgt,'Tag');
    G.dayT=.75;ok(foe('crawler',65).tgt===NET.id,'Nacht');G.dayT=.25;
  });
  T('Flucht um die Ecke und Rückkehr ins Revier',()=>{
    const e=foe('walker',62);step(24);ok(e.tgt===NET.id,'kein Ziel');
    wall(B.BRICK);step(14);ok(!e.seen&&e.memory>0,'Spur');
    step(110);ok(!e.tgt&&e.returning,'verfolgt weiter');
    step(240);ok(Math.hypot(e.x-e.homeX,e.z-e.homeZ)<6,'Rückweg');wall(0);
  });
  T('Flucht durch Distanz ohne Teleport',()=>{
    const e=foe('runner',62);ok(e.tgt,'kein Ziel');P.x=104;step(180);
    ok(!e.tgt&&Math.abs(e.x-e.homeX)<8,'folgt ausserhalb des Reviers');
  });
  T('Laternenlicht, Schatten und Abbau',()=>{
    P.x=104.5;refreshTargets();
    const spot=()=>wildSpot(58,48,'walker',true);
    ok(spot(),'kein freies Testfeld');setBlock(52,51,48,B.LAMP);
    ok(!spot(),'neuer Streuner im Lichtkreis');
    ok(lanternLight(58.5,51.5,48.5)&&!lanternLight(63.5,51.5,48.5),'Radius');
    wall(B.BRICK);ok(spot()&&!lanternLight(58.5,51.5,48.5),'Licht durch Wand');
    wall(0);setBlock(52,51,48,0);ok(!lanternLight(58.5,51.5,48.5),'Licht nach Abbau');
  });
  T('Phantome brennen nur unter freiem Himmel',()=>{
    setBlock(76,57,48,B.BRICK);
    const e=foe('phantom',76);step(6);ok(!e.burnT,'unter Dach');
    setBlock(76,57,48,0);step(14);ok(e.burnT>0&&e.hp<e.maxHp,'kein Sonnenbrand');
  });
  T('Spielstände vor und nach der Vergrösserung',()=>{
    setBlock(325,60,325,B.RAMPART);const large=snapshotGame();
    newRun(101,256,false);fire('start',false);setBlock(112,59,118,B.LAMP);
    const legacy=snapshotGame();delete legacy.size;delete legacy.wideVaults;
    ok(validSave(large),'grosser Stand abgelehnt');start(large.seed,large);
    ok(WX===EXP_SIZE&&wideVaults&&getB(325,60,325)===B.RAMPART&&ramparts.size===1,'grosse Welt');
    start(legacy.seed,legacy);
    ok(WX===256&&!wideVaults&&getB(112,59,118)===B.LAMP&&!ramparts.size,'alte Welt');
  });
  document.getElementById('__out').textContent=lines.join('\n')+'\nJS-FEHLER:\n'+__err.join('\n');
},800));
