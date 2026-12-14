'use strict';
/* ---------------- Kartenfunde: elf fiktive Spezialgegenstände ----------------
   Nur Spielverhalten und Tabellen. Platzierung, Inventar, UI, Netz-Slots und
   Speichergrenzen liegen in anderen Modulen. Alle Effekte laufen über die
   bestehenden Wege (request('boom'|'hit'|'shot'|'proj')), damit Mitspieler
   sie sehen und der Host den Schaden verrechnet. */
const DISCOVERY_IDS=['thorn','swarm','arc','heavy','spark','caster','spike','maul','burst','disrupt','prism'];

/* Basiswerte: dmg/cd/mag/res/reload wie bei den Standardwaffen, dazu eigene Felder */
const DISCOVERY={
  thorn:  {name:'Splitterchor',short:'Splitter',kind:'proj',proj:'dsc_thorn',dmg:14,cd:.12,auto:true,mag:24,res:144,reload:1.6,spread:.008,kick:.01,sfx:'plasma',
    stack:5,stackT:2.5,resR:2.4,resDmg:65,desc:'Kristallnadeln. Fünf Treffer auf dasselbe Ziel lösen eine Resonanz aus.'},
  swarm:  {name:'Irrlicht',short:'Irrlicht',kind:'proj',proj:'dsc_swarm',dmg:22,cd:.6,auto:false,mag:6,res:36,reload:1.8,spread:0,kick:.02,sfx:'plasma',
    orbs:3,seek:25,turn:5,desc:'Drei Leuchtkugeln, die selbst ein Ziel suchen.'},
  arc:    {name:'Orbitalbogen',short:'Bogen',kind:'proj',proj:'dsc_arc',dmg:55,cd:.75,auto:false,mag:4,res:24,reload:1.9,spread:0,kick:.04,sfx:'rocket',
    radius:2.4,hops:1,desc:'Fliegt im Bogen und springt nach dem Aufprall ein zweites Mal.'},
  heavy:  {name:'Erzstrom',short:'Erzstrom',kind:'hit',dmg:17,cd:.07,auto:true,mag:80,res:320,reload:3.0,spread:.02,bloom:.004,kick:.012,range:90,fall:[25,70],head:1.5,pellets:1,sfx:'rifle',
    carry:.65,desc:'Schweres Dauerfeuer. Wer ihn trägt, bewegt sich langsamer.'},
  spark:  {name:'Glutkern',short:'Glutkern',kind:'proj',proj:'dsc_spark',dmg:30,cd:.2,auto:false,mag:14,res:140,reload:1.1,spread:.004,kick:.02,sfx:'plasma',
    radius:1.2,desc:'Plasmapistole mit kleinen Glutexplosionen.'},
  caster: {name:'Sonnenfächer',short:'Fächer',kind:'proj',proj:'dsc_fan',dmg:18,cd:.8,auto:false,mag:8,res:48,reload:1.7,spread:0,kick:.04,sfx:'plasma',
    fan:5,fanArc:.32,radius:1,desc:'Fünf Plasmabolzen im Fächer.'},
  spike:  {name:'Klettstern',short:'Klett',kind:'proj',proj:'dsc_spike',dmg:120,cd:.9,auto:false,mag:1,res:5,reload:1.0,spread:0,kick:.02,sfx:'swing',
    radius:3.4,fuse:1.4,equip:true,desc:'Stachelkugel, die haften bleibt und kurz danach zündet.'},
  maul:   {name:'Gezeitenhammer',short:'Hammer',kind:'melee',dmg:70,cd:.95,mag:0,res:Infinity,reload:0,kick:.06,sfx:'swing',
    reach:4.6,cone:.35,desc:'Nahkampf. Der Schlag schickt eine Schockwelle nach vorn.'},
  burst:  {name:'Dreiklang',short:'Dreiklang',kind:'hit',dmg:24,cd:.42,auto:false,mag:18,res:180,reload:1.3,spread:.004,bloom:.006,kick:.018,range:85,fall:[30,70],head:1.9,pellets:1,sfx:'pistol',
    shots:3,gap:.06,desc:'Impulspistole. Jeder Abzug feuert drei schnelle Impulse.'},
  disrupt:{name:'Störfunke',short:'Störfunke',kind:'proj',proj:'dsc_disrupt',dmg:8,cd:.55,auto:false,mag:6,res:36,reload:1.5,spread:0,kick:.015,sfx:'plasma',
    radius:2.2,desc:'Funke, der Gegner im Umkreis verlangsamt.'},
  prism:  {name:'Prismenecho',short:'Prisma',kind:'hit',dmg:45,cd:.5,auto:false,mag:8,res:64,reload:1.6,spread:0,bloom:0,kick:.03,range:110,fall:[60,110],head:2,pellets:1,sfx:'sniper',
    echoT:.9,echoR:12,echoN:3,echoMul:.5,desc:'Ein Strahl, der sich am Treffpunkt merkt und kurz darauf in drei Echos aufspaltet.'}
};

