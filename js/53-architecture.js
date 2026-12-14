'use strict';
/* ---------------- Bauten mit Innenleben (nur Expeditionswelten) ----------------
   detailSite(art,s) wird am Ende von buildBunker/buildHut/buildTower/buildCamp aufgerufen (03-world.js, nur bei WX===EXP_SIZE).
   Es baut Türen, Lichtschalter, Lampen und Möbel ein. Alles läuft über gset beim Generieren – jede Welt mit demselben Seed
   hat dieselben Türen und Schalter in derselben Reihenfolge, deshalb reicht im Netz ein Index.
   Blöcke     64/65 Holztür unten/oben · 66/67 Stahltür unten/oben · 68/69 Lichtschalter aus/an · 70 Laterne (aus)
              71 Regal · 72 Pritsche · 73 Tisch · 74 Ofen (leuchtet schwach)
   Türen      geschlossen = Türblöcke im Durchgang · offen = Durchgang Luft, das Türblatt liegt innen an der Wand (Feld lf).
              Zustand steckt nur in den Blöcken: er reist als Block-Edit durch Netz und Spielstand.
   Netz       Wunsch arch {k:'d'|'s',i} · der Host prüft Abstand und ob jemand im Weg steht, setzt emitEv('edits') und
              Ereignis archFx {k,o,x,y,z} für den Ton bei allen · Absage über Ereignis msg
   Freihalten Bunker x0+6,y,z0+4 und Turm x0+5,y+7,z0+2 je mit zwei Blöcken Luft darüber (Funde aus 54-frontier.js) */
Object.assign(B,{DOOR:64,DOOR_HI:65,SDOOR:66,SDOOR_HI:67,SWITCH:68,SWITCH_ON:69,LAMP_OFF:70,SHELF:71,BED:72,TABLE:73,STOVE:74});

