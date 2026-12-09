'use strict';
/* ---------------- Modus «Klassisch VS» (PvP-Arena im lokalen WLAN / Android-Hotspot) ----------------
   Spieler gegen Spieler ohne Wellen-Monster: ideal für lokale Hotspot-Runden mit vielen Geräten.
   - Faire Start-Ausrüstung (Hacke, Pistole, Sturmgewehr, Schrotflinte, Granaten, Baumaterial)
   - 6 Arena-Pickups (Sniper, Rakete, Plasma, Armbrust, Medikit, Schild) rund um die Mitte
   - Schneller Wiedereinstieg (3,5 s) am entferntesten sicheren Punkt + 2,2 s Spawnschutz
   - Ziel: 15 Kills -> Rundenende mit Tabelle und sofortiger «Neue Runde»-Option */
const VS_GOAL=15,VS_RAD=64,VS_RESPAWN=3.5,VS_SAFE=2.2;
const VS_PAD_SPEC=[
  {a:0,      r:18,k:'weapon',w:'sniper',  lbl:'Sniper',  col:[1,.65,.2]},
  {a:1.05,   r:20,k:'weapon',w:'rocket',  lbl:'Rakete',  col:[1,.35,.25]},
  {a:2.10,   r:18,k:'armor', n:60,        lbl:'Schild',  col:[.3,.78,1]},
  {a:3.14,   r:20,k:'weapon',w:'plasma',  lbl:'Plasma',  col:[.45,.95,1]},
  {a:4.19,   r:18,k:'med',   n:1,         lbl:'Medikit', col:[.35,1,.5]},
  {a:5.24,   r:20,k:'weapon',w:'xbow',    lbl:'Armbrust',col:[.82,.55,1]}
];
const VS_PALETTE=[[1,.32,.28],[.28,.75,1],[1,.82,.22],[.76,.42,1],[.28,.95,.55],[1,.48,.78],[1,.55,.22],[.45,1,.9]];
const VS={on:false,cx:128,cz:128,kills:{},deaths:{},pads:[],safeT:0,lastBy:0,lastH:false,lastT:-9,winner:0,outT:0,winEl:null};
const isVs=()=>rule('pvp');
const vsName=id=>id===NET.id?cleanName(SET.name):(NET.names.get(id)||(NET.players.get(id)||{}).name||('Spieler '+id));

function vsSetupArena(){
  VS.on=isVs();
  VS.kills={};VS.deaths={};VS.safeT=VS_SAFE;VS.lastBy=0;VS.lastH=false;VS.lastT=-9;VS.winner=0;VS.outT=0;
  VS.pads=[];
  if(!VS.on)return;
  VS.cx=P.spawnX||WX/2;VS.cz=P.spawnZ||WZ/2;
  if(!NET.headless){VS.kills[NET.id]=0;VS.deaths[NET.id]=0;}
  for(const o of NET.players.values()){VS.kills[o.id]=0;VS.deaths[o.id]=0;}
  for(let i=0;i<VS_PAD_SPEC.length;i++){
    const sp=VS_PAD_SPEC[i];
    const x=clamp(Math.floor(VS.cx+Math.cos(sp.a)*sp.r)+.5,8,WX-8);
    const z=clamp(Math.floor(VS.cz+Math.sin(sp.a)*sp.r)+.5,8,WZ-8);
    const y=surfaceFeet(Math.floor(x),Math.floor(z));
    VS.pads.push({i,x,y,z,cd:0,spec:sp});
  }
}
function vsGiveLoadout(){
  if(!isVs()||NET.headless)return;
  inv.weapons={
    pick:newWeapon('pick',0),
    pistol:newWeapon('pistol',1),
    rifle:newWeapon('rifle',1),
    shotgun:newWeapon('shotgun',1)
  };
  inv.cur='rifle';inv.last='shotgun';
  inv.throw={frag:2,molotov:1,frost:1};inv.thr='frag';
  inv.mats[B.PLANK]=Math.max(inv.mats[B.PLANK]|0,40);
  inv.mats[B.BRICK]=Math.max(inv.mats[B.BRICK]|0,20);
  inv.mats[B.PAD]=Math.max(inv.mats[B.PAD]|0,2);
  PR.med=Math.max(PR.med|0,1);PR.cell=Math.max(PR.cell|0,1);
  P.hp=maxHp();P.armor=50;
  VS.safeT=VS_SAFE;
}
function vsPickSpawn(){
  let best=[VS.cx,surfaceFeet(Math.floor(VS.cx),Math.floor(VS.cz)),VS.cz],bestScore=-1;
  for(let i=0;i<10;i++){
    const a=i*Math.PI*2/10+Math.random()*.3,r=14+Math.random()*22;
    const x=clamp(Math.floor(VS.cx+Math.cos(a)*r)+.5,8,WX-8);
    const z=clamp(Math.floor(VS.cz+Math.sin(a)*r)+.5,8,WZ-8);
    const y=surfaceFeet(Math.floor(x),Math.floor(z));
    if(getB(Math.floor(x),Math.floor(y)-1,Math.floor(z))===B.WATER)continue;
    let minD=999;
    for(const o of NET.players.values())if(!(o.fl&FLAG.DEAD))minD=Math.min(minD,Math.hypot(o.x-x,o.z-z));
    if(minD>bestScore){bestScore=minD;best=[x,y,z];}
  }
  return best;
}