/* Projektilarten der Funde (dieselben Einträge auf allen Geräten) */
Object.assign(PROJ,{
  dsc_thorn:  {speed:64,grav:0, size:.07,life:1.6,col:[.7,.95,1], trail:'spark'},
  dsc_swarm:  {speed:18,grav:0, size:.14,life:3.2,col:[1,.9,.45], trail:'spark'},
  dsc_arc:    {speed:30,grav:14,size:.15,life:4,  col:[.85,.5,1], trail:'spark'},
  dsc_spark:  {speed:46,grav:0, size:.11,life:1.8,col:[1,.5,.2],  trail:'spark'},
  dsc_fan:    {speed:40,grav:0, size:.10,life:1.2,col:[1,.8,.3],  trail:'spark'},
  dsc_spike:  {speed:20,grav:18,size:.14,life:4,  col:[.6,.9,.4]},
  dsc_spikeS: {speed:0, grav:0, size:.16,life:1.4,col:[.9,1,.4],fuse:true},
  dsc_disrupt:{speed:30,grav:0, size:.12,life:2,  col:[.5,.8,1],  trail:'spark'}
});
/* Leuchtspuren der Hitscan-Funde; FLIGHT entscheidet auch, welche f-Werte das Netz annimmt */
Object.assign(FLIGHT,{
  heavy:{span:.58,arc:2.6,col:[1,.7,.35],width:.04,tail:3},
  burst:{span:.64,arc:2.4,col:[.5,.9,1],width:.03,tail:2.5},
  prism:{span:.75,arc:1.2,col:[.95,.6,1],width:.05,tail:6}
});

PLAYER_PROJ.push(...Object.keys(PROJ).filter(k=>k.startsWith('dsc_')));
for(const id of DISCOVERY_IDS){
  const t=DISCOVERY[id],{stack,stackT,resR,resDmg,orbs,seek,turn,hops,carry,fan,fanArc,fuse,equip,reach,cone,shots,gap,echoT,echoR,echoN,echoMul,...w}=t;
  const style=id==='arc'||id==='swarm'?'range':id==='heavy'||id==='burst'?'dot':'holo';
  const ads=t.equip||t.kind==='melee'?null:{style,fov:style==='dot'?42:48,spr:.5};
  WEAPONS[id]=Object.assign({bloom:0,special:id,ads,
    model:discoveryModel(id)},w);
}
WEAPON_ORDER.push(...DISCOVERY_IDS);

