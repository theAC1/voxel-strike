/* Prüflauf für Paket A (Gunplay/3D-Audio), Paket B (Arenen/TDM/KOTH/Lobby/Bots) & Paket C (Tipps/Marker/MVP/Skins/Funk/Reconnect) */
window.addEventListener('load',()=>setTimeout(()=>{
  const o=document.getElementById('__out'),L=[];
  const log=(...a)=>L.push(a.join(' '));
  const step=(n,dt)=>{for(let i=0;i<n;i++){time+=dt||.033;simUpdate(dt||.033);}};
  const assert=(c,m)=>{if(!c)throw new Error(m||'Assertion fehlgeschlagen');};
  const T=(name,fn)=>{try{const r=fn();log('OK  '+name+(r!==undefined?' -> '+r:''));}catch(e){log('ERR '+name+': '+e.message+' | '+String(e.stack).split('\n').slice(1,4).join(' < '));}};

  T('paket A: multi-schadensbogen, hitmarker-kill & schritte',()=>{
    NET.mode='solo';NET.id=1;
    startSolo('waves');meshSome(5000,P.x,P.z);loadCb=null;enterPlay();
    showHitmarker(true,true);
    assert(UI.hitmarker.classList.contains('kill')&&UI.hitmarker.classList.contains('head'),'Kill+Head Hitmarker aktiv');
    pushHitDir(P.x+10,P.z,25);pushHitDir(P.x-10,P.z,15);
    updateHUD(.02);
    assert(hitDirs.length===2&&UI.hitdir.querySelectorAll('.hd-arc').length===2,'2 Schadensbögen erwartet: '+hitDirs.length);
    /* Nachlade-Animation + Viewmodel-Render ohne Fehler */
    inv.weapons.rifle=newWeapon('rifle',1);switchWeapon('rifle');
    inv.weapons.rifle.mag=5;startReload();
    for(let i=0;i<10;i++){step(2);render();}
    return 'arcs='+hitDirs.length+' reload='+W.reloading;
  });

  T('paket B: 3 gebaute arenen (yard, fortress, skybridge)',()=>{
    const res=[];
    for(const id of ['yard','fortress','skybridge']){
      VS_CFG.map=id;VS_CFG.sub='tdm';VS_CFG.bots=4;VS_CFG.useCountdown=false;VS_CFG.myTeam=1;
      NET.mode='solo';NET.id=1;
      beginRun(4444,null,'vs');meshSome(5000,P.x,P.z);loadCb=null;enterPlay();
      step(4);render();updateHUD(.03);
      assert(VS.builtMap===id&&VS.arena,'Arena nicht gebaut: '+id);
      assert(VS.pads.length===6,'6 Pickups erwartet in '+id);
      assert(VS.bots.length===4,'4 Bots erwartet in '+id);
      assert(vsTeamOf(NET.id)===1,'Eigenes Team Rot erwartet');
      res.push(id+':bots='+VS.bots.length);
    }
    return res.join(' · ');
  });

  T('paket B: pvp-bots kampf, kein friendly-fire, huegelkoenig & lobby',()=>{
    VS_CFG.map='yard';VS_CFG.sub='koth';VS_CFG.bots=4;VS_CFG.useCountdown=true;VS_CFG.myTeam=1;
    NET.mode='solo';NET.id=1;
    beginRun(5555,null,'vs');meshSome(5000,P.x,P.z);loadCb=null;enterPlay();
    assert(VS.cdT>2,'Countdown aktiv: '+VS.cdT);
    VS.cdT=0;
    const foe=VS.bots.find(b=>b.team===2),ally=VS.bots.find(b=>b.team===1);
    assert(foe&&ally,'Feind-Bot und Team-Bot erwartet');
    const hpAlly=ally.hp,hpFoe=foe.hp;
    foe.safeT=0;ally.safeT=0;
    vsDamageBot(ally,50,NET.id,false,'rifle');
    assert(ally.hp===hpAlly,'Friendly Fire muss blockiert sein');
    vsDamageBot(foe,50,NET.id,true,'sniper');
    assert(foe.hp<hpFoe,'Feind-Bot muss Schaden nehmen');
    /* Hügel einnehmen */
    const hp=vsHillPos();
    P.x=hp[0];P.y=hp[1]+.1;P.z=hp[2];
    for(const b of VS.bots){b.x=VS.cx+24;b.z=VS.cz+24;}
    step(40);
    assert(VS.hillOwner===1&&VS.teamScore[1]>0,'Team Rot muss Zone erobern: owner='+VS.hillOwner+' score='+VS.teamScore[1]);
    /* Lobby-UI rendern */
    openVsLobby('solo');
    assert(UI.vsMapGrid.querySelectorAll('.vs-map-card').length===4,'4 Map-Karten in VS-Lobby erwartet');
    VS_CFG.map='wild';VS_CFG.sub='ffa';VS_CFG.bots=0;VS_CFG.useCountdown=false;VS_CFG.myTeam=0;
    return 'kothScore='+VS.teamScore[1]+' lobbyCards=4';
  });

  T('paket C: skins, helme, schnell-funk, 3d-marker, tipps & mvp',()=>{
    cosBump('kills',85);cosBump('heads',35);cosBump('wins',3);cosBump('waves',8);
    assert(WEAPON_SKINS.filter(s=>s.id!=='aurora').every(cosSkinOpen),'Alle Kampf-Skins bei 85K/35H/3W/W8 frei');
    assert(!cosSkinOpen(WEAPON_SKINS.find(s=>s.id==='aurora')),'Polarlicht braucht eine Echo-Route');
    assert(!cosHelmOpen(HELM_STYLES.find(h=>h.id==='grove')),'Waldkrone setzt Biom-Varianten voraus');
    for(let v=1;v<VARIANTS.length;v++)fire('myKill',{ty:'walker',v});
    assert(HELM_STYLES.every(cosHelmOpen),'Alle Helme nach den sechs Varianten frei');
    COS.wskin='gold';COS.helm='crown';cosSave();
    renderSkinsScreen();
    assert(UI.skinGunGrid.querySelectorAll('.skin-card').length===WEAPON_SKINS.length,'Skin-Karten gerendert');
    const cGold=gunColor('m',0,'rifle');
    assert(cGold[0]>.9&&cGold[1]>.7,'Gold-Skin färbt Viewmodel: '+cGold);
    /* Schnell-Funk + 3D-Marker */
    NET.mode='solo';NET.id=1;
    startSolo('waves');meshSome(5000,P.x,P.z);loadCb=null;enterPlay();
    sendQuickComm('help');
    assert(QCOMM_PINGS.length>=1,'Funk-Ping angelegt');
    render();updateHUD(.03);
    assert(WP_POOL.some(w=>w.style.display===''),'3D-Zielmarker sichtbar');
    /* MVP-Auszeichnungen auf Game Over */
    G.kills=20;G.stats.heads=12;G.maxCombo=14;G.stats.built=20;
    showGameOver(1);
    const mvp=document.getElementById('overMvp');
    assert(mvp&&mvp.querySelectorAll('.mvp-badge').length>=2,'MVP-Abzeichen auf Game Over erwartet');
    COS.wskin='std';COS.helm='std';cosSave();
    return 'skins+comms+wp+mvp ok';
  });

  T('paket C: auto-reconnect overlay bei client-abbruch',()=>{
    const fake={readyState:1,send(){},close(){}};
    NET.mode='client';NET.id=2;NET.ws=fake;NET.ready=true;NET.lastAddr='127.0.0.1:8080';state='playing';
    onNetClosed(fake);
    assert(!!NET.reconnEl&&!!NET.reconnTimer,'Auto-Reconnect Overlay & Timer aktiv');
    netClose();
    assert(!NET.reconnEl&&!NET.reconnTimer,'netClose räumt Reconnect sauber auf');
    NET.mode='solo';
    return 'reconnect ok';
  });

  o.textContent=L.join('\n')+'\nJS-FEHLER:\n'+__err.join('\n');
},800));
