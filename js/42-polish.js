'use strict';
/* ============================================================
   VOXEL STRIKE – Paket C: Einstieg, 3D-Zielmarker, MVP-Loop,
   Kosmetische Waffen-Skins & Helme + Schnell-Chat-Rad
   (Rein kosmetisch / UX – 0 Einfluss auf Gameplay-Werte)
   ============================================================ */

/* ---------- 1. Kosmetik: Waffen-Skins & Spieler-Helme ---------- */
const LS_COS='voxelstrike.cosmetics',LS_TIPS='voxelstrike.tips';
const WEAPON_SKINS=[
  {id:'std',     name:'Standard',      desc:'Werkseitiges Metall & Holz',       need:null,
    col:null,sw:'#5a6270'},
  {id:'arctic',  name:'Arktis-Weiss',  desc:'Ab 15 Kills oder 1 Welle',         need:s=>s.kills>=15||s.waves>=1,
    col:{m:[.88,.93,.98],d:[.34,.42,.52],w:[.74,.82,.90],a:[.38,.86,1]},sw:'#d8ecff'},
  {id:'crimson', name:'Blutrot',       desc:'Ab 40 Kills oder 1 PvP-Sieg',      need:s=>s.kills>=40||s.wins>=1,
    col:{m:[.62,.14,.16],d:[.18,.07,.09],w:[.38,.12,.12],a:[1,.36,.24]},sw:'#d9383a'},
  {id:'cyber',   name:'Neon-Cyan',     desc:'Ab 15 Kopftreffern',               need:s=>s.heads>=15,
    col:{m:[.14,.20,.28],d:[.07,.10,.16],w:[.12,.26,.34],a:[.18,.95,1]},sw:'#2ef2ff'},
  {id:'obsidian',name:'Obsidian-Glut', desc:'Ab 80 Kills oder Welle 5',         need:s=>s.kills>=80||s.waves>=5,
    col:{m:[.15,.13,.18],d:[.07,.06,.09],w:[.24,.14,.12],a:[1,.48,.12]},sw:'#ff7a24'},
  {id:'aurora', name:'Polarlicht', desc:'Eine Echo-Route abschliessen', need:s=>s.routes>=1,
    col:{m:[.16,.46,.53],d:[.16,.10,.34],w:[.55,.31,.92],a:[.31,1,.81]},sw:'linear-gradient(135deg,#55ffcb,#9556fc)'},
  {id:'gold',    name:'Meister-Gold',  desc:'Ab 30 Kopftreffern oder 3 Siegen', need:s=>s.heads>=30||s.wins>=3,
    col:{m:[.94,.76,.22],d:[.36,.26,.08],w:[.62,.44,.14],a:[1,.92,.48]},sw:'#ffd23f'}
];
/* Einträge im Bestiarium sind pro Profil lokal, auch im LAN. Ein Brutknoten ist ein Gebäude. */
const BOOK_TYPES=ENEMY_TYPES.filter(k=>k!=='nest');
const BOOK_MASK=(1<<(VARIANTS.length-1))-1;
const HELM_STYLES=[
  {id:'std',  name:'Standard-Helm',     desc:'Klassischer Voxel-Helm',        need:null,sw:'#6c7a89'},
  {id:'visor',name:'Cyan-Taktikvisier', desc:'Ab 10 Kills',                   need:s=>s.kills>=10,sw:'#38e8ff'},
  {id:'crest',name:'Kommandanten-Kamm', desc:'Ab 25 Kills',                   need:s=>s.kills>=25,sw:'#ff9e2c'},
  {id:'horns',name:'Jäger-Hörner',      desc:'Ab 20 Kopftreffern',            need:s=>s.heads>=20,sw:'#c77dff'},
  {id:'crown',name:'Champion-Krone',    desc:'Ab 1 PvP-Sieg oder Welle 8',    need:s=>s.wins>=1||s.waves>=8,sw:'#ffd23f'},
  {id:'grove',name:'Waldkrone',desc:'Alle sechs Biom-Varianten besiegen',need:s=>s.variants===BOOK_MASK,sw:'linear-gradient(135deg,#fbbb34,#f45b22 60%,#44221c)'}
];
const COS={wskin:'std',helm:'std',book:{},stats:{kills:0,heads:0,wins:0,waves:0,routes:0,variants:0},remoteHelm:new Map(),justUnlocked:[]};