/* ---------- Texturen ---------- */
{
  const T=tileEach,edge=(x,y)=>x===0||x===15||y===0||y===15;
  const wood=(x,y)=>{const s=(x>>2)%2?[118,82,48]:[132,94,56];return (x&3)===0?[92,62,36]:s;};
  addTile('door_lo',T((x,y)=>edge(x,y)||x===1||x===14?[70,46,26]:(x>=11&&x<=12&&y>=6&&y<=8?[214,190,96]:(y===3||y===12?[96,66,38]:wood(x,y)))));
  addTile('door_hi',T((x,y)=>edge(x,y)||x===1||x===14?[70,46,26]:(x>=4&&x<=11&&y>=4&&y<=11?(x===7||x===8||y===7||y===8?[86,58,34]:[150,196,214]):wood(x,y))));
  const steel=(x,y)=>((x===2||x===13)&&(y%5===2))?[176,184,194]:(x===0||x===15?[54,60,68]:[104,112,122]);
  addTile('sdoor_lo',T((x,y)=>y>=13?tileHazard(x,y):(x>=10&&x<=12&&y>=5&&y<=7?[220,200,80]:(y===0||y===8?[64,70,80]:steel(x,y)))));
  addTile('sdoor_hi',T((x,y)=>y===15?[64,70,80]:(x>=4&&x<=11&&y>=5&&y<=7?[40,60,70]:(y===0?[64,70,80]:steel(x,y)))));
  const plate=(x,y,c)=>x>=5&&x<=10&&y>=3&&y<=12?(x>=7&&x<=8&&y>=5&&y<=10?(c?(y<=7?[90,230,120]:[60,64,70]):(y>=8?[230,80,60]:[60,64,70])):[214,210,198]):(edge(x,y)?[70,72,78]:[150,148,142]);
  addTile('switch_off',T((x,y)=>plate(x,y,false)));
  addTile('switch_on',T((x,y)=>plate(x,y,true)));
  addTile('lamp_off',T((x,y)=>edge(x,y)||x===7||x===8?[46,42,38]:(y===0||y===15?[46,42,38]:[96,84,62])));
  addTile('shelf_side',T((x,y)=>{
    if(edge(x,y)||y===5||y===10)return [86,60,36];
    const k=(x*7+(y>5?3:0)+(y>10?5:0))%6;return [[150,48,40],[52,92,140],[180,150,70],[70,120,60],[120,80,50],[40,40,44]][(x>>1)%6===k%6?k:(x>>1)%6];
  }));
  addTile('bed_top',T((x,y)=>y<4?[226,222,210]:(edge(x,y)?[86,60,36]:((x+y)%6<3?[120,40,44]:[150,52,56]))));
  addTile('bed_side',T((x,y)=>y<6?[150,52,56]:(y<9?[226,222,210]:wood(x,y))));
  addTile('table_top',T((x,y)=>edge(x,y)?[86,60,36]:(x>2&&x<13&&y>2&&y<13?((x*3+y*5)%11<2?[150,110,70]:[214,196,150]):wood(x,y))));
  addTile('table_side',T((x,y)=>y<3?[86,60,36]:(x<3||x>12?wood(x,y):[30,26,24])));
  addTile('stove_side',T((x,y)=>edge(x,y)?[30,30,34]:(x>3&&x<12&&y>6&&y<13?((x+y)%3?[255,140,40]:[255,200,90]):[58,58,64])),true);
}
defBlock(B.DOOR,'Holztür','door_lo','plank','plank',{hp:Infinity,col:[.52,.37,.22]});
defBlock(B.DOOR_HI,'Holztür','door_hi','plank','plank',{hp:Infinity,col:[.52,.37,.22]});
defBlock(B.SDOOR,'Stahltür','sdoor_lo','metal','metal',{hp:Infinity,col:[.42,.45,.50]});
defBlock(B.SDOOR_HI,'Stahltür','sdoor_hi','metal','metal',{hp:Infinity,col:[.42,.45,.50]});
defBlock(B.SWITCH,'Lichtschalter','switch_off','brick','brick',{hp:Infinity,col:[.6,.6,.58]});
defBlock(B.SWITCH_ON,'Lichtschalter','switch_on','brick','brick',{hp:Infinity,col:[.6,.6,.58]});
defBlock(B.LAMP_OFF,'Laterne (aus)','lamp_off',null,null,{hp:1,col:[.38,.33,.25],give:[B.LAMP,1],soft:true});
defBlock(B.SHELF,'Regal','shelf_side','plank','plank',{hp:2,col:[.45,.32,.2],give:[B.PLANK,2],soft:true,burn:true});
defBlock(B.BED,'Pritsche','bed_side','bed_top','plank',{hp:2,col:[.58,.2,.22],give:[B.PLANK,1],soft:true,burn:true});
defBlock(B.TABLE,'Tisch','table_side','table_top','plank',{hp:2,col:[.6,.48,.32],give:[B.PLANK,1],soft:true,burn:true});
defBlock(B.STOVE,'Ofen','stove_side','metal','metal',{hp:5,col:[.25,.25,.28],give:[B.METAL,1]});
for(const b of [B.DOOR,B.DOOR_HI,B.SDOOR,B.SDOOR_HI,B.SWITCH,B.SWITCH_ON])FIXED_BLOCKS.add(b);
LIGHT_BLOCKS[B.STOVE]=[1,.5,.2,6];
if(typeof PING_BLOCKS!=='undefined')Object.assign(PING_BLOCKS,{[B.DOOR]:'Tür',[B.DOOR_HI]:'Tür',[B.SDOOR]:'Stahltür',[B.SDOOR_HI]:'Stahltür',[B.SWITCH]:'Lichtschalter',[B.SWITCH_ON]:'Lichtschalter'});

/* ---------- Verzeichnis der Welt ----------
   doors: {t:'wood'|'steel',w:[[x,y,z] untere Zelle je Flügel],lf:[[x,y,z]|null je Flügel]}
   switches: {x,y,z,l:[[x,y,z] Lampen]} · cell: idx -> {k,i} · placed: alle beim Generieren gesetzten Zellen (Prüfung) */
