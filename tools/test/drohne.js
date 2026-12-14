/* Begleit-Drohne (Issue #10): Folgen, jede Stufe jeder Linie, Limit, Ausfall, Spielstand, Inventar, Mehrspieler (Host und Gast).
   Aufruf: tools/test/run.sh drohne.js dump x 40000 */
window.isPointerLocked=()=>true;
window.addEventListener('load',()=>setTimeout(()=>{
  const o=document.getElementById('__out'),L=[];
  const log=(...a)=>L.push(a.join(' '));
  const H=1/60;
  const step=(n,dt)=>{for(let i=0;i<n;i++){time+=dt||H;simUpdate(dt||H);}};
  const T=(name,fn)=>{try{const r=fn();log('OK  '+name+(r!==undefined?' -> '+r:''));}catch(e){log('ERR '+name+': '+e.message+' | '+String(e.stack).split('\n').slice(1,4).join(' < '));}};
  const must=(c,msg)=>{if(!c)throw new Error(msg);};
  const f1=v=>v.toFixed(1),f2=v=>v.toFixed(2);
  const noKeys=()=>{for(const k in keys)keys[k]=false;firing=false;fireEdge=false;aiming=false;};
  const calm=()=>{enemies=[];projs=[];fires=[];loot=[];G.interT=1e9;P.hp=1e6;P.burnT=0;P.dead=false;P.respawnT=0;};
  let AX=128,AZ=128,PY=50,FY=51;                                     /* Arena: Plattform in der Luft, Füsse auf FY */
  const LV=l=>Object.assign({collect:0,guard:0,scout:0,carry:0},l||{});
  /* Spieler in die Mitte der Arena, Blick nach -z (rechts = +x), frische Drohne mit den genannten Stufen */
  const fresh=(lines,keep)=>{
    calm();noKeys();resetPlayer(AX+.5,FY,AZ+.5);yaw=0;pitch=0;P.hp=1e6;W.cd=0;
    if(lines===null)inv.gear={};else inv.gear.drone={lines:LV(lines),hp:DRONE.hp,downT:0};
    DR.pos.clear();Object.assign(DR,{gunT:0,scanT:0,crateT:0,beamT:0,markT:0,markId:0,markReq:-9,warnT:-9,warnOn:-9,crates:[]});
    clearMarkers('dm');
    if(!keep)step(3);
  };
  const foe=(dx,dz,o)=>{const e=makeEnemy('walker',P.x+dx,FY,P.z+dz,false,0);e.speed=0;e.hp=e.maxHp=1e5;Object.assign(e,o||{});enemies.push(e);return e;};
  const drop=(k,dx,dz,o)=>{const id=nextLootId++;onLootAdd({l:[Object.assign({id,k,x:P.x+dx,y:FY,z:P.z+dz,age:1},o||{})]});return id;};
  const hasLoot=id=>loot.some(l=>l.id===id);
  const me=()=>DR.pos.get(NET.id);
  const inBlock=q=>solid(Math.floor(q.x),Math.floor(q.y+.15),Math.floor(q.z));
  const needAmmo=()=>{inv.weapons.rifle=newWeapon('rifle',0);inv.weapons.rifle.res=0;};

  T('start',()=>{
    NET.mode='solo';NET.id=1;beginRun(20261209,null,'waves');meshSome(3000,P.x,P.z);
    if(loadCb){const cb=loadCb;loadCb=null;cb();}else enterPlay();
    /* Arena dort, wo das Gelände im Umkreis am niedrigsten ist */
    let best=1e9;
    for(let z=64;z<=192;z+=8)for(let x=64;x<=192;x+=8){
      let m=0;for(let dz=-24;dz<=24;dz+=3)for(let dx=-24;dx<=24;dx+=3)m=Math.max(m,hTop[x+dx+(z+dz)*WX]);
      if(m<best){best=m;AX=x;AZ=z;}
    }
    PY=Math.min(54,best+3);FY=PY+1;
    for(let dz=-22;dz<=22;dz++)for(let dx=-22;dx<=22;dx++)setBlock(AX+dx,PY,AZ+dz,B.BRICK);
    return state+' modus='+G.mode+' arena='+[AX,PY,AZ]+' (gelände≤'+best+') gerät='+JSON.stringify(inv.gear);
  });

  /* ---------- ohne Drohne ---------- */
  T('ohne drohne: nichts ändert sich',()=>{
    fresh(null);needAmmo();
    const a=drop('ammo',5,0),p0=loot.find(l=>l.id===a),x0=p0.x;
    const e=foe(0,-6);step(150);
    const hp=e.hp;damageEnemy(e,100,false,0,0,1);
    openInventory('drone');const tab=invTab,head=document.querySelector('#inv .inv-tabs').textContent;closeInventory();
    render();updateHUD(.03);const chip=document.getElementById('abDrone');
    must(hasLoot(a)&&p0.x===x0,'Beute bewegt sich');must(hp===1e5&&e.hp===hp-100,'Gegner: '+hp+' / '+e.hp);
    must(!(playerFlags()&(FLAG.DRONE|FLAG.DRONE_OFF))&&DR.pos.size===0,'Flag oder Position gesetzt');
    must(throwMax('frag')===6&&medMax()===3&&cellMax()===3,'Obergrenzen: '+[throwMax('frag'),medMax(),cellMax()]);
    must(tab!=='drone'&&!head.includes('Drohne'),'Reiter sichtbar: '+head);must(chip&&chip.classList.contains('hidden'),'Chip sichtbar');
    must(!droneCarries()&&!droneActive(),'droneCarries ohne Drohne');
    return 'Beute bleibt liegen, Gegner unberührt, Schaden 100 = 100, fl='+playerFlags()+', Obergrenzen 6/3/3, Reiter «Drohne» fehlt ('+head+'), Chip versteckt';
  });

  /* ---------- Automat, Gerät, Reiter ---------- */
  T('kauf am automaten (120 splitter)',()=>{
    fresh(null);
    const it=SHOP.find(q=>q.k==='drone');must(it&&it.cost===120,'Artikel fehlt');
    PR.shards=119;const a=buyItem('drone'),g0=!!inv.gear.drone;
    PR.shards=150;const b=buyItem('drone'),s1=PR.shards,c=buyItem('drone'),s2=PR.shards,d=inv.gear.drone;
    must(!a&&!g0&&b&&s1===30&&!c&&s2===30&&d,'Kauf falsch: '+[a,g0,b,s1,c,s2]);
    must(JSON.stringify(d)==='{"lines":{"collect":0,"guard":0,"scout":0,"carry":0},"hp":60,"downT":0}','Zustand: '+JSON.stringify(d));
    inv.gear.glider=1;
    openInventory('gear');const rows=document.querySelectorAll('#inv .gear-row').length,gt=document.querySelector('#inv .inv-x-gear').textContent;closeInventory();
    must(rows===2&&gt.includes('Begleit-Drohne')&&gt.includes('Gleiter'),'Geräte: '+rows+' '+gt);
    delete inv.gear.glider;
    G.mode='hardcore';const hc=priceOf(it);G.mode='waves';
    return 'preis='+priceOf(it)+' (hardcore '+hc+') zu wenig='+a+' kauf='+b+' rest='+s1+' zweiter kauf='+c+' · inv.gear.drone='+JSON.stringify(d)+' · mit Gleiter zusammen '+rows+' Zeilen unter «Geräte»';
  });
  T('reiter «Drohne»: kaufen per knopf, limit, umverteilen',()=>{
    fresh({});PR.shards=1000;
    openInventory('drone');must(invTab==='drone','Reiter öffnet nicht: '+invTab);
    const head=document.querySelector('#inv .inv-tabs').textContent;
    const rows=()=>[...document.querySelectorAll('#inv .dr-line')],btn=i=>rows()[i].querySelector('.dr-btn');
    must(rows().length===4&&document.querySelectorAll('#inv .dr-lv').length===12,'Zeilen: '+rows().length);
    const seq=[0,0,0,1,1,1],cost=[];
    for(const i of seq){const s=PR.shards;btn(i).click();cost.push(s-PR.shards);}
    must(cost.join()==='40,80,140,40,80,140','Preise: '+cost);
    must(JSON.stringify(inv.gear.drone.lines)==='{"collect":3,"guard":3,"scout":0,"carry":0}','Stufen: '+JSON.stringify(inv.gear.drone.lines));
    const lab=[0,1,2,3].map(i=>btn(i).textContent+(btn(i).disabled?'(aus)':''));
    must(btn(2).disabled&&btn(3).disabled&&btn(0).disabled,'Knöpfe nach 6 Stufen: '+lab);
    const s6=PR.shards,x=droneBuyLine('scout'),y=droneBuyLine('collect');
    must(!x&&!y&&PR.shards===s6&&droneTotal()===6,'7. Stufe gekauft');
    const rb=document.querySelector('#inv .dr-stat .inv-btn');rb.click();const ask=rb.textContent,mid=droneTotal();
    document.querySelector('#inv .dr-stat .inv-btn').click();
    must(mid===6&&droneTotal()===0&&PR.shards===s6+520-30,'Umverteilen: '+[mid,droneTotal(),PR.shards,s6]);
    const txt=document.querySelector('#inv .inv-x-drone').textContent;closeInventory();
    PR.shards=30;must(!droneBuyLine('carry')&&droneTotal()===0,'Kauf ohne Splitter');
    must(!droneRespec(),'Umverteilen ohne Stufen');
    return 'leiste="'+head+'" · 6 Käufe kosten '+cost.join('/')+' · danach '+lab.join(' | ')+' · 7. Stufe abgelehnt · Rückfrage "'+ask+'" · Umverteilen: 520 zurück, 30 bezahlt, alle Stufen 0 · inhalt="'+txt.slice(0,60)+'…"';
  });

  /* ---------- Folgen ---------- */
  T('schwebt rechts vorn im blickfeld, folgt beim laufen und beim dash',()=>{
    fresh({});step(90);
    const q=me(),ex=[P.x+.95,P.y+2.25,P.z-1.6],e0=Math.hypot(q.x-ex[0],q.y-ex[1],q.z-ex[2]);
    must(e0<.02,'Schwebepunkt: '+[q.x-P.x,q.y-P.y,q.z-P.z].map(f2));
    const c=dronePos(1);must(Math.abs(c[1]-(q.y+.15))<=.071,'Pendeln: '+(c[1]-q.y));
    yaw=Math.PI/2;step(60);const q2=me();                            /* Blick nach -x: rechts ist -z */
    must(Math.hypot(q2.x-(P.x-1.6),q2.z-(P.z-.95))<.03,'dreht nicht mit: '+[q2.x-P.x,q2.z-P.z].map(f2));
    yaw=0;step(60);
    keys.KeyW=true;keys.ShiftLeft=true;let lag=0;
    for(let i=0;i<120;i++){step(1);lag=Math.max(lag,Math.hypot(me().x-(P.x+.95),me().z-(P.z-1.6)));}
    const sp=Math.hypot(P.vx,P.vz);noKeys();
    must(lag>.3&&lag<1.6,'Verzögerung beim Sprint: '+lag);
    resetPlayer(AX+.5,FY,AZ+10.5);P.hp=1e6;step(60);P.dashCd=0;keys.KeyW=true;P.wantDash=true;let dl=0,dn=0;
    for(let i=0;i<60;i++){step(1);const d=Math.hypot(me().x-(P.x+.95),me().z-(P.z-1.6));if(d>dl){dl=d;dn=i;}}
    noKeys();step(45);const back=Math.hypot(me().x-(P.x+.95),me().y-(P.y+2.25),me().z-(P.z-1.6));
    must(dl<3.2&&back<.05,'Dash: '+dl+' / '+back);
    return 'Ruhelage rechts +0.95, vorn 1.60, hoch +2.25 (im Blickfeld des Besitzers), Pendeln ±0.07 · dreht mit dem Blick · Sprint mit '+f1(sp)+' m/s: höchstens '+f2(lag)+' m zurück · Dash: höchstens '+f2(dl)+' m zurück, 0,75 s später wieder am Platz ('+f2(back)+' m)';
  });
  T('enger gang (1 breit, 2 hoch) und dash darin: bleibt nicht in blöcken hängen',()=>{
    fresh({});resetPlayer(AX+.5,FY,AZ+12.5);P.hp=1e6;step(30);
    const z0=AZ+6,z1=AZ-9,put=t=>{for(let z=z1;z<=z0;z++){setBlock(AX-1,FY,z,t);setBlock(AX-1,FY+1,z,t);setBlock(AX+1,FY,z,t);setBlock(AX+1,FY+1,z,t);for(let dx=-1;dx<=1;dx++)setBlock(AX+dx,FY+2,z,t);}};
    put(B.BRICK);
    try{
      const tmp=[0,0,0];let inside=0,run=0,worst=0,fall=0,far=0,n=0;const spots=new Set();
      const watch=()=>{
        const q=me(),i=droneSpot(P.x,P.y,P.z,yaw,P.hh,false,tmp);spots.add(i);if(i<0)fall++;
        must(droneFree(tmp[0],tmp[1],tmp[2]),'Schwebepunkt im Block bei z='+f1(P.z));
        if(inBlock(q)){inside++;run++;worst=Math.max(worst,run);}else run=0;
        far=Math.max(far,Math.hypot(q.x-P.x,q.y-(P.y+1.5),q.z-P.z));n++;
      };
      keys.KeyW=true;
      while(P.z>AZ-1&&n<900){step(1);watch();}
      must(P.z<=AZ-1,'kommt nicht in den Gang');
      const mid=me(),midIn=[f2(mid.x-P.x),f2(mid.y-P.y),f2(mid.z-P.z)];
      P.dashCd=0;P.wantDash=true;
      while(P.z>z1-6&&n<1800){step(1);watch();}
      must(P.z<=z1-6,'kommt nicht durch den Gang: z='+P.z);
      noKeys();step(60);const q=me(),end=Math.hypot(q.x-(P.x+.95),q.y-(P.y+2.25),q.z-(P.z-1.6));
      must(!fall&&worst*H<.25&&!inBlock(q)&&end<.05&&far<3.2,'hängt: '+[fall,worst,inBlock(q),end,far]);
      /* stehen bleiben mitten im Gang: sie sitzt frei hinter dem Kopf */
      resetPlayer(AX+.5,FY,AZ-1.5);yaw=0;step(90);const s=me();
      must(!inBlock(s)&&droneFree(s.x,s.y,s.z)&&Math.hypot(s.x-P.x,s.z-P.z)<1,'steht im Gang im Block: '+[s.x-P.x,s.y-P.y,s.z-P.z].map(f2));
      return n+' Schritte durch den Gang mit Dash: Schwebepunkt immer frei (Plätze '+[...spots].sort().join(',')+'), Drohne '+inside+' Schritte in einem Block (längstens '+f2(worst*H)+' s am Stück), höchstens '+f2(far)+' m vom Kopf · im Gang sitzt sie bei '+midIn.join('/')+' (hinter dem Kopf) · nach dem Ausgang wieder rechts vorn';
    }finally{put(B.AIR);}
  });
  T('schwebepunkt im block: weicht nach oben aus, unter einer decke rückt sie an den kopf',()=>{
    fresh({});
    const bx=Math.floor(P.x+.55),by=Math.floor(P.y+2.9),bz=Math.floor(P.z),fx=Math.floor(P.x+.95),fy=Math.floor(P.y+2.25),fz=Math.floor(P.z-1.6);
    setBlock(fx,fy,fz,B.BRICK);step(90);const v=me(),vIn=inBlock(v);
    must(!vIn&&Math.hypot(v.x-(P.x+.55),v.y-(P.y+2.9),v.z-P.z)<.03,'weicht nicht über die Schulter aus: '+[v.x-P.x,v.y-P.y,v.z-P.z].map(f2));
    setBlock(bx,by,bz,B.BRICK);step(90);const a=me(),ay=a.y-P.y,aIn=inBlock(a);setBlock(bx,by,bz,B.AIR);setBlock(fx,fy,fz,B.AIR);
    must(!aIn&&ay>3.8&&ay<4&&Math.abs(a.x-(P.x+.55))<.03,'weicht nicht nach oben aus: '+ay);
    for(let dz=-2;dz<=2;dz++)for(let dx=-2;dx<=2;dx++)setBlock(AX+dx,FY+2,AZ+dz,B.BRICK);      /* Decke 2 m über dem Boden */
    step(90);const b=me(),bIn=inBlock(b),bp=[b.x-P.x,b.y-P.y,b.z-P.z].map(f2);
    for(let dz=-2;dz<=2;dz++)for(let dx=-2;dx<=2;dx++)setBlock(AX+dx,FY+2,AZ+dz,B.AIR);
    must(!bIn&&b.y<FY+2&&lineOfSight(P.x,P.y+1.6,P.z,b.x,b.y+.15,b.z),'unter der Decke: '+bp);
    return 'Block am Platz vorn: sie sitzt 1,5 m über der Schulter · auch dort ein Block: +'+f2(ay)+' m statt +2.90 (ein Block höher, Kopf in Sicht) · unter einer Decke: '+bp.join('/')+' neben dem Kopf, nicht darüber';
  });

  /* ---------- Sammler ---------- */
  T('grundverhalten: sammelt splitter, munition, wurfgegenstände im umkreis von 8 m – waffen nicht',()=>{
    fresh({});needAmmo();inv.throw.frag=0;PR.shards=0;
    const near={a:drop('ammo',7,0),s:drop('shard',0,7.5,{n:5}),g:drop('grenade',-5,-5,{t:'frag',n:1})};
    const no={far:drop('ammo',9,0),w:drop('weapon',4,2,{w:{id:'shotgun',rar:1,affix:null,lvl:0}}),m:drop('mats',-4,3,{b:B.PLANK,n:5}),h:drop('health',3,-4)};
    const res0=inv.weapons.rifle.res,lt=G.stats.looted,mat0=inv.mats[B.PLANK];
    let n=0;while((hasLoot(near.a)||hasLoot(near.s)||hasLoot(near.g))&&n<300){step(1);n++;}
    must(!hasLoot(near.a)&&!hasLoot(near.s)&&!hasLoot(near.g),'nicht gesammelt nach '+n+' Schritten: '+[hasLoot(near.a),hasLoot(near.s),hasLoot(near.g)]);
    step(120);
    must(hasLoot(no.far)&&hasLoot(no.w)&&hasLoot(no.m)&&hasLoot(no.h),'zu viel gesammelt: '+[hasLoot(no.far),hasLoot(no.w),hasLoot(no.m),hasLoot(no.h)]);
    must(inv.weapons.rifle.res>res0&&PR.shards===5&&inv.throw.frag===1&&G.stats.looted===lt+3&&inv.mats[B.PLANK]===mat0,'Wirkung: '+[inv.weapons.rifle.res,PR.shards,inv.throw.frag,G.stats.looted-lt]);
    /* was der Spieler nicht brauchen kann, bleibt liegen */
    inv.weapons.rifle.res=wstat(inv.weapons.rifle).resMax;const full=drop('ammo',5,0);step(120);
    must(hasLoot(full),'volle Munition gesammelt');
    delete inv.weapons.rifle;
    return 'Munition (7 m), Splitter (7,5 m), Granate (7,1 m) nach '+f2(n*H)+' s aufgenommen: +'+(5)+' ◆, +1 Granate, Munition aufgefüllt · bleiben liegen: Munition in 9 m, Waffe, Baumaterial, Medizin, Munition bei vollem Vorrat';
  });
  T('sammler 1 / 2 / 3: 14 m, baumaterial und rohstoffe, kisten',()=>{
    const r=[];
    fresh({collect:1});needAmmo();
    const a=drop('ammo',13,0),b=drop('ammo',0,15);step(240);
    must(!hasLoot(a)&&hasLoot(b),'Stufe 1: 13 m='+!hasLoot(a)+' 15 m='+!hasLoot(b));r.push('Stufe 1: 13 m ja, 15 m nein');
    const m1=drop('mats',6,0,{b:B.PLANK,n:5});step(120);must(hasLoot(m1),'Stufe 1 nimmt Baumaterial');
    fresh({collect:2});const mat0=inv.mats[B.BRICK];
    const m2=drop('mats',10,0,{b:B.BRICK,n:7}),w=drop('weapon',4,2,{w:{id:'shotgun',rar:1,affix:null,lvl:0}});step(240);
    must(!hasLoot(m2)&&inv.mats[B.BRICK]===mat0+7&&hasLoot(w),'Stufe 2: '+[hasLoot(m2),inv.mats[B.BRICK]-mat0,hasLoot(w)]);
    DRONE_PICK2.add('probe');const p1=DRONE_PICK2.has('probe');DRONE_PICK2.delete('probe');
    r.push('Stufe 2: +7 Stein aus 10 m, Waffe bleibt, DRONE_PICK2 erweiterbar='+p1);
    /* Kisten: eine offen sichtbar, eine eingemauert, eine ausser Reichweite */
    fresh({collect:2});
    const cA=[AX+6,FY,AZ],cB=[AX-6,FY,AZ],cC=[AX,FY,AZ+16];
    const wall=t=>{for(const d of [[1,0,0],[-1,0,0],[0,0,1],[0,0,-1],[0,1,0]])setBlock(cB[0]+d[0],cB[1]+d[1],cB[2]+d[2],t);};
    for(const c of [cA,cB,cC])setBlock(c[0],c[1],c[2],B.CRATE);wall(B.BRICK);
    try{
      step(180);must(getB(...cA)===B.CRATE,'Stufe 2 öffnet Kisten');
      inv.gear.drone.lines.collect=3;let hooks=0;const h=()=>{hooks++;};on('crateOpen',h);
      const lt=loot.length;let n=0;while(getB(...cA)===B.CRATE&&n<240){step(1);n++;}
      step(240);HOOKS.crateOpen.pop();
      must(getB(...cA)===B.AIR&&getB(...cB)===B.CRATE&&getB(...cC)===B.CRATE&&hooks===1,'Kisten: sichtbar='+getB(...cA)+' eingemauert='+getB(...cB)+' fern='+getB(...cC)+' hooks='+hooks);
      r.push('Stufe 3: Kiste in 6 m nach '+f2(n*H)+' s geöffnet (Ereignis crateOpen 1×, Beute fällt heraus), eingemauerte und eine in 16 m bleiben zu');
    }finally{wall(B.AIR);for(const c of [cA,cB,cC])setBlock(c[0],c[1],c[2],B.AIR);}
    return r.join(' · ');
  });

  /* ---------- Wächter ---------- */
  const shots=(e,n)=>{const t=[];let hp=e.hp,i=0;while(t.length<n&&i<1500){step(1);i++;if(e.hp<hp){t.push([i*H,hp-e.hp]);hp=e.hp;}}return t;};
  T('wächter 1 / 2 / 3: takt, schaden, reichweite, sicht, verlangsamen',()=>{
    const r=[];
    fresh({});const e0=foe(0,-8);step(300);must(e0.hp===1e5,'schiesst ohne Wächter');
    fresh({guard:1});const e1=foe(0,-8),s1=shots(e1,3);
    must(s1.length===3&&s1.every(s=>s[1]===15)&&Math.abs(s1[1][0]-s1[0][0]-2)<.02&&Math.abs(s1[2][0]-s1[1][0]-2)<.02,'Stufe 1: '+JSON.stringify(s1));
    must(!(e1.slowT>0),'Stufe 1 verlangsamt');
    r.push('Stufe 1: 15 Schaden alle '+f2(s1[1][0]-s1[0][0])+' s');
    fresh({guard:1});const far=foe(0,-14),near=foe(9,0);step(150);
    must(far.hp===1e5&&near.hp<1e5,'Reichweite: 14 m='+(1e5-far.hp)+' 9 m='+(1e5-near.hp));r.push('trifft in 9 m, nicht in 14 m, nimmt den nächsten');
    fresh({guard:1});
    for(let y=0;y<5;y++)for(let dx=-2;dx<=2;dx++)setBlock(AX+dx,FY+y,AZ-4,B.BRICK);
    const hid=foe(0,-7);step(200);const hh=hid.hp;
    for(let y=0;y<5;y++)for(let dx=-2;dx<=2;dx++)setBlock(AX+dx,FY+y,AZ-4,B.AIR);
    step(30);must(hh===1e5&&hid.hp<1e5,'Sicht: hinter der Mauer '+(1e5-hh)+', danach '+(1e5-hid.hp));r.push('hinter einer Mauer kein Schuss, ohne Mauer sofort');
    fresh({guard:2});const e2=foe(0,-8),s2=shots(e2,3);
    must(Math.abs(s2[1][0]-s2[0][0]-1.2)<.02&&Math.abs(s2[2][0]-s2[1][0]-1.2)<.02&&s2.every(s=>s[1]===15)&&!(e2.slowT>0),'Stufe 2: '+JSON.stringify(s2));
    r.push('Stufe 2: alle '+f2(s2[1][0]-s2[0][0])+' s');
    fresh({guard:3});const e3=foe(0,-8),v0=espeed(Object.assign({},e3,{speed:2.7}));shots(e3,1);const sl=e3.slowT,v1=espeed(Object.assign({},e3,{speed:2.7}));
    inv.gear.drone.lines.guard=0;let n=0;while(e3.slowT>0&&n<300){step(1);n++;}
    must(n*H>1.4&&n*H<1.55,'Dauer der Verlangsamung: '+n*H);
    must(sl>1.4&&sl<=1.5&&v1<v0*.5,'Stufe 3: slowT='+sl+' tempo '+v0+' -> '+v1);
    fresh({guard:3});step(60);const boss=foe(6,0,{type:'boss',t2:1e9,t3:1e9,cd:1e9});shots(boss,1);const sb=boss.slowT;
    fresh({guard:3});step(60);const im=foe(-6,0,{v:1});shots(im,2);
    must(boss.hp<1e5&&sb>.7&&sb<=.8&&im.hp<1e5&&!(im.slowT>0),'Boss/Frost: '+[1e5-boss.hp,sb,1e5-im.hp,im.slowT]);
    r.push('Stufe 3: Treffer verlangsamt '+f2(sl)+' s (Tempo '+f1(v0)+' -> '+f1(v1)+' m/s), Boss '+f2(sb)+' s, Frost-Gegner wird getroffen, aber nicht verlangsamt');
    return r.join(' · ');
  });
  T('kills der drohne: punkte und erfahrung für den besitzer',()=>{
    fresh({guard:2});PR.lvl=1;PR.xp=0;
    const k0=G.kills,s0=G.score,x0=PR.xp;let by=null;const h=d=>{by=d.by;};on('myKill',h);
    const e=foe(0,-6,{hp:10,maxHp:10});let n=0;while(!e.dead&&n<300){step(1);n++;}HOOKS.myKill.pop();
    must(e.dead&&by===NET.id&&!HOOKS.myKill.includes(h)&&G.kills===k0+1&&G.score>s0&&PR.xp>x0,'Kill: '+[e.dead,by,G.kills-k0,G.score-s0,PR.xp-x0]);
    return 'Kill gehört Spieler '+by+' (Ereignis myKill): +1 Kill, +'+(G.score-s0)+' Punkte, +'+f1(PR.xp-x0)+' EP';
  });

  /* ---------- Späher ---------- */
  T('späher 1: elite-gegner und kisten im umkreis von 40 m auf der minikarte',()=>{
    const cr=[[AX+20,FY+3,AZ],[AX,FY+1,AZ-35],[AX+45,FY+3,AZ]];
    const dots=()=>{const l=[];fire('minimap',(x,z,col)=>l.push([x,z,col]));
      return [cr.map(c=>l.some(d=>d[2]==='#ffb23f'&&d[0]===c[0]+.5&&d[1]===c[2]+.5)?1:0).join(''),l.filter(d=>d[2]==='#a34dff').length,l.filter(d=>d[2]==='#ffb23f').every(d=>Math.hypot(d[0]-P.x,d[1]-P.z)<=40)];};
    for(const c of cr)setBlock(c[0],c[1],c[2],B.CRATE);
    try{
      fresh({});foe(0,-30,{elite:true});foe(0,45,{elite:true});foe(10,0);step(70);const a=dots();
      fresh({scout:1});foe(0,-30,{elite:true});foe(0,45,{elite:true});foe(10,0);step(70);const b=dots();
      setBlock(cr[0][0],cr[0][1],cr[0][2],B.AIR);const c=dots();
      P.dead=true;const d=dots();P.dead=false;
      must(a.join()==='000,0,true'&&b.join()==='110,1,true'&&c.join()==='010,1,true'&&d.join()==='000,0,true','Punkte: '+[a,b,c,d].join(' | '));
      return 'ohne Späher '+a.slice(0,2)+' · Stufe 1: Kisten in 20 m / 35 m / 45 m = '+b[0]+', '+b[1]+' Elite (30 m, nicht 45 m, kein gewöhnlicher), alle Punkte innerhalb 40 m · geöffnete Kiste verschwindet sofort ('+c[0]+') · Besitzer am Boden: '+d.slice(0,2);
    }finally{for(const c of cr)setBlock(c[0],c[1],c[2],B.AIR);}
  });
  T('späher 2: ziel im fadenkreuz markiert, +10 % schaden für alle',()=>{
    fresh({scout:1});const e0=foe(0,-15);step(40);must(!(e0.dMark>time),'Stufe 1 markiert');
    fresh({scout:2});const e=foe(0,-15),side=foe(8,-12);step(30);
    must(e.dMark>time&&!(side.dMark>time),'nicht markiert: '+e.dMark+' / '+time);
    const m=markers.get('dm1');must(m&&m.ent===e,'Marke fehlt');
    const hit=(q,by)=>{const h=q.hp;damageEnemy(q,100,false,0,0,by);return Math.round((h-q.hp)*100)/100;};
    const a=hit(e,1),b=hit(e,2),c=hit(e,-1),d=hit(side,1);
    must(a===110&&b===110&&c===110&&d===100,'Bonus: '+[a,b,c,d]);
    render();updateHUD(.03);const el2=m.el,txt=el2?el2.textContent:'',cls=el2?el2.className:'';
    must(el2&&txt.includes('markiert')&&cls.includes('dmk'),'Anzeige: '+txt+' / '+cls);
    /* anderes Ziel anvisieren: die Markierung wandert */
    yaw=Math.atan2(-8,12);step(20);
    must(side.dMark>time&&!(e.dMark>time)&&markers.get('dm1').ent===side,'wandert nicht: '+[side.dMark>time,e.dMark>time]);
    yaw=Math.PI;step(Math.round(4.3/H));render();updateHUD(.03);const exp=hit(side,1);
    must(exp===100&&!markers.has('dm1'),'läuft nicht ab: '+exp+' '+markers.has('dm1'));
    /* hinter einer Mauer wird nicht markiert */
    fresh({scout:2});for(let y=0;y<4;y++)for(let dx=-2;dx<=2;dx++)setBlock(AX+dx,FY+y,AZ-5,B.BRICK);
    const w=foe(0,-10);step(40);const wm=w.dMark>time;
    for(let y=0;y<4;y++)for(let dx=-2;dx<=2;dx++)setBlock(AX+dx,FY+y,AZ-5,B.AIR);
    must(!wm,'markiert durch die Mauer');
    return 'Gegner in 15 m im Fadenkreuz: e.dMark gesetzt, Marke "'+txt+'" · 100 Schaden von mir/Mitspieler/Geschütz = '+[a,b,c].join('/')+', am Nachbarn '+d+' · neues Ziel übernimmt die Markierung · 4 s nach dem Wegsehen wieder '+exp+' · nicht durch Mauern';
  });
  T('späher 3: warnt vor gegnern im rücken mit ton und pfeil',()=>{
    const hud=()=>{render();updateHUD(.03);return document.getElementById('droneWarn');};
    fresh({scout:2});foe(0,6);step(30);must(!hud().classList.contains('on'),'Stufe 2 warnt');
    fresh({scout:3});foe(0,-6);foe(6,-1);step(30);const front=hud().classList.contains('on');
    fresh({scout:3});let beeps=0;const old=SFX.droneWarn;SFX.droneWarn=()=>{beeps++;};
    try{
      foe(2,6);if(!AC)AC={currentTime:0};                           /* sfx() spielt nur mit Audio-Kontext */
      step(30);const w=hud(),on=w.classList.contains('on'),rot=w.querySelector('i').style.transform,a=DR.warnA;
      step(Math.round(5/H));const n=beeps;
      enemies=[];step(40);const off=!hud().classList.contains('on');
      foe(0,12);step(30);const farOn=hud().classList.contains('on');
      must(!front&&on&&Math.abs(Math.abs(a)-Math.PI)<.5&&off&&!farOn&&n>=2&&n<=3,'Warnung: '+[front,on,a,off,farOn,n]);
      return 'Gegner vorn und seitlich: kein Pfeil · 6 m im Rücken: Pfeil an ('+rot+'), Ton '+n+'× in 5,5 s (alle 2,5 s) · Gegner weg: Pfeil aus · 12 m im Rücken: noch keine Warnung';
    }finally{SFX.droneWarn=old;}
  });

  /* ---------- Träger ---------- */
  T('träger 1 / 2 / 3: platz für wurfgegenstände, medikit, schildzelle – droneCarries()',()=>{
    const cap=()=>[THROW_ORDER.map(throwMax).join('/'),medMax(),cellMax(),droneCarries()].join(' ');
    fresh({});const c0=cap();
    fresh({carry:1});const c1=cap();
    fresh({carry:2});const c2=cap();
    fresh({carry:3});const c3=cap();
    must(c0==='6/4/4 3 3 false'&&c1==='7/5/5 3 3 false'&&c2==='7/5/5 4 4 false'&&c3==='7/5/5 4 4 true','Obergrenzen: '+[c0,c1,c2,c3].join(' | '));
    /* der Platz ist echt: Automat und Beute füllen ihn */
    PR.shards=500;inv.throw.frag=6;PR.med=3;PR.cell=3;
    const b=[buyItem('frag'),buyItem('frag'),buyItem('med'),buyItem('med'),buyItem('cell')];
    must(b.join()==='true,false,true,false,true'&&inv.throw.frag===7&&PR.med===4&&PR.cell===4,'Automat: '+b+' '+[inv.throw.frag,PR.med,PR.cell]);
    P.dead=true;const dead=droneCarries();P.dead=false;
    inv.gear.drone.downT=5;const down=droneCarries();inv.gear.drone.downT=0;
    must(!dead&&!down,'droneCarries am Boden/zerstört: '+[dead,down]);
    /* Umverteilen nimmt den Zusatzplatz wieder weg */
    PR.shards=0;droneRespec();
    must(inv.throw.frag===6&&PR.med===3&&PR.cell===3&&PR.shards===40+80+140-30,'nach Umverteilen: '+[inv.throw.frag,PR.med,PR.cell,PR.shards]);
    return 'ohne: '+c0+' · Stufe 1: '+c1+' · Stufe 2: '+c2+' · Stufe 3: '+c3+' (Wurf je Sorte, Medikit, Zelle, droneCarries) · Automat füllt bis 7 Granaten/4 Medikits/4 Zellen · droneCarries() falsch, wenn der Besitzer am Boden liegt oder die Drohne zerstört ist · Umverteilen kürzt wieder auf 6/3/3';
  });

  /* ---------- Leben, Ausfall, Neuaufbau ---------- */
  T('60 leben: explosionen und feuer treffen sie, nach dem ausfall in 40 s zurück',()=>{
    const r=[];
    fresh({guard:1});needAmmo();step(60);
    const d=inv.gear.drone,q=me(),boom=(dmg,by,k)=>{d.hp=60;const h=d.hp;handleEv('boom',{x:q.x,y:q.y+.15,z:q.z,r:4,dmg,by,k:k||'',st:''});P.vx=P.vy=P.vz=0;return Math.round((h-d.hp)*10)/10;};
    const a=boom(30,0),b=boom(30,5),c=boom(30,1),e=boom(30,5,'barrel'),f=boom(0,0);
    must(a===30&&b===0&&c===9&&e===30&&f===0,'Explosionen: '+[a,b,c,e,f]);
    r.push('Explosion mit 30 Schaden direkt an der Drohne: vom Gegner −'+a+', vom Mitspieler −'+b+', eigene −'+c+', Fass −'+e);
    d.hp=60;handleEv('boom',{x:q.x+3,y:q.y+.15,z:q.z,r:4,dmg:40,by:0,k:''});P.vx=P.vy=P.vz=0;const edge=60-d.hp;
    must(Math.abs(edge-40*(1-3/4.5))<.5,'Rand: '+edge);r.push('3 m daneben (Radius 4): −'+f1(edge)+' von 40');
    /* Feuerfläche unter dem Spieler */
    fresh({});const d2=inv.gear.drone;onFire({x:P.x,y:P.y,z:P.z,r:3,t:8,by:0,m:1});step(60);const burn=60-d2.hp;fires=[];
    onFire({x:P.x,y:P.y,z:P.z,r:3,t:8,by:1,m:1});const h1=d2.hp;step(60);const burn2=h1-d2.hp;fires=[];P.burnT=0;
    must(Math.abs(burn-14)<.5&&Math.abs(burn2-8)<.5,'Feuer: '+burn+' / '+burn2);
    r.push('Feuer: −'+f1(burn)+' Leben/s (Gegner), −'+f1(burn2)+' (eigenes)');
    /* Ausfall */
    fresh({guard:1});needAmmo();step(30);const d3=inv.gear.drone,q3=me();
    handleEv('boom',{x:q3.x,y:q3.y+.15,z:q3.z,r:5,dmg:400,by:0,k:''});P.vx=P.vy=P.vz=0;
    must(d3.hp===0&&d3.downT===40&&!me()&&(playerFlags()&FLAG.DRONE_OFF)&&(playerFlags()&FLAG.DRONE),'kein Ausfall: '+JSON.stringify(d3)+' fl='+playerFlags());
    resetPlayer(AX+.5,FY,AZ+.5);P.hp=1e6;
    const en=foe(0,-6),am=drop('ammo',5,0);step(300);
    must(en.hp===1e5&&hasLoot(am)&&!droneActive()&&!me(),'arbeitet zerstört weiter: '+[1e5-en.hp,hasLoot(am)]);
    handleEv('boom',{x:P.x+.5,y:P.y+3,z:P.z,r:5,dmg:400,by:0,k:''});P.vx=P.vy=P.vz=0;P.x=AX+.5;P.z=AZ+.5;
    let t=5;while(!droneUp()&&t<60){step(1,1/30);t+=1/30;}
    must(Math.abs(t-40)<.1&&d3.hp===60&&d3.downT===0&&!(playerFlags()&FLAG.DRONE_OFF),'Neuaufbau: '+t+' '+JSON.stringify(d3));
    step(240);must(en.hp<1e5&&!hasLoot(am)&&me(),'arbeitet nach dem Neuaufbau nicht');
    r.push('400 Schaden: ausgefallen (hp 0, downT 40, FLAG.DRONE_OFF), kein Schuss und kein Sammeln · nach '+f1(t)+' s zurück mit 60 Leben, schiesst und sammelt wieder');
    delete inv.weapons.rifle;
    return r.join(' · ');
  });
  T('besitzer am boden: die drohne ruht',()=>{
    fresh({guard:2,collect:1,scout:3,carry:3});needAmmo();
    const en=foe(0,-6),am=drop('ammo',5,0);
    P.dead=true;P.respawnT=1e9;step(240);const q=me(),qy=q?q.y-P.y:9;
    must(en.hp===1e5&&hasLoot(am)&&q&&q.rest&&q.y<P.y+.5&&!droneCarries()&&!(en.dMark>time),'ruht nicht: '+[1e5-en.hp,hasLoot(am),q&&q.rest,q&&q.y-P.y]);
    const fl=playerFlags();render();updateHUD(.03);const chip=document.getElementById('abDrone').textContent;
    P.dead=false;P.respawnT=0;step(200);
    must(en.hp<1e5&&!hasLoot(am)&&!me().rest&&me().y>P.y+2,'steht nicht wieder auf');
    delete inv.weapons.rifle;
    return 'tot/am Boden: kein Schuss, kein Sammeln, keine Markierung, gelandet neben dem Körper (+'+f2(qy)+' m), Chip "'+chip+'", fl='+fl+' · wieder auf den Beinen: arbeitet weiter';
  });

  /* ---------- Spielstand ---------- */
  T('spielstand: besitz, ausbau, leben, neuaufbau, zusatzplatz',()=>{
    fresh({collect:2,guard:1,carry:1});inv.gear.drone.hp=37;inv.throw.frag=7;inv.throw.molotov=5;inv.gear.glider=1;step(3);
    const d=JSON.parse(JSON.stringify(snapshotGame()));
    must(JSON.stringify(d.ext.gear.drone.l)==='[2,1,0,1]'&&d.ext.gear.glider===1,'ext.gear='+JSON.stringify(d.ext.gear));
    newRun(d.seed);const leer=JSON.stringify(inv.gear);restoreGame(d);
    const a=JSON.stringify(inv.gear.drone),th=[inv.throw.frag,inv.throw.molotov];
    must(leer==='{}'&&a==='{"lines":{"collect":2,"guard":1,"scout":0,"carry":1},"hp":37,"downT":0}'&&th.join()==='7,5'&&inv.gear.glider===1,'geladen: '+leer+' '+a+' '+th);
    /* zerstört gespeichert */
    inv.gear.drone.hp=0;inv.gear.drone.downT=23.4;const d2=JSON.parse(JSON.stringify(snapshotGame()));newRun(d.seed);restoreGame(d2);
    const b=JSON.stringify(inv.gear.drone);must(inv.gear.drone.downT===23.4&&inv.gear.drone.hp===0&&(playerFlags()&FLAG.DRONE_OFF),'zerstört geladen: '+b);
    /* kaputte und manipulierte Stände */
    const r=[];
    for(const bad of [null,1,'x',[1,2],{},{l:'abc'},{l:[3,3,3,3],hp:1e9,dt:-5},{l:[9,-4,NaN,{}],hp:'a',dt:1e9},{l:[1,1],hp:0,dt:null,t:[9,9]},{l:[0,0,0,3],t:{frag:999,molotov:'x'}}]){
      const e=JSON.parse(JSON.stringify(d));e.ext.gear.drone=bad;
      try{newRun(e.seed);restoreGame(e);step(2);}catch(x){r.push('WURF bei '+JSON.stringify(bad)+': '+x.message);continue;}
      const g=inv.gear.drone;
      if(g){
        must(droneTotal()<=6&&DRONE_ORDER.every(k=>Number.isInteger(g.lines[k])&&g.lines[k]>=0&&g.lines[k]<=3)&&g.hp>=0&&g.hp<=60&&g.downT>=0&&g.downT<=40&&inv.throw.frag<=throwMax('frag'),'ungültig geladen: '+JSON.stringify(bad)+' -> '+JSON.stringify(g)+' frag='+inv.throw.frag);
        r.push(JSON.stringify(bad)+' -> '+DRONE_ORDER.map(k=>g.lines[k]).join('')+'/'+g.hp+'/'+g.downT);
      }else r.push(JSON.stringify(bad)+' -> keine');
    }
    must(!r.some(q=>q.startsWith('WURF')),r.join(' ; '));
    const alt=JSON.parse(JSON.stringify(d));alt.gen=-1;newRun(alt.seed);restoreGame(alt);const c=droneLv('collect');
    const ohne=JSON.parse(JSON.stringify(d));delete ohne.ext;newRun(ohne.seed);restoreGame(ohne);const e=!!inv.gear.drone;
    must(c===2&&!e,'alte Welt/ohne ext: '+c+' '+e);
    newRun(d.seed);restoreGame(d);G.interT=1e9;
    for(let dz=-22;dz<=22;dz++)for(let dx=-22;dx<=22;dx++)if(getB(AX+dx,PY,AZ+dz)!==B.BRICK)setBlock(AX+dx,PY,AZ+dz,B.BRICK);
    return 'ext.gear.drone='+JSON.stringify(d.ext.gear.drone)+' · neuer Lauf '+leer+' · geladen '+a+', Granaten '+th.join('/')+' · zerstört geladen '+b+' · alte Welt behält den Ausbau · kaputt: '+r.join(' ; ');
  });

  /* ---------- Anzeige, Modell, Ton ---------- */
  T('anzeige und modell',()=>{
    fresh(null);step(60);pitch=1.2;yaw=-.6;step(30);render();const n0=batOpaque.n/BOX_STRIDE,g0=batGlow.n/BOX_STRIDE;
    fresh({guard:2,scout:1});step(60);pitch=1.2;yaw=-.6;step(30);render();updateHUD(.03);const n1=batOpaque.n/BOX_STRIDE,g1=batGlow.n/BOX_STRIDE;
    const ab=document.getElementById('abDrone'),t1=ab.textContent,dot=ab.querySelector('b').style.background;
    must(n1>=n0+15&&g1>g0&&!ab.classList.contains('hidden')&&t1==='Drohne 60','Modell/Chip: '+[n0,n1,g0,g1,t1]);
    inv.gear.drone.hp=22;inv.gear.drone.downT=0;updateHUD(.03);const t2=ab.textContent,w2=ab.querySelector('i').style.width;
    inv.gear.drone.downT=17.2;inv.gear.drone.hp=0;step(2);render();updateHUD(.03);const t3=ab.textContent,n3=batOpaque.n/BOX_STRIDE,cd=ab.classList.contains('cd');
    must(t2==='Drohne 22'&&w2==='37%'&&t3==='Drohne 18 s'&&cd&&n3<n1,'Chip: '+[t2,w2,t3,cd,n3,n1]);
    pitch=0;yaw=0;
    const snd=['droneShot','droneHit','droneDown','droneUp','droneWarn','droneMark','droneBeam'].filter(k=>typeof SFX[k]==='function').length;
    must(snd===7,'Töne fehlen: '+snd);
    fire('frame',.016);
    openInventory('gear');const st=document.querySelector('#inv .gear-state').textContent;closeInventory();
    return 'Modell: '+(n1-n0)+' Quader und '+(g1-g0)+' Leuchtquader mehr im Bild · Chip "'+t1+'" (Punkt '+dot+'), verletzt "'+t2+'" Balken '+w2+', zerstört "'+t3+'" ohne Modell · 7 Töne, Surren läuft ohne Fehler · Geräte-Reiter zeigt "'+st+'"';
  });
  T('automat: nicht in modi mit aufträgen · giveDrone()',()=>{
    const m=G.mode;G.mode='expedition';fire('reset');const a=SHOP.some(q=>q.k==='drone');
    G.mode=m;fire('reset');const b=SHOP.filter(q=>q.k==='drone').length;
    inv.gear={};const g1=giveDrone(),g2=giveDrone();
    must(!a&&b===1&&g1&&!g2&&droneOwn(),'Automat: '+[a,b,g1,g2]);
    return 'expedition: im Automaten='+a+' · '+m+': '+b+'× · giveDrone() ohne Drohne='+g1+', mit='+g2;
  });

  /* ---------- Mehrspieler ---------- */
  let out=[];const fake={readyState:1,send:s=>out.push(JSON.parse(s)),close(){}};
  const gx=()=>P.x+6,gz=()=>P.z-3;
  const gst=(fl,yw)=>onNetMessage({t:'p',from:2,d:[gx(),P.y,gz(),yw===undefined?.7:yw,-.1,'rifle',fl,80,0,0,3,0]});
  const q=(k,d)=>onNetMessage({t:'q',from:2,k,d});
  const evs=k=>out.filter(m=>m.t==='e'&&m.k===k);
  T('host: sieht die drohne des gastes an der richtigen stelle, schnappschuss wird nicht grösser',()=>{
    fresh(null);
    NET.mode='host';NET.id=1;NET.ws=fake;
    onNetMessage({t:'join',from:2,name:'Gast'});must(NET.players.size===1,'kein Gast');
    const boxes=()=>{step(40);render();return batOpaque.n/BOX_STRIDE;};
    gst(0);out=[];NET.snapT=0;const n0=boxes();const s0=out.filter(m=>m.t==='s').pop();
    gst(FLAG.DRONE);const n1=boxes(),g=NET.players.get(2),p=DR.pos.get(2);
    must(p&&n1>=n0+15,'Drohne des Gastes fehlt: '+[n0,n1]);
    const ex=[g.x+Math.cos(.7)*.95-Math.sin(.7)*1.6,g.y+2.25,g.z-Math.sin(.7)*.95-Math.cos(.7)*1.6],err=Math.hypot(p.x-ex[0],p.y-ex[1],p.z-ex[2]);
    must(err<.03,'Stelle falsch: '+err);
    gst(FLAG.DRONE|FLAG.CROUCH);step(40);const pc=DR.pos.get(2).y-g.y;
    gst(FLAG.DRONE|FLAG.DEAD|FLAG.DOWN);step(40);const pd=DR.pos.get(2),rest=pd.rest,py=pd.y-g.y;
    gst(FLAG.DRONE|FLAG.DRONE_OFF);const n2=boxes(),gone=!DR.pos.has(2);
    must(Math.abs(pc-1.6)<.03&&rest&&py<.3&&gone&&n2<n1,'Zustände: '+[pc,rest,py,gone,n2]);
    inv.gear.drone={lines:LV({guard:3}),hp:60,downT:0};gst(FLAG.DRONE);out=[];NET.snapT=0;step(8);
    const s1=out.filter(m=>m.t==='s').pop();
    must(s0&&s1&&s1.p[0].length===s0.p[0].length&&s1.p[1].length===s0.p[1].length&&JSON.stringify(Object.keys(s1.g[6]))===JSON.stringify(Object.keys(s0.g[6])),'Schnappschuss wächst');
    must((s1.p[0][7]&FLAG.DRONE)&&(s1.p[1][7]&FLAG.DRONE)&&!(s0.p[0][7]&FLAG.DRONE),'Flags im Schnappschuss: '+s1.p[0][7]+' '+s1.p[1][7]);
    const cfg=evs('dcfg').pop();must(cfg&&cfg.d.by===1&&cfg.d.l===dronePack(),'Ausbau des Hosts nicht gemeldet');
    return 'Quader ohne/mit/zerstört: '+[n0,n1,n2].join('/')+' · Stelle stimmt auf '+f2(err)+' m (rechts der Blickrichtung .7, +2.90) · geduckt +'+f2(pc)+' · Gast am Boden: gelandet (+'+f2(py)+') · Schnappschuss: je Spieler '+s1.p[0].length+' Felder wie vorher, Zusatzlast '+JSON.stringify(s1.g[6])+' = '+JSON.stringify(s0.g[6])+', fl Host '+s1.p[0][7]+' Gast '+s1.p[1][7]+' · Ausbau als Ereignis dcfg l='+cfg.d.l;
  });
  T('host: wünsche des gastes (hit, dcfg, dshot, dmark) werden geprüft',()=>{
    const r=[];
    inv.gear={};enemies=[];const e=foe(6,-8),far=foe(6,-62),e2=foe(8,-6);gst(FLAG.DRONE);step(3);
    /* ohne gemeldeten Ausbau: weder Verlangsamung noch Markierung */
    out=[];q('dshot',{id:e.id,s:1});q('dmark',{id:e.id});
    must(!evs('dshot').length&&!evs('dmark').length&&!(e.slowT>0)&&!(e.dMark>time),'ohne Ausbau angenommen');r.push('ohne gemeldeten Ausbau abgelehnt');
    q('dcfg',{l:droneCfgOk(0)&&(3<<2|3<<4)});must(DR.cfg.get(2)===(3<<2|3<<4)&&evs('dcfg').some(m=>m.d.by===2),'dcfg nicht übernommen');
    q('dcfg',{l:255});q('dcfg',{l:(3|3<<2|1<<4)});must(DR.cfg.get(2)===(3<<2|3<<4),'dcfg ungültig/zu schnell übernommen: '+DR.cfg.get(2));
    r.push('dcfg: gültig übernommen und weitergemeldet, 12 Stufen (255) und Wiederholung nach 0 s abgelehnt');
    /* Schuss: normaler Treffer plus dshot */
    out=[];const hp=e.hp;q('hit',{id:e.id,d:15,h:0,x:0,z:-1});q('dshot',{id:e.id,s:1});
    must(e.hp===hp-15&&e.slowT>1.4&&evs('dshot').length===1&&evs('dshot')[0].d.by===2,'Schuss: '+[hp-e.hp,e.slowT,evs('dshot').length]);
    for(let i=0;i<10;i++)q('dshot',{id:e2.id,s:1});
    must(evs('dshot').length===1&&!(e2.slowT>0),'Takt nicht geprüft: '+evs('dshot').length);
    step(50);q('dshot',{id:far.id,s:1});must(!(far.slowT>0),'Reichweite nicht geprüft');
    q('dshot',{id:e2.id,s:0});must(!(e2.slowT>0)&&evs('dshot').length===2,'s=0 verlangsamt');
    r.push('dshot: Treffer −15, verlangsamt '+f2(e.slowT)+' s, 10 Wünsche in einem Schritt = 1 Ereignis, 59 m entfernt abgelehnt, s=0 ohne Verlangsamung');
    /* Kill durch die Drohne des Gastes gehört dem Gast */
    const weak=foe(7,-7,{hp:10,maxHp:10});out=[];q('hit',{id:weak.id,d:15,h:0,x:0,z:-1});
    const k=evs('kill').pop();must(k&&k.d.by===2&&weak.dead,'Kill: '+JSON.stringify(k&&k.d));r.push('Kill geht an Spieler '+k.d.by);
    /* Markierung */
    out=[];q('dmark',{id:e.id});const h1=e.hp;damageEnemy(e,100,false,0,0,1);
    must(e.dMark>time&&e.dMarkBy===2&&evs('dmark').length===1&&Math.abs(h1-e.hp-110)<1e-6&&markers.has('dm2'),'dmark: '+[e.dMark>time,evs('dmark').length,h1-e.hp]);
    step(20);q('dmark',{id:e2.id});must(e2.dMark>time&&!(e.dMark>time)&&markers.get('dm2').ent===e2,'Markierung wandert nicht');
    step(20);q('dmark',{id:far.id});must(!(far.dMark>time),'dmark ausser Reichweite');
    r.push('dmark: +10 % ('+f1(h1-e.hp)+'), ein Ziel je Späher, 59 m entfernt abgelehnt');
    /* Drohne zerstört oder Besitzer am Boden: keine Wünsche mehr */
    for(const fl of [FLAG.DRONE|FLAG.DRONE_OFF,FLAG.DRONE|FLAG.DEAD|FLAG.DOWN,0]){
      gst(fl);step(60);out=[];e.slowT=0;e.dMark=0;e2.dMark=0;q('dshot',{id:e.id,s:1});q('dmark',{id:e.id});
      must(!evs('dshot').length&&!evs('dmark').length&&!(e.slowT>0)&&!(e.dMark>time),'Wunsch mit fl='+fl+' angenommen');
    }
    r.push('zerstört, am Boden oder ohne Drohne: abgelehnt');
    gst(FLAG.DRONE);step(3);
    return r.join(' · ');
  });
  T('host: kaputte nutzdaten werfen keine ausnahme',()=>{
    const bad=[null,undefined,0,'x',[],[1,2,3],{},{id:null},{id:'1'},{id:{}},{id:[1]},{id:NaN},{id:1e300},{id:-1},{l:null},{l:'7'},{l:1.5},{l:-1},{l:1e9},{l:{}},{l:[1]},{l:NaN},
      {id:enemies[0]&&enemies[0].id,s:{}},{id:enemies[0]&&enemies[0].id,s:'1'},{by:1,l:3},{__proto__:null},{id:Infinity,s:1,l:Infinity}];
    const r=[],cfg=DR.cfg.get(2),n=enemies.length;let cnt=0;
    for(const k of ['dcfg','dshot','dmark','hit','pick','open'])for(const d of bad){
      step(1);cnt++;
      try{onNetMessage({t:'q',from:2,k,d});}catch(e){r.push(k+' '+JSON.stringify(d)+': '+e.message);}
    }
    for(const fl of ['x',{},1e300,-1,null,[],FLAG.DRONE|FLAG.DRONE_OFF|FLAG.DEAD,255])for(const yw of [0,1e9,-1e9]){
      try{onNetMessage({t:'p',from:2,d:[gx(),P.y,gz(),yw,0,'rifle',fl,80,0,0,3,0]});step(2);render();updateHUD(.03);cnt++;}catch(e){r.push('p fl='+JSON.stringify(fl)+' yaw='+yw+': '+e.message);}
    }
    try{onNetMessage({t:'q',from:9,k:'dshot',d:{id:1,s:1}});onNetMessage({t:'leave',from:2});step(3);render();}catch(e){r.push('leave: '+e.message);}
    must(!r.length,r.join(' ; '));
    must(DR.cfg.size===1&&!DR.pos.has(2)&&!DR.st.has(2)&&enemies.length===n,'Zustand nach dem Verlassen: '+[DR.cfg.size,DR.pos.has(2),DR.st.has(2)]);
    return cnt+' kaputte Wünsche und Zustände ohne Ausnahme, Ausbau des Gastes unverändert ('+cfg+') · nach dem Verlassen ist sein Zustand weg';
  });
  T('koop: am boden ruht die eigene drohne (echter ablauf über goDown)',()=>{
    onNetMessage({t:'join',from:2,name:'Gast'});gst(0);
    inv.gear.drone={lines:LV({guard:2,carry:3}),hp:60,downT:0};enemies=[];step(30);
    const c0=droneCarries();P.hp=1;damagePlayer(50,P.x,P.z,true);
    must(CO.down&&P.dead,'geht nicht zu Boden');
    const en=foe(0,-6);step(200);const fl=playerFlags(),rest=me()&&me().rest;
    must(c0&&en.hp===1e5&&rest&&!droneCarries()&&!droneActive()&&(fl&FLAG.DRONE)&&(fl&FLAG.DOWN),'ruht nicht: '+[c0,1e5-en.hp,rest,fl]);
    CO.down=false;P.dead=false;P.downT=0;P.respawnT=0;P.hp=1e6;UI.banner.classList.remove('show');step(200);
    must(en.hp<1e5&&droneCarries(),'arbeitet nach dem Aufheben nicht');
    onNetMessage({t:'leave',from:2});
    return 'am Boden: fl='+fl+', kein Schuss, droneCarries falsch, Drohne gelandet · aufgehoben: schiesst wieder';
  });
  T('als gast: eigene drohne arbeitet über wünsche, ereignisse des hosts kommen an',()=>{
    const r=[];
    fresh({guard:3,scout:2});needAmmo();
    NET.players.clear();NET.mode='client';NET.id=2;NET.ready=true;NET.ws=fake;DR.pos.clear();DR.sent=-1;DR.cfgT=0;
    const g=[G.wave,0,0,10,G.dayT,0,{}],ti=ENEMY_TYPES.indexOf('walker');
    const snap=(fl,es)=>onNetMessage({t:'s',p:[[1,P.x-5,P.y,P.z-4,.3,0,'rifle',fl,90,0,0,2,0]],e:es||[[7,ti,P.x,P.y,P.z-8,0,100,0],[8,ti,P.x+9,P.y,P.z+30,0,100,0]],g});
    snap(FLAG.DRONE);out=[];
    const am=drop('ammo',5,0);NET.sendT=0;step(90);
    const qs=k=>out.filter(m=>m.t==='q'&&m.k===k);
    const hit=qs('hit')[0],sh=qs('dshot')[0],cf=qs('dcfg'),mk=qs('dmark')[0],pk=qs('pick')[0],pm=out.filter(m=>m.t==='p').pop();
    must(hit&&hit.d.id===7&&hit.d.d===15&&sh&&sh.d.id===7&&sh.d.s===1,'Schuss als Wunsch fehlt: '+JSON.stringify([hit,sh]));
    must(cf.length===1&&cf[0].d.l===dronePack()&&mk&&mk.d.id===7&&pk&&pk.d.id===am,'Wünsche: '+JSON.stringify([cf,mk,pk]));
    must(pm&&(pm.d[6]&FLAG.DRONE)&&!(pm.d[6]&FLAG.DRONE_OFF)&&hasLoot(am),'Zustand: '+JSON.stringify(pm&&pm.d));
    r.push('Wünsche: hit {id 7, d 15}, dshot {s 1}, dcfg {l '+cf[0].d.l+'} einmal, dmark, pick · eigener Zustand fl='+pm.d[6]+' · Beute bleibt bis zur Antwort des Hosts');
    /* Host mit Drohne: Stelle, Leuchtpunkt, Schuss, Markierung */
    const h=NET.players.get(1),p=DR.pos.get(1);must(h&&p,'Drohne des Hosts fehlt');
    const ex=[h.x+Math.cos(.3)*.95-Math.sin(.3)*1.6,h.y+2.25,h.z-Math.sin(.3)*.95-Math.cos(.3)*1.6],err=Math.hypot(p.x-ex[0],p.y-ex[1],p.z-ex[2]);
    must(err<.03,'Stelle der Host-Drohne: '+err);
    onNetMessage({t:'e',k:'dcfg',d:{by:1,l:3<<4}});must(droneTop(DR.cfg.get(1))==='scout','Leuchtpunkt: '+DR.cfg.get(1));
    const t0=tracers.length;onNetMessage({t:'e',k:'dshot',d:{by:1,id:7}});const t1=tracers.length;
    onNetMessage({t:'e',k:'dshot',d:{by:2,id:7}});const t2=tracers.length;
    onNetMessage({t:'e',k:'dmark',d:{by:1,id:8}});const m=markers.get('dm1');
    must(t1===t0+1&&t2===t1&&m&&m.ent&&m.ent.id===8,'Ereignisse: '+[t0,t1,t2,!!m]);
    snap(FLAG.DRONE,[[7,ti,P.x,P.y,P.z-8,0,100,0]]);fire('hudSlow');must(!markers.has('dm1'),'Marke bleibt nach dem Verschwinden des Gegners');
    r.push('Host-Drohne auf '+f2(err)+' m an der richtigen Stelle, Leuchtpunkt aus dcfg, Schuss als Leuchtspur (eigener nicht doppelt), Marke folgt dem Gegner und verschwindet mit ihm');
    /* kaputte Ereignisse und Schnappschüsse */
    const bad=[null,0,'x',[],{},{by:null},{by:'1',id:7},{by:1},{by:1,id:'7'},{by:1,id:{}},{by:{},id:7},{by:1e300,id:7},{by:NaN,id:NaN},{by:1,l:'x'},{by:1,l:999},{by:1,l:-3},{by:-5,l:1.5},{by:1,id:99999},{by:99,id:7}],er=[];
    for(const k of ['dcfg','dshot','dmark','boom'])for(const d of bad){
      try{onNetMessage({t:'e',k,d});step(1);render();updateHUD(.03);}catch(e){er.push(k+' '+JSON.stringify(d)+': '+e.message);}
    }
    for(const row of [[1,P.x-5,P.y,P.z,'a',{},'rifle','32',90,0,0,2],[1,P.x-5,P.y,P.z,1e999,-1e9,null,1e300,0,0,0,0],[3,P.x-5,P.y,P.z,0,0,'pick',-1,90,0,0,2],[4,P.x,P.y+4,P.z,7,2,'rifle',FLAG.DRONE|FLAG.CROUCH|FLAG.GLIDE,90,0,0,2],[5,P.x,P.y,P.z,0,0,'rifle',FLAG.DRONE|FLAG.DEAD,90,0,0,2]]){
      try{onNetMessage({t:'s',p:[row],e:[],g});step(2);render();updateHUD(.03);fire('frame',.016);}catch(e){er.push('s '+JSON.stringify(row)+': '+e.message);}
    }
    must(!er.length,er.join(' ; '));must(DR.cfg.get(1)===(3<<4),'kaputtes dcfg übernommen: '+DR.cfg.get(1));
    r.push((bad.length*4+5)+' kaputte Ereignisse und Schnappschüsse ohne Ausnahme');
    /* eigener Ausfall als Gast: Explosion des Hosts trifft nicht, eine feindliche schon */
    snap(0,[]);step(5);const d=inv.gear.drone,c=dronePos(2);
    onNetMessage({t:'e',k:'boom',d:{x:c[0],y:c[1],z:c[2],r:4,dmg:50,by:1,k:'',st:''}});const h1=d.hp;
    onNetMessage({t:'e',k:'boom',d:{x:c[0],y:c[1],z:c[2],r:5,dmg:300,by:0,k:'',st:''}});P.vx=P.vy=P.vz=0;P.hp=1e6;NET.sendT=0;out=[];step(6);
    const pm2=out.filter(m=>m.t==='p').pop();
    must(h1===60&&d.downT>39&&pm2&&(pm2.d[6]&FLAG.DRONE_OFF),'Ausfall als Gast: '+[h1,d.downT,pm2&&pm2.d[6]]);
    r.push('Explosion des Hosts trifft die eigene Drohne nicht, eine feindliche zerstört sie: fl='+pm2.d[6]);
    PR.shards=200;inv.gear={};const buy=buyItem('drone');r.push('Kauf als Gast='+buy);must(buy,'Kauf als Gast');
    NET.mode='solo';NET.id=1;NET.ws=null;NET.players.clear();NET.ready=false;DR.pos.clear();DR.cfg.clear();delete inv.weapons.rifle;
    return r.join(' · ');
  });
  T('lauf zurücksetzen',()=>{
    fresh({guard:1,scout:2});foe(0,-8);step(60);DR.cfg.set(3,5);
    newRun(worldSeed);
    must(!inv.gear.drone&&!DR.pos.size&&!DR.cfg.size&&!DR.mk.size&&!markers.size&&SHOP.filter(q=>q.k==='drone').length===1&&!(playerFlags()&FLAG.DRONE),'Reset unvollständig');
    return 'gerät='+JSON.stringify(inv.gear)+' positionen='+DR.pos.size+' ausbau='+DR.cfg.size+' marken='+markers.size+' fl='+playerFlags();
  });
  o.textContent=L.join('\n')+'\nJS-FEHLER:\n'+__err.join('\n');
},800));