function cosClean(d){
  if(!d||typeof d!=='object'||!d.stats||typeof d.stats!=='object'||Array.isArray(d.stats))return null;
  const stats={};
  for(const k of Object.keys(COS.stats))stats[k]=saveCount(d.stats[k],1e9);
  if(!Number.isInteger(d.stats.variants)||stats.variants>BOOK_MASK)stats.variants=0;
  const book={};
  for(const id of BOOK_TYPES){
    const n=saveCount(d.book?.[id],1e9);
    if(n)book[id]=n;
  }
  const allowed=(item,id)=>item.id===id&&(!item.need||item.need(stats));
  const wskin=WEAPON_SKINS.some(s=>allowed(s,d.wskin))?d.wskin:'std';
  const helm=HELM_STYLES.some(h=>allowed(h,d.helm))?d.helm:'std';
  return {wskin,helm,stats,book};
}
const cosData=()=>({wskin:COS.wskin,helm:COS.helm,stats:{...COS.stats},book:{...COS.book}});
function cosLoad(){
  const data=cosClean(lsGet(LS_COS));
  if(data)Object.assign(COS,data);
}
function cosSave(){return lsSet(LS_COS,cosData());}
function cosSkinOpen(s){return !s.need||s.need(COS.stats);}
function cosHelmOpen(h){return !h.need||h.need(COS.stats);}
function cosBump(key,add,hit){
  const prevSkins=WEAPON_SKINS.filter(cosSkinOpen).map(s=>s.id);
  const prevHelms=HELM_STYLES.filter(cosHelmOpen).map(h=>h.id);
  if(key==='waves')COS.stats.waves=Math.max(COS.stats.waves,add|0);
  else COS.stats[key]=(COS.stats[key]|0)+(add||1);
  if(hit?.h)COS.stats.heads++;
  if(hit&&BOOK_TYPES.includes(hit.ty)){
    COS.book[hit.ty]=(COS.book[hit.ty]||0)+1;
    const v=hit.v|0;
    if(v>0&&v<VARIANTS.length)COS.stats.variants|=1<<(v-1);
  }
  for(const s of WEAPON_SKINS)if(!prevSkins.includes(s.id)&&cosSkinOpen(s)){
    COS.justUnlocked.push('Waffen-Skin: '+s.name);
    toast('Neuer Waffen-Skin freigeschaltet: '+s.name);
  }
  for(const h of HELM_STYLES)if(!prevHelms.includes(h.id)&&cosHelmOpen(h)){
    COS.justUnlocked.push('Spieler-Helm: '+h.name);
    toast('Neuer Helm freigeschaltet: '+h.name);
  }
  cosSave();
}

