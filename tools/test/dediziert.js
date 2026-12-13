/* Der Server ohne Figur muss die Welt vollständig simulieren, sobald Gäste da sind. */
window.addEventListener('load',()=>setTimeout(()=>{
  const out=[],sent=[];
  const check=(v,m)=>{if(!v)throw Error(m);};
  const T=(name,fn)=>{
    try{fn();out.push('OK  '+name);}
    catch(e){out.push('ERR '+name+' · '+e.message+' · '+e.stack.split('\n')[1]);}
  };
  const socket={readyState:1,bufferedAmount:0,send:m=>sent.push(JSON.parse(m)),close(){}};
  const start=mode=>{
    Object.assign(NET,{id:1,ws:socket,mode:'host',headless:true,maxPlayers:6,hzPref:30,hzNow:30});
    NET.players.clear();NET.names.clear();
    beginRun(5417,null,mode);prepareTerrain();sent.length=0;
  };
  const steps=n=>{for(let i=0;i<n;i++)tick(SIM_DT,false);};
  const join=()=>hostOnJoin({from:2,name:'Atlas'});
  T('Leere Lobby hält Tag, Beute, Wellen und Spielzeit an',()=>{
    start('waves');
    check(LAN.dash&&state==='playing'&&!LAN.dash.classList.contains('hidden'),'Serverstart');
    const at=()=>JSON.stringify([time,G.interT,G.dayT,G.stats.time,loot.map(l=>l.age)]);
    const before=at();steps(300);
    check(loot.length>0&&at()===before,'Vor dem Beitritt lief die Simulation');
    join();steps(3);
    check(at()!==before&&G.stats.time>0&&G.stats.time<.06,'Weltstart beim ersten Gast');
    check(vaultPlayers().length===1&&vaultPlayers()[0].id===2,'Unsichtbare Figur im Gewölbe');
    check(rosterList().length===1&&frameTargets.length===1,'Falsche Teilnehmerzahl');
  });
  T('Startpunkt ohne unsichtbaren Sammler oder Schaden',()=>{
    const old=PR.shards;
    spawnLoot([{k:'shard',n:11,vx:0,vy:0,vz:0}],P.x,P.y,P.z);
    const l=loot.at(-1);l.age=1;l.rest=true;
    steps(5);
    damagePlayer(150,P.x,P.z);applyStatus('burn',5);
    check(P.hp===maxHp()&&!P.dead&&!(P.burnT>0),'Phantomspieler verwundet');
    check(PR.shards===old&&loot.includes(l)&&l.req<=0,'Beute vom Server eingesammelt');
  });
  T('Gewitter nach Unterbruch löst genau einmal aus, ohne lokale Grafik',()=>{
    sent.length=0;planBolt({boltR:3});
    const count=k=>sent.filter(m=>m.t==='e'&&m.k==='fx'&&m.d.k===k).length;
    check(count('wxw')===1&&count('wxb')===0,'Vorwarnung');
    steps(3);hostOnLeave({from:2});const t=timers[0].t;
    steps(180);
    check(count('wxb')===0&&timers[0].t===t,'Timer in leerer Lobby');
    join();steps(Math.ceil(60*WX_WARN)+5);
    check(count('wxb')===1,'Einschlag fehlt oder doppelt');
    addTracer(0,0,0,1,1,1,[1,1,1],.1,3);
    check(!particles.length&&!tracers.length&&!lights.length,'Effekte sammeln sich auf dem Server');
  });
  T('Im Serverbetrieb leiten Abbruch und Zurück in die Bestätigung',()=>{
    LAN.dash.querySelector('.hl-top button').click();
    check(LAN.dimmed,'Abdunkeln');
    menuBack();check(!LAN.dimmed&&!UI.confirmAction.open,'Aufhellen');
    menuBack();check(UI.confirmAction.open&&!UI.confirmSave.classList.contains('hidden'),'Server ohne Speichern beendet');
    menuBack();check(!UI.confirmAction.open&&NET.players.size===1,'Abbruch');
    toast('Hinweis');
    check($('hlNotice').textContent==='Hinweis','Meldung fehlt');
  });
  T('Siege und Relikte überdecken die Serversteuerung nicht',()=>{
    start('core');join();EV.coreWin({});
    check(CR.won&&state==='playing'&&!CR.vict,'Kernsieg blockiert den Server');
    start('expedition');join();expFinale();steps(200);
    check(state==='playing'&&currentScreen===null,'Expeditionsabrechnung');
    start('hardcore');join();fire('waveClear',1,true);
    check(!RL.pend.length&&state==='playing','Keine lokalen Reliktkarten');
    endGame();
    check(LAN.dash.classList.contains('hidden')&&currentScreen==='over','Abrechnung verdeckt');
  });
  T('Serververlust beendet die Sitzung und schliesst die Verwaltung',()=>{
    start('waves');join();menuBack();onNetClosed(socket);
    check(!NET.headless&&!UI.confirmAction.open&&LAN.dash.classList.contains('hidden'),'Dialog blieb offen');
    check(currentScreen==='message'&&NET.mode==='solo'&&!NET.ws,'Server bleibt als Geisterspieler im Spiel');
  });
  netClose();NET.headless=false;NET.mode='solo';state='menu';
  $('__out').textContent=out.join('\n')+'\nJS-FEHLER:\n'+__err.join('\n');
},550));