const ARCH={doors:[],switches:[],cell:new Map(),placed:new Set(),sites:[],cur:false,REACH:4.6};
const DOOR_IDS={wood:[B.DOOR,B.DOOR_HI],steel:[B.SDOOR,B.SDOOR_HI]};
const isDoorBlock=t=>t>=B.DOOR&&t<=B.SDOOR_HI;
function archReset(){ARCH.doors=[];ARCH.switches=[];ARCH.cell.clear();ARCH.placed.clear();ARCH.sites=[];}
on('gen',()=>{if(!ARCH.cur)archReset();ARCH.cur=false;});
function archSet(x,y,z,t){gset(x,y,z,t);ARCH.placed.add(bIdx(x,y,z));}
function addDoor(t,wings,leaves){
  const i=ARCH.doors.length,ids=DOOR_IDS[t];
  ARCH.doors.push({t,w:wings,lf:leaves});
  wings.forEach((c,k)=>{
    archSet(c[0],c[1],c[2],ids[0]);archSet(c[0],c[1]+1,c[2],ids[1]);
    for(const p of [c,leaves[k]])if(p)for(let h=0;h<2;h++)ARCH.cell.set(bIdx(p[0],p[1]+h,p[2]),{k:'d',i});
    if(leaves[k])for(let h=0;h<2;h++)archSet(leaves[k][0],leaves[k][1]+h,leaves[k][2],B.AIR);
  });
}
function addSwitch(x,y,z,lamps){
  const i=ARCH.switches.length;
  ARCH.switches.push({x,y,z,l:lamps});
  archSet(x,y,z,B.SWITCH_ON);ARCH.cell.set(bIdx(x,y,z),{k:'s',i});
  for(const l of lamps)archSet(l[0],l[1],l[2],B.LAMP);
}

/* ---------- Ausbau je Bauwerk ---------- */
function detailSite(kind,s){
  if(!ARCH.cur){archReset();ARCH.cur=true;}
  if(kind==='bunker')detailBunker(s);
  else if(kind==='hut')detailHut(s);
  else if(kind==='tower')detailTower(s);
  else if(kind==='camp')detailCamp(s);
}
/* Bunker 9×7: Stahl-Doppeltür im Tor (Flügel klappen innen an die Wand), Schalter rechts neben dem Tor,
   West: Schlafecke neben dem Automaten · Ost: Vorratsregale · Mitte hinten: Kartentisch, Ofen unter dem Fenster.
   x0+6,y,z0+4 (+2 Luft) bleibt frei. Kisten, Automat, Fässer und Fenster bleiben, wo sie waren */
function detailBunker(s){
  const {x0,z0,y}=s,P_=(dx,dy,dz,t)=>archSet(x0+dx,y+dy,z0+dz,t);
  ARCH.sites.push({k:'bunker',x0,z0,y,res:[x0+6,y,z0+4]});
  P_(1,0,3,B.BED);P_(1,0,4,B.BED);
  P_(7,0,2,B.SHELF);P_(7,1,2,B.SHELF);P_(7,0,3,B.SHELF);
  P_(4,0,4,B.TABLE);P_(4,0,5,B.STOVE);
  addDoor('steel',[[x0+3,y,z0],[x0+4,y,z0]],[[x0+2,y,z0+1],[x0+5,y,z0+1]]);
  addSwitch(x0+6,y+1,z0,[[x0+4,y+3,z0+3],[x0+2,y+3,z0+2],[x0+6,y+3,z0+2]]);
}
/* Pfahlhütte 5×5: Holztür mit Fenster, Blatt klappt nach rechts innen · Ofen, Regal, Kiste links, Pritsche rechts */
function detailHut(s){
  const {x0,z0,y}=s,py=y+2,P_=(dx,dy,dz,t)=>archSet(x0+dx,py+dy,z0+dz,t);
  ARCH.sites.push({k:'hut',x0,z0,y});
  P_(1,1,1,B.STOVE);P_(1,1,2,B.SHELF);
  P_(3,1,2,B.BED);P_(3,1,3,B.BED);
  addDoor('wood',[[x0+2,py+1,z0]],[[x0+3,py+1,z0+1]]);
  addSwitch(x0+1,py+2,z0,[[x0+2,py+3,z0+2]]);
}
/* Wachturm 7×7: geschlossenes Erdgeschoss (Bretterwände zwischen den Eckstämmen, Fenster, Schiessscharten),
   Holztür vorne · die Mitte 3×3 bleibt frei, damit das Sprungfeld weiter durch die Luke auf die Plattform trägt.
   Regale, Pritschen, Tisch und Ofen an den Wänden, zwei Hängelampen unter der Plattform. x0+5,y+7,z0+2 (+2 Luft) bleibt frei */
