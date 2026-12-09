'use strict';
/* ---------------- Spielstände, Einstellungen, Bestenliste (localStorage) ---------------- */
const LS={save:'voxelstrike.save.',set:'voxelstrike.settings',hs:'voxelstrike.scores'};
const SAVE_IDS=['auto','1','2','3','run'];        /* run = unterbrochene Runde (Modi mit saves:'suspend'), wird beim Laden gelöscht */
function lsGet(k){
  try{const v=localStorage.getItem(k);return v?JSON.parse(v):null;}
  catch(e){console.warn('Lesen fehlgeschlagen:',k,e.message);return null;}
}
function lsSet(k,v){
  try{localStorage.setItem(k,JSON.stringify(v));return true;}
  catch(e){console.warn('Speichern fehlgeschlagen:',k,e.message);return false;}
}
function loadSettings(){
  const s=lsGet(LS.set);
  if(!s||typeof s!=='object'){
    /* Auf Smartphones beim ersten Start 120-FPS-freundliche Vorgaben mit dynamischer Auflösung wählen */
    if(typeof isTouchDevice==='function'&&isTouchDevice()){SET.scale=.9;SET.drs=true;SET.dist=120;SET.bloom=false;}
    return;
  }
  const num=(k,a,b)=>{if(Number.isFinite(s[k]))SET[k]=clamp(s[k],a,b);};
  num('sens',.2,3);num('touchSens',.3,3);num('fov',60,110);num('vol',0,1);num('mus',0,1);num('dist',80,220);num('scale',.5,1);
  for(const k of ['bloom','drs','bob','autosave','adsToggle','leftFire','vibrate','adsFire','aimAssist'])if(typeof s[k]==='boolean')SET[k]=s[k];
  if(s.touchMode==='auto'||s.touchMode==='on'||s.touchMode==='off')SET.touchMode=s.touchMode;
  if(s.gyro==='off'||s.gyro==='ads'||s.gyro==='on')SET.gyro=s.gyro;
  if(s.fpsCap===0||s.fpsCap===30||s.fpsCap===60||s.fpsCap===120)SET.fpsCap=s.fpsCap;
  if(typeof s.name==='string')SET.name=cleanName(s.name);
}
function saveSettings(){lsSet(LS.set,SET);}

