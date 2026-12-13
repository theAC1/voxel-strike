/* Ein Host und ein Gast nacheinander im selben Dokument. Nur die JSON-Nachrichten des LAN-Relais werden übernommen. */
window.addEventListener('load',()=>setTimeout(()=>{
  const log=[],sent=[];
  const T=(name,fn)=>{
    try{fn();log.push('OK  '+name);}
    catch(e){log.push('ERR '+name+': '+e.message+' | '+String(e.stack).split('\n')[1]);}
  };
  const check=(ok,msg)=>{if(!ok)throw new Error(msg);};
  const enter=()=>{loadCb=null;enterPlay();};
  const socket={readyState:1,bufferedAmount:0,send:s=>sent.push(JSON.parse(s)),close(){}};
  const host=(map,sub,n=4,headless=false)=>{
    Object.assign(NET,{mode:'host',ws:socket,id:1,ready:false,headless,maxPlayers:8});
    NET.players.clear();NET.names.clear();
    Object.assign(VS_CFG,{map,sub,bots:n,useCountdown:false,myTeam:1});
    beginRun(98371,null,'vs');enter();sent.length=0;
  };
  const join=id=>{
    sent.length=0;
    onNetMessage({t:'join',from:id,name:'Gast '+id});
    const init=sent.find(m=>m.t==='init'&&m.to===id);
    check(init,'Init-Paket fehlt');
    return init;
  };
  const replay=init=>{
    Object.assign(NET,{mode:'client',ws:socket,id:init.to,ready:false,headless:false});
    NET.players.clear();NET.names.clear();state='loading';
    Object.assign(VS_CFG,{map:'wild',sub:'ffa',bots:0,useCountdown:false,myTeam:1});
    onNetMessage(init);enter();
  };
  const free=(x,y,z)=>solid(x,y-1,z)&&getB(x,y-1,z)!==B.LAVA&&!overlaps(x+.5,y,z+.5,.3,1.8);
  const onTeamSpawn=team=>(team===1?VS.arena.spawnsRed:VS.arena.spawnsBlue)
    .some(([x,y,z])=>P.x===x+.5&&P.z===z+.5&&Math.abs(P.y-y)<.2);

  T('Startplätze, Aufnahmefelder und Kontrollzonen aller Arenen sind frei',()=>{
    for(const map of ['yard','fortress','skybridge']){
      host(map,'koth');
      for(const list of ['spawnsRed','spawnsBlue','pads','hills'])for(const p of VS.arena[list]){
        check(free(...p),map+' '+list+' blockiert '+p.join('/'));
      }
      const spawn=VS.arena.spawnsRed[0];
      setBlock(...spawn,B.BRICK);
      for(let n=0;n<12;n++){
        const [x,y,z]=vsPickSpawn(1,NET.id);
        check(free(x|0,y,z|0),'verbauter Einstieg gewählt');
      }
    }
  });
  let packet,rematch,team,end;
  T('LAN-Init enthält Team, Punkte, Bots, Kartenänderungen und Abklingzeiten',()=>{
    host('yard','koth');
    P.x=149.5;P.z=119.5;P.y=21.1;
    VS.teamScore={1:29,2:62};VS.kills[1]=8;VS.deaths[1]=6;
    VS.hillIdx=2;VS.hillT=18;VS.hillOwner=2;VS.pads[2].cd=11;VS.cdT=1.25;
    setBlock(128,24,128,B.GLASS);
    packet=join(2);
    const data=packet.g[6].vs;
    check(data.t[2]===2&&vsTeamOf(2)===2,'Team erst nach dem Senden vergeben');
    check(data.b.length===4&&data.k[1]===8&&data.ts[2]===62,'Bots oder Punkte fehlen im Init');
    check(data.p[2]===11&&packet.edits.includes(bIdx(128,24,128)),'Änderung oder Abklingzeit fehlt');
    handleReq('vsReset',{map:'fortress'},2);
    check(VS.map==='yard','Gast konnte eine Revanche starten');
  });
  T('Sieg, Lobby, Zurück und Revanche mit geändertem Modus',()=>{
    VS.cdT=0;
    emitEv('vsWin',{w:2,wt:2,ks:VS.kills,ds:VS.deaths,ts:VS.teamScore});
    check(state==='paused'&&currentScreen===null&&!VS.winEl.classList.contains('hidden'),'Ergebnis wird verdeckt');
    end=join(3);
    VS.winEl.querySelector('button').click();
    check(currentScreen==='vslobby'&&VS_CFG.inMatch,'Lobby nicht im laufenden Match');
    menuBack();
    check(currentScreen===null&&!VS.winEl.classList.contains('hidden'),'Zurück landet nicht im Ergebnis');
    VS.winEl.querySelector('button').click();
    UI.vsMapGrid.children[1].click();
    UI.vsSubSel.value='tdm';UI.vsSubSel.dispatchEvent(new Event('change'));
    UI.vsTeamSel.value='2';UI.vsTeamSel.dispatchEvent(new Event('change'));
    UI.vsBotRange.value='2';UI.vsBotRange.dispatchEvent(new Event('input'));
    check(VS_CFG.inMatch&&UI.vsStartBtn.textContent.includes('Runde'),'Moduswahl vergisst Revanche');
    sent.length=0;UI.vsStartBtn.click();
    rematch=sent.find(m=>m.t==='e'&&m.k==='vsReset');
    team=vsTeamOf(2);
    check(rematch&&NET.ws===socket&&NET.players.size===2,'bestehende Sitzung verloren');
    check(state==='playing'&&VS.winEl.classList.contains('hidden')&&!VS.winner&&VS.cdT>3,'Runde startet nicht sauber');
    check(VS.map==='fortress'&&VS.sub==='tdm'&&VS.bots.length===2,'Regeln verloren');
    check(vsTeamOf(1)===2&&team===1&&onTeamSpawn(2),'Host auf falscher Seite');
    check(!edits.size&&VS.teamScore[2]===0&&VS.kills[1]===0,'alter Stand in der Revanche');
  });
  T('Gast startet unmittelbar mit dem Host-Zustand und auf seiner Seite',()=>{
    replay(packet);
    check(state==='playing'&&VS.map==='yard'&&VS.sub==='koth'&&VS.bots.length===4,'Arena oder Bots überschrieben');
    check(vsTeamOf(2)===2&&onTeamSpawn(2),'falscher Gast-Startplatz');
    check(VS.kills[1]===8&&VS.deaths[1]===6&&VS.teamScore[2]===62,'Wertung überschrieben');
    check(VS.hillIdx===2&&VS.hillT===18&&VS.hillOwner===2&&VS.pads[2].cd===11&&VS.cdT===1.25,'Zone oder Timer verloren');
    check(getB(128,24,128)===B.GLASS,'Arena hat Bauänderung überschrieben');
    onNetMessage(rematch);
    check(VS.map==='fortress'&&VS.sub==='tdm'&&vsTeamOf(2)===team&&onTeamSpawn(team),'Team beim Kartenwechsel inkonsistent');
  });
  T('Später Beitritt zeigt das Ergebnis ohne weiteren Sieg',()=>{
    const wins=COS.stats.wins;
    replay(end);
    check(VS.winTeam===2&&VS.winner===2&&state==='paused'&&currentScreen===null,'Ergebnis fehlt');
    check(!VS.winEl.classList.contains('hidden')&&VS.winEl.textContent.includes('Team Blau'),'falsche Siegeranzeige');
    check(VS.winEl.querySelectorAll('button').length===1,'Gast hat Host-Knöpfe');
    check(COS.stats.wins===wins,'Sieg eines anderen Spielers gutgeschrieben');
    onNetMessage(rematch);
    check(state==='playing'&&VS.winEl.classList.contains('hidden')&&!VS.winner,'Gast bleibt im Ergebnis');
  });
  T('Zufallswelt bleibt nach Host-Bewegung und Kartenwechsel identisch',()=>{
    host('wild','ffa',2);
    const orig=getB(128,24,128);
    P.x=156.5;P.z=121.5;
    const init=join(2),coords=VS.pads.map(p=>[p.x,p.y,p.z]);
    request('vsReset',{map:'skybridge'});request('vsReset',{map:'wild'});
    check(VS.map==='wild'&&!VS.arena&&getB(128,24,128)===orig,'gebaute Arena bleibt in der Natur');
    replay(init);
    check(VS.cx===128.5&&VS.cz===128.5,'Zentrum folgt dem Host');
    check(JSON.stringify(coords)===JSON.stringify(VS.pads.map(p=>[p.x,p.y,p.z])),'unterschiedliche Aufnahmefelder');
  });
  T('Kontrollzeit gehört dem aktuellen Team und endet mit der Runde',()=>{
    host('yard','koth',0);join(2);
    const [x,y,z]=vsHillPos(),guest=NET.players.get(2);
    Object.assign(P,{x,y,z});Object.assign(guest,{x:x+12,y,z});
    for(let i=0;i<9;i++)fire('update',.05);
    P.x+=12;guest.x=x;
    fire('update',.1);
    check(VS.hillOwner===2&&VS.teamScore[2]===0,'Team erbt Haltezeit des Gegners');
    for(let i=0;i<4;i++)fire('update',.1);
    check(VS.teamScore[2]===1,'Punkt für gehaltene Zone fehlt');
    request('vsReset',{});
    check(!VS.hillTick&&!VS.hillOwner&&!VS.teamScore[2]&&VS.hillT===45,'Zonenstand nicht zurückgesetzt');
  });
  T('Dedizierter Server wartet, füllt freie Plätze auf und bleibt beim Ergebnis bedienbar',()=>{
    host('yard','tdm',8,true);
    VS.cdT=3;
    for(let i=0;i<120;i++)simUpdate(1/60,true);
    check(VS.cdT===3&&!VS.teams[1],'Leerer Server spielt bereits oder erscheint im Team');
    VS.bots[0].hp=77;VS.kills[VS.bots[0].id]=4;
    join(2);join(3);
    check(VS.bots.length===6&&VS.bots[0].hp===77&&VS.kills[VS.bots[0].id]===4,'Bot-Limit oder Bestand stimmt nicht');
    onNetMessage({t:'leave',from:2});
    check(!VS.teams[2]&&VS.bots.length===7&&Object.keys(VS.teams).length===8,'Slot nicht nachgefüllt');
    emitEv('vsWin',{w:3,wt:1,ks:VS.kills,ds:VS.deaths,ts:VS.teamScore});
    check(state==='playing'&&VS.winEl.classList.contains('hidden'),'Server im Spielerbildschirm');
    request('vsReset',{});
    check(VS.bots.length===7&&VS.botLimit===8&&VS.kills[3]===0,'Server-Wiederholung verliert Bot-Limit oder Wertung');
  });
  netClose();NET.mode='solo';NET.headless=false;state='menu';
  document.getElementById('__out').textContent=log.join('\n')+'\nJS-FEHLER:\n'+__err.join('\n');
},800));
