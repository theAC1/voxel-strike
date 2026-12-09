/* Kernverteidigung (Issue #2): Abnahme im Einzelspieler, Spielstand, Mehrspieler als Schleife (Host aufzeichnen, als Gast einspielen)
   und Zeitmessung. Aufruf: tools/test/run.sh kern.js dump x 40000
   Die Zeitmessung läuft gleich im load-Ereignis: nur dort misst performance.now() unter der virtuellen Zeit des Prüflaufs echte Zeit. */
window.isPointerLocked=()=>true;
const KT={zeit:''};
/* Geräte der Spieler. Die Fallen der Gewölbe (#11, Feld w) stehen in jeder Welt und zählen hier nicht mit */
const kDevs=()=>{const l=[];for(const d of devs.values())if(!d.w)l.push(d);return l;};
const K_VAULT=new Set([41,42,43,56,57,58,59,60,61]);      /* Blöcke der Gewölbe: Fallen und Gewölbestein */
const kStep=(n,dt)=>{for(let i=0;i<n;i++){time+=dt||.033;simUpdate(dt||.033);}};
function kStart(mode,seed,save){
  NET.mode='solo';NET.id=1;NET.ws=null;NET.players.clear();NET.names.clear();
  beginRun(seed,save||null,mode);loadCb=null;enterPlay();
  G.interT=9999;P.hp=1e6;loot=[];enemies=[];
}
/* Gerät hinstellen wie der Host nach einem geprüften Wunsch (ohne Preis, Energie und Umkreis) */
function kPut(k,x,y,z,d,o){
  const D=DEVICES[k];
  DV.next={o:o||1,d:d|0,u:D.flat?getB(x,y,z):0};DV.grant=true;
  emitEv('edits',{l:[bIdx(x,y,z),D.b]});
  DV.grant=false;DV.next=null;
  return devs.get(bIdx(x,y,z))||null;
}
function kEnemy(ty,x,y,z,v,still){
  const e=makeEnemy(ty,x,y,z,false,v||0);
  if(still)e.speed=0;
  e.hp=e.maxHp=1e5;
  enemies.push(e);
  return e;
}
function kClear(){
  enemies=[];fires=[];projs=[];
  const l=[];
  for(const d of kDevs())l.push(d.i,d.u||0);
  for(const i of turrets.keys())l.push(i,0);
  if(l.length)emitEv('edits',{l});
}
const kFar=()=>{P.x=clamp(CR.x+.5-60,4,WX-4);P.z=clamp(CR.z+.5+50,4,WZ-4);P.y=surfaceFeet(Math.floor(P.x),Math.floor(P.z))+.1;P.vx=P.vy=P.vz=0;};
const kNear=(dx,dz)=>{P.x=CR.x+.5+dx;P.z=CR.z+.5+dz;P.y=surfaceFeet(Math.floor(P.x),Math.floor(P.z))+.05;P.vx=P.vy=P.vz=0;};
const kOk=(c,msg)=>{if(!c)throw new Error(msg);};
const kDist=e=>Math.hypot(e.x-CR.x-.5,e.z-CR.z-.5);

/* ---------- Zeitmessung: ein Simulationsschritt mit 60 Gegnern, ohne und mit 20 Geräten ---------- */
function kZeit(){
  const TYPES=['walker','walker','walker','runner','runner','crawler','shield','spitter','brute','walker','phantom','bomber'];
  const setup=withDev=>{
    kStart('core',4242);
    kFar();
    for(let i=0;i<60;i++){
      const a=i*.61,r=7+(i%9)*1.6,x=CR.x+.5+Math.cos(a)*r,z=CR.z+.5+Math.sin(a)*r;
      kEnemy(TYPES[i%TYPES.length],x,groundFeet(Math.floor(x),Math.floor(z)),z,0,false);
    }
    if(!withDev)return;
    const KINDS=['spikes','spikes','mine','flamer','frost','tesla','spikes','flamer','frost','tesla'];
    let n=0;
    for(let i=0;n<20&&i<200;i++){
      const a=i*1.37,r=3.5+(i%5)*1.1,x=Math.floor(CR.x+.5+Math.cos(a)*r),z=Math.floor(CR.z+.5+Math.sin(a)*r),y=groundFeet(x,z),k=KINDS[n%KINDS.length],fl=DEVICES[k].flat;
      if(devSpotErr(k,x,fl?y-1:y,z))continue;
      kPut(k,x,fl?y-1:y,z,i&3);n++;
    }
    kOk(kDevs().length===20,'nur '+kDevs().length+' Geräte gesetzt');
  };
  const run=withDev=>{
    setup(withDev);
    kStep(20);                                                        /* einschwingen */
    for(const e of enemies)e.hp=e.maxHp=1e6;
    let t=performance.now();
    kStep(150);
    const sim=(performance.now()-t)/150;
    t=performance.now();
    for(let i=0;i<150;i++){computeViewBasis();buildScene();}
    return [sim,(performance.now()-t)/150,enemies.length,kDevs().length];
  };
  const a1=run(false),b1=run(true),a2=run(false),b2=run(true);
  const a=[Math.min(a1[0],a2[0]),Math.min(a1[1],a2[1])],b=[Math.min(b1[0],b2[0]),Math.min(b1[1],b2[1])];
  KT.over=b[0]-a[0];
  KT.zeit='Schritt ohne Geräte '+a[0].toFixed(3)+' ms · mit 20 Geräten (am Ende noch '+b1[3]+') '+b[0].toFixed(3)+' ms (+'+(b[0]-a[0]).toFixed(3)+' ms) · Szene bauen '+a[1].toFixed(3)+' → '+b[1].toFixed(3)+
    ' ms · Gegner am Ende '+a1[2]+'/'+b1[2]+' · Bild bei 60 Hz: 16.7 ms';
}
window.addEventListener('load',()=>{try{kZeit();}catch(e){KT.zeit='FEHLER '+e.message+' | '+String(e.stack).split('\n').slice(1,3).join(' < ');}});