/* Waffen-Skin auf Viewmodel anwenden (rein optisch!) */
addMod('gunColor',(c,key,wid)=>{
  if(!wid||COS.wskin==='std')return c;
  const sk=WEAPON_SKINS.find(s=>s.id===COS.wskin);
  if(!sk||!sk.col)return c;
  if(key==='g')return c;
  if(key==='a')return sk.col.a||c;
  return sk.col[key]||sk.col.m||c;
});
/* Spieler-Helm für Mitspieler im 3D-Renderer zeichnen */
on('drawRemoteExtra',(p,col,h)=>{
  const hid=p.bot?(p.id%2?'visor':'crest'):(COS.remoteHelm.get(p.id)||'std');
  drawHelmet(hid,h);
});
function drawHelmet(hid,h){
  const yTop=.75*h+1.20;
  if(hid==='visor'){
    mBox(0,.75*h+1.00,.255,.40,.11,.05,[.20,.92,1],0,1);
    mBox(0,yTop,0,.54,.10,.54,[.20,.24,.30]);
  }else if(hid==='crest'){
    mBox(0,yTop+.10,0,.10,.22,.56,[1,.64,.16],0,.8);
    mBox(0,.75*h+1.00,.255,.36,.08,.04,[1,.82,.3],0,1);
  }else if(hid==='horns'){
    mBox(-.24,yTop+.10,.02,.10,.26,.10,[.78,.42,1],-.2,.9);
    mBox(.24,yTop+.10,.02,.10,.26,.10,[.78,.42,1],.2,.9);
  }else if(hid==='grove'){
    mBox(0,yTop-.04,0,.55,.11,.53,[.43,.18,.09]);
    for(const s of [-1,1]){
      mSeg(.20*s,yTop,.03,.32*s,yTop+.17,-.11,.06,[.36,.13,.07]);
      mSeg(.27*s,yTop+.11,-.06,.22*s,yTop+.23,-.08,.045,[.98,.43,.09]);
      mBoxY(.31*s,yTop+.17,-.09,.13,.18,.06,[.94,.24,.04],s*1.14,-s*.56,.55);
      mBoxY(.20*s,yTop+.13,.08,.11,.22,.05,[1,.64,.08],s*1.2,-s*.28,.8);
    }
    mBox(0,yTop-.03,.28,.10,.13,.04,[.34,1,.79],0,1);
  }else if(hid==='crown'){
    mBox(0,yTop+.05,0,.52,.10,.52,[1,.82,.22],0,.7);
    mBox(-.20,yTop+.14,.20,.08,.12,.08,[1,.92,.45],0,1);
    mBox(.20,yTop+.14,.20,.08,.12,.08,[1,.92,.45],0,1);
    mBox(0,yTop+.16,.20,.09,.15,.09,[.3,.95,1],0,1);
  }
}
/* Helm im LAN teilen */
REQ.cos=(d,from)=>{
  if(!d||typeof d!=='object')return;
  const h=String(d.h||'std');
  if(!HELM_STYLES.some(x=>x.id===h))return;
  COS.remoteHelm.set(from,h);
  emitEv('cos',{id:from,h});
};
EV.cos=d=>{
  if(!d||typeof d!=='object')return;
  const id=d.id|0,h=String(d.h||'std');
  if(id>0&&HELM_STYLES.some(x=>x.id===h))COS.remoteHelm.set(id,h);
};
on('start',()=>{
  COS.justUnlocked=[];
  if(NET.mode!=='solo')request('cos',{h:COS.helm});
});
on('playerJoin',to=>{
  if(NET.mode!=='host')return;
  // Nur der neue Gast braucht die Auswahl der bereits verbundenen Spieler.
  for(const id of NET.players.keys()){
    if(id!==to&&COS.remoteHelm.has(id))netSend({t:'e',to,k:'cos',d:{id,h:COS.remoteHelm.get(id)}});
  }
  if(!NET.headless)netSend({t:'e',to,k:'cos',d:{id:NET.id,h:COS.helm}});
});
on('playerLeave',id=>COS.remoteHelm.delete(id));
on('rejoin',()=>{COS.remoteHelm.clear();request('cos',{h:COS.helm});});
on('myKill',d=>cosBump('kills',1,d));
on('pvpMyKill',d=>cosBump('kills',1,{h:d?.h}));
on('waveClear',n=>{cosBump('waves',n);});
on('vsMatchEnd',info=>{if(info&&info.win)cosBump('wins',1);});

