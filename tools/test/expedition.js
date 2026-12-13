/* Expedition (Issue #3): Abnahme – keine Wellen, sicheres Lager, jede Auftragsart von der Annahme bis zur Abrechnung, Rohstoffe,
   Werkbank, Spezialmunition, Baupläne, Tod, Abschluss, Spielstand, Mehrspieler mit kaputten Netzdaten.
   Aufruf: tools/test/run.sh expedition.js dump x 40000 */
window.isPointerLocked=()=>true;
window.addEventListener('load',()=>setTimeout(()=>{
  const o=document.getElementById('__out'),L=[];
  const log=(...a)=>L.push(a.join(' '));
  const H=1/30,SEED=20261209;
  const T=(name,fn)=>{try{const r=fn();log('OK  '+name+(r!==undefined?' -> '+r:''));}catch(e){log('ERR '+name+': '+e.message+' | '+String(e.stack).split('\n').slice(1,4).join(' < '));}};
  const must=(c,msg)=>{if(!c)throw new Error(msg);};
  const f1=v=>v.toFixed(1);
  /* fester Zufall, damit Orte und Angebote in jedem Lauf dieselben sind */
  let rs=12345;Math.random=()=>{rs=(rs*1664525+1013904223)>>>0;return rs/4294967296;};
  let GOD=true;addMod('dmgIn',v=>GOD?0:v);
  let combat=0,minCamp=1e9;const seen=new Set();
  /* jeder Schritt: läuft eine Welle? wie nah am Lager ist ein Gegner erschienen? */
  const step=(n,dt)=>{
    for(let i=0;i<n;i++){
      time+=dt||H;simUpdate(dt||H);
      if(G.waveState==='combat'||(G.queue&&G.queue.length))combat++;
      for(const e of enemies)if(!seen.has(e.id)){seen.add(e.id);if(!e.exK&&e.type!=='nest')minCamp=Math.min(minCamp,expCampD(e.x,e.z));}
    }
  };
  const until=(fn,max)=>{let n=0;while(!fn()&&n<(max||3000)){step(1);n++;}return n*H;};
  const noKeys=()=>{for(const k in keys)keys[k]=false;firing=false;fireEdge=false;aiming=false;};
  const calm=()=>{enemies=enemies.filter(e=>e.type==='nest'||e===EXP.el);projs=[];fires=[];P.burnT=P.slowT=P.poisonT=0;};
  const tp=(x,z,dy)=>{x=clamp(x,4,WX-5);z=clamp(z,4,WZ-5);P.x=Math.floor(x)+.5;P.z=Math.floor(z)+.5;P.y=groundFeet(Math.floor(x),Math.floor(z));if(overlaps(P.x,P.y,P.z,P.hw,1.8))P.y=surfaceFeet(Math.floor(x),Math.floor(z));P.y+=dy||.02;P.vx=P.vy=P.vz=0;refreshTargets();};
  /* d Meter vor einem Ort, auf der Seite zum Lager */
  const near=(x,z,d)=>{const dx=EXP.camp.x-x,dz=EXP.camp.z-z,l=Math.hypot(dx,dz)||1;tp(x+dx/l*d,z+dz/l*d);};
  const board=()=>{const b=EXP.camp.bd;tp(b[0]+2,b[2]+1);};
  const bench=()=>{const b=EXP.camp.bn;tp(b[0]+2,b[2]+1);};
  const day=()=>{G.dayT=.1;EXP.pd=.1;},night=()=>{G.dayT=.6;EXP.pd=.6;};
  const hud=()=>{updateHUD(.25);updateHUD(.25);};
  const X=()=>G.exp;
  const cnt=t=>{let n=0;for(let i=0;i<blocks.length;i++)if(blocks[i]===t)n++;return n;};
  /* Blick auf einen Block richten und E drücken (von der ersten Seite aus, von der er zu sehen ist) */
  const useBlock=(x,y,z)=>{
    let hit=-1,pr='';
    for(const [ox,oz] of [[2,0],[-2,0],[0,2],[0,-2],[2,2],[-2,-2],[2,-2],[-2,2],[3,0],[0,3],[-3,0],[0,-3]]){
      tp(x+ox,z+oz);if(Math.abs(P.y-y)>2.5)continue;
      const dx=x+.5-P.x,dy=y+.5-(P.y+P.eye),dz=z+.5-P.z;
      yaw=Math.atan2(-dx,-dz);pitch=Math.atan2(dy,Math.hypot(dx,dz));
      updateLook();
      if(look&&look.x===x&&look.y===y&&look.z===z&&look.t<=4.6){hit=getB(x,y,z);break;}
    }
    if(hit>=0){pr=PROMPTS.map(f=>f()).filter(Boolean)[0]||'';interact();}
    return {hit,pr};
  };
  /* Angebot dieser Art an die Tafel hängen und an der Tafel annehmen */
  const offer=(k,lv,bio)=>{
    if((X().oc+1)%3===0)X().oc++;                                    /* Bauplan-Angebote prüft ein eigener Schritt */
    const bios=bio===undefined?expBiomes():[bio],of=expOffer(k,lv||1,bios,[]);
    X().offers=[of];
    return of;
  };
  const take=(k,lv,bio)=>{
    if(X().act)request('mQuit',{});
    calm();day();offer(k,lv,bio);board();request('mTake',{i:0});
    must(X().act&&X().act.k===k,'Auftrag «'+k+'» nicht angenommen');
    hud();
    return X().act;
  };
  const collect=()=>{
    const r0=X().rep,s0=PR.shards;board();request('mDone',{});
    must(!X().act,'Abrechnung an der Tafel schlägt fehl');
    return 'ruf '+r0+'→'+X().rep+', ◆ +'+(PR.shards-s0);
  };
  const markDist=(id,x,z)=>{const m=markers.get(id);return m?Math.hypot(m.x-x,m.z-z):1e9;};

  T('start',()=>{
    NET.mode='solo';NET.id=1;beginRun(SEED,null,'expedition');meshSome(3000,P.x,P.z);
    if(loadCb){const cb=loadCb;loadCb=null;cb();}else enterPlay();
    const c=EXP.camp;
    must(state==='playing'&&G.mode==='expedition'&&rule('missions')&&!rule('waves'),'Modus läuft nicht: '+state+' '+G.mode);
    must(c.bd&&c.bn&&getB(c.bd[0],c.bd[1],c.bd[2])===B.BOARD&&getB(c.bn[0],c.bn[1],c.bn[2])===B.BENCH,'Tafel oder Werkbank fehlt');
    must(X().offers.length===3&&X().rank===1&&X().rep===0,'Angebote: '+JSON.stringify(X().offers));
    must(!MODES.expedition.soon,'Modus ist noch gesperrt');
    return state+' · Tafel '+c.bd+' · Werkbank '+c.bn+' · Angebote: '+X().offers.map(q=>q.k+'/'+BIOMES[q.bio].name+'/'+q.lv).join(', ')+' · Tafeln in der Welt='+cnt(B.BOARD)+' Werkbänke='+cnt(B.BENCH);
  });

  /* ---------- keine Wellen, sicheres Lager, Streuner ---------- */
  let FAR=[0,0];
  T('keine wellen, nichts hängt an einer welle',()=>{
    const b=cnt(B.CRATE);
    step(Math.round(60/H));hud();render();
    const lab=UI.hWave.previousElementSibling.textContent,sub=UI.hWaveSub.textContent,mh=UI.modeHud.textContent;
    must(!combat&&G.waveState!=='combat'&&G.wave===1,'Welle läuft: '+combat+' '+G.waveState+' '+G.wave);
    must(!enemies.length,'Gegner im Lager: '+enemies.length);
    must(!projs.some(q=>q.kind==='supply')&&cnt(B.CRATE)===b,'Versorgungskiste ohne Welle');
    must(lab==='Rang'&&UI.hWave.textContent==='1'&&sub.startsWith('Tag 1')&&mh.includes('Rang 1 · Ruf 0 / 3'),'Anzeige: '+[lab,UI.hWave.textContent,sub,mh]);
    must(!has(EVENTS,G.event)||!G.event,'Wetter-Ereignis ohne Welle: '+G.event);
    return '60 s im Lager: Wellenschritte='+combat+', Gegner='+enemies.length+', Kisten vom Himmel=0 · oben links «'+lab+' '+UI.hWave.textContent+'», darunter «'+sub+'» · Mitte «'+mh+'»';
  });
  const roam=(sec)=>{
    calm();enemies=[];tp(FAR[0],FAR[1]);EXP.roamT=0;
    let peak=0,ph=0;
    for(let i=0;i<sec;i++){
      step(Math.round(1/H));tp(FAR[0],FAR[1]);
      let c=0;for(const e of enemies)if(!e.dead&&Math.hypot(e.x-P.x,e.z-P.z)<70){c+=ENEMY[e.type].cost*(e.elite?2:1);if(e.type==='phantom')ph++;}
      peak=Math.max(peak,c);
    }
    return {peak,ph,n:enemies.length};
  };
  T('streuner: tag, nacht, lager bleibt frei',()=>{
    /* Ort 80–100 m vom Lager auf festem Boden */
    for(let a=0;a<6.3&&!FAR[0];a+=.3){const x=Math.round(EXP.camp.x+Math.cos(a)*85),z=Math.round(EXP.camp.z+Math.sin(a)*85);if(x>20&&z>20&&x<WX-20&&z<WZ-20&&groundFeet(x,z)>SEA+1)FAR=[x,z];}
    must(FAR[0],'kein Ort ausserhalb des Lagers');
    const luck=clamp(Math.hypot(FAR[0]-WX/2,FAR[1]-WZ/2)/170+G.wave*.015,0,.6),bud=r=>(2+r)*(1+luck*2);
    day();const d1=roam(40);
    night();const n1=roam(40);
    X().rep=12;X().rank=4;day();const d4=roam(40);
    X().rep=0;X().rank=1;G.wave=1;
    must(d1.peak>0&&n1.peak>d1.peak*1.4&&d4.peak>d1.peak,'Budget: Tag '+d1.peak+' Nacht '+n1.peak+' Rang 4 '+d4.peak);
    must(d1.ph===0&&n1.ph>0,'Phantome: Tag '+d1.ph+' Nacht '+n1.ph);
    must(minCamp>=EXP_CAMP_R,'Gegner erscheint '+f1(minCamp)+' m vom Lager');
    /* Spieler am Lagerrand: Streuner erscheinen trotzdem nie im Umkreis von 25 m */
    calm();enemies=[];night();
    for(let i=0;i<30;i++){tp(EXP.camp.x+27,EXP.camp.z);EXP.roamT=0;step(15);}
    const edge=enemies.length;
    must(minCamp>=EXP_CAMP_R,'am Lagerrand erscheint ein Gegner '+f1(minCamp)+' m vom Lager');
    calm();enemies=[];board();night();step(Math.round(20/H));
    must(!enemies.length,'nachts erscheinen Gegner, obwohl der Spieler im Lager steht');
    day();
    return 'Budget am Ort (Glück '+luck.toFixed(2)+'): Tag '+f1(bud(1))+', Nacht '+f1(bud(1)*2)+', Rang 4 '+f1(bud(4))+' · gemessene Spitze der Gegnerkosten: Tag '+f1(d1.peak)+', Nacht '+f1(n1.peak)+', Rang 4 '+f1(d4.peak)+
      ' · Phantome Tag/Nacht '+d1.ph+'/'+n1.ph+' · am Lagerrand '+edge+' Gegner, nächster Erscheinungsort '+f1(minCamp)+' m vom Lager · im Lager nachts 0';
  });

  /* ---------- Tafel und die fünf Auftragsarten ---------- */
  T('tafel: taste E, reiter, annehmen nur an der tafel',()=>{
    const b=EXP.camp.bd;
    calm();enemies=[];day();offer('nest',1);
    tp(FAR[0],FAR[1]);request('mTake',{i:0});
    must(!X().act,'Annahme ausserhalb des Lagers');
    hud();must(markDist('exb',b[0]+.5,b[2]+.5)<1,'keine Marke zur Tafel');
    const u=useBlock(b[0],b[1],b[2]);
    must(u.hit===B.BOARD&&u.pr.startsWith('E  Auftragstafel')&&invOpen&&invTab==='exm','E an der Tafel: '+JSON.stringify(u)+' '+invOpen+' '+invTab);
    const tabs=document.querySelector('#inv .inv-tabs').textContent,cards=document.querySelectorAll('#inv .exp-grid .exp-card');
    must(tabs.includes('Aufträge')&&tabs.includes('Werkbank')&&cards.length===1,'Reiter: '+tabs+' Karten '+cards.length);
    const card=cards[0].textContent,btn=cards[0].querySelector('button');
    must(card.includes('Nest ausräuchern')&&card.includes('Gefahrenstufe 1')&&card.includes('Ruf')&&card.includes(BIOMES[X().offers[0].bio].name)&&!btn.disabled,'Karte: '+card);
    btn.click();closeInventory();
    must(X().act&&X().act.k==='nest'&&!X().offers.length,'Knopf «Annehmen» wirkt nicht');
    request('mTake',{i:0});offer('bounty',1);request('mTake',{i:0});
    must(X().act.k==='nest'&&X().offers.length===1,'zweiter Auftrag zur selben Zeit');
    return 'Hinweis «'+u.pr+'» · Reiter: '+tabs+' · Karte: '+card;
  });
  T('auftrag nest: 3 knoten, brut, feuer doppelt',()=>{
    const m=X().act,n=m.pts.length>>2,r=[];
    must(n===3&&m.need===3,'Knoten: '+n);
    for(let i=0;i<n;i++)must(getB(m.pts[i*4],m.pts[i*4+1],m.pts[i*4+2])===B.NEST&&biomeAt(m.pts[i*4],m.pts[i*4+2])!==undefined,'Knotenblock '+i+' fehlt');
    hud();
    for(let i=0;i<n;i++)must(markDist('ex'+i*4,m.pts[i*4]+.5,m.pts[i*4+2]+.5)<1,'Marke '+i+' führt nicht zum Knoten');
    must(biomeAt(m.pts[0],m.pts[2])===m.bio,'erster Knoten liegt nicht im Zielbiom');
    const mk=markers.get('ex0');
    near(m.pts[0],m.pts[2],7);step(10);
    const nests=enemies.filter(e=>e.type==='nest');
    must(nests.length===3,'Knoten-Gegner: '+nests.length);
    const t=until(()=>enemies.some(e=>e.exK),900);
    const kids=enemies.filter(e=>e.exK).length;must(kids>0,'Knoten brütet nicht');
    step(Math.round(40/H));near(m.pts[0],m.pts[2],7);
    const cap=enemies.filter(e=>e.exK&&!e.dead).length;
    must(cap<=(2+m.lv)*3,'Brut ohne Deckel: '+cap);
    /* Feuer: Flammenwerfer und Brandmunition treffen doppelt, Brennen zählt ein zweites Mal */
    const e=nests[0],hp0=e.hp;
    const a=mod('hitDmg',100,e,{inst:{id:'rifle'}}),b=mod('hitDmg',100,e,{inst:{id:'flame'}}),c=mod('hitDmg',100,enemies.find(q=>q.exK),{inst:{id:'flame'}});
    must(a===100&&b===200&&c===100,'Feuerschaden: '+[a,b,c]);
    const w=enemies.find(q=>q.exK&&!q.dead&&ENEMY[q.type].hp>60);
    calm();
    const d0=e.hp;igniteEnemy(e,NET.id,3);step(Math.round(1/H));const burnN=d0-e.hp;
    must(burnN>10,'Brennen wirkt am Knoten nicht: '+burnN);
    for(const q of nests){damageEnemy(q,1e9,false,0,0,NET.id);}
    step(4);
    must(m.st==='back'&&m.prog===3,'nicht erfüllt: '+m.st+' '+m.prog);
    for(let i=0;i<n;i++)must(getB(m.pts[i*4],m.pts[i*4+1],m.pts[i*4+2])===B.AIR,'Knotenblock '+i+' bleibt stehen');
    hud();must(markDist('exb',EXP.camp.bd[0]+.5,EXP.camp.bd[2]+.5)<1&&!markers.has('ex0'),'Marke zeigt nicht zur Tafel');
    tp(FAR[0],FAR[1]);request('mDone',{});must(X().act,'Abrechnung ausserhalb des Lagers');
    const res0=inv.res[m.rs[0]]|0,xp=collect();
    must(X().rep===1&&X().n===1&&(inv.res[m.rs[0]]|0)===res0+m.rs[1],'Belohnung: ruf '+X().rep+' res '+JSON.stringify(inv.res));
    return 'Knoten in '+BIOMES[m.bio].name+' · erste Brut nach '+f1(t)+' s, nach 40 s leben '+cap+' (Deckel '+(2+m.lv)*3+') · Treffer 100 → Gewehr '+a+', Flammenwerfer '+b+' · 1 s Brennen kostet '+f1(burnN)+' LP · '+xp+', +'+m.rs[1]+' '+RESOURCES[m.rs[0]].name;
  });
  T('auftrag kopfgeld: benannter elite, zwei eigenschaften, epische waffe',()=>{
    const m=take('bounty',2);
    must(m.nm&&m.tr.length===2&&m.st==='go','Kopfgeld: '+JSON.stringify(m));
    must(markDist('ex0',m.x,m.z)<1&&markers.get('ex0').text===m.nm,'Marke: '+JSON.stringify(markers.get('ex0')&&markers.get('ex0').text));
    near(m.x,m.z,20);step(5);
    const e=EXP.el;
    must(m.st==='fight'&&e&&e.elite&&G.bossId===e.id,'Elite erscheint nicht: '+m.st);
    hud();const bar=UI.bossName?UI.bossName.textContent:'';
    /* Eigenschaften: alle vier einzeln prüfen */
    const hpN=ENEMY[m.ty].hp*2.5;
    m.tr=['heal','call'];e.hp=e.maxHp*.5;e.exHp=e.hp;e.exHit=time-5;e.exT=.1;
    const k0=enemies.length,h0=e.hp;step(Math.round(2/H));
    const healed=e.hp-h0,called=enemies.length-k0;
    must(healed>0&&called>=2,'heilt/ruft nicht: '+healed+' '+called);
    hud();must(markDist('ex0',e.x,e.z)<3,'Marke folgt dem Elite nicht');
    const l0=loot.length;
    damageEnemy(e,1e9,true,0,0,NET.id);step(3);
    const drop=loot.slice(l0).find(q=>q.k==='weapon'&&q.w&&q.w.rar===2);
    must(m.st==='back'&&drop,'kein epischer Fund: '+JSON.stringify(loot.slice(l0).map(q=>q.k+(q.w?q.w.rar:''))));
    must(!G.bossId,'Bossleiste bleibt stehen');
    const xp=collect();
    return m.nm+' ('+enemyLabel(m.ty,e.v,true)+', '+Math.round(e.maxHp)+' LP statt '+Math.round(hpN)+') · Leiste «'+bar+'» · heilt +'+f1(healed)+' LP in 2 s, ruft '+called+' · lässt fallen: '+WEAPONS[drop.w.id].name+' '+RARITY[drop.w.rar].name+' · '+xp;
  });

  const speedRun=()=>{                                                /* W + Umschalt: höchstes Tempo in 1,5 s */
    noKeys();P.dashCd=0;yaw=Math.atan2(-(EXP.camp.x-P.x),-(EXP.camp.z-P.z));pitch=0;step(8);keys.KeyW=true;keys.ShiftLeft=true;
    let v=0;for(let i=0;i<45;i++){step(1);v=Math.max(v,Math.hypot(P.vx,P.vz));}
    noKeys();return v;
  };
  const dashTry=()=>{noKeys();P.dashCd=0;P.dashT=0;step(2);P.wantDash=true;keys.KeyW=true;step(1);const d=P.dashT>0;noKeys();step(12);return d;};
  let SPOT=[0,0];
  T('auftrag kristall: tragen ohne sprint und dash, hinterhalt, lager',()=>{
    /* freie Strecke ausserhalb des Lagers zum Messen */
    for(let a=0;a<6.3&&!SPOT[0];a+=.4){
      const x=Math.round(EXP.camp.x+Math.cos(a)*62),z=Math.round(EXP.camp.z+Math.sin(a)*62);let ok=x>20&&z>20&&x<WX-20&&z<WZ-20;
      for(let k=0;k<14&&ok;k++){const px=Math.round(x+(EXP.camp.x-x)/62*k),pz=Math.round(z+(EXP.camp.z-z)/62*k);if(Math.abs(groundFeet(px,pz)-groundFeet(x,z))>1||groundFeet(px,pz)<=SEA)ok=false;}
      if(ok)SPOT=[x,z];
    }
    must(SPOT[0],'keine freie Strecke');
    const m=take('geode',2),p=m.pts.slice(0,3);
    must(getB(p[0],p[1],p[2])===B.GEODE&&markDist('ex0',p[0]+.5,p[2]+.5)<1&&biomeAt(p[0],p[2])===m.bio,'Kristall oder Marke fehlt');
    near(m.x,m.z,25);step(5);
    const guard=enemies.filter(e=>e.exK).length;must(guard===2+m.lv,'Wachen am Kristall: '+guard);
    calm();tp(SPOT[0],SPOT[1]);const v0=speedRun(),d0=(tp(SPOT[0],SPOT[1]),dashTry());
    const u=useBlock(p[0],p[1],p[2]);
    must(u.hit===B.GEODE&&u.pr==='E  Kristall aufnehmen','E am Kristall: '+JSON.stringify(u));
    must(m.st==='carry'&&m.by===NET.id&&getB(p[0],p[1],p[2])===B.AIR,'nicht aufgenommen: '+m.st);
    step(2);must(EXP.carry&&(playerFlags()&FLAG.CARRY)===FLAG.CARRY,'Träger-Flag fehlt: '+playerFlags());
    calm();tp(SPOT[0],SPOT[1]);m.t=99;const v1=speedRun(),d1=(tp(SPOT[0],SPOT[1]),dashTry());
    inv.gear.drone={lines:{collect:0,guard:0,scout:0,carry:3},hp:DRONE.hp,downT:0};must(droneCarries(),'Drohne trägt nicht');tp(SPOT[0],SPOT[1]);const v2=speedRun(),d2=(tp(SPOT[0],SPOT[1]),dashTry());delete inv.gear.drone;
    must(v0>7&&v1<5.6&&v1>4.5&&!d1&&d0&&v2>7&&d2,'Sprint/Dash: frei '+f1(v0)+'/'+d0+' Träger '+f1(v1)+'/'+d1+' mit Drohne '+f1(v2)+'/'+d2);
    hud();const mh=UI.modeHud.textContent;
    must(markDist('exb',EXP.camp.bd[0]+.5,EXP.camp.bd[2]+.5)<1&&mh.includes('Kein Sprint, kein Dash'),'Anzeige beim Tragen: '+mh);
    calm();enemies=[];tp(FAR[0],FAR[1]);m.t=.2;step(15);
    const amb=enemies.filter(e=>e.exK),ahead=amb.every(e=>expCampD(e.x,e.z)<expCampD(P.x,P.z)+8);
    must(amb.length>=1+m.lv-1&&ahead,'Hinterhalt: '+amb.length+' voraus='+ahead);
    board();step(2);
    must(m.st==='back'&&!EXP.carry&&!(playerFlags()&FLAG.CARRY),'nicht abgeliefert: '+m.st);
    const xp=collect();
    /* Träger stirbt: Auftrag gescheitert, Belohnung weg */
    const m2=take('geode',1),q=m2.pts.slice(0,3),rep=X().rep,sh=PR.shards;
    calm();enemies=[];request('mUse',{x:q[0],y:q[1],z:q[2]});must(!m2.by,'Aufnehmen aus der Ferne');
    useBlock(q[0],q[1],q[2]);must(X().act&&X().act.st==='carry','zweiter Kristall nicht aufgenommen');
    GOD=false;damagePlayer(1e9,P.x,P.z,true);GOD=true;step(3);
    must(P.dead&&!X().act&&X().rep===rep&&PR.shards<=sh,'Scheitern: '+JSON.stringify(X().act));
    until(()=>!P.dead,400);
    return 'Tempo frei '+f1(v0)+' m/s, als Träger '+f1(v1)+' m/s, Dash frei/Träger '+d0+'/'+d1+', mit tragender Drohne '+f1(v2)+' m/s und Dash '+d2+' · Wachen '+guard+' · Hinterhalt mit '+amb.length+' Gegnern voraus · '+xp+' · Träger gefallen: Auftrag weg, Ruf bleibt '+rep;
  });
  T('auftrag abwurfzone: 90 s halten, kleine wellen, kiste',()=>{
    const m=take('drop',2);
    must(markDist('ex0',m.x,m.z)<1&&m.st==='go','Marke/Zustand');
    tp(m.x,m.z);step(3);
    must(m.st==='hold'&&m.lim>EXP_DROP.lim-1,'hält nicht: '+m.st+' '+m.lim);
    let waves=0,last=0,peak=0;
    for(let i=0;i<20;i++){step(Math.round(1/H));tp(m.x,m.z);}
    const t20=m.t;
    tp(m.x+EXP_DROP.r+6,m.z);for(let i=0;i<10;i++){step(Math.round(1/H));tp(m.x+EXP_DROP.r+6,m.z);}
    const tOut=m.t;must(Math.abs(t20-20)<1&&Math.abs(tOut-t20)<.2,'Zeit zählt falsch: '+t20+' '+tOut);
    hud();const mh=UI.modeHud.textContent;must(mh.includes('Halten 20 / 90 s'),'Anzeige: '+mh);
    const l0=loot.length;
    for(let i=0;i<75&&m.st==='hold';i++){
      step(Math.round(1/H));tp(m.x,m.z);
      const k=enemies.filter(e=>e.exK&&!e.dead).length;peak=Math.max(peak,k);if(k>last)waves++;last=k;
      if(i%10===9)for(const e of enemies)if(e.exK)damageEnemy(e,1e9,false,0,0,NET.id);
    }
    must(m.st==='back'&&waves>=3,'nicht gehalten: '+m.st+' t='+m.t+' wellen='+waves);
    must(projs.some(q=>q.kind==='supply'),'keine Versorgungskiste im Anflug');
    enemies=[];until(()=>!projs.some(q=>q.kind==='supply'),600);
    const got=loot.filter(q=>Math.hypot(q.x-m.x,q.z-m.z)<8&&q.age<3).length;must(got>=4,'Kiste landet nicht: '+got);
    const xp=collect();
    /* Zeit läuft ab */
    const m2=take('drop',1),rep=X().rep;tp(m2.x,m2.z);step(3);tp(FAR[0],FAR[1]);m2.lim=1;step(Math.round(1.5/H));
    must(!X().act&&X().rep===rep,'läuft nicht ab');
    return 'im Kreis 20 s → '+f1(t20)+' s, 10 s ausserhalb → '+f1(tOut)+' s · '+waves+' Wellen, höchstens '+peak+' Gegner zugleich · Kiste gelandet ('+got+' Fundstücke) · '+xp+' · Frist ('+EXP_DROP.lim+' s) abgelaufen: Auftrag weg';
  });
  T('auftrag funkmasten: drei biome, vor der nacht doppelt',()=>{
    const m=take('mast',3),n=m.pts.length>>2,bio=[],sh0=PR.shards,r0=inv.res[m.rs[0]]|0;
    must(n===3,'Masten: '+n);
    for(let i=0;i<n;i++){
      const x=m.pts[i*4],y=m.pts[i*4+1],z=m.pts[i*4+2];
      must(getB(x,y,z)===B.MAST&&getB(x,y+1,z)===B.METAL&&getB(x,y+3,z)===B.METAL,'Mast '+i+' fehlt');
      must(markDist('ex'+i*4,x+.5,z+.5)<1,'Marke '+i);
      bio.push(biomeAt(x,z));
    }
    must(new Set(bio).size===3,'Biome nicht verschieden: '+bio);
    near(m.pts[0],m.pts[2],15);step(5);
    const guard=enemies.filter(e=>e.exK).length;must(guard===1+m.lv,'Wachen: '+guard);
    calm();enemies=[];
    let pr='';
    for(let i=0;i<n;i++){
      const x=m.pts[i*4],y=m.pts[i*4+1],z=m.pts[i*4+2],u=useBlock(x,y,z);pr=u.pr;
      must(u.hit===B.MAST&&getB(x,y,z)===B.MASTON&&getB(x,y+4,z)===B.LAMP,'Mast '+i+' schaltet nicht: '+JSON.stringify(u));
      calm();enemies=[];day();
    }
    must(m.st==='back'&&m.dbl===1,'nicht erfüllt/nicht doppelt: '+m.st+' '+m.dbl);
    const xp=collect(),sh=PR.shards-sh0,rs=(inv.res[m.rs[0]]|0)-r0;
    must(sh===m.sh*2&&rs===m.rs[1]*2,'doppelte Belohnung: ◆ '+sh+' von '+m.sh+', Rohstoff '+rs+' von '+m.rs[1]);
    /* Nacht bricht vor dem dritten Mast herein: einfache Belohnung */
    const m2=take('mast',1),s1=PR.shards;
    for(let i=0;i<3;i++){if(i===2)night();const x=m2.pts[i*4],y=m2.pts[i*4+1],z=m2.pts[i*4+2];useBlock(x,y,z);calm();enemies=[];}
    must(m2.st==='back'&&m2.dbl===0,'Nacht: '+m2.st+' '+m2.dbl);
    day();collect();
    must(PR.shards-s1===m2.sh,'einfache Belohnung: '+(PR.shards-s1)+' statt '+m2.sh);
    return 'Masten in '+bio.map(b=>BIOMES[b].name).join(', ')+' · Hinweis «'+pr+'» · Wachen '+guard+' · vor der Nacht: ◆ '+sh+' (angeboten '+m.sh+'), '+rs+' '+RESOURCES[m.rs[0]].name+' (angeboten '+m.rs[1]+') · '+xp+' · nach Einbruch der Nacht: ◆ '+m2.sh;
  });

  /* ---------- Rohstoffe ---------- */
  const aimAt=e=>{const dx=e.x-P.x,dy=e.y+e.hh*.55-(P.y+P.eye),dz=e.z-P.z;yaw=Math.atan2(-dx,-dz);pitch=Math.atan2(dy,Math.hypot(dx,dz));};
  /* Gegner 6 m vor den Spieler stellen (bleibt stehen) */
  const dummy=(type,v,dist)=>{
    let ox=dist||6,oz=0;
    for(let a=0;a<16;a++){                                            /* Richtung mit freier Sicht vom Auge zur Mitte des Gegners */
      const cx=Math.cos(a*.3927)*(dist||6),cz=Math.sin(a*.3927)*(dist||6),g=groundFeet(Math.floor(P.x+cx),Math.floor(P.z+cz));
      let ok=Math.abs(g-P.y)<2.1&&!overlaps(P.x+cx,g,P.z+cz,.6,2.4);
      for(let k=1;k<=12&&ok;k++)if(getB(Math.floor(P.x+cx*k/12),Math.floor(P.y+1.62+(g+1.3-P.y-1.62)*k/12),Math.floor(P.z+cz*k/12))!==B.AIR)ok=false;
      if(ok){ox=cx;oz=cz;break;}
    }
    const e=makeEnemy(type||'brute',P.x+ox,P.y,P.z+oz,false,v||0);e.y=groundFeet(Math.floor(e.x),Math.floor(e.z));e.speed=0;e.hp=e.maxHp=5000;e.cd=1e9;e.ox=ox;e.oz=oz;
    enemies.push(e);return e;
  };
  const shoot=(e,n)=>{
    const s0=G.stats.shots;W.cd=0;W.switchT=0;
    for(let i=0;i<400&&G.stats.shots-s0<n;i++){e.x=P.x+e.ox;e.z=P.z+e.oz;e.kx=e.kz=0;e.cd=1e9;aimAt(e);firing=true;fireEdge=true;step(1);}
    firing=false;fireEdge=false;step(2);
    return G.stats.shots-s0;
  };
  T('rohstoffe: jeder ist in seinem biom zu finden und steckt in einem rezept',()=>{
    calm();enemies=[];if(X().act)request('mQuit',{});
    inv.res={};
    /* Quellen in der Welt zählen */
    const src={dust:[],ember:[],frost:[],fiber:[],resin:[]},where={};
    for(let y=1;y<WY-1;y++)for(let z=2;z<WZ-2;z++)for(let x=2;x<WX-2;x++){
      const t=blocks[bIdx(x,y,z)];let k='';
      if(t===B.CRYSTAL)k='dust';else if(t===B.ICE)k='frost';else if(t===B.CACTUS)k='fiber';
      else if(t===B.LOG&&biomeAt(x,z)===BIOME.AUTUMN)k='resin';
      else if(t===B.BASALT&&(getB(x+1,y,z)===B.LAVA||getB(x-1,y,z)===B.LAVA||getB(x,y+1,z)===B.LAVA||getB(x,y,z+1)===B.LAVA||getB(x,y,z-1)===B.LAVA))k='ember';
      if(!k)continue;
      src[k].push([x,y,z]);
      const b=BIOMES[biomeAt(x,z)].name;where[k]=where[k]||{};where[k][b]=(where[k][b]||0)+1;
    }
    const r=[];
    for(const k in src){
      must(src[k].length>0,'keine Quelle für '+k);
      let n=0;
      for(const p of src[k]){if(inv.res[k])break;n++;harvestBlock(p[0],p[1],p[2],getB(p[0],p[1],p[2]));}
      must(inv.res[k]>0,k+' fällt beim Abbau nicht');
      r.push(RESOURCES[k].name+': '+src[k].length+' Quellen ('+Object.keys(where[k]).sort((a,b)=>where[k][b]-where[k][a]).slice(0,3).map(b=>b+' '+where[k][b]).join(', ')+'), Fund nach '+n+(n===1?' Block':' Blöcken'));
    }
    /* Varianten-Gegner lassen den Rohstoff ihres Bioms fallen */
    const drops={};
    for(let v=1;v<VARIANTS.length;v++){
      const bio=BIOMES.findIndex(b=>b.variant===v);let got=0,tot=0;
      for(let i=0;i<40;i++){
        const l0=loot.length;tp(FAR[0],FAR[1]);const e=dummy('walker',v);damageEnemy(e,1e9,false,0,0,NET.id);
        const d=loot.slice(l0).find(q=>q.k==='res');tot++;if(d){got++;must(d.b===RES_VARIANT[v],'falscher Rohstoff: '+d.b);}
        enemies=[];loot=loot.filter(q=>q.k==='res'&&q.b===RES_VARIANT[v]).slice(0,1);
      }
      must(got>8&&got<30,'Fallrate '+VARIANTS[v].name+': '+got+'/'+tot);
      drops[RES_VARIANT[v]]=VARIANTS[v].name+'-Gegner ('+BIOMES[bio].name+') '+got+'/'+tot;
    }
    /* Gift-Gegner erscheinen im Sumpf bzw. Pilzwald von selbst */
    let sw=null;for(const p of biomeSeeds)if(BIOMES[p[2]].variant===4&&!sw)sw=p;
    must(sw,'kein Sumpf oder Pilzwald in dieser Welt');
    let pv=0;for(let i=0;i<60;i++)if(rollVariant(sw[0],sw[1])===4)pv++;
    must(pv>25,'Gift-Variante im Biom zu selten: '+pv);
    /* Aufheben: Rohstoff wandert ins Inventar */
    const g0=inv.res.gland|0;tp(FAR[0],FAR[1]);loot=[];spawnLoot([{k:'res',b:'gland',n:2,vx:0,vy:0,vz:0}],P.x,P.y+.5,P.z);until(()=>(inv.res.gland|0)>g0,200);
    must((inv.res.gland|0)===g0+2,'Aufheben: '+inv.res.gland);
    const use={};for(const R of RECIPES)if(!R.bp)for(const k in R.res)(use[k]=use[k]||[]).push(R.name);
    for(const k of RES_ORDER)must(use[k]&&use[k].length,'kein Rezept für '+k);
    return r.join(' · ')+' · Gegner: '+RES_ORDER.filter(k=>drops[k]).map(k=>RESOURCES[k].name+' von '+drops[k]).join(', ')+' · Gift-Variante im '+BIOMES[sw[2]].name+' '+pv+'/60 · Rezepte je Rohstoff: '+RES_ORDER.map(k=>RESOURCES[k].name+' '+use[k].length).join(', ');
  });

  /* ---------- Werkbank ---------- */
  const stock=()=>{for(const k of RES_ORDER)inv.res[k]=20;inv.mats[B.GLASS]=10;inv.mats[B.METAL]=10;};
  T('werkbank: rezepte, rang, nur im lager',()=>{
    calm();enemies=[];loot=[];stock();
    for(const k of THROW_ORDER)inv.throw[k]=0;PR.med=0;PR.buffs={};
    inv.weapons.rifle=newWeapon('rifle',1,null,0);switchWeapon('rifle');step(20);
    X().rep=0;X().rank=1;
    const b=EXP.camp.bn,u=useBlock(b[0],b[1],b[2]);
    must(u.hit===B.BENCH&&u.pr==='E  Werkbank'&&invOpen&&invTab==='exb','E an der Werkbank: '+JSON.stringify(u));
    const cards=[...document.querySelectorAll('#inv .inv-sec')[1].querySelectorAll('.exp-card')],locked=cards.filter(c=>c.classList.contains('lock')).length;
    const tiles=document.querySelectorAll('#inv .exp-tile').length;
    must(tiles===6&&cards.length===8&&locked===6,'Werkbank-Reiter: Kacheln '+tiles+' Karten '+cards.length+' gesperrt '+locked);
    cards.find(c=>c.textContent.includes('Molotow')).querySelector('button').click();
    must(inv.throw.molotov===1&&inv.res.resin===19&&inv.mats[B.GLASS]===8,'Knopf «Herstellen»: '+inv.throw.molotov+' '+inv.res.resin+' '+inv.mats[B.GLASS]);
    closeInventory();
    request('craft',{k:'med'});must(PR.med===0&&inv.res.dust===20,'Heiltrank schon auf Rang 1');
    request('craft',{k:'aburn'});must(!inv.weapons.rifle.ammoN,'Spezialmunition schon auf Rang 1');
    X().rep=7;X().rank=3;
    tp(FAR[0],FAR[1]);request('craft',{k:'med'});must(PR.med===0&&inv.res.dust===20,'Herstellen ausserhalb des Lagers');
    bench();
    const r=[];
    request('craft',{k:'frostg'});must(inv.throw.frost===1&&inv.res.frost===19&&inv.mats[B.METAL]===9,'Frostgranate');
    request('craft',{k:'med'});must(PR.med===1&&inv.res.dust===18&&inv.res.resin===18,'Heiltrank: '+PR.med+' '+inv.res.dust+' '+inv.res.resin);
    request('craft',{k:'fward'});must(PR.buffs.fward===BUFF_TIME&&inv.res.ember===19&&inv.res.fiber===19,'Feuerschutz');
    request('craft',{k:'cward'});must(PR.buffs.cward===BUFF_TIME&&inv.res.frost===18&&inv.res.fiber===18,'Kälteschutz');
    for(const [k,t,res] of [['aburn','burn','ember'],['aslow','slow','frost'],['apois','poison','gland']]){
      const n0=inv.res[res];request('craft',{k});const w=inv.weapons.rifle;
      must(w.ammoT===t&&w.ammoN===60&&inv.res[res]===n0-2,k+': '+w.ammoT+' '+w.ammoN+' '+inv.res[res]);
    }
    request('craft',{k:'apois'});must(inv.weapons.rifle.ammoN===120,'gleiche Sorte stapelt nicht: '+inv.weapons.rifle.ammoN);
    switchWeapon('pick');step(20);const g0=inv.res.gland;request('craft',{k:'apois'});must(inv.res.gland===g0,'Munition für die Spitzhacke');
    switchWeapon('rifle');step(20);
    inv.res.dust=1;request('craft',{k:'med'});must(PR.med===1&&inv.res.dust===1,'Herstellen ohne Zutaten');
    X().bp=[];for(const k of ['quatsch',null,{},'bpglider','__proto__'])request('craft',{k});
    must(!inv.gear.glider,'Bauplan ohne Bauplan gebaut');
    /* Schutztränke: 3 s im Feuer bzw. verlangsamt */
    const inFire=buff=>{
      PR.buffs={};if(buff)PR.buffs[buff]=BUFF_TIME;fires=[];P.hp=maxHp();P.armor=0;P.burnT=0;tp(FAR[0],FAR[1]);enemies=[];
      spawnFire(P.x,P.y,P.z,3,8,0,1);GOD=false;step(Math.round(3/H));GOD=true;const d=maxHp()-P.hp;fires=[];P.burnT=0;P.hp=maxHp();return d;
    };
    const f0=inFire(''),f1x=inFire('fward');
    must(f0>5&&f1x===0,'Feuerschutz: ohne '+f0+' mit '+f1x);
    PR.buffs={};P.slowT=3;step(2);const s0=P.slowT;PR.buffs.cward=BUFF_TIME;P.slowT=3;step(2);const s1=P.slowT;PR.buffs={};P.slowT=0;
    must(s0>2&&s1===0,'Kälteschutz: '+s0+' '+s1);
    return 'Rang 1: '+locked+' von 8 Rezepten gesperrt · Molotow per Knopf, Frostgranate, Heiltrank (Medikits '+PR.med+'), beide Schutztränke, drei Munitionsarten hergestellt · ausserhalb des Lagers und ohne Zutaten abgelehnt · 3 s im Feuer: −'+Math.round(f0)+' LP, mit Feuerschutz −'+f1x+' · Verlangsamung mit Kälteschutz sofort weg';
  });
  T('spezialmunition: wirkt und zählt herunter',()=>{
    calm();enemies=[];loot=[];tp(SPOT[0],SPOT[1]);yaw=0;pitch=0;
    const w=inv.weapons.rifle,r=[];w.mag=30;w.res=240;
    hud();
    const set=(t,n)=>{w.ammoT=t;w.ammoN=n;w.mag=30;enemies=[];return dummy('brute');};
    let e=set('burn',60);const n1=shoot(e,5);
    must(w.ammoN===60-n1&&e.burnT>0,'Brand: '+w.ammoN+' '+e.burnT);
    hud();const chip=EXP.ammoEl.textContent;must(chip==='Brandmunition · '+w.ammoN&&!EXP.ammoEl.classList.contains('hidden'),'Anzeige: '+chip);
    r.push('Brand: '+n1+' Schuss → Rest '+w.ammoN+', Gegner brennt '+f1(e.burnT)+' s');
    e=set('slow',60);shoot(e,3);must(e.slowT>0,'Frost: '+e.slowT);r.push('Frost: verlangsamt '+f1(e.slowT)+' s');
    e=set('slow',60);e.v=1;shoot(e,3);must(!(e.slowT>0),'Frost-Gegner wird verlangsamt');r.push('Frost-Gegner bleibt schnell');
    e=set('poison',60);shoot(e,3);must(e.poisT>0,'Gift: '+e.poisT);
    const h0=e.hp;step(Math.round(2/H));const pd=h0-e.hp;must(pd>10,'Gift ohne Schaden: '+pd);r.push('Gift: '+f1(pd)+' LP in 2 s ohne weiteren Treffer');
    e=set('poison',60);e.v=4;shoot(e,3);must(!(e.poisT>0),'Gift-Gegner wird vergiftet');
    /* letzte zwei Schuss, danach normale Munition */
    e=set('burn',2);shoot(e,2);must(w.ammoN===0&&w.ammoT===''&&e.burnT>0,'Rest: '+w.ammoN+' «'+w.ammoT+'»');
    e=dummy('brute');enemies=[e];shoot(e,3);must(!(e.burnT>0),'wirkt nach dem letzten Schuss weiter');
    hud();must(EXP.ammoEl.classList.contains('hidden'),'Anzeige bleibt stehen');
    r.push('nach 2 von 2 Schuss: Rest 0, nächste Treffer ohne Wirkung');
    /* gilt nur für die Waffe, mit der sie hergestellt wurde – nicht für den Nahkampf danach */
    e=set('burn',60);shoot(e,1);enemies=[];e=dummy('brute',0,2);switchWeapon('pick');step(20);
    for(let i=0;i<40;i++){e.x=P.x+e.ox;e.z=P.z+e.oz;e.kx=e.kz=0;aimAt(e);firing=true;fireEdge=true;step(1);}
    firing=false;must(e.hp<e.maxHp&&!(e.burnT>0),'Spitzhacke zündet an: hp '+e.hp+' burn '+e.burnT);
    switchWeapon('rifle');step(20);w.ammoT='';w.ammoN=0;enemies=[];
    return r.join(' · ')+' · Spitzhacke danach ohne Brand';
  });

  /* ---------- Baupläne ---------- */
  const nestRun=()=>{const m=X().act;near(m.pts[0],m.pts[2],7);step(10);for(const e of enemies.filter(q=>q.type==='nest'))damageEnemy(e,1e9,false,0,0,NET.id);step(4);calm();enemies=[];return collect();};
  T('baupläne: jeder dritte auftrag ab rang 2, bauen an der werkbank',()=>{
    calm();enemies=[];loot=[];if(X().act)request('mQuit',{});
    for(const id of ['xbow','saw','flame','tesla'])delete inv.weapons[id];inv.gear={};X().bp=[];
    X().rep=0;X().rank=1;X().oc=0;
    const r1=[];for(let i=0;i<9;i++)r1.push(expOffer('nest',1,expBiomes(),[]).bp);
    must(r1.every(b=>!b),'Bauplan auf Rang 1: '+r1);
    X().rep=3;X().rank=2;X().oc=0;
    const r2x=[];for(let i=0;i<9;i++){const of=expOffer('nest',1,expBiomes(),[]);r2x.push(of.bp||'–');must(!of.bp||of.sh===0,'Bauplan und Splitter zugleich');}
    must(r2x.filter(b=>b!=='–').length===3&&r2x[2]!=='–'&&r2x[5]!=='–'&&r2x[8]!=='–','nicht jeder dritte: '+r2x);
    const pool=new Set();for(let i=0;i<80;i++)pool.add(expNextBp([]));
    must(pool.size===6&&pool.has('drone')&&!pool.has(''),'Auswahl: '+[...pool]);
    /* Auftrag mit Bauplan erfüllen */
    X().oc=2;day();const of=expOffer('nest',1,expBiomes(),[]);X().offers=[of];must(of.bp&&!of.sh,'Angebot ohne Bauplan');
    board();openInventory('exm');const card=document.querySelector('#inv .exp-grid .exp-card').textContent;closeInventory();
    must(card.includes('Bauplan: '+expBpName(of.bp))&&!card.includes('◆'),'Karte: '+card);
    request('mTake',{i:0});const sh=PR.shards;nestRun();
    must(X().bp.includes(of.bp)&&PR.shards===sh,'Bauplan nicht erhalten: '+X().bp);
    stock();bench();openInventory('exb');
    const secs=document.querySelectorAll('#inv .inv-sec'),bc=[...secs[2].querySelectorAll('.exp-card')];
    must(bc.length===1&&bc[0].textContent.includes(expBpName(of.bp)),'Bauplan-Karte fehlt: '+secs[2].textContent);
    bc[0].querySelector('button').click();closeInventory();
    must(BLUEPRINTS[of.bp].have(),'Bauen per Knopf: '+of.bp);
    const res=JSON.stringify(inv.res);request('craft',{k:'bp'+of.bp});must(JSON.stringify(inv.res)===res,'zweimal gebaut');
    const built=[];
    for(const k of ['glider','xbow','saw','flame','tesla','drone']){
      if(BLUEPRINTS[k].have()){built.push(expBpName(k));continue;}
      stock();request('craft',{k:'bp'+k});must(!BLUEPRINTS[k].have(),k+' ohne Bauplan gebaut');
      X().bp.push(k);const R=RECIPES.find(q=>q.bp===k),k0=Object.keys(R.res)[0],n0=inv.res[k0];
      request('craft',{k:'bp'+k});must(BLUEPRINTS[k].have()&&inv.res[k0]===n0-R.res[k0],k+' nicht gebaut');built.push(expBpName(k));
    }
    must(inv.gear.glider&&inv.gear.drone&&inv.weapons.tesla&&inv.weapons.xbow&&inv.weapons.saw&&inv.weapons.flame,'Ausrüstung fehlt');
    must(expNextBp([])==='','Bauplan für etwas, das alle schon haben');
    /* als Beute gibt es die neuen Waffen hier nicht */
    step(2);let ars=0;for(let i=0;i<400;i++)if(['xbow','saw','flame','tesla'].includes(rollWeapon('boss',.6).w.id))ars++;
    must(ars===0&&!SHOP.some(q=>q.k==='glider'),'neue Waffen in der Beute: '+ars);
    return 'Rang 1: kein Bauplan in 9 Angeboten · Rang 2: '+r2x.join(' ')+' · Karte «'+card.slice(0,60)+'…» · gebaut: '+built.join(', ')+' · Drohne fehlt in diesem Stand und wird nie angeboten · 400 Waffenfunde ohne neue Waffen';
  });

  /* ---------- Tod ---------- */
  T('tod: wiedereinstieg im lager, splitter, beutel',()=>{
    calm();enemies=[];loot=[];X().bp=[];
    inv.res={dust:4,gland:2};PR.shards=200;const d0=EXP.deaths;
    tp(FAR[0],FAR[1]);step(3);const dx=P.x,dz=P.z;
    GOD=false;damagePlayer(1e9,P.x,P.z,true);GOD=true;step(2);
    must(P.dead&&!G.over&&state==='playing','Game Over: '+state+' '+G.over);
    must(Math.abs(P.respawnT-10)<.2&&PR.shards===150&&!Object.keys(inv.res).length&&EXP.deaths===d0+1,'Tod: t='+P.respawnT+' ◆'+PR.shards+' '+JSON.stringify(inv.res));
    const bag=loot.find(q=>q.k==='res'&&q.b==='bag');
    must(bag&&bag.o===NET.id&&bag.c.dust===4&&bag.c.gland===2&&Math.hypot(bag.x-dx,bag.z-dz)<2&&markers.has('exbag'),'Beutel: '+JSON.stringify(bag));
    step(Math.round(9.5/H));must(P.dead,'zu früh zurück');
    step(Math.round(1/H));
    must(!P.dead&&expCampD(P.x,P.z)<8&&P.hp>0,'Wiedereinstieg: tot='+P.dead+' '+f1(expCampD(P.x,P.z))+' m vom Lager');
    render();hud();
    step(1300,.1);                                                    /* 130 s: gewöhnliche Beute wäre nach 120 s weg */
    must(loot.includes(bag),'Beutel nach 130 s weg');
    tp(bag.x,bag.z);P.y=bag.y+.05;until(()=>!loot.includes(bag),200);
    must(inv.res.dust===4&&inv.res.gland===2&&!markers.has('exbag'),'Beutel nicht geborgen: '+JSON.stringify(inv.res));
    /* zweiter Tod: der Beutel verschwindet nach 5 Minuten */
    tp(FAR[0],FAR[1]);step(3);GOD=false;damagePlayer(1e9,P.x,P.z,true);GOD=true;step(2);
    const bag2=loot.find(q=>q.k==='res'&&q.b==='bag');must(bag2&&PR.shards===113,'zweiter Beutel: ◆'+PR.shards);
    until(()=>!P.dead,400);board();
    step(2700,.1);const at290=loot.includes(bag2);step(250,.1);
    must(at290&&!loot.includes(bag2)&&!Object.keys(inv.res).length,'Frist: nach 280 s '+at290+', nach 305 s '+loot.includes(bag2));
    return 'kein Game Over · Wiedereinstieg nach 10 s, '+f1(expCampD(P.x,P.z))+' m von der Lagermitte · ◆ 200 → 150 → 113 · Beutel mit 4 Kristallstaub und 2 Giftdrüsen nach 130 s geborgen · zweiter Beutel liegt nach 280 s noch, nach 305 s nicht mehr';
  });

  /* ---------- Abschlussauftrag und Abrechnung ---------- */
  let doneN=0;on('missionDone',()=>doneN++);
  T('abschlussauftrag: boss in biom-variante, abrechnung, weiterspielen',()=>{
    calm();enemies=[];loot=[];if(X().act)request('mQuit',{});day();
    X().rep=17;X().rank=rankOf(17);expRollOffers();must(!X().offers.some(q=>q.k==='boss'),'Boss vor Rang 5');
    X().rep=18;X().rank=rankOf(18);must(X().rank===5,'Rang 5 bei 18 Ruf');
    expRollOffers();const of=X().offers[0];
    must(of.k==='boss'&&BIOMES[of.bio].variant&&X().offers.length===3,'kein Abschlussauftrag: '+JSON.stringify(X().offers.map(q=>q.k)));
    board();request('mTake',{i:0});const m=X().act;must(m&&BOSS_ORDER.includes(m.ty),'nicht angenommen');
    hud();must(markDist('ex0',m.x,m.z)<1,'Marke fehlt');
    near(m.x,m.z,30);step(5);const e=EXP.el;
    must(m.st==='fight'&&e&&ENEMY[e.type].boss&&e.v===BIOMES[m.bio].variant&&G.bossId===e.id,'Boss: '+m.st+' '+(e&&e.type)+' v='+(e&&e.v));
    const name=enemyLabel(e.type,e.v,false),hs0=getHighscores().filter(q=>q.gm==='expedition').length,t=G.stats.time,dn=doneN;
    damageEnemy(e,1e9,false,0,0,NET.id);step(3);
    must(X().fin===1&&!X().act&&X().rep===21&&EXP.ended&&doneN===dn+1,'Abschluss: '+JSON.stringify([X().fin,X().rep,EXP.ended,doneN-dn]));
    const sc=expScore(),want=Math.round(21*500+Math.max(0,3600-G.stats.time)*2-EXP.deaths*400);
    must(sc===want,'Punkte '+sc+' statt '+want);
    const hs=getHighscores().filter(q=>q.gm==='expedition');
    step(Math.round(3.3/H));
    const sec=document.querySelector('[data-screen=expEnd]');
    must(sec&&!sec.classList.contains('hidden')&&state==='paused'&&!G.over,'Abrechnung nicht zu sehen: '+state);
    const txt=sec.textContent;must(txt.includes('Expedition geschafft')&&txt.includes('Ruf21')&&txt.includes('Tode'+EXP.deaths)&&txt.includes('Spielzeit'),'Abrechnung: '+txt);
    must(hs.length===hs0+1&&hs.some(q=>q.score===EXP.sc)&&Math.abs(EXP.sc-sc)<=1&&txt.replace(/[^0-9A-Za-z]/g,'').includes('Punkte'+EXP.sc+'Rang'),'Bestenliste: '+JSON.stringify(hs.map(q=>q.score))+' statt '+sc);
    [...sec.querySelectorAll('button')].find(b=>b.textContent==='Weiterspielen').click();
    must(state==='playing'&&sec.classList.contains('hidden'),'Weiterspielen: '+state);
    expRollOffers();must(X().offers.length===3&&!X().offers.some(q=>q.k==='boss'),'Angebote nach dem Abschluss');
    const m2=take('nest',1);must(m2,'kein Auftrag nach dem Abschluss');request('mQuit',{});
    return name+' in '+BIOMES[m.bio].name+' · Ruf 18 → 21 · Punkte '+sc+' (= 21 × 500 + 2 × '+Math.round(Math.max(0,3600-t))+' s − 400 × '+EXP.deaths+' Tode) · Bestenliste Expedition '+hs0+' → '+hs.length+' Einträge · Abrechnung: «'+txt.slice(0,90)+'…» · Weiterspielen → '+state+', Tafel bietet weiter an';
  });

  /* ---------- Spielstand ---------- */
  const clone=v=>JSON.parse(JSON.stringify(v));
  const load=d=>{beginRun(d.seed,clone(d));meshSome(3000,P.x,P.z);if(loadCb){const cb=loadCb;loadCb=null;cb();}else enterPlay();seen.clear();};
  T('spielstand: rang, ruf, auftrag samt zielblöcken, rohstoffe',()=>{
    calm();enemies=[];loot=[];
    X().rep=9;X().rank=rankOf(9);X().bp=['xbow'];
    const m=take('mast',2);
    useBlock(m.pts[0],m.pts[1],m.pts[2]);must(m.prog===1,'erster Mast');calm();enemies=[];
    const p=m.pts.slice();
    inv.res={dust:3,ember:2};inv.weapons.rifle.ammoT='burn';inv.weapons.rifle.ammoN=40;
    board();step(2);
    const day0=X().day,n0=X().n,dth=EXP.deaths,offers=JSON.stringify(X().offers);
    const viaLs=saveGame('1',true),d=viaLs?readSave('1'):clone(snapshotGame());
    must(d&&d.mode==='expedition'&&d.ext&&d.ext.exp,'Stand ohne Expedition: '+(d&&Object.keys(d.ext||{})));
    request('mQuit',{});inv.res={};X().rep=0;X().bp=[];inv.weapons.rifle.ammoN=0;
    must(getB(p[0],p[1],p[2])===B.MASTON&&getB(p[4],p[5],p[6])===B.AIR,'Abbruch räumt nicht richtig auf');
    load(d);
    const a=X().act;
    must(G.mode==='expedition'&&X().rep===9&&X().rank===3&&G.wave===3&&X().day===day0&&X().n===n0&&X().fin===1&&X().bp.join()==='xbow'&&EXP.deaths===dth,
      'Stand: '+JSON.stringify([G.mode,X().rep,X().rank,G.wave,X().day,X().n,X().fin,X().bp,EXP.deaths]));
    must(a&&a.k==='mast'&&a.prog===1&&a.st==='go'&&a.pts.join()===p.join()&&a.id===m.id&&a.lv===2,'Auftrag: '+JSON.stringify(a));
    must(getB(p[0],p[1],p[2])===B.MASTON&&getB(p[0],p[1]+4,p[2])===B.LAMP&&getB(p[4],p[5],p[6])===B.MAST&&getB(p[8],p[9],p[10])===B.MAST&&getB(p[8],p[9]+2,p[10])===B.METAL,'Zielblöcke fehlen nach dem Laden');
    must(inv.res.dust===3&&inv.res.ember===2&&Object.keys(inv.res).length===2&&inv.weapons.rifle.ammoT==='burn'&&inv.weapons.rifle.ammoN===40,'Rohstoffe/Munition: '+JSON.stringify(inv.res)+' '+inv.weapons.rifle.ammoN);
    must(JSON.stringify(X().offers)===offers&&getB(...EXP.camp.bd)===B.BOARD&&cnt(B.BOARD)===1,'Tafel/Angebote nach dem Laden');
    hud();must(markDist('ex4',p[4]+.5,p[6]+.5)<1&&!markers.has('ex0')&&UI.hWave.textContent==='3','Marken nach dem Laden');
    day();useBlock(p[4],p[5],p[6]);calm();enemies=[];useBlock(p[8],p[9],p[10]);calm();enemies=[];
    must(X().act.st==='back','nach dem Laden nicht erfüllbar');const xp=collect();
    /* Nest: die übrigen Knoten sind nach dem Laden wieder besetzt */
    const m2=take('nest',1),q=m2.pts.slice();near(q[0],q[2],7);step(10);
    damageEnemy(enemies.find(e=>e.type==='nest'),1e9,false,0,0,NET.id);step(4);must(m2.prog===1,'erster Knoten');
    calm();enemies=[];board();const d2=clone(snapshotGame());
    load(d2);const a2=X().act;must(a2&&a2.k==='nest'&&a2.prog===1&&!enemies.length,'Nest nach dem Laden: '+JSON.stringify(a2));
    const left=[0,1,2].filter(i=>!a2.pts[i*4+3]);
    must(left.length===2&&left.every(i=>getB(a2.pts[i*4],a2.pts[i*4+1],a2.pts[i*4+2])===B.NEST),'Knotenblöcke nach dem Laden');
    near(a2.pts[left[0]*4],a2.pts[left[0]*4+2],7);step(10);const ne=enemies.filter(e=>e.type==='nest').length;must(ne===2,'Knoten neu besetzt: '+ne);
    const xp2=nestRun();
    /* Kopfgeld im Kampf und getragener Kristall */
    const m3=take('bounty',1);near(m3.x,m3.z,20);step(5);must(m3.st==='fight','Elite da');const nm=m3.nm;
    board();const d3=clone(snapshotGame());load(d3);
    const a3=X().act;must(a3.st==='go'&&a3.nm===nm&&Math.abs(a3.x-a3.pts[0]-.5)<.01&&!enemies.length&&!G.bossId,'Kopfgeld nach dem Laden: '+JSON.stringify(a3));
    near(a3.x,a3.z,20);step(5);must(a3.st==='fight'&&EXP.el&&EXP.el.type===a3.ty,'Elite erscheint nach dem Laden nicht');
    damageEnemy(EXP.el,1e9,false,0,0,NET.id);step(3);collect();
    const m4=take('geode',1),g=m4.pts.slice(0,3);useBlock(g[0],g[1],g[2]);must(m4.st==='carry','Kristall');calm();enemies=[];
    const d4=clone(snapshotGame());load(d4);
    const a4=X().act;step(2);must(a4.st==='carry'&&a4.by===NET.id&&EXP.carry&&getB(g[0],g[1],g[2])===B.AIR,'Kristall nach dem Laden: '+JSON.stringify(a4));
    board();step(2);must(a4.st==='back','Kristall nach dem Laden nicht abzuliefern');collect();
    /* Stand aus einer anderen Weltgenerierung: Fortschritt bleibt, der Auftrag entfällt */
    const d5=clone(d);d5.gen=GEN_VERSION+1;load(d5);
    must(X().rep===9&&!X().act&&inv.res.dust===3,'alter Stand: '+JSON.stringify([X().rep,X().act,inv.res]));
    /* kaputte Daten im Stand */
    const bad=[{s:{rep:'abc',rank:99,day:-5,n:1e99,bp:['x','glider',7,'glider'],offers:[null,{k:'quatsch'},{k:'nest',bio:99,lv:9,rep:-4,sh:1e9,rs:['nix',4],bp:'drone2'}],
      act:{k:'mast',pts:'kaputt',st:'x',x:NaN,nm:{},tr:'heal'}},res:{dust:1e9,quatsch:4,ember:-3,frost:'x'},am:{rifle:['bös',5],pick:['burn',1e9]},deaths:'viele'},
      {s:null,res:[1,2],am:7},{s:{act:{k:'nest',pts:[1e9,-5,'a',1,2,3,4,5,6,7,8,9],prog:99,st:'carry',by:{},t:1e99,lim:-1,nm:'<b>x</b>'.repeat(20),ty:'nest',tr:[1,'heal','heal','call','x']}}},'text',42,null,[]];
    const rb=[];
    for(const b of bad){const dd=clone(d);dd.ext.exp=b;load(dd);step(5);hud();render();openInventory('exm');openInventory('exb');closeInventory();rb.push(JSON.stringify([X().rep,X().rank,X().bp,X().offers.length,X().act&&[X().act.k,X().act.pts,X().act.prog,X().act.st,X().act.nm,X().act.ty,X().act.tr],inv.res]));}
    must(rb[0]==='[0,1,["glider"],1,null,{"dust":99}]','kaputter Stand 1: '+rb[0]);
    must(rb[2].startsWith('[0,1,[],0,["nest",[255,0,0,1,2,3,4,1,6,7,8,1],3,"back","bxbbxbbxbbxbbxbbxbbxbbxbbxbb","brute",["heal","call"]]'),'kaputter Stand 3: '+rb[2]);
    if(X().act)request('mQuit',{});
    load(d5);
    return 'gespeichert über '+(viaLs?'saveGame/readSave':'snapshotGame')+' ('+JSON.stringify(d.ext.exp).length+' Zeichen für die Expedition) · nach dem Laden: Rang 3, Ruf 9, Tag '+day0+', Mast 1 sendet, Mast 2 und 3 stehen, 3 Kristallstaub, 2 Glutstein, 40 Schuss Brandmunition · '+xp+
      ' · Nest: 2 Knoten neu besetzt, '+xp2+' · Kopfgeld «'+nm+'» stellt sich neu · Kristall bleibt beim Host · alter Stand: Auftrag entfällt · 7 kaputte Stände ohne Ausnahme';
  });

  /* ---------- Mehrspieler: Host ---------- */
  let out=[],hostMsgs=[],hostX=null;const fake={readyState:1,send:t=>out.push(JSON.parse(t)),close(){}};
  const evs=(k,from)=>out.slice(from||0).filter(m=>m.t==='e'&&m.k===k);
  const gst=(x,z,fl,y)=>onNetMessage({t:'p',from:2,d:[x,y===undefined?groundFeet(Math.floor(x),Math.floor(z)):y,z,0,0,'rifle',fl||0,100,0,0,3,0]});
  const gAt=w=>{const b=EXP.camp[w];gst(b[0]+2.5,b[2]+1.5);};
  const q=(k,d,from)=>onNetMessage({t:'q',from:from||2,k,d});
  const fresh=()=>{NET.mode='solo';NET.id=1;NET.ws=null;NET.players.clear();NET.names.clear();beginRun(SEED,null,'expedition');meshSome(3000,P.x,P.z);if(loadCb){const cb=loadCb;loadCb=null;cb();}else enterPlay();seen.clear();};
  const GARBAGE=[null,undefined,0,'x',[],{},{i:'a'},{i:-1},{i:1e9},{i:.5},{x:'a',y:{},z:[]},{x:1e9,y:-1e9,z:NaN},{x:5,y:5},{k:null},{k:'__proto__'},{k:'constructor'},{k:['med']},
    {c:null},{c:'x'},{c:[1,2,3]},{c:{dust:'viel',ember:-5,__proto__:{frost:9}}},{id:'x',t:'burn'},{id:-1,t:'slow'},{id:1,t:'constructor'},{id:1,t:null},{id:{},t:{}}];
  T('mehrspieler host: wünsche des gastes, schnappschuss, kaputte daten',()=>{
    fresh();NET.mode='host';NET.ws=fake;out=[];
    onNetMessage({t:'join',from:2,name:'Gast'});
    const init=out.find(m=>m.t==='init'),set=evs('mission').pop();
    must(init&&init.mode==='expedition'&&init.to===2&&set&&set.d.t==='set'&&set.d.s.offers.length===3,'Beitritt: '+JSON.stringify(init&&init.mode)+' '+JSON.stringify(set));
    NET.snapT=0;step(3);const s0=out.filter(m=>m.t==='s').pop();
    must(s0&&Array.isArray(s0.g[6].ex)&&s0.g[6].ex.length===2&&s0.g[0]===1,'Schnappschuss ohne Auftrag: '+JSON.stringify(s0&&s0.g));
    /* annehmen: nur an der Tafel */
    day();X().offers=[expOffer('mast',1,expBiomes(),[])];expSync();
    gst(FAR[0],FAR[1]);q('mTake',{i:0});must(!X().act,'Gast nimmt aus der Ferne an');
    gAt('bd');let n=out.length;q('mTake',{i:0});
    const m=X().act;must(m&&m.k==='mast'&&evs('edits',n).length===1&&evs('mission',n).length===1&&evs('banner',n).length===1,'Gast nimmt an der Tafel nicht an');
    const p=m.pts;
    gst(FAR[0],FAR[1]);q('mUse',{x:p[0],y:p[1],z:p[2]});must(m.prog===0,'Mast aus der Ferne');
    gst(p[0]+1.5,p[2]+.5);q('mUse',{x:p[0],y:p[1]+1,z:p[2]});must(m.prog===0,'falscher Block schaltet');
    n=out.length;q('mUse',{x:p[0],y:p[1],z:p[2]});must(m.prog===1&&getB(p[0],p[1],p[2])===B.MASTON&&evs('edits',n).length===1,'Gast schaltet den Mast nicht');
    q('mUse',{x:p[0],y:p[1],z:p[2]});must(m.prog===1,'Mast zweimal gezählt');
    enemies=[];NET.snapT=0;step(3);const s1=out.filter(t=>t.t==='s').pop(),ex=s1.g[6].ex;
    must(ex.length===10&&ex[0]===X().rev&&ex[3]===1&&ex[2]===0,'Schnappschuss mit Auftrag: '+JSON.stringify(ex));
    for(const i of [1,2]){gst(p[i*4]+1.5,p[i*4+2]+.5);q('mUse',{x:p[i*4],y:p[i*4+1],z:p[i*4+2]});enemies=[];}
    must(m.st==='back','Masten');
    gst(FAR[0],FAR[1]);q('mDone',{});must(X().act,'Gast rechnet aus der Ferne ab');
    const sh=PR.shards,dn=doneN;n=out.length;gAt('bd');q('mDone',{});
    const done=evs('mission',n).find(e=>e.d.t==='done');
    must(!X().act&&X().rep===1&&done&&done.d.m.k==='mast'&&PR.shards>sh&&doneN===dn+1,'Abrechnung durch den Gast: '+JSON.stringify(done));
    /* Kristall: der Gast trägt */
    X().offers=[expOffer('geode',1,expBiomes(),[])];expSync();gAt('bd');q('mTake',{i:0});
    const g=X().act,c=g.pts;enemies=[];
    gst(c[0]+1.5,c[2]+.5);q('mUse',{x:c[0],y:c[1],z:c[2]});step(2);
    must(g.st==='carry'&&g.by===2&&!EXP.carry&&!(playerFlags()&FLAG.CARRY),'Gast trägt nicht: '+g.st+' '+g.by);
    tp(c[0]+6,c[2]);gst(c[0]+1.5,c[2]+.5,0);step(8);render();const b0=batOpaque.n;gst(c[0]+1.5,c[2]+.5,FLAG.CARRY);render();const b1=batOpaque.n;
    must(b1>b0,'Kristall über dem Träger wird nicht gezeichnet');
    enemies=[];gst(c[0]+1.5,c[2]+.5,FLAG.CARRY|FLAG.DEAD|FLAG.DOWN);step(5);must(X().act&&g.st==='carry','Träger am Boden: Auftrag schon weg');
    gst(c[0]+1.5,c[2]+.5,FLAG.DEAD);step(3);must(!X().act,'Träger tot: Auftrag bleibt');
    X().offers=[expOffer('geode',1,expBiomes(),[])];gAt('bd');q('mTake',{i:0});const g2=X().act,c2=g2.pts;enemies=[];
    gst(c2[0]+1.5,c2[2]+.5);q('mUse',{x:c2[0],y:c2[1],z:c2[2]});must(g2.st==='carry','zweiter Kristall');
    onNetMessage({t:'leave',from:2});step(3);must(!X().act,'Träger weg: Auftrag bleibt');
    onNetMessage({t:'join',from:2,name:'Gast'});enemies=[];
    /* Werkbank */
    X().rep=1;X().rank=1;const mol=inv.throw.molotov|0;
    n=out.length;gst(FAR[0],FAR[1]);q('craft',{k:'molotov'});
    must(!evs('craft',n).length&&evs('msg',n).some(e=>e.d.to===2),'Herstellen aus der Ferne');
    n=out.length;gAt('bn');q('craft',{k:'molotov'});const cr=evs('craft',n);
    must(cr.length===1&&cr[0].d.to===2&&cr[0].d.k==='molotov'&&(inv.throw.molotov|0)===mol,'Werkbank für den Gast: '+JSON.stringify(cr));
    n=out.length;q('craft',{k:'aburn'});q('craft',{k:'bpglider'});must(!evs('craft',n).length&&evs('msg',n).length===2,'Rang/Bauplan nicht geprüft');
    /* Beutel des Gastes */
    loot=[];gst(FAR[0],FAR[1]);q('mBag',{c:{dust:3,quatsch:9,ember:1e9,frost:-2}});q('mBag',{c:{dust:50}});
    const bags=loot.filter(l=>l.k==='res'&&l.b==='bag');
    must(bags.length===1&&bags[0].o===2&&bags[0].c.dust===3&&bags[0].c.ember===99&&Object.keys(bags[0].c).length===2,'Beutel: '+JSON.stringify(bags));
    tp(FAR[0],FAR[1]);step(40);must(loot.includes(bags[0])&&!canUseLoot(bags[0]),'Host nimmt den Beutel des Gastes');
    handleReq('pick',{id:bags[0].id},1);must(loot.includes(bags[0]),'Host erzwingt den Beutel');
    n=out.length;q('pick',{id:bags[0].id});must(!loot.includes(bags[0])&&evs('lootDel',n).some(e=>e.d.by===2),'Gast bekommt seinen Beutel nicht');
    /* Spezialmunition des Gastes */
    board();tp(FAR[0],FAR[1]);const e=dummy('brute');q('sAmmo',{id:e.id,t:'burn'});q('sAmmo',{id:e.id,t:'slow'});q('sAmmo',{id:e.id,t:'poison'});
    must(e.burnT>0&&e.burnBy===2&&e.slowT>0&&e.poisT>0,'Munition des Gastes: '+[e.burnT,e.slowT,e.poisT]);enemies=[];
    /* kaputte Wünsche */
    const bad=[];X().offers=[expOffer('nest',1,expBiomes(),[])];
    for(const k of ['mTake','mDone','mQuit','mUse','mBag','craft','sAmmo'])for(const d of GARBAGE){
      try{q(k,d);step(1);}catch(er){bad.push(k+' '+JSON.stringify(d)+': '+er.message);}
      if(X().act)request('mQuit',{});
    }
    must(!bad.length,bad.join(' ; '));
    q('mTake',{i:0},7);must(!X().act,'Wunsch eines Unbekannten');
    /* Gewölbe geräumt (#11) */
    const rep=X().rep;n=out.length;fire('vaultCleared');
    must(X().rep===rep+3&&X().bp.length===1&&evs('banner',n).length>=1&&evs('mission',n).length===1,'vaultCleared: '+X().rep+' '+X().bp);
    /* Morgen: neue Angebote für alle */
    enemies=[];board();const d0=X().day;G.dayT=.995;EXP.pd=.995;n=out.length;until(()=>G.dayT<.5,2000);step(2);
    must(X().day===d0+1&&X().offers.length===3&&evs('mission',n).length>=1&&evs('banner',n).some(e=>e.d.a==='TAG '+(d0+1)),'Morgen: Tag '+X().day);
    /* Tod im Koop: erst am Boden, dann Wiedereinstieg im Lager */
    inv.res={dust:2};PR.shards=100;gAt('bd');tp(FAR[0],FAR[1]);step(3);loot=[];
    GOD=false;damagePlayer(1e9,P.x,P.z,true);GOD=true;step(3);
    must(P.dead&&CO.down&&(playerFlags()&(FLAG.DOWN|FLAG.DEAD))===(FLAG.DOWN|FLAG.DEAD)&&PR.shards===100&&inv.res.dust===2&&!loot.length,'am Boden: '+[P.dead,CO.down,PR.shards]);
    step(Math.round((COOP.downT+.5)/H));
    must(P.dead&&!CO.down&&PR.shards===75&&Math.abs(P.respawnT-10)<1&&loot.some(l=>l.b==='bag'&&l.o===1),'nach der Frist: '+[CO.down,PR.shards,P.respawnT]);
    step(Math.round(10/H));must(!P.dead&&expCampD(P.x,P.z)<8&&!G.over,'Wiedereinstieg im Koop: '+P.dead+' '+f1(expCampD(P.x,P.z)));
    X().offers=[expOffer('nest',1,expBiomes(),[])];gAt('bd');q('mTake',{i:0});must(X().act,'Auftrag für die Übergabe');
    near(X().act.pts[0],X().act.pts[2],10);step(20);NET.snapT=0;step(3);
    hostX=clone(G.exp);hostMsgs=out.filter(t=>!t.to||t.to===2);
    return 'Beitritt: init mit Modus und Stand · Schnappschuss ohne Auftrag '+JSON.stringify(s0.g[6])+', mit Auftrag '+JSON.stringify(s1.g[6])+' ('+JSON.stringify(s1.g[6]).length+' Zeichen) · Gast nimmt an, schaltet 3 Masten, rechnet ab – jeweils nur vor Ort · Träger am Boden: Auftrag bleibt, Träger tot oder weg: gescheitert · Werkbank liefert an den Gast, prüft Ort, Rang und Bauplan · Beutel gehört dem Gast ('+JSON.stringify(bags[0].c)+') · '+
      (7*GARBAGE.length)+' kaputte Wünsche ohne Ausnahme · Gewölbe: +3 Ruf, Bauplan '+X().bp[0]+' · Koop-Tod: '+COOP.downT+' s am Boden, dann 10 s, Wiedereinstieg im Lager, ◆ 100 → 75';
  });

  /* ---------- Mehrspieler: Gast ---------- */
  T('mehrspieler gast: stand des hosts, eigene wünsche, kaputte ereignisse',()=>{
    out=[];NET.players.clear();NET.names.clear();NET.mode='client';NET.id=2;NET.ready=false;enemies=[];loot=[];
    const init=hostMsgs.filter(m=>m.t==='init').pop(),i0=hostMsgs.indexOf(init);
    onNetMessage(init);must(G.mode==='expedition'&&rule('missions'),'Modus beim Gast: '+G.mode);
    meshSome(3000,P.x,P.z);if(loadCb){const cb=loadCb;loadCb=null;cb();}
    const c=EXP.camp;must(NET.ready&&state==='playing'&&c.bd&&getB(c.bd[0],c.bd[1],c.bd[2])===B.BOARD&&getB(c.bn[0],c.bn[1],c.bn[2])===B.BENCH,'Welt des Gastes ohne Tafel');
    let n=0;inv.res={};PR.shards=0;
    for(const m of hostMsgs.slice(i0+1)){onNetMessage(m);if(++n%8===0){step(1);if(n%80===0){render();updateHUD(.25);}}}
    step(3);hud();render();
    const a=X().act,h=hostX.act;
    must(X().rev===hostX.rev&&X().rep===hostX.rep&&X().rank===hostX.rank&&X().day===hostX.day&&JSON.stringify(X().offers)===JSON.stringify(hostX.offers)&&X().bp.join()===hostX.bp.join(),'Stand weicht ab: '+JSON.stringify(G.exp)+' / '+JSON.stringify(hostX));
    must(a&&a.id===h.id&&a.pts.join()===h.pts.join()&&a.st===h.st&&G.wave===hostX.rank,'Auftrag weicht ab: '+JSON.stringify(a));
    must([0,1,2].every(i=>getB(a.pts[i*4],a.pts[i*4+1],a.pts[i*4+2])===B.NEST)&&enemies.filter(e=>e.type==='nest').length===3,'Knoten beim Gast: '+enemies.map(e=>e.type));
    must(markDist('ex0',a.pts[0]+.5,a.pts[2]+.5)<1&&UI.modeHud.textContent.includes('Brutknoten 0 / 3'),'Anzeige beim Gast: '+UI.modeHud.textContent);
    /* eigene Wünsche gehen an den Host */
    board();out=[];openInventory('exm');
    const quit=[...document.querySelectorAll('#inv .exp-btns button')].find(b=>b.textContent==='Abbrechen');quit.click();closeInventory();
    must(out.some(m=>m.t==='q'&&m.k==='mQuit')&&X().act,'Gast entscheidet selbst');
    const full=clone(hostX);
    const setS=o=>onNetMessage({t:'e',k:'mission',d:{t:'set',s:Object.assign(clone(full),o)}});
    setS({rev:900,act:null,offers:[{id:77,k:'nest',bio:1,lv:1,rep:1,sh:40,rs:['dust',2],bp:''},{id:78,k:'bounty',bio:2,lv:2,rep:2,sh:60,rs:['frost',3],bp:'xbow'}]});
    must(!X().act&&X().rev===900&&X().offers.length===2,'set ohne Auftrag');
    openInventory('exm');[...document.querySelectorAll('#inv .exp-grid button')][0].click();closeInventory();
    must(out.some(m=>m.t==='q'&&m.k==='mTake'&&m.d.i===0),'Annehmen-Wunsch fehlt');
    out=[];stock();PR.med=0;bench();expCraft('med');must(out.some(m=>m.t==='q'&&m.k==='craft'&&m.d.k==='med')&&PR.med===0,'Herstellen-Wunsch');
    onNetMessage({t:'e',k:'craft',d:{to:1,k:'med'}});must(PR.med===0,'fremde Lieferung angenommen');
    onNetMessage({t:'e',k:'craft',d:{to:2,k:'med'}});must(PR.med===1&&inv.res.dust===18,'Lieferung an den Gast');
    inv.res.dust=0;onNetMessage({t:'e',k:'craft',d:{to:2,k:'med'}});must(PR.med===1,'Lieferung ohne Zutaten');
    /* Abrechnung kommt bei jedem an */
    const sh=PR.shards,dn=doneN,fr=inv.res.frost|0;
    onNetMessage({t:'e',k:'mission',d:{t:'done',m:{id:5,k:'nest',bio:2,lv:2,rep:2,sh:60,rs:['frost',3],bp:'',dbl:1}}});
    must(PR.shards===sh+120&&inv.res.frost===fr+6&&doneN===dn+1,'Abrechnung beim Gast: ◆ '+(PR.shards-sh));
    /* Träger-Flag, Sprint und Schnappschuss */
    setS({rev:901,act:Object.assign(clone(h),{k:'geode',st:'carry',by:2,pts:h.pts.slice(0,4)})});step(2);
    must(EXP.carry&&(playerFlags()&FLAG.CARRY),'Gast trägt nicht');
    tp(SPOT[0],SPOT[1]);const v=speedRun();out=[];NET.sendT=0;step(4);const pm=out.filter(m=>m.t==='p').pop();
    must(v<5.6&&pm&&(pm.d[6]&FLAG.CARRY),'Träger als Gast: Tempo '+f1(v)+' Flag '+(pm&&pm.d[6]));
    const snap=ex=>onNetMessage({t:'s',p:[[1,P.x+4,P.y,P.z,0,0,'rifle',0,100,0,0,3,0]],e:[],g:[3,0,0,10,.2,0,{ex}]});
    snap([901,12,2,0,7,0,2,100.5,30,90.5]);must(X().rep===12&&X().rank===4&&X().act.x===100.5&&X().act.z===90.5,'Schnappschuss nicht übernommen');
    snap([555,3,1,0,0,0,0,1,1,1]);must(X().rep===12&&X().act.x===100.5,'Schnappschuss mit fremder Nummer übernommen');
    /* kaputte Ereignisse und Schnappschüsse */
    const bad=[];
    const tryIt=(what,fn)=>{try{fn();step(1);hud();render();}catch(er){bad.push(what+': '+er.message);}};
    for(const d of [null,0,'x',[],{},{t:'set'},{t:'set',s:null},{t:'set',s:'x'},{t:'set',s:{rep:1e99,rank:-4,day:'x',offers:'kaputt',bp:{},act:7}},
      {t:'set',s:{offers:[{k:'nest',bio:-9,lv:'x',rs:[]},{k:'boss',bio:1e9,b2:[1e9,'x',-1,5]}],act:{k:'drop',pts:[1,2,3,0],st:'hold',t:'x',lim:{},by:'ich',x:'a',y:[],z:null}}},
      {t:'set',s:{act:{k:'bounty',pts:[1,2,3,0],st:'fight',ty:'gibtsnicht',nm:7,tr:{},x:1e99,y:-1e99,z:NaN}}},
      {t:'done'},{t:'done',m:null},{t:'done',m:{k:'quatsch'}},{t:'done',m:{k:'nest',sh:1e9,rs:['dust',1e9],rep:1e9,bp:'nix',lv:{}}},{t:'quatsch'},{t:'__proto__'}])
      tryIt('mission '+JSON.stringify(d),()=>onNetMessage({t:'e',k:'mission',d}));
    must(PR.shards<=sh+120+999&&inv.res.dust<=99&&X().rank>=1&&X().rank<=5&&X().offers.length<=3,'kaputtes Ereignis wirkt: ◆ '+PR.shards+' '+JSON.stringify(G.exp));
    for(const d of [null,{},{to:2},{to:2,k:'nix'},{to:2,k:'__proto__'},{to:'2',k:'med'},{to:2,k:['med']}])tryIt('craft '+JSON.stringify(d),()=>onNetMessage({t:'e',k:'craft',d}));
    setS({rev:902,act:Object.assign(clone(h),{st:'go'})});
    for(const ex of [null,'x',7,{},[],[902],[902,'a'],[902,1,99,'x',{},[],null,NaN,1e99,-1e99],[902,1,-1,1e9,1e99,-1e99,'x',1e9,1e9,1e9],[902,1,0,0,0,0,0,'a','b','c'],new Array(40).fill(1e308)])tryIt('ex '+JSON.stringify(ex),()=>snap(ex));
    const ax=X().act;must(ax&&ax.x>=0&&ax.x<=WX&&ax.z>=0&&ax.z<=WZ&&Number.isFinite(ax.t+ax.lim+ax.x+ax.y+ax.z)&&ax.prog<=ax.need&&EXP_ST.includes(ax.st),'Auftrag nach kaputten Schnappschüssen: '+JSON.stringify(ax));
    /* Beute: fremder Beutel bleibt liegen, eigener wird angefragt, kaputte Rohstoff-Beute wird verworfen */
    loot=[];tp(FAR[0],FAR[1]);out=[];
    const add=l=>onNetMessage({t:'e',k:'lootAdd',d:{l}});
    add([{id:9001,k:'res',b:'bag',n:3,c:{dust:3},o:1,t:300,x:P.x,y:P.y,z:P.z},{id:9002,k:'res',b:'quatsch',n:1,x:P.x,y:P.y,z:P.z},{id:9003,k:'res',b:'dust',n:1e9,x:P.x,y:P.y,z:P.z},
      {id:9004,k:'res',b:'dust',n:-1,x:P.x,y:P.y,z:P.z},{id:9005,k:'res',x:P.x,y:P.y,z:P.z},{id:9006,k:'res',b:'bag',c:'x',o:2,t:1e99,x:P.x,y:P.y,z:P.z}]);
    must(loot.length===2,'kaputte Beute angenommen: '+loot.map(l=>l.id));
    step(40);render();const picks=out.filter(m=>m.t==='q'&&m.k==='pick').map(m=>m.d.id);
    must(picks.includes(9006)&&!picks.includes(9001),'Beutel-Anfragen: '+picks);
    const r0=JSON.stringify(inv.res);tryIt('fremder Beutel',()=>onNetMessage({t:'e',k:'lootDel',d:{id:9001,by:2}}));tryIt('kaputter Beutel',()=>onNetMessage({t:'e',k:'lootDel',d:{id:9006,by:2}}));
    must(JSON.stringify(inv.res)===r0,'fremder/kaputter Beutel füllt das Inventar');
    must(!bad.length,bad.join(' ; '));
    /* Tod als Gast: erst am Boden, dann Beutel-Wunsch und Wiedereinstieg im Lager */
    setS({rev:903,act:null});inv.res={dust:2,resin:1};PR.shards=100;tp(FAR[0],FAR[1]);step(3);out=[];
    GOD=false;damagePlayer(1e9,P.x,P.z,true);GOD=true;
    for(let i=0;i<Math.round((COOP.downT+.5)/H);i++){snap([903,12]);step(1);}
    const bagQ=out.find(m=>m.t==='q'&&m.k==='mBag');
    must(P.dead&&bagQ&&bagQ.d.c.dust===2&&bagQ.d.c.resin===1&&PR.shards===75&&!Object.keys(inv.res).length,'Tod als Gast: '+JSON.stringify(bagQ)+' ◆'+PR.shards);
    for(let i=0;i<Math.round(10.5/H);i++){snap([903,12]);step(1);}
    must(!P.dead&&expCampD(P.x,P.z)<8,'Wiedereinstieg als Gast: '+P.dead+' '+f1(expCampD(P.x,P.z))+' m');
    return n+' Nachrichten des Hosts eingespielt: Stand gleich (Rang '+hostX.rank+', Ruf '+hostX.rep+', Nummer des Stands '+hostX.rev+'), 3 Knoten samt Blöcken, Marken und Anzeige · Knöpfe schicken mTake/mQuit/craft, der Gast ändert nichts selbst · Lieferung der Werkbank nur an den Empfänger · Abrechnung: ◆ +120 doppelt · als Träger '+f1(v)+' m/s, Flag in der eigenen Meldung '+pm.d[6]+
      ' · 17 kaputte Auftrags-Ereignisse, 7 kaputte Lieferungen, 11 kaputte Schnappschüsse, 4 kaputte Fundstücke ohne Ausnahme und ohne Wirkung · Tod: Beutel-Wunsch '+JSON.stringify(bagQ.d.c)+', Wiedereinstieg '+f1(expCampD(P.x,P.z))+' m von der Lagermitte';
  });

  /* ---------- andere Modi ---------- */
  T('andere modi: welt und ablauf unverändert',()=>{
    const start=mode=>{NET.mode='solo';NET.id=1;NET.ws=null;NET.players.clear();NET.names.clear();NET.ready=false;beginRun(SEED,null,mode);meshSome(3000,P.x,P.z);if(loadCb){const cb=loadCb;loadCb=null;cb();}else enterPlay();};
    const bn=t=>BLOCKS[t]?BLOCKS[t].name:'Luft';
    start('expedition');const we=blocks.slice();
    start('waves');const ww=blocks.slice();
    let diff=[];for(let i=0;i<ww.length;i++)if(ww[i]!==we[i])diff.push(bn(we[i])+' statt '+bn(ww[i]));
    must(diff.length===3&&cnt(B.BOARD)===0&&cnt(B.BENCH)===0&&!EXP.genMis,'Weltunterschied: '+diff.length+' '+diff.slice(0,6));
    step(5);hud();
    openInventory('exm');const t1=invTab;openInventory('exb');const t2=invTab,tabs=document.querySelector('#inv .inv-tabs').textContent;closeInventory();
    must(t1!=='exm'&&t2!=='exb'&&!tabs.includes('Aufträge')&&!tabs.includes('Werkbank'),'Reiter in «Wellen» sichtbar: '+tabs);
    const lab=UI.hWave.previousElementSibling.textContent;must(lab==='Welle'&&UI.modeHud.classList.contains('hidden')&&!markers.has('exb'),'Anzeige in «Wellen»: '+lab);
    inv.res={};const l0=loot.length;tp(FAR[0],FAR[1]);
    fire('harvest',[5,5,5],B.CRYSTAL);const e=dummy('walker',3);damageEnemy(e,1e9,false,0,0,NET.id);
    must(!Object.keys(inv.res).length&&!loot.slice(l0).some(l=>l.k==='res'),'Rohstoffe ausserhalb der Expedition');
    const sh=PR.shards;PR.shards=100;G.interT=1e9;
    until(()=>false,1);const w0=G.wave;G.interT=.1;step(40);
    must(G.wave===w0+1&&G.waveState==='combat'&&!G.queue.includes('nest'),'Welle startet nicht: '+G.wave+' '+G.waveState);
    start('expedition');let d2=0;for(let i=0;i<we.length;i++)if(blocks[i]!==we[i])d2++;
    must(d2===0&&cnt(B.BOARD)===1,'Expedition nach «Wellen»: '+d2+' Blöcke anders');
    start('waves');let d3=0;for(let i=0;i<ww.length;i++)if(blocks[i]!==ww[i])d3++;
    must(d3===0,'«Wellen» nach Expedition: '+d3+' Blöcke anders');
    return 'gleicher Seed: Expedition und «Wellen» unterscheiden sich in genau 3 Blöcken ('+diff.join(', ')+') · Wechsel hin und zurück erzeugt die Welt jeweils passend neu · in «Wellen»: keine Reiter, keine Rohstoffe, Anzeige «'+lab+'», Welle '+(w0+1)+' startet';
  });

  o.textContent=L.join('\n')+'\nJS-FEHLER:\n'+__err.join('\n');
},800));