/* ---------- Zustand ---------- */
const DSC={pending:[],echoes:[],clock:0};   /* geplante Folgeschüsse (Dreiklang) und Prismenechos */
const dscCur=()=>{const i=inv.weapons&&inv.weapons[inv.cur];return i&&has(DISCOVERY,i.id)?i:null;};
const dscEye=dir=>[eyeX+dir[0]*.7+rightV[0]*.14-upV[0]*.1,eyeY+dir[1]*.7-upV[1]*.1,eyeZ+dir[2]*.7+rightV[2]*.14-upV[2]*.1];
function dscProj(kind,pos,vel,o,extra){
  const p=addProj(kind,pos[0],pos[1],pos[2],vel[0],vel[1],vel[2],mod('projOpts',Object.assign({auth:true,team:'p'},o),kind));
  if(p&&extra)Object.assign(p,extra);
  request('proj',{k:kind,p:pos.map(r2),v:vel.map(r2)});
  return p;
}
function dscRotY(dir,a){const c=Math.cos(a),s=Math.sin(a);return [dir[0]*c-dir[2]*s,dir[1],dir[0]*s+dir[2]*c];}
function dscFeedback(inst,d,col){
  W.cd=d.cd;W.recoil=1;W.flash=.05;
  kick+=d.kick;kickYaw+=(Math.random()-.5)*d.kick*.6;
  addShake(d.kick*.25,.08);G.stats.shots++;
  fire('shoot',inst,d);sfx(d.sfx);
  addLight(eyeX+viewDir[0]*.8,eyeY+viewDir[1]*.8,eyeZ+viewDir[2]*.8,col||[1,.8,.45],9,.07);
}
function dscSpend(inst){if(!buffOn('ammo'))inst.mag--;}
function dscHitscan(inst,d,dir,tag){
  const segs=[],salvo={exploded:false,best:0},st=wstat(inst);
  const shot={...inst,shotAmmo:typeof EXP!=='undefined'?EXP.shot:''};
  hitscan(dir,shot,d,st,segs,salvo);
  request('shot',{l:segs,f:tag||inst.id});
  return salvo.best;
}
on('flightEnd',(inst,point,st)=>{
  if(inst.id!=='prism'||!point.blocked)return;
  const t=DISCOVERY.prism;
  DSC.echoes.push({...point,t:t.echoT,dmg:st.dmg*t.echoMul,inst});
});
for(const event of ['reset','start','rejoin','vsMatchEnd'])on(event,()=>{
  DSC.pending.length=DSC.echoes.length=0;DSC.clock=0;
});

/* ---------- Abzug: Takt, Munition, Wirkung ---------- */
function fireDiscovery(id){
  const inst=inv.weapons[id],d=WEAPONS[id],t=DISCOVERY[id];
  if(!inst||!d||!t||P.dead)return false;
  if(d.kind!=='melee'&&inst.mag<=0){if(!startReload()){sfx('empty');W.cd=.3;}return false;}
  computeViewBasis();
  const st=wstat(inst);
  if(d.kind==='melee'){dscFeedback(inst,d,[.4,.8,1]);W.swing=1;dscShockwave(inst,d,t,st);return true;}
  dscSpend(inst);
  const spread=(d.spread+(id==='heavy'?W.bloom:0))*lerp(1,d.ads?.spr??1,W.zoom);
  const dir=spreadDir(spread);
  switch(id){
    case 'thorn':dscFeedback(inst,d,[.6,.9,1]);dscProj('dsc_thorn',dscEye(dir),dir.map(v=>v*PROJ.dsc_thorn.speed),{dmg:st.dmg,r:.6,bp:0});break;
    case 'swarm':dscFeedback(inst,d,[1,.9,.4]);
      for(let i=0;i<t.orbs;i++){const v=dscRotY(dir,(i-(t.orbs-1)/2)*.18);v[1]+=.08;
        dscProj('dsc_swarm',dscEye(dir),v.map(x=>x*PROJ.dsc_swarm.speed),{dmg:st.dmg,r:1.4,bp:0});}break;
    case 'arc':dscFeedback(inst,d,[.8,.5,1]);
      dscProj('dsc_arc',dscEye(dir),[dir[0]*30,dir[1]*30+5,dir[2]*30],{dmg:st.dmg*boomMul(),r:d.radius,bp:.2},{dscHops:t.hops});break;
    case 'heavy':dscFeedback(inst,d,[1,.7,.35]);dscHitscan(inst,d,dir);W.bloom=Math.min(.05,W.bloom+d.bloom);break;
    case 'spark':dscFeedback(inst,d,[1,.5,.2]);dscProj('dsc_spark',dscEye(dir),dir.map(v=>v*PROJ.dsc_spark.speed),{dmg:st.dmg,r:d.radius,bp:0});break;
    case 'caster':dscFeedback(inst,d,[1,.8,.3]);
      for(let i=0;i<t.fan;i++){const v=dscRotY(dir,(i/(t.fan-1)-.5)*t.fanArc);dscProj('dsc_fan',dscEye(dir),v.map(x=>x*PROJ.dsc_fan.speed),{dmg:st.dmg,r:d.radius,bp:0});}break;
    case 'spike':dscFeedback(inst,d,[.6,.9,.4]);
      dscProj('dsc_spike',dscEye(dir),[dir[0]*20,dir[1]*20+3,dir[2]*20],{dmg:st.dmg*boomMul(),r:d.radius,bp:.5});break;
    case 'burst':dscFeedback(inst,d,[.5,.9,1]);dscHitscan(inst,d,dir);
      for(let i=1;i<t.shots;i++)DSC.pending.push({id,t:t.gap*i});break;
    case 'disrupt':dscFeedback(inst,d,[.5,.8,1]);dscProj('dsc_disrupt',dscEye(dir),dir.map(v=>v*PROJ.dsc_disrupt.speed),{dmg:st.dmg,r:d.radius,bp:0});break;
    case 'prism':dscFeedback(inst,d,[.95,.6,1]);dscHitscan(inst,d,dir);break;
  }
  if(inst.mag<=0)startReload();
  return true;
}

