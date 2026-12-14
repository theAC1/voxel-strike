/* Gewölbe (Issue #11): Abnahme über 40 Seeds, Ablauf im Einzelspieler, Belohnung je Modus, Spielstand und Mehrspieler als Schleife
   (Host aufzeichnen, als Gast einspielen). Aufruf: tools/test/run.sh gewoelbe.js dump x 40000
   Weltprüfung und Zeitmessung laufen gleich im load-Ereignis: nur dort misst performance.now() unter der virtuellen Zeit echte Zeit. */
window.isPointerLocked=()=>true;
const GW={welt:'',zeit:'',err:[],lager:null};
on('gen',c=>{GW.lager=c;});
const gOk=(c,msg)=>{if(!c)throw new Error(msg);};
const gStep=(n,dt)=>{for(let i=0;i<n;i++){time+=dt||.033;simUpdate(dt||.033);}};
function gStart(mode,seed,save){
  NET.mode='solo';NET.id=1;NET.ws=null;NET.players.clear();NET.names.clear();
  beginRun(seed,save||null,mode);loadCb=null;enterPlay();
  G.interT=9999;P.hp=maxHp();loot=[];enemies=[];
}
const gInto=(V,r,dx,dz)=>{const R=V.rooms[r];P.x=R.cx+.5+(dx||0);P.y=R.y0;P.z=R.cz+.5+(dz||0);P.vx=P.vy=P.vz=0;P.dead=false;};
const gOut=()=>{P.x=P.spawnX;P.z=P.spawnZ;P.y=surfaceFeet(Math.floor(P.x),Math.floor(P.z))+.1;P.vx=P.vy=P.vz=0;};
const gShut=(V,r)=>V.rooms[r].doors.map(D=>D.cells.filter(c=>blocks[c]===B.VDOOR).length).join('/');
const gFull=()=>vaults.findIndex(V=>['combat','trap','dark'].every(k=>V.rooms.some(R=>R.k===k)));
const gRoom=(V,k)=>V.rooms.findIndex(R=>R.k===k);
const gKillAll=()=>{for(const e of enemies.slice())if(!e.dead)damageEnemy(e,1e7,false,0,0,1,0);};
const gHash=()=>{let h=2166136261;for(let i=0;i<blocks.length;i++){h^=blocks[i];h=Math.imul(h,16777619);}return h>>>0;};
const gPlan=()=>JSON.stringify(vaults);
/* Räume der Reihe nach räumen (Host/Solo): Spieler in jeden Raum stellen, Gegner sofort töten */
function gClear(i,upTo){
  const V=vaults[i],S=G.vaults[i];
  for(let r=0;r<(upTo===undefined?V.rooms.length:upTo);r++){
    gInto(V,r);gStep(12);
    for(let n=0;S.a>=0&&S.a!==r&&n<10;n++)gStep(6);                    /* ein Kampf in einem anderen Raum ruht erst nach 0,6 s */
    for(let n=0;S.a===r&&n<300;n++){gStep(8);gInto(V,r);P.hp=maxHp();gKillAll();}
    gOk(S.a<0,'Raum '+r+' ('+V.rooms[r].k+') wird nicht fertig: a='+S.a+' c='+S.c+' tot='+P.dead+' gegner='+enemies.length);
    enemies=[];P.hp=maxHp();
  }
}