/* ---------- 2. Kontext-Onboarding (smarte Einstiegs-Tipps) ---------- */
const TIPS={skip:new Set(),shown:0,done:{},off:false,cur:null,t:0,moveDist:0,lastX:0,lastZ:0,el:null};
const TIP_STEPS=[
  {id:'move',   text:()=>isTouchActive()?(mobStickRight()?'Rechter Stick zum Laufen · Links zum Umsehen':'Linker Stick zum Laufen · Rechts zum Umsehen'):'WASD zum Laufen · Maus oder Pfeiltasten zum Umsehen',
    when:()=>state==='playing'&&!P.dead, check:()=>TIPS.moveDist>5},
  {id:'ads',    text:()=>isTouchActive()?'Tippe auf ZIEL für die Visieransicht':'Rechtsklick (oder L) für Visier & weniger Streuung',
    when:()=>state==='playing'&&!P.dead&&inv.cur!=='pick', check:()=>W.zoom>.5},
  {id:'dash',   text:()=>isTouchActive()?'Tippe auf DASH für einen Ausweich-Sprung':'Q drücken für kurzen Ausweich-Dash (kurz unverwundbar)',
    when:()=>state==='playing'&&!P.dead&&G.stats.time>6, check:()=>P.dashT>0},
  {id:'grapple',text:()=>isTouchActive()?'Halte HAKEN um dich an Wände zu ziehen':'F halten um dich mit dem Greifhaken hochzuziehen',
    when:()=>state==='playing'&&!P.dead&&G.stats.time>14, check:()=>P.grapple.on},
  {id:'atlas',  text:()=>isTouchActive()?'Tippe auf die Minikarte für die Echo-Route':'M öffnet die Feldkarte mit der Echo-Route',
    when:()=>state==='playing'&&echoActive()&&G.stats.time>12&&!P.dead,check:()=>!!ATLAS.pin},
  {id:'build',  text:()=>isTouchActive()?'Tippe auf Bau für den Baumodus':'B für Baumodus · R wechselt zwischen Block, Wand, Boden, Treppe',
    when:()=>state==='playing'&&!P.dead&&!isVs()&&G.stats.time>20, check:()=>build.on},
  {id:'comm',   text:()=>isTouchActive()?'Tippe auf FUNK für schnelle Team-Rufe':'Taste U öffnet das Schnell-Funk-Rad (Hilfe / Hierher / Achtung)',
    when:()=>state==='playing'&&!P.dead&&NET.mode!=='solo'&&G.stats.time>10, check:()=>QCOMM.used}
];
function tipsLoad(){
  try{
    const d=JSON.parse(localStorage.getItem(LS_TIPS)||'null');
    if(d&&typeof d==='object'){TIPS.done=d.done||{};TIPS.off=!!d.off;}
  }catch(e){}
}
function tipsSave(){
  try{localStorage.setItem(LS_TIPS,JSON.stringify({done:TIPS.done,off:TIPS.off}));}catch(e){}
}
function tipsReset(){TIPS.skip.clear();TIPS.done={};TIPS.off=false;TIPS.cur=null;tipsSave();toast('Einstiegs-Tipps zurückgesetzt');}
function updateTips(dt){
  if(!TIPS.el)return;
  if(TIPS.off||state!=='playing'||NET.headless||UI.banner.classList.contains('show')||!UI.bossBar.classList.contains('hidden')||(typeof VS!=='undefined'&&VS.cdT>0)){
    TIPS.el.classList.remove('show');return;
  }
  if(TIPS.lastX||TIPS.lastZ)TIPS.moveDist+=Math.hypot(P.x-TIPS.lastX,P.z-TIPS.lastZ);
  TIPS.lastX=P.x;TIPS.lastZ=P.z;
  for(const s of TIP_STEPS){
    if(!TIPS.done[s.id]&&s.check()){
      TIPS.done[s.id]=1;tipsSave();
      if(TIPS.cur===s.id){TIPS.cur=null;TIPS.t=1.2;}
    }
  }
  if(ATLAS.pin&&isTouchActive()){TIPS.el.classList.remove('show');return;}
  if(TIPS.t>0){TIPS.t-=dt;TIPS.el.classList.remove('show');return;}
  let next=null;
  for(const s of TIP_STEPS){if(!TIPS.done[s.id]&&!TIPS.skip.has(s.id)&&s.when()){next=s;break;}}
  if(!next){TIPS.el.classList.remove('show');return;}
  if(TIPS.cur===next.id&&performance.now()-TIPS.shown>7000){
    TIPS.skip.add(next.id);TIPS.cur=null;TIPS.t=3;TIPS.el.classList.remove('show');return;
  }
  if(TIPS.cur!==next.id){
    TIPS.shown=performance.now();
    TIPS.cur=next.id;
  }
  setTxt(TIPS.el.firstElementChild,next.text());
  TIPS.el.classList.add('show');
}