/* ---------- Strahl-Schnitt gegen andere Spieler ---------- */
function rayRemotePlayer(o,ox,oy,oz,dx,dy,dz,pad){
  const hw=.36+(pad||0),hh=(o.fl&FLAG.CROUCH)?1.18:1.82;
  let t0=0,t1=1e9;
  const axis=(p,d,mn,mx)=>{
    if(Math.abs(d)<1e-6)return p>=mn&&p<=mx;
    let a=(mn-p)/d,b=(mx-p)/d;if(a>b){const c=a;a=b;b=c;}
    t0=Math.max(t0,a);t1=Math.min(t1,b);return t1>=t0;
  };
  if(!axis(ox,dx,o.x-hw,o.x+hw)||!axis(oy,dy,o.y,o.y+hh)||!axis(oz,dz,o.z-hw,o.z+hw))return -1;
  return t0;
}
function vsSendHit(o,dmg,head,x,y,z){
  dmg=Math.max(1,Math.round(dmg));
  request('pvpHit',{to:o.id,d:dmg,h:head?1:0,sx:r2(P.x),sz:r2(P.z)});
  burst(x,y,z,[1,.25,.22],head?10:6,3);
  dmgNumber(x,y,z,dmg,head);
  sfx(head?'head':'hit');
  if(head)G.stats.heads++;
}

addMod('hitscanPvp',(v,info)=>{
  if(!isVs()||VS.winner)return v;
  const {ox,oy,oz,dir,inst,d,st,wallT}=info;
  let best=null,bt=wallT;
  for(const o of NET.players.values()){
    if(o.fl&FLAG.DEAD)continue;
    const t=rayRemotePlayer(o,ox,oy,oz,dir[0],dir[1],dir[2],.06);
    if(t>=0&&t<bt){bt=t;best=o;}
  }
  if(!best)return v;
  const hy=oy+dir[1]*bt,hh=(best.fl&FLAG.CROUCH)?1.18:1.82;
  const head=hy>best.y+hh*.78;
  const fall=bt<=d.fall[0]?1:(bt>=d.fall[1]?.5:lerp(1,.5,(bt-d.fall[0])/(d.fall[1]-d.fall[0])));
  const dmg=st.dmg*fall*(head?Math.min(2.2,d.head):1)*.65;           /* PvP-Faktor: Gefechte dauern mehr als 1 Kugel */
  vsSendHit(best,dmg,head,ox+dir[0]*bt,hy,oz+dir[2]*bt);
  return Math.max(v,head?2:1);
});

addMod('meleePvp',(v,info)=>{
  if(!isVs()||VS.winner)return v;
  const {ox,oy,oz,inst,d,bh}=info;
  let best=null,bt=(d.range||3.2)+.5;
  if(bh&&bh.t<bt)bt=bh.t;
  for(const o of NET.players.values()){
    if(o.fl&FLAG.DEAD)continue;
    const t=rayRemotePlayer(o,ox,oy,oz,viewDir[0],viewDir[1],viewDir[2],.35);
    if(t>=0&&t<bt){bt=t;best=o;}
  }
  if(!best)return v;
  vsSendHit(best,wstat(inst).dmg*.85,false,ox+viewDir[0]*bt,oy+viewDir[1]*bt,oz+viewDir[2]*bt);
  showHitmarker(false);
  return true;
});