/* ---------- Weltprüfung: ein Gewölbe gegen die Vorgaben halten ---------- */
const GW_SHELL=()=>new Set([B.VAULT,B.VDOOR,B.VLAMP,B.VRUNE,B.VCHEST,B.VOPEN,B.SPIKES,B.MINE,B.FLAMER]);
function gCheckVault(V,camp){
  const n=V.rooms.length,ks=V.rooms.map(R=>R.k),tag='Gewölbe '+(V.n+1)+' ';
  gOk(n>=5&&n<=7,tag+n+' Räume');
  gOk(ks[n-3]==='store'&&ks[n-2]==='guard'&&ks[n-1]==='treasure'&&ks.slice(0,n-3).every(k=>k==='combat'||k==='trap'||k==='dark'),tag+'Raumfolge '+ks.join(','));
  gOk([BIOME.SWAMP,BIOME.ASH,BIOME.SHROOM,BIOME.DESERT,BIOME.SNOW,BIOME.AUTUMN].includes(V.bio)&&biomeAt(V.ent[0],V.ent[2])===V.bio,tag+'Biom '+V.bio+' am Eingang '+biomeAt(V.ent[0],V.ent[2]));
  /* Höhe 3–12, Abstand zum Lager */
  let dmin=1e9;
  const dist=(x,z)=>{dmin=Math.min(dmin,Math.hypot(x+.5-camp.bx-.5,z+.5-camp.bz-.5));};
  for(const R of V.rooms){
    gOk(R.y0-1>=3&&R.y1+1<=12,tag+'Raum '+R.i+' liegt auf Höhe '+(R.y0-1)+'–'+(R.y1+1));
    for(const x of [R.x0-1,R.x1+1])for(const z of [R.z0-1,R.z1+1])dist(x,z);
  }
  for(let q=0;q<=V.st.Q+2;q++)dist(V.st.x+V.d[0]*q,V.st.z+V.d[1]*q);
  gOk(dmin>=45,tag+'nur '+dmin.toFixed(1)+' m vom Startlager');
  gOk(V.f>SEA,tag+'Eingang unter Wasser: '+V.f);
  /* Flutung ab dem Treppenfuss durch alles Begehbare: bleibt in der Anlage, berührt weder Wasser noch Lava, erreicht jeden Raum und den Ausgang */
  const seen=new Set(),st=[],N=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
  const s0=[Math.floor(V.nodes[1][0]),V.fy+1,Math.floor(V.nodes[1][2])];
  st.push(s0);seen.add(bIdx(s0[0],s0[1],s0[2]));
  let outside=false;
  while(st.length){
    const c=st.pop();
    gOk(seen.size<60000,tag+'Flutung läuft aus');
    if(c[1]>=V.f){outside=true;continue;}                              /* über dem Stollenmund: draussen */
    gOk(inVault(c[0]+.5,c[1]+.5,c[2]+.5)===V.n+1,tag+'offen zur Umgebung bei '+c.join(',')+' (Block '+getB(c[0],c[1],c[2])+')');
    for(const d of N){
      const x=c[0]+d[0],y=c[1]+d[1],z=c[2]+d[2],t=getB(x,y,z);
      gOk(t!==B.WATER&&t!==B.LAVA,tag+(t===B.WATER?'Wasser':'Lava')+' an '+[x,y,z].join(','));
      if(t!==B.AIR&&t!==B.VDOOR)continue;
      const i=bIdx(x,y,z);
      if(!seen.has(i)){seen.add(i);st.push([x,y,z]);}
    }
  }
  gOk(outside,tag+'Treppe erreicht die Oberfläche nicht');
  for(const R of V.rooms)gOk(seen.has(bIdx(R.cx,R.y0,R.cz)),tag+'Raum '+R.i+' ('+R.k+') ist nicht erreichbar');
  /* Hülle: rund um jeden Raum nur Gewölbeblöcke, keine Lücke */
  const SH=GW_SHELL();
  for(const R of V.rooms)for(let y=R.y0-1;y<=R.y1+1;y++)for(let z=R.z0-1;z<=R.z1+1;z++)for(let x=R.x0-1;x<=R.x1+1;x++){
    if(x>=R.x0&&x<=R.x1&&y>=R.y0&&y<=R.y1&&z>=R.z0&&z<=R.z1)continue;
    const t=getB(x,y,z);
    gOk(SH.has(t)||(t===B.AIR&&R.doors.some(D=>D.cells.includes(bIdx(x,y,z)))),tag+'Hülle von Raum '+R.i+' hat Block '+t+' bei '+[x,y,z].join(','));
  }
  /* Eingang: vom Vorplatz kommt man zu Fuss weg (Stufen bis 1 Block, kein Wasser) */
  const ex=Math.floor(V.ent[0]),ez=Math.floor(V.ent[2]),w=new Set([ex+ez*WX]),ws=[[ex,ez]];
  while(ws.length&&w.size<500){
    const c=ws.pop(),h=groundFeet(c[0],c[1]);
    for(const d of VDIR){
      const x=c[0]+d[0],z=c[1]+d[1],k=x+z*WX;
      if(x<2||z<2||x>WX-3||z>WZ-3||w.has(k)||Math.abs(groundFeet(x,z)-h)>1||getB(x,groundFeet(x,z),z)===B.WATER)continue;
      w.add(k);ws.push([x,z]);
    }
  }
  gOk(w.size>=500,tag+'Eingang ist von der Oberfläche abgeschnitten ('+w.size+' Felder)');
  gOk(Math.abs(groundFeet(ex,ez)-V.f)<=1,tag+'Vorplatz liegt nicht auf dem Gelände');
  /* Einrichtung */
  const cnt=(R,b)=>{let c=0;for(let y=R.y0;y<=R.y1;y++)for(let z=R.z0;z<=R.z1;z++)for(let x=R.x0;x<=R.x1;x++)if(getB(x,y,z)===b)c++;return c;};
  const store=V.rooms[n-3],tr=V.rooms[n-1];
  gOk(cnt(store,B.CRATE)===2&&cnt(store,B.VENDOR)===1,tag+'Vorratskammer: '+cnt(store,B.CRATE)+' Kisten, '+cnt(store,B.VENDOR)+' Automaten');
  gOk(cnt(tr,B.VCHEST)===1&&blocks[V.chest]===B.VCHEST,tag+'Truhe fehlt');
  gOk(tr.doors[0].cells.every(c=>blocks[c]===B.VDOOR),tag+'Schatzkammer steht offen');
  for(const R of V.rooms){
    if(R.k==='dark'){for(const l of lamps.values())gOk(!(l[0]>R.x0-1&&l[0]<R.x1+2&&l[2]>R.z0-1&&l[2]<R.z1+2&&l[1]<R.y1+2&&l[1]>R.y0-2),tag+'Lampe im dunklen Gang');gOk(V.niches.filter(q=>q[0]===R.i).length===4,tag+'Nischen fehlen');}
    if(R.k!=='trap')continue;
    /* Fallenraum: es gibt einen Weg von Tür zu Tür ohne Stachelfeld, Mine und Feuerstreifen */
    const bad=new Set(),W=R.x1-R.x0+3,at=(x,z)=>(x-R.x0+1)+(z-R.z0+1)*W;
    let nt=0;
    for(const t of V.traps){
      const p=idxToXYZ(t[0]);
      if(p[0]<R.x0||p[0]>R.x1||p[2]<R.z0||p[2]>R.z1)continue;
      nt++;bad.add(at(p[0],p[2]));
      gOk(DEV_BY_BLOCK[blocks[t[0]]]&&devs.has(t[0])&&devs.get(t[0]).w===1&&devs.get(t[0]).o===0,tag+'Falle ist kein Weltgerät');
      if(blocks[t[0]]===B.FLAMER){const u=DEV_DIR[t[1]];for(let a=1;a<=4;a++)for(let b=-1;b<=1;b++)bad.add(at(p[0]+u[0]*a-u[1]*b,p[2]+u[1]*a+u[0]*b));}
    }
    gOk(nt>=8,tag+'Fallenraum mit nur '+nt+' Fallen');
    const a=R.doors[0],b=R.doors[1],go=[[a.x-a.u[0],a.z-a.u[1]]],sn=new Set([at(go[0][0],go[0][1])]);
    gOk(!bad.has(at(go[0][0],go[0][1])),tag+'Falle direkt hinter der Tür');
    while(go.length){
      const c=go.pop();
      for(const d of VDIR){const x=c[0]+d[0],z=c[1]+d[1];if(x<R.x0||x>R.x1||z<R.z0||z>R.z1||bad.has(at(x,z))||sn.has(at(x,z)))continue;sn.add(at(x,z));go.push([x,z]);}
    }
    gOk(sn.has(at(b.x-b.u[0],b.z-b.u[1])),tag+'kein sicherer Weg durch den Fallenraum');
  }
  return dmin;
}
function gWelt(){
  const SEEDS=[];
  for(let i=0;i<40;i++)SEEDS.push(i<8?[1,7,42,1234,99999,20261209,3141592,777777][i]:(i*7919+13)>>>0);
  const bio={},rooms=[0,0,0,0,0,0,0,0];
  let dmin=1e9,tGen=0,tV=0,tMax=0,any=0;
  const orig=vaultGen;
  vaultGen=c=>{const t=performance.now();orig(c);tV+=performance.now()-t;};
  try{
    G.mode='waves';
    for(const s of SEEDS)genWorld(s);                                  /* einschwingen (JIT), danach messen */
    tV=0;
    for(const s of SEEDS){
      const t=performance.now();genWorld(s);const ms=performance.now()-t;
      tGen+=ms;tMax=Math.max(tMax,ms);
      try{
        gOk(vaults.length===4,'Seed '+s+': '+vaults.length+' Gewölbe');
        let chests=0;for(let i=0;i<blocks.length;i++)if(blocks[i]===B.VCHEST)chests++;
        gOk(chests===4,'Seed '+s+': '+chests+' Truhen');
        for(const V of vaults){
          dmin=Math.min(dmin,gCheckVault(V,GW.lager));
          bio[BIOMES[V.bio].name]=(bio[BIOMES[V.bio].name]||0)+1;rooms[V.rooms.length]++;
          for(const o of vaults)if(o!==V)gOk(V.bb[2]<o.bb[0]||V.bb[0]>o.bb[2]||V.bb[3]<o.bb[1]||V.bb[1]>o.bb[3],'Gewölbe überlappen');
        }
        if(new Set(vaults.map(V=>V.bio)).size<4)any++;
      }catch(e){GW.err.push('Seed '+s+': '+e.message);}
    }
  }finally{vaultGen=orig;}
  const n=SEEDS.length;
  GW.gen=tGen/n;GW.vgen=tV/n;
  GW.welt=n+' Seeds × 4 Gewölbe · Räume 5/6/7: '+rooms.slice(5).join('/')+' · Biome '+Object.keys(bio).map(k=>k+' '+bio[k]).join(', ')+' · '+any+' Welten mit zwei Gewölben im selben Biom · kleinster Abstand zum Lager '+dmin.toFixed(1)+' m';
  GW.zeit='genWorld im Mittel '+(tGen/n).toFixed(1)+' ms (höchstens '+tMax.toFixed(1)+' ms), davon Gewölbe '+(tV/n).toFixed(1)+' ms';
}
window.addEventListener('load',()=>{try{gWelt();}catch(e){GW.err.push('FEHLER '+e.message+' | '+String(e.stack).split('\n').slice(1,3).join(' < '));}});

