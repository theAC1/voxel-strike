'use strict';
/* ---------------- Modus «Klassisch VS» (PvP-Arenen, Teams, Hügelkönig, Lobby & Bots) ----------------
   Funktioniert sowohl im lokalen WLAN/Android-Hotspot (bis 16 Spieler) als auch solo gegen Bots.
   - 3 handgebaute symmetrische Voxel-Arenen (41-arenas.js) + Zufallswelt
   - Varianten: Jeder gegen Jeden (FFA, 15 Kills), Team-Deathmatch (25), Hügelkönig (100 Pkt.)
   - 6 Arena-Pickups, 3,5 s Respawn am sichersten Punkt, 2,2 s Spawnschutz, 3-2-1-Countdown
   - PvP-Bots (0–8) mit Voxel-Navigation, Deckungs-Strafe, Waffenwahl & LAN-Sync */
const VS_GOAL=15,VS_TDM_GOAL=25,VS_KOTH_GOAL=100,VS_RAD=64,VS_RESPAWN=3.5,VS_SAFE=2.2;
const VS_PAD_SPEC=[
  {a:0,      r:18,k:'weapon',w:'sniper',  lbl:'Sniper',  col:[1,.65,.2]},
  {a:1.05,   r:20,k:'weapon',w:'rocket',  lbl:'Rakete',  col:[1,.35,.25]},
  {a:2.10,   r:18,k:'armor', n:60,        lbl:'Schild',  col:[.3,.78,1]},
  {a:3.14,   r:20,k:'weapon',w:'plasma',  lbl:'Plasma',  col:[.45,.95,1]},
  {a:4.19,   r:18,k:'med',   n:1,         lbl:'Medikit', col:[.35,1,.5]},
  {a:5.24,   r:20,k:'weapon',w:'xbow',    lbl:'Armbrust',col:[.82,.55,1]}
];
const VS_PALETTE=[[1,.32,.28],[.28,.75,1],[1,.82,.22],[.76,.42,1],[.28,.95,.55],[1,.48,.78],[1,.55,.22],[.45,1,.9]];
const VS_TEAM_COL={1:[.96,.24,.22],2:[.22,.62,1.0]};
const VS_TEAM_CSS={1:'#ff4d45',2:'#3da4ff'};
const VS_TEAM_NAME={1:'Team Rot',2:'Team Blau'};
const VS_BOT_NAMES=['Kobra','Falke','Viper','Titan','Geist','Nova','Fuchs','Blitz'];

/* Vorkonfiguration aus der VS-Lobby (wird beim Start übernommen; Default bleibt voll testkompatibel) */
const VS_CFG={map:'wild',sub:'ffa',bots:0,myTeam:0,useCountdown:false,lobbyKind:'solo',inMatch:false};

const VS={
  on:false,cx:128,cz:128,rad:VS_RAD,map:'wild',builtMap:'',sub:'ffa',
  kills:{},deaths:{},teams:{},teamScore:{1:0,2:0},
  pads:[],arena:null,bots:[],botLimit:0,
  hillIdx:0,hillT:45,hillOwner:0,hillTick:0,
  safeT:0,cdT:0,cdLast:0,streak:0,streakT:-9,
  lastBy:0,lastH:false,lastW:'',lastT:-9,winner:0,winTeam:0,finished:false,outT:0,winEl:null
};
const isVs=()=>rule('pvp');
const vsIsTeam=()=>VS.sub==='tdm'||VS.sub==='koth';
const vsGoal=()=>VS.sub==='tdm'?VS_TDM_GOAL:(VS.sub==='koth'?VS_KOTH_GOAL:VS_GOAL);
const vsTeamOf=id=>VS.teams[id]|0;
const vsSameTeam=(a,b)=>vsIsTeam()&&a!==b&&vsTeamOf(a)>0&&vsTeamOf(a)===vsTeamOf(b);
function vsBotById(id){for(let i=0;i<VS.bots.length;i++)if(VS.bots[i].id===id)return VS.bots[i];return null;}
function vsName(id){
  if(id===NET.id)return cleanName(SET.name);
  const b=vsBotById(id);
  if(b)return b.name;
  return NET.names.get(id)||(NET.players.get(id)||{}).name||('Spieler '+id);
}
function vsBalance(wid){return (typeof VS_BALANCE!=='undefined'&&VS_BALANCE[wid])||{pvpMul:.65,headMul:1.8};}

/* Team fair zuweisen (Rot = 1, Blau = 2) */
function vsAssignTeam(id,prefer,teams=VS.teams,sub=VS.sub){
  if(sub==='ffa'){teams[id]=0;return 0;}
  if(prefer===1||prefer===2){teams[id]=prefer;return prefer;}
  let c1=0,c2=0;
  for(const k in teams){
    if(+k===id)continue;
    if(teams[k]===1)c1++;else if(teams[k]===2)c2++;
  }
  const t=c1<=c2?1:2;
  teams[id]=t;
  return t;
}
function vsRoundTeams(sub){
  const teams={};
  if(!NET.headless)vsAssignTeam(NET.id,VS_CFG.myTeam,teams,sub);
  for(const id of NET.players.keys())vsAssignTeam(id,0,teams,sub);
  return teams;
}

/* ---------- Arena, Pickups & Bots aufbauen ---------- */
/* Handgebaute Arenen gehören zur Grundwelt. Auch beim Wiederbeitritt mit demselben Seed neu erzeugen. */
let vsBuiltWorld=false;
on('gen',()=>{vsBuiltWorld=false;});
addMod('regen',v=>v||vsBuiltWorld);
function vsApplyMap(mapId){
  VS.map=has(VS_ARENAS,mapId)?mapId:'wild';
  VS.cx=(WX>>1)+(VS.map==='wild'?.5:0);
  VS.cz=(WZ>>1)+(VS.map==='wild'?.5:0);
  const spec=VS_ARENAS[VS.map]||VS_ARENAS.wild;
  VS.rad=spec.rad||VS_RAD;
  VS.arena=null;
  if(VS.map!=='wild'&&typeof buildVsArena==='function'){
    VS.arena=buildVsArena(VS.map,VS.cx,VS.cz);
    vsBuiltWorld=true;
  }
  VS.builtMap=VS.map;
  VS.pads=[];
  for(let i=0;i<VS_PAD_SPEC.length;i++){
    const sp=VS_PAD_SPEC[i];
    let x,y,z;
    if(VS.arena&&VS.arena.pads&&VS.arena.pads[i]){
      x=VS.arena.pads[i][0]+.5;y=VS.arena.pads[i][1];z=VS.arena.pads[i][2]+.5;
    }else{
      x=clamp(Math.floor(VS.cx+Math.cos(sp.a)*sp.r)+.5,8,WX-8);
      z=clamp(Math.floor(VS.cz+Math.sin(sp.a)*sp.r)+.5,8,WZ-8);
      y=surfaceFeet(Math.floor(x),Math.floor(z));
    }
    VS.pads.push({i,x,y,z,cd:0,spec:sp});
  }
}
function vsHillPos(){
  if(VS.arena&&VS.arena.hills&&VS.arena.hills.length){
    const h=VS.arena.hills[VS.hillIdx%VS.arena.hills.length];
    return [h[0]+.5,h[1],h[2]+.5];
  }
  const spec=VS_ARENAS[VS.map]||VS_ARENAS.wild;
  const h=spec.hills[VS.hillIdx%spec.hills.length]||[0,0,0];
  const x=clamp(Math.floor(VS.cx+h[0])+.5,10,WX-10),z=clamp(Math.floor(VS.cz+h[2])+.5,10,WZ-10);
  return [x,surfaceFeet(Math.floor(x),Math.floor(z))+h[1],z];
}

