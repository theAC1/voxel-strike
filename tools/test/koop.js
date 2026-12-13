/* Koop (Issue #6): am Boden, Aufheben, Ping. Erst als Host mit zwei Gästen, dann werden die Host-Nachrichten als Gast eingespielt.
   Aufruf: tools/test/run.sh koop.js dump x 30000 */
window.isPointerLocked=()=>true;
window.addEventListener('load',()=>setTimeout(()=>{
  const o=document.getElementById('__out'),L=[];
  const log=(...a)=>L.push(a.join(' '));
  const step=(n,dt)=>{for(let i=0;i<n;i++){time+=dt||.033;simUpdate(dt||.033);}};
  const wait=s=>step(Math.ceil(s/.033));
  const T=(name,fn)=>{try{const r=fn();log('OK  '+name+(r!==undefined?' -> '+r:''));}catch(e){log('ERR '+name+': '+e.message+' | '+String(e.stack).split('\n').slice(1,3).join(' < '));}};
  const ok=(c,msg)=>{if(!c)throw new Error('erwartet: '+msg);};
  let out=[];const fake={readyState:1,send:s=>out.push(JSON.parse(s)),close(){}};
  const kinds=l=>{const c={};for(const m of l){const k=m.t+(m.k?':'+m.k:'');c[k]=(c[k]||0)+1;}return Object.keys(c).sort().map(k=>k+'×'+c[k]).join(' ');};
  const evs=(k,from)=>out.slice(from||0).filter(m=>m.t==='e'&&m.k===k).map(m=>m.d);
  const req=(from,k,d)=>onNetMessage({t:'q',from,k,d});
  const gp=(id,x,y,z,fl,hp)=>onNetMessage({t:'p',from:id,d:[x,y,z,0,0,'rifle',fl||0,hp===undefined?100:hp,0,0,1]});
  const hud=()=>{render();updateHUD(.3);updateHUD(.3);};
  const pgs=by=>[...markers.keys()].filter(k=>k.startsWith('pg'+by+'_'));
  const findB=(b,nx,nz)=>{let best=null,bd=1e9;for(let i=0;i<blocks.length;i++)if(blocks[i]===b){const q=idxToXYZ(i),d=Math.hypot(q[0]-nx,q[2]-nz);if(d<bd){bd=d;best=q;}}return best;};
  const fell=()=>{P.hp=20;P.armor=0;CO.safeT=-9;damagePlayer(999,P.x+1,P.z);};
  const alive=()=>{P.dead=false;CO.down=false;P.downT=0;P.respawnT=0;P.hp=100;};
  /* jede Ping-Marke gleich nach dem Ereignis festhalten: einmal beim Host, einmal beim Gast */
  let pingLog=[];const hostPings=pingLog,guestPings=[];
  const ep=EV.ping;EV.ping=d=>{ep(d);const m=d&&markers.get('pg'+d.by+'_'+d.n);pingLog.push(m?[d.k,r2(m.x),r2(m.y),r2(m.z),m.text,m.col,r2(m.until-time)].join('|'):'-');};
  let hostMsgs=[],seed=0,hx=0,hy=0,hz=0;
  const cnt={downed:0,revived:0,died:0,respawn:0};for(const k in cnt)on(k,()=>cnt[k]++);

  /* ================= Host ================= */
  T('host starten, zwei gäste',()=>{
    SET.name='Host';startSolo();meshSome(5000,P.x,P.z);loadCb=null;enterPlay();NET.mode='host';NET.id=1;NET.ws=fake;seed=worldSeed;
    G.interT=1e6;hx=P.x;hy=P.y;hz=P.z;
    onNetMessage({t:'join',from:2,name:'Gast'});onNetMessage({t:'join',from:3,name:'Drei'});
    gp(2,hx+8,hy,hz);gp(3,hx-9,hy,hz+3);step(20);
    return 'spieler='+NET.players.size+' '+kinds(out);
  });
  T('host geht zu boden: gegner ignorieren ihn, restzeit sichtbar',()=>{
    for(let i=0;i<3;i++){const e=makeEnemy('walker',hx+3+i,groundFeet((hx+3+i)|0,hz|0),hz+1,false,0);enemies.push(e);}
    step(10);ok(enemies.some(e=>e.tgt===1),'Gegner zielen vorher auf den Host');
    const shots=G.stats.shots,n=out.length;
    fell();
    ok(P.dead&&CO.down&&!G.over&&state==='playing','am Boden statt tot/Rundenende');
    ok(playerFlags()===(FLAG.DEAD|FLAG.DOWN),'Flags DEAD|DOWN, sind '+playerFlags());
    const x0=P.x,z0=P.z;keys.KeyW=true;firing=true;fireEdge=true;step(60);keys.KeyW=false;firing=false;
    ok(Math.hypot(P.x-x0,P.z-z0)<.01&&G.stats.shots===shots,'kein Laufen, kein Schiessen');
    ok(enemies.length&&enemies.every(e=>e.tgt!==1),'kein Gegner zielt auf den Gefallenen: '+enemies.map(e=>e.tgt));
    ok(P.hp===0&&Math.abs(P.downT-(25-60*.033))<.05,'Frist läuft: '+P.downT);
    const s=out.slice(n).filter(m=>m.t==='s').pop();
    ok(s&&s.p[0][7]===6&&s.g[6].dn&&s.g[6].dn[0]===1&&Math.abs(s.g[6].dn[1]-P.downT)<.3,'Schnappschuss trägt Flag und Restzeit: '+JSON.stringify(s&&s.g[6]));
    hud();
    ok(/Am Boden · noch 2[34] s/.test(UI.prompt.textContent)&&!CO.bar.classList.contains('hidden'),'Hinweis mit Restzeit: '+UI.prompt.textContent);
    MOUSEDOWN[1]({});
    ok(evs('ping',n).some(d=>d.by===1&&d.k==='h'),'am Boden ruft der erste Ping Hilfe');
    return 'downT='+P.downT.toFixed(2)+' flags='+playerFlags()+' ziele='+enemies.map(e=>e.tgt).join(',')+' | '+UI.prompt.textContent;
  });
  T('aufheben: host prüft abstand, zustand und dauer',()=>{
    enemies=[];const r=[];let n=out.length;
    req(2,'revive',{id:1,p:0});r.push('weit weg:'+evs('revive',n).length);
    gp(2,hx+1.5,hy,hz,FLAG.DEAD);req(2,'revive',{id:1,p:0});r.push('helfer tot:'+evs('revive',n).length);
    gp(2,hx+1.5,hy,hz,FLAG.DEAD|FLAG.DOWN);req(2,'revive',{id:1,p:0});r.push('helfer am boden:'+evs('revive',n).length);
    req(2,'revive',{id:3,p:0});r.push('ziel steht:'+evs('revive',n).length);
    ok(evs('revive',n).length===0,'keine Freigabe: '+r);
    gp(2,hx+1.5,hy,hz,0);step(2);n=out.length;
    req(2,'revive',{id:1,p:0});
    ok(evs('revive',n).length===1&&evs('revive',n)[0].p===0&&evs('revive',n)[0].by===2,'Beginn gemeldet');
    const d0=P.downT;step(30);hud();
    ok(P.downT===d0,'Frist ruht beim Aufheben: '+d0+' -> '+P.downT);
    ok(/Gast hebt dich auf/.test(UI.prompt.textContent),'Gefallener sieht den Helfer: '+UI.prompt.textContent);
    req(2,'revive',{id:1,p:1});
    ok(CO.down&&!evs('revive',n).some(d=>d.p===1),'nach 1 s gibt es kein Aufstehen');
    ok(evs('msg',n).some(d=>d.to===2)&&evs('revive',n).some(d=>d.p===2),'Helfer erfährt die Absage');
    r.push('zu früh: abgelehnt');
    step(15);n=out.length;req(2,'revive',{id:1,p:0});step(30);req(2,'revive',{id:1,p:2});
    ok(evs('revive',n).map(d=>d.p).join()==='0,2'&&CO.down,'Abbruch gemeldet');
    step(3);const d1=P.downT;step(30);ok(P.downT<d1-.9,'nach dem Abbruch läuft die Frist weiter');
    r.push('abbruch: gemeldet');
    return r.join(' · ');
  });
  T('aufheben dauert 3 s, gibt 40 % leben und 2 s schutz',()=>{
    alive();const c0=JSON.stringify(cnt);fell();gp(3,hx-1.5,hy,hz,0);step(15);const n=out.length;
    req(2,'revive',{id:1,p:0});req(3,'revive',{id:1,p:0});
    step(60);req(2,'revive',{id:1,p:1});ok(CO.down&&P.dead,'nach 2 s liegt der Spieler noch');
    step(15);req(2,'revive',{id:1,p:0});req(3,'revive',{id:1,p:0});
    step(91);req(2,'revive',{id:1,p:1});req(3,'revive',{id:1,p:1});
    const fin=evs('revive',n).filter(d=>d.p===1);
    ok(fin.length===1&&fin[0].id===1&&fin[0].by===2,'genau ein Aufstehen, sind '+JSON.stringify(fin));
    ok(!P.dead&&!CO.down&&playerFlags()===0,'Spieler steht');
    ok(P.hp===Math.round(maxHp()*.4),'40 % Leben, sind '+P.hp+'/'+maxHp());
    const hp=P.hp;damagePlayer(30,P.x+1,P.z);ok(P.hp===hp,'unverwundbar direkt danach');
    step(58);damagePlayer(30,P.x+1,P.z);ok(P.hp===hp,'unverwundbar nach 1,9 s');
    step(4);damagePlayer(30,P.x+1,P.z);ok(P.hp<hp,'nach 2 s wieder verwundbar');
    ok(cnt.died===0&&cnt.respawn===0&&cnt.downed===2&&cnt.revived===1,'Haken: downed/revived, aber weder died noch respawn: '+c0+' -> '+JSON.stringify(cnt));
    return 'hp='+hp+'/'+maxHp()+' danach='+Math.round(P.hp)+' aufstehen='+fin.length+' haken='+JSON.stringify(cnt);
  });
  T('host hebt gast auf: loslassen und treffer brechen ab, 30 erfahrung',()=>{
    alive();PR.lvl=1;PR.xp=0;gp(3,hx-9,hy,hz+3,0);gp(2,hx+1.5,hy,hz,6,0);step(12);hud();hud();
    const m=markers.get('dn2');
    ok(m&&/^Gast · 2[45] s$/.test(m.text)&&m.edge&&m.map!==false&&m.el&&m.el.classList.contains('down'),'Marke über dem Gefallenen: '+(m&&m.text));
    ok(/E halten {2}Gast aufheben/.test(UI.prompt.textContent),'Hinweis: '+UI.prompt.textContent);
    const r=[];let n=out.length;
    keys.KeyE=true;interact();ok(CO.rev&&CO.rev.id===2,'Aufheben beginnt');
    step(45);hud();ok(/Hebe Gast auf/.test(UI.prompt.textContent)&&CO.bar.classList.contains('up'),'Fortschritt sichtbar');
    keys.KeyE=false;onKeyUp({code:'KeyE'});step(60);
    ok(!CO.rev&&evs('revive',n).map(d=>d.p).join()==='0,2','Loslassen bricht ab: '+evs('revive',n).map(d=>d.p));
    r.push('loslassen: abbruch nach '+(45*.033).toFixed(1)+' s');
    n=out.length;keys.KeyE=true;interact();step(30);damagePlayer(4,P.x+1,P.z);step(2);
    ok(!CO.rev&&evs('revive',n).map(d=>d.p).join()==='0,2','Treffer bricht ab');r.push('treffer: abbruch');
    step(15);n=out.length;interact();step(30);gp(2,hx+6,hy,hz,6,0);step(20);
    ok(!CO.rev,'zu weit weg bricht ab');r.push('entfernt: abbruch');
    gp(2,hx+1.5,hy,hz,6,0);step(20);P.hp=100;n=out.length;
    interact();step(90);ok(CO.rev&&!evs('revive',n).some(d=>d.p===1),'nach 2,97 s noch nicht fertig');
    step(2);
    const fin=evs('revive',n).filter(d=>d.p===1);
    ok(fin.length===1&&fin[0].id===2&&fin[0].by===1,'Aufstehen gemeldet: '+JSON.stringify(evs('revive',n)));
    ok(PR.xp===30,'30 Erfahrung, sind '+PR.xp);
    keys.KeyE=false;gp(2,hx+1.5,hy,hz,0,40);step(3);hud();
    ok(!markers.has('dn2'),'Marke weg');
    return r.join(' · ')+' · fertig nach 3 s · xp='+PR.xp;
  });
  T('frist läuft ab: bisheriger wiedereinstieg',()=>{
    alive();enemies=[];gp(2,hx+8,hy,hz,0);gp(3,hx-9,hy,hz+3,0);step(10);const n=out.length;
    fell();ok(cnt.died===0,'beim Fallen noch kein died');step(756);ok(CO.down&&P.downT>0,'nach 24,9 s noch am Boden: '+P.downT);
    step(4);
    ok(P.dead&&!CO.down&&playerFlags()===FLAG.DEAD&&!G.over,'tot, nicht mehr am Boden');
    ok(P.respawnT>11.8&&P.respawnT<=12,'Wiedereinstieg in 12 s: '+P.respawnT);
    hud();const pr=UI.prompt.textContent,bn=UI.bannerMain.textContent;
    ok(/Wiedereinstieg in 12 s/.test(pr),'Hinweis: '+pr);
    step(366);ok(!P.dead&&P.hp===Math.round(maxHp()*.7),'wieder im Spiel mit 70 %');
    ok(!evs('over',n).length,'Runde läuft weiter');
    ok(cnt.died===1&&cnt.respawn===1,'died und respawn je einmal: '+JSON.stringify(cnt));
    P.x=hx;P.y=hy;P.z=hz;P.vx=P.vy=P.vz=0;step(3);
    return bn+' | '+pr+' | danach hp='+P.hp+' haken='+JSON.stringify(cnt);
  });
  T('hardcore (respawn never): nach der frist ausgeschieden',()=>{
    alive();G.mode='hardcore';fell();ok(CO.down,'auch hier zuerst am Boden');step(762);
    const r='respawnT='+P.respawnT+' banner='+UI.bannerMain.textContent;
    ok(P.dead&&!CO.down&&P.respawnT===Infinity&&!G.over,'ausgeschieden: '+r);
    G.mode='waves';alive();return r;
  });

  /* ---------- Ping am Host ---------- */
  T('ping: punkt, dauer 8 s',()=>{
    alive();gp(2,hx+3,hy,hz,0);gp(3,hx-9,hy,hz+3,0);wait(3.1);const n=out.length;
    req(2,'ping',{k:'p',x:hx+10.123,y:hy+1,z:hz+4});
    const d=evs('ping',n)[0],m=markers.get('pg2_'+(d?d.n:9));
    ok(d&&d.by===2&&d.k==='p'&&d.x===r2(hx+10.123),'Ereignis: '+JSON.stringify(d));
    ok(m&&m.text==='Hierhin'&&m.col==='#ffffff'&&m.edge&&m.map!==false&&Math.abs(m.until-time-8)<.01,'Marke weiss, 8 s');
    hud();ok(m.el&&m.el.classList.contains('pg')&&/\d+ m/.test(m.el.children[2].textContent),'mit Entfernung: '+(m.el&&m.el.textContent));
    wait(7.8);hud();ok(pgs(2).length===1,'nach 7,8 s noch da');
    wait(.3);hud();ok(pgs(2).length===0,'nach 8,1 s weg');
    return JSON.stringify(d)+' -> «'+m.text+'» '+m.col;
  });
  T('ping: gegner rot mit typnamen, wandert mit, 5 s oder tod',()=>{
    const mk=()=>{const e=makeEnemy('brute',hx+7,groundFeet((hx+7)|0,(hz+5)|0),hz+5,false,0);e.dmg=0;enemies.push(e);return e;};
    let e=mk();step(8);let n=out.length;
    req(2,'ping',{k:'e',id:e.id});
    let d=evs('ping',n)[0],m=markers.get('pg2_'+d.n);
    ok(m&&m.text==='Brocken'&&m.col==='#ff4a3d'&&m.ent===e&&Math.abs(m.until-time-5)<.01,'rot, Brocken, 5 s: '+(m&&m.text));
    const x0=m.x;step(40);hud();ok(m.x===e.x&&m.x!==x0,'Marke folgt dem Gegner');
    e.dead=true;hud();ok(pgs(2).length===0,'weg, sobald der Gegner stirbt');
    wait(3.1);e=mk();step(8);n=out.length;req(2,'ping',{k:'e',id:e.id});
    wait(4.8);hud();ok(pgs(2).length===1,'nach 4,8 s noch da');wait(.3);hud();ok(pgs(2).length===0,'nach 5,1 s weg');
    enemies=[];return JSON.stringify(d);
  });
  T('ping: beute in der farbe der seltenheit, bis sie aufgenommen ist',()=>{
    wait(3.1);const r=[];
    spawnLoot([{k:'weapon',w:{id:'sniper',rar:3,affix:null,lvl:0},vx:0,vz:0},{k:'ammo',vx:0,vz:0}],hx+6,hy+1,hz-6);step(40);
    const lw=loot.find(l=>l.k==='weapon'&&l.w.id==='sniper'&&l.w.rar===3),la=loot.filter(l=>l.k==='ammo').pop();let n=out.length;
    req(2,'ping',{k:'l',id:lw.id});req(2,'ping',{k:'l',id:la.id});
    const ds=evs('ping',n),m1=markers.get('pg2_'+ds[0].n),m2=markers.get('pg2_'+ds[1].n);
    ok(m1.text==='Präzisionsgewehr (Legendär)'&&m1.col===RARITY[3].css&&Math.abs(m1.until-time-10)<.01,'legendär: '+m1.text+' '+m1.col);
    ok(m2.text==='Munition'&&m2.col===RARITY[0].css,'gewöhnlich: '+m2.text+' '+m2.col);
    r.push(m1.text+' '+m1.col,m2.text+' '+m2.col);
    req(2,'pick',{id:lw.id});hud();
    ok(!markers.has('pg2_'+ds[0].n)&&markers.has('pg2_'+ds[1].n),'aufgenommene Beute verliert die Marke');
    wait(10.1);hud();ok(pgs(2).length===0,'nach 10 s weg');
    return r.join(' · ');
  });
  T('ping: kiste, schrein, automat gelb mit namen, 10 s',()=>{
    const r=[];
    for(const [b,name] of [[B.SHRINE,'Schrein'],[B.VENDOR,'Automat'],[B.CRATE,'Kiste']]){
      const q=findB(b,hx,hz);ok(q,'Block '+name+' in der Welt');
      wait(3.1);gp(2,q[0]+2,q[1],q[2]+2,0);const n=out.length;
      req(2,'ping',{k:'b',x:q[0],y:q[1],z:q[2]});
      const d=evs('ping',n)[0],m=d&&markers.get('pg2_'+d.n);
      ok(m&&m.text===name&&m.col==='#ffd23f'&&Math.abs(m.until-time-10)<.01&&m.x===q[0]+.5,name+' gelb, 10 s: '+JSON.stringify(d));
      r.push(name+'@'+q);
      if(b===B.CRATE){req(2,'open',{x:q[0],y:q[1],z:q[2]});hud();ok(!markers.has('pg2_'+d.n),'geöffnete Kiste verliert die Marke');}
    }
    const n=out.length;wait(3.1);gp(2,5,hy,5,0);req(2,'ping',{k:'p',x:250,y:hy,z:250});
    ok(!evs('ping',n).length,'Ziel ausser Reichweite wird abgelehnt');
    return r.join(' · ');
  });
  T('ping hämmern: höchstens 2 in 3 s',()=>{
    gp(2,hx+3,hy,hz,0);wait(3.1);const n=out.length,ts=[];let seen=0;
    for(let i=0;i<273;i++){
      req(2,'ping',{k:'p',x:hx+5+i*.01,y:hy,z:hz});
      const c=evs('ping',n).length;if(c>seen){seen=c;ts.push(time);}
      step(1);
    }
    let worst=0;for(const t of ts)worst=Math.max(worst,ts.filter(q=>q<=t&&q>t-3).length);
    ok(worst<=2&&ts.length<=6&&ts.length>=5,'höchstens 2 je 3 s: '+ts.length+' in 9 s, dichtestes Fenster '+worst);
    return '273 Wünsche in 9 s -> '+ts.length+' Pings, dichtestes 3-s-Fenster: '+worst+', Marken des Spielers: '+pgs(2).length;
  });
  T('ping: höchstens 3 marken je spieler, die älteste verschwindet',()=>{
    wait(3.1);const xs=[];
    for(let i=0;i<5;i++){req(2,'ping',{k:'p',x:hx+4+i,y:hy,z:hz+2});xs.push(r2(hx+4+i));wait(1.6);}
    const have=pgs(2).map(k=>markers.get(k).x).sort((a,b)=>a-b);
    ok(have.join()===xs.slice(2).join(),'die drei jüngsten bleiben: '+have+' von '+xs);
    return have.length+' Marken: '+have.join(' ');
  });
  T('ping doppelt = hilfe am eigenen standort',()=>{
    wait(8.1);hud();alive();const n=out.length;
    yaw=.3;pitch=-.4;step(1);
    MOUSEDOWN[1]({});step(4);MOUSEDOWN[1]({});
    const ds=evs('ping',n);
    ok(ds.length===2&&ds[1].k==='h'&&ds[0].n===ds[1].n&&ds[0].k!=='h','erst Ziel, dann Hilfe auf demselben Platz: '+JSON.stringify(ds));
    const m=markers.get('pg1_'+ds[1].n);
    ok(pgs(1).length===1&&m.text==='Hilfe! – Host'&&Math.hypot(m.x-P.x,m.z-P.z)<.05,'eine Marke am eigenen Standort: '+m.text);
    MOUSEDOWN[1]({});MOUSEDOWN[1]({});ok(evs('ping',n).length===2,'dritter Tastendruck ist gesperrt');
    hud();ok(m.el.classList.contains('hlp'),'Hilfe-Marke hervorgehoben');
    wait(3.1);const n2=out.length;req(3,'ping',{k:'p',x:hx-8,y:hy,z:hz});step(3);req(3,'ping',{k:'h',re:1});
    const d3=evs('ping',n2);ok(d3.length===2&&d3[0].n===d3[1].n&&Math.abs(d3[1].x-r2(hx-9))<.01,'Gast: Hilfe liegt auf seinem Standort beim Host');
    return JSON.stringify(ds[1])+' «'+m.text+'»';
  });
  T('kaputte wünsche am host',()=>{
    wait(3.1);gp(2,hx+3,hy,hz,0);gp(3,hx-9,hy,hz+3,0);step(3);const n=out.length,r=[];
    const junkP=[null,5,'x',[],{},{k:null},{k:'e'},{k:'e',id:'1'},{k:'e',id:{}},{k:'e',id:-1},{k:'l',id:NaN},{k:'l',id:1e99},{k:'b'},{k:'b',x:1.5,y:2,z:3},
      {k:'b',x:1e9,y:5,z:1e9},{k:'b',x:-1,y:-1,z:-1},{k:'b',x:'1',y:'2',z:'3'},{k:'p'},{k:'p',x:'a',y:1,z:1},{k:'p',x:Infinity,y:0,z:0},{k:'p',x:NaN,y:NaN,z:NaN},
      {k:'p',x:[1],y:{},z:null},{k:'p',x:1e308,y:1e308,z:1e308},{k:'p',x:-1e308,y:-1e308,z:-1e308},{k:'zz'},{k:'__proto__'},{k:'constructor'},{k:'toString',id:1},{k:['p']},{k:{}},{k:'h',re:{}},{re:1}];
    const junkR=[null,7,'x',[1,2],{},{id:'1',p:0},{id:1.5,p:0},{id:2,p:0},{id:1,p:7},{id:1,p:'1'},{id:99,p:0},{id:99,p:1},{id:1,p:1},{id:3,p:1},{id:3,p:0},{id:NaN,p:0},
      {id:{},p:[]},{id:1,p:2},{id:-1,p:2},{id:1e99,p:1},{id:1,p:null},{p:0},{id:'__proto__',p:0}];
    for(const d of junkR)try{req(2,'revive',d);}catch(er){r.push('WURF revive '+JSON.stringify(d)+': '+er.message);}
    for(const d of junkP)try{req(2,'ping',d);if(d&&d.k!=='h')step(100);}catch(er){r.push('WURF ping '+JSON.stringify(d)+': '+er.message);}
    for(const [f,k] of [[77,'ping'],[77,'revive'],['2','ping'],[null,'revive'],[2,{}],[2,null]])try{onNetMessage({t:'q',from:f,k,d:{k:'h',id:1,p:0}});}catch(er){r.push('WURF fremd '+f+': '+er.message);}
    step(5);hud();
    ok(!r.length,r.join(' ; '));
    const pe=evs('ping',n),re=evs('revive',n);
    ok(!re.length,'kein Aufheben aus Unsinn: '+JSON.stringify(re));
    ok(pe.every(d=>d.k==='h'||(d.k==='p'&&Number.isFinite(d.x+d.y+d.z)&&d.x>=0&&d.x<=WX&&d.z>=0&&d.z<=WZ)),'nur gültige Pings: '+JSON.stringify(pe));
    return (junkP.length+junkR.length+6)+' Wünsche, keine Ausnahme · Pings daraus: '+pe.map(d=>d.k).join('')+' · revive: '+re.length;
  });
  T('alle am boden: bei respawn always läuft die runde weiter, sonst endet sie sofort',()=>{
    alive();enemies=[];gp(2,hx+3,hy,hz,6,0);gp(3,hx-9,hy,hz+3,6,0);step(5);const n=out.length;
    ok(!G.over,'Host steht noch: Runde läuft');
    G.mode='core';fell();step(30);
    ok(CO.down&&!G.over&&!evs('over',n).length,'always: kein Rundenende');
    G.mode='waves';step(1);
    ok(G.over&&state==='over'&&evs('over',n).length===1,'sonst: Rundenende im selben Schritt');
    return 'always: weiter · waves: over='+G.over+' nach '+(25-P.downT).toFixed(2)+' s am Boden';
  });

  /* ================= Gast ================= */
  T('umschalten auf gast',()=>{
    hostMsgs=out.filter(m=>!m.to||m.to===2);out=[];pingLog=guestPings;SET.name='Gast';
    NET.players.clear();NET.names.clear();NET.mode='client';NET.id=2;NET.ready=false;enemies=[];loot=[];
    onNetMessage(hostMsgs.find(m=>m.t==='init'));meshSome(5000,P.x,P.z);
    if(loadCb){const cb=loadCb;loadCb=null;cb();}
    ok(state==='playing'&&NET.ready&&worldSeed===seed&&!G.over&&!CO.down,'Gast spielt');
    return 'state='+state+' '+kinds(hostMsgs);
  });
  T('host-nachrichten einspielen: pings bei allen an derselben stelle',()=>{
    let n=0;P.hp=1e6;PR.lvl=1;PR.xp=0;
    for(const m of hostMsgs){
      if(m.t==='init'||(m.t==='e'&&m.k==='over'))continue;
      onNetMessage(m);
      if(++n%6===0){P.hp=1e6;step(1);if(n%90===0)hud();}
    }
    hud();
    ok(guestPings.length===hostPings.length&&hostPings.length>20,'gleich viele Pings: '+guestPings.length+'/'+hostPings.length);
    const diff=hostPings.map((h,i)=>h===guestPings[i]?'':i+': host '+h+' / gast '+guestPings[i]).filter(Boolean);
    ok(!diff.length,'Ort, Art, Farbe und Dauer gleich: '+diff.slice(0,3).join(' ; '));
    ok(!hostPings.includes('-'),'jeder Ping hat eine Marke');
    const byKind={};for(const h of hostPings){const k=h[0];byKind[k]=(byKind[k]||0)+1;}
    ok(PR.xp===30,'Gast war einmal Helfer: 30 Erfahrung, sind '+PR.xp);
    return n+' Nachrichten · '+hostPings.length+' Pings gleich ('+Object.keys(byKind).map(k=>k+'×'+byKind[k]).join(' ')+') · xp='+PR.xp;
  });
  const snap=(fl1,dn,dx)=>onNetMessage({t:'s',p:[[1,r2(P.x+(dx||1.5)),r2(P.y),r2(P.z),0,0,'rifle',fl1,fl1?0:100,0,0,1],[2,0,0,0,0,0,'pistol',0,0,0,0,1]],e:[],g:[G.wave,0,0,30,.1,0,dn?{dn}:{}]});
  T('gast am boden: flag geht an den host, aufheben per ereignis',()=>{
    alive();P.hp=100;snap(0);step(10);out=[];
    fell();ok(CO.down&&P.dead&&!G.over,'am Boden');step(4);
    const p=out.filter(m=>m.t==='p').pop();
    ok(p&&p.d[6]===6&&p.d[7]===0,'Zustand an den Host: '+JSON.stringify(p&&p.d));
    onNetMessage({t:'e',k:'revive',d:{id:2,by:1,p:0}});const d0=P.downT;step(30);hud();
    ok(P.downT===d0&&/hebt dich auf/.test(UI.prompt.textContent),'Frist ruht: '+UI.prompt.textContent);
    onNetMessage({t:'e',k:'revive',d:{id:2,by:1,p:2}});step(30);ok(P.downT<d0-.9,'nach Abbruch läuft sie weiter');
    onNetMessage({t:'e',k:'revive',d:{id:2,by:1,p:1}});
    ok(!P.dead&&!CO.down&&P.hp===Math.round(maxHp()*.4),'steht mit 40 %');
    step(4);ok(out.filter(m=>m.t==='p').pop().d[6]===0,'Flag wieder frei');
    return 'hp='+P.hp+' banner='+UI.bannerMain.textContent+' / '+UI.bannerSub.textContent;
  });
  T('gast: frist läuft ab, wiedereinstieg beim mitspieler',()=>{
    alive();fell();step(760);
    ok(P.dead&&!CO.down&&P.respawnT>11.7&&P.respawnT<=12,'Wiedereinstieg zählt: '+P.respawnT);
    step(366);ok(!P.dead,'wieder da');
    return 'hp='+P.hp;
  });
  T('gast hebt host auf: marke mit restzeit, wunsch nach 3 s',()=>{
    alive();yaw=-Math.PI/2;pitch=0;snap(6,[1,17.3]);step(20);hud();hud();              /* Blick zum Mitspieler, damit sein Namensschild im Bild ist */
    const m=markers.get('dn1'),tag=UI.nameTags.textContent;
    ok(/Host \(am Boden\)/.test(tag),'Namensschild: '+tag);
    ok(m&&m.text==='Host · 18 s'&&m.el.classList.contains('down'),'Marke: '+(m&&m.text));
    ok(/E halten {2}Host aufheben/.test(UI.prompt.textContent),'Hinweis: '+UI.prompt.textContent);
    snap(6,[1,6.2]);hud();ok(m.text==='Host · 7 s'&&m.el.classList.contains('late'),'unter 8 s blinkt sie: '+m.text);
    out=[];keys.KeyE=true;interact();step(40);onKeyUp({code:'KeyE'});keys.KeyE=false;step(2);
    ok(out.filter(q=>q.t==='q').map(q=>q.k+q.d.p).join()==='revive0,revive2','Loslassen: '+kinds(out));
    out=[];keys.KeyE=true;interact();step(90);ok(!out.some(q=>q.t==='q'&&q.d.p===1),'vor 3 s kein Wunsch');step(2);keys.KeyE=false;
    const q=out.filter(x=>x.t==='q');
    ok(q.length===2&&q[1].k==='revive'&&q[1].d.id===1&&q[1].d.p===1,'Wunsch nach 3 s: '+JSON.stringify(q));
    onNetMessage({t:'e',k:'revive',d:{id:1,by:2,p:0}});hud();ok(m.text==='Host · wird aufgehoben','Marke zeigt das Aufheben: '+m.text);
    snap(FLAG.DEAD);hud();
    ok(!markers.has('dn1')&&/Host \(ausgefallen\)/.test(UI.nameTags.textContent),'nach der Frist: '+UI.nameTags.textContent);
    return 'schild vorher «'+tag+'», danach «'+UI.nameTags.textContent+'»';
  });
  T('gast pingt: ziel aus dem blickstrahl, eigene sperre',()=>{
    alive();snap(0,null,6);wait(3.2);const r=[];
    /* at(p) legt ein Ziel auf den Blickstrahl, vor die erste Wand */
    const aim=(yw,pt,at)=>{
      yaw=yw;pitch=pt;step(1);
      if(at){const h=rayVoxel(eyeX,eyeY,eyeZ,viewDir[0],viewDir[1],viewDir[2],50),t=Math.min(h?h.t*.6:4,4);at([eyeX+viewDir[0]*t,eyeY+viewDir[1]*t,eyeZ+viewDir[2]*t]);}
      out=[];MOUSEDOWN[1]({});const q=out.filter(x=>x.t==='q'&&x.k==='ping').pop();enemies=[];loot=[];wait(3.2);return q&&q.d;
    };
    let d=aim(0,-.5);ok(d&&d.k==='p'&&Math.hypot(d.x-P.x,d.z-P.z)<40,'Boden: '+JSON.stringify(d));r.push('boden '+JSON.stringify(d));
    d=aim(0,1.5);ok(d&&d.k==='p'&&Number.isFinite(d.x+d.y+d.z),'Himmel: '+JSON.stringify(d));r.push('himmel '+JSON.stringify(d));
    d=aim(.4,-.2,p=>enemies.push({id:901,type:'walker',v:0,sz:1,x:p[0],y:p[1]-.9,z:p[2],tx:p[0],ty:p[1]-.9,tz:p[2],hw:.3,hh:1.9,phase:0,flash:0,elite:false,dead:false,hp:100,maxHp:100,atk:0,fuse:0,yaw:0,burnT:0,slowT:0}));
    ok(d&&d.k==='e'&&d.id===901,'Gegner: '+JSON.stringify(d));r.push('gegner '+JSON.stringify(d));
    d=aim(.4,-.2,p=>loot.push({id:777,k:'health',x:p[0],y:p[1]-.5,z:p[2],vx:0,vy:0,vz:0,age:5,rest:true,req:9}));
    ok(d&&d.k==='l'&&d.id===777,'Beute: '+JSON.stringify(d));r.push('beute '+JSON.stringify(d));
    out=[];for(let i=0;i<20;i++){MOUSEDOWN[1]({});step(3);}
    const sent=out.filter(x=>x.t==='q'&&x.k==='ping');
    ok(sent.length===2&&sent[1].d.k==='h','hämmern schickt 2 Wünsche in 2 s: '+sent.length);
    return r.join(' · ')+' · hämmern: '+sent.length+' Wünsche';
  });
  T('kaputte ereignisse und schnappschüsse beim gast',()=>{
    const r=[],n0=markers.size;
    const junkE=[null,7,'x',[],{},{by:1,n:0,k:'p'},{by:1,n:5,k:'p',x:1,y:1,z:1},{by:1,n:-1,k:'p',x:1,y:1,z:1},{by:1,n:1.5,k:'p',x:1,y:1,z:1},{by:1,n:'0',k:'p',x:1,y:1,z:1},
      {by:'x',n:0,k:'h',x:1,y:1,z:1},{by:{},n:0,k:'e',id:{},x:1,y:2,z:3},{n:0,k:'l',id:null,x:1,y:2,z:3},{by:1,n:0,k:'b',x:1e9,y:1e9,z:1e9},{by:1,n:0,k:'b',x:-5,y:-5,z:-5},
      {by:1,n:0,k:'toString',x:1,y:1,z:1},{by:1,n:0,k:'__proto__',x:1,y:1,z:1},{by:1,n:0,k:'p',x:'1',y:1,z:1},{by:1,n:0,k:'p',x:Infinity,y:1,z:1},{by:1,n:0,k:'p',x:1e308,y:-1e308,z:1e308},
      {by:1,n:0,k:['p'],x:1,y:1,z:1},{by:1,n:2,k:'e',id:'901',x:NaN,y:1,z:1}];
    const junkR=[null,3,[],{},{id:2,p:1},{id:'a',by:{},p:1},{id:2,by:1,p:9},{id:2,by:1},{id:1,by:1,p:0},{id:1e99,by:-1,p:2},{id:null,by:null,p:null},{id:[2],by:[1],p:[1]}];
    const junkS=[{dn:'x'},{dn:[1]},{dn:[{},{}]},{dn:[1,'a',2,NaN,3,Infinity]},{dn:new Array(500).fill(9)},{dn:{length:4}},{dn:null},[],'x',7];
    for(const d of junkE)try{onNetMessage({t:'e',k:'ping',d});}catch(er){r.push('WURF ping '+JSON.stringify(d)+': '+er.message);}
    for(const d of junkR)try{onNetMessage({t:'e',k:'revive',d});}catch(er){r.push('WURF revive '+JSON.stringify(d)+': '+er.message);}
    for(const x of junkS)try{onNetMessage({t:'s',p:[[1,P.x+2,P.y,P.z,0,0,'rifle',6,0,0,0,1]],e:[],g:[1,0,0,30,.1,0,x]});step(1);hud();}catch(er){r.push('WURF snap '+JSON.stringify(x).slice(0,40)+': '+er.message);}
    step(5);hud();
    ok(!r.length,r.join(' ; '));
    ok(!P.dead&&!CO.down,'Gast steht unverändert');
    const bad=[...markers.values()].filter(m=>!Number.isFinite(m.x+m.y+m.z));
    ok(!bad.length,'keine Marke mit kaputtem Ort');
    return (junkE.length+junkR.length+junkS.length)+' Nachrichten, keine Ausnahme · Marken '+n0+' -> '+markers.size;
  });

  /* ================= Einzelspieler ================= */
  T('einzelspieler bleibt, wie er ist',()=>{
    NET.ws=null;NET.players.clear();NET.names.clear();
    startSolo();meshSome(5000,P.x,P.z);loadCb=null;enterPlay();G.interT=1e6;pitch=1.5;step(5);out=[];
    ok(NET.mode==='solo'&&markers.size===0,'frischer Lauf ohne Marken');
    MOUSEDOWN[1]({});MOUSEDOWN[1]({});handleReq('ping',{k:'h'},1);handleEv('ping',{by:1,n:0,k:'p',x:P.x,y:P.y,z:P.z});
    keys.KeyE=true;interact();keys.KeyE=false;hud();
    ok(markers.size===0&&!CO.rev&&CO.bar.classList.contains('hidden'),'kein Ping, kein Aufheben');
    fell();
    ok(P.dead&&!CO.down&&G.over&&state==='over'&&playerFlags()===FLAG.DEAD,'Tod beendet die Runde wie bisher');
    return 'state='+state+' down='+CO.down+' marken='+markers.size;
  });
  o.textContent=L.join('\n')+'\nJS-FEHLER:\n'+__err.join('\n');
},800));