/* Eigene Projektile (Raketen, Plasma, Armbrustbolzen) treffen Gegenspieler */
on('projStep',(p,D)=>{
  if(!isVs()||VS.winner||!p.own||p.dead)return;
  for(const o of NET.players.values()){
    if(o.fl&FLAG.DEAD)continue;
    const dx=p.x-o.x,dy=p.y-(o.y+.95),dz=p.z-o.z;
    if(Math.hypot(dx,dz)<.75&&Math.abs(dy)<1.05){
      p.dead=true;
      if(p.r>0){
        request('boom',{x:r2(p.x),y:r2(p.y),z:r2(p.z),r:p.r,dmg:Math.round((p.dmg||45)*.75),bp:p.bp||0,k:p.kind});
      }else{
        vsSendHit(o,(p.dmg||35)*.7,dy>.45,p.x,p.y,p.z);
        showHitmarker(dy>.45);
      }
      return;
    }
  }
});

on('boom',d=>{
  if(!isVs()||d.by<=0||d.by===NET.id||P.dead)return;
  if(Math.hypot(P.x-d.x,P.y+.9-d.y,P.z-d.z)<(d.r||2)+1.2){VS.lastBy=d.by;VS.lastH=false;VS.lastT=time;}
});

/* ---------- Netzwerk-Wünsche & Ereignisse für PvP ---------- */
REQ.pvpHit=(d,from)=>{
  if(!isVs()||VS.winner)return;
  const to=d.to|0,dmg=clamp(Math.round(+d.d||0),1,220);
  if(to<=0||to===from)return;
  if(to!==NET.id&&!NET.players.has(to))return;
  emitEv('pvpDmg',{to,from,d:dmg,h:d.h?1:0,sx:r2(+d.sx||0),sz:r2(+d.sz||0)});
};
REQ.pvpDeath=(d,from)=>{
  if(!isVs()||VS.winner)return;
  const by=d.by|0;
  VS.deaths[from]=(VS.deaths[from]|0)+1;
  if(by>0&&by!==from){
    VS.kills[by]=(VS.kills[by]|0)+1;
  }
  emitEv('pvpKill',{v:from,k:by>0&&by!==from?by:0,h:d.h?1:0,ks:VS.kills,ds:VS.deaths});
  if(by>0&&(VS.kills[by]|0)>=VS_GOAL){
    VS.winner=by;
    emitEv('vsWin',{w:by,ks:VS.kills,ds:VS.deaths});
  }
};
REQ.vsPad=(d,from)=>{
  if(!isVs())return;
  const i=d.i|0,pad=VS.pads[i];
  if(!pad||pad.cd>0)return;
  pad.cd=25;
  emitEv('vsPad',{i,by:from,cd:25});
};
REQ.vsReset=()=>{
  if(!isVs())return;
  emitEv('vsReset',{});
};

EV.pvpDmg=d=>{
  if(!isVs()||NET.headless||d.to!==NET.id||P.dead||VS.winner)return;
  if(VS.safeT>0)return;                                              /* Spawnschutz nach Wiedereinstieg */
  VS.lastBy=d.from|0;VS.lastH=!!d.h;VS.lastT=time;
  damagePlayer(d.d,d.sx,d.sz,false);
};
EV.pvpKill=d=>{
  if(!isVs())return;
  if(d.ks)VS.kills=Object.assign({},d.ks);
  if(d.ds)VS.deaths=Object.assign({},d.ds);
  const k=d.k|0,v=d.v|0;
  if(k===NET.id){
    G.kills=VS.kills[NET.id]|0;G.score+=100+(d.h?50:0);
    popup((d.h?'KOPFSCHUSS-KILL ':'KILL ')+vsName(v),d.h?'hs':'lvl');
    sfx('kill');
  }
  if(UI.killfeed){
    while(UI.killfeed.childElementCount>4)UI.killfeed.firstElementChild.remove();
    const row=el('div');
    if(k)row.append(el('b','',vsName(k)),' ✕ '+vsName(v)+' ');
    else row.append(vsName(v)+' ausgeschieden');
    if(d.h)row.append(el('em','','Kopfschuss'));
    UI.killfeed.append(row);
    setTimeout(()=>row.remove(),4500);
  }
};
EV.vsPad=d=>{
  const pad=VS.pads[d.i|0];
  if(!pad)return;
  pad.cd=+d.cd||25;
  if(d.by!==NET.id)return;
  const sp=pad.spec;
  if(sp.k==='weapon'){
    inv.weapons[sp.w]=newWeapon(sp.w,2);
    switchWeapon(sp.w);
    popup(WEAPONS[sp.w].name,'r2');sfx('rare');
  }else if(sp.k==='med'){
    PR.med=Math.min(medMax(),PR.med+1);popup('+1 Medikit','heal');sfx('pickup');
  }else if(sp.k==='armor'){
    P.armor=Math.min(maxArmor(),P.armor+sp.n);popup('+'+sp.n+' Schild','armor');sfx('pickup');
  }
};
EV.vsWin=d=>{
  if(!isVs())return;
  VS.winner=d.w|0;
  if(d.ks)VS.kills=Object.assign({},d.ks);
  if(d.ds)VS.deaths=Object.assign({},d.ds);
  const win=VS.winner===NET.id;
  showBanner(win?'ARENA GEWONNEN!':vsName(VS.winner)+' GEWINNT',
    (VS.kills[VS.winner]|0)+' Kills · Neue Runde im Menü oder direkt starten',6000);
  sfx(win?'levelup':'horn');
  vsShowEndOverlay();
};
EV.vsReset=()=>{
  if(!isVs())return;
  vsHideEndOverlay();
  VS.winner=0;VS.kills={};VS.deaths={};
  if(!NET.headless){VS.kills[NET.id]=0;VS.deaths[NET.id]=0;}
  for(const o of NET.players.values()){VS.kills[o.id]=0;VS.deaths[o.id]=0;}
  for(const p of VS.pads)p.cd=0;
  G.kills=0;G.score=0;
  const sp=vsPickSpawn();
  P.x=sp[0];P.y=sp[1]+.1;P.z=sp[2];P.vx=P.vy=P.vz=0;P.dead=false;
  vsGiveLoadout();
  showBanner('NEUE RUNDE','Zuerst '+VS_GOAL+' Kills gewinnt!',2500);
  sfx('horn');
};