// Nur der Server kann einer Verbindung erneut dieselbe Spieler-ID zuweisen.
const vsReturning=new Map();
function vsSetupArena(snapshot){
  vsReturning.clear();
  VS.on=isVs();
  VS.kills={};VS.deaths={};VS.teamScore={1:0,2:0};
  VS.safeT=VS_SAFE;VS.lastBy=0;VS.lastH=false;VS.lastW='';VS.lastT=-9;
  VS.winner=0;VS.winTeam=0;VS.outT=0;VS.streak=0;VS.streakT=-9;
  VS.hillIdx=0;VS.hillT=45;VS.hillOwner=0;VS.hillTick=0;
  VS.bots=[];
  VS.cdT=snapshot?Math.max(0,+snapshot.cd||0):(VS_CFG.useCountdown?3.2:0);VS.cdLast=Math.ceil(VS.cdT);
  if(!VS.on)return;
  VS.sub=snapshot?.sub||VS_CFG.sub||'ffa';
  vsApplyMap(snapshot?.m||VS_CFG.map);
  VS.teams=snapshot?.t?{...snapshot.t}:vsRoundTeams(VS.sub);
  for(const id in VS.teams){VS.kills[id]=0;VS.deaths[id]=0;}
  VS.botLimit=clamp(VS_CFG.bots|0,0,8);
  if(isAuth())vsFillBots();
}
/* Bei voller LAN-Runde ersetzt ein Mensch einen Bot. Übrige Bots behalten ihre Werte. */
function vsFillBots(){
  const seats=NET.mode==='host'?Math.max(0,NET.maxPlayers-NET.players.size-(NET.headless?0:1)):8;
  const n=Math.min(VS.botLimit,seats);
  while(VS.bots.length>n)vsForget(VS.bots.pop().id);
  for(let i=VS.bots.length;i<n;i++){
    const id=901+i,name='[Bot] '+VS_BOT_NAMES[i%VS_BOT_NAMES.length];
    const team=vsAssignTeam(id,0);
    VS.kills[id]=0;VS.deaths[id]=0;
    const sp=vsPickSpawn(team,id);
    VS.bots.push({
      id,name,bot:true,team,
      x:sp[0],y:sp[1]+.1,z:sp[2],tx:sp[0],ty:sp[1]+.1,tz:sp[2],
      vx:0,vy:0,vz:0,hw:.3,hh:1.8,grounded:false,
      yaw:Math.random()*6.28,tyaw:0,pitch:0,phase:0,
      w:'rifle',fl:0,hp:100,maxHp:100,armor:40,
      cd:1+Math.random(),strafe:Math.random()<.5?1:-1,strafeT:1.5,
      wp:null,wpT:0,respawnT:0,safeT:VS_SAFE,flash:0,
      lastBy:0,lastH:false,lastW:'',lastT:-9
    });
  }
}
function vsForget(id){
  delete VS.teams[id];delete VS.kills[id];delete VS.deaths[id];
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
  inv.mats[B.PLANK]=Math.max(inv.mats[B.PLANK]|0,30);
  inv.mats[B.BRICK]=Math.max(inv.mats[B.BRICK]|0,16);
  inv.mats[B.PAD]=Math.max(inv.mats[B.PAD]|0,2);
  PR.med=Math.max(PR.med|0,1);PR.cell=Math.max(PR.cell|0,1);
  P.hp=maxHp();P.armor=50;
  VS.safeT=VS_SAFE;
}
function vsAllCombatants(){
  const list=[];
  if(!NET.headless&&!P.dead)list.push({id:NET.id,x:P.x,y:P.y,z:P.z,team:vsTeamOf(NET.id)});
  for(const o of NET.players.values())if(!(o.fl&FLAG.DEAD))list.push({id:o.id,x:o.x,y:o.y,z:o.z,team:vsTeamOf(o.id)});
  for(const b of VS.bots)if(!(b.fl&FLAG.DEAD))list.push({id:b.id,x:b.x,y:b.y,z:b.z,team:b.team});
  return list;
}
function vsPickSpawn(team,selfId){
  const others=vsAllCombatants().filter(c=>c.id!==selfId);
  function score(x,y,z){
    const bx=Math.floor(x),bz=Math.floor(z),ground=getB(bx,y-1,bz);
    if(!solid(bx,y-1,bz)||ground===B.LAVA||ground===B.CACTUS||getB(bx,y,bz)===B.WATER||overlaps(x,y,z,.3,1.8))return -Infinity;
    let minD=100,occupied=false;
    for(const o of others){
      const d=Math.hypot(o.x-x,o.z-z);
      if(d<1.4&&Math.abs(y-o.y)<2)occupied=true;
      if(!vsIsTeam()||o.team!==team)minD=Math.min(minD,d);
    }
    return minD+Math.random()*4-(occupied?150:0);
  }
  let candidates=[];
  if(VS.arena){
    if(vsIsTeam()&&team===1)candidates=VS.arena.spawnsRed;
    else if(vsIsTeam()&&team===2)candidates=VS.arena.spawnsBlue;
    else candidates=[...VS.arena.spawnsRed,...VS.arena.spawnsBlue];
  }
  let best=null,bestScore=-Infinity;
  const trySpawn=(x,y,z)=>{
    const s=score(x,y,z);
    if(s>bestScore){bestScore=s;best=[x,y,z];}
  };
  if(candidates.length){
    for(const [x,y,z] of candidates)trySpawn(x+.5,y,z+.5);
    /* Grössere Teams oder verbaute Startplätze: Nachbarfelder auf derselben Seite wählen. */
    if(!best||bestScore<0)for(const [x,y,z] of candidates)for(const [dx,dz] of [[2,0],[-2,0],[0,2],[0,-2]]){
      trySpawn(x+dx+.5,y,z+dz+.5);
    }
    if(best)return best;
  }
  for(let i=0;i<10;i++){
    const a=i*Math.PI*2/10+Math.random()*.3,r=14+Math.random()*22;
    const x=clamp(Math.floor(VS.cx+Math.cos(a)*r)+.5,8,WX-8);
    const z=clamp(Math.floor(VS.cz+Math.sin(a)*r)+.5,8,WZ-8);
    const y=surfaceFeet(Math.floor(x),Math.floor(z));
    trySpawn(x,y,z);
  }
  return best||[VS.cx,surfaceFeet(VS.cx,VS.cz),VS.cz];
}
function vsPlacePlayer(){
  const [x,y,z]=vsPickSpawn(vsTeamOf(NET.id),NET.id);
  P.x=P.px=x;P.y=P.py=y+.1;P.z=P.pz=z;
  P.vx=P.vy=P.vz=0;
  yaw=Math.atan2(x-VS.cx,z-VS.cz);pitch=0;
  VS.lastBy=0;VS.lastT=-9;VS.outT=0;
}