/* Gezeitenhammer: Kegel vor dem Spieler, Schaden nimmt mit der Entfernung ab */
function dscShockwave(inst,d,t,st){
  let n=0;
  for(const e of enemies){
    if(e.dead)continue;
    const dx=e.x-eyeX,dy=e.y+e.hh*.5-eyeY,dz=e.z-eyeZ,dist=Math.hypot(dx,dy,dz);
    if(dist-e.hw>t.reach)continue;
    const dir=[dx/(dist||1),dy/(dist||1),dz/(dist||1)];
    if(dir[0]*viewDir[0]+dir[1]*viewDir[1]+dir[2]*viewDir[2]<t.cone&&dist>1.2)continue;
    if(rayVoxel(eyeX,eyeY,eyeZ,...dir,Math.max(0,dist-e.hw)))continue;
    hitEnemy(e,st.dmg*lerp(1,.5,clamp(dist/t.reach,0,1)),false,dir,e.x,e.y+e.hh*.5,e.z,inst);n++;
  }
  const fx=eyeX+viewDir[0]*2.2,fz=eyeZ+viewDir[2]*2.2;
  request('boom',{x:r2(fx),y:r2(P.y+.3),z:r2(fz),r:2.4,dmg:0,bp:0,k:'plasma'});   /* sichtbar für alle, ohne Zusatzschaden */
  if(n){G.stats.hits++;showHitmarker(false);addShake(.06);sfx('thud');}
  return n;
}

/* ---------- Projektilverhalten ---------- */
on('projStep',(p,D,dt)=>{
  if(p.kind!=='dsc_swarm')return;
  const t=DISCOVERY.swarm;let best=null,bd=t.seek;
  for(const e of enemies){if(e.dead)continue;const d=Math.hypot(e.x-p.x,e.y+e.hh*.5-p.y,e.z-p.z);if(d<bd){bd=d;best=e;}}
  if(!best)return;
  const sp=Math.hypot(p.vx,p.vy,p.vz)||1,dx=best.x-p.x,dy=best.y+best.hh*.5-p.y,dz=best.z-p.z,l=Math.hypot(dx,dy,dz)||1;
  const k=Math.min(1,t.turn*dt);
  p.vx+=(dx/l*sp-p.vx)*k;p.vy+=(dy/l*sp-p.vy)*k;p.vz+=(dz/l*sp-p.vz)*k;
});
addMod('projHit',(done,p)=>{
  if(done||p.team!=='p')return done;
  if(p.kind==='dsc_thorn'){dscThornHit(p);return false;}
  if(p.kind==='dsc_arc'&&p.dscHops>0){
    request('boom',{x:r2(p.x),y:r2(p.y),z:r2(p.z),r:p.r,dmg:Math.round(p.dmg),bp:p.bp,k:'plasma'});
    const h=Math.hypot(p.vx,p.vz)||1;
    dscProj('dsc_arc',[p.x-p.vx/h*.2,p.y+.3,p.z-p.vz/h*.2],[p.vx*.6,Math.abs(p.vy)*.45+6,p.vz*.6],{dmg:p.dmg*.7,r:p.r,bp:p.bp},{dscHops:p.dscHops-1});
    return true;
  }
  if(p.kind==='dsc_spike'){
    dscProj('dsc_spikeS',[p.x,p.y,p.z],[0,0,0],{dmg:p.dmg,r:p.r,bp:p.bp},{rest:true});
    sfxAt('thud',p.x,p.y,p.z,.6);
    return true;
  }
  if(p.kind==='dsc_disrupt'){
    request('boom',{x:r2(p.x),y:r2(p.y),z:r2(p.z),r:p.r,dmg:Math.round(p.dmg),bp:0,k:'frost'});
    return true;
  }
  if(p.kind==='dsc_spark'||p.kind==='dsc_fan'||p.kind==='dsc_swarm'||p.kind==='dsc_spikeS'){
    request('boom',{x:r2(p.x),y:r2(p.y),z:r2(p.z),r:p.r,dmg:Math.round(p.dmg),bp:p.bp,k:p.kind==='dsc_spikeS'?'':'plasma'});
    return true;
  }
  return done;
});
/* Splitterchor: Ladungen pro Gegner, verfallen nach stackT Sekunden */
function dscThornHit(p){
  const t=DISCOVERY.thorn;
  for(const e of enemies){
    if(e.dead||Math.hypot(e.x-p.x,e.z-p.z)>e.hw+.6||p.y<e.y-.3||p.y>e.y+e.hh+.3)continue;
    if(!(e.dscThornT>DSC.clock))e.dscThorn=0;
    e.dscThorn=(e.dscThorn|0)+1;e.dscThornT=(DSC.clock)+t.stackT;
    if(e.dscThorn>=t.stack){
      e.dscThorn=0;
      request('boom',{x:r2(e.x),y:r2(e.y+e.hh*.5),z:r2(e.z),r:t.resR,dmg:Math.round(t.resDmg*boomMul()),bp:0,k:'plasma'});
      sfx('head');return 2;
    }
    return 1;
  }
  return 0;
}