window.addEventListener('load',()=>setTimeout(()=>{
  const o=document.getElementById('__out'),L=[];
  const log=(...a)=>L.push(a.join(' '));
  const step=gStep,ok=gOk;
  const stepHp=n=>{for(let k=0;k<n;k++){P.hp=maxHp();step(1);}};          /* Zeit vorantreiben, ohne dass der Spieler im Kampf fällt */
  const T=(name,fn)=>{try{const r=fn();log('OK  '+name+(r!==undefined?' -> '+r:''));}catch(e){log('ERR '+name+': '+e.message+' | '+String(e.stack).split('\n').slice(1,4).join(' < '));}};
  const SEED=1;                                                       /* Gewölbe 2 (Pilzwald) hat sieben Räume mit allen Raumarten */
  let fired=[];
  on('vaultCleared',n=>fired.push(n));

  T('welt: 40 seeds × 4 gewölbe, dicht, erreichbar, 45 m vom lager',()=>{ok(!GW.err.length,GW.err.slice(0,4).join(' ; ')+(GW.err.length>4?' … ('+GW.err.length+')':''));return GW.welt;});
  T('zeit: genWorld',()=>{ok(GW.vgen<12,'Gewölbe kosten '+GW.vgen.toFixed(1)+' ms je Welt');return GW.zeit;});

  T('gleicher seed, gleiche gewölbe (auch in jedem modus)',()=>{
    const r=[];
    G.mode='waves';genWorld(SEED);
    const p0=gPlan(),h0=gHash();
    genWorld(4711);ok(gPlan()!==p0,'anderer Seed, gleiche Gewölbe');
    genWorld(SEED);ok(gPlan()===p0&&gHash()===h0,'zweiter Aufbau weicht ab');
    for(const m of ['hardcore','core','expedition']){
      G.mode=m;genWorld(SEED);
      ok(vaults.length===4,m+': '+vaults.length+' Gewölbe');
      for(const V of vaults)gCheckVault(V,GW.lager);
      r.push(m+(gPlan()===p0?' gleich':' eigene Lage'));
      genWorld(SEED);
    }
    G.mode='waves';genWorld(SEED);
    ok(gPlan()===p0&&gHash()===h0,'nach dem Moduswechsel weicht die Welt ab');
    return 'welt '+h0.toString(16)+' · '+r.join(' · ');
  });

  T('lage: inVault, vaultRoomAt',()=>{
    gStart('waves',SEED);
    const i=gFull(),V=vaults[i];
    ok(i>=0,'kein Gewölbe mit allen Raumarten');
    for(const R of V.rooms)ok(inVault(R.cx+.5,R.y0+.5,R.cz+.5)===i+1&&vaultRoomAt(V,R.cx+.5,R.y0+.5,R.cz+.5)===R.i,'Raum '+R.i+' nicht erkannt');
    for(const c of V.cors){const x=c.ax+c.u[0]*(c.len>>1)+.5,z=c.az+c.u[1]*(c.len>>1)+.5;ok(inVault(x,V.fy+1.5,z)===i+1&&vaultRoomAt(V,x,V.fy+1.5,z)===-1,'Gang nicht erkannt');}
    const S=V.st,mid=S.Q>>1;
    ok(inVault(S.x+V.d[0]*mid+.5,V.fy+Math.max(0,mid-2)+1.5,S.z+V.d[1]*mid+.5)===i+1,'Treppe nicht erkannt');
    ok(inVault(V.ent[0],V.ent[1]+3,V.ent[2])===0&&inVault(V.rooms[0].cx+.5,40,V.rooms[0].cz+.5)===0&&inVault(P.spawnX,P.spawnY,P.spawnZ)===0,'Oberfläche zählt als Gewölbe');
    ok(inVault(NaN,1,1)===0&&inVault(-5,5,-5)===0,'Unsinn zählt als Gewölbe');
    return 'Gewölbe '+(i+1)+' '+BIOMES[V.bio].name+': '+V.rooms.map(R=>VKIND[R.k].name).join(' → ');
  });

  T('unzerstörbar: hacke, wünsche, explosion, grabende gegner',()=>{
    gStart('waves',SEED);
    const i=gFull(),V=vaults[i],R=V.rooms[gRoom(V,'combat')],h0=gHash();
    const wall=[R.x0-1,R.y0+1,R.cz+2],lamp=[...lamps.values()].find(l=>l[3]===B.VLAMP).map(Math.floor);
    const tr=V.rooms[V.rooms.length-1].doors[0].cells[0],rune=[];
    for(let k=0;k<blocks.length&&!rune.length;k++)if(blocks[k]===B.VRUNE)rune.push(k);
    request('edits',{l:[bIdx(wall[0],wall[1],wall[2]),0,bIdx(lamp[0],lamp[1],lamp[2]),0,tr,0,V.chest,0,rune[0],0,bIdx(wall[0],wall[1],wall[2]),B.PLANK]});
    for(const b of [B.VAULT,B.VDOOR,B.VLAMP,B.VCHEST,B.VRUNE,B.VOPEN])ok(FIXED_BLOCKS.has(b)&&BLOCKS[b].hp===Infinity,'Block '+b+' ist abbaubar');
    doBoom({x:wall[0]+1.5,y:wall[1]+.5,z:wall[2]+.5,r:8,dmg:400,bp:1,k:''},1);
    doBoom({x:V.ent[0]-V.d[0]*3,y:V.f+1,z:V.ent[2]-V.d[1]*3,r:8,dmg:400,bp:1,k:''},1);
    const e=makeEnemy('brute',R.x0+1.2,R.y0,R.cz+2.5,false,0);e.stuckT=99;enemies.push(e);
    for(let k=0;k<200;k++)enemyDig(e,-1,0);
    enemies=[];step(5);
    let n=0;const SH=GW_SHELL();
    for(const Q of V.rooms)for(let y=Q.y0-1;y<=Q.y1+1;y++)for(let z=Q.z0-1;z<=Q.z1+1;z++)for(let x=Q.x0-1;x<=Q.x1+1;x++){
      if(x>=Q.x0&&x<=Q.x1&&y>=Q.y0&&y<=Q.y1&&z>=Q.z0&&z<=Q.z1)continue;
      n++;ok(SH.has(getB(x,y,z))||Q.doors.some(D=>D.cells.includes(bIdx(x,y,z))),'Hülle beschädigt bei '+[x,y,z]);
    }
    for(let q=1;q<=V.st.Q;q++)ok(solid(V.st.x+V.d[0]*q,V.fy+Math.max(0,q-2),V.st.z+V.d[1]*q),'Treppe beschädigt bei Stufe '+q);
    ok(blocks[V.chest]===B.VCHEST&&blocks[tr]===B.VDOOR&&blocks[rune[0]]===B.VRUNE,'Truhe, Tür oder Rune fehlen');
    /* innen darf gebaut und wieder abgebaut werden */
    const c=bIdx(R.cx,R.y0+2,R.cz);
    request('edits',{l:[c,B.PLANK]});ok(blocks[c]===B.PLANK,'innen lässt sich nicht bauen');
    request('edits',{l:[c,0]});ok(blocks[c]===B.AIR,'innen lässt sich nicht abbauen');
    return n+' Hüllenblöcke geprüft · welt '+(gHash()===h0?'unverändert':'nur ausserhalb der Hülle verändert');
  });

  T('fallen: ohne energie und besitzer, in jedem modus, nicht abbaubar',()=>{
    const r=[];
    for(const m of MODE_ORDER){
      gStart(m,SEED);
      const i=gFull(),V=vaults[i],R=V.rooms[gRoom(V,'trap')];
      const mine=[...devs.values()].filter(d=>d.w),all=devs.size;
      ok(mine.length===all&&all>=8&&mine.every(d=>d.o===0&&d.u===(DEVICES[d.k].flat?B.VAULT:0)),m+': Weltgeräte unvollständig');
      ok(devUsed()===0,m+': Fallen belegen '+devUsed()+' Energie');
      const sp=mine.find(d=>d.k==='spikes'&&Math.floor(d.x)>=R.x0&&Math.floor(d.x)<=R.x1&&Math.floor(d.z)>=R.z0&&Math.floor(d.z)<=R.z1);
      const fl=mine.find(d=>d.k==='flamer'),mi=mine.find(d=>d.k==='mine'&&Math.floor(d.x)>=R.x0&&Math.floor(d.x)<=R.x1&&Math.floor(d.z)>=R.z0&&Math.floor(d.z)<=R.z1);
      ok(sp&&fl&&mi,m+': Stachelfeld, Mine oder Flammenfalle fehlt');
      /* abbauen: Spitzhacke (Wunsch devSell), roher Wunsch, Explosion, Verschleiss */
      const sh=PR.shards,mt=inv.mats[B.METAL]|0;
      harvestBlock(Math.floor(sp.x),Math.floor(sp.y),Math.floor(sp.z),B.SPIKES);harvestBlock(Math.floor(fl.x),Math.floor(fl.y),Math.floor(fl.z),B.FLAMER);
      request('devSell',{i:mi.i});request('edits',{l:[sp.i,0,fl.i,0,mi.i,0]});
      doBoom({x:fl.x,y:fl.y,z:fl.z,r:6,dmg:400,bp:1,k:''},0);
      fl.hp=-50;sp.hp=0;
      P.x=R.cx+.5;P.y=R.y0+2;P.z=R.cz+.5;P.vy=0;step(8);
      ok(devs.get(sp.i)===sp&&devs.get(fl.i)===fl&&blocks[sp.i]===B.SPIKES&&blocks[fl.i]===B.FLAMER&&blocks[mi.i]===B.MINE,m+': Falle wurde entfernt');
      ok(fl.hp===DEVICES.flamer.hp&&sp.hp===DEVICES.spikes.hp,m+': Fallen verschleissen ('+fl.hp+', '+sp.hp+')');
      ok(PR.shards===sh&&(inv.mats[B.METAL]|0)===mt,m+': Abbau zahlt etwas aus');
      /* Stachelfeld trifft Spieler und Gegner */
      P.x=sp.x;P.z=sp.z;P.y=sp.y+.5;P.vx=P.vy=P.vz=0;P.hp=maxHp();P.armor=0;P.slowT=0;
      const hp0=P.hp;step(40);
      ok(P.hp<hp0&&P.hp>hp0-60&&P.slowT>0,m+': Stachelfeld trifft den Spieler nicht ('+hp0+' -> '+P.hp+')');
      gOut();P.hp=maxHp();
      const e=makeEnemy('walker',sp.x,sp.y+.5,sp.z,false,0);e.speed=0;e.hp=e.maxHp=1e5;enemies.push(e);
      step(60);
      ok(e.hp<1e5&&devs.get(sp.i)===sp&&sp.hp===DEVICES.spikes.hp,m+': Stachelfeld trifft Gegner nicht oder zerfällt');
      enemies=[];
      /* Flammenfalle zündet, wenn ein Spieler davorsteht */
      const u=DEV_DIR[fl.d];fires=[];fl.cd=0;
      P.x=fl.x+u[0]*2;P.z=fl.z+u[1]*2;P.y=fl.y-.5;P.vx=P.vy=P.vz=0;step(3);
      ok(fires.length>=2,m+': Flammenfalle zündet nicht');
      gOut();fires=[];P.burnT=0;step(3);P.hp=maxHp();
      /* Mine: der Spieler tritt darauf */
      P.x=mi.x;P.z=mi.z;P.y=mi.y+.5;P.vx=P.vy=P.vz=0;P.armor=0;
      const hp1=P.hp;step(6);
      ok(!devs.has(mi.i)&&blocks[mi.i]===B.VAULT&&P.hp<hp1,m+': Mine zündet nicht ('+blocks[mi.i]+', '+hp1+' -> '+P.hp+')');
      r.push(m+' '+all);
    }
    return 'Weltgeräte je Modus: '+r.join(' · ')+' · Energie 0';
  });

  T('Kampfraum mit offenem Rückweg und einer Gruppe',()=>{
    gStart('waves',SEED);
    const i=gFull(),V=vaults[i],S=G.vaults[i],r=gRoom(V,'combat'),R=V.rooms[r];
    gInto(V,r,R.doors[0].u[0]*(R.doors[0].u[0]?R.hx:0),R.doors[0].u[1]*(R.doors[0].u[1]?R.hz:0));stepHp(12);
    ok(S.a<0&&gShut(V,r)==='0/0'&&!enemies.length,'Kampf beginnt schon an der Tür');
    gInto(V,r);stepHp(12);
    ok(S.a===r&&gShut(V,r)==='0/15','Türen schliessen nicht: a='+S.a+' türen='+gShut(V,r));
    stepHp(40);
    const n1=enemies.filter(e=>!e.dead&&e.vr).length;
    ok(n1>=3&&S.bs[r]===1&&enemies.every(e=>vaultRoomAt(V,e.x,e.y+.4,e.z)===r),'erster Schub: '+n1+' Gegner, bs='+S.bs[r]);
    stepHp(120);ok(S.bs[r]===1&&S.a===r&&n1===3&&enemies.length===n1,'Kein Nachschub im Kampf');
    gKillAll();stepHp(45);
    ok(S.a<0&&vaultDone(S,r)&&gShut(V,r)==='0/0','Raum nicht geräumt: a='+S.a+' c='+S.c+' türen='+gShut(V,r));
    gInto(V,r);stepHp(40);
    ok(S.a<0&&!enemies.filter(e=>!e.dead).length,'geräumter Raum beginnt von vorn');
    return 'schub 1: '+n1 +' · türen 0/15 → 0/0';
  });

  T('kampfraum öffnet, wenn der letzte spieler stirbt oder geht',()=>{
    gStart('core',SEED);                                              /* Kernverteidigung: der Tod beendet die Runde nicht */
    const i=gFull(),V=vaults[i],S=G.vaults[i],r=gRoom(V,'combat');
    gInto(V,r);step(50);
    ok(S.a===r&&gShut(V,r)==='0/15'&&enemies.length>0,'Kampf läuft nicht');
    P.hp=1;P.armor=0;damagePlayer(9999,P.x+1,P.z);step(40);
    ok(P.dead&&S.a<0&&!vaultDone(S,r)&&gShut(V,r)==='0/0','nach dem Tod: a='+S.a+' türen='+gShut(V,r));
    const ids=enemies.map(e=>e.id).join();
    step(Math.ceil(11/.033));ok(!P.dead,'kein Wiedereinstieg');
    gInto(V,r);step(50);
    ok(S.a===r&&gShut(V,r)==='0/15'&&S.bs[r]===1&&ids===enemies.map(e=>e.id).join(),'Kampf geht nicht weiter: a='+S.a+' bs='+S.bs[r]);
    gOut();step(40);
    ok(S.a<0&&!vaultDone(S,r)&&gShut(V,r)==='0/0','nach dem Abgang: a='+S.a+' türen='+gShut(V,r));
    return 'tod → offen · zurück → dieselbe Gruppe · abgang → offen';
  });

  T('dunkler gang: keine lampen, kriecher aus den nischen',()=>{
    gStart('waves',SEED);
    const i=gFull(),V=vaults[i],S=G.vaults[i],r=gRoom(V,'dark');
    gInto(V,r);P.hp=maxHp();stepHp(130);
    const n=enemies.length;
    ok(n===2&&enemies.every(e=>e.type==='crawler')&&vaultDone(S,r),'Hinterhalt: '+n+' '+enemies.map(e=>e.type).join(','));
    enemies=[];gOut();stepHp(10);gInto(V,r);stepHp(130);
    ok(!enemies.length,'Hinterhalt kommt ein zweites Mal');
    return n+' Kriecher in einem Hinterhalt';
  });

  T('vorratskammer: zwei kisten, automat',()=>{
    gStart('waves',SEED);
    const i=gFull(),V=vaults[i],R=V.rooms[V.rooms.length-3];
    let c=null,v=0;
    for(let z=R.z0;z<=R.z1;z++)for(let x=R.x0;x<=R.x1;x++){const t=getB(x,R.y0,z);if(t===B.CRATE)c=[x,R.y0,z];else if(t===B.VENDOR)v++;}
    gInto(V,R.i);step(10);
    ok(!enemies.length&&G.vaults[i].a<0,'Vorratskammer ist nicht ruhig');
    loot=[];request('open',{x:c[0],y:c[1],z:c[2]});step(3);
    ok(getB(c[0],c[1],c[2])===B.AIR&&loot.length>0&&v===1,'Kiste lässt sich nicht öffnen');
    return 'kiste: '+loot.length+' Teile · automat steht';
  });

  T('wächter: genau einer, elite, variante des bioms, sechs fähigkeiten',()=>{
    const r=[];
    gStart('waves',SEED);
    const i=gFull(),V=vaults[i],S=G.vaults[i],g=vaultGuardRoom(V),R=V.rooms[g],bio0=V.bio;
    gClear(i,g);
    gInto(V,g);step(60);
    let gd=enemies.filter(e=>e.vg);
    ok(S.a===g&&gd.length===1&&gd[0].elite&&gd[0].type===V.gt&&(V.gt==='brute'||V.gt==='shield'),'Wächter: '+gd.length+' '+(gd[0]&&gd[0].type));
    ok(gd[0].v===((BIOMES[V.bio]||{}).variant||0)&&G.bossId===gd[0].id,'Variante '+gd[0].v+' / Balken '+G.bossId);
    ok(gShut(V,g)==='0/15'&&gShut(V,g+1)==='15','Türen im Wächterraum: '+gShut(V,g)+' '+gShut(V,g+1));
    const e=gd[0];e.speed=0;e.hp=e.maxHp=1e7;
    const far=()=>{P.x=R.cx+.5+4;P.z=R.cz+.5;P.y=R.y0;P.vx=P.vy=P.vz=0;e.x=R.cx+.5-4;e.z=R.cz+.5;e.y=R.y0;e.vc=0;e.va=0;e.kx=e.kz=0;P.hp=maxHp();P.slowT=0;P.poisonT=0;};
    const TESTS={
      pool:()=>{VT.pools=[];far();step(3);ok(VT.pools.length===1,'keine Pfütze');P.x=e.x;P.z=e.z;P.y=e.y+3;P.vy=0;e.x+=4;step(25);ok(P.poisonT>0,'Pfütze vergiftet nicht');return 'Pfütze vergiftet';},
      ember:()=>{projs=[];far();step(3);const n=projs.filter(p=>p.kind==='ember').length;ok(n===3,n+' Glutbrocken');projs=[];fires=[];return '3 Glutbrocken';},
      brood:()=>{far();const n0=enemies.length;step(3);const n=enemies.length-n0;ok(n===1&&enemies.slice(-n).every(q=>q.type==='crawler'),n+' Kriecher');enemies=enemies.filter(q=>q===e);return n+' Kriecher';},
      burrow:()=>{far();const x0=e.x;step(60);ok(Math.hypot(e.x-P.x,e.z-P.z)<3.2&&e.x!==x0&&vaultRoomAt(V,e.x,e.y+.4,e.z)===g,'taucht nicht beim Spieler auf: '+Math.hypot(e.x-P.x,e.z-P.z).toFixed(1));return 'taucht '+Math.hypot(e.x-P.x,e.z-P.z).toFixed(1)+' m neben dem Spieler auf';},
      frost:()=>{far();P.x=e.x+4;P.z=e.z;step(3);ok(P.slowT>0,'Frostpuls verlangsamt nicht');return 'Frostpuls verlangsamt';},
      charge:()=>{far();const hp=P.hp;P.armor=0;step(3);ok(e.vc>0,'kein Sturmlauf');step(40);ok(P.hp<hp,'Sturmlauf trifft nicht');return 'Sturmlauf trifft ('+Math.round(hp-P.hp)+')';}
    };
    for(const b of [BIOME.SWAMP,BIOME.ASH,BIOME.SHROOM,BIOME.DESERT,BIOME.SNOW,BIOME.AUTUMN]){
      V.bio=b;
      const A=vaultGuard(V);
      ok(A&&TESTS[A.k],'Biom '+b+' ohne Fähigkeit');
      r.push(A.name+': '+TESTS[A.k]());
      ok(S.a===g,'Kampf bricht ab bei '+A.name);
    }
    V.bio=bio0;
    ok(new Set(Object.values(VGUARD).map(A=>A.k)).size===6,'Fähigkeiten doppelt');
    /* hinausgehen geht nicht (Türen zu) – nach Tod und Rückkehr steht kein zweiter Wächter da */
    enemies=enemies.filter(q=>q===e);far();step(20);
    gOut();step(40);ok(S.a<0,'Kampf ruht nicht');
    gInto(V,g);step(80);
    gd=enemies.filter(q=>q.vg&&!q.dead);
    ok(S.a===g&&gd.length===1&&gd[0]===e,'nach der Rückkehr '+gd.length+' Wächter');
    damageEnemy(e,1e9,false,0,0,1,0);step(10);
    gKillAll();step(50);                                              /* auch die Brut des Sporenwächters muss fallen */
    ok(e.dead&&S.a<0&&vaultDone(S,g)&&gShut(V,g)==='0/0'&&gShut(V,g+1)==='0'&&!G.bossId,'Wächter tot: a='+S.a+' türen='+gShut(V,g)+' '+gShut(V,g+1));
    gInto(V,g);step(80);
    ok(!enemies.filter(q=>q.vg&&!q.dead).length&&S.a<0,'Wächter kommt ein zweites Mal');
    return r.join(' · ');
  });

  T('truhe: versiegelt, dann genau einmal, sicher episch oder legendär, 60–100 splitter',()=>{
    gStart('waves',SEED);
    const i=gFull(),V=vaults[i],S=G.vaults[i],g=vaultGuardRoom(V),p=idxToXYZ(V.chest);
    gClear(i,g);
    loot=[];fired=[];
    P.x=p[0]+.5;P.y=p[1];P.z=p[2]+1.5;
    request('vtOpen',{i:V.chest});step(3);
    ok(!S.o&&blocks[V.chest]===B.VCHEST&&!loot.length&&!fired.length,'Truhe öffnet vor dem Wächter');
    gClear(i);
    const pts=PR.pts;
    loot=[];gOut();request('vtOpen',{i:V.chest});step(3);
    ok(!S.o&&!loot.length,'Truhe öffnet aus der Ferne');
    gInto(V,V.rooms.length-1);loot=[];
    request('vtOpen',{i:V.chest});
    const w=loot.filter(l=>l.k==='weapon'),sh=loot.filter(l=>l.k==='shard').reduce((a,l)=>a+l.n,0);
    ok(S.o===1&&blocks[V.chest]===B.VOPEN,'Truhe bleibt zu');
    ok(w.length===1&&w[0].w.rar>=2,'Waffen: '+w.map(l=>l.w.rar).join(','));
    ok(sh>=60&&sh<=100,'Splitter: '+sh);
    ok(fired.join()===String(i+1)&&PR.pts===pts+1,'Belohnung: fired='+fired.join()+' pts '+pts+' -> '+PR.pts);
    const n=loot.length;
    request('vtOpen',{i:V.chest});EV.vault({v:i,by:1});emitEv('vault',{v:i,by:1});step(3);
    ok(loot.length<=n&&fired.length===1&&PR.pts===pts+1,'Truhe zahlt zweimal: beute '+n+' -> '+loot.length+' fired='+fired.join()+' pts='+PR.pts);
    let lo=9;for(let k=0;k<400;k++)lo=Math.min(lo,rollWeapon('vault',0).w.rar);
    ok(lo===2,'Quelle vault liefert Seltenheit '+lo);
    return 'waffe '+RARITY[w[0].w.rar].name+' · '+sh+' Splitter · +1 Fähigkeitspunkt · Ereignis vaultCleared('+fired[0]+')';
  });

  T('belohnung je modus',()=>{
    const r=[];
    for(const m of MODE_ORDER){
      gStart(m,SEED);
      const i=gFull(),V=vaults[i],S=G.vaults[i];
      gClear(i);gInto(V,V.rooms.length-1);
      const pts=PR.pts,pend=RL.pend.length,rep=G.exp?G.exp.rep:0,bp=G.exp?G.exp.bp.length:0;
      fired=[];request('vtOpen',{i:V.chest});step(2);
      ok(S.o===1&&fired.join()===String(i+1),m+': Ereignis '+fired.join());
      if(m==='waves'||m==='core'){ok(PR.pts===pts+1&&RL.pend.length===pend,m+': Punkte '+pts+' -> '+PR.pts);r.push(m+' +1 Punkt');}
      else if(m==='hardcore'){
        const c=RL.pend.length?RL.pend[RL.pend.length-1].c:[];
        ok(PR.pts===pts&&RL.pend.length===pend+1&&c.length===3&&c.every(k=>RELICS[k].rar===3&&!RELICS[k].curse),m+': Relikte '+c.join(',')+' Punkte '+PR.pts);
        r.push(m+' Wahl aus '+c.map(k=>RELICS[k].name).join('/'));
      }else{
        ok(PR.pts===pts&&RL.pend.length===pend&&G.exp.rep===rep+3,m+': Punkte '+PR.pts+' Ruf '+rep+' -> '+G.exp.rep);
        r.push(m+' nichts zusätzlich (34-expedition.js: +3 Ruf'+(G.exp.bp.length>bp?', Bauplan':'')+')');
      }
      request('vtOpen',{i:V.chest});step(2);ok(fired.length===1,m+': zweites Ereignis');
    }
    return r.join(' · ');
  });

  T('wellen: pause hält unter tage, laufende welle folgt nach unten',()=>{
    const r=[];
    gStart('waves',SEED);
    const i=gFull(),V=vaults[i],S=G.vaults[i],rs=V.rooms.length-3;
    G.interT=5;gOut();step(30);
    ok(G.interT<4.1&&G.waveState==='inter','Pause läuft oben nicht: '+G.interT);
    const t0=G.interT;gInto(V,0);step(60);
    ok(Math.abs(G.interT-t0)<.05&&VT.hold,'Pause läuft unter Tage weiter: '+t0+' -> '+G.interT);
    hudSlow();updateHUD(.03);
    ok(UI.hWaveSub.textContent.includes('Gewölbe'),'Anzeige: '+UI.hWaveSub.textContent);
    r.push('pause steht bei '+G.interT.toFixed(1)+' s');
    gOut();step(40);ok(G.interT<t0-1&&!VT.hold,'Pause läuft oben nicht weiter');
    /* laufende Welle: Gegner erscheinen am Treppenfuss und im letzten offenen Raum, Bosse am Eingang */
    enemies=[];gClear(i,rs+1);
    gInto(V,rs);step(3);G.waveState='combat';refreshTargets();
    let foot=0,room=0;
    for(let k=0;k<60;k++){
      const s=findSpawnSpot('walker',frameTargets);
      ok(s&&inVault(s[0],s[1]+.4,s[2])===i+1,'Gegner erscheint ausserhalb: '+s);
      const q=vaultRoomAt(V,s[0],s[1]+.4,s[2]);
      if(q<0)foot++;else{room++;ok(q===rs,'Gegner erscheint in Raum '+q+' statt '+rs);}
    }
    ok(foot>5&&room>5,'Verteilung Treppenfuss/Raum: '+foot+'/'+room);
    const b=findSpawnSpot('boss',frameTargets);
    ok(Math.hypot(b[0]-V.ent[0],b[2]-V.ent[2])<1&&!inVault(b[0],b[1]+3,b[2]),'Boss erscheint nicht am Eingang');
    r.push('spawns treppenfuss/raum '+foot+'/'+room);
    /* Laufender Kampf: kein Nachschub im Raum, Rückzug darf die Welle nicht blockieren. */
    const g=vaultGuardRoom(V);
    gInto(V,g);G.waveState='inter';step(12);ok(S.a===g,'Wächterkampf läuft nicht');
    G.waveState='combat';refreshTargets();
    const s=findSpawnSpot('walker',frameTargets);
    ok(!inVault(s[0],s[1]+.4,s[2]),'Verstärkung im Raumkampf');
    G.spawnT=0;G.queue=['walker'];updateWaves(.1);
    ok(G.queue.length===1,'Welle schickt Nachschub');
    G.queue=[];const local=makeEnemy('walker',P.x,P.y,P.z,false,0);
    local.vr=i*8+g+1;enemies=[local];gOut();refreshTargets();updateWaves(.1);
    ok(G.waveState==='inter'&&enemies.includes(local),'Rückzug blockiert Wellenende');
    /* ein Gegner von der Oberfläche findet den Weg nach unten */
    gStart('waves',SEED);
    gInto(V,0);G.interT=9999;step(5);
    const e=makeEnemy('walker',V.ent[0]+V.d[0]*6,groundFeet(Math.floor(V.ent[0]+V.d[0]*6),Math.floor(V.ent[2]+V.d[1]*6)),V.ent[2]+V.d[1]*6,false,0);
    e.hp=e.maxHp=1e6;enemies.push(e);
    let t=0;
    for(;t<1500&&Math.hypot(e.x-P.x,e.z-P.z)>2.5;t++){step(1);P.hp=maxHp();gInto(V,0);}
    ok(Math.hypot(e.x-P.x,e.z-P.z)<=2.5&&inVault(e.x,e.y+.4,e.z)===i+1,'Gegner kommt nicht hinunter: '+[e.x,e.y,e.z].map(v=>v.toFixed(1))+' nach '+t+' Schritten');
    r.push('schlurfer von oben in '+(t*.033).toFixed(0)+' s beim Spieler');
    /* Kernverteidigung: der Reaktor entscheidet zuerst · Expedition: keine Wellen */
    gStart('core',SEED);gInto(vaults[0],0);step(5);G.waveState='combat';refreshTargets();
    for(let k=0;k<20;k++){const s=findSpawnSpot('walker',frameTargets);ok(s&&!inVault(s[0],s[1]+.4,s[2]),'Kernverteidigung: Gegner erscheint im Gewölbe');}
    gStart('expedition',SEED);gInto(vaults[0],0);G.interT=5;step(30);
    ok(!VT.hold&&!rule('waves'),'Expedition hält eine Wellenpause');
    r.push('kern: reaktor zuerst · expedition: keine wellen');
    return r.join(' · ');
  });

  T('wetter: unter tage kein nebel, kein himmelslicht, keine partikel',()=>{
    gStart('waves',SEED);
    const i=gFull(),V=vaults[i];
    G.event='leafstorm';
    if(!has(EVENTS,G.event))G.event=EVENT_IDS.find(k=>EVENTS[k].wx==='leaf')||EVENT_IDS[0];
    G.wave=4;G.waveState='combat';G.queue=[];wx.id=G.event;G.eventT=1;
    gOut();computeViewBasis();for(let k=0;k<40;k++)fire('frame',.1);
    const a=computeEnv();
    ok(VT.dark===0&&!mod('wxOff',false),'oben gilt schon als unter Tage');
    particles=[];wx.acc=30;wxParticles(.1);
    const pa=particles.length;
    gInto(V,gRoom(V,'combat'));computeViewBasis();for(let k=0;k<40;k++)fire('frame',.1);
    const b=computeEnv();
    ok(VT.dark===1&&mod('wxOff',false)===true,'unten nicht erkannt: '+VT.dark);
    particles=[];wx.acc=30;wxParticles(.1);
    ok(pa>0&&particles.length===0,'Wetterpartikel oben/unten: '+pa+'/'+particles.length);
    const lum=c=>c[0]+c[1]+c[2];
    ok(lum(b.lightCol)===0&&lum(b.sunC)===0&&b.night===0&&b.cloud===0,'Himmelslicht unter Tage: '+b.lightCol);
    ok(lum(b.fog)<.06&&lum(b.amb)>.35&&lum(b.amb)<.40&&b.fogFar>=50&&b.fogNear>=6,'Nebel unter Tage: '+b.fog.map(v=>v.toFixed(2))+' '+b.fogNear+'–'+b.fogFar);
    ok(mod('ambience',BIOMES[V.bio])!==BIOMES[V.bio]&&!mod('ambience',BIOMES[V.bio]).wx,'Biom-Stimmung bleibt unter Tage');
    wx.id='';G.event='';G.eventT=0;
    const c=computeEnv();
    ok(JSON.stringify(c.fog)===JSON.stringify(b.fog)&&c.fogFar===b.fogFar,'Ereignis ändert die Sicht unter Tage');
    return 'oben nebel '+a.fog.map(v=>v.toFixed(2)).join('/')+' sicht '+Math.round(a.fogFar)+' m · unten '+b.fog.map(v=>v.toFixed(2)).join('/')+' sicht '+Math.round(b.fogFar)+' m · partikel '+pa+' → 0';
  });

  T('anzeige: eingang erst gesehen, karte unter tage, zeile unter der karte',()=>{
    gStart('waves',SEED);
    const i=gFull(),V=vaults[i],S=G.vaults[i];
    step(10);
    ok(G.vaults.every(q=>!q.e),'Eingang schon am Start bekannt');
    const dots=[];
    const ctxOk=()=>{drawMinimap();render();updateHUD(.03);hudSlow();};
    ctxOk();
    P.x=V.ent[0]+V.d[0]*10;P.z=V.ent[2]+V.d[1]*10;P.y=surfaceFeet(Math.floor(P.x),Math.floor(P.z))+.1;step(15);
    ok(S.e===1&&G.vaults.filter(q=>q.e).length===1,'Eingang nicht als gesehen markiert');
    ctxOk();
    ok(!VT.hud.classList.contains('on'),'Zeile steht schon oben');
    gClear(i,2);gInto(V,1);for(let k=0;k<40;k++)fire('frame',.1);step(3);ctxOk();
    ok(VT.hud.classList.contains('on')&&VT.hud.textContent.includes('2 / '+V.rooms.length)&&VT.hud.textContent.includes(VKIND[V.rooms[1].k].name),'Zeile: '+VT.hud.textContent);
    ok((S.s&3)===3,'besuchte Räume: '+S.s);
    const px=mapCtx.getImageData(75,75,1,1).data;
    return 'zeile «'+VT.hud.firstChild.textContent+' | '+VT.hud.lastChild.textContent+'» · besucht '+S.s.toString(2);
  });

  T('spielstand: mitten im kampf laden, truhe und belohnung bleiben',()=>{
    gStart('waves',SEED);
    const i=gFull(),V=vaults[i],S=G.vaults[i],r=gRoom(V,'combat');
    gClear(i,r);gInto(V,r);stepHp(50);
    ok(S.a===r&&gShut(V,r)==='0/15'&&enemies.length>0,'Kampf läuft nicht');
    const c0=S.c,s0=S.s;
    const sv=JSON.parse(JSON.stringify(snapshotGame()));
    ok(validSave(sv)&&sv.ext.vaults&&sv.ext.vaults.l.length===4&&sv.gen===3,'Spielstand unvollständig: '+JSON.stringify(sv.ext.vaults));
    gStart('core',777);
    ok(G.vaults.every(q=>!q.c&&!q.s&&!q.o),'Zwischenlauf übernimmt den Stand');
    gStart('waves',sv.seed>>>0,sv);
    const V2=vaults[i],S2=G.vaults[i];
    ok(gPlan().length>100&&S2.c===c0&&S2.s===s0&&S2.a===-1&&S2.e===1,'Stand nach dem Laden: '+JSON.stringify(S2));
    ok(vaultRoomAt(V2,P.x,P.y+.4,P.z)===r&&gShut(V2,r)==='0/15','Spieler steht nicht im Raum oder Türen fehlen im Stand: '+gShut(V2,r));
    gOut();stepHp(12);
    ok(gShut(V2,r)==='0/0'&&S2.a<0,'Türen bleiben nach dem Laden zu: '+gShut(V2,r));
    gInto(V2,r);stepHp(50);
    ok(S2.a===r&&gShut(V2,r)==='0/15'&&enemies.length>0,'der Kampfraum beginnt nach dem Laden nicht neu');
    gClear(i);gInto(V2,V2.rooms.length-1);
    const pts=PR.pts;fired=[];
    request('vtOpen',{i:V2.chest});stepHp(2);
    ok(S2.o===1&&S2.rw===1&&PR.pts===pts+1&&fired.length===1,'Truhe nach dem Laden');
    const sv2=JSON.parse(JSON.stringify(snapshotGame()));
    gStart('waves',sv2.seed>>>0,sv2);
    const S3=G.vaults[i];
    ok(S3.o===1&&S3.rw===1&&blocks[vaults[i].chest]===B.VOPEN&&S3.c===(1<<vaults[i].rooms.length)-1,'Truhe nach dem zweiten Laden: '+JSON.stringify(S3));
    fired=[];EV.vault({v:i,by:1});request('vtOpen',{i:vaults[i].chest});
    ok(!fired.length&&PR.pts===sv2.pr.pts,'Belohnung nach dem Laden ein zweites Mal');
    /* kaputter Anhang und Stand eines älteren Generators */
    for(const bad of [{vaults:null},{vaults:'x'},{vaults:{l:'y'}},{vaults:{l:[null,7,'a',[],[NaN,{},'q',-5,1e99]]}},{vaults:{l:[[1e9,2,-7,5,5],[-1,-1,-1,-1,-1]]}},{vaults:{l:new Array(999).fill([1,1,1,1,1])}}])fire('restore',bad,false);
    ok(G.vaults.length===4&&G.vaults.every(q=>q.c>=0&&q.c<=127&&q.s>=0&&q.s<=127&&(q.o===0||q.o===1)&&q.a===-1),'Werte ausserhalb der Grenzen: '+JSON.stringify(G.vaults));
    const old=JSON.parse(JSON.stringify(sv2));old.gen=2;
    gStart('waves',old.seed>>>0,old);
    ok(G.vaults.every(q=>!q.c&&!q.o&&!q.rw)&&blocks[vaults[i].chest]===B.VCHEST,'Stand eines älteren Generators wird übernommen');
    return 'kampf: türen aus dem stand 0/15 → offen → neuer kampf · truhe offen bleibt offen · alter stand (gen 2) beginnt neu';
  });

  /* ---------- Mehrspieler: Host aufzeichnen, als Gast einspielen ---------- */
  let out=[];const fake={readyState:1,send:s=>out.push(JSON.parse(s)),close(){}};
  const kinds=l=>{const c={};for(const m of l){const k=m.t+(m.k?':'+m.k:'');c[k]=(c[k]||0)+1;}return Object.keys(c).sort().map(k=>k+'×'+c[k]).join(' ');};
  const nstep=n=>{for(let i=0;i<n;i++){time+=.033;simUpdate(.033);netTick(.033);}};
  const gast=(x,y,z,fl)=>{onNetMessage({t:'p',from:2,d:[x,y,z,0,0,'rifle',fl|0,100,0,0,1,0]});const o=NET.players.get(2);if(o){o.x=o.tx;o.y=o.ty;o.z=o.tz;}};
  const gastIn=(V,r)=>gast(V.rooms[r].cx+.5,V.rooms[r].y0,V.rooms[r].cz+.5);
  const q=(k,d,from)=>onNetMessage({t:'q',from:from||2,k,d});
  let hostMsgs=[],hostEnd=null,vi=0;

  T('host: gast verlässt das spiel im kampfraum',()=>{
    gStart('waves',SEED);
    const i=gFull(),V=vaults[i],S=G.vaults[i],r=gRoom(V,'combat');
    NET.mode='host';NET.id=1;NET.ws=fake;out=[];
    onNetMessage({t:'join',from:2,name:'Gast'});
    gOut();
    for(let k=0;k<r;k++){gastIn(V,k);nstep(12);for(let n=0;S.a===k&&n<200;n++){nstep(8);gastIn(V,k);gKillAll();}enemies=[];}
    gastIn(V,r);nstep(64);
    ok(S.a===r&&gShut(V,r)==='0/15'&&enemies.length>0,'Kampf des Gasts läuft nicht');
    onNetMessage({t:'leave',from:2});nstep(40);
    ok(!NET.players.size&&S.a<0&&!vaultDone(S,r)&&gShut(V,r)==='0/0','nach dem Verlassen: a='+S.a+' türen='+gShut(V,r));
    const oldSquad=enemies.map(e=>e.id);
    for(let n=0;n<8;n++){gInto(V,r);P.hp=maxHp();nstep(5);}
    ok(oldSquad.length>0&&enemies.length===oldSquad.length&&enemies.every(e=>oldSquad.includes(e.id)),"Zusätzliche oder neue Gegner nach Rückkehr");
    ok(S.a===r&&gShut(V,r)==='0/15','der Host kann den Raum danach nicht zu Ende spielen: a='+S.a+' türen='+gShut(V,r)+' tot='+P.dead+' hp='+P.hp+' gegner='+enemies.map(e=>e.type+'@'+vaultRoomAt(V,e.x,e.y+.4,e.z)).join(','));
    for(let n=0;S.a===r&&n<200;n++){nstep(8);gInto(V,r);P.hp=maxHp();gKillAll();}
    nstep(12);
    ok(vaultDone(S,r)&&gShut(V,r)==='0/0','Raum bleibt nach dem Kampf zu: a='+S.a+' türen='+gShut(V,r));
    NET.mode='solo';NET.ws=null;NET.players.clear();NET.names.clear();
    return 'gast weg → türen offen, stand bleibt · host räumt den raum zu ende';
  });

  T('host: gast löst räume aus, wünsche werden geprüft',()=>{
    gStart('waves',SEED);
    vi=gFull();
    const V=vaults[vi],S=G.vaults[vi],r=gRoom(V,'combat'),g=vaultGuardRoom(V);
    NET.mode='host';NET.id=1;NET.ws=fake;out=[];
    onNetMessage({t:'join',from:2,name:'Gast'});
    const init=out.find(m=>m.t==='init');
    ok(init&&init.seed===worldSeed&&!('vaults' in init),'init: '+Object.keys(init||{}));
    gOut();
    /* Gast allein im Kampfraum: Türen zu; Host oben, Gast am Boden -> Türen auf */
    for(let k=0;k<r;k++){gastIn(V,k);nstep(12);for(let n=0;S.a===k&&n<200;n++){nstep(8);gastIn(V,k);gKillAll();}enemies=[];}
    gastIn(V,r);nstep(14);
    ok(S.a===r&&gShut(V,r)==='0/15','Gast löst den Kampfraum nicht aus: a='+S.a);
    ok(out.some(m=>m.t==='e'&&m.k==='vroom'&&m.d.s===1)&&out.some(m=>m.t==='e'&&m.k==='edits'),'Meldungen fehlen: '+kinds(out));
    const snap=out.filter(m=>m.t==='s'&&m.g[6].vt).pop();
    ok(snap&&Array.isArray(snap.g[6].vt)&&snap.g[6].vt.length===12&&snap.g[6].vt[vi*3+1]===r+1,'Schnappschuss: '+JSON.stringify(snap&&snap.g[6]));
    ok(JSON.stringify(snap.g[6].vt).length<40,'Schnappschuss zu lang');
    gast(V.rooms[r].cx+.5,V.rooms[r].y0,V.rooms[r].cz+.5,FLAG.DEAD|FLAG.DOWN);nstep(30);
    ok(S.a<0&&gShut(V,r)==='0/0','Gast am Boden: Türen bleiben zu');
    gastIn(V,r);nstep(14);ok(S.a===r,'Kampf geht nicht weiter');
    gast(P.x+2,P.y,P.z);nstep(30);
    ok(S.a<0&&gShut(V,r)==='0/0','Gast weg: Türen bleiben zu');
    /* beide im Raum, einer stirbt: der Kampf läuft weiter */
    gInto(V,r);gastIn(V,r);nstep(14);ok(S.a===r,'Kampf mit zwei Spielern');
    gast(V.rooms[r].cx+.5,V.rooms[r].y0,V.rooms[r].cz+.5,FLAG.DEAD);nstep(30);
    ok(S.a===r&&gShut(V,r)==='0/15','ein Toter öffnet den Raum, obwohl noch jemand kämpft');
    gastIn(V,r);
    for(let n=0;S.a===r&&n<200;n++){nstep(8);gInto(V,r);gastIn(V,r);P.hp=maxHp();gKillAll();}
    ok(vaultDone(S,r),'Raum nicht geräumt');
    /* Pause: hält nur, wenn alle lebenden Spieler unten sind */
    enemies=[];G.interT=20;gInto(V,r);gastIn(V,r);nstep(30);
    ok(G.interT>19.9,'Pause läuft, obwohl alle unten sind: '+G.interT);
    gast(P.spawnX,P.spawnY,P.spawnZ);nstep(30);
    ok(G.interT<19.2,'Pause hält, obwohl ein Spieler oben ist: '+G.interT);
    gast(P.spawnX,P.spawnY,P.spawnZ,FLAG.DEAD);const t1=G.interT;nstep(30);
    ok(G.interT>t1-.05,'Pause läuft, obwohl der einzige Spieler oben tot ist');
    G.interT=9999;
    /* Truhe: Wünsche des Gasts */
    for(let k=r+1;k<g;k++){gInto(V,k);nstep(12);for(let n=0;S.a===k&&n<200;n++){nstep(8);gInto(V,k);P.hp=maxHp();gKillAll();}enemies=[];}
    const p=idxToXYZ(V.chest);
    gast(p[0]+.5,p[1],p[2]+1.5);nstep(2);loot=[];out=out.filter(m=>m.t!=='s'&&m.t!=='p');
    const n0=out.length;
    q('vtOpen',{i:V.chest});
    ok(!S.o&&out.slice(n0).some(m=>m.k==='msg'&&m.d.to===2),'versiegelte Truhe: keine Absage');
    const bad=[null,undefined,{},[],'x',7,{i:'a'},{i:-1},{i:1e12},{i:NaN},{i:1.5},{i:{}},{i:[V.chest]},{i:V.chest+1},{v:0}];
    const er=[];
    for(const k of ['vtOpen','vtMine','devSell'])for(const d of bad){try{q(k,d);}catch(e){er.push('WURF bei '+k+' '+JSON.stringify(d)+': '+e.message);}}
    ok(!er.length,er.join(' ; '));
    ok(!S.o&&!loot.length,'kaputter Wunsch öffnet die Truhe');
    gInto(V,g);gastIn(V,g);
    for(let n=0;!vaultDone(S,g)&&n<300;n++){nstep(8);gInto(V,g);P.hp=maxHp();gKillAll();}
    ok(vaultDone(S,g),'Wächter fällt nicht');
    const mi=[...devs.values()].find(d=>d.k==='mine');
    q('vtMine',{i:mi.i});ok(devs.has(mi.i),'Mine zündet aus der Ferne');
    gast(P.spawnX,P.spawnY,P.spawnZ);nstep(2);q('vtOpen',{i:V.chest});ok(!S.o,'Truhe öffnet aus der Ferne');
    gast(p[0]+.5,p[1],p[2]+1.5);nstep(2);
    const pts=PR.pts;fired=[];loot=[];
    q('vtOpen',{i:V.chest});q('vtOpen',{i:V.chest});nstep(3);
    const w=loot.filter(l=>l.k==='weapon'),sh=loot.filter(l=>l.k==='shard').reduce((a,l)=>a+l.n,0);
    ok(S.o===1&&w.length===2&&w.every(l=>l.w.rar>=2)&&sh>=90&&sh<=150,'Truhe im Koop: '+w.length+' Waffen, '+sh+' Splitter');
    ok(PR.pts===pts+1&&fired.join()===String(vi+1),'Host bekommt keine Belohnung');
    ok(out.filter(m=>m.t==='e'&&m.k==='vault').length===1,'Ereignis vault ×'+out.filter(m=>m.t==='e'&&m.k==='vault').length);
    nstep(40);
    hostEnd={plan:gPlan(),st:G.vaults.map(q=>[q.c,q.a,q.o].join(':')).join(' '),doors:vaults.map(W=>W.rooms.map((R,k)=>gShut(W,k)).join(',')).join(' '),hash:gHash(),chest:blocks[V.chest]};
    NET.mode='solo';NET.ws=null;
    return kinds(out)+' · stand '+hostEnd.st;
  });

  T('gast: gleiche gewölbe, gleicher stand, eigene belohnung',()=>{
    hostMsgs=out.filter(m=>!m.to||m.to===2);out=[];
    NET.players.clear();NET.names.clear();NET.mode='client';NET.id=2;NET.ready=false;NET.ws=fake;enemies=[];loot=[];
    const init=hostMsgs.find(m=>m.t==='init');
    onNetMessage(init);
    if(loadCb){const cb=loadCb;loadCb=null;cb();}
    ok(NET.ready&&state==='playing','Gast nicht im Spiel: '+state);
    ok(gPlan()===hostEnd.plan,'Gast leitet andere Gewölbe ab');
    ok([...devs.values()].every(d=>d.w===1&&d.o===0),'Fallen beim Gast sind keine Weltgeräte');
    const pts=PR.pts;fired=[];
    let n=0;
    for(const m of hostMsgs){if(m.t==='init')continue;onNetMessage(m);if(++n%4===0){nstep(1);if(n%40===0){render();updateHUD(.03);drawMinimap();}}}
    nstep(4);hudSlow();
    const st=G.vaults.map(q=>[q.c,q.a,q.o].join(':')).join(' '),doors=vaults.map(W=>W.rooms.map((R,k)=>gShut(W,k)).join(',')).join(' ');
    ok(st===hostEnd.st,'Stand beim Gast: '+st+' statt '+hostEnd.st);
    ok(doors===hostEnd.doors&&blocks[vaults[vi].chest]===hostEnd.chest&&gHash()===hostEnd.hash,'Welt beim Gast weicht ab: türen '+doors+' statt '+hostEnd.doors);
    ok(PR.pts===pts+1&&fired.join()===String(vi+1)&&G.vaults[vi].rw===1,'Belohnung beim Gast: pts '+pts+' -> '+PR.pts+' fired='+fired.join());
    return n+' Nachrichten · stand '+st+' · +1 Fähigkeitspunkt';
  });

  T('gast: entscheidet nichts selbst, schickt wünsche',()=>{
    const V=vaults.find((W,k)=>k!==vi&&W.rooms.some(R=>R.k==='combat'))||vaults[(vi+1)%4],i=V.n,S=G.vaults[i],r=Math.max(0,gRoom(V,'combat'));
    const h=gHash();out=[];
    gInto(V,r);nstep(60);
    ok(S.a<0&&S.c===0&&!enemies.length&&gHash()===h,'Gast löst den Raum selbst aus');
    ok(S.s>0,'Gast merkt sich besuchte Räume nicht');
    const p=idxToXYZ(V.chest);
    P.x=p[0]+.5;P.y=p[1];P.z=p[2]+1.6;yaw=Math.PI;pitch=-.6;nstep(2);
    look={x:p[0],y:p[1],z:p[2],t:1.5,nx:0,ny:0,nz:1};
    ok(PROMPTS.some(f=>String(f()).includes('versiegelt')),'Hinweis an der Truhe fehlt');
    ok(INTERACT.some(f=>f()),'Truhe lässt sich nicht bedienen');
    const mi=[...devs.values()].find(d=>d.k==='mine');
    if(mi){P.x=mi.x;P.z=mi.z;P.y=mi.y+.5;P.vx=P.vy=P.vz=0;nstep(3);}
    const req=out.filter(m=>m.t==='q');
    ok(req.some(m=>m.k==='vtOpen'&&m.d.i===V.chest)&&blocks[V.chest]===B.VCHEST&&!S.o,'Truhe: '+kinds(req));
    ok(!mi||(req.some(m=>m.k==='vtMine')&&devs.has(mi.i)),'Mine: '+kinds(req));
    look=null;
    return kinds(req);
  });

  T('gast: kaputte nachrichten vom host',()=>{
    const r=[],bad=[null,undefined,{},[],'x',7,{v:'a'},{v:-1},{v:99,r:0,s:1},{v:0,r:99,s:2},{v:0,r:'x'},{v:1.5,r:0},{v:NaN,by:NaN},{v:{},r:[]},{v:0,r:0,s:'zz'},{v:0,r:-3,s:4},{by:2}];
    const pts=PR.pts;fired=[];
    for(const k of ['vault','vroom'])for(const d of bad){try{onNetMessage({t:'e',k,d});}catch(er){r.push('WURF bei '+k+' '+JSON.stringify(d)+': '+er.message);}}
    for(const d of [{k:'vtPool'},{k:'vtPool',x:'a',y:1,z:2},{k:'vtPool',x:1,y:null,z:NaN},{k:'vtDig'},{k:'vtDig',x:1,y:2,z:3},{k:'vtDig',x:1,y:2,z:3,x2:'q',z2:{}},{k:'vtDoor'},{k:'vtDoor',x:[],y:1,z:1}]){
      try{onNetMessage({t:'e',k:'fx',d});}catch(er){r.push('WURF bei fx '+JSON.stringify(d)+': '+er.message);}
    }
    for(let k=0;k<40;k++)onNetMessage({t:'e',k:'fx',d:{k:'vtPool',x:10+k,y:20,z:10}});
    ok(VT.pools.length<=14,'Pfützen ohne Grenze: '+VT.pools.length);
    const snaps=[{vt:'x'},{vt:null},{vt:{}},{vt:[1,2]},{vt:[NaN,NaN,NaN]},{vt:['a',{},[]]},{vt:[1e12,-50,7,-1,99,'x',127,8,1,.5,.5,.5]},{vt:new Array(3000).fill(-1)},{vt:[127,9,1,127,9,1,127,9,1,127,9,1,5,5,5]}];
    for(const x of snaps){try{onNetMessage({t:'s',p:[],e:[],g:[1,0,0,20,.2,0,x]});}catch(er){r.push('WURF bei Schnappschuss '+JSON.stringify(x).slice(0,60)+': '+er.message);}}
    nstep(3);render();updateHUD(.03);hudSlow();drawMinimap();
    ok(!r.length,r.join(' ; '));
    ok(G.vaults.length===4&&G.vaults.every((q,k)=>Number.isInteger(q.c)&&q.c>=0&&q.c<=127&&Number.isInteger(q.a)&&q.a>=-1&&q.a<vaults[k].rooms.length&&(q.o===0||q.o===1)),'Werte ausserhalb der Grenzen: '+JSON.stringify(G.vaults.map(q=>[q.c,q.a,q.o])));
    return 'keine Ausnahme · '+G.vaults.map(q=>[q.c,q.a,q.o].join(':')).join(' ')+' · belohnungen '+fired.length;
  });

  o.textContent=L.join('\n')+'\nJS-FEHLER:\n'+__err.join('\n');
},800));