/* ---------- Strahl-Schnitt gegen andere Spieler & PvP-Bots ---------- */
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
function vsTargetPool(){
  const out=[];
  for(const o of NET.players.values())if(!(o.fl&FLAG.DEAD)&&!vsSameTeam(NET.id,o.id))out.push(o);
  for(const b of VS.bots)if(!(b.fl&FLAG.DEAD)&&!vsSameTeam(NET.id,b.id))out.push(b);
  return out;
}
function vsSendHit(o,dmg,head,x,y,z,wid){
  if(VS.cdT>0)return;
  dmg=Math.max(1,Math.round(dmg));
  request('pvpHit',{to:o.id,d:dmg,h:head?1:0,w:wid||inv.cur||'rifle',sx:r2(P.x),sz:r2(P.z)});
  burst(x,y,z,[1,.25,.22],head?10:6,3);
  dmgNumber(x,y,z,dmg,head);
  sfx(head?'head':'hit');
  if(head)G.stats.heads++;
}

addMod('hitscanPvp',(v,info)=>{
  if(!isVs()||VS.winner||VS.cdT>0)return v;
  const {ox,oy,oz,dir,inst,d,st,wallT}=info;
  let best=null,bt=wallT;
  for(const o of vsTargetPool()){
    const t=rayRemotePlayer(o,ox,oy,oz,dir[0],dir[1],dir[2],.06);
    if(t>=0&&t<bt){bt=t;best=o;}
  }
  if(!best)return v;
  const hy=oy+dir[1]*bt,hh=(best.fl&FLAG.CROUCH)?1.18:1.82;
  const head=hy>best.y+hh*.78;
  const fall=bt<=d.fall[0]?1:(bt>=d.fall[1]?.5:lerp(1,.5,(bt-d.fall[0])/(d.fall[1]-d.fall[0])));
  const bal=vsBalance(inst.id);
  const dmg=st.dmg*fall*(head?bal.headMul:1)*bal.pvpMul;
  vsSendHit(best,dmg,head,ox+dir[0]*bt,hy,oz+dir[2]*bt,inst.id);
  return Math.max(v,head?2:1);
});

addMod('meleePvp',(v,info)=>{
  if(!isVs()||VS.winner||VS.cdT>0)return v;
  const {ox,oy,oz,inst,d,bh}=info;
  let best=null,bt=(d.range||3.2)+.5;
  if(bh&&bh.t<bt)bt=bh.t;
  for(const o of vsTargetPool()){
    const t=rayRemotePlayer(o,ox,oy,oz,viewDir[0],viewDir[1],viewDir[2],.35);
    if(t>=0&&t<bt){bt=t;best=o;}
  }
  if(!best)return v;
  vsSendHit(best,wstat(inst).dmg*vsBalance(inst.id).pvpMul,false,ox+viewDir[0]*bt,oy+viewDir[1]*bt,oz+viewDir[2]*bt,inst.id);
  showHitmarker(false);
  return true;
});

/* Eigene Projektile (Raketen, Plasma, Armbrustbolzen) treffen Gegenspieler & Bots (Fix: p.auth statt p.own!) */
on('projStep',(p,D)=>{
  if(!isVs()||VS.winner||VS.cdT>0||!p.auth||p.dead)return;
  for(const o of vsTargetPool()){
    const dx=p.x-o.x,dy=p.y-(o.y+.95),dz=p.z-o.z;
    if(Math.hypot(dx,dz)<.75&&Math.abs(dy)<1.05){
      p.dead=true;
      const bal=vsBalance(p.kind==='bolt'?'xbow':p.kind);
      if(p.r>0){
        request('boom',{x:r2(p.x),y:r2(p.y),z:r2(p.z),r:p.r,dmg:Math.round((p.dmg||45)*bal.pvpMul),bp:p.bp||0,k:p.kind});
      }else{
        const head=dy>.45;
        vsSendHit(o,(p.dmg||35)*bal.pvpMul*(head?bal.headMul:1),head,p.x,p.y,p.z,p.kind);
        showHitmarker(head);
      }
      return;
    }
  }
});

on('boom',d=>{
  if(!isVs()||d.by<=0||d.by===NET.id||P.dead||vsSameTeam(NET.id,d.by))return;
  if(Math.hypot(P.x-d.x,P.y+.9-d.y,P.z-d.z)<(d.r||2)+1.2){VS.lastBy=d.by;VS.lastH=false;VS.lastW=d.k||'rocket';VS.lastT=time;}
  if(isAuth()){
    for(const b of VS.bots){
      if((b.fl&FLAG.DEAD)||b.id===d.by||vsSameTeam(b.id,d.by))continue;
      const dist=Math.hypot(b.x-d.x,b.y+.9-d.y,b.z-d.z);
      if(dist<(d.r||2)+1.1)vsDamageBot(b,(d.dmg||40)*(1-dist/((d.r||2)+1.5)),d.by,false,d.k||'rocket');
    }
  }
});

/* ---------- Bots: Schaden, Tod, KI-Update (Authority) ---------- */
function vsDamageBot(b,dmg,from,head,wid){
  if(!b||(b.fl&FLAG.DEAD)||b.safeT>0||VS.winner||VS.cdT>0)return;
  if(vsSameTeam(b.id,from))return;
  const ab=Math.min(b.armor,dmg*.7);
  b.armor-=ab;b.hp-=dmg-ab;b.flash=.18;
  b.lastBy=from;b.lastH=!!head;b.lastW=wid||'';b.lastT=time;
  if(b.hp<=0){
    b.hp=0;b.fl|=FLAG.DEAD;b.respawnT=VS_RESPAWN;
    vsRecordDeath(b.id,from,head,wid);
  }
}
function vsRecordDeath(victimId,killerId,head,wid){
  if(VS.winner)return;
  VS.deaths[victimId]=(VS.deaths[victimId]|0)+1;
  const validKill=killerId>0&&killerId!==victimId&&!vsSameTeam(killerId,victimId);
  if(validKill){
    VS.kills[killerId]=(VS.kills[killerId]|0)+1;
    if(VS.sub==='tdm'){
      const kt=vsTeamOf(killerId);
      if(kt===1||kt===2)VS.teamScore[kt]=(VS.teamScore[kt]|0)+1;
    }
  }
  emitEv('pvpKill',{v:victimId,k:validKill?killerId:0,h:head?1:0,w:wid||'',ks:VS.kills,ds:VS.deaths,ts:VS.teamScore});
  if(VS.sub==='ffa'&&validKill&&(VS.kills[killerId]|0)>=VS_GOAL){
    VS.winner=killerId;
    emitEv('vsWin',{w:killerId,wt:0,ks:VS.kills,ds:VS.deaths,ts:VS.teamScore});
  }else if(VS.sub==='tdm'){
    const kt=validKill?vsTeamOf(killerId):0;
    if((kt===1||kt===2)&&(VS.teamScore[kt]|0)>=VS_TDM_GOAL){
      VS.winner=killerId;VS.winTeam=kt;
      emitEv('vsWin',{w:killerId,wt:kt,ks:VS.kills,ds:VS.deaths,ts:VS.teamScore});
    }
  }
}