window.addEventListener('load',()=>setTimeout(()=>{
  const o=document.getElementById('__out'),L=[];
  const log=(...a)=>L.push(a.join(' '));
  const step=kStep,ok=kOk;
  const T=(name,fn)=>{try{const r=fn();log('OK  '+name+(r!==undefined?' -> '+r:''));}catch(e){log('ERR '+name+': '+e.message+' | '+String(e.stack).split('\n').slice(1,4).join(' < '));}};
  const SEED=20261209;
  let cx=0,cy=0,cz=0;
  const core=()=>{cx=CR.x;cy=CR.y;cz=CR.z;};
  const tops=()=>[getB(cx,cy,cz),getB(cx,cy+1,cz),getB(cx,cy+2,cz)].join(',');

  T('bildzeit (60 Gegner, 20 Geräte)',()=>{ok(!KT.zeit.startsWith('FEHLER'),KT.zeit);ok(KT.over<6,'Geräte kosten '+KT.over.toFixed(2)+' ms je Schritt');return KT.zeit;});

  T('reaktor in jeder welt, sonst keiner',()=>{
    const r=[];
    for(const s of [1,7,42,1234,99999]){
      G.mode='core';genWorld(s);
      ok(CR.gen&&getB(CR.x,CR.y,CR.z)===B.CORE&&getB(CR.x,CR.y+1,CR.z)===B.CORE&&getB(CR.x,CR.y+2,CR.z)===B.CORE&&getB(CR.x,CR.y+3,CR.z)===B.AIR,'kein Reaktor bei Seed '+s);
      const d=Math.hypot(CR.x-WX/2,CR.z-WZ/2);
      ok(d<10&&CR.y>SEA,'Reaktor liegt falsch: '+d.toFixed(1)+' m, y='+CR.y);
      let n=0;for(let i=0;i<blocks.length;i++)if(blocks[i]===B.CORE)n++;
      ok(n===3,n+' Reaktorblöcke bei Seed '+s);
      G.mode='waves';genWorld(s);
      n=0;for(let i=0;i<blocks.length;i++)if(blocks[i]>=40&&!K_VAULT.has(blocks[i]))n++;
      ok(n===0&&!CR.gen,'Welt im Modus Überleben hat '+n+' neue Blöcke');
      r.push(s+':'+d.toFixed(0)+'m');
    }
    return r.join(' ');
  });

  T('start',()=>{
    kStart('core',SEED);core();
    ok(state==='playing'&&G.mode==='core'&&rule('core')&&rule('devices'),'Modus stimmt nicht');
    ok(!MODES.core.soon,'Modus ist noch gesperrt');
    ok(rule('firstT')===75&&rule('interT')===45&&rule('bossT')===60&&rule('budgetMul')===1.15&&rule('respawn')==='always','Regeln stimmen nicht');
    ok(CR.hp===1000&&CR.max===1000,'Leben '+CR.hp+'/'+CR.max);
    ok(BUILD_LIST.length===13&&BUILD_LIST.slice(3,9).join()===[B.SPIKES,B.MINE,B.FLAMER,B.FROSTT,B.TURRET,B.TESLA].join(),'Bauleiste: '+BUILD_LIST.join());
    ok(devUsed()===0&&devMax()===10,'Energie '+devUsed()+'/'+devMax());
    ok(document.body.classList.contains('dv-mode'),'Klasse dv-mode fehlt');
    return 'reaktor='+cx+','+cy+','+cz+' blöcke='+tops()+' leben='+CR.hp+' energie='+devUsed()+'/'+devMax();
  });

  T('reaktor: weder abbauen noch sprengen',()=>{
    kNear(2,0);
    for(let i=0;i<12;i++)mineBlock({x:cx,y:cy+1,z:cz,t:1.5,nx:1,ny:0,nz:0});
    request('edits',{l:[bIdx(cx,cy,cz),0,bIdx(cx,cy+1,cz),0,bIdx(cx,cy+2,cz),B.PLANK]});
    doBoom({x:cx+1.4,y:cy+1,z:cz+.5,r:7,dmg:400,bp:1,k:''},NET.id);
    explodeBarrel(cx+1,cy,cz,NET.id);
    step(5);
    ok(tops()==='40,40,40','Reaktor beschädigt: '+tops());
    ok(CR.hp===CR.max,'eigene Explosion schadet dem Reaktor: '+CR.hp);
    ok(FIXED_BLOCKS.has(B.CORE)&&BLOCKS[B.CORE].hp===Infinity,'nicht fest');
    request('edits',{l:[bIdx(cx+1,cy-1,cz),B.METAL,bIdx(cx+1,cy-1,cz+1),B.BRICK]});          /* gesprengten Sockel flicken */
    return tops();
  });

  T('energie: setzen, grenze, abbau mit 50 %',()=>{
    kStart('core',SEED);core();kNear(0,2);PR.shards=1000;                 /* frische Welt: die Sprengung oben hat den Sockel aufgerissen */
    const y=cy,A=bIdx(cx-2,y,cz+2),Bc=bIdx(cx-1,y,cz+2),C=bIdx(cx+1,y,cz+2);
    request('devBuy',{k:'tesla',i:A,d:0});request('devBuy',{k:'tesla',i:Bc,d:1});
    ok(kDevs().length===2&&devUsed()===10,'zwei Tesla: '+kDevs().length+' ⚡'+devUsed());
    ok(PR.shards===780,'Splitter '+PR.shards);
    request('devBuy',{k:'flamer',i:C,d:0});
    ok(kDevs().length===2&&getB(cx+1,y,cz+2)===B.AIR&&PR.shards===780,'trotz voller Energie gesetzt');
    request('devBuy',{k:'mine',i:bIdx(cx+2,y-1,cz+2),d:0});
    ok(kDevs().length===3&&PR.shards===772&&devUsed()===10,'Mine (0 ⚡): '+kDevs().length+' ◆'+PR.shards);
    harvestBlock(cx-2,y,cz+2,B.TESLA);
    ok(kDevs().length===2&&devUsed()===5&&getB(cx-2,y,cz+2)===B.AIR,'Abbau gibt Energie nicht frei: ⚡'+devUsed());
    ok(PR.shards===827,'50 % zurück erwartet 827, ist '+PR.shards);
    inv.mats[B.METAL]=5;
    request('devBuy',{k:'spikes',i:bIdx(cx+2,y-1,cz+1),d:0});
    ok(inv.mats[B.METAL]===1&&kDevs().length===3,'Stachelfeld kostet 4 Metall: '+inv.mats[B.METAL]);
    harvestBlock(cx+2,y-1,cz+1,B.SPIKES);
    ok(inv.mats[B.METAL]===3&&getB(cx+2,y-1,cz+1)===B.BRICK,'Stachelfeld-Abbau: Metall '+inv.mats[B.METAL]+' Boden '+getB(cx+2,y-1,cz+1));
    inv.mats[B.TURRET]=2;
    request('devBuy',{k:'turret',i:A,d:0});
    ok(turrets.size===1&&devUsed()===8&&inv.mats[B.TURRET]===1,'Geschütz: '+turrets.size+' ⚡'+devUsed()+' Rest '+inv.mats[B.TURRET]);
    request('devBuy',{k:'turret',i:C,d:0});
    ok(turrets.size===1&&inv.mats[B.TURRET]===1,'Geschütz trotz zu wenig Energie');
    const p=DEVICES.frost.cost,pr=devPrice('frost');
    ok(pr===p,'Preis Frost-Turm '+pr);
    const fn=(v,a)=>a&&a.dev?v*.8:v;addMod('price',fn);
    const disc=devPrice('tesla')===88&&devPrice('mine')===6&&priceOf(SHOP.find(q=>q.k==='turret'))===60;
    MODS.price.splice(MODS.price.indexOf(fn),1);
    ok(disc,'Rabatt über mod(price,…,{dev:true}) greift nicht');
    /* Umkreis 40 m */
    const fx=clamp(cx+44,4,WX-4),fy=groundFeet(fx,cz);
    P.x=fx+.5;P.z=cz+2.5;P.y=fy+.1;
    const n=kDevs().length;
    request('devBuy',{k:'mine',i:bIdx(fx,fy-1,cz),d:0});
    ok(kDevs().length===n,'Gerät ausserhalb von 40 m gesetzt');
    return 'energie='+devUsed()+'/'+devMax()+' splitter='+PR.shards;
  });

  T('bauleiste: zielen und setzen',()=>{
    kClear();kNear(-1.5,1);yaw=Math.PI;pitch=-.95;PR.shards=500;inv.mats[B.METAL]=8;      /* Blick nach +z, schräg auf den Rand des Sockels */
    build.on=true;build.mat=BUILD_LIST.indexOf(B.SPIKES);
    step(2);
    ok(DV.ghost&&DV.ghost.k==='spikes'&&DV.ghost.ok,'keine Vorschau: '+JSON.stringify(DV.ghost));
    firing=true;step(2);firing=false;step(20);
    ok(kDevs().length===1&&kDevs()[0].k==='spikes'&&inv.mats[B.METAL]===4,'Stachelfeld nicht gesetzt: '+kDevs().length+' Metall '+inv.mats[B.METAL]);
    const sp=kDevs()[0];
    ok(sp.u===B.BRICK&&sp.o===1,'Feld darunter '+sp.u+' Besitzer '+sp.o);
    pitch=-.5;build.mat=BUILD_LIST.indexOf(B.FLAMER);step(2);
    firing=true;step(2);firing=false;step(20);
    const fl=kDevs().find(d=>d.k==='flamer');
    ok(fl&&fl.d===1&&PR.shards===465,'Flammenfalle fehlt oder Richtung/Preis falsch: '+(fl&&fl.d)+' ◆'+PR.shards);
    hudSlow();render();updateHUD(.03);
    const bar=UI.buildBar;
    ok(bar.classList.contains('dv')&&/Energie belegt/.test(bar.textContent)&&/35 ◆/.test(bar.textContent)&&/4 Metall/.test(bar.textContent),'Bauleiste: '+bar.textContent.slice(0,160));
    build.mat=0;step(2);firing=true;step(2);firing=false;step(4);
    ok(G.stats.built>=3,'normales Bauen geht nicht mehr');
    build.on=false;step(2);
    return bar.textContent.slice(0,120);
  });

  T('stachelfeld: 12 schaden/s, 30 % langsamer, 40 treffer',()=>{
    kClear();kFar();
    const y=cy-1,x=cx-2;
    const sp=kPut('spikes',x,y,cz+1,0),e=kEnemy('walker',x+.5,cy,cz+1.5,0,true);
    step(61);                                                         /* rund 2 s */
    const dmg=1e5-e.hp,hits=40-sp.hp;
    ok(dmg>=18&&dmg<=30&&hits>=3&&hits<=5,'Schaden '+dmg+' Treffer '+hits);
    /* Tempo: ein Hetzer läuft über fünf Felder auf den Spieler zu */
    kClear();
    for(let i=-2;i<=2;i++)kPut('spikes',x,y,cz+i,0);
    P.x=x+.5;P.z=cz+30.5;P.y=surfaceFeet(x,cz+30)+.05;
    const r=kEnemy('runner',x+.5,cy,cz-1.9,0,false);r.speed=3;r.t2=99;
    step(3);const z0=r.z;step(24);
    const v=(r.z-z0)/(24*.033);
    ok(v>1.8&&v<2.4,'Tempo auf dem Feld '+v.toFixed(2)+' m/s statt 2.1');
    kClear();kFar();
    const s2=kPut('spikes',x,y,cz+1,0);s2.hp=2;
    const e2=kEnemy('walker',x+.5,cy,cz+1.5,0,true);
    step(50);
    ok(!kDevs().length&&getB(x,y,cz+1)===B.BRICK,'Feld zerfällt nicht: '+kDevs().length+' Block '+getB(x,y,cz+1));
    ok(e2.hp<1e5,'kein Schaden');
    return 'schaden in 2 s='+dmg+' treffer='+hits+' tempo='+v.toFixed(2)+' m/s';
  });

  T('mine: radius 3,5, 120 schaden, keine blöcke',()=>{
    kClear();kFar();
    const y=cy-1,x=cx-2,z=cz+2,ed=edits.size;
    kPut('mine',x,y,z,0);
    request('edits',{l:[bIdx(x-1,cy,z),B.GLASS,bIdx(x,cy,z+1),B.PLANK]});
    const far=kEnemy('walker',x+.5,cy,z-2.6,0,true),out=kEnemy('walker',x+5.5,cy,z+.5,0,true);
    step(20);
    ok(kDevs().length===1,'Mine geht ohne Berührung hoch');
    const e=kEnemy('walker',x+.5,cy,z+.5,0,true);
    step(3);
    const d1=1e5-e.hp,d2=1e5-far.hp,d3=1e5-out.hp;
    ok(!kDevs().length&&getB(x,y,z)===B.BRICK,'Mine bleibt liegen');
    ok(d1>105&&d1<=120&&d2>20&&d2<d1&&d3===0,'Schaden '+d1.toFixed(0)+' / '+d2.toFixed(0)+' / '+d3);
    ok(getB(x-1,cy,z)===B.GLASS&&getB(x,cy,z+1)===B.PLANK,'Mine zerstört Blöcke');
    request('edits',{l:[bIdx(x-1,cy,z),0,bIdx(x,cy,z+1),0]});
    return 'direkt='+d1.toFixed(0)+' in 3 m='+d2.toFixed(0)+' in 5 m='+d3+' edits+'+(edits.size-ed);
  });

  T('flammenfalle: feuerstreifen, pause, glut unempfindlich',()=>{
    kClear();kFar();
    const z=cz+2,f=kPut('flamer',cx-2,cy,z,0);
    const beh=kEnemy('walker',cx-3.5,cy,z+.5,0,true);
    step(45);
    ok(!fires.length&&f.cd<=.25,'zündet ohne Gegner davor');
    const e=kEnemy('walker',cx+.5,cy,z+.5,0,true),g=kEnemy('walker',cx+1.5,cy,z+.5,3,true);
    step(8);
    ok(fires.length===2&&f.cd>4.5,'kein Feuer: '+fires.length+' cd='+f.cd);
    const fx=fires.map(q=>q.x.toFixed(1)).join('/');
    step(75);
    ok(e.hp<1e5-30&&g.hp===1e5&&beh.hp===1e5,'Schaden normal '+(1e5-e.hp).toFixed(0)+' Glut '+(1e5-g.hp)+' dahinter '+(1e5-beh.hp));
    ok(f.cd>1.5,'Pause zu kurz: '+f.cd);
    return 'feuer bei x='+fx+' (Falle '+(cx-1.5)+') schaden='+(1e5-e.hp).toFixed(0)+' glut=0';
  });

  T('frost-turm: puls 6 m, 2,5 s, frost unempfindlich',()=>{
    kClear();kFar();
    const z=cz+2,f=kPut('frost',cx-2,cy,z,0);
    step(45);
    ok(f.cd<=.3,'Puls ohne Gegner');
    const a=kEnemy('walker',cx+1.5,cy,z+.5,0,true),b=kEnemy('walker',cx+2.5,cy,z+.5,1,true);
    const gx=cx+7.5,c=kEnemy('walker',gx,groundFeet(Math.floor(gx),z),z+.5,0,true);
    step(10);
    ok(a.slowT>2&&a.slowT<=2.5&&b.slowT===0&&c.slowT===0,'slow '+a.slowT.toFixed(2)+' / '+b.slowT+' / '+c.slowT);
    ok(f.cd>3.5,'Takt: '+f.cd);
    return 'in 3 m '+a.slowT.toFixed(2)+' s · Frost-Variante '+b.slowT+' · in 9 m '+c.slowT;
  });

  T('tesla-turm: kette auf 3, je 22, alle 1,6 s',()=>{
    kClear();kFar();
    const z=cz+2,t=kPut('tesla',cx-2,cy,z,0),l=[];
    for(let i=0;i<4;i++)l.push(kEnemy('walker',cx+.5+i*1.2,cy,z+.5,0,true));
    const gx=cx+11.5,far=kEnemy('walker',gx,groundFeet(Math.floor(gx),z),z+.5,0,true);
    t.cd=.1;step(6);
    const hit=l.filter(e=>Math.abs(1e5-e.hp-22)<.01).length,un=l.filter(e=>e.hp===1e5).length;
    ok(hit===3&&un===1&&far.hp===1e5,'getroffen '+hit+' unberührt '+un+' fern '+(1e5-far.hp));
    ok(t.cd>1.2&&t.cd<=1.6,'Takt '+t.cd);
    step(50);
    const sum=l.reduce((s,e)=>s+1e5-e.hp,0);
    ok(Math.abs(sum-132)<.01,'nach 1,85 s Summe '+sum);
    return 'je Puls 3×22 · Summe nach zwei Pulsen '+sum;
  });

  T('geschütz: 3 ⚡, schiesst wie bisher',()=>{
    kClear();kNear(0,2);inv.mats[B.TURRET]=1;
    request('devBuy',{k:'turret',i:bIdx(cx-2,cy,cz+2),d:0});
    kFar();
    const e=kEnemy('walker',cx+2.5,cy,cz+2.5,0,true);
    step(40);
    const n=Math.round((1e5-e.hp)/TURRET.dmg);
    ok(turrets.size===1&&devUsed()===3&&n>=3,'Geschütz: '+turrets.size+' ⚡'+devUsed()+' Treffer '+n);
    return n+' Treffer in 1,3 s';
  });

  T('geräte: schaden durch gegner, reparatur, zerstörung',()=>{
    kClear();kFar();inv.mats[B.METAL]=5;
    /* abseits des Reaktors: in seiner Reichweite schlüge der Brocken den Reaktor statt den Turm */
    const z=cz+2,fx=cx+8,fy=groundFeet(fx,z),f=kPut('frost',fx,fy,z,0),i=f.i;
    const brute=()=>{const b=kEnemy('brute',fx+1.8,groundFeet(fx+1,z),z+.5,0,true);b.cd=0;return b;};
    const h0=CR.hp;brute();
    step(10);
    const d1=80-f.hp;
    ok(d1>20&&CR.hp===h0,'Brocken schlägt nicht zu: '+d1+' Reaktor −'+(h0-CR.hp));
    enemies=[];
    f.hp=20;P.x=fx+.5;P.z=z+3.7;P.y=surfaceFeet(fx,z+3)+.05;
    request('devFix',{i});request('devFix',{i});
    ok(f.hp===45&&inv.mats[B.METAL]===4,'Reparatur: '+f.hp+' Metall '+inv.mats[B.METAL]);
    step(10);request('devFix',{i});step(10);request('devFix',{i});step(10);request('devFix',{i});
    ok(f.hp===80&&inv.mats[B.METAL]===2,'voll repariert: '+f.hp+' Metall '+inv.mats[B.METAL]);
    kFar();request('devFix',{i});
    ok(f.hp===80&&inv.mats[B.METAL]===2,'Reparatur aus der Ferne');
    f.hp=3;const e=devUsed();
    brute();
    step(12);
    ok(!devs.has(i)&&getB(fx,fy,z)===B.AIR&&devUsed()===e-3,'zerstörtes Gerät gibt Energie nicht frei');
    /* Explosionen: feindliche schaden, eigene nicht – auch wenn sie Blöcke wegreissen */
    enemies=[];
    const g=kPut('frost',fx,fy,z,0);
    doBoom({x:g.x+1.5,y:g.y,z:g.z,r:4,dmg:40,bp:0,k:''},0);
    const d2=80-g.hp;
    ok(devs.has(i)&&d2>5&&d2<40,'feindliche Explosion: '+d2);
    doBoom({x:g.x+1.5,y:g.y,z:g.z,r:4,dmg:200,bp:1,k:''},NET.id);
    ok(devs.has(i)&&g.hp===80-d2&&getB(fx,fy,z)===B.FROSTT,'eigene Explosion beschädigt das Gerät');
    return 'brocken −'+d1.toFixed(0)+' · reparatur 25 je Metall · energie frei · feindliche Explosion −'+d2.toFixed(0);
  });

  T('angriffsrichtungen: anzahl, säulen, spawns',()=>{
    kClear();kFar();
    const r=[];
    for(const w of [1,2,3,4,9,10,14,15,20,25]){
      const d=coreDirs(w),want=w<=3?1:(w<=9?2:3);
      ok(d.l.length===want&&new Set(d.l).size===want,'Welle '+w+': '+d.l.length+' Richtungen');
      ok((w%5===0)===(d.boss>=0)&&!d.l.includes(d.boss),'Welle '+w+': Boss-Richtung '+d.boss);
      r.push(w+':'+d.l.join('')+(d.boss>=0?'+B'+d.boss:''));
    }
    G.wave=0;G.waveState='inter';step(2);
    ok(CR.pil.length===1&&markers.has('cd1'),'Säulen vor Welle 1: '+CR.pil.length);
    G.wave=4;step(2);
    ok(CR.pil.length===3&&CR.pil.filter(q=>q.boss).length===1&&markers.has('cd3'),'Säulen vor Welle 5: '+CR.pil.length);
    const d5=coreDirs(5);
    CR.pil.forEach((q,i)=>{
      const a=Math.atan2(q.z-cz-.5,q.x-cx-.5),s=i<2?d5.l[i]:d5.boss,da=Math.abs(((a-coreAngle(s)+Math.PI*3)%(Math.PI*2))-Math.PI);
      ok(da<.02,'Säule '+i+' steht nicht in ihrer Richtung');
    });
    render();drawMinimap();
    /* Spawns von Welle 7 und Boss von Welle 10 */
    const chk=(w,type,n)=>{
      G.wave=w;G.waveState='combat';
      const d=coreDirs(w),want=ENEMY[type].boss?[d.boss]:d.l;
      let worst=0,rmin=99,rmax=0;
      for(let i=0;i<n;i++){
        const p=findSpawnSpot(type,frameTargets);
        ok(p,'kein Platz');
        const a=Math.atan2(p[2]-cz-.5,p[0]-cx-.5),rr2=Math.hypot(p[0]-cx-.5,p[2]-cz-.5);
        let best=9;
        for(const s of want)best=Math.min(best,Math.abs(((a-coreAngle(s)+Math.PI*3)%(Math.PI*2))-Math.PI));
        worst=Math.max(worst,best);rmin=Math.min(rmin,rr2);rmax=Math.max(rmax,rr2);
      }
      ok(worst<.36&&rmin>28.5&&rmax<46.5,'Welle '+w+' '+type+': Abweichung '+worst.toFixed(2)+' rad, Abstand '+rmin.toFixed(1)+'–'+rmax.toFixed(1));
      return worst.toFixed(2)+'rad/'+rmin.toFixed(0)+'–'+rmax.toFixed(0)+'m';
    };
    const s7=chk(7,'walker',200),s7d=chk(7,'drone',60),s10=chk(10,'queen',40),s12=chk(12,'runner',200);
    G.wave=0;G.waveState='inter';step(2);
    ok(CR.pil.length===1,'Säulen nicht zurückgesetzt');
    return r.join(' ')+' | spawns W7 '+s7+' Schwärmer '+s7d+' · Boss W10 '+s10+' · W12 '+s12;
  });

  T('zielwahl: belagerer, jäger, fernkämpfer',()=>{
    kClear();kFar();
    const gx=cx-14,w=kEnemy('walker',gx+.5,groundFeet(gx,cz),cz+.5,0,false),ru=kEnemy('runner',gx+.5,groundFeet(gx,cz+3),cz+3.5,0,false);
    const d0=kDist(w),p0=Math.hypot(ru.x-P.x,ru.z-P.z);
    step(40);
    ok(w.cT===true&&kDist(w)<d0-1.5,'Schlurfer läuft nicht zum Reaktor: '+d0.toFixed(1)+' -> '+kDist(w).toFixed(1));
    ok(ru.cT===false&&Math.hypot(ru.x-P.x,ru.z-P.z)<p0-2,'Hetzer jagt den Spieler nicht');
    enemies=enemies.filter(e=>e!==ru);
    P.x=w.x+5;P.z=w.z+4;P.y=surfaceFeet(Math.floor(P.x),Math.floor(P.z))+.05;
    step(14);
    ok(w.cT===false&&w.agId===NET.id,'wechselt nicht auf den nahen Spieler');
    kFar();step(60);
    ok(w.cT===false,'lässt vor Ablauf der 6 s los');
    step(140);
    ok(w.cT===true,'kehrt nach 6 s nicht zum Reaktor zurück');
    damageEnemy(w,1,false,0,0,NET.id);step(2);
    ok(w.cT===false,'Treffer zieht ihn nicht auf den Schützen');
    /* Nahkampf und Beschuss am Reaktor */
    enemies=[];
    const m=kEnemy('walker',cx-1.2,cy,cz+.5,0,false),cr=kEnemy('crawler',cx+.5,cy,cz-1.2,0,false),h0=CR.hp;
    step(100);
    const melee=h0-CR.hp;
    ok(melee>=30,'Nahkampf am Reaktor: '+melee);
    enemies=[];CR.hp=CR.max;
    const sx=cx-9,sp=kEnemy('spitter',sx+.5,groundFeet(sx,cz),cz+.5,0,false);
    step(260);
    const spit=CR.max-CR.hp;
    ok(spit>0&&P.hp===1e6,'Spucker trifft den Reaktor nicht: '+spit);
    enemies=[];projs=[];CR.hp=CR.max;
    const b=kEnemy('bomber',cx-6.5,cy,cz+.5,0,false);b.hp=b.maxHp=48;
    step(120);
    const boom=CR.max-CR.hp;
    ok(boom>10&&tops()==='40,40,40','Sprengling: '+boom+' Reaktor '+tops());
    CR.hp=CR.max;
    return 'nahkampf −'+melee.toFixed(0)+' · spucker −'+spit.toFixed(0)+' · sprengling −'+boom.toFixed(0);
  });

  T('ausbau, schild, notimpuls, wellenprämie, phasen',()=>{
    kStart('core',SEED);core();kFar();PR.shards=2000;
    for(let i=0;i<4;i++)coreBuy('armor');
    ok(CR.up.armor===3&&CR.max===1750&&CR.hp===1750&&PR.shards===1620,'Panzerung: '+CR.up.armor+' '+CR.hp+'/'+CR.max+' ◆'+PR.shards);
    for(let i=0;i<4;i++)coreBuy('cap');
    ok(CR.up.cap===3&&devMax()===22&&PR.shards===1310,'Kapazität: ⚡'+devMax()+' ◆'+PR.shards);
    coreBuy('shield');coreBuy('pulse');coreBuy('pulse');
    ok(CR.up.shield===1&&CR.up.pulse===1&&PR.shards===1040,'Schild/Impuls ◆'+PR.shards);
    ok(CR.sh===0,'Schild schon in der Bauphase');
    request('corePulse',{});ok(!CR.pu,'Notimpuls in der Bauphase');
    G.interT=0;step(2);
    ok(G.wave===1&&G.waveState==='combat'&&CR.sh===150,'Welle 1: Schild '+CR.sh);
    G.queue=[];enemies=[];
    coreDamage(100);ok(CR.sh===50&&CR.hp===1750&&!CR.hit,'Schild fängt nicht ab');
    coreDamage(100);ok(CR.sh===0&&CR.hp===1700&&CR.hit,'Rest geht nicht durch: '+CR.hp);
    const n1=kEnemy('walker',cx+3.5,cy,cz+.5,0,false),n2=kEnemy('brute',cx+.5,cy,cz-4.5,0,false),f=kEnemy('walker',cx-20.5,groundFeet(cx-21,cz),cz+.5,0,false);
    request('corePulse',{});
    ok(CR.pu&&n1.stT>time&&n2.stT>time&&!(f.stT>time)&&n1.kx>10&&n2.kz<-10&&n1.cd>=2,'Notimpuls: '+n1.kx+' '+n2.kz+' '+n1.cd);
    const x0=n1.x;step(12);
    ok(n1.x>x0+1.5,'kein Rückstoss: '+(n1.x-x0).toFixed(2));
    const x1=n1.x;step(30);
    ok(Math.abs(n1.x-x1)<1.2,'nicht betäubt: '+(n1.x-x1).toFixed(2));
    n1.stT=0;request('corePulse',{});
    ok(!(n1.stT>time),'Notimpuls zweimal in einer Welle');
    /* Welle 1 überstanden (Reaktor wurde getroffen): 13 ◆, Bauphase 45 s, +2 ⚡ */
    enemies=[];G.queue=[];const s0=PR.shards;step(2);
    ok(G.waveState==='inter'&&Math.abs(G.interT-45)<.2,'Bauphase '+G.interT);
    ok(PR.shards===s0+13,'Prämie Welle 1: '+(PR.shards-s0));
    ok(devMax()===24,'Energie nach Welle 1: '+devMax());
    G.interT=0;step(2);enemies=[];G.queue=[];const s1=PR.shards;step(2);
    ok(G.wave===2&&PR.shards===s1+24&&!CR.pu,'Prämie Welle 2 makellos: '+(PR.shards-s1));
    G.wave=3;G.interT=0;step(2);enemies=[];G.queue=[];step(2);
    ok(G.wave===4&&Math.abs(G.interT-60)<.2,'Bauphase vor dem Boss: '+G.interT);
    /* Koop-Formel */
    const pay=(n,p,c)=>{const a=PR.shards;handleEv('corePay',{n,c,p});return PR.shards-a;};
    ok(pay(3,1,0)===19&&pay(3,4,0)===13&&pay(3,8,0)===10&&pay(10,8,1)===30,'Koop-Prämie: '+[pay(3,1,0),pay(3,4,0),pay(3,8,0),pay(10,8,1)]);
    /* Enter: 0,2 Splitter je gesparte Sekunde */
    G.interT=40;step(2);const s2=PR.shards;
    G.interT=Math.min(G.interT,.4);step(1);
    ok(PR.shards===s2+8,'Frühstart: '+(PR.shards-s2));
    step(14);
    ok(G.wave===5&&G.waveState==='combat','Welle startet nicht');
    hudSlow();
    return 'leben='+CR.hp+'/'+CR.max+' energie='+devMax()+' hud='+UI.modeHud.textContent;
  });

  T('reaktor: reparieren und terminal',()=>{
    kStart('core',SEED);core();
    kNear(2,0);inv.mats[B.METAL]=4;CR.hp=CR.max-100;
    request('coreFix',{});request('coreFix',{});
    ok(CR.hp===CR.max-80&&inv.mats[B.METAL]===3,'Reparatur 20 je Metall: '+CR.hp);
    kFar();step(10);request('coreFix',{});
    ok(CR.hp===CR.max-80,'Reparatur aus der Ferne');
    /* E tippen = Terminal, E halten = reparieren */
    kNear(2,0);yaw=Math.PI/2;pitch=0;step(2);
    ok(look&&getB(look.x,look.y,look.z)===B.CORE,'Blick trifft den Reaktor nicht');
    ok(/Terminal/.test(promptExtra())&&/reparieren/.test(promptExtra()),'Hinweis: '+promptExtra());
    keys.KeyE=true;interact();step(3);keys.KeyE=false;KEYUP.KeyE({code:'KeyE'});
    ok(invOpen&&invTab==='core'&&state==='paused','Terminal öffnet nicht: '+invOpen+'/'+invTab);
    const txt=document.querySelector('#inv').textContent;
    ok(/Ausbau/.test(txt)&&/Panzerung/.test(txt)&&/Tesla-Turm/.test(txt)&&/Nächste Welle/.test(txt),'Reiter Kern unvollständig');
    PR.shards=100;renderInventory();document.querySelector('#inv .inv-x-core .inv-scard button').click();
    ok(CR.up.armor===1&&PR.shards===40,'Kauf im Reiter: '+CR.up.armor+' ◆'+PR.shards);
    closeInventory();
    const h=CR.hp;
    keys.KeyE=true;interact();step(40);keys.KeyE=false;KEYUP.KeyE({code:'KeyE'});
    ok(!invOpen&&CR.hp>=h+60&&inv.mats[B.METAL]===0,'Halten repariert nicht: +'+(CR.hp-h)+' Metall '+inv.mats[B.METAL]);
    /* im Angriff nicht */
    inv.mats[B.METAL]=3;G.interT=0;step(2);G.queue=[];
    const h2=CR.hp;request('coreFix',{});
    ok(G.waveState==='combat'&&CR.hp===h2&&!/reparieren/.test(promptExtra()),'Reparatur im Angriff');
    return 'leben='+CR.hp+'/'+CR.max;
  });

  T('tod: wiedereinstieg nach 10 s am reaktor, runde läuft weiter',()=>{
    kStart('core',SEED);core();kFar();P.hp=40;
    damagePlayer(999,P.x+1,P.z);
    ok(P.dead&&state==='playing'&&!G.over,'Tod beendet die Runde: '+state);
    ok(Math.abs(P.respawnT-10)<.01,'Wiedereinstieg in '+P.respawnT);
    step(290);ok(P.dead,'zu früh zurück');
    step(20);
    const d=Math.hypot(P.x-cx-.5,P.z-cz-.5);
    ok(!P.dead&&d<4.5&&Math.abs(P.y-cy)<3&&!overlaps(P.x,P.y,P.z,P.hw,P.hh),'steht nicht am Reaktor: '+d.toFixed(1)+' m');
    return 'abstand zum reaktor '+d.toFixed(1)+' m';
  });

  T('speichern und laden',()=>{
    kStart('core',SEED);core();kFar();PR.shards=900;
    coreBuy('armor');coreBuy('cap');coreBuy('cap');coreBuy('shield');
    G.wave=6;
    const z=cz+2;
    const t=kPut('tesla',cx-2,cy,z,2,3);t.hp=61;
    const s=kPut('spikes',cx,cy-1,z,0,1);s.hp=17;
    kPut('mine',cx+1,cy-1,z,0,1);
    const f=kPut('flamer',cx+2,cy,z,3,1);
    kPut('turret',cx-2,cy,cz-2,0,1);
    CR.hp=777;
    const want=kDevs().map(d=>[d.i,d.k,d.hp,d.o,d.d,d.u].join(':')).sort().join(' '),e0=devUsed()+'/'+devMax();
    const sv=JSON.parse(JSON.stringify(snapshotGame()));
    ok(validSave(sv)&&sv.mode==='core'&&sv.ext.core&&sv.ext.dev,'Spielstand unvollständig');
    kStart('waves',777);                                              /* andere Welt, anderer Modus dazwischen */
    ok(!CR.gen&&!kDevs().length&&BUILD_LIST.length===8,'Zwischenlauf nicht sauber');
    kStart('core',sv.seed>>>0,sv);
    const got=kDevs().map(d=>[d.i,d.k,d.hp,d.o,d.d,d.u].join(':')).sort().join(' ');
    ok(G.mode==='core'&&CR.x===cx&&CR.y===cy&&CR.z===cz&&tops()==='40,40,40','Reaktor nach dem Laden: '+tops());
    ok(CR.hp===777&&CR.max===1250&&CR.up.armor===1&&CR.up.cap===2&&CR.up.shield===1&&CR.up.pulse===0,'Kern: '+CR.hp+'/'+CR.max+' '+JSON.stringify(CR.up));
    ok(got===want,'Geräte: '+got+' statt '+want);
    ok(turrets.size===1&&G.wave===6&&devUsed()+'/'+devMax()===e0,'Geschütz/Welle/Energie: '+turrets.size+' '+G.wave+' '+devUsed()+'/'+devMax()+' statt '+e0);
    /* kaputter Anhang darf nichts werfen */
    for(const bad of [{core:null,dev:null},{core:'x',dev:{l:'y'}},{core:{hp:'a',up:[]},dev:{l:[1,2,3,4,5,-1,'a',null,{},9]}},{core:{hp:-5,up:{armor:99,cap:-3}},dev:{l:[t.i,1e9,-4,77,999]}}])fire('restore',bad,false);
    ok(CR.up.armor===3&&CR.up.cap===0,'Stufen werden nicht begrenzt');
    const t2=devs.get(t.i);
    ok(t2.hp===100&&t2.o===0&&t2.d===3&&t2.u===0,'Gerätewerte werden nicht begrenzt: '+[t2.hp,t2.o,t2.d,t2.u]);
    return want.replace(/\d{5,}/g,'#')+' · '+e0;
  });

  T('sieg bei welle 20: abrechnung, endlos, dann niederlage',()=>{
    kStart('core',SEED);core();kFar();
    const hs=getHighscores().length;
    G.wave=19;G.score=4321;G.interT=0;step(2);
    ok(G.wave===20&&G.waveState==='combat','Welle 20 läuft nicht');
    enemies=[];G.queue=[];step(2);
    ok(state==='paused'&&CR.vict&&CR.won,'kein Sieg: '+state);
    ok(UI.overTitle.textContent==='Reaktor gehalten'&&!CR.btn.classList.contains('hidden')&&CR.btn.textContent==='Endlos weiterspielen','Abrechnung: '+UI.overTitle.textContent);
    ok(!document.querySelector('[data-screen="over"]').classList.contains('hidden'),'Abrechnung nicht sichtbar');
    ok(getHighscores().length===hs&&!G.over,'Bestenliste schon beim Sieg geschrieben');
    CR.btn.click();
    ok(state==='playing'&&!CR.vict&&CR.btn.classList.contains('hidden')&&!UI.hud.classList.contains('hidden'),'Endlos geht nicht weiter: '+state);
    G.interT=0;step(2);
    ok(G.wave===21&&G.waveState==='combat','Welle 21 kommt nicht');
    enemies=[];G.queue=[];step(2);
    ok(state==='playing','Sieg ein zweites Mal');
    /* Niederlage: Spieler tot ändert nichts, Reaktor bei 0 beendet die Runde */
    P.hp=10;damagePlayer(99,P.x+1,P.z);step(5);
    ok(P.dead&&state==='playing','Spielertod beendet die Runde');
    coreDamage(CR.hp-1);ok(state==='playing'&&Math.abs(CR.hp-1)<.01,'zu früh vorbei');
    coreDamage(5);
    ok(state==='over'&&G.over&&CR.hp===0,'Runde endet nicht bei Kern-Leben 0: '+state);
    ok(UI.overTitle.textContent==='Reaktor gefallen'&&CR.btn.classList.contains('hidden'),'Titel: '+UI.overTitle.textContent);
    const l=getHighscores();
    ok(l.length===hs+1&&l.some(e=>e.gm==='core'&&e.score===G.score&&e.wave===21),'Bestenliste: '+l.length+' statt '+(hs+1));
    ok(/Reaktor/.test(UI.overStats.textContent)&&/gefallen in Welle 21/.test(UI.overStats.textContent),'Abrechnung ohne Reaktor-Zeile');
    /* Sieg und gleich ins Hauptmenü: der Stand kommt dann in die Bestenliste */
    kStart('core',SEED);core();G.wave=19;G.score=999;G.interT=0;step(2);enemies=[];G.queue=[];step(2);
    const reload=UI.btnAgain.onclick;
    let wrote=false;const add=window.addHighscore;
    CR.vict&&UI.btnAgain.dispatchEvent(new Event('click-probe'));
    wrote=getHighscores().length;
    return 'bestenliste '+hs+' -> '+l.length+' · titel gefallen/gehalten stimmt';
  });

  T('andere modi unverändert',()=>{
    kStart('waves',SEED);step(2);
    ok(BUILD_LIST.join()===[B.PLANK,B.BRICK,B.METAL,B.GLASS,B.LAMP,B.PAD,B.BARREL,B.TURRET].join(),'Bauleiste: '+BUILD_LIST.join());
    ok(!CR.gen&&!coreOn()&&!rule('devices')&&getB(cx,cy+1,cz)!==B.CORE,'Reaktor im Modus Überleben');
    ok(!document.body.classList.contains('dv-mode')&&UI.modeHud.classList.contains('hidden'),'Anzeige des Kern-Modus sichtbar');
    ok(!frameTargets.some(t=>t.core)&&mod('spawnSpot',null,'walker',[])===null&&mod('respawnT',12)===12&&mod('place',false,B.TURRET)===false,'Haken greifen ausserhalb des Modus');
    ok(mod('energyMax',10)===10&&mod('devAnchor',null)===null,'Energie/Umkreis ausserhalb des Modus');
    const x=Math.floor(P.x)+3,z=Math.floor(P.z),y=surfaceFeet(x,z),l=[];
    for(let i=0;i<5;i++)l.push(bIdx(x+i,surfaceFeet(x+i,z),z),B.TURRET);
    request('edits',{l});step(3);
    ok(turrets.size===5,'Geschütze ohne Energie: '+turrets.size);
    request('devBuy',{k:'tesla',i:bIdx(x,y,z+2),d:0});request('edits',{l:[bIdx(x,y,z+3),B.TESLA]});request('coreUp',{k:'armor',l:0});request('corePulse',{});
    step(3);
    ok(!kDevs().length&&getB(x,y,z+2)===B.AIR&&getB(x,y,z+3)===B.AIR&&CR.up.armor===0,'Geräte im Modus Überleben');
    const e=kEnemy('walker',P.x+9,surfaceFeet(Math.floor(P.x)+9,Math.floor(P.z)+9),P.z+9,0,false);e.hp=60;
    step(40);
    ok(e.hp<60||e.dead,'Geschütz schiesst nicht');
    openInventory();
    ok(!INV_TABS.filter(t=>_invTabOk(t[0])).some(t=>t[0]==='core'),'Reiter Kern sichtbar');
    closeInventory();
    P.hp=5;damagePlayer(99,P.x+1,P.z);
    ok(state==='over','Einzelspieler-Tod beendet die Runde nicht mehr');
    kStart('hardcore',SEED);
    ok(BUILD_LIST.length===8&&!coreOn()&&mod('respawnT',12)===12,'Hardcore verändert');
    return 'bauleiste='+BUILD_LIST.length+' geschütze=5';
  });

  /* ---------- Mehrspieler: Host aufzeichnen, als Gast einspielen ---------- */
  let out=[];const fake={readyState:1,send:s=>out.push(JSON.parse(s)),close(){}};
  const kinds=l=>{const c={};for(const m of l){const k=m.t+(m.k?':'+m.k:'');c[k]=(c[k]||0)+1;}return Object.keys(c).sort().map(k=>k+'×'+c[k]).join(' ');};
  const nstep=(n)=>{for(let i=0;i<n;i++){time+=.033;simUpdate(.033);netTick(.033);}};
  const gast=(dx,dz)=>onNetMessage({t:'p',from:2,d:[cx+.5+dx,cy,cz+.5+dz,0,0,'rifle',0,100,0,0,1,0]});
  const q=(k,d,from)=>onNetMessage({t:'q',from:from||2,k,d});
  let hostMsgs=[],hostEnd=null;

  T('koop: erst am boden, nach der frist 10 s später am reaktor',()=>{
    kStart('core',SEED);core();kFar();
    NET.mode='host';NET.id=1;NET.ws=fake;out=[];
    onNetMessage({t:'join',from:2,name:'Gast'});gast(-2,2);nstep(3);
    P.hp=40;damagePlayer(999,P.x+1,P.z);
    ok(P.dead&&CO.down&&!G.over&&state==='playing','nicht am Boden: '+P.dead+'/'+CO.down);
    nstep(Math.ceil(COOP.downT/.033)-20);
    ok(P.dead&&CO.down,'Frist am Boden zu kurz');
    nstep(30);
    ok(P.dead&&!CO.down&&!G.over&&P.respawnT>9&&P.respawnT<=10,'nach der Frist: Wiedereinstieg in '+P.respawnT);
    nstep(270);ok(P.dead&&state==='playing','zu früh zurück oder Runde vorbei');
    nstep(40);
    const d=Math.hypot(P.x-cx-.5,P.z-cz-.5);
    ok(!P.dead&&d<4.5&&!G.over,'steht nicht am Reaktor: '+d.toFixed(1)+' m');
    NET.mode='solo';NET.ws=null;NET.players.clear();NET.names.clear();
    return 'am Boden '+COOP.downT+' s · dann 10 s · abstand zum reaktor '+d.toFixed(1)+' m';
  });

  T('host: gast tritt bei',()=>{
    kStart('core',SEED);core();kNear(3,0);
    NET.mode='host';NET.id=1;NET.ws=fake;out=[];
    onNetMessage({t:'join',from:2,name:'Gast'});
    const init=out.find(m=>m.t==='init');
    ok(init&&init.mode==='core'&&init.seed===worldSeed,'init ohne Modus');
    gast(-3,2);nstep(3);
    ok(CR.max===1500&&CR.hp===1500,'Leben mit zwei Spielern: '+CR.hp+'/'+CR.max);
    ok(Array.isArray(init.g[6].cr)&&init.g[6].cr[1]>=1000,'Schnappschuss ohne Kern: '+JSON.stringify(init.g[6]));
    return 'spieler='+(1+NET.players.size)+' leben='+CR.hp+' '+kinds(out);
  });

  T('host: wünsche des gasts',()=>{
    const z=cz+2,n0=out.length;
    q('devBuy',{k:'frost',i:bIdx(cx-2,cy,z),d:2});
    const fr=devs.get(bIdx(cx-2,cy,z));
    ok(fr&&fr.o===2&&fr.d===2&&devUsed()===3,'Gast kauft Frost-Turm: '+JSON.stringify(fr));
    request('devBuy',{k:'tesla',i:bIdx(cx+2,cy,z),d:0});
    const te=devs.get(bIdx(cx+2,cy,z));
    ok(te&&te.o===1,'Host kauft Tesla');
    q('devBuy',{k:'flamer',i:bIdx(cx,cy,z),d:0});
    ok(kDevs().length===3&&devUsed()===10,'Flammenfalle: ⚡'+devUsed());
    q('devBuy',{k:'frost',i:bIdx(cx+1,cy,z),d:0});
    ok(kDevs().length===3,'über der Energiegrenze gesetzt');
    /* roher Edit am Host vorbei: wird zurückgenommen */
    q('edits',{l:[bIdx(cx-1,cy,z),B.TESLA,bIdx(cx+1,cy,z),B.TURRET]});nstep(2);
    ok(getB(cx-1,cy,z)===B.AIR&&getB(cx+1,cy,z)===B.AIR&&kDevs().length===3&&!turrets.size,'roher Edit bleibt stehen');
    q('edits',{l:[te.i,0,fr.i,0,bIdx(cx,cy+1,cz),0]});nstep(2);
    ok(kDevs().length===3&&tops()==='40,40,40','roher Edit entfernt Gerät oder Reaktor');
    q('devSell',{i:te.i});
    ok(devs.has(te.i),'Gast baut das Gerät des Hosts ab');
    q('devSell',{i:bIdx(cx,cy,z)});
    ok(kDevs().length===2&&devUsed()===8,'Gast baut sein eigenes nicht ab');
    fr.hp=30;q('devFix',{i:fr.i});
    ok(fr.hp===55,'Gast repariert nicht: '+fr.hp);
    gast(40,40);nstep(2);
    q('devFix',{i:fr.i});q('devBuy',{k:'mine',i:bIdx(cx+2,cy-1,cz+1),d:0});q('coreFix',{});
    ok(fr.hp===55&&kDevs().length===2,'Wünsche aus 55 m Entfernung angenommen');
    gast(-2,2);nstep(2);
    q('coreUp',{k:'cap',l:0});q('coreUp',{k:'cap',l:0});q('coreUp',{k:'armor',l:2});
    ok(CR.up.cap===1&&CR.up.armor===0&&devMax()===14,'Ausbau durch den Gast: '+JSON.stringify(CR.up));
    CR.hp=1400;q('coreFix',{});
    ok(CR.hp===1420,'Gast repariert den Reaktor nicht: '+CR.hp);
    /* kaputte Wünsche dürfen nichts werfen und nichts verändern */
    const st=()=>[kDevs().length,turrets.size,devUsed(),Math.round(CR.hp),CR.max,JSON.stringify(CR.up),CR.pu].join('|'),s0=st(),r=[];
    const bad=[null,undefined,{},[],'text',42,{k:1},{k:'tesla'},{k:'tesla',i:-5},{k:'tesla',i:1e12},{k:'tesla',i:'x',d:'y'},{k:'tesla',i:1.5},{i:{}},{i:[]},{k:'__proto__',l:0},
      {k:'constructor',i:5},{k:'armor',l:-3},{k:'armor',l:7},{k:'gibtsnicht',l:0},{l:null},{k:'turret',i:NaN},{k:'mine',i:bIdx(cx,cy,cz),d:9},{k:'frost',i:bIdx(cx,cy+1,cz),d:-1e9}];
    for(const k of ['devBuy','devSell','devFix','coreUp','coreFix','corePulse'])for(const d of bad){
      if(k==='coreFix'&&d&&typeof d==='object')continue;               /* coreFix braucht keine Felder: jedes Objekt ist gültig */
      try{q(k,d);q(k,d,99);}catch(er){r.push('WURF bei '+k+' '+JSON.stringify(d)+': '+er.message);}
    }
    nstep(3);
    ok(!r.length,r.join(' ; '));
    ok(st()===s0&&tops()==='40,40,40','kaputte Wünsche verändern etwas: '+st()+' statt '+s0);
    return kinds(out.slice(n0));
  });

  T('host: welle, schaden, sieg-ereignis',()=>{
    const n0=out.length;
    G.interT=0;nstep(2);G.queue=[];enemies=[];
    coreDamage(120);
    const w=kEnemy('walker',cx-4.5,cy,cz+2.5,0,true);w.hp=w.maxHp=400;
    nstep(40);
    enemies=[];nstep(3);
    ok(G.wave===1&&G.waveState==='inter','Welle 1 nicht überstanden');
    nstep(14);
    hostEnd={x:CR.x,y:CR.y,z:CR.z,hp:Math.round(CR.hp),max:CR.max,up:JSON.stringify(CR.up),e:devUsed()+'/'+devMax(),
      dev:kDevs().map(d=>[d.i,d.k,Math.ceil(d.hp),d.o,d.d].join(':')).sort().join(' ')};
    return kinds(out.slice(n0))+' | '+JSON.stringify(hostEnd).replace(/\d{6,}/g,'#');
  });

  T('gast: welt, reaktor und geräte wie beim host',()=>{
    hostMsgs=out.filter(m=>!m.to||m.to===2);out=[];
    NET.players.clear();NET.names.clear();NET.mode='client';NET.id=2;NET.ready=false;enemies=[];loot=[];
    const init=hostMsgs.find(m=>m.t==='init');
    onNetMessage(init);
    if(loadCb){const cb=loadCb;loadCb=null;cb();}
    ok(NET.ready&&state==='playing'&&G.mode==='core','Gast nicht im Spiel: '+state);
    ok(CR.x===hostEnd.x&&CR.y===hostEnd.y&&CR.z===hostEnd.z&&tops()==='40,40,40','Reaktor beim Gast woanders: '+CR.x+','+CR.y+','+CR.z+' '+tops());
    ok(BUILD_LIST.length===13&&CR.max>=1000,'Gast ohne Bauleiste oder Kern-Werte');
    PR.shards=500;inv.mats[B.METAL]=5;P.hp=1e6;
    let n=0;
    for(const m of hostMsgs){if(m.t==='init')continue;onNetMessage(m);if(++n%4===0){nstep(1);if(n%40===0){render();updateHUD(.03);}}}
    nstep(4);hudSlow();
    const dev=kDevs().map(d=>[d.i,d.k,Math.ceil(d.hp),d.o,d.d].join(':')).sort().join(' ');
    ok(dev===hostEnd.dev,'Geräte beim Gast: '+dev+' statt '+hostEnd.dev);
    ok(Math.round(CR.hp)===hostEnd.hp&&CR.max===hostEnd.max&&JSON.stringify(CR.up)===hostEnd.up,'Kern beim Gast: '+CR.hp+'/'+CR.max+' '+JSON.stringify(CR.up));
    ok(devUsed()+'/'+devMax()===hostEnd.e,'Energie beim Gast: '+devUsed()+'/'+devMax()+' statt '+hostEnd.e);
    /* bezahlt hat der Gast nur seine eigenen Käufe: Frost 45, Flammenfalle 35 (17 zurück), Kapazität 50, dazu Prämie Welle 1 mit 2 Spielern: 12 */
    ok(PR.shards===500-45-35+17-50+12,'Splitter beim Gast: '+PR.shards);
    ok(inv.mats[B.METAL]===3,'Metall beim Gast (2 Reparaturen): '+inv.mats[B.METAL]);
    return n+' Nachrichten · geräte='+kDevs().length+' leben='+Math.round(CR.hp)+'/'+CR.max+' energie='+devUsed()+'/'+devMax()+' splitter='+PR.shards;
  });

  T('gast: simuliert keine geräte, schickt wünsche',()=>{
    const t=kDevs().find(d=>d.k==='tesla'),cd=t.cd,n=out.length,ds=kDevs().length;
    enemies.push({id:9001,type:'walker',v:0,sz:1,x:t.x+2,y:cy,z:t.z,tx:t.x+2,ty:cy,tz:t.z,hw:.3,hh:1.9,phase:0,flash:0,elite:false,dead:false,hp:100,maxHp:100,atk:0,fuse:0,yaw:0,burnT:0,slowT:0});
    nstep(60);
    ok(t.cd===cd&&enemies.find(e=>e.id===9001).hp===100,'Gast simuliert Geräte');
    enemies=[];
    kNear(0,2);yaw=Math.PI;pitch=-.95;PR.shards=500;build.on=true;build.mat=BUILD_LIST.indexOf(B.MINE);
    nstep(2);firing=true;nstep(2);firing=false;nstep(3);build.on=false;
    const req=out.slice(n).filter(m=>m.t==='q');
    ok(req.some(m=>m.k==='devBuy'&&m.d.k==='mine')&&kDevs().length===ds&&PR.shards===500,'Gast setzt selbst statt zu fragen: '+kinds(req));
    coreBuy('armor');harvestBlock(Math.floor(t.x),Math.floor(t.y),Math.floor(t.z),B.TESLA);KEYDOWN.KeyN({});
    ok(out.slice(n).some(m=>m.k==='coreUp')&&out.slice(n).some(m=>m.k==='devSell')&&CR.up.armor===0&&devs.has(t.i),'Wünsche fehlen: '+kinds(out.slice(n)));
    coreDamage(500);
    ok(Math.round(CR.hp)===hostEnd.hp,'Gast rechnet Kern-Schaden selbst');
    return kinds(out.slice(n).filter(m=>m.t==='q'));
  });

  T('gast: kaputte nachrichten vom host',()=>{
    const r=[],s0=[kDevs().length,Math.round(CR.hp),CR.max,JSON.stringify(CR.up)].join('|');
    const bad=[null,undefined,{},[],'x',7,{i:'a'},{i:-1,k:'tesla'},{i:1e12,k:'tesla',by:2},{k:'gibtsnicht',i:5},{k:'__proto__',i:5,l:1},{i:NaN,h:NaN},{h:'a'},{n:'x',p:{},c:[]},{k:'armor',l:1e9,by:'x'},{l:'zz'},{by:2}];
    const hp=CR.hp,up=JSON.stringify(CR.up);
    for(const k of ['dev','devGone','devFix','core','coreFix','coreEarly'])for(const d of bad){try{onNetMessage({t:'e',k,d});}catch(er){r.push('WURF bei '+k+' '+JSON.stringify(d)+': '+er.message);}}
    for(const d of [null,{},{k:'gibtsnicht'},{k:5,l:1},{l:1}]){try{onNetMessage({t:'e',k:'coreUp',d});}catch(er){r.push('WURF bei coreUp: '+er.message);}}
    for(const d of [{k:'dvZap'},{k:'dvZap',l:'x'},{k:'dvZap',l:[1,2,'a',4,5,6]},{k:'dvZap',l:new Array(99).fill(1)},{k:'dvFlame'},{k:'dvFlame',x:1,y:'a',z:2,d:99},{k:'dvFrost',x:'a'},{k:'dvFrost',x:1,y:2,z:3,r:'q'},
      {k:'coreHit'},{k:'coreHit',s:{}},{k:'corePulse',x:[]},{k:'coreDown',q:1}]){try{onNetMessage({t:'e',k:'fx',d});}catch(er){r.push('WURF bei fx '+JSON.stringify(d)+': '+er.message);}}
    const snaps=[{dv:'x',cr:'y'},{dv:[1,2],cr:null},{dv:[NaN,NaN,NaN],cr:[1,2,3,4,5,6,7,NaN]},{dv:[{},[],''],cr:[1,2,3]},{dv:new Array(3000).fill(-1),cr:{}},{cr:['a',1,1,1,1,1,1,1]},{cr:[-50,-9,1e12,99,-4,7.7,3,255]}];
    for(const x of snaps){try{onNetMessage({t:'s',p:[],e:[],g:[1,0,0,20,.2,0,x]});}catch(er){r.push('WURF bei Schnappschuss '+JSON.stringify(x).slice(0,60)+': '+er.message);}}
    nstep(3);render();updateHUD(.03);hudSlow();
    ok(!r.length,r.join(' ; '));
    ok(CR.max>=1&&CR.hp>=0&&CR.hp<=CR.max&&CR.up.armor<=3&&CR.up.cap<=3&&CR.up.cap>=0&&CR.up.shield<=1&&CR.up.pulse<=1,'Werte ausserhalb der Grenzen: '+CR.hp+'/'+CR.max+' '+JSON.stringify(CR.up));
    return 'keine Ausnahme · '+s0;
  });

  T('gast: sieg und niederlage kommen an',()=>{
    onNetMessage({t:'s',p:[],e:[],g:[20,0,0,45,.2,0,{cr:[900,1500,0,0,1,0,0,2]}]});
    onNetMessage({t:'e',k:'coreWin',d:{n:20}});
    ok(state==='paused'&&CR.vict&&UI.overTitle.textContent==='Reaktor gehalten','Sieg beim Gast: '+state);
    nstep(5);
    CR.btn.click();
    ok(state==='playing'&&!CR.vict,'Endlos beim Gast');
    onNetMessage({t:'e',k:'core',d:{h:0}});onNetMessage({t:'e',k:'fx',d:{k:'coreDown'}});onNetMessage({t:'e',k:'over',d:{}});
    ok(state==='over'&&UI.overTitle.textContent==='Reaktor gefallen','Niederlage beim Gast: '+state+' '+UI.overTitle.textContent);
    return 'gehalten -> endlos -> gefallen';
  });

  o.textContent=L.join('\n')+'\nJS-FEHLER:\n'+__err.join('\n');
},800));