/* ---------- 3. 3D-Zielmarker (Screen-Space Waypoints) ---------- */
const WP_POOL=[];
const QCOMM_PINGS=[];
function projectMarker(x,y,z){
  const m=lastMVP;
  if(!m)return null;
  const cx=m[0]*x+m[4]*y+m[8]*z+m[12];
  const cy=m[1]*x+m[5]*y+m[9]*z+m[13];
  const cw=m[3]*x+m[7]*y+m[11]*z+m[15];
  const W=innerWidth,H=innerHeight,padX=Math.min(94,W*.22),padTop=Math.min(86,H*.24),padBot=Math.min(115,H*.27);
  let sx,sy,off=false;
  if(cw<.05){
    /* Hinter der Kamera: an den passenden Rand spiegeln */
    const inv=1/Math.max(.05,-cw);
    sx=(.5*(cx*inv)+.5)*W;
    sy=(.5-.5*cy*inv)*H;
    if(Math.abs(sx-W/2)<W*.45)sy=H-padBot;
    off=true;
  }else{
    sx=(cx/cw*.5+.5)*W;
    sy=(1-(cy/cw*.5+.5))*H;
    if(sx<padX||sx>W-padX||sy<padTop||sy>H-padBot)off=true;
  }
  sx=clamp(sx,padX,W-padX);sy=clamp(sy,padTop,H-padBot);
  return {x:sx,y:sy,off};
}
function collectWaypoints(){
  const list=[];
  if(state!=='playing'||NET.headless)return list;
  if(G.stats.time<14&&!P.dead&&!isVs()&&!G.daily){
    const kit=loot.find(q=>q.starter);
    const busy=isTouchActive()&&!UI.modeHud.classList.contains('hidden')&&
      (UI.banner.classList.contains('show')||TIPS.el?.classList.contains('show'));
    if(kit&&!busy&&Math.hypot(kit.x-P.x,kit.z-P.z)>1.55)
      list.push({x:kit.x,y:kit.y+1,z:kit.z,lbl:'Ausrüstung',icon:'◆',col:'#b9f23a'});
  }
  /* 1. PvP Hügelkönig Kontrollzone */
  if(typeof isVs==='function'&&isVs()&&typeof VS!=='undefined'&&VS.sub==='koth'&&typeof vsHillPos==='function'){
    const hp=vsHillPos();
    const col=VS.hillOwner===1?'#ff4d45':(VS.hillOwner===2?'#3da4ff':(VS.hillOwner===-1?'#ffd23f':'#ffffff'));
    const lbl=VS.hillOwner===-1?'UMKÄMPFT':'ZONE';
    list.push({x:hp[0],y:hp[1]+2.6,z:hp[2],lbl,icon:'◆',col,prio:1});
  }
  /* 2. Gefallene Teamkameraden (Koop) */
  for(const o of NET.players.values()){
    if(o.fl&FLAG.DOWN){
      list.push({x:o.x,y:o.y+2.2,z:o.z,lbl:'HILFE: '+o.name,icon:'✚',col:'#ff5a4d',prio:2,pulse:true});
    }
  }
  /* 3. Kernverteidigung: Reaktor */
  if(coreOn()){
    const d=Math.hypot(CR.x+.5-P.x,CR.z+.5-P.z),alarm=CR.hp<CR.max*.3;
    if(d>14||alarm){
      list.push({x:CR.x+.5,y:CR.y+3.2,z:CR.z+.5,lbl:'REAKTOR',icon:'⚡',col:alarm?'#ff4a3d':'#4fe3ff',prio:2,pulse:alarm});
    }
  }
  /* 4. Schnell-Funk-Pings (7 Sekunden) */
  for(let i=QCOMM_PINGS.length-1;i>=0;i--){
    const q=QCOMM_PINGS[i];
    if(time>q.until){QCOMM_PINGS.splice(i,1);continue;}
    list.push({x:q.x,y:q.y+2.1,z:q.z,lbl:q.lbl,icon:q.icon,col:q.col,prio:1,pulse:true});
  }
  return list;
}
function updateWaypoints(){
  if(!UI.markers)return;
  const list=collectWaypoints();
  while(WP_POOL.length<list.length){
    const d=el('div','wp3d');
    d.append(el('i','wp-ic'),el('b','wp-lb'),el('span','wp-dm'));
    UI.markers.append(d);
    WP_POOL.push(d);
  }
  for(let i=0;i<WP_POOL.length;i++){
    const d=WP_POOL[i];
    if(i>=list.length){d.style.display='none';continue;}
    const w=list[i],p=projectMarker(w.x,w.y,w.z);
    if(!p){d.style.display='none';continue;}
    const dist=Math.round(Math.hypot(w.x-P.x,w.y-P.y,w.z-P.z));
    d.style.display='';
    d.style.left=p.x.toFixed(0)+'px';
    const clearSight=Math.abs(p.x-innerWidth/2)<86&&Math.abs(p.y-innerHeight/2)<40;
    d.style.top=(clearSight?innerHeight/2-44:p.y).toFixed(0)+'px';
    d.style.setProperty('--wc',w.col);
    d.classList.toggle('off',p.off);
    d.classList.toggle('pulse',!!w.pulse);
    setTxt(d.children[0],w.icon);
    setTxt(d.children[1],w.lbl);
    setTxt(d.children[2],dist+' m');
  }
}