function vsUpdateBots(dt){
  if(!isAuth()||!VS.bots.length)return;
  const pool=vsAllCombatants();
  const hill=VS.sub==='koth'?vsHillPos():null;
  for(const b of VS.bots){
    b.flash=Math.max(0,b.flash-dt);
    b.safeT=Math.max(0,b.safeT-dt);
    b.fl&=~FLAG.FIRE;
    if(b.fl&FLAG.DEAD){
      if(VS.winner)continue;
      b.respawnT-=dt;
      if(b.respawnT<=0){
        const sp=vsPickSpawn(b.team,b.id);
        b.x=sp[0];b.y=sp[1]+.1;b.z=sp[2];b.vx=b.vy=b.vz=0;
        b.hp=100;b.armor=40;b.fl=0;b.safeT=VS_SAFE;b.wp=null;
      }
      continue;
    }
    if(VS.winner||VS.cdT>0)continue;
    /* Nächsten sichtbaren Feind suchen */
    let tgt=null,bestD=1e9,los=false;
    for(const c of pool){
      if(c.id===b.id||vsSameTeam(b.id,c.team?c.id:0))continue;
      if(vsIsTeam()&&c.team===b.team)continue;
      const d=Math.hypot(c.x-b.x,c.z-b.z);
      if(d<bestD){
        const dy=(c.y+1.2)-(b.y+1.5),len=Math.hypot(c.x-b.x,dy,c.z-b.z)||1;
        const hit=rayVoxel(b.x,b.y+1.5,b.z,(c.x-b.x)/len,dy/len,(c.z-b.z)/len,len-.5);
        const vis=!hit;
        if(vis||!los){bestD=d;tgt=c;los=vis;}
      }
    }
    /* Bewegungsziel: Hügel (KOTH), Pickup oder Feind/Patrouille */
    let gx=VS.cx,gz=VS.cz;
    if(hill&&(!tgt||bestD>14)){gx=hill[0];gz=hill[2];}
    else if(tgt){gx=tgt.x;gz=tgt.z;}
    else{
      b.wpT-=dt;
      if(!b.wp||b.wpT<=0||Math.hypot(b.wp[0]-b.x,b.wp[1]-b.z)<2.5){
        const a=Math.random()*6.28,r=6+Math.random()*(VS.rad*.55);
        b.wp=[VS.cx+Math.cos(a)*r,VS.cz+Math.sin(a)*r];b.wpT=4+Math.random()*3;
      }
      gx=b.wp[0];gz=b.wp[1];
    }
    /* Ausweichen bei Arena-Rand */
    if(Math.hypot(b.x-VS.cx,b.z-VS.cz)>VS.rad-3){gx=VS.cx;gz=VS.cz;}
    b.strafeT-=dt;if(b.strafeT<=0){b.strafe=-b.strafe;b.strafeT=1.2+Math.random()*1.6;}
    const dx=gx-b.x,dz=gz-b.z,dist=Math.hypot(dx,dz)||1;
    let mx=dx/dist,mz=dz/dist;
    if(tgt&&los&&bestD<22){
      /* Im Gefecht seitlich strafen & ideale Distanz halten */
      const keep=bestD<9?-.45:(bestD>16?.6:.1);
      mx=dx/dist*keep-dz/dist*b.strafe*.85;
      mz=dz/dist*keep+dx/dist*b.strafe*.85;
      const ml=Math.hypot(mx,mz)||1;mx/=ml;mz/=ml;
    }
    const sp=5.1;
    b.vx+=(mx*sp-b.vx)*Math.min(1,dt*8);
    b.vz+=(mz*sp-b.vz)*Math.min(1,dt*8);
    b.vy-=gravNow()*dt;
    const res=moveEntity(b,dt);
    b.grounded=res.grounded;
    /* Über 1-Block-Hindernis springen oder Sprungfeld nutzen */
    if(res.grounded){
      const ub=getB(Math.floor(b.x),Math.floor(b.y-.4),Math.floor(b.z));
      if(ub===B.PAD){b.vy=18.5;b.grounded=false;}
      else if(res.bx||res.bz){b.vy=8.4;b.grounded=false;}
    }
    /* Lava-Abgrund: sofortiger Tod (z. B. Himmelsbrücke) */
    if(getB(Math.floor(b.x),Math.floor(b.y+.2),Math.floor(b.z))===B.LAVA||b.y<5){
      vsDamageBot(b,200,b.lastBy&&time-b.lastT<5?b.lastBy:0,false,'lava');
      continue;
    }
    b.phase+=Math.hypot(b.vx,b.vz)*dt*1.6;
    /* Blickrichtung & Waffe */
    if(tgt&&los){
      const tx=tgt.x-b.x,ty=(tgt.y+1.25)-(b.y+1.55),tz=tgt.z-b.z,hd=Math.hypot(tx,tz)||1;
      b.yaw=Math.atan2(-tx,-tz);
      b.pitch=clamp(Math.atan2(ty,hd),-.9,.9);
      b.w=bestD<10?'shotgun':(bestD>30?'sniper':'rifle');
      b.cd-=dt;
      if(b.cd<=0&&bestD<46){
        b.fl|=FLAG.FIRE;
        const w=WEAPONS[b.w];
        b.cd=(b.w==='sniper'?1.35:(b.w==='shotgun'?.95:.24))+Math.random()*.18;
        /* Menschliche Streuung: fordernd, aber fair */
        const acc=b.w==='sniper'?.055:(b.w==='shotgun'?.11:.075);
        const ax=(Math.random()-.5)*acc,ay=(Math.random()-.5)*acc,az=(Math.random()-.5)*acc;
        const ln=Math.hypot(tx,ty,tz)||1;
        let rx=tx/ln+ax,ry=ty/ln+ay,rz=tz/ln+az;
        const rl=Math.hypot(rx,ry,rz)||1;rx/=rl;ry/=rl;rz/=rl;
        const ox=b.x,oy=b.y+1.5,oz=b.z;
        const bh=rayVoxel(ox,oy,oz,rx,ry,rz,52),wt=bh?bh.t:52;
        const ex=ox+rx*Math.min(wt,bestD+2),ey=oy+ry*Math.min(wt,bestD+2),ez=oz+rz*Math.min(wt,bestD+2);
        emitEv('shot',{by:b.id,l:[r2(ox),r2(oy),r2(oz),r2(ex),r2(ey),r2(ez)]});
        /* Trefferprüfung gegen Ziel */
        const hitT=rayRemotePlayer({x:tgt.x,y:tgt.y,z:tgt.z,fl:0},ox,oy,oz,rx,ry,rz,.12);
        if(hitT>=0&&hitT<wt){
          const hy=oy+ry*hitT,head=hy>tgt.y+1.45;
          const baseDmg=b.w==='sniper'?48:(b.w==='shotgun'?26:12);
          const dmg=Math.round(baseDmg*(head?1.5:1));
          if(tgt.id>=900){
            vsDamageBot(vsBotById(tgt.id),dmg,b.id,head,b.w);
          }else{
            emitEv('pvpDmg',{to:tgt.id,from:b.id,d:dmg,h:head?1:0,w:b.w,sx:r2(b.x),sz:r2(b.z)});
          }
        }
      }
    }else{
      b.yaw=Math.atan2(-mx,-mz);b.pitch=0;
    }
    b.tx=b.x;b.ty=b.y;b.tz=b.z;b.tyaw=b.yaw;
  }
}

