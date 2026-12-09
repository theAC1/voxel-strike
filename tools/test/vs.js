window.addEventListener('load',()=>setTimeout(()=>{
  const o=document.getElementById('__out'),L=[];
  const log=(...a)=>L.push(a.join(' '));
  const step=(n,dt)=>{for(let i=0;i<n;i++){time+=dt||.033;simUpdate(dt||.033);}};
  const assert=(c,m)=>{if(!c)throw new Error(m||'Assertion fehlgeschlagen');};
  const T=(name,fn)=>{try{const r=fn();log('OK  '+name+(r!==undefined?' -> '+r:''));}catch(e){log('ERR '+name+': '+e.message+' | '+String(e.stack).split('\n').slice(1,4).join(' < '));}};

  T('vs start & arena-setup',()=>{
    NET.mode='host';NET.id=1;
    beginRun(7777,null,'vs');meshSome(5000,P.x,P.z);loadCb=null;enterPlay();
    step(5);
    assert(G.mode==='vs'&&isVs(),'Modus ist vs');
    assert(!coopOn(),'Koop-Aufheben muss in VS aus sein');
    assert(VS.pads.length===6,'6 Arena-Pickups erwartet, erhalten: '+VS.pads.length);
    assert(enemies.length===0&&G.queue.length===0,'Keine Monster in Klassisch VS');
    assert(!!inv.weapons.rifle&&!!inv.weapons.shotgun,'Faire Start-Ausruestung fehlt');
    return 'pads='+VS.pads.length+' armor='+P.armor;
  });

  T('vs pvp hitscan, spawnschutz, kills & rundenende',()=>{
    const r=newRemote(2,'Rival');
    r.x=P.x;r.y=P.y;r.z=P.z-6;r.tx=r.x;r.ty=r.y;r.tz=r.z;r.fl=0;
    NET.players.set(2,r);NET.names.set(2,'Rival');
    yaw=0;pitch=0;
    switchWeapon('rifle');step(12);
    const sent=[];
    const origEv=EV.pvpDmg;
    EV.pvpDmg=d=>{sent.push(d);origEv(d);};
    computeViewBasis();
    const res=hitscan(viewDir,inv.weapons.rifle,WEAPONS.rifle,wstat(inv.weapons.rifle),[]);
    EV.pvpDmg=origEv;
    assert(res>0&&sent.length===1&&sent[0].to===2,'Hitscan hat Rival nicht getroffen: res='+res+' sent='+sent.length);

    /* Spawnschutz blockiert Schaden, danach trifft pvpDmg */
    const hp0=P.hp;
    VS.safeT=2;
    EV.pvpDmg({to:NET.id,from:2,d:30,h:0,sx:r.x,sz:r.z});
    assert(P.hp===hp0,'Spawnschutz muss Schaden blockieren');
    VS.safeT=0;P.armor=0;
    EV.pvpDmg({to:NET.id,from:2,d:30,h:0,sx:r.x,sz:r.z});
    assert(P.hp<hp0,'pvpDmg nach Spawnschutz muss treffen');

    /* 15 Kills -> Sieg + Reset */
    for(let i=0;i<VS_GOAL;i++)handleReq('pvpDeath',{by:1,h:i%2},2);
    assert(VS.winner===1,'Host muss bei '+VS_GOAL+' Kills gewinnen');
    assert(VS.winEl&&!VS.winEl.classList.contains('hidden'),'Sieg-Overlay sichtbar');
    request('vsReset',{});
    assert(VS.winner===0&&(VS.kills[1]|0)===0,'vsReset setzt Runde zurueck');
    NET.players.clear();NET.mode='solo';
    return 'hit+safe+win+reset ok';
  });

  T('lan hotspot bridge, qr-code & auto-suche',()=>{
    const qr2=qrMakeMatrix('http://192.168.43.1:8080');
    assert(qr2&&qr2.length===25,'QR V2-L 25x25 erwartet');
    const qr3=qrMakeMatrix('http://192.168.178.123:8080/index.html');
    assert(qr3&&qr3.length===29,'QR V3-L 29x29 erwartet');
    const cv=qrCanvas('http://192.168.43.1:8080',136);
    assert(cv&&cv.width>=100,'QR-Canvas gerendert');

    /* AndroidLan-Bridge simulieren */
    let roomInfo='';
    window.AndroidLan={
      available:()=>true,
      startServer:p=>JSON.stringify({ok:true,port:p,urls:['http://192.168.43.1:'+p]}),
      stopServer:()=>{},
      setRoomInfo:(n,m)=>{roomInfo=n+':'+m;},
      getUrls:()=>JSON.stringify(['http://192.168.43.1:8080']),
      startScan:()=>{},stopScan:()=>{},
      getDiscovered:()=>JSON.stringify([{addr:'192.168.43.1:8080',name:'Alex',mode:'vs',players:2}])
    };
    const prep=lanPrepareHost('vs');
    assert(prep&&prep.addr==='127.0.0.1:8080','lanPrepareHost liefert localhost-Adresse');
    assert(roomInfo.endsWith(':vs'),'RoomInfo gesetzt: '+roomInfo);

    NET.mode='host';NET.invite=['http://192.168.43.1:8080'];
    lanRenderInvite(UI.inviteBox);
    assert(UI.inviteBox.querySelector('canvas.lan-qr')&&UI.inviteBox.textContent.includes('192.168.43.1:8080'),'QR + URL im Einladungsfeld');
    lanRenderRooms([{addr:'192.168.43.1:8080',name:'Alex',mode:'vs',players:2}]);
    assert(UI.lanRooms.textContent.includes('Alex')&&UI.lanRooms.textContent.includes('Klassisch VS'),'Gefundener LAN-Raum angezeigt');
    delete window.AndroidLan;NET.mode='solo';
    return 'qr+bridge+discovery ok';
  });

  T('mobile optimierungen: 1-tipp ads+fire & aim-assist',()=>{
    SET.touchMode='on';SET.adsFire=true;SET.aimAssist=true;syncTouchUI();
    startSolo('waves');meshSome(5000,P.x,P.z);loadCb=null;enterPlay();
    inv.weapons.rifle=newWeapon('rifle',1);switchWeapon('rifle');step(12);
    const mkT=(el,id,x,y)=>new Touch({identifier:id,target:el,clientX:x,clientY:y,pageX:x,pageY:y,screenX:x,screenY:y});
    const send=(el,ty,id,x,y)=>{const t=mkT(el,id,x,y);el.dispatchEvent(new TouchEvent(ty,{cancelable:true,bubbles:true,touches:ty==='touchend'?[]:[t],targetTouches:ty==='touchend'?[]:[t],changedTouches:[t]}));};
    assert(!aiming,'aiming anfangs aus');
    send(MOB.fire,'touchstart',60,650,240);
    assert(aiming&&firing,'1-Tipp ADS+Feuer aktiviert aiming & firing');
    send(MOB.fire,'touchend',60,650,240);
    assert(!aiming&&!firing,'Loslassen beendet ADS+Feuer');

    /* Aim Assist zieht leicht Richtung Gegner im 6-Grad-Kegel */
    yaw=0;pitch=0;
    const e=makeEnemy('walker',P.x+.4,P.y,P.z-10,false,0);
    enemies=[e];
    const y0=yaw;
    step(10);
    assert(yaw<y0,'Aim Assist muss Richtung Gegner rechts (-yaw) ziehen: '+y0+'->'+yaw);

    SET.adsFire=false;SET.touchMode='off';syncTouchUI();
    return 'adsFire+aimAssist ok';
  });

  T('60 Hz netz-taktrate (host u/s split & client p)',()=>{
    const sent=[];
    const fake={readyState:1,send:s=>sent.push(JSON.parse(s)),close(){}};
    NET.mode='host';NET.id=1;NET.ws=fake;NET.snapT=0;NET.tickN=0;
    NET.players.set(2,newRemote(2,'Gast'));
    for(let i=0;i<60;i++)netTick(1/60);
    const nU=sent.filter(m=>m.t==='u').length,nS=sent.filter(m=>m.t==='s').length;
    assert(nU+nS===60,'Host muss exakt 60 Pakete/s senden, erhalten: '+(nU+nS));
    assert(nS===12&&nU===48,'Aufteilung 12x s + 48x u erwartet, erhalten: s='+nS+' u='+nU);

    /* Client empfaengt u-Paket und aktualisiert Zielposition */
    const uMsg=sent.find(m=>m.t==='u');
    NET.mode='client';NET.id=2;NET.ready=true;NET.players.clear();
    NET.players.set(1,newRemote(1,'Host'));
    onNetMessage(uMsg);
    const h=NET.players.get(1);
    assert(Math.abs(h.tx-r2(P.x))<.02,'clientOnFast hat Host-Position nicht uebernommen');

    /* Client sendet p mit 60 Hz bei Bewegung */
    sent.length=0;NET.sendT=0;NET.lastSig='';
    for(let i=0;i<60;i++){P.x+=.05;netTick(1/60);}
    const nP=sent.filter(m=>m.t==='p').length;
    assert(nP===60,'Client muss bei Bewegung exakt 60 p-Pakete/s senden, erhalten: '+nP);
    NET.ws=null;NET.mode='solo';NET.players.clear();
    return 'host='+nS+'s+'+nU+'u=60Hz client='+nP+'p=60Hz';
  });

  o.textContent=L.join('\n')+'\nJS-FEHLER:\n'+__err.join('\n');
},800));
