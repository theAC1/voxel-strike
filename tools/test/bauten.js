'use strict';
/* Bauten mit Innenleben (js/53-architecture.js): Türen, Lichtschalter, Freihalteplätze, Spielstand. Aufruf: tools/test/run.sh bauten.js */
window.isPointerLocked=()=>true;
window.addEventListener('load',()=>setTimeout(()=>{
  const lines=[];
  const T=(name,f)=>{try{f();lines.push('OK  '+name);}catch(e){lines.push('ERR '+name+' '+e.message);}};
  const ok=(v,m)=>{if(!v)throw Error(m);};
  const start=(seed,save)=>{beginRun(seed,save,'expedition');loadCb=null;enterPlay();};
  start(816312);
  enemies=[];
  const kinds=k=>ARCH.sites.filter(s=>s.k===k).length;
  T('Verzeichnis gefüllt',()=>{
    ok(WX===EXP_SIZE,'keine Expeditionswelt');
    ok(kinds('camp')===1,'Lager');
    ok(ARCH.doors.length>0&&ARCH.switches.length>0,'keine Türen/Schalter');
    lines.push('    Bunker '+kinds('bunker')+' · Hütten '+kinds('hut')+' · Türme '+kinds('tower')+' · Türen '+ARCH.doors.length+' · Schalter '+ARCH.switches.length);
    ok(ARCH.doors.every(d=>{const c=d.w[0];return isDoorBlock(getB(c[0],c[1],c[2]))&&isDoorBlock(getB(c[0],c[1]+1,c[2]));}),'Tür nicht geschlossen');
    ok(ARCH.switches.every(s=>getB(s.x,s.y,s.z)===B.SWITCH_ON&&s.l.every(l=>getB(l[0],l[1],l[2])===B.LAMP)),'Licht aus');
  });
  T('Freihalteplätze und alte Spiellogik',()=>{
    for(const s of ARCH.sites){
      if(s.res)for(let h=0;h<3;h++)ok(!ARCH.placed.has(bIdx(s.res[0],s.res[1]+h,s.res[2])),s.k+' belegt Fundplatz');
      if(s.k==='bunker'){const {x0,z0,y}=s;ok(getB(x0+1,y,z0+2)===B.VENDOR&&getB(x0+1,y,z0+5)===B.CRATE&&getB(x0+7,y,z0+5)===B.CRATE,'Bunker Automat/Kisten');
        for(let h=0;h<3;h++){const t=getB(x0+6,y+h,z0+4);ok(t===B.AIR||!ARCH.placed.has(bIdx(x0+6,y+h,z0+4)),'Bunker Fundplatz');}}
      if(s.k==='tower'){const {x0,z0,y}=s;ok(getB(x0+3,y-1,z0+3)===B.PAD,'Sprungfeld');ok(getB(x0+1,y+7,z0+1)===B.CRATE,'Turmkiste');
        for(let k=0;k<6;k++)for(let a=2;a<=4;a++)for(let b=2;b<=4;b++)ok(getB(x0+a,y+k,z0+b)===B.AIR,'Schacht zum Sprungfeld verbaut');}
      if(s.k==='hut'){const {x0,z0,y}=s;ok(getB(x0+1,y+3,z0+3)===B.CRATE,'Hüttenkiste');}
    }
    const c=EXP.camp;ok(getB(Math.floor(c.x),c.y,Math.floor(c.z))===B.VENDOR,'Lager-Automat');
  });
  const di=ARCH.doors.findIndex(d=>d.t==='steel'),D=ARCH.doors[di>=0?di:0],w=D.w[0];
  const stand=(x,y,z)=>{Object.assign(P,{x,y,z,dead:false,vx:0,vy:0,vz:0});};
  T('Tür öffnen und schliessen (Host)',()=>{
    stand(w[0]+.5,w[1],w[2]-1.5);
    request('arch',{k:'d',i:ARCH.doors.indexOf(D)});
    ok(D.w.every(c=>getB(c[0],c[1],c[2])===B.AIR&&getB(c[0],c[1]+1,c[2])===B.AIR),'Durchgang nicht frei');
    ok(D.lf.every(f=>!f||isDoorBlock(getB(f[0],f[1],f[2]))),'Türblatt fehlt an der Wand');
    ok(edits.has(bIdx(w[0],w[1],w[2])),'kein Block-Edit');
    request('arch',{k:'d',i:ARCH.doors.indexOf(D)});
    ok(isDoorBlock(getB(w[0],w[1],w[2]))&&D.lf.every(f=>!f||getB(f[0],f[1],f[2])===B.AIR),'nicht geschlossen');
  });
  T('Tür schliesst nicht auf Spieler oder Gegner',()=>{
    const i=ARCH.doors.indexOf(D);
    stand(w[0]+.5,w[1],w[2]-1.5);request('arch',{k:'d',i});
    stand(w[0]+.5,w[1],w[2]+.5);request('arch',{k:'d',i});
    ok(getB(w[0],w[1],w[2])===B.AIR,'auf Spieler geschlossen');
    stand(w[0]+.5,w[1],w[2]-1.5);
    const e=makeEnemy('walker',w[0]+.5,w[1],w[2]+.5,false,0);enemies=[e];
    request('arch',{k:'d',i});ok(getB(w[0],w[1],w[2])===B.AIR,'auf Gegner geschlossen');
    enemies=[];request('arch',{k:'d',i});ok(isDoorBlock(getB(w[0],w[1],w[2])),'schliesst nicht');
  });
  T('Bedienung von innen und aussen, Hinweis für Touch',()=>{
    const i=ARCH.doors.indexOf(D),inside=D.w.length>1?w[2]+2.5:w[2]+1.6;
    for(const z of [w[2]-1.5,inside]){
      stand(w[0]+.5,w[1],z);yaw=z<w[2]?Math.PI:0;pitch=-.15;updateLook();
      const input={label:'',kind:''},txt=promptExtra(input),t=archTarget();
      ok(t&&t.k==='d'&&t.i===i,'kein Ziel '+(z<w[2]?'aussen':'innen')+' yaw '+yaw);
      ok(/tür/i.test(txt)&&input.label,'Hinweis '+txt+' '+JSON.stringify(input));
      interact();ok(getB(w[0],w[1],w[2])===B.AIR,'öffnet nicht '+(z<w[2]?'aussen':'innen'));
      updateLook();ok(archTarget()?.i===i,'offene Tür nicht erkannt');
      interact();ok(isDoorBlock(getB(w[0],w[1],w[2])),'schliesst nicht');
    }
  });
  T('Lichtschalter',()=>{
    const S=ARCH.switches[0],n=lamps.size;
    stand(S.x+.5,S.y-1,S.z+.5);request('arch',{k:'s',i:0});
    ok(getB(S.x,S.y,S.z)===B.SWITCH&&S.l.every(l=>getB(l[0],l[1],l[2])===B.LAMP_OFF)&&lamps.size===n-S.l.length,'aus');
    request('arch',{k:'s',i:0});
    ok(getB(S.x,S.y,S.z)===B.SWITCH_ON&&lamps.size===n,'an');
    request('arch',{k:'s',i:0});
  });
  T('Fremder Wunsch aus der Ferne wird ignoriert',()=>{
    NET.players.set(77,{x:5,y:40,z:5});
    const before=doorOpen(ARCH.doors[0]);handleReq('arch',{k:'d',i:0},77);
    ok(doorOpen(ARCH.doors[0])===before,'Fernzugriff');
    NET.players.delete(77);handleReq('arch',{k:'x',i:'a'},NET.id);handleReq('arch',{k:'d',i:9999},NET.id);
  });
  T('Spielstand behält Türen und Licht',()=>{
    const i=ARCH.doors.indexOf(D);stand(w[0]+.5,w[1],w[2]-1.5);
    if(!doorOpen(D))request('arch',{k:'d',i});
    const S=ARCH.switches[0];if(switchOn(S))request('arch',{k:'s',i:0});
    const save=snapshotGame();start(save.seed,save);
    const D2=ARCH.doors[i];ok(D2&&doorOpen(D2),'Tür wieder zu');
    ok(!switchOn(ARCH.switches[0]),'Licht wieder an');
    const fresh=ARCH.doors.length;start(816312);ok(ARCH.doors.length===fresh&&!doorOpen(ARCH.doors[i]),'neue Welt übernimmt Zustand');
    beginRun(4242,null,'classic');loadCb=null;ok(!ARCH.doors.length,'klassische Welt hat Türen');
  });
  document.getElementById('__out').textContent=lines.join('\n')+'\nJS-FEHLER:\n'+__err.join('\n');
},800));
