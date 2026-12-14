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
    if(typeof isTouchDevice==='function'&&isTouchDevice()){SET.scale=.9;SET.drs=true;SET.dist=150;SET.bloom=false;}
    return;
  }
  const num=(k,a,b)=>{if(Number.isFinite(s[k]))SET[k]=clamp(s[k],a,b);};
  num('sens',.2,3);num('touchSens',.3,6);num('fov',60,110);num('vol',0,1);num('mus',0,1);num('dist',80,320);num('scale',.5,1);
  for(const k of ['bloom','drs','bob','steady','autosave','adsToggle','leftFire','vibrate','adsFire','aimAssist'])if(typeof s[k]==='boolean')SET[k]=s[k];
  if(s.touchMode==='auto'||s.touchMode==='on'||s.touchMode==='off')SET.touchMode=s.touchMode;
  if(s.gyro==='off'||s.gyro==='ads'||s.gyro==='on')SET.gyro=s.gyro;
  if(s.fpsCap===0||s.fpsCap===30||s.fpsCap===60||s.fpsCap===120)SET.fpsCap=s.fpsCap;
  if(typeof s.name==='string')SET.name=cleanName(s.name);
}
function saveSettings(){lsSet(LS.set,SET);}

function snapshotGame(){
  const ext={};
  fire('save',ext);                                                 /* Module legen ihren Teil unter eigenem Schlüssel ab */
  const shrines=[];
  for(const [i,until] of shrineCd)if(until>time)shrines.push([i,until-time]);
  return {v:2,gen:GEN_VERSION,size:WX,wideVaults,mode:G.mode,ext,ts:Date.now(),seed:worldSeed,edits:editsToFlat(),dayT:G.dayT,
    wave:G.waveState==='combat'?G.wave-1:G.wave,                    /* laufende Welle beginnt nach dem Laden neu */
    score:G.score,kills:G.kills,maxCombo:G.maxCombo,stats:Object.assign({},G.stats),shrines,
    player:{x:P.x,y:P.y,z:P.z,yaw,pitch,hp:P.hp,armor:P.armor,flashlight:P.flashlight,dash:Math.max(0,P.dashCd)},
    inv:{weapons:Object.values(inv.weapons).map(w=>Object.assign({},w)),cur:inv.cur,last:inv.last,throw:Object.assign({},inv.throw),thr:inv.thr,mats:Object.assign({},inv.mats)},
    pr:{lvl:PR.lvl,xp:PR.xp,pts:PR.pts,perks:Object.assign({},PR.perks),shards:PR.shards,med:PR.med,cell:PR.cell,
      buffs:Object.fromEntries(Object.entries(PR.buffs).filter(([k,t])=>has(BUFFS,k)&&t>0))}};
}
const saveNumber=(v,fallback=0)=>Number.isFinite(v)?v:fallback;
const saveCount=(v,max=Number.MAX_SAFE_INTEGER)=>clamp(Math.floor(saveNumber(v)),0,max);
function validSave(d){
  const num=Number.isFinite,obj=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
  if(!obj(d)||(d.v!==1&&d.v!==2)||!Number.isInteger(d.seed)||d.seed<0||d.seed>0xffffffff||
    !num(d.ts)||d.ts<0||d.ts>8.64e15||!num(d.wave)||!num(d.score))return false;
  if(d.mode!==undefined&&(!has(MODES,d.mode)||MODES[d.mode].saves==='none'))return false;
  if(!obj(d.player)||!num(d.player.hp)||!obj(d.inv)||!Array.isArray(d.inv.weapons)||d.inv.weapons.length>WEAPON_ORDER.length||
    !d.inv.weapons.some(w=>obj(w)&&has(WEAPONS,w.id)))return false;
  const size=worldSize(d.mode,d.size);
  if(d.size!==undefined&&d.size!==size)return false;
  const l=d.edits;
  if(!Array.isArray(l)||l.length>4e6||l.length%2)return false;
  /* In alten Welten werden Änderungen ohnehin verworfen. Ihre Blöcke können andere Nummern tragen. */
  if(d.v===2&&d.gen===GEN_VERSION)for(let k=0;k<l.length;k+=2){
    if(!Number.isInteger(l[k])||l[k]<0||l[k]>=size*size*worldHeight(size)||!validBlock(l[k+1]))return false;
  }
  return true;
}
/* Einmaliges Fortsetzen teilt sich einen Platz mit dem Tageslauf. Nur die eigene Runde
   darf ihn automatisch ersetzen oder beim Tod löschen. Alte Stände haben noch keine ID. */