/* ---------- Rundenende-Overlay ---------- */
function vsShowEndOverlay(){
  if(!VS.winEl){
    VS.winEl=el('div','vs-end hidden');
    UI.hud.append(VS.winEl);
  }
  const ids=new Set([...(NET.headless?[]:[NET.id]),...NET.players.keys(),...Object.keys(VS.kills).map(Number)]);
  const rows=[...ids].filter(Boolean).map(id=>[vsName(id),VS.kills[id]|0,VS.deaths[id]|0])
    .sort((a,b)=>b[1]-a[1]||a[2]-b[2]);
  const box=el('div','vs-end-card');
  box.append(el('h2','',VS.winner===NET.id?'SIEG!':vsName(VS.winner)+' gewinnt!'),
    makeTable(['Spieler','Kills','Tode'],rows));
  const row=el('div','row end');
  if(isAuth()){
    const again=el('button','btn btn-primary btn-sm','Neue Runde');
    again.type='button';
    again.addEventListener('click',()=>{sfx('ui');request('vsReset',{});});
    row.append(again);
  }
  const quit=el('button','btn btn-sm','Hauptmenü');
  quit.type='button';
  quit.addEventListener('click',()=>location.reload());
  row.append(quit);
  box.append(row);
  VS.winEl.replaceChildren(box);
  VS.winEl.classList.remove('hidden');
  if(isPointerLocked())document.exitPointerLock();
}
function vsHideEndOverlay(){if(VS.winEl)VS.winEl.classList.add('hidden');}

