/* Gleiter (Issue #9): Flugmodell messen, Öffnen/Schliessen, Aufwind, Übergänge, Automat, Spielstand, Inventar, Mehrspieler.
   Aufruf: tools/test/run.sh gleiter.js dump x 30000 */
window.isPointerLocked=()=>true;
window.addEventListener('load',()=>setTimeout(()=>{
  const o=document.getElementById('__out'),L=[];
  const log=(...a)=>L.push(a.join(' '));
  const H=1/60,EAST=-Math.PI/2;                                      /* Blick nach +x */
  const step=(n,dt)=>{for(let i=0;i<n;i++){time+=dt||H;simUpdate(dt||H);}};
  const T=(name,fn)=>{try{const r=fn();log('OK  '+name+(r!==undefined?' -> '+r:''));}catch(e){log('ERR '+name+': '+e.message+' | '+String(e.stack).split('\n').slice(1,4).join(' < '));}};
  const must=(c,msg)=>{if(!c)throw new Error(msg);};
  const f1=v=>v.toFixed(1),f2=v=>v.toFixed(2);
  const noKeys=()=>{for(const k in keys)keys[k]=false;firing=false;fireEdge=false;aiming=false;};
  const calm=()=>{enemies=[];projs=[];fires=[];G.interT=1e9;P.hp=1e6;P.burnT=0;};
  /* Spieler frei in die Luft setzen: kein Luftsprung mehr übrig, nichts gedrückt */
  const air=(x,y,z,vx,vy,vz)=>{
    calm();noKeys();resetPlayer(x,y,z);P.vx=vx||0;P.vy=vy||0;P.vz=vz||0;P.airJumps=0;P.coyote=0;P.dashCd=0;
    GL.lock=0;GL.hold=0;P.gliding=false;yaw=EAST;pitch=0;W.cd=0;W.switchT=0;W.grenCd=0;
  };
  const open=()=>{keys.Space=true;for(let i=0;i<40&&!P.gliding;i++)step(1);must(P.gliding,'Gleiter öffnet nicht');};
  /* fliegen, bis `bis()` wahr ist; liefert Strecke, Höhenverlust und Zeit seit dem Aufruf */
  const fly=(bis,max)=>{
    const x0=P.x,y0=P.y,z0=P.z;let n=0;
    while(n<(max||6000)&&P.gliding&&!bis(y0)){step(1);n++;}
    return {d:Math.hypot(P.x-x0,P.z-z0),h:y0-P.y,t:n*H,on:P.gliding};
  };
  let ZC=128,CMAX=0,HOME=[0,0,0];

  T('start',()=>{
    NET.mode='solo';NET.id=1;beginRun(20261209,null,'waves');meshSome(3000,P.x,P.z);
    if(loadCb){const cb=loadCb;loadCb=null;cb();}else enterPlay();
    /* Flugkorridor entlang +x: die Zeile mit dem niedrigsten Gelände */
    let best=1e9;
    for(let z=40;z<=216;z+=4){let m=0;for(let x=16;x<240;x++)m=Math.max(m,hTop[x+z*WX]);if(m<best){best=m;ZC=z;}}
    CMAX=best;HOME=[P.spawnX,P.spawnY,P.spawnZ];
    return state+' modus='+G.mode+' korridor z='+ZC+' gelände≤'+CMAX+' gerät='+JSON.stringify(inv.gear);
  });

  /* ---------- ohne Gleiter ---------- */
  const jumpRun=()=>{
    calm();noKeys();resetPlayer(HOME[0],HOME[1],HOME[2]);yaw=.3;pitch=0;GL.lock=0;
    step(6);keys.KeyW=true;step(20);
    P.jumpBuf=.13;keys.Space=true;step(18);keys.Space=false;step(2);
    P.jumpBuf=.13;keys.Space=true;                                   /* Doppelsprung, Leertaste bleibt gehalten */
    let top=-1e9,fl=0,rise=true;for(let i=0;i<70;i++){step(1);if(P.vy<=0)rise=false;if(rise)top=Math.max(top,P.y);if(P.gliding)fl++;}
    noKeys();
    return {s:[P.x,P.y,P.z,P.vy].map(v=>v.toFixed(4)).join(','),top,fl};
  };
  T('ohne gleiter: leertaste wie bisher',()=>{
    inv.gear={};
    const sy=HOME[1],a=jumpRun();
    const hook=MODS.airMove;delete MODS.airMove;                     /* Stand vor dem Gleiter: ohne den Absprung */
    const b=jumpRun();
    MODS.airMove=hook;
    must(a.s===b.s,'Bahn weicht ab: '+a.s+' / '+b.s);must(a.fl===0,'gleitet ohne Gleiter');
    must(!(playerFlags()&FLAG.GLIDE),'Flag gesetzt');
    return 'Bahn gleich ('+a.s+'), gleitet nie, Scheitel '+f2(a.top-sy)+' m';
  });
  T('ohne gleiter: reiter «Geräte» fehlt',()=>{
    openInventory('gear');const t=invTab,head=document.querySelector('#inv .inv-tabs').textContent;closeInventory();
    must(t!=='gear'&&!head.includes('Geräte'),'Reiter sichtbar: '+t+' / '+head);
    return 'tab='+t+' leiste='+head;
  });

  /* ---------- Automat ---------- */
  T('kauf am automaten',()=>{
    const it=SHOP.find(q=>q.k==='glider');must(it&&it.cost===80,'Artikel fehlt');
    PR.shards=79;const a=buyItem('glider'),g0=!!inv.gear.glider;
    PR.shards=100;const b=buyItem('glider'),s1=PR.shards,c=buyItem('glider'),s2=PR.shards;
    must(!a&&!g0&&b&&s1===20&&!c&&s2===20&&inv.gear.glider,'Kauf falsch: '+[a,g0,b,s1,c,s2]);
    return 'preis='+priceOf(it)+' zu wenig='+a+' kauf='+b+' rest='+s1+' zweiter kauf='+c+' rest='+s2+' text="'+it.desc+'"';
  });
  T('mit gleiter: doppelsprung bleibt',()=>{
    const sy=HOME[1],a=jumpRun();
    inv.gear={};const b=jumpRun();inv.gear.glider=1;
    must(a.fl>0,'öffnet nicht nach dem Doppelsprung');must(Math.abs(a.top-b.top)<.02,'Scheitel anders: '+a.top+' / '+b.top);
    return 'Scheitel mit '+f2(a.top-sy)+' m, ohne '+f2(b.top-sy)+' m, im Flug '+a.fl+' von 70 Schritten';
  });

  /* ---------- Öffnen und Schliessen ---------- */
  T('öffnet nur in der luft ohne luftsprung',()=>{
    const r=[];
    calm();noKeys();resetPlayer(HOME[0],HOME[1],HOME[2]);step(6);keys.Space=true;step(30);
    r.push('boden='+P.gliding+'(grounded='+P.grounded+')');must(!P.gliding,'öffnet am Boden');
    air(40,95,ZC+.5);P.airJumps=1;keys.Space=true;step(30);
    r.push('luftsprung übrig='+P.gliding);must(!P.gliding,'öffnet mit Luftsprung');
    air(40,95,ZC+.5);keys.Space=true;step(5);const tap=P.gliding;keys.Space=false;step(3);
    r.push('tipper 0,08 s='+tap);must(!tap&&!P.gliding,'öffnet beim Tippen');
    air(40,95,ZC+.5);keys.Space=true;let n=0;while(!P.gliding&&n<60){step(1);n++;}
    r.push('halten='+P.gliding+' nach '+f2(n*H)+' s, tempo='+f1(GL.s)+' flag='+(playerFlags()&FLAG.GLIDE));
    must(P.gliding&&(playerFlags()&FLAG.GLIDE)===FLAG.GLIDE,'öffnet nicht');
    air(40,95,ZC+.5);P.inWater=true;keys.Space=true;P.grapple.on=true;P.grapple.x=60;P.grapple.y=95;P.grapple.z=ZC;step(12);
    r.push('am haken='+P.gliding);must(!P.gliding,'öffnet am Haken');stopGrapple();P.grapple.cd=0;
    return r.join(' · ');
  });
  T('schliesst: loslassen, schuss, dash, landung, tod',()=>{
    const r=[];
    air(40,95,ZC+.5);open();keys.Space=false;step(1);r.push('loslassen='+!P.gliding);must(!P.gliding,'bleibt offen');
    air(40,95,ZC+.5);switchWeapon('pistol');step(20);W.cd=0;open();
    const mag=inv.weapons.pistol.mag;firing=true;fireEdge=true;step(1);firing=false;
    must(inv.weapons.pistol.mag===mag-1,'kein Schuss');must(!P.gliding,'offen nach Schuss');
    const lock=GL.lock;step(30);const mid=P.gliding;let n=30;while(!P.gliding&&n<120){step(1);n++;}
    r.push('schuss=zu, sperre '+f2(lock)+' s, nach 0,5 s offen='+mid+', wieder offen nach '+f2(n*H)+' s');
    must(lock>.55&&lock<=.6&&!mid&&P.gliding,'Sperre falsch');
    air(40,95,ZC+.5);open();P.wantDash=true;step(1);const d1=P.gliding,dt=P.dashT;step(12);const d2=P.gliding;step(30);
    r.push('dash=zu('+!d1+', dashT '+f2(dt)+'), danach wieder offen='+P.gliding);must(!d1&&dt>0&&!d2&&P.gliding,'Dash falsch');
    const gx=Math.floor(HOME[0]),gz=Math.floor(HOME[2]),gy=surfaceFeet(gx,gz);
    air(gx+.5,gy+4,gz+.5);open();const dmg0=G.stats.dmgTaken;let k=0;while(!P.grounded&&k<600){step(1);k++;}step(1);
    r.push('landung=zu('+!P.gliding+') nach '+f2(k*H)+' s, kein Schaden='+(G.stats.dmgTaken===dmg0));
    must(P.grounded&&!P.gliding&&G.stats.dmgTaken===dmg0,'Landung falsch: grounded='+P.grounded+' gliding='+P.gliding+' k='+k+' dmg='+(G.stats.dmgTaken-dmg0));
    air(40,95,ZC+.5);open();P.hp=1;G.mode='waves';NET.mode='host';damagePlayer(50,P.x,P.z,true);NET.mode='solo';
    r.push('tod=zu('+!P.gliding+', dead='+P.dead+')');must(P.dead&&!P.gliding,'Tod falsch');
    P.dead=false;P.respawnT=0;P.hp=1e6;UI.banner.classList.remove('show');
    return r.join(' · ');
  });
  T('werfen im flug schliesst nicht',()=>{
    const r=[];
    for(const k of THROW_ORDER){
      air(40,95,ZC+.5);open();inv.throw[k]=2;inv.thr=k;const n=projs.length;
      throwStart();step(3);throwRelease();step(2);
      must(P.gliding&&inv.throw[k]===1&&projs.length===n+1,k+': gliding='+P.gliding+' rest='+inv.throw[k]+' projs='+projs.length);
      r.push(k+'=geworfen, offen');
    }
    return r.join(' · ');
  });

  /* ---------- Flugmodell ---------- */
  T('gleitstrecke aus 20 m (ziel rund 80 m)',()=>{
    air(30,95,ZC+.5);open();step(30);                                /* eingependelt */
    const v=Math.hypot(P.vx,P.vz),s=-P.vy,a=fly(y0=>P.y<=y0-20);
    must(a.on,'Flug abgebrochen');must(a.d>76&&a.d<86,'Strecke '+f1(a.d));
    air(30,95,ZC+.5);keys.Space=true;const y0=P.y,x0=P.x;step(1);while(P.y>y0-20&&P.x<250)step(1);
    const kalt=P.x-x0;                                               /* ab ruhendem Start, inkl. 0,16 s Haltezeit */
    return 'tempo '+f2(v)+' m/s, sinken '+f2(s)+' m/s, 20 m Höhe -> '+f1(a.d)+' m in '+f1(a.t)+' s (Gleitzahl '+f2(a.d/a.h)+') · ab stehendem Start '+f1(kalt)+' m';
  });
  T('sturzflug und hochziehen',()=>{
    air(30,95,ZC+.5);open();step(30);pitch=-1.1;const ys=P.y;
    let n=0;while(GL.s<15.99&&n<600){step(1);n++;}
    const dive='16 m/s nach '+f2(n*H)+' s, sinken '+f1(-P.vy)+' m/s, vorwärts '+f1(Math.hypot(P.vx,P.vz))+' m/s';
    must(GL.s>15.9&&GL.s<=16.001,'Sturzflug-Tempo '+GL.s);step(60);must(GL.s<=16.001,'schneller als 16');
    pitch=.7;const y0=P.y;let low=P.y,top=-1e9,m=0,tt=0;
    while(P.gliding&&m<900){step(1);m++;if(P.y<low){low=P.y;top=low;}else if(P.y>top){top=P.y;tt=m;}}
    must(!P.gliding&&GL.lock>.9,'kein Abriss');must(top-low>2.5&&top<ys-3,'Hochziehen: '+(top-low)+' / '+(top-ys));
    const lock=GL.lock;keys.Space=true;step(30);must(!P.gliding,'öffnet während der Sperre');
    return dive+' · hochziehen aus 16 m/s: fängt nach '+f1(y0-low)+' m ab, steigt '+f1(top-low)+' m (Scheitel nach '+f2(tt*H)+' s, '+f1(ys-top)+' m unter dem Beginn des Sturzflugs) · weiter hochgezogen: Abriss nach '+f2(m*H)+' s bei '+f1(GL.s)+' m/s, Sperre '+f1(lock)+' s';
  });
  T('kein steigen ohne aufwind (wellenflug)',()=>{
    const res=[];
    for(const [dv,sp] of [[-1.1,15.5],[-.6,12.5],[-.35,10.5],[-.2,9.6]]){   /* steil bis flach stürzen, dann voll hochziehen */
      air(30,95,ZC+.5);open();step(30);
      const x1=P.x,y1=P.y;let n=0,top=P.y;pitch=dv;
      while(P.y>y1-20&&P.gliding&&n<6000){if(pitch<0&&GL.s>=sp)pitch=.7;else if(pitch>0&&GL.s<9.3)pitch=dv;step(1);n++;top=Math.max(top,P.y);}
      const d=P.x-x1;pitch=0;
      must(P.gliding,'abgerissen bei '+dv);must(top<y1+.01,'steigt über die Starthöhe bei '+dv);must(d<81,'Wellenflug trägt weiter als geradeaus: '+f1(d)+' bei '+dv);
      res.push('Blick '+dv+' bis '+sp+' m/s: '+f1(d)+' m');
    }
    return 'Sturz und Hochziehen im Wechsel aus 20 m (geradeaus 81,9 m), nie über Starthöhe · '+res.join(' · ');
  });
  T('kurve: kurs folgt dem blick',()=>{
    air(120,95,ZC+.5);open();step(30);yaw=EAST-Math.PI/2;step(20);const bank=GL.bank,roll=camRoll;step(70);
    const dir=Math.atan2(-P.vx,-P.vz),err=Math.abs(Math.atan2(Math.sin(dir-yaw),Math.cos(dir-yaw)));
    must(err<.02&&Math.abs(GL.s-9)<.01,'Kurs '+err);must(bank<-.3&&roll<-.02,'keine Schräglage');
    return '90° in <1,5 s, tempo bleibt '+f2(GL.s)+', schräglage '+f2(bank)+' (camRoll '+f2(roll)+'), sichtfeld-zuschlag '+f1(fovPunch);
  });
  T('wand: flug reisst ab',()=>{
    const y=Math.min(58,CMAX+6);
    for(let dy=-12;dy<=5;dy++)for(let dz=-3;dz<=3;dz++)setBlock(200,y+dy,ZC+dz,B.BRICK);
    air(180,y,ZC+.5);open();const dmg0=G.stats.dmgTaken;let n=0;while(P.gliding&&n<400){step(1);n++;}
    const x=P.x;for(let dy=-12;dy<=5;dy++)for(let dz=-3;dz<=3;dz++)setBlock(200,y+dy,ZC+dz,B.AIR);
    must(!P.gliding&&x<200&&x>198,'Wand: gliding='+P.gliding+' x='+x);
    return 'stoppt bei x='+f1(x)+' (Wand bei 200), Gleiter zu, Sperre '+f1(GL.lock)+' s, kein Schaden='+(G.stats.dmgTaken===dmg0);
  });
  T('rechenwerte glideSink und glidePush',()=>{
    let k=2,px=0;
    addMod('glideSink',v=>v*k);addMod('glidePush',w=>{w[0]+=px;return w;});
    air(30,95,ZC+.5);open();step(40);const s2=-P.vy;
    k=1;px=5;step(40);const vx=P.vx,s1=-P.vy,sp=GL.s;
    px=NaN;step(5);const bad=Number.isFinite(P.vx+P.vz)&&P.gliding;px=0;step(5);
    must(Math.abs(s2-4.4)<.01&&Math.abs(s1-2.2)<.01&&Math.abs(vx-14)<.05&&Math.abs(sp-9)<.01&&bad,'Werte '+[s2,s1,vx,sp,bad]);
    return 'sinken ×2 -> '+f2(s2)+' m/s · schub +5 -> '+f2(vx)+' m/s über Grund bei tempo '+f2(sp)+' · kaputter schub ohne Folgen='+bad;
  });

  /* ---------- Aufwind ---------- */
  T('aufwind über lava',()=>{
    const ly=58;must(CMAX<ly,'Korridor zu hoch');
    for(let x=40;x<=150;x++)for(let dz=-2;dz<=2;dz++)setBlock(x,ly,ZC+dz,B.LAVA);
    air(44,ly+3,ZC+.5);open();step(150);
    const vy=P.vy,a=fly(()=>false,120);let hi=P.y;
    must(Math.abs(vy-4)<.05&&a.h<-7.8,'steigt nicht: vy='+vy+' h='+a.h);
    for(let i=0;i<360&&P.x<146;i++){step(1);hi=Math.max(hi,P.y);}   /* weiter bis an die Decke des Aufwinds */
    hi-=ly+1;must(hi>19.5&&hi<21.5,'Decke des Aufwinds: '+hi);
    air(44,ly+1+30,ZC+.5);open();step(90);const vyHoch=P.vy;
    must(Math.abs(vyHoch+2.2)<.05,'Aufwind 30 m über der Lava: '+vyHoch);
    air(44,ly+12,ZC+6.5);open();step(90);const vyNeben=P.vy;
    must(Math.abs(vyNeben+2.2)<.05,'Aufwind neben der Lava: '+vyNeben);
    for(let x=40;x<=150;x++)for(let dz=-2;dz<=2;dz++)setBlock(x,ly,ZC+dz,B.AIR);
    /* gewachsene Lava der Welt */
    let nat='keine Lava in dieser Welt';
    for(let i=0;i<blocks.length;i+=3)if(blocks[i]===B.LAVA){const p=idxToXYZ(i);if(getB(p[0],p[1]+1,p[2])===B.AIR&&getB(p[0],p[1]+9,p[2])===B.AIR){
      nat='Aschland ('+p+'): 8 m darüber Aufwind='+glideLiftAt(p[0]+.5,p[1]+9,p[2]+.5)+', 30 m darüber='+glideLiftAt(p[0]+.5,p[1]+31,p[2]+.5);break;}}
    return 'steigen '+f2(vy)+' m/s, +'+f1(-a.h)+' m in 2 s, trägt bis '+f1(hi)+' m über der Lava · 30 m darüber '+f2(vyHoch)+' m/s · 4 m daneben '+f2(vyNeben)+' m/s · '+nat;
  });
  T('aufwind über einer molotow-fläche',()=>{
    /* freie Plattform im Korridor als Boden für das Feuer */
    const cx=100,py=Math.min(48,CMAX+8),R=4.1,W=9/R;
    const plat=t=>{for(let dx=-6;dx<=6;dx++)for(let dz=-6;dz<=6;dz++)setBlock(cx+dx,py,ZC+dz,t);};
    plat(B.BRICK);
    try{
      const brand=()=>{fires=[];request('fire',{x:cx+.5,y:py+1,z:ZC+.5,r:3.4,t:7,m:1});return fires[0];};   /* wie ein Molotow-Einschlag */
      calm();const f=brand();must(fires.length===1&&f.spots.length>3,'keine Feuerfläche');
      const li=[glideLiftAt(f.x,f.y+6,f.z),glideLiftAt(f.x,f.y+15,f.z),glideLiftAt(f.x+7,f.y+6,f.z)];
      must(li.join()==='1,0,0','Feuersäule falsch: '+li);
      /* gerade drüber weg, 8 m über dem Feuer */
      const pass=mit=>{air(cx-12,py+9,ZC+.5);open();if(mit)brand();const y0=P.y;let top=-9;for(let i=0;i<150;i++){step(1);top=Math.max(top,P.vy);}return {h:P.y-y0,top,on:P.gliding};};
      const p1=pass(true),p0=pass(false);
      must(p1.on&&p0.on&&p1.top>2&&p1.h>p0.h+3,'Überflug ohne Wirkung: '+JSON.stringify([p1,p0]));
      /* drüber kreisen (Radius 4,1 m, ganz in der Säule) */
      const kreis=mit=>{air(cx+.5,py+4,ZC+.5-R);open();if(mit)brand();const y0=P.y;let top=-9;for(let i=0;i<150;i++){yaw-=W*H;step(1);top=Math.max(top,P.vy);}return {h:P.y-y0,top,on:P.gliding};};
      const k1=kreis(true),k0=kreis(false);
      must(k1.on&&k1.top>3.9&&k1.h>7&&k0.h<-2.5&&!k0.on,'Kreisen: '+JSON.stringify([k1,k0]));
      return 'Säule: 6 m darüber ja, 15 m darüber nein, 7 m daneben nein · gerader Überflug in 2,5 s: '+f1(p1.h)+' m statt '+f1(p0.h)+' m, kurz '+f1(p1.top)+' m/s aufwärts · 2,5 s Kreisen über dem Feuer: +'+f1(k1.h)+' m (ohne Feuer '+f1(k0.h)+' m und gelandet), steigen '+f2(k1.top)+' m/s';
    }finally{fires=[];plat(B.AIR);}
  });

  /* ---------- Übergänge ---------- */
  T('greifhaken -> flug',()=>{
    const ax=150,ay=62;must(CMAX<40,'Korridor zu hoch für den Haken: '+CMAX);
    setBlock(ax,ay,ZC,B.BRICK);
    air(ax-20,ay-15,ZC+.5);P.airJumps=1;
    const dx=ax+.5-P.x,dy=ay+.5-(P.y+P.eye);pitch=Math.atan2(dy,dx);
    startGrapple();must(P.grapple.on,'Haken greift nicht');
    let n=0;while(P.grapple.on&&Math.hypot(P.vx,P.vy,P.vz)<21&&n<120){step(1);n++;}
    const vh=Math.hypot(P.vx,P.vz),vv=P.vy;
    stopGrapple();pitch=0;P.jumpBuf=.13;keys.Space=true;             /* loslassen, Doppelsprung, halten */
    let m=0;while(!P.gliding&&m<40){step(1);m++;}must(P.gliding,'öffnet nicht nach dem Haken');
    const s0=GL.s,a=fly(y0=>P.y<=y0-10);
    setBlock(ax,ay,ZC,B.AIR);
    air(30,95,ZC+.5);open();const b=fly(y0=>P.y<=y0-10);
    must(a.on&&s0>14&&a.d>b.d+12,'Schwung geht verloren: s0='+s0+' d='+a.d+' kalt='+b.d);
    return 'am Haken '+f1(vh)+' m/s vorwärts, '+f1(vv)+' m/s aufwärts -> Gleiter öffnet mit '+f1(s0)+' m/s · bis 10 m unter dem Öffnungspunkt '+f1(a.d)+' m in '+f1(a.t)+' s (kalter Start '+f1(b.d)+' m)';
  });
  T('schwung in höhe tauschen',()=>{
    air(30,90,ZC+.5,18,0,0);open();const s0=GL.s;pitch=.7;const y0=P.y;let top=P.y,n=0;
    while(GL.s>9.3&&P.gliding&&n<300){step(1);n++;top=Math.max(top,P.y);}
    pitch=0;step(20);
    must(P.gliding&&top-y0>3.5,'kein Höhengewinn: '+(top-y0)+' s='+GL.s);
    return 'öffnen mit '+f1(s0)+' m/s, hochziehen bis 9,3 m/s: +'+f1(top-y0)+' m in '+f2(n*H)+' s, Flug hält';
  });
  T('sprungfeld -> flug',()=>{
    const px=60,py=Math.min(52,CMAX+8);
    for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)setBlock(px+dx,py,ZC+dz,B.BRICK);
    setBlock(px,py+1,ZC,B.PAD);
    const run=()=>{
      calm();noKeys();resetPlayer(px+.5,py+2.3,ZC+.5);yaw=EAST;pitch=0;GL.lock=0;
      let n=0;while(P.vy<15&&n<120){step(1);n++;}must(P.vy>15,'Sprungfeld löst nicht aus');
      while(P.vy>0)step(1);const apex=P.y-(py+2);
      P.jumpBuf=.13;keys.Space=true;                                 /* am Scheitel: Doppelsprung, dann halten */
      let t=0,top=P.y;while(P.y>py+2&&t<3000){step(1);t++;top=Math.max(top,P.y);}
      return {apex,top:top-(py+2),d:Math.hypot(P.x-px-.5,P.z-ZC-.5),t:t*H,fl:P.gliding};
    };
    const a=run();inv.gear={};const b=run();inv.gear.glider=1;
    for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)setBlock(px+dx,py,ZC+dz,B.AIR);
    setBlock(px,py+1,ZC,B.AIR);
    must(a.fl&&a.d>30&&b.d<.5,'Flug zu kurz: '+a.d+' / ohne '+b.d);
    return 'Scheitel '+f1(a.apex)+' m (+Doppelsprung '+f1(a.top)+' m) -> '+f1(a.d)+' m weit in '+f1(a.t)+' s bis auf Höhe des Feldes · ohne Gleiter '+f1(b.d)+' m in '+f1(b.t)+' s';
  });

  /* ---------- Spielstand, Inventar, Anzeige ---------- */
  T('spielstand',()=>{
    calm();noKeys();resetPlayer(HOME[0],HOME[1],HOME[2]);step(5);
    HOOKS.save.unshift(q=>{q.gear={drone:1};});                      /* ein anderes Gerät legt vorher ab */
    const d=JSON.parse(JSON.stringify(snapshotGame()));HOOKS.save.shift();
    must(d.ext.gear.glider===1&&d.ext.gear.drone===1,'ext.gear='+JSON.stringify(d.ext.gear));
    newRun(d.seed);const leer=JSON.stringify(inv.gear);restoreGame(d);const a=!!inv.gear.glider;
    const r=[];
    for(const bad of [undefined,null,'x',[1],{glider:0},{glider:null},7]){
      const e=JSON.parse(JSON.stringify(d));if(bad===undefined)delete e.ext;else e.ext.gear=bad;
      newRun(e.seed);restoreGame(e);r.push(JSON.stringify(bad)+'='+!!inv.gear.glider);
    }
    must(leer==='{}'&&a&&r.every(q=>q.endsWith('false')),'Laden falsch: '+leer+' '+a+' '+r);
    const alt=JSON.parse(JSON.stringify(d));alt.gen=-1;newRun(alt.seed);restoreGame(alt);const b=!!inv.gear.glider;
    newRun(d.seed);restoreGame(d);G.interT=1e9;
    must(b&&inv.gear.glider,'alter Stand verliert den Gleiter');
    return 'ext.gear='+JSON.stringify(d.ext.gear)+' · neuer Lauf '+leer+' · geladen='+a+' · alte Welt='+b+' · kaputt: '+r.join(' ');
  });
  T('inventar: reiter «Geräte»',()=>{
    openInventory('gear');const t=invTab,txt=document.querySelector('#inv .inv-x-gear').textContent,head=document.querySelector('#inv .inv-tabs').textContent;
    must(t==='gear'&&txt.includes('Gleiter')&&txt.includes('bereit')&&head.indexOf('Geräte')<head.indexOf('Automat')||!invShop,'Reiter: '+t+' '+txt);
    GEAR_UI.push({id:'probe',name:'Probegerät',desc:'zweites Gerät',own:()=>true,state:()=>['aus','#f66']});
    renderInventory();const n=document.querySelectorAll('#inv .gear-row').length,two=document.querySelector('#inv .inv-x-gear').textContent.includes('Probegerät');
    GEAR_UI.pop();closeInventory();
    for(const it of ['weapons','bag','perks','gear']){openInventory(it);must(invTab===it,'Reiter '+it);closeInventory();}
    must(n===2&&two,'zweites Gerät fehlt');
    return 'leiste="'+head+'" · inhalt="'+txt.slice(0,70)+'…" · mit zweitem Gerät '+n+' Zeilen';
  });
  T('anzeige und steuerung',()=>{
    air(40,95,ZC+.5);render();updateHUD(.03);
    const hud=document.getElementById('gliderHud'),ab=document.getElementById('abGlide');
    must(hud&&ab&&!hud.classList.contains('on')&&!ab.classList.contains('hidden'),'Anzeige fehlt');
    open();step(30);for(let i=0;i<8;i++){render();updateHUD(.03);}
    const on=hud.classList.contains('on'),txt=hud.textContent,vm=batVM.n;
    keys.Space=false;step(2);for(let i=0;i<40;i++){step(1);render();updateHUD(.03);}
    inv.gear={};updateHUD(.03);const hid=ab.classList.contains('hidden');inv.gear.glider=1;
    const ctl=[...document.querySelectorAll('[data-screen=controls] .keys span')].some(s=>s.textContent.includes('Gleiter'));
    must(on&&txt.includes('9 m/s')&&txt.includes('2.2')&&!hud.classList.contains('on')&&hid&&ctl&&vm>0,'Anzeige: '+[on,txt,hid,ctl,vm]);
    return 'im Flug: "'+txt+'" · Flügelspitzen im Bild ('+vm/240+' Quader mit Waffe) · Chip ohne Gleiter versteckt · Steuerungsseite nennt den Gleiter';
  });
  T('automat: nicht in modi mit aufträgen',()=>{
    const m=G.mode;G.mode='expedition';fire('reset');const a=SHOP.some(q=>q.k==='glider');
    G.mode=m;fire('reset');const b=SHOP.filter(q=>q.k==='glider').length;
    inv.gear.glider=1;
    must(!a&&b===1,'Automat: '+a+' '+b);
    return 'expedition: im Automaten='+a+' · '+m+': '+b+'× · giveGlider() ohne Gleiter='+(inv.gear={},giveGlider())+', mit='+giveGlider();
  });

  /* ---------- Mehrspieler ---------- */
  let out=[];const fake={readyState:1,send:s=>out.push(JSON.parse(s)),close(){}};
  T('mehrspieler: host sieht den gast gleiten',()=>{
    calm();noKeys();resetPlayer(HOME[0],HOME[1],HOME[2]);step(5);yaw=EAST;pitch=0;
    NET.mode='host';NET.id=1;NET.ws=fake;
    onNetMessage({t:'join',from:2,name:'Gast'});must(NET.players.size===1,'kein Gast');
    const st=fl=>onNetMessage({t:'p',from:2,d:[P.x+6,P.y+3,P.z,.4,-.2,'rifle',fl,80,0,0,3]});
    const boxes=()=>{step(2);render();return batOpaque.n/BOX_STRIDE;};
    st(0);const n0=boxes();st(FLAG.GLIDE);const n1=boxes();st(FLAG.GLIDE|FLAG.DEAD);const n2=boxes();st(FLAG.GLIDE|FLAG.CROUCH);const n3=boxes();
    must(n1>n0&&n3>n1-2,'Flügel fehlen: '+[n0,n1,n2,n3]);
    out=[];NET.snapT=0;step(6);
    const s=out.filter(q=>q.t==='s').pop();must(s&&(s.p[1][7]&FLAG.GLIDE)&&!(s.p[0][7]&FLAG.GLIDE),'Schnappschuss ohne Flag');
    air(40,95,ZC+.5);open();out=[];NET.snapT=0;step(6);
    const s2=out.filter(q=>q.t==='s').pop();must(s2&&(s2.p[0][7]&FLAG.GLIDE),'eigenes Flag fehlt');
    return 'Quader ohne/mit Gleiter/am Boden/geduckt: '+[n0,n1,n2,n3].join('/')+' · Schnappschuss: Gast-Flag '+s.p[1][7]+', Host im Flug '+s2.p[0][7]+', Zusatzlast im Schnappschuss '+JSON.stringify(s2.g[6]);
  });
  T('mehrspieler: kaputte zustände vom gast',()=>{
    const r=[];
    for(const d of [[P.x,P.y,P.z,0,0,'rifle','x',80,0,0,3],[P.x,P.y,P.z,0,0,'rifle',{},80,0,0,3],[P.x,P.y,P.z,1e9,9,'gibtsnicht',1e300,80,0,0,3],
      [P.x,P.y,P.z,0,0,'rifle',-1,'a',null,[],{}],[P.x,P.y,P.z,NaN,0,'rifle',8,80,0,0,3],[P.x,1e9,P.z,0,0,'rifle',8,80,0,0,3],[8,8,8],null,'p',[P.x,P.y,P.z,-7.5,-1.6,'pick',8.9,80,0,0,3]]){
      try{onNetMessage({t:'p',from:2,d});step(2);render();updateHUD(.03);}catch(e){r.push('WURF bei '+JSON.stringify(d)+': '+e.message);}
    }
    must(!r.length,r.join(' ; '));
    return 'keine Ausnahme, gast.fl='+NET.players.get(2).fl;
  });
  T('mehrspieler: als gast',()=>{
    NET.players.clear();NET.mode='client';NET.id=2;NET.ready=true;out=[];
    const g=[G.wave,0,0,10,G.dayT,0,{}];
    air(40,95,ZC+.5);open();NET.sendT=0;step(6);
    const p=out.filter(q=>q.t==='p').pop();must(p&&(p.d[6]&FLAG.GLIDE)===FLAG.GLIDE,'Flag fehlt in der eigenen Meldung');
    keys.Space=false;step(1);NET.sendT=0;step(6);const p2=out.filter(q=>q.t==='p').pop();must(!(p2.d[6]&FLAG.GLIDE),'Flag bleibt stehen');
    const r=[];
    for(const row of [[1,P.x+5,P.y,P.z,.3,0,'rifle',FLAG.GLIDE,90,0,0,2],[1,P.x+5,P.y,P.z,'a',{},'rifle','8',90,0,0,2],[1,P.x+5,P.y,P.z,1e9,-1e9,null,1e300,0,0,0,0],
      [3,P.x-5,P.y,P.z,0,0,'pick',-1,90,0,0,2],[4,P.x,P.y+4,P.z,7,2,'rifle',FLAG.GLIDE|FLAG.CROUCH,90,0,0,2]]){
      try{onNetMessage({t:'s',p:[row],e:[],g});step(2);render();updateHUD(.03);}catch(e){r.push('WURF bei '+JSON.stringify(row)+': '+e.message);}
    }
    must(!r.length,r.join(' ; '));
    onNetMessage({t:'s',p:[[1,P.x+5,P.y,P.z,.3,0,'rifle',0,90,0,0,2]],e:[],g});step(2);render();const n0=batOpaque.n/BOX_STRIDE;
    onNetMessage({t:'s',p:[[1,P.x+5,P.y,P.z,.3,0,'rifle',FLAG.GLIDE,90,0,0,2]],e:[],g});step(2);render();const n1=batOpaque.n/BOX_STRIDE;
    must(n1>n0,'Gast sieht die Flügel des Hosts nicht');
    PR.shards=200;inv.gear={};const buy=buyItem('glider');
    NET.mode='solo';NET.id=1;NET.ws=null;NET.players.clear();
    return 'eigene Meldung im Flug fl='+p.d[6]+', danach '+p2.d[6]+' · Host mit Gleiter: '+n0+' -> '+n1+' Quader · kaputte Schnappschüsse ohne Ausnahme · Kauf als Gast='+buy;
  });
  T('lauf zurücksetzen',()=>{
    air(40,95,ZC+.5);inv.gear.glider=1;open();GL.lock=.5;newRun(worldSeed);
    must(!P.gliding&&!inv.gear.glider&&GL.lock===0&&SHOP.filter(q=>q.k==='glider').length===1,'Reset unvollständig');
    return 'gliding='+P.gliding+' gerät='+JSON.stringify(inv.gear)+' sperre='+GL.lock;
  });
  o.textContent=L.join('\n')+'\nJS-FEHLER:\n'+__err.join('\n');
},800));