/* ---------- Pro Frame: Dreiklang-Folgeschüsse, Prismenechos ---------- */
function dscUpdate(dt){
  DSC.clock+=dt;
  for(const q of DSC.pending)q.t-=dt;
  if(!DSC.pending.length&&!DSC.echoes.length)return;
  const due=DSC.pending.filter(q=>q.t<=0);DSC.pending=DSC.pending.filter(q=>q.t>0);
  for(const q of due){
    const inst=inv.weapons[q.id];
    if(!inst||inv.cur!==q.id||P.dead||inst.mag<=0||W.reloading)continue;
    computeViewBasis();dscSpend(inst);
    const d=WEAPONS[q.id];kick+=d.kick*.7;sfx(d.sfx,.8);dscHitscan(inst,d,spreadDir(d.spread+.003));
    if(inst.mag<=0)startReload();
  }
  for(const e of DSC.echoes)e.t-=dt;
  const ready=DSC.echoes.filter(e=>e.t<=0);DSC.echoes=DSC.echoes.filter(e=>e.t>0);
  for(const c of ready)dscEcho(c);
}
function dscEcho(c){
  const t=DISCOVERY.prism,cand=[];
  for(const e of enemies){
    if(e.dead)continue;
    const ty=e.y+e.hh*.6,dx=e.x-c.x,dy=ty-c.y,dz=e.z-c.z,d=Math.hypot(dx,dy,dz);
    if(d>t.echoR||d<.05)continue;
    if(rayVoxel(c.x,c.y,c.z,dx/d,dy/d,dz/d,Math.max(0,d-e.hw)))continue;
    cand.push({e,d,ty});
  }
  cand.sort((a,b)=>a.d-b.d);
  const segs=[],hit=cand.slice(0,t.echoN);
  for(const {e,d,ty} of hit){
    segs.push(r2(c.x),r2(c.y),r2(c.z),r2(e.x),r2(ty),r2(e.z));
    hitEnemy(e,c.dmg,false,[(e.x-c.x)/d,0,(e.z-c.z)/d],e.x,ty,e.z,c.inst);
  }
  /* Ohne Ziel: drei kurze Lichtsplitter, damit das Echo trotzdem sichtbar ist */
  if(!hit.length)for(let i=0;i<3;i++){const a=i*2.094;segs.push(r2(c.x),r2(c.y),r2(c.z),r2(c.x+Math.cos(a)*2),r2(c.y+1),r2(c.z+Math.sin(a)*2));}
  for(let i=0;i<segs.length;i+=6)addTracer(...segs.slice(i,i+6),FLIGHT.prism.col,.045,.16);
  request('shot',{l:segs});
  sfxAt('ping',c.x,c.y,c.z,.8);
  if(hit.length){G.stats.hits++;showHitmarker(false);}
  return hit.length;
}
on('update',dscUpdate);

/* Erzstrom: langsamer, solange er in der Hand ist */
addMod('moveSpeed',v=>{const i=dscCur();return i&&i.id==='heavy'?v*DISCOVERY.heavy.carry:v;});