/* ---------- Lebenszyklus, Pickups, Arena-Rand, HUD & Darstellung ---------- */
on('reset',()=>{vsHideEndOverlay();VS.on=false;VS.winner=0;VS.pads=[];});
on('start',()=>{
  if(!isVs())return;
  vsSetupArena();
  vsGiveLoadout();
  if(NET.mode==='client'){
    const sp=vsPickSpawn();
    P.x=sp[0];P.y=sp[1]+.1;P.z=sp[2];
  }
});
on('died',()=>{
  if(!isVs())return;
  const by=time-VS.lastT<5?VS.lastBy:0;
  request('pvpDeath',{by,h:VS.lastH?1:0});
});
on('respawn',()=>{
  if(!isVs())return;
  const sp=vsPickSpawn();
  P.x=sp[0];P.y=sp[1]+.1;P.z=sp[2];
  vsGiveLoadout();
});
on('playerJoin',id=>{
  if(!isVs())return;
  if(!(id in VS.kills))VS.kills[id]=0;
  if(!(id in VS.deaths))VS.deaths[id]=0;
});
on('update',dt=>{
  if(!isVs())return;
  if(VS.safeT>0)VS.safeT=Math.max(0,VS.safeT-dt);
  for(const pad of VS.pads){
    if(pad.cd>0){pad.cd=Math.max(0,pad.cd-dt);continue;}
    if(!NET.headless&&!P.dead&&!VS.winner&&Math.hypot(P.x-pad.x,P.z-pad.z)<1.6&&Math.abs(P.y-pad.y)<2.2){
      request('vsPad',{i:pad.i});
    }
  }
  /* Arena-Grenze: wer zu weit wegläuft, bekommt eine Warnung und leichten Schaden */
  if(!NET.headless&&!P.dead&&!VS.winner){
    const dist=Math.hypot(P.x-VS.cx,P.z-VS.cz);
    if(dist>VS_RAD+8){
      VS.outT+=dt;
      if(VS.outT>=1){VS.outT=0;damagePlayer(8,VS.cx,VS.cz,true);popup('Zurück in die Arena!','warn');}
    }else VS.outT=0;
  }
});
on('snap',o=>{
  if(!isVs())return;
  o.vs={k:VS.kills,d:VS.deaths,w:VS.winner,p:VS.pads.map(p=>Math.ceil(p.cd))};
});
on('snapApply',o=>{
  if(!isVs()||!o.vs)return;
  if(o.vs.k)VS.kills=o.vs.k;
  if(o.vs.d)VS.deaths=o.vs.d;
  if(Array.isArray(o.vs.p))for(let i=0;i<VS.pads.length&&i<o.vs.p.length;i++)VS.pads[i].cd=o.vs.p[i];
});
on('draw',()=>{
  if(!isVs()||NET.headless)return;
  for(const pad of VS.pads){
    const ready=pad.cd<=0,c=pad.spec.col;
    boxAA(batOpaque,pad.x,pad.y+.06,pad.z,1.1,.12,1.1,ready?[.18,.22,.28]:[.12,.12,.14],0);
    if(ready){
      const bob=.55+Math.sin(time*3.2+pad.i)*.14;
      boxAA(batGlow,pad.x,pad.y+bob,pad.z,.42,.42,.42,c,1);
    }
  }
});
on('minimap',(dot)=>{
  if(!isVs())return;
  for(const pad of VS.pads)if(pad.cd<=0)dot(pad.x,pad.z,'#ffd23f',4);
  for(const o of NET.players.values()){
    if(o.fl&FLAG.DEAD)continue;
    if((o.fl&FLAG.FIRE)||Math.hypot(o.x-P.x,o.z-P.z)<42)dot(o.x,o.z,'#ff4a3d',6);
  }
});
on('hudSlow',()=>{
  if(!UI.modeHud||!isVs()||NET.headless)return;
  const ids=new Set([NET.id,...NET.players.keys()]);
  const top=[...ids].map(id=>({id,k:VS.kills[id]|0,n:vsName(id)})).sort((a,b)=>b.k-a.k).slice(0,3);
  const txt=top.map(r=>(r.id===NET.id?'Du':r.n)+' '+r.k).join('  ·  ')+'  /  Ziel '+VS_GOAL;
  UI.modeHud.classList.remove('hidden');
  setTxt(UI.modeHud,txt);
});

addMod('respawnT',v=>isVs()?VS_RESPAWN:v);
addMod('startLoot',v=>isVs()?false:v);
addMod('startBanner',v=>isVs()?'KLASSISCH VS · Zuerst '+VS_GOAL+' Kills gewinnt! · Einladen im Menü':v);
addMod('waveSub',v=>isVs()?'Ziel: '+VS_GOAL+' Kills · '+(1+NET.players.size)+' Spieler':v);
addMod('waveLabel',v=>isVs()?'Klassisch VS (Ziel '+VS_GOAL+')':v);
addMod('playerCol',(rgb,o)=>isVs()&&o?VS_PALETTE[(o.id|0)%VS_PALETTE.length]:rgb);
addMod('scoreHead',v=>isVs()?['Spieler','Kills','Tode','Leben']:v);
addMod('scoreRow',(row,o)=>{
  if(!isVs())return row;
  const id=o?o.id:NET.id;
  return [o?o.name:cleanName(SET.name)+' (du)',VS.kills[id]|0,VS.deaths[id]|0,o?(o.fl&FLAG.DEAD?0:Math.ceil(o.hp))+' %':hpPct()+' %'];
});
PROMPTS.push(()=>{
  if(!isVs()||P.dead||VS.winner)return '';
  if(Math.hypot(P.x-VS.cx,P.z-VS.cz)>VS_RAD)return 'Arena-Rand – kehr ins Kampfgebiet zurück!';
  return '';
});