/* ---------- 4. Schnell-Chat-Rad (Quick-Comms für PC & Smartphone) ---------- */
const QCOMM_ITEMS=[
  {k:'help', lbl:'Hilfe!',   icon:'✚', col:'#ff5a4d'},
  {k:'here', lbl:'Hierher!', icon:'→', col:'#4fe3ff'},
  {k:'warn', lbl:'Achtung!', icon:'!', col:'#ffd23f'},
  {k:'thx',  lbl:'Danke!',   icon:'★', col:'#b9f23a'}
];
const QCOMM={open:false,used:false,lastT:-9,el:null,mobBtn:null};

function sendQuickComm(k){
  const it=QCOMM_ITEMS.find(x=>x.k===k);
  if(!it||time-QCOMM.lastT<1.5)return;
  QCOMM.lastT=time;QCOMM.used=true;
  closeQuickComm();
  request('qcomm',{k,x:r2(P.x),y:r2(P.y),z:r2(P.z)});
}
function openQuickComm(){
  if(!QCOMM.el||state!=='playing'||P.dead)return;
  QCOMM.open=true;
  QCOMM.el.classList.add('open');
}
function closeQuickComm(){
  if(!QCOMM.el)return;
  QCOMM.open=false;
  QCOMM.el.classList.remove('open');
}
REQ.qcomm=(d,from)=>{
  if(!d||typeof d!=='object')return;
  const k=String(d.k||'');
  if(!QCOMM_ITEMS.some(x=>x.k===k))return;
  const x=clamp(+d.x||0,0,WX),y=clamp(+d.y||0,0,WY),z=clamp(+d.z||0,0,WZ);
  emitEv('qcomm',{by:from,k,x:r2(x),y:r2(y),z:r2(z)});
};
EV.qcomm=d=>{
  if(!d||typeof d!=='object')return;
  const it=QCOMM_ITEMS.find(x=>x.k===d.k);
  if(!it)return;
  const by=d.by|0;
  /* Im Team-PvP nur an das eigene Team durchlassen */
  if(typeof isVs==='function'&&isVs()&&typeof vsIsTeam==='function'&&vsIsTeam()&&by!==NET.id&&!vsSameTeam(NET.id,by))return;
  const who=by===NET.id?'Du':(NET.names.get(by)||'Spieler');
  QCOMM_PINGS.push({x:+d.x||0,y:+d.y||0,z:+d.z||0,lbl:who+': '+it.lbl,icon:it.icon,col:it.col,until:time+7});
  while(QCOMM_PINGS.length>6)QCOMM_PINGS.shift();
  sfx('ping',.9);
  if(UI.killfeed){
    while(UI.killfeed.childElementCount>5)UI.killfeed.firstElementChild.remove();
    const row=el('div','kf-comm');
    const sender=el('b','',it.icon+' '+who+': ');sender.style.color=it.col;
    row.append(sender,el('span','',it.lbl));
    UI.killfeed.append(row);
    setTimeout(()=>row.remove(),4500);
  }
};
KEYDOWN.KeyU=()=>{
  if(state!=='playing'||P.dead)return;
  if(QCOMM.open)closeQuickComm();else openQuickComm();
};
/* Ziffern 1–4 wählen im offenen Funk-Rad direkt den Ruf */
window.addEventListener('keydown',e=>{
  if(!QCOMM.open)return;
  const idx={'Digit1':0,'Digit2':1,'Digit3':2,'Digit4':3}[e.code];
  if(idx!==undefined){e.preventDefault();e.stopImmediatePropagation();sendQuickComm(QCOMM_ITEMS[idx].k);}
  else if(e.code==='Escape'){e.preventDefault();e.stopImmediatePropagation();closeQuickComm();}
},true);