function detailTower(s){
  const {x0,z0,y}=s,P_=(dx,dy,dz,t)=>archSet(x0+dx,y+dy,z0+dz,t);
  ARCH.sites.push({k:'tower',x0,z0,y,res:[x0+5,y+7,z0+2]});
  for(let a=1;a<6;a++)for(let k=0;k<6;k++){P_(a,k,0,B.PLANK);P_(a,k,6,B.PLANK);P_(0,k,a,B.PLANK);P_(6,k,a,B.PLANK);}
  P_(3,1,6,B.GLASS);P_(0,1,3,B.GLASS);P_(6,1,3,B.GLASS);
  for(const [a,b] of [[3,6],[0,3],[6,3],[2,0],[4,0]])P_(a,4,b,B.AIR);
  P_(1,0,5,B.SHELF);P_(1,1,5,B.SHELF);P_(1,0,4,B.SHELF);
  P_(5,0,4,B.BED);P_(5,0,5,B.BED);
  P_(5,0,1,B.TABLE);P_(1,0,1,B.STOVE);
  addDoor('wood',[[x0+3,y,z0]],[[x0+2,y,z0+1]]);
  addSwitch(x0+4,y+1,z0,[[x0+1,y+5,z0+5],[x0+5,y+5,z0+1]]);
}
/* Startlager: Hängelampe unter dem Dach, Schalter am vorderen Pfosten schaltet sie und die Laterne am Pfahl,
   Regal in der rechten Seitenöffnung, Kartentisch links. Automat, Kiste, Tafel und Werkbank bleiben frei */
function detailCamp(c){
  const {at,y,put}=c,w=(u,v,dy)=>{const p=at(u,v);return [p[0],y+dy,p[1]];};
  const mark=(u,v,dy,t)=>{put(u,v,dy,t);const p=w(u,v,dy);ARCH.placed.add(bIdx(p[0],p[1],p[2]));};
  ARCH.sites.push({k:'camp',y});
  mark(2,1,0,B.SHELF);mark(2,1,1,B.SHELF);
  mark(-2,1,0,B.TABLE);
  const sw=w(2,0,1);
  addSwitch(sw[0],sw[1],sw[2],[w(0,0,3),w(3,-1,2)]);
}

/* ---------- Bedienen ---------- */
const doorOpen=d=>{const c=d.w[0];return !isDoorBlock(getB(c[0],c[1],c[2]));};
const switchOn=s=>s.l.some(l=>getB(l[0],l[1],l[2])===B.LAMP);
function someoneIn(x,y,z){
  if(typeof P!=='undefined'&&!P.dead&&boxHitsCell(P.x,P.y,P.z,P.hw,P.hh,x,y,z))return true;
  for(const o of NET.players.values())if(o&&Number.isFinite(o.x)&&boxHitsCell(o.x,o.y,o.z,.3,1.8,x,y,z))return true;
  for(const e of enemies)if(e&&!e.dead&&boxHitsCell(e.x,e.y,e.z,e.hw||.4,e.hh||1.8,x,y,z))return true;
  return false;
}
/* Strahl gegen Quader, Rückgabe Abstand oder Infinity */
function rayBox(ox,oy,oz,dx,dy,dz,x0,y0,z0,x1,y1,z1){
  let tn=0,tf=Infinity;
  for(const [o,d,a,b] of [[ox,dx,x0,x1],[oy,dy,y0,y1],[oz,dz,z0,z1]]){
    if(Math.abs(d)<1e-9){if(o<a||o>b)return Infinity;continue;}
    let t1=(a-o)/d,t2=(b-o)/d;if(t1>t2){const q=t1;t1=t2;t2=q;}
    tn=Math.max(tn,t1);tf=Math.min(tf,t2);if(tn>tf)return Infinity;
  }
  return tn;
}
/* Was hat der Spieler im Blick? {k,i} oder null. Offene Türen erkennt der Strahl am leeren Durchgang */
function archTarget(){
  if(!ARCH.doors.length&&!ARCH.switches.length)return null;
  if(look&&look.t<ARCH.REACH){
    const t=getB(look.x,look.y,look.z),c=ARCH.cell.get(bIdx(look.x,look.y,look.z));
    if(c&&(isDoorBlock(t)||t===B.SWITCH||t===B.SWITCH_ON))return c;
  }
  const lim=Math.min(ARCH.REACH,look?look.t:Infinity);
  let best=null,bt=lim;
  ARCH.doors.forEach((d,i)=>{
    const c=d.w[0];
    if(Math.abs(c[0]-eyeX)>6||Math.abs(c[2]-eyeZ)>6||Math.abs(c[1]-eyeY)>5||!doorOpen(d))return;
    for(const w of d.w){
      const t=rayBox(eyeX,eyeY,eyeZ,viewDir[0],viewDir[1],viewDir[2],w[0],w[1],w[2],w[0]+1,w[1]+2,w[2]+1);
      if(t<bt){bt=t;best={k:'d',i};}
    }
  });
  return best;
}
INTERACT.push(()=>{
  const t=archTarget();
  if(!t)return false;
  request('arch',{k:t.k,i:t.i});
  return true;
});
PROMPTS.push(input=>{
  const t=archTarget();
  if(!t)return '';
  if(t.k==='s'){const on=switchOn(ARCH.switches[t.i]);return tapPrompt(input,on?'Licht aus':'Licht an',on?'Licht ausschalten':'Licht einschalten');}
  const d=ARCH.doors[t.i],o=doorOpen(d),n=d.t==='steel'?'Stahltür':'Tür';
  return tapPrompt(input,o?'Schliessen':'Öffnen',n+(o?' schliessen':' öffnen'));
});