function snapshotGame(){
  const ext={};
  fire('save',ext);                                                 /* Module legen ihren Teil unter eigenem Schlüssel ab */
  return {v:2,gen:GEN_VERSION,mode:G.mode,ext,ts:Date.now(),seed:worldSeed,edits:editsToFlat(),dayT:G.dayT,
    wave:G.waveState==='combat'?G.wave-1:G.wave,                    /* laufende Welle beginnt nach dem Laden neu */
    score:G.score,kills:G.kills,maxCombo:G.maxCombo,stats:Object.assign({},G.stats),
    player:{x:P.x,y:P.y,z:P.z,yaw,pitch,hp:P.hp,armor:P.armor},
    inv:{weapons:Object.values(inv.weapons).map(w=>Object.assign({},w)),cur:inv.cur,throw:Object.assign({},inv.throw),thr:inv.thr,mats:Object.assign({},inv.mats)},
    pr:{lvl:PR.lvl,xp:PR.xp,pts:PR.pts,perks:Object.assign({},PR.perks),shards:PR.shards,med:PR.med,cell:PR.cell}};
}
function validSave(d){
  const num=Number.isFinite,obj=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
  return obj(d)&&(d.v===1||d.v===2)&&num(d.seed)&&num(d.ts)&&num(d.wave)&&num(d.score)&&Array.isArray(d.edits)&&d.edits.length<=4e6&&
    obj(d.player)&&obj(d.inv)&&Array.isArray(d.inv.weapons)&&d.inv.weapons.length<=16;
}
function saveGame(slot,quiet){
  if(!SAVE_IDS.includes(slot))return false;
  if(NET.mode==='client'){if(!quiet)toast('Nur der Host kann die Welt speichern');return false;}
  if(rule('saves')==='suspend'){
    if(slot!=='auto'&&slot!=='run'){if(!quiet)toast('In diesem Modus gibt es nur «Unterbrechen»');return false;}
    slot='run';
  }else if(slot==='run')return false;
  if(G.over||P.dead){if(!quiet)toast('Jetzt kann nicht gespeichert werden');return false;}
  const ok=lsSet(LS.save+slot,snapshotGame());
  if(!ok)toast('Speichern fehlgeschlagen (Speicher voll?)');
  else toast(quiet?'Automatisch gespeichert':'Spielstand gespeichert');
  return ok;
}
function readSave(slot){const d=lsGet(LS.save+slot);return validSave(d)?d:null;}
function deleteSave(slot){
  try{localStorage.removeItem(LS.save+slot);}catch(e){console.warn('Löschen fehlgeschlagen:',e.message);}
}
/* Spielstand auf einen frisch erzeugten Lauf (newRun mit gleichem Seed) anwenden */
function restoreGame(d){
  /* Stände aus Version 2.0 (v:1) stammen aus einer anderen Weltgenerierung: Fortschritt und Ausrüstung bleiben,
     die Welt entsteht neu und der Spieler beginnt am Startpunkt */
  const old=d.v===1||(d.gen|0)!==GEN_VERSION;
  if(old&&d.v!==1)toast('Spielstand aus einer älteren Version: die Welt wurde neu erzeugt');
  if(!old)applyEditList(d.edits);
  restoreProgress(d.pr);
  G.dayT=clamp(+d.dayT||0,0,1);G.wave=clamp(d.wave|0,0,9999);
  G.score=Math.max(0,d.score|0);G.kills=Math.max(0,d.kills|0);G.maxCombo=Math.max(0,d.maxCombo|0);
  if(d.stats)for(const k in G.stats)if(Number.isFinite(d.stats[k]))G.stats[k]=d.stats[k];
  const p=d.player;
  if(!old&&Number.isFinite(p.x+p.y+p.z)){
    P.x=clamp(p.x,1,WX-1);P.z=clamp(p.z,1,WZ-1);P.y=clamp(p.y,1,WY+10);
    if(overlaps(P.x,P.y,P.z,P.hw,P.hh))P.y=surfaceFeet(Math.floor(P.x),Math.floor(P.z));
  }
  yaw=+p.yaw||0;pitch=clamp(+p.pitch||0,-1.55,1.55);
  P.hp=clamp(+p.hp||100,1,maxHp());P.armor=clamp(+p.armor||0,0,maxArmor());
  inv.weapons={};
  for(const w of d.inv.weapons){
    if(!w||!has(WEAPONS,w.id))continue;
    const n=newWeapon(w.id,w.rar,w.affix,w.lvl),s=wstat(n);
    n.mag=clamp(w.mag|0,0,s.mag);
    n.res=s.resMax===Infinity?0:clamp(w.res|0,0,s.resMax);
    inv.weapons[w.id]=n;
  }
  if(!inv.weapons.pick)inv.weapons.pick=newWeapon('pick',0);
  if(!inv.weapons.pistol)inv.weapons.pistol=newWeapon('pistol',0);
  inv.cur=has(inv.weapons,d.inv.cur)?d.inv.cur:'pistol';
  const th=d.inv.throw||{frag:d.inv.grenades};
  for(const k of THROW_ORDER)inv.throw[k]=clamp(th[k]|0,0,throwMax(k));
  inv.thr=has(THROW,d.inv.thr)?d.inv.thr:'frag';
  const mats=d.inv.mats||{};
  for(const b of BUILD_LIST)inv.mats[b]=clamp(mats[b]|0,0,999);
  fire('restore',d.ext&&typeof d.ext==='object'&&!Array.isArray(d.ext)?d.ext:{},old);
}
function exportSave(slot){
  const d=readSave(slot);
  if(!d){toast('Kein Spielstand in diesem Platz');return;}
  fire('export',d);
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(d)],{type:'application/json'}));
  a.download='voxel-strike-'+slot+'.json';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}
function importSave(file,slot,cb){
  if(!file||file.size>12e6){cb(false);return;}
  const r=new FileReader();
  r.onerror=()=>cb(false);
  r.onload=()=>{
    let ok=false;
    try{
      const d=JSON.parse(String(r.result));
      ok=validSave(d);
      if(ok){fire('import',d);ok=lsSet(LS.save+slot,d);}
    }catch(e){ok=false;}
    cb(ok);
  };
  r.readAsText(file);
}
/* Einträge werden beim Lesen bereinigt – der Speicher könnte von Hand verändert sein */
function getHighscores(){
  const l=lsGet(LS.hs);
  if(!Array.isArray(l))return [];
  return l.filter(e=>e&&typeof e==='object'&&Number.isFinite(e.score)).slice(0,10*MODE_ORDER.length)
    .map(e=>({name:cleanName(e.name),score:e.score,wave:e.wave|0,kills:e.kills|0,combo:e.combo|0,mode:e.mode==='Koop'?'Koop':'Solo',
      gm:has(MODES,e.gm)?e.gm:'waves',ts:+e.ts||0}));
}
/* Rückgabe: Platz in den Top 10 (1-basiert) oder 0 */
function addHighscore(){
  const entry={name:cleanName(SET.name),score:G.score,wave:G.wave,kills:G.kills,combo:G.maxCombo,mode:NET.mode==='solo'?'Solo':'Koop',gm:G.mode,ts:Date.now()};
  const all=getHighscores().concat([entry]).sort((a,b)=>b.score-a.score),keep=[];
  for(const m of MODE_ORDER)keep.push(...all.filter(e=>e.gm===m).slice(0,10));     /* Top 10 je Modus */
  lsSet(LS.hs,keep);
  return keep.filter(e=>e.gm===G.mode).indexOf(entry)+1;
}