/* ---------- Netzwerk-Wünsche & Ereignisse für PvP ---------- */
REQ.pvpHit=(d,from)=>{
  if(!isVs()||VS.winner||VS.cdT>0)return;
  const to=d.to|0,dmg=clamp(Math.round(+d.d||0),1,220);
  if(to<=0||to===from||vsSameTeam(from,to))return;
  const bot=vsBotById(to);
  if(bot){vsDamageBot(bot,dmg,from,!!d.h,String(d.w||''));return;}
  if(to!==NET.id&&!NET.players.has(to))return;
  emitEv('pvpDmg',{to,from,d:dmg,h:d.h?1:0,w:String(d.w||'').slice(0,12),sx:r2(+d.sx||0),sz:r2(+d.sz||0)});
};
REQ.pvpDeath=(d,from)=>{
  if(!isVs()||VS.winner)return;
  vsRecordDeath(from,d.by|0,!!d.h,String(d.w||''));
};
REQ.vsPad=(d,from)=>{
  if(!isVs()||VS.winner||VS.cdT>0)return;
  const i=d.i|0,pad=VS.pads[i];
  if(!pad||pad.cd>0)return;
  pad.cd=25;
  emitEv('vsPad',{i,by:from,cd:25});
};
REQ.vsReset=(d,from)=>{
  if(!isVs()||from!==NET.id)return;
  const cfg={map:has(VS_ARENAS,d.map)?d.map:VS.map,sub:['ffa','tdm','koth'].includes(d.sub)?d.sub:VS.sub,
    bots:d.bots===undefined?VS.botLimit:clamp(d.bots|0,0,8),cd:d.cd?1:0};
  cfg.t=vsRoundTeams(cfg.sub);                                    /* alle Gäste spawnen sofort auf der korrekten Seite */
  cfg.round=newRid();emitEv('vsReset',cfg);
};