/* ---------- Host: prüft und schaltet ---------- */
function archWho(from){
  if(from===NET.id)return P;
  return NET.players.get(from)||null;
}
REQ.arch=(d,from)=>{
  if(!d||(d.k!=='d'&&d.k!=='s')||!Number.isInteger(d.i))return;
  const list=d.k==='d'?ARCH.doors:ARCH.switches,o=list[d.i];
  if(!o)return;
  const c=d.k==='d'?o.w[0]:[o.x,o.y,o.z],who=archWho(from);
  if(who&&Number.isFinite(who.x)&&Math.hypot(who.x-c[0]-.5,(who.y+1.5)-c[1]-.5,who.z-c[2]-.5)>ARCH.REACH+2.5)return;
  const l=[],put=(x,y,z,t)=>{if(getB(x,y,z)!==t)l.push(bIdx(x,y,z),t);};
  if(d.k==='s'){
    const on=switchOn(o);
    for(const p of o.l){const t=getB(p[0],p[1],p[2]);if(t===B.LAMP||t===B.LAMP_OFF)put(p[0],p[1],p[2],on?B.LAMP_OFF:B.LAMP);}
    put(o.x,o.y,o.z,on?B.SWITCH:B.SWITCH_ON);
    emitEv('edits',{l});emitEv('archFx',{k:'s',o:on?0:1,x:o.x+.5,y:o.y+.5,z:o.z+.5});
    return;
  }
  const ids=DOOR_IDS[o.t],open=doorOpen(o);
  if(open){                                                          /* schliessen: Durchgang muss leer sein */
    for(const w of o.w)for(let h=0;h<2;h++){
      const t=getB(w[0],w[1]+h,w[2]);
      if(t!==B.AIR&&!isDoorBlock(t)){emitEv('msg',{to:from,t:'Die Tür ist verbaut'});return;}
      if(someoneIn(w[0],w[1]+h,w[2])){emitEv('msg',{to:from,t:'Jemand steht in der Tür'});return;}
    }
    o.w.forEach((w,k)=>{
      put(w[0],w[1],w[2],ids[0]);put(w[0],w[1]+1,w[2],ids[1]);
      const f=o.lf[k];
      if(f)for(let h=0;h<2;h++)if(isDoorBlock(getB(f[0],f[1]+h,f[2])))put(f[0],f[1]+h,f[2],B.AIR);
    });
  }else{                                                             /* öffnen: Blatt nur an die Wand, wenn dort Platz ist */
    o.w.forEach((w,k)=>{
      put(w[0],w[1],w[2],B.AIR);put(w[0],w[1]+1,w[2],B.AIR);
      const f=o.lf[k];
      if(!f)return;
      let free=true;
      for(let h=0;h<2;h++)if(getB(f[0],f[1]+h,f[2])!==B.AIR||someoneIn(f[0],f[1]+h,f[2]))free=false;
      if(free){put(f[0],f[1],f[2],ids[0]);put(f[0],f[1]+1,f[2],ids[1]);}
    });
  }
  if(!l.length)return;
  emitEv('edits',{l});
  const m=o.w.length>1?[(o.w[0][0]+o.w[1][0])/2+.5,o.w[0][1]+1,(o.w[0][2]+o.w[1][2])/2+.5]:[c[0]+.5,c[1]+1,c[2]+.5];
  emitEv('archFx',{k:'d',o:open?0:1,x:m[0],y:m[1],z:m[2]});
};
EV.archFx=d=>{
  if(!d||!Number.isFinite(d.x+d.y+d.z))return;
  if(d.k==='d')sfxAt(d.o?'doorOpen':'doorClose',d.x,d.y,d.z);
  else sfxAt(has(SFX,'click')?'click':'place',d.x,d.y,d.z,.5);
};