/* ---------- 5. Post-Match-MVP-Medaillen & XP-Loop auf Game Over ---------- */
function buildPostMatchBadges(){
  const s=G.stats,badges=[];
  const acc=s.shots?Math.round(s.hits/s.shots*100):0;
  if(s.heads>=10||(G.kills>=6&&s.heads/Math.max(1,G.kills)>=.35))badges.push(['✦ Scharfschütze',s.heads+' Kopftreffer']);
  if(s.shots>=20&&acc>=45)badges.push(['◎ Präzision',acc+' % Treffer']);
  if(G.maxCombo>=10)badges.push(['🔥 Unaufhaltsam','Kombo ×'+G.maxCombo]);
  if(s.built>=12)badges.push(['⬡ Baumeister',s.built+' Blöcke']);
  if(s.looted>=15)badges.push(['◆ Plünderer',s.looted+' Beute']);
  if(G.wave>=5)badges.push(['★ Veteran','Welle '+G.wave]);
  if(!badges.length)badges.push(['▶ Kämpfer',G.kills+' Kills']);
  return badges.slice(0,3);
}
function enhanceGameOver(){
  if(!UI.overStats)return;
  const old=document.getElementById('overMvp');
  if(old)old.remove();
  const wrap=el('div','over-mvp');wrap.id='overMvp';
  const row=el('div','mvp-badges');
  for(const [t,sub] of buildPostMatchBadges()){
    const b=el('div','mvp-badge');b.append(el('b','',t),el('span','',sub));
    row.append(b);
  }
  wrap.append(row);
  /* Animierter Rang-/Fortschrittsbalken */
  const xpBox=el('div','mvp-xp');
  const pct=PR.lvl>=MAX_LEVEL?100:Math.round(clamp(PR.xp/xpNeed(PR.lvl)*100,0,100));
  xpBox.append(el('div','mvp-xp-lbl','Stufe '+PR.lvl+' · '+COS.stats.kills+' Gesamt-Kills'),el('div','mvp-xp-bar'));
  const fill=el('i');xpBox.lastElementChild.append(fill);
  wrap.append(xpBox);
  if(COS.justUnlocked.length){
    const unl=el('div','mvp-unlock','NEU FREIGESCHALTET: '+COS.justUnlocked.join(' · '));
    wrap.append(unl);
  }
  UI.overStats.parentNode.insertBefore(wrap,UI.overStats);
  requestAnimationFrame(()=>{fill.style.width=pct+'%';});
}

/* ---------- 6. HUD-Update & UI-Aufbau ---------- */
on('hud',dt=>{
  updateTips(dt);
  updateWaypoints();
});
on('reset',()=>{
  COS.remoteHelm.clear();
  QCOMM_PINGS.length=0;QCOMM.lastT=-9;
  if(QCOMM.mobBtn)QCOMM.mobBtn.classList.toggle('hidden',NET.mode==='solo');
  closeQuickComm();
  TIPS.skip.clear();TIPS.cur=null;TIPS.t=0;TIPS.moveDist=0;TIPS.lastX=0;TIPS.lastZ=0;
});

function initPolishUI(){
  cosLoad();tipsLoad();
  /* Kontext-Tipp-Chip im HUD */
  if(UI.hud&&!document.getElementById('tipBox')){
    const tb=el('div','tip-box');tb.id='tipBox';
    const txt=el('span','tip-txt');
    const x=el('button','tip-x','×');x.type='button';x.title='Tipps ausblenden';
    x.addEventListener('click',()=>{TIPS.off=true;tipsSave();tb.classList.remove('show');});
    tb.append(txt,x);
    UI.hud.append(tb);
    TIPS.el=tb;
  }
  /* Schnell-Funk-Rad im HUD */
  if(UI.hud&&!document.getElementById('qcommWheel')){
    const w=el('div','qcomm-wheel');w.id='qcommWheel';
    QCOMM_ITEMS.forEach((it,i)=>{
      const b=el('button','qcomm-btn');b.type='button';b.style.setProperty('--qc',it.col);
      b.append(el('b','',it.icon),el('span','',(i+1)+' '+it.lbl));
      b.addEventListener('click',()=>sendQuickComm(it.k));
      w.append(b);
    });
    UI.hud.append(w);
    QCOMM.el=w;
  }
  /* Kompakter Funk-Button für Touch-Geräte im HUD */
  if(UI.hud&&!document.getElementById('mobCommBtn')){
    const mb=el('button','tb tb-sm hidden','FUNK');mb.type='button';mb.id='mobCommBtn';
    mb.addEventListener('click',e=>{e.stopPropagation();if(QCOMM.open)closeQuickComm();else openQuickComm();});
    MOB.top.insertBefore(mb,MOB.fs);
    QCOMM.mobBtn=mb;
  }
  /* Skins-Button im Hauptmenü & Einstellungen-Reset für Tipps */
  if(UI.btnSkins){
    initStudio();
  }
  if(UI.btnResetTips){
    UI.btnResetTips.addEventListener('click',()=>{sfx('ui');tipsReset();});
  }
  /* Game Over mit MVP-Auszeichnungen anreichern */
  const origOver=window.showGameOver;
  if(typeof origOver==='function'){
    window.showGameOver=function(rank){
      origOver(rank);
      enhanceGameOver();
    };
  }
}

window.addEventListener('load',initPolishUI);