let suspendNotice='';
function ownSuspend(d){return !!PF.rid&&d?.ext?.prof?.id===PF.rid;}
function consumeSuspend(d){
  const stored=readSave('run');
  if(stored&&stored.ts===d.ts&&stored.seed===d.seed&&stored.ext?.prof?.id===d.ext?.prof?.id)deleteSave('run');
}
function saveGame(slot,quiet){
  if(!SAVE_IDS.includes(slot)||rule('saves')==='none')return false;
  if(NET.mode==='client'){if(!quiet)toast('Nur der Host kann die Welt speichern');return false;}
  if(rule('saves')==='suspend'){
    if(slot!=='auto'&&slot!=='run'){if(!quiet)toast('In diesem Modus gibt es nur «Unterbrechen»');return false;}
    if(slot==='auto'){
      const last=readSave('run');
      if(last&&!ownSuspend(last)){
        if(suspendNotice!==PF.rid){
          suspendNotice=PF.rid;
          toast('Autospeichern pausiert · «'+saveSummary(last)+'» ist noch unterbrochen');
        }
        return false;
      }
    }
    slot='run';
  }else if(slot==='run')return false;
  if(G.over||P.dead){if(!quiet)toast('Jetzt kann nicht gespeichert werden');return false;}
  const d=snapshotGame();
  if(!validSave(d)){toast('Speichern fehlgeschlagen · der bisherige Stand bleibt erhalten');return false;}
  const ok=lsSet(LS.save+slot,d);
  if(!ok)toast('Speichern fehlgeschlagen (Speicher voll?)');
  else toast(quiet?'Automatisch gespeichert':'Spielstand gespeichert');
  return ok;
}
function readSave(slot){if(!SAVE_IDS.includes(slot))return null;const d=lsGet(LS.save+slot);return validSave(d)?d:null;}
function deleteSave(slot){
  if(!SAVE_IDS.includes(slot))return;
  try{localStorage.removeItem(LS.save+slot);}catch(e){console.warn('Löschen fehlgeschlagen:',e.message);}
}
/* Spielstand auf einen frisch erzeugten Lauf (newRun mit gleichem Seed) anwenden */
function restoreGame(d){
  if(!validSave(d))return;
  /* Stände aus Version 2.0 (v:1) stammen aus einer anderen Weltgenerierung: Fortschritt und Ausrüstung bleiben,
     die Welt entsteht neu und der Spieler beginnt am Startpunkt */
  const old=d.v===1||d.gen!==GEN_VERSION;
  if(old&&d.v!==1)toast('Spielstand aus einer älteren Version: die Welt wurde neu erzeugt');
  if(!old)applyEditList(d.edits);
  if(!old&&Array.isArray(d.shrines))for(const a of d.shrines){
    if(!Array.isArray(a)||!Number.isInteger(a[0])||blocks[a[0]]!==B.SHRINE)continue;
    const t=clamp(saveNumber(a[1]),0,SHRINE_CD);
    if(t>0)shrineCd.set(a[0],time+t);
  }
  restoreProgress(d.pr);
  G.dayT=clamp(saveNumber(d.dayT,G.dayT),0,1);G.wave=saveCount(d.wave,9999);
  G.score=saveCount(d.score);G.kills=saveCount(d.kills);G.maxCombo=saveCount(d.maxCombo);
  if(d.stats)for(const k in G.stats)G.stats[k]=clamp(saveNumber(d.stats[k]),0,Number.MAX_SAFE_INTEGER);
  const p=d.player;
  if(!old&&[p.x,p.y,p.z].every(Number.isFinite)){
    P.x=clamp(p.x,1,WX-1);P.z=clamp(p.z,1,WZ-1);P.y=clamp(p.y,1,WY+10);
    while(overlaps(P.x,P.y,P.z,P.hw,P.hh))P.y=Math.floor(P.y)+1;
  }
  P.px=P.x;P.py=P.y;P.pz=P.z;P.peye=P.eye;P.flashlight=p.flashlight===true;
  yaw=saveNumber(p.yaw);pitch=clamp(saveNumber(p.pitch),-1.55,1.55);
  /* Die Expedition benötigt die Ausrüstung schon beim Laden ihrer Spezialmunition.
     Die Mengen erst nach den Hooks begrenzen. Relikte, Drohne und Tagesregeln ändern die Kapazitäten. */
  inv.weapons={};
  for(const w of d.inv.weapons){
    if(!w||!has(WEAPONS,w.id))continue;
    const n=newWeapon(w.id,saveCount(w.rar,3),w.affix,saveCount(w.lvl,UPGRADE_COST.length));
    n.mag=saveCount(w.mag);n.res=saveCount(w.res);
    inv.weapons[w.id]=n;
  }
  if(!inv.weapons.pick)inv.weapons.pick=newWeapon('pick',0);
  if(!inv.weapons.pistol)inv.weapons.pistol=newWeapon('pistol',0);
  inv.cur=has(inv.weapons,d.inv.cur)?d.inv.cur:'pistol';
  inv.last=has(inv.weapons,d.inv.last)?d.inv.last:(inv.cur==='pick'?'pistol':'pick');
  const th=d.inv.throw||{frag:d.inv.grenades};
  for(const k of THROW_ORDER)inv.throw[k]=saveCount(th[k]);
  inv.thr=has(THROW,d.inv.thr)?d.inv.thr:'frag';
  const mats=d.inv.mats||{};
  for(const b of BUILD_LIST)inv.mats[b]=saveCount(mats[b],999);
  fire('restore',d.ext&&typeof d.ext==='object'&&!Array.isArray(d.ext)?d.ext:{},old);
  P.dashCd=clamp(saveNumber(p.dash),0,dashCdMax());
  P.hp=clamp(p.hp,1,maxHp());P.armor=clamp(saveNumber(p.armor,P.armor),0,maxArmor());
  for(const w of Object.values(inv.weapons)){
    const s=wstat(w);
    w.mag=Math.min(w.mag,s.mag);w.res=s.resMax===Infinity?0:Math.min(w.res,s.resMax);
  }
  for(const k of THROW_ORDER)inv.throw[k]=saveCount(saveNumber(th[k],inv.throw[k]),throwMax(k));
  /* Mit dem Startpaket «Vorrat» kann der Sanitäter vier Medikits mitbringen. */
  PR.med=Math.min(PR.med,Math.max(medMax(),PR.cls==='medic'?MAX_MED+1:0));
  PR.cell=Math.min(PR.cell,cellMax());
}
function exportSave(slot){
  const d=readSave(slot);
  if(!d){toast('Kein Spielstand in diesem Platz');return;}
  fire('export',d);
  downloadJson('voxel-strike-'+slot+'.json',JSON.stringify(d));
}
function downloadJson(name,json){
  try{
    if(typeof window.AndroidLan?.saveJson==='function'){
      window.AndroidLan.saveJson(name,json);
      return;
    }
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([json],{type:'application/json'}));
    a.download=name;
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),3000);
  }catch(e){toast('Export fehlgeschlagen');}
}
function importSave(file,slot,cb){
  if(!SAVE_IDS.includes(slot)||slot==='run'||!file||!Number.isFinite(file.size)||file.size<=0||file.size>12e6){cb(false);return;}
  const r=new FileReader();
  r.onerror=r.onabort=()=>cb(false);
  r.onload=()=>{
    let ok=false,valid=false;
    try{
      const d=JSON.parse(String(r.result));
      if(validSave(d)&&MODES[d.mode]?.saves!=='suspend'&&!d.ext?.daily){
        /* Erst den Platz sichern. Bei vollem Speicher muss auch das aktuelle Profil erhalten bleiben. */
        const {profile,cosmetics,...stand}=d;
        valid=true;ok=lsSet(LS.save+slot,stand);
        if(ok)fire('import',d);
      }
    }catch(e){if(ok)toast('Das Profil konnte nicht übernommen werden');}
    cb(ok,valid&&!ok?'Speicherplatz reicht nicht aus · alter Stand behalten':null);
  };
  try{r.readAsText(file);}catch(e){cb(false);}
}
/* Einträge werden beim Lesen bereinigt – der Speicher könnte von Hand verändert sein */
function getHighscores(){
  const l=lsGet(LS.hs);
  if(!Array.isArray(l))return [];
  return l.filter(e=>e&&typeof e==='object'&&Number.isFinite(e.score)).slice(0,10*MODE_ORDER.length)
    .map(e=>({name:cleanName(e.name),score:saveCount(e.score),wave:saveCount(e.wave),kills:saveCount(e.kills),combo:saveCount(e.combo),mode:e.mode==='Koop'?'Koop':'Solo',
      gm:MODE_ORDER.includes(e.gm)?e.gm:'waves',ts:saveCount(e.ts,8.64e15)}));
}
/* Rückgabe: Platz in den Top 10 (1-basiert) oder 0 */
function addHighscore(){
  const entry={name:cleanName(SET.name),score:G.score,wave:G.wave,kills:G.kills,combo:G.maxCombo,mode:NET.mode==='solo'?'Solo':'Koop',gm:G.mode,ts:Date.now()};
  const all=getHighscores().concat([entry]).sort((a,b)=>b.score-a.score),keep=[];
  for(const m of MODE_ORDER)keep.push(...all.filter(e=>e.gm===m).slice(0,10));     /* Top 10 je Modus */
  if(!lsSet(LS.hs,keep)){toast('Bestenliste konnte nicht gespeichert werden');return 0;}
  return keep.filter(e=>e.gm===G.mode).indexOf(entry)+1;
}