EV.pvpDmg=d=>{
  if(!isVs()||NET.headless||d.to!==NET.id||P.dead||VS.winner||VS.cdT>0)return;
  if(VS.safeT>0||vsSameTeam(NET.id,d.from|0))return;
  VS.lastBy=d.from|0;VS.lastH=!!d.h;VS.lastW=String(d.w||'');VS.lastT=time;
  damagePlayer(d.d,d.sx,d.sz,false);
};
EV.pvpKill=d=>{
  if(!isVs())return;
  if(d.ks)VS.kills=Object.assign({},d.ks);
  if(d.ds)VS.deaths=Object.assign({},d.ds);
  if(d.ts)VS.teamScore=Object.assign({1:0,2:0},d.ts);
  const k=d.k|0,v=d.v|0;
  if(k===NET.id){
    G.kills=VS.kills[NET.id]|0;G.score+=100+(d.h?50:0);
    VS.streak=time-VS.streakT<4.5?VS.streak+1:1;VS.streakT=time;
    const sn=['','','DOPPELKILL!','DREIFACHKILL!','VIERFACHKILL!','UNAUFHALTSAM!'][Math.min(5,VS.streak)];
    if(typeof showHitmarker==='function')showHitmarker(!!d.h,true);
    sfx('killConfirm');
    if(VS.streak>=2){sfx('streak');popup(sn,'lvl');}
    else popup((d.h?'KOPFSCHUSS-KILL ':'KILL ')+vsName(v),d.h?'hs':'lvl');
    if(typeof gainXp==='function')gainXp(35+(d.h?15:0));
    fire('pvpMyKill',d);
  }
  if(UI.killfeed){
    while(UI.killfeed.childElementCount>5)UI.killfeed.firstElementChild.remove();
    const me=k===NET.id||v===NET.id,row=el('div',me?'kf-me':'');
    const wLbl=d.w&&WEAPONS[d.w]?' ['+WEAPONS[d.w].short+']':'';
    if(k){
      const kb=el('b','',vsName(k));
      if(vsIsTeam()&&VS_TEAM_CSS[vsTeamOf(k)])kb.style.color=VS_TEAM_CSS[vsTeamOf(k)];
      const vb=el('span','',vsName(v));
      if(vsIsTeam()&&VS_TEAM_CSS[vsTeamOf(v)])vb.style.color=VS_TEAM_CSS[vsTeamOf(v)];
      row.append(kb,el('span','kf-w',wLbl),' ✕ ',vb,' ');
    }else row.append(vsName(v)+' ausgeschieden');
    if(d.h)row.append(el('em','','✦ Kopfschuss'));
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
  if(!isVs()||VS.finished)return;
  VS.finished=true;
  VS.winner=d.w|0;VS.winTeam=d.wt|0;
  if(d.ks)VS.kills=Object.assign({},d.ks);
  if(d.ds)VS.deaths=Object.assign({},d.ds);
  if(d.ts)VS.teamScore=Object.assign({1:0,2:0},d.ts);
  if(NET.headless||state==='loading')return;
  const myT=vsTeamOf(NET.id);
  const win=VS.winTeam?VS.winTeam===myT:VS.winner===NET.id;
  const title=VS.winTeam?(VS_TEAM_NAME[VS.winTeam]+' GEWINNT!'):(win?'ARENA GEWONNEN!':vsName(VS.winner)+' GEWINNT');
  showBanner(title,VS.winTeam?(VS.teamScore[1]+' : '+VS.teamScore[2]):((VS.kills[VS.winner]|0)+' Kills'),6000);
  sfx(win?'levelup':'horn');
  fire('vsMatchEnd',{win,winner:VS.winner,winTeam:VS.winTeam});
  vsPresentResult();
};
function vsPresentResult(){
  state='paused';invOpen=false;clearKeys();setScoreboard(false);stopGrapple();
  showScreen(null);vsShowEndOverlay();
}
EV.vsReset=d=>{
  if(!isVs())return;
  vsHideEndOverlay();
  if(d&&d.map&&has(VS_ARENAS,d.map))VS_CFG.map=d.map;
  if(d&&d.sub)VS_CFG.sub=d.sub;
  if(d&&d.bots!==undefined)VS_CFG.bots=d.bots|0;
  VS_CFG.useCountdown=!!(d&&d.cd);
  /* Arena-Blöcke werden direkt generiert. Vor der Revanche auch Umbauten, Effekte und alte Treffer löschen. */
  clearKeys();newRun(worldSeed);
  if(NET.mode==='client')NET.round=d.round||'';
  else if(d.round)PF.rid=d.round;
  vsSetupArena({m:VS_CFG.map,sub:VS_CFG.sub,t:d.t,cd:VS_CFG.useCountdown?3.2:0});
  fire('start',false);
  UI.killfeed.replaceChildren();UI.popups.replaceChildren();UI.dmgNums.replaceChildren();
  if(state==='paused')resumeGame();
  showBanner('NEUE RUNDE',VS_ARENAS[VS.map].name+' · Ziel '+vsGoal(),2500);
  sfx('horn');
};

/* ---------- Rundenende-Overlay mit MVP-Auszeichnungen ---------- */
function vsShowEndOverlay(){
  if(!VS.winEl){
    VS.winEl=el('div','vs-end hidden');
    UI.hud.append(VS.winEl);
  }
  const entries=Object.keys(VS.kills).map(Number).filter(Boolean).map(id=>({id,name:vsName(id),team:vsTeamOf(id),k:VS.kills[id]|0,d:VS.deaths[id]|0}))
    .sort((a,b)=>b.k-a.k||a.d-b.d);
  const mvp=entries[0];
  const rows=entries.map(r=>[(vsIsTeam()?(r.team===1?'🔴 ':'🔵 '):'')+r.name,r.k,r.d,r.d?(r.k/r.d).toFixed(1):String(r.k)]);
  const box=el('div','vs-end-card');
  const headTxt=VS.winTeam?(VS_TEAM_NAME[VS.winTeam]+' gewinnt! ('+VS.teamScore[1]+' : '+VS.teamScore[2]+')')
    :(VS.winner===NET.id?'SIEG!':vsName(VS.winner)+' gewinnt!');
  box.append(el('h2','',headTxt));
  if(mvp)box.append(el('div','vs-mvp','★ MVP: '+mvp.name+' · '+mvp.k+' Kills'));
  box.append(makeTable(['Spieler','Kills','Tode','K/D'],rows));
  const row=el('div','row end');
  if(isAuth()){
    const lobby=el('button','btn btn-sm','Map / Modus');
    lobby.type='button';
    lobby.addEventListener('click',()=>{sfx('ui');vsHideEndOverlay();openVsLobby(NET.mode==='host'?'host':'solo',true);});
    const again=el('button','btn btn-primary btn-sm','Neue Runde');
    again.type='button';
    again.addEventListener('click',()=>{sfx('ui');request('vsReset',{map:VS.map,sub:VS.sub,bots:VS.botLimit,cd:1});});
    row.append(lobby,again);
  }
  const quit=el('button','btn btn-sm','Hauptmenü');
  quit.type='button';
  quit.addEventListener('click',returnToTitle);
  row.append(quit);
  box.append(row);
  VS.winEl.replaceChildren(box);
  VS.winEl.classList.remove('hidden');
  box.setAttribute('role','dialog');box.setAttribute('aria-label','Rundenergebnis');
  box.tabIndex=-1;box.focus({preventScroll:true});
  if(isPointerLocked())document.exitPointerLock();
}
function vsHideEndOverlay(){if(VS.winEl)VS.winEl.classList.add('hidden');}

/* ---------- Pre-Match-Lobby (Map-Auswahl, Spielart, Bots, Team) ---------- */
function openVsLobby(kind,inMatch){
  VS_CFG.lobbyKind=kind||'solo';VS_CFG.inMatch=!!inMatch;
  if(kind==='solo'&&!inMatch&&VS_CFG.bots===0)VS_CFG.bots=4;
  if(VS_CFG.map==='wild'&&!inMatch)VS_CFG.map='yard';
  renderVsLobby(inMatch);
  showScreen('vslobby');
}
function renderVsLobby(inMatch){
  if(!UI.vsMapGrid)return;
  UI.vsMapGrid.replaceChildren();
  for(const id of VS_ARENA_ORDER){
    const a=VS_ARENAS[id];
    const card=el('button','vs-map-card'+(VS_CFG.map===id?' cur':''));
    card.setAttribute('aria-pressed',String(VS_CFG.map===id));
    card.type='button';
    if(a.img){
      const img=el('img','vs-map-img');img.src=a.img;img.alt=a.name;
      card.append(img);
    }else{
      card.append(el('div','vs-map-img vs-map-wild','ZUFALLSWELT'));
    }
    const meta=el('div','vs-map-meta');
    meta.append(el('b','',a.name),el('span','',a.desc));
    card.append(meta);
    card.addEventListener('click',()=>{
      sfx('ui');VS_CFG.map=id;
      for(const c of UI.vsMapGrid.children){c.classList.toggle('cur',c===card);c.setAttribute('aria-pressed',String(c===card));}
    });
    UI.vsMapGrid.append(card);
  }
  if(UI.vsSubSel)UI.vsSubSel.value=VS_CFG.sub;
  if(UI.vsBotRange){UI.vsBotRange.value=String(VS_CFG.bots);if(UI.vsBotVal)UI.vsBotVal.textContent=VS_CFG.bots+' Bots';}
  if(UI.vsTeamWrap)UI.vsTeamWrap.classList.toggle('hidden',VS_CFG.sub==='ffa');
  if(UI.vsTeamSel)UI.vsTeamSel.value=String(VS_CFG.myTeam);
  if(UI.vsStartBtn){
    UI.vsStartBtn.textContent=inMatch?'Runde mit diesen Regeln starten':(VS_CFG.lobbyKind==='host'?'LAN-Match starten':'Training starten');
    UI.vsStartBtn.onclick=()=>{
      sfx('ui');
      VS_CFG.useCountdown=true;
      if(inMatch){
        showScreen(null);
        request('vsReset',{map:VS_CFG.map,sub:VS_CFG.sub,bots:VS_CFG.bots,cd:1});
        return;
      }
      if(VS_CFG.lobbyKind==='host'){
        showScreen('multi');lanLaunchHostVs();
      }else{
        NET.mode='solo';NET.id=1;
        beginRun(Math.floor(Math.random()*1e9),null,'vs');
      }
    };
  }
}

/* ---------- Lebenszyklus, Pickups, Hügelkönig, Arena-Rand, HUD & Darstellung ---------- */
on('reset',()=>{
  vsHideEndOverlay();
  VS.on=false;VS.winner=0;VS.winTeam=0;VS.finished=false;VS.pads=[];VS.bots=[];VS.builtMap='';VS.arena=null;
  if(UI.modeHud)UI.modeHud._v=null;
});
on('beforeInit',m=>{
  if(!isVs())return;
  /* Erst die Grundkarte, danach die Änderungen und den Punktestand des Hosts einspielen. */
  vsSetupArena(m.g?.[6]?.vs);
});
on('start',()=>{
  if(!isVs())return;
  if(!VS.on)vsSetupArena();
  if(NET.headless)return;
  vsGiveLoadout();
  if(VS.arena||NET.mode==='client'||vsIsTeam())vsPlacePlayer();
});
on('enter',()=>{if(isVs()&&VS.finished)vsPresentResult();});
on('died',()=>{
  if(!isVs())return;
  const by=time-VS.lastT<5?VS.lastBy:0;
  request('pvpDeath',{by,h:VS.lastH?1:0,w:VS.lastW||''});
});
on('respawn',()=>{
  if(!isVs())return;
  vsPlacePlayer();
  vsGiveLoadout();
});
on('beforeJoin',id=>{
  if(!isVs()||VS.finished)return;
  vsFillBots();
  const seat=vsReturning.get(id);
  vsReturning.delete(id);
  VS.kills[id]=seat?.k||0;VS.deaths[id]=seat?.d||0;
  vsAssignTeam(id,seat?.team||0);
});
on('playerLeave',id=>{
  if(!isVs()||VS.finished)return;
  vsReturning.set(id,{k:VS.kills[id],d:VS.deaths[id],team:VS.teams[id]});
  if(vsReturning.size>64)vsReturning.delete(vsReturning.keys().next().value);
  vsForget(id);vsFillBots();
});
on('update',dt=>{
  if(!isVs()||VS.finished||(NET.headless&&!NET.players.size))return;
  if(VS.cdT>0){
    VS.cdT=Math.max(0,VS.cdT-dt);
    const n=Math.ceil(VS.cdT);
    if(n!==VS.cdLast){
      VS.cdLast=n;
      if(n>0){showBanner(String(n),VS_ARENAS[VS.map].name+' · Bereit machen!',950);sfx('countdown');}
      else{showBanner('LOS!',VS.sub==='koth'?'Erobere die Kontrollzone!':(VS.sub==='tdm'?'Team-Deathmatch · Ziel '+VS_TDM_GOAL:'Ziel '+VS_GOAL+' Kills!'),1500);sfx('countdownGo');}
    }
  }
  if(VS.safeT>0)VS.safeT=Math.max(0,VS.safeT-dt);
  for(const pad of VS.pads){
    if(pad.cd>0){pad.cd=Math.max(0,pad.cd-dt);continue;}
    if(!NET.headless&&!P.dead&&!VS.winner&&VS.cdT<=0&&Math.hypot(P.x-pad.x,P.z-pad.z)<1.6&&Math.abs(P.y-pad.y)<2.2){
      request('vsPad',{i:pad.i});
    }
  }
  /* Hügelkönig-Logik (Authority) */
  if(isAuth()&&VS.sub==='koth'&&!VS.winner&&VS.cdT<=0){
    VS.hillT-=dt;
    if(VS.hillT<=0){
      VS.hillIdx=(VS.hillIdx+1)%3;VS.hillT=45;VS.hillTick=0;
      emitEv('banner',{a:'NEUE ZONE',b:'Kontrollpunkt wurde verlegt!',ms:2000,s:'horn'});
    }
    const hp=vsHillPos();
    let r1=0,r2=0;
    for(const c of vsAllCombatants()){
      if(Math.hypot(c.x-hp[0],c.z-hp[2])<5.2&&Math.abs(c.y-hp[1])<3.5){
        if(c.team===1)r1++;else if(c.team===2)r2++;
      }
    }
    const owner=r1&&!r2?1:(r2&&!r1?2:(r1&&r2?-1:0));
    if(owner!==VS.hillOwner)VS.hillTick=0;
    VS.hillOwner=owner;
    if(VS.hillOwner===1||VS.hillOwner===2){
      VS.hillTick+=dt;
      if(VS.hillTick>=.5){
        VS.hillTick-=.5;
        VS.teamScore[VS.hillOwner]=(VS.teamScore[VS.hillOwner]|0)+1;
        if(VS.teamScore[VS.hillOwner]>=VS_KOTH_GOAL){
          VS.winner=NET.id;VS.winTeam=VS.hillOwner;
          emitEv('vsWin',{w:NET.id,wt:VS.hillOwner,ks:VS.kills,ds:VS.deaths,ts:VS.teamScore});
        }
      }
    }
  }
  /* Bots simulieren (Authority) */
  if(isAuth())vsUpdateBots(dt);
  else{
    const sm=1-Math.exp(-dt*20);
    for(const b of VS.bots){
      b.x+=(b.tx-b.x)*sm;b.y+=(b.ty-b.y)*sm;b.z+=(b.tz-b.z)*sm;
      let d=b.tyaw-b.yaw;while(d>Math.PI)d-=6.2832;while(d<-Math.PI)d+=6.2832;
      b.yaw+=d*sm;
      b.phase+=Math.hypot(b.tx-b.x,b.tz-b.z)*2.5;
    }
  }
  /* Arena-Grenze */
  if(!NET.headless&&!P.dead&&!VS.winner){
    const dist=Math.hypot(P.x-VS.cx,P.z-VS.cz);
    if(dist>VS.rad+8){
      VS.outT+=dt;
      if(VS.outT>=1){VS.outT=0;damagePlayer(8,VS.cx,VS.cz,true);popup('Zurück in die Arena!','warn');}
    }else VS.outT=0;
  }
});
on('snap',o=>{
  if(!isVs())return;
  o.vs={
    m:VS.map,sub:VS.sub,k:VS.kills,d:VS.deaths,t:VS.teams,ts:VS.teamScore,
    w:VS.winner,wt:VS.winTeam,hi:VS.hillIdx,ht:Math.ceil(VS.hillT),ho:VS.hillOwner,
    cd:r2(VS.cdT),p:VS.pads.map(p=>Math.ceil(p.cd)),
    b:VS.bots.map(b=>[b.id,b.name,b.team,r2(b.x),r2(b.y),r2(b.z),r2(b.yaw),r2(b.pitch),b.w,b.fl,Math.ceil(b.hp)])
  };
});
on('snapApply',o=>{
  if(!isVs()||!o.vs)return;
  const v=o.vs;
  if(v.sub)VS.sub=v.sub;
  if(v.t)VS.teams=v.t;
  if(v.m&&v.m!==VS.builtMap&&has(VS_ARENAS,v.m)){
    vsApplyMap(v.m);vsPlacePlayer();
  }
  if(v.k){VS.kills=v.k;G.kills=VS.kills[NET.id]|0;}
  if(v.d)VS.deaths=v.d;
  if(v.ts)VS.teamScore=Object.assign({1:0,2:0},v.ts);
  if(v.hi!==undefined)VS.hillIdx=v.hi|0;
  if(v.ht!==undefined)VS.hillT=+v.ht||0;
  if(v.ho!==undefined)VS.hillOwner=v.ho|0;
  if(v.cd!==undefined)VS.cdT=+v.cd||0;
  if(Array.isArray(v.p))for(let i=0;i<VS.pads.length&&i<v.p.length;i++)VS.pads[i].cd=v.p[i];
  if(Array.isArray(v.b)){
    const seen=new Set();
    for(const a of v.b){
      if(!Array.isArray(a)||a.length<11)continue;
      const id=a[0]|0;seen.add(id);
      let b=vsBotById(id);
      if(!b){b={id,name:String(a[1]||'Bot'),bot:true,team:a[2]|0,x:a[3],y:a[4],z:a[5],tx:a[3],ty:a[4],tz:a[5],yaw:a[6],tyaw:a[6],pitch:a[7],w:a[8],fl:a[9]|0,hp:a[10]|0,phase:0};VS.bots.push(b);}
      else{b.team=a[2]|0;b.tx=a[3];b.ty=a[4];b.tz=a[5];b.tyaw=a[6];b.pitch=a[7];b.w=a[8];b.fl=a[9]|0;b.hp=a[10]|0;}
    }
    VS.bots=VS.bots.filter(b=>seen.has(b.id));
  }
  if(v.w&&!VS.finished){
    /* Ein später Beitritt sieht das Ergebnis, erhält aber keinen nachträglichen Sieg. */
    VS.winner=v.w|0;VS.winTeam=v.wt|0;VS.finished=true;
    if(NET.ready&&state!=='loading')vsPresentResult();
  }
});
on('draw',()=>{
  if(!isVs()||NET.headless)return;
  /* Arena-Pickups */
  for(const pad of VS.pads){
    const ready=pad.cd<=0,c=pad.spec.col;
    boxAA(batOpaque,pad.x,pad.y+.06,pad.z,1.1,.12,1.1,ready?[.18,.22,.28]:[.12,.12,.14],0);
    if(ready){
      const bob=.55+Math.sin(time*3.2+pad.i)*.14;
      boxAA(batGlow,pad.x,pad.y+bob,pad.z,.42,.42,.42,c,1);
    }
  }
  /* PvP-Bots zeichnen */
  for(const b of VS.bots){
    if(sphereVisible(b.x,b.y+1,b.z,2.4))drawRemotePlayer(b);
    if(!(b.fl&FLAG.DEAD))blobShadow(b.x,b.y,b.z,.45);
  }
  /* Hügelkönig-Zone */
  if(VS.sub==='koth'){
    const hp=vsHillPos();
    const c=VS.hillOwner===1?VS_TEAM_COL[1]:(VS.hillOwner===2?VS_TEAM_COL[2]:(VS.hillOwner===-1?[1,.82,.2]:[.8,.92,1]));
    boxAA(batGlow,hp[0],hp[1]+.08,hp[2],9,.10,9,[c[0]*.35,c[1]*.35,c[2]*.35],.4);
    boxAA(batGlow,hp[0],hp[1]+8,hp[2],.45,16,.45,[c[0]*.55,c[1]*.55,c[2]*.55],.65);
  }
});
/* Team-Helm-Visier für bessere Freund/Feind-Lesbarkeit auf dem Smartphone */
on('drawRemoteExtra',(p,col,h)=>{
  if(!isVs()||!vsIsTeam())return;
  const t=p.bot?p.team:vsTeamOf(p.id);
  const tc=VS_TEAM_COL[t];
  if(!tc)return;
  mBox(0,.75*h+1.04,.25,.42,.12,.06,tc,0,1);
  mBox(0,.75*h+1.22,0,.56,.08,.56,tc,0,.7);
});
on('minimap',(dot)=>{
  if(!isVs())return;
  for(const pad of VS.pads)if(pad.cd<=0)dot(pad.x,pad.z,'#ffd23f',4);
  if(VS.sub==='koth'){const hp=vsHillPos();dot(hp[0],hp[2],'#ffffff',8);}
  const drawOne=o=>{
    if(o.fl&FLAG.DEAD)return;
    const same=vsSameTeam(NET.id,o.id);
    if(same||(o.fl&FLAG.FIRE)||Math.hypot(o.x-P.x,o.z-P.z)<42){
      dot(o.x,o.z,same?'#3da4ff':'#ff4a3d',6);
    }
  };
  for(const o of NET.players.values())drawOne(o);
  for(const b of VS.bots)drawOne(b);
});
/* Nametags für Bots (und Team-Farbe) */
const vsBotTags=new Map();
on('hud',()=>{
  if(!UI.nameTags)return;
  if(!isVs()||!VS.bots.length){
    for(const t of vsBotTags.values())t.remove();
    vsBotTags.clear();return;
  }
  const active=new Set();
  for(const b of VS.bots){
    active.add(b.id);
    let t=vsBotTags.get(b.id);
    if(!t){t=el('div','tag');t.append(el('span'),el('i'));UI.nameTags.append(t);vsBotTags.set(b.id,t);}
    const same=vsSameTeam(NET.id,b.id);
    const p=!(b.fl&FLAG.DEAD)&&camDist(b.x,b.y,b.z)<(same?90:36)?worldToScreen(b.x,b.y+2.15,b.z):null;
    t.style.display=p?'':'none';
    if(!p)continue;
    t.style.left=p[0].toFixed(0)+'px';t.style.top=p[1].toFixed(0)+'px';
    setTxt(t.firstElementChild,b.name);
    t.firstElementChild.style.color=vsIsTeam()?(VS_TEAM_CSS[b.team]||'#fff'):'#ff8a7a';
    setW(t.lastElementChild,b.hp);
  }
  for(const [id,t] of vsBotTags)if(!active.has(id)){t.remove();vsBotTags.delete(id);}
});
on('hudSlow',()=>{
  if(!UI.modeHud||!isVs()||NET.headless)return;
  UI.modeHud.classList.remove('hidden');
  if(vsIsTeam()){
    const st=VS.sub==='koth'?' · Zone '+Math.max(0,Math.ceil(VS.hillT))+' s':'';
    const team=vsTeamOf(NET.id);
    setTxt(UI.modeHud,(team===1?'ROT (DU) ':'ROT ')+(VS.teamScore[1]|0)+'  :  '+(VS.teamScore[2]|0)+(team===2?' BLAU (DU)':' BLAU')+'  /  Ziel '+vsGoal()+st);
    return;
  }
  const ids=new Set([NET.id,...NET.players.keys(),...VS.bots.map(b=>b.id)]);
  const top=[...ids].map(id=>({id,k:VS.kills[id]|0,n:vsName(id)})).sort((a,b)=>b.k-a.k).slice(0,3);
  const txt=top.map(r=>(r.id===NET.id?'Du':r.n)+' '+r.k).join('  ·  ')+'  /  Ziel '+VS_GOAL;
  setTxt(UI.modeHud,txt);
});

addMod('respawnT',v=>isVs()?VS_RESPAWN:v);
addMod('startLoot',v=>isVs()?false:v);
addMod('startBanner',v=>isVs()?VS_ARENAS[VS.map].name.toUpperCase()+' · '+(VS.sub==='tdm'?'Team-Deathmatch':(VS.sub==='koth'?'Hügelkönig':'Klassisch VS'))+' · Ziel '+vsGoal():v);
addMod('waveSub',v=>isVs()?VS_ARENAS[VS.map].name+' · Ziel '+vsGoal()+' · '+(vsAllCombatants().length)+' Kämpfer':v);
addMod('waveLabel',v=>isVs()?'Klassisch VS ('+VS_ARENAS[VS.map].name+')':v);
addMod('playerCol',(rgb,o)=>{
  if(!isVs()||!o)return rgb;
  if(vsIsTeam()){const t=o.bot?o.team:vsTeamOf(o.id);if(VS_TEAM_COL[t])return VS_TEAM_COL[t];}
  return VS_PALETTE[(o.id|0)%VS_PALETTE.length];
});
addMod('scoreHead',v=>isVs()?['Spieler','Kills','Tode','Leben']:v);
addMod('scoreRow',(row,o)=>{
  if(!isVs())return row;
  const id=o?o.id:NET.id;
  const tag=vsIsTeam()?(vsTeamOf(id)===1?'🔴 ':'🔵 '):'';
  return [tag+(o?o.name:cleanName(SET.name)+' (du)'),VS.kills[id]|0,VS.deaths[id]|0,o?(o.fl&FLAG.DEAD?0:Math.ceil(o.hp))+' %':hpPct()+' %'];
});
PROMPTS.push(()=>{
  if(!isVs()||P.dead||VS.winner)return '';
  if(VS.cdT>0)return 'Match startet in '+Math.ceil(VS.cdT)+' …';
  if(Math.hypot(P.x-VS.cx,P.z-VS.cz)>VS.rad)return 'Arena-Rand – kehr ins Kampfgebiet zurück!';
  return '';
});

/* Lobby-Elemente verdrahten */
window.addEventListener('load',()=>{
  if(UI.vsSubSel)UI.vsSubSel.addEventListener('change',()=>{
    VS_CFG.sub=UI.vsSubSel.value;UI.vsTeamWrap.classList.toggle('hidden',VS_CFG.sub==='ffa');
  });
  if(UI.vsBotRange)UI.vsBotRange.addEventListener('input',()=>{
    VS_CFG.bots=+UI.vsBotRange.value|0;
    if(UI.vsBotVal)UI.vsBotVal.textContent=VS_CFG.bots+' Bots';
  });
  if(UI.vsTeamSel)UI.vsTeamSel.addEventListener('change',()=>{VS_CFG.myTeam=+UI.vsTeamSel.value|0;});
});
