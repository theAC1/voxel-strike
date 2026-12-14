/* tools/test/run.sh flugbahn.js – echte Voxel, Spiel-Hooks und Netzereignisse */
window.addEventListener('load',()=>setTimeout(()=>{
  const lines=[],requests=[],send=request;
  const check=(ok,msg)=>{if(!ok)throw Error(msg);};
  const count=k=>requests.filter(q=>q[0]===k).length;
  const test=(name,fn)=>{
    try{
      enemies=[];flights.length=0;requests.length=0;tracers=[];
      P.x=P.px=80.5;P.z=P.pz=170.5;P.y=P.py=55;P.grounded=true;
      yaw=pitch=kick=kickYaw=shake=W.cd=W.bloom=W.switchT=0;
      W.reloading=build.on=firing=fireEdge=false;
      computeViewBasis();
      fn();lines.push('OK  '+name);
    }catch(e){lines.push('ERR '+name+' '+e.stack);}
  };
  function target(distance,offset=0){
    const e=makeEnemy('walker',eyeX+offset,eyeY-1,eyeZ-distance,false,0);
    Object.assign(e,{hh:2,hw:.35,hp:5000,maxHp:5000});
    enemies.push(e);
    return e;
  }
  function launch(id='pistol'){
    const w=newWeapon(id,0);
    return hitscan([0,0,-1],w,WEAPONS[id],wstat(w),[]);
  }
  G.mode='waves';resetRunState();giveStartKit();resetPlayer(80.5,55,170.5);state='playing';
  request=(k,d)=>{requests.push([k,d]);send(k,d);};
  for(let z=30;z<174;z++)for(let x=76;x<=84;x++)for(let y=51;y<=60;y++)blocks[bIdx(x,y,z)]=B.AIR;
  test('Nahbereich sofort, Fernbereich zeitversetzt und beweglich',()=>{
    const e=target(5);
    check(launch()===1&&e.hp===4975,'Nahbereich');
    const a=target(30),b=target(32,2);
    enemies.shift();launch();updateProjs(.08);
    check(a.hp===5000&&flights.length===1,'zu früh');
    a.x+=2;b.x-=2;updateProjs(.2);
    check(a.hp===5000&&b.hp<5000&&!flights.length,'Bewegung');
  });
  test('Neue Deckung und Glas im Weg, auch bei langem Schritt',()=>{
    const e=target(50),idx=bIdx(80,56,144);
    for(const t of [B.STONE,B.GLASS]){
      launch();updateProjs(.05);blocks[idx]=t;updateProjs(.6);
      check(!flights.length&&e.hp===5000,'Deckung');
      check(blocks[idx]===(t===B.GLASS?0:t),'Blockreaktion');blocks[idx]=0;
    }
  });
  test('Bogen, Distanzabfall und Reichweite bei 30, 60 und 120 Hz',()=>{
    for(const hz of [30,60,120]){
      const e=target(73);e.y-=2;
      launch();
      for(let i=0;i<hz;i++)updateProjs(1/hz);
      check(e.hp===4987&&flights.length===0,hz+' Hz, HP '+e.hp);
      enemies=[];
    }
    const far=target(91);far.y-=2.8;launch();updateProjs(1);
    check(far.hp===5000&&!flights.length,'Reichweite');
  });
  test('Drei verschiedene Ziele, nur ein Statistiktreffer',()=>{
    const foes=[target(45),target(28),target(10),target(19)],n=G.stats.hits;
    launch('sniper');for(let i=0;i<120;i++)updateProjs(1/120);
    check(count('hit')===3&&foes[0].hp===5000&&foes.slice(1).every(e=>e.hp===4860),'Mehrfachtreffer');
    check(G.stats.hits===n+1,'Statistik');
  });
  test('Gepufferter Tipp, Magazin und Sondermunition zum Abschusszeitpunkt',()=>{
    const w=inv.weapons.pistol;inv.cur='pistol';w.mag=2;w.ammoN=1;w.ammoT='slow';
    target(25);fireEdge=true;fireBufT=.1;updateWeapons(.016);
    check(w.mag===1&&!fireEdge&&flights.length===1,'Tipp');
    w.mag=0;EXP.shot='burn';updateProjs(.3);
    check(requests.find(([k])=>k==='sAmmo')?.[1].t==='slow','Sondermunition');
    check(count('shot')===1&&count('hit')===1,'Nachrichten');
  });
  test('Salve teilt sich einen Bonus, ein einziges Netzpaket',()=>{
    const w=newWeapon('shotgun',0,'boom');
    for(let x=77;x<=83;x++)for(let y=53;y<=59;y++)blocks[bIdx(x,y,150)]=B.STONE;
    fireWeapon(w,WEAPONS.shotgun);updateProjs(.4);
    check(count('boom')===1&&count('shot')===1,'Salve');
    const packet=requests.find(([k])=>k==='shot')[1];
    check(packet.l.length===54&&packet.f==='shotgun','Paket');
    for(let x=77;x<=83;x++)for(let y=53;y<=59;y++)blocks[bIdx(x,y,150)]=B.AIR;
  });
  test('Gast → Host → Zuschauer ohne zweiten Schaden, alte Pakete',()=>{
    const e=target(20),l=[eyeX,eyeY,eyeZ,eyeX,eyeY,eyeZ-6];
    handleReq('shot',{l,f:'rifle'},2);
    check(flights.length===1,'Darstellung');
    updateProjs(1);
    check(!flights.length&&e.hp===5000&&!requests.length,'Fremdschaden');
    handleEv('shot',{by:NET.id,l,f:'rifle'});
    handleEv('shot',{by:2,l:[...l,1],f:'rifle'});
    check(!flights.length,'Echo oder beschädigtes Paket');
    const n=tracers.length;handleReq('shot',{l},2);
    check(tracers.length===n+1,'Altformat');
    handleReq('shot',{l,f:'rifle'},2);fire('rejoin');
    check(!flights.length,'Wiedereinstieg');
  });
  test('Kartenfund übernimmt den gesamten Feuervorgang',()=>{
    const original=window.fireDiscovery,w=newWeapon('pistol',0),mag=w.mag;
    let got;
    try{
      window.fireDiscovery=id=>{got=id;};
      fireWeapon(w,{...WEAPONS.pistol,special:'test'});
      check(got==='pistol'&&w.mag===mag&&W.cd===0&&!requests.length,'Dispatcher');
    }finally{window.fireDiscovery=original;}
  });
  test('Kartenfund im Spiel, Leuchtspur und Endpunkt',()=>{
    const id='heavy',w=inv.weapons[id]=newWeapon(id,0),mag=w.mag;
    let end;
    on('flightEnd',(inst,point)=>{if(inst.id===id)end=point;});
    inv.cur=id;
    fireWeapon(w,WEAPONS[id]);
    check(w.mag===mag-1&&W.cd===WEAPONS[id].cd&&count('shot')===1,'Verbrauch oder Takt');
    check(flights.length===1&&flights[0].style===FLIGHT[id],'Spur');
    updateProjs(.1);render(1);updateProjs(1);
    check(end&&!end.blocked&&end.z<82&&end.z>78,'Endpunkt');
  });
  test('VS mit Distanzabfall und Stopp am ersten Spieler',()=>{
    G.mode='vs';VS.cdT=VS.winner=0;
    const o=newRemote(2,'Test');Object.assign(o,{x:eyeX,y:eyeY-2,z:eyeZ-68,fl:0});
    NET.players.set(2,o);
    launch('rifle');updateProjs(.15);check(!count('pvpHit'),'zu früh');
    updateProjs(.25);
    const hit=requests.find(([k])=>k==='pvpHit')?.[1];
    check(hit?.to===2&&hit.d===10&&!flights.length,'VS '+JSON.stringify(hit));
  });
  document.getElementById('__out').textContent=lines.join('\n')+'\nJS-FEHLER: '+window.__err.join('\n');
},80));
