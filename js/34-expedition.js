'use strict';
/* ---------------- Modus Expedition (Issue #3) ----------------
   Keine Wellen: Aufträge von der Tafel im Lager, Rohstoffe aus den Biomen, Werkbank. Alles hier gilt nur, wenn rule('missions') gilt.
   Zustand    G.exp = {rank,rep,day,n,oc,fin,rev,bp,offers,act} – gemeinsam, der Host entscheidet · inv.res = Rohstoffe je Spieler
              Angebot = {id,k,bio,lv,rep,sh,rs,bp,b2} · act = Angebot + {st,x,y,z,pts,prog,need,t,lim,by,nm,tr,ty,d0,dn,dbl}
              st = go (hin) · fight (Elite/Boss ist da) · carry (Kristall wird getragen) · hold (Abwurfzone) · back (Belohnung abholen)
   Welt       Tafel und Werkbank setzt der Haken 'camp' im Weltgenerator. Ziele (Knoten, Masten, Kristall) sind Block-Edits des Hosts.
              Der Brutknoten ist ein Block mit dem ortsfesten Gegner 'nest' darauf – so treffen ihn alle Waffen, Feuer und Geschütze.
   Netz       Wünsche    mTake {i} · mDone {} · mQuit {} · mUse {x,y,z} Mast/Kristall · mBag {c} Beutel am Todesort · craft {k} · sAmmo {id,t}
              Ereignisse mission {t:'set',s} ganzer Stand (bei jeder Änderung und beim Beitritt) · {t:'done',m} Abrechnung · {t:'fin'} Schluss
                         craft {to,k} die Werkbank liefert
              Schnappschuss x.ex=[rev,rep,st,prog,t,lim,by,x,y,z] – nur was sich laufend ändert; rev = Nummer des Stands aus 'set'
   G.wave trägt in diesem Modus den Rang: Gegnerstärke, Beuteglück und die Anzeige oben links rechnen damit.
   Beute      {k:'res',b:<Rohstoff>,n} · Beutel am Todesort {k:'res',b:'bag',n,c:{Rohstoff:Anzahl},o:<Besitzer>,t:<Restzeit>} – nur der Besitzer hebt ihn auf
   Neue Erweiterungspunkte (Liste in 24-modes.js): Haken camp, harvest · Rechenwerte lootValid, waveLabel, regenWorld, pickOk
   Für andere Module: fire('missionDone',auftrag) bei allen · on('vaultCleared') gibt 3 Ruf und einen Bauplan · addRes(k,n) */

/* ---------- Blöcke (Nummern 48–53, Texturen in 00-config.js / 05-gl.js) ---------- */
defBlock(B.BOARD,'Auftragstafel','board_side','plank','plank',{hp:Infinity,col:[.62,.48,.30]});
defBlock(B.BENCH,'Werkbank','bench_side','bench_top','plank',{hp:Infinity,col:[.55,.40,.24]});
defBlock(B.NEST,'Brutknoten','nest',null,null,{hp:Infinity,col:[.42,.14,.24]});
defBlock(B.MAST,'Funkmast','mast_side','metal','metal',{hp:Infinity,col:[.36,.40,.46]});
defBlock(B.MASTON,'Funkmast (an)','mast_on','metal','metal',{hp:Infinity,col:[.3,.9,.7]});
defBlock(B.GEODE,'Auftragskristall','geode',null,null,{hp:Infinity,col:[1,.72,.25]});
for(const b of [B.BOARD,B.BENCH,B.NEST,B.MAST,B.MASTON,B.GEODE])FIXED_BLOCKS.add(b);
Object.assign(LIGHT_BLOCKS,{[B.NEST]:[.9,.3,.2,6],[B.MASTON]:[.3,1,.7,13],[B.GEODE]:[1,.7,.25,10]});
if(typeof PING_BLOCKS!=='undefined')Object.assign(PING_BLOCKS,{[B.BOARD]:'Auftragstafel',[B.BENCH]:'Werkbank',[B.MAST]:'Funkmast',[B.GEODE]:'Kristall'});

/* ---------- Tabellen ---------- */
const MISSIONS={
  nest:  {name:'Nest ausräuchern', rank:1,need:3, desc:'Zerstöre 3 Brutknoten. Sie spucken Gegner aus, bis sie fallen – Feuer macht doppelten Schaden.'},
  bounty:{name:'Kopfgeld',         rank:1,need:1, desc:'Töte den benannten Elite-Gegner. Er hat zwei Eigenschaften und lässt sicher eine epische Waffe fallen.'},
  geode: {name:'Kristall bergen',  rank:2,need:1, desc:'Hole den Kristall und trage ihn ins Lager. Wer trägt, kann nicht sprinten und nicht dashen – unterwegs lauern Hinterhalte.'},
  drop:  {name:'Abwurfzone halten',rank:3,need:90,desc:'Halte den Platz 90 Sekunden gegen kleine Wellen. Danach landet eine Versorgungskiste.'},
  mast:  {name:'Funkmasten',       rank:4,need:3, desc:'Schalte 3 Masten in verschiedenen Biomen ein. Vor Einbruch der Nacht geschafft: doppelte Splitter und Rohstoffe.'},
  boss:  {name:'Abschlussauftrag', rank:5,need:1, desc:'Stelle den Boss in seinem Biom. Sein Fall beendet die Expedition.'}
};
const RANKS=[{rep:0,text:'Nest, Kopfgeld'},{rep:3,text:'Kristall bergen, Tränke'},{rep:7,text:'Abwurfzone, Spezialmunition'},
  {rep:12,text:'Funkmasten, Gefahrenstufe 3'},{rep:18,text:'Abschlussauftrag'}];
const rankOf=rep=>{let r=1;RANKS.forEach((q,i)=>{if(rep>=q.rep)r=i+1;});return r;};
const RESOURCES={
  dust: {name:'Kristallstaub',css:'#7fd8ff',col:[.50,.85,1],src:'Kristalle in Höhlen, Fels und Pilzwald oder Kristall-Gegner'},
  ember:{name:'Glutstein',    css:'#ff8a3d',col:[1,.50,.15],src:'Basalt neben Lava, Glut-Gegner (Aschland)'},
  frost:{name:'Frostkern',    css:'#bfe9ff',col:[.75,.92,1],src:'Eisblöcke, Frost-Gegner (Schneeland)'},
  gland:{name:'Giftdrüse',    css:'#9be04a',col:[.6,.9,.3], src:'Gift-Gegner (Sumpf, Pilzwald)'},
  fiber:{name:'Kaktusfaser',  css:'#c9d86a',col:[.78,.84,.42],src:'Kakteen, Dünen-Gegner (Wüste)'},
  resin:{name:'Harz',         css:'#e0a040',col:[.88,.62,.25],src:'Baumstämme im Herbstwald oder Goldlaub-Gegner'}
};
const RES_ORDER=Object.keys(RESOURCES);
const RES_VARIANT=['','frost','fiber','ember','gland','dust','resin'];             /* Rohstoff je Gegner-Variante (Index wie VARIANTS) */
const RES_BIOME={[BIOME.DESERT]:'fiber',[BIOME.SNOW]:'frost',[BIOME.SWAMP]:'gland',[BIOME.ASH]:'ember',[BIOME.SHROOM]:'dust',[BIOME.AUTUMN]:'resin'};
/* rank = ab welchem Rang · res = Rohstoffe · mats = Baumaterial · ammo = Spezialmunition · bp = braucht diesen Bauplan */
const RECIPES=[
  {k:'molotov',name:'Molotow-Cocktail',desc:'1 Stück',rank:1,res:{resin:1},mats:{[B.GLASS]:2}},
  {k:'frostg', name:'Frostgranate',    desc:'1 Stück',rank:1,res:{frost:1},mats:{[B.METAL]:1}},
  {k:'med',    name:'Heiltrank',       get desc(){return isTouchActive()?'Als Medikit über «+ Med» nutzen':'zählt als Medikit (Taste H)';},rank:2,res:{dust:2,resin:1}},
  {k:'fward',  name:'Feuerschutz',     desc:'45 s unempfindlich gegen Brennen',rank:2,res:{ember:1,fiber:1}},
  {k:'cward',  name:'Kälteschutz',     desc:'45 s unempfindlich gegen Verlangsamen',rank:2,res:{frost:1,fiber:1}},
  {k:'aburn',  name:'Brandmunition',   desc:'60 Schuss für die Waffe in der Hand: Treffer zünden an',rank:3,res:{ember:2},ammo:'burn'},
  {k:'aslow',  name:'Frostmunition',   desc:'60 Schuss für die Waffe in der Hand: Treffer verlangsamen',rank:3,res:{frost:2},ammo:'slow'},
  {k:'apois',  name:'Giftmunition',    desc:'60 Schuss für die Waffe in der Hand: Treffer vergiften',rank:3,res:{gland:2},ammo:'poison'},
  {k:'bpglider',bp:'glider',res:{fiber:3,resin:2}},
  {k:'bpxbow', bp:'xbow',  res:{resin:3,fiber:1}},
  {k:'bpsaw',  bp:'saw',   res:{resin:2,ember:2},mats:{[B.METAL]:4}},
  {k:'bpflame',bp:'flame', res:{ember:4,resin:1}},
  {k:'bptesla',bp:'tesla', res:{dust:4,frost:2}},
  {k:'bpdrone',bp:'drone', res:{dust:3,gland:2}}
];
/* Baupläne: ok = gibt es das Teil in diesem Stand des Spiels · have = der Spieler hat es schon · give = bauen */
const expBpGun=id=>({name:()=>WEAPONS[id].name,ok:()=>has(WEAPONS,id),have:()=>has(inv.weapons,id),give:()=>applyWeaponLoot({id,rar:1,affix:null,lvl:0})});
const BLUEPRINTS={
  glider:{name:()=>'Gleiter',ok:()=>typeof giveGlider==='function',have:()=>!!inv.gear.glider,give:()=>giveGlider()},
  xbow:expBpGun('xbow'),saw:expBpGun('saw'),flame:expBpGun('flame'),tesla:expBpGun('tesla'),
  drone:{name:()=>'Begleit-Drohne',ok:()=>typeof giveDrone==='function',have:()=>!!inv.gear.drone,give:()=>giveDrone()}
};
const EXP_AMMO={burn:{name:'Brandmunition',css:'#ff8a3d'},slow:{name:'Frostmunition',css:'#8fdcff'},poison:{name:'Giftmunition',css:'#9be04a'}};
const EXP_TRAITS={heal:'heilt sich',call:'ruft Verstärkung',armor:'gepanzert',swift:'flink'};
const EXP_ST=['go','fight','carry','hold','back'];
const EXP_COL={nest:'#ff7a4d',bounty:'#c77dff',geode:'#ffc04a',drop:'#ffd23f',mast:'#5df0c0',boss:'#ff5ac0'};
const EXP_RGB={nest:[1,.45,.25],bounty:[.78,.49,1],geode:[1,.75,.29],drop:[1,.82,.25],mast:[.36,.94,.75],boss:[1,.35,.75]};
const EXP_LV=[[1,1,1],[1,2,2],[2,2,1],[2,3,2],[3,2,3]];             /* Gefahrenstufen der drei Angebote je Rang; Ruf = Gefahrenstufe */
const EXP_ROAM=[['walker','runner','crawler'],['spitter','bomber'],['drone','shield'],['brute','shaman'],[]];     /* Streuner: neu je Rang */
const EXP_BROOD=[['crawler','walker','runner'],['walker','runner','spitter','crawler'],['runner','spitter','bomber','walker']];
const EXP_BOUNTY=[['shield','spitter','runner'],['brute','shaman','shield'],['brute','phantom','shaman']];
const EXP_NAME=[['Kor','Vash','Mur','Zel','Thar','Ysk','Bru','Okk','Nev','Gral'],['gan','dur','vek','rim','lok','mos','tak','un'],
  ['der Schinder','die Klinge','der Stumme','Aschenmaul','der Hehler','Dornenrücken','das Auge','der Gierige']];
const EXP_CAMP_R=25,EXP_BAG_T=300,EXP_DROP={r:12,lim:150,gap:11};
const EXP={camp:{x:WX/2,z:WZ/2,y:SEA+2,bd:null,bn:null,sp:[WX>>1,WZ>>1]},genMis:false,carry:false,shot:'',shotW:'',deaths:0,place:0,sc:0,ended:false,
  pd:0,roamT:3,ne:[],el:null,gd:0,mg:[],wv:0,bagT:new Map(),mk:new Set(),end:null,ammoEl:null};
const expFresh=()=>({rank:1,rep:0,day:1,n:0,oc:0,fin:0,rev:0,bp:[],offers:[],act:null});
G.exp=expFresh();

/* Brutknoten als Gegnertyp: steht still, brütet, stirbt wie jeder andere Gegner (Schnappschuss, Treffer, Kill-Ereignis) */
ENEMY.nest={name:'Brutknoten',hp:320,speed:0,dmg:0,hw:.6,hh:1.15,pts:150,cost:0,from:99,reach:0,nohead:true};
ENEMY_TYPES.push('nest');
GIB_COLS.nest=[[.42,.14,.24],[1,.55,.2],[.25,.08,.14]];BLOOD.nest=[.95,.45,.15];
/* Schutztränke laufen über das Segen-System, stehen aber nicht in der Auswahl der Schreine (nicht aufzählbar) */
Object.defineProperty(BUFFS,'fward',{value:{name:'Feuerschutz',desc:'unempfindlich gegen Brennen',css:'#ff8a3d'}});
Object.defineProperty(BUFFS,'cward',{value:{name:'Kälteschutz',desc:'unempfindlich gegen Verlangsamen',css:'#8fdcff'}});
if(typeof DRONE_PICK2!=='undefined')DRONE_PICK2.add('res');          /* die Drohne (31-drone.js) sammelt ab Sammler Stufe 2 auch Rohstoffe */

/* ---------- Gemeinsames ---------- */
const expNight=()=>Math.sin(G.dayT*Math.PI*2)<0;
const expDroneHelps=()=>typeof droneCarries==='function'&&!!droneCarries();
const expNearP=(x,z,r)=>frameTargets.some(t=>!t.dead&&Math.hypot(t.x-x,t.z-z)<r);
const expCampD=(x,z)=>Math.hypot(x-EXP.camp.x,z-EXP.camp.z);
/* Ort und Zustand eines Spielers, wie der Host sie kennt */
function expView(id){
  if(id===NET.id)return {x:P.x,y:P.y,z:P.z,fl:playerFlags()};
  const o=NET.players.get(id);
  return o?{x:o.tx,y:o.ty,z:o.tz,fl:o.fl}:null;
}
/* Steht der Spieler an der Tafel ('bd') bzw. an der Werkbank ('bn')? */
function expAt(id,what){
  const p=EXP.camp[what],v=expView(id);
  return !!p&&!!v&&!(v.fl&FLAG.DEAD)&&Math.hypot(p[0]+.5-v.x,p[2]+.5-v.z)<9&&Math.abs(p[1]-v.y)<7;
}
function addRes(k,n,quiet){
  n|=0;
  if(!has(RESOURCES,k)||n<=0)return;
  inv.res[k]=Math.min(99,(inv.res[k]|0)+n);
  if(!quiet){popup('+'+n+' '+RESOURCES[k].name,'mat');sfx('pickup');}
}
const expBpName=k=>BLUEPRINTS[k].name();
function expUi(){if(invOpen&&(invTab==='exm'||invTab==='exb'))renderInventory();}

/* ---------- Welt: Lager ---------- */
on('camp',(at,y,put)=>{
  const c=at(0,1),s=at(0,-2),mis=!!rule('missions');
  EXP.genMis=mis;
  EXP.camp={x:c[0]+.5,z:c[1]+.5,y,bd:null,bn:null,sp:s};
  if(!mis)return;                                                    /* andere Modi: die Welt bleibt Block für Block wie bisher */
  put(-3,-1,0,B.LOG);put(-3,-1,1,B.BOARD);put(-1,1,0,B.BENCH);
  const b=at(-3,-1),n=at(-1,1);
  EXP.camp.bd=[b[0],y+1,b[1]];EXP.camp.bn=[n[0],y,n[1]];
});
on('reset',()=>{
  G.exp=expFresh();
  Object.assign(EXP,{carry:false,shot:'',deaths:0,place:0,ended:false,pd:G.dayT,roamT:3,ne:[],el:null,gd:0,mg:[],wv:0});
  EXP.bagT.clear();EXP.mk.clear();
});

/* Lager passt nicht zum Modus (z. B. Menüwelt ohne Tafel): newRun() erzeugt die Welt neu */
addMod('regenWorld',v=>v||EXP.genMis!==!!rule('missions'));

/* ---------- Stand prüfen (Netz und Spielstand: nichts davon ist vertrauenswürdig) ---------- */
function expCleanOffer(o){
  if(!o||typeof o!=='object'||!has(MISSIONS,o.k))return null;
  const nb=BIOMES.length-1,c={id:clamp(o.id|0,0,1e9),k:o.k,bio:clamp(o.bio|0,0,nb),lv:clamp(o.lv|0,1,3),rep:clamp(o.rep|0,0,9),sh:clamp(o.sh|0,0,999),
    rs:null,bp:has(BLUEPRINTS,o.bp)?o.bp:''};
  if(Array.isArray(o.rs)&&has(RESOURCES,o.rs[0]))c.rs=[o.rs[0],clamp(o.rs[1]|0,1,20)];
  if(Array.isArray(o.b2))c.b2=o.b2.slice(0,2).map(b=>clamp(b|0,0,nb));
  return c;
}
function expClean(s){
  const X=expFresh();
  if(!s||typeof s!=='object')return X;
  X.rep=clamp(s.rep|0,0,999);X.rank=rankOf(X.rep);X.day=clamp(s.day|0,1,9999);X.n=clamp(s.n|0,0,9999);X.oc=clamp(s.oc|0,0,1e6);
  X.fin=s.fin?1:0;X.rev=clamp(s.rev|0,0,1e6);
  if(Array.isArray(s.bp))for(const k of s.bp)if(has(BLUEPRINTS,k)&&!X.bp.includes(k))X.bp.push(k);
  if(Array.isArray(s.offers))for(const o of s.offers.slice(0,3)){const c=expCleanOffer(o);if(c)X.offers.push(c);}
  const a=expCleanOffer(s.act),o=s.act;
  if(!a)return X;
  const num=(v,lo,hi,d)=>Number.isFinite(+v)?clamp(+v,lo,hi):d;
  a.st=EXP_ST.includes(o.st)?o.st:'go';
  a.x=num(o.x,0,WX,WX/2);a.y=num(o.y,-5,WY+40,SEA+2);a.z=num(o.z,0,WZ,WZ/2);
  a.pts=[];
  if(Array.isArray(o.pts))for(let i=0;i+3<o.pts.length&&i<12;i+=4)a.pts.push(clamp(o.pts[i]|0,0,WX-1),clamp(o.pts[i+1]|0,0,WY-1),clamp(o.pts[i+2]|0,0,WZ-1),o.pts[i+3]?1:0);
  if(a.pts.length!==(a.k==='nest'||a.k==='mast'?12:4))return X;       /* ohne vollständige Zielorte ist der Auftrag nicht zu erfüllen */
  if(a.st!=='go'&&a.st!=='back'&&a.st!=={bounty:'fight',boss:'fight',geode:'carry',drop:'hold'}[a.k])a.st='go';
  a.need=MISSIONS[a.k].need;a.prog=clamp(o.prog|0,0,a.need);
  if(a.pts.length===12){a.prog=a.pts[3]+a.pts[7]+a.pts[11];if(a.prog>=3)a.st='back';}      /* Knoten und Masten: der Fortschritt steht an den Zielorten */
  a.t=num(o.t,-99,9999,0);a.lim=num(o.lim,0,9999,0);a.by=o.by|0;
  a.nm=typeof o.nm==='string'?o.nm.replace(/[^\p{L}\p{N} '.-]/gu,'').slice(0,28):'';
  a.tr=Array.isArray(o.tr)?[...new Set(o.tr.filter(k=>has(EXP_TRAITS,k)))].slice(0,2):[];
  a.ty=has(ENEMY,o.ty)&&o.ty!=='nest'?o.ty:'brute';
  a.d0=clamp(o.d0|0,0,9999);a.dn=o.dn?1:0;a.dbl=o.dbl?1:0;
  X.act=a;
  return X;
}
const expPack=()=>JSON.parse(JSON.stringify(G.exp));
/* Host: Stand hat sich geändert – allen schicken (der Host selbst übernimmt 'set' nicht) */
function expSync(){
  G.exp.rev=(G.exp.rev+1)%1e6;
  emitEv('mission',{t:'set',s:expPack()});
}
EV.mission=d=>{
  if(!rule('missions'))return;
  if(d.t==='set'){
    if(!isAuth())G.exp=expClean(d.s);
    expUi();
  }else if(d.t==='done')expReward(d.m);
  else if(d.t==='fin')expFinale();
};
on('snap',x=>{
  if(!rule('missions'))return;
  const X=G.exp,m=X.act;
  x.ex=m?[X.rev,X.rep,EXP_ST.indexOf(m.st),m.prog,Math.round(m.t),Math.round(m.lim),m.by,r2(m.x),r2(m.y),r2(m.z)]:[X.rev,X.rep];
});
on('snapApply',x=>{
  const a=x.ex,X=G.exp,m=X.act;
  if(!rule('missions')||!Array.isArray(a)||(a[0]|0)!==X.rev)return;
  X.rep=clamp(a[1]|0,0,999);X.rank=rankOf(X.rep);
  if(!m||a.length<10)return;
  if(EXP_ST[a[2]])m.st=EXP_ST[a[2]];
  m.prog=clamp(a[3]|0,0,m.need);m.t=clamp(+a[4]||0,-99,9999);m.lim=clamp(+a[5]||0,0,9999);m.by=a[6]|0;
  if(Number.isFinite(a[7]+a[8]+a[9])){m.x=clamp(a[7],0,WX);m.y=clamp(a[8],-5,WY+40);m.z=clamp(a[9],0,WZ);}
});
on('playerJoin',()=>{if(rule('missions'))expSync();});

/* ---------- Angebote der Tafel (Host) ---------- */
function expBiomes(){
  const s=new Set();
  for(const p of biomeSeeds)if(RES_BIOME[p[2]])s.add(p[2]);
  return s.size?[...s]:[BIOME.MEADOW];
}
/* Bauplan, den noch niemand hat und der nirgends aushängt */
function expNextBp(others){
  const X=G.exp,l=Object.keys(BLUEPRINTS).filter(k=>BLUEPRINTS[k].ok()&&!BLUEPRINTS[k].have()&&!X.bp.includes(k)&&
    !(X.act&&X.act.bp===k)&&!others.some(o=>o.bp===k));
  return l.length?pickRandom(l):'';
}
function expOffer(k,lv,bios,others){
  const X=G.exp,used=others.map(o=>o.bio);
  let pool=bios.filter(b=>!used.includes(b));
  if(!pool.length)pool=bios;
  if(k==='boss'){const pv=pool.filter(b=>BIOMES[b].variant);if(pv.length)pool=pv;}
  const bio=pickRandom(pool),o={id:++X.oc,k,bio,lv,rep:lv,sh:20+20*lv+5*X.rank,rs:[RES_BIOME[bio]||'dust',1+lv],bp:''};
  if(k==='mast'){
    o.b2=rndShuffle(bios.filter(b=>b!==bio),Math.random).slice(0,2);
    while(o.b2.length<2)o.b2.push(bio);
  }
  if(k==='boss'){o.rep=3;o.sh=250;}
  else if(X.rank>=2&&X.oc%3===0){                                    /* ab Rang 2: jeder dritte Auftrag bietet einen Bauplan statt Splittern */
    const bp=expNextBp(others);
    if(bp){o.bp=bp;o.sh=0;}
  }
  return o;
}
function expRollOffers(){
  const X=G.exp,bios=expBiomes(),lvs=rndShuffle(EXP_LV[X.rank-1].slice(),Math.random),out=[];
  const kinds=rndShuffle(Object.keys(MISSIONS).filter(k=>k!=='boss'&&MISSIONS[k].rank<=X.rank),Math.random);
  if(X.rank>=5&&!X.fin)out.push(expOffer('boss',3,bios,out));
  for(let i=0;out.length<3;i++)out.push(expOffer(kinds[i%kinds.length],lvs[i%3],bios,out));
  X.offers=out;
}

/* ---------- Orte (Host): findSite() liefert den Platz im Biom, expSpot() die freie Säule ---------- */
function expSpot(cx,cz,r0,r1,bio,avoid){
  for(let i=0;i<70;i++){
    const a=Math.random()*6.283,r=rr(r0,r1),x=Math.round(cx+Math.cos(a)*r),z=Math.round(cz+Math.sin(a)*r);
    if(x<8||z<8||x>WX-9||z>WZ-9||expCampD(x,z)<EXP_CAMP_R+15)continue;
    const y=groundFeet(x,z),t=getB(x,y-1,z);
    if(y<=SEA||y>WY-8||surfaceFeet(x,z)!==y||t===B.LAVA||FIXED_BLOCKS.has(t)||PLANT_BLOCKS.has(t))continue;
    if(bio!==undefined&&i<45&&biomeAt(x,z)!==bio)continue;
    if(avoid&&avoid.some(p=>Math.hypot(p[0]-x,p[2]-z)<6))continue;
    return [x,y,z];
  }
  return null;
}
function expSite(bio){
  const s=findSite(Math.random,[],7,7,0,{bio,wet:bio===BIOME.SWAMP,tries:300});
  let c=s?[s.x0+3,s.z0+3]:null;
  for(let i=0;i<500&&!c;i++){                                        /* kein ebener Platz: irgendwo im Biom */
    const x=16+((Math.random()*(WX-32))|0),z=16+((Math.random()*(WZ-32))|0);
    if(biomeAt(x,z)===bio&&groundFeet(x,z)>SEA&&expCampD(x,z)>EXP_CAMP_R+20)c=[x,z];
  }
  return c?(expSpot(c[0],c[1],0,5,bio)||expSpot(c[0],c[1],0,16)):null;
}

/* ---------- Auftrag annehmen, erfüllen, abrechnen (Host) ---------- */
function expBegin(o,from){
  const X=G.exp,m=Object.assign({},o,{st:'go',x:0,y:0,z:0,pts:[],prog:0,need:MISSIONS[o.k].need,t:0,lim:0,by:0,nm:'',tr:[],ty:'brute',
    d0:X.day,dn:expNight()?0:1,dbl:0}),ed=[];
  const no=()=>{emitEv('msg',{to:from,t:'Kein geeigneter Ort – nimm einen anderen Auftrag'});return false;};
  const c=expSite(o.bio);
  if(!c)return no();
  m.x=c[0]+.5;m.y=c[1];m.z=c[2]+.5;
  if(o.k==='nest'){
    const used=[c];
    for(let i=1;i<3;i++){const p=expSpot(c[0],c[2],6,13,undefined,used)||expSpot(c[0],c[2],6,24,undefined,used);if(!p)return no();used.push(p);}
    for(const p of used){m.pts.push(p[0],p[1],p[2],0);ed.push(bIdx(p[0],p[1],p[2]),B.NEST);}
  }else if(o.k==='mast'){
    const used=[c];
    for(const b of o.b2||[]){const p=expSite(b);if(!p||used.some(q=>Math.hypot(q[0]-p[0],q[2]-p[2])<12))return no();used.push(p);}
    if(used.length<3)return no();
    for(const p of used){
      m.pts.push(p[0],p[1],p[2],0);ed.push(bIdx(p[0],p[1],p[2]),B.MAST);
      for(let k=1;k<=3;k++)ed.push(bIdx(p[0],p[1]+k,p[2]),B.METAL);
    }
  }else{
    m.pts.push(c[0],c[1],c[2],0);                                    /* Ausgangsort: hier erscheinen Elite und Boss (auch nach dem Laden) */
    if(o.k==='geode')ed.push(bIdx(c[0],c[1],c[2]),B.GEODE);
    else if(o.k==='bounty'){
      m.ty=pickRandom(EXP_BOUNTY[o.lv-1]);
      m.nm=pickRandom(EXP_NAME[0])+pickRandom(EXP_NAME[1])+' '+pickRandom(EXP_NAME[2]);
      m.tr=rndShuffle(Object.keys(EXP_TRAITS),Math.random).slice(0,2);
    }else if(o.k==='boss')m.ty=BOSS_ORDER[(worldSeed+X.day)%BOSS_ORDER.length];
  }
  X.act=m;X.offers=X.offers.filter(q=>q!==o);
  Object.assign(EXP,{ne:[],el:null,gd:0,mg:[],wv:0});
  if(ed.length)emitEv('edits',{l:ed});
  expSync();
  emitEv('banner',{a:MISSIONS[m.k].name.toUpperCase(),b:BIOMES[m.bio].name+' · Gefahrenstufe '+m.lv+' · folge der Marke',ms:3200,s:'horn'});
  return true;
}
/* Ziel erreicht: zurück ins Lager, die Belohnung gibt es an der Tafel */
function expGoal(m,text){
  m.st='back';m.by=0;
  if(m.k==='mast'&&m.dn&&m.d0===G.exp.day&&!expNight())m.dbl=1;
  expSync();
  emitEv('banner',{a:'ZIEL ERREICHT',b:(text?text+' · ':'')+(m.dbl?'vor der Nacht geschafft: doppelte Belohnung · ':'')+'Belohnung an der Auftragstafel',ms:3600,s:'clear'});
}
function expComplete(m){
  const X=G.exp,r0=X.rank;
  X.rep=Math.min(999,X.rep+m.rep);X.rank=rankOf(X.rep);X.n++;X.act=null;G.wave=X.rank;
  if(m.bp&&!X.bp.includes(m.bp))X.bp.push(m.bp);
  if(G.bossId&&EXP.el&&G.bossId===EXP.el.id)G.bossId=0;
  if(m.k==='boss')X.fin=1;
  expSync();
  emitEv('mission',{t:'done',m:{id:m.id,k:m.k,bio:m.bio,lv:m.lv,rep:m.rep,sh:m.sh,rs:m.rs,bp:m.bp,dbl:m.dbl}});
  if(X.rank>r0)emitEv('banner',{a:'RANG '+X.rank,b:'Neu: '+RANKS[X.rank-1].text,ms:3600,s:'rare'});
  if(m.k==='boss')emitEv('mission',{t:'fin'});
  if(SET.autosave)saveGame('auto',true);
}
/* Zielblöcke und Knoten eines Auftrags wegräumen */
function expClear(m){
  const ed=[];
  for(let i=0;i+3<m.pts.length;i+=4){
    const x=m.pts[i],y=m.pts[i+1],z=m.pts[i+2];
    if(m.k==='nest'){if(getB(x,y,z)===B.NEST)ed.push(bIdx(x,y,z),0);if(EXP.ne[i>>2])EXP.ne[i>>2].dead=true;}
    else if(m.k==='geode'){if(getB(x,y,z)===B.GEODE)ed.push(bIdx(x,y,z),0);}
    else if(m.k==='mast'&&!m.pts[i+3]&&getB(x,y,z)===B.MAST){
      ed.push(bIdx(x,y,z),0);
      for(let k=1;k<=3;k++)if(getB(x,y+k,z)===B.METAL)ed.push(bIdx(x,y+k,z),0);
    }
  }
  if(ed.length)emitEv('edits',{l:ed});
  if(EXP.el&&G.bossId===EXP.el.id)G.bossId=0;
  Object.assign(EXP,{ne:[],el:null,gd:0,mg:[],wv:0});
}
function expFail(why){
  const m=G.exp.act;
  if(!m)return;
  expClear(m);
  G.exp.act=null;
  expSync();
  emitEv('banner',{a:'AUFTRAG GESCHEITERT',b:why+' · die Belohnung ist weg',ms:3600,s:'deny'});
}
/* Gegner am Auftragsziel: n Stück rund um einen Punkt (in engem Gelände mit wachsendem Abstand) */
function expGroup(m,n,x,y,z,rad){
  for(let i=0;i<n;i++){
    const ty=pickRandom(EXP_BROOD[m.lv-1]);
    for(let k=0;k<3;k++)if(spawnAround(ty,x,y,z,1,rad+k*2,false)){enemies[enemies.length-1].exK=1;break;}
  }
}
/* Gegner 22–38 m von einem Ziel, aber nie im Lager */
function expSpawn(type,t,elite,tag){
  for(let i=0;i<4;i++){
    const p=findSpawnSpot(type,[t]);
    if(!p||expCampD(p[0],p[2])<EXP_CAMP_R)continue;
    const e=makeEnemy(type,p[0],p[1],p[2],elite);
    e[tag]=1;enemies.push(e);
    emitEv('fx',{k:'spawn',x:e.x,y:r2(e.y+e.hh/2),z:e.z});
    return e;
  }
  return null;
}
function expTick(m,dt){
  const n=m.pts.length>>2;
  switch(m.k){
    case 'nest':{
      let ch=false;
      for(let i=0;i<n;i++){
        if(m.pts[i*4+3])continue;
        const x=m.pts[i*4],y=m.pts[i*4+1],z=m.pts[i*4+2];
        let e=EXP.ne[i];
        if(e&&!e.dead&&!enemies.includes(e))e=EXP.ne[i]=null;
        if(e&&!e.dead)continue;
        if(!e&&getB(x,y,z)===B.NEST){                                /* (wieder) besetzen – nach dem Laden sitzen die Knoten erneut auf ihren Blöcken */
          e=EXP.ne[i]=makeEnemy('nest',x+.5,y+1,z+.5,false,0);
          e.hp=e.maxHp=ENEMY.nest.hp*(1+.3*(m.lv-1))*(1+.5*(playerCount()-1));e.t2=5;
          enemies.push(e);
          continue;
        }
        m.pts[i*4+3]=1;m.prog++;ch=true;EXP.ne[i]=null;
        if(getB(x,y,z)===B.NEST)emitEv('edits',{l:[bIdx(x,y,z),0]});
        if(m.prog<n)emitEv('banner',{a:'BRUTKNOTEN ZERSTÖRT',b:m.prog+' von '+n,ms:2200,s:'combo'});
      }
      if(m.prog>=n)expGoal(m,'Das Nest ist ausgeräuchert');
      else if(ch)expSync();
      break;
    }
    case 'bounty':case 'boss':{
      const boss=m.k==='boss';
      if(m.st==='go'){
        if(!expNearP(m.x,m.z,45))break;
        const D=ENEMY[m.ty],e=makeEnemy(m.ty,m.x,m.y+(D.fly?8:0),m.z,!boss,boss?(BIOMES[m.bio].variant||0):undefined);
        if(!boss){
          e.hp=e.maxHp=e.hp*(1+.25*m.lv)*(m.tr.includes('armor')?1.5:1);
          if(m.tr.includes('swift'))e.speed*=1.3;
          e.exHp=e.hp;e.exHit=time;e.exT=8;
        }
        enemies.push(e);EXP.el=e;G.bossId=e.id;m.st='fight';
        emitEv('fx',{k:'roar',x:r2(e.x),y:r2(e.y),z:r2(e.z)});
        emitEv('banner',{a:(boss?enemyLabel(m.ty,e.v,false):m.nm).toUpperCase(),b:boss?'Der Boss stellt sich':m.tr.map(k=>EXP_TRAITS[k]).join(' · '),ms:3200,s:'boss'});
        break;
      }
      if(m.st!=='fight')break;
      const e=EXP.el;
      if(!e||(!e.dead&&!enemies.includes(e))){                       /* verschwunden: zeigt sich am Ausgangsort neu */
        m.st='go';EXP.el=null;
        if(n){m.x=m.pts[0]+.5;m.y=m.pts[1];m.z=m.pts[2]+.5;}
        break;
      }
      if(e.dead){
        EXP.el=null;
        if(boss){expComplete(m);break;}
        spawnLoot([{k:'weapon',w:{id:pickRandom(['rifle','shotgun','sniper','rocket','plasma']),rar:2,affix:pickRandom(Object.keys(AFFIX)),lvl:0}}],
          clamp(m.x,1,WX-1),clamp(m.y,1,WY)+1,clamp(m.z,1,WZ-1));
        expGoal(m,m.nm+' ist gefallen');
        break;
      }
      m.x=e.x;m.y=e.y;m.z=e.z;
      if(G.bossId!==e.id)G.bossId=e.id;
      if(boss)break;
      if(e.hp<e.exHp)e.exHit=time;
      if(m.tr.includes('heal')&&time-e.exHit>3)e.hp=Math.min(e.maxHp,e.hp+e.maxHp*.02*dt);
      e.exHp=e.hp;
      if(m.tr.includes('call')&&(e.exT-=dt)<=0){
        e.exT=12;
        emitEv('fx',{k:'screech',x:r2(e.x),y:r2(e.y),z:r2(e.z)});
        expGroup(m,2,e.x,e.y,e.z,2.6);
      }
      break;
    }
    case 'geode':{
      if(m.st==='go'){
        if(!EXP.gd&&expNearP(m.x,m.z,30)){EXP.gd=1;expGroup(m,2+m.lv,m.x,m.y,m.z,4.5);}
        break;
      }
      if(m.st!=='carry')break;
      const v=expView(m.by),bd=EXP.camp.bd;
      if(!v){expFail('Der Träger hat das Spiel verlassen');break;}
      if((v.fl&FLAG.DEAD)&&!(v.fl&FLAG.DOWN)){expFail('Der Träger ist gefallen');break;}
      m.x=v.x;m.y=v.y;m.z=v.z;
      if(bd&&Math.hypot(v.x-bd[0]-.5,v.z-bd[2]-.5)<7){expGoal(m,'Der Kristall ist im Lager');break;}
      m.t-=dt;
      if(m.t>0||expCampD(v.x,v.z)<EXP_CAMP_R+14)break;
      m.t=15-m.lv*2;                                                 /* Hinterhalt: ein Trupp voraus auf dem Weg zum Lager */
      const dx=EXP.camp.x-v.x,dz=EXP.camp.z-v.z,d=Math.hypot(dx,dz)||1,s=rr(-7,7);
      const px=clamp(v.x+dx/d*15-dz/d*s,3,WX-3),pz=clamp(v.z+dz/d*15+dx/d*s,3,WZ-3);
      if(expCampD(px,pz)<EXP_CAMP_R)break;
      expGroup(m,1+m.lv,px,groundFeet(Math.floor(px),Math.floor(pz)),pz,3.5);
      emitEv('msg',{to:m.by,t:'Hinterhalt voraus!'});
      break;
    }
    case 'drop':{
      if(m.st==='go'){
        if(!expNearP(m.x,m.z,10))break;
        m.st='hold';m.t=0;m.lim=EXP_DROP.lim;EXP.wv=3;
        emitEv('banner',{a:'ABWURFZONE',b:'Halte den Platz '+m.need+' Sekunden – bleib im Kreis',ms:3000,s:'horn'});
        break;
      }
      if(m.st!=='hold')break;
      if(expNearP(m.x,m.z,EXP_DROP.r))m.t+=dt;
      m.lim-=dt;EXP.wv-=dt;
      if(m.t>=m.need){
        addProj('supply',m.x,WY+26,m.z,0,-9,0,{auth:true,team:'e'});
        emitEv('proj',{k:'supply',p:[r2(m.x),WY+26,r2(m.z)],v:[0,-9,0],by:0});
        expGoal(m,'Die Versorgungskiste ist im Anflug');
        break;
      }
      if(m.lim<=0){expFail('Die Zeit an der Abwurfzone ist abgelaufen');break;}
      if(EXP.wv>0||enemies.length>=34)break;
      EXP.wv=EXP_DROP.gap;                                           /* kleine Welle rund um den Platz */
      for(let i=1+m.lv+playerCount();i>0;i--)expSpawn(pickRandom(EXP_BROOD[m.lv-1]),{x:m.x,y:m.y,z:m.z},false,'exK');
      break;
    }
    case 'mast':
      for(let i=0;i<n;i++){                                          /* jeder Mast hat Wachen, die sich beim Näherkommen zeigen */
        if(m.pts[i*4+3]||EXP.mg[i]||!expNearP(m.pts[i*4]+.5,m.pts[i*4+2]+.5,28))continue;
        EXP.mg[i]=1;expGroup(m,1+m.lv,m.pts[i*4]+.5,m.pts[i*4+1],m.pts[i*4+2]+.5,5);
      }
      break;
  }
}
REQ.mTake=(d,from)=>{
  const X=G.exp;
  if(!rule('missions')||X.act||!Number.isInteger(d.i)||!X.offers[d.i]||!expAt(from,'bd'))return;
  expBegin(X.offers[d.i],from);
};
REQ.mDone=(d,from)=>{
  const m=G.exp.act;
  if(rule('missions')&&m&&m.st==='back'&&expAt(from,'bd'))expComplete(m);
};
REQ.mQuit=()=>{if(rule('missions')&&G.exp.act)expFail('Auftrag abgebrochen');};
/* E an Funkmast oder Kristall */
REQ.mUse=(d,from)=>{
  const m=G.exp.act,v=expView(from);
  if(!rule('missions')||!m||!v||(v.fl&FLAG.DEAD)||!Number.isInteger(d.x)||!Number.isInteger(d.y)||!Number.isInteger(d.z))return;
  if(Math.hypot(d.x+.5-v.x,d.y-v.y,d.z+.5-v.z)>8)return;
  const t=getB(d.x,d.y,d.z);
  if(m.k==='geode'&&m.st==='go'&&t===B.GEODE){
    emitEv('edits',{l:[bIdx(d.x,d.y,d.z),0]});
    m.st='carry';m.by=from;m.t=4;m.x=v.x;m.y=v.y;m.z=v.z;
    expSync();
    emitEv('banner',{a:'KRISTALL GEBORGEN',b:'Trag ihn ins Lager – kein Sprint, kein Dash',ms:3000,s:'rare'});
  }else if(m.k==='mast'&&t===B.MAST){
    for(let i=0;i+3<m.pts.length;i+=4){
      if(m.pts[i]!==d.x||m.pts[i+1]!==d.y||m.pts[i+2]!==d.z||m.pts[i+3])continue;
      m.pts[i+3]=1;m.prog++;
      const ed=[bIdx(d.x,d.y,d.z),B.MASTON];
      if(getB(d.x,d.y+4,d.z)===B.AIR)ed.push(bIdx(d.x,d.y+4,d.z),B.LAMP);
      emitEv('edits',{l:ed});
      if(m.prog>=m.pts.length>>2)expGoal(m,'Alle Masten senden');
      else{expSync();emitEv('banner',{a:'FUNKMAST SENDET',b:m.prog+' von '+(m.pts.length>>2),ms:2400,s:'combo'});}
      break;
    }
  }
};
/* Abrechnung bei jedem Spieler: Splitter und Rohstoffe gehören jedem einzeln, Ruf und Baupläne allen */
function expReward(o){
  const m=expCleanOffer(o);
  if(!m)return;
  const k=o.dbl?2:1;
  if(m.sh)addShards(m.sh*k);
  if(m.rs)addRes(m.rs[0],m.rs[1]*k);
  gainXp(40+30*m.lv);
  sfx('rare');
  toast(MISSIONS[m.k].name+' erfüllt: +'+m.rep+' Ruf'+(m.bp?' · Bauplan «'+expBpName(m.bp)+'» liegt an der Werkbank':''));
  fire('missionDone',m);
}
/* Gewölbe (#11): geräumt = 3 Ruf und ein Bauplan */
on('vaultCleared',()=>{
  if(!rule('missions')||!isAuth())return;
  const X=G.exp,r0=X.rank,bp=expNextBp(X.offers);
  X.rep=Math.min(999,X.rep+3);X.rank=rankOf(X.rep);G.wave=X.rank;
  if(bp)X.bp.push(bp);
  expSync();
  emitEv('banner',{a:'GEWÖLBE GERÄUMT',b:'+3 Ruf'+(bp?' · Bauplan «'+expBpName(bp)+'»':''),ms:3600,s:'rare'});
  if(X.rank>r0)emitEv('banner',{a:'RANG '+X.rank,b:'Neu: '+RANKS[X.rank-1].text,ms:3600,s:'rare'});
});

/* ---------- Taktgeber der umherstreifenden Gegner (Host) ----------
   Budget je Spieler = (2 + Rang) · (1 + 2 · Glück) · (nachts 2), Glück wie beim Beuteglück aus Abstand zur Kartenmitte und Rang.
   Gezählt wird, was im Umkreis von 70 m schon lebt (auch Auftragsgegner). Im Lager (25 m) erscheint nichts. */
function expRoam(dt){
  EXP.roamT-=dt;
  if(EXP.roamT>0)return;
  const night=expNight(),X=G.exp,live=frameTargets.filter(t=>!t.dead);
  EXP.roamT=night?2.4:3.8;
  if(!live.length)return;
  for(const e of enemies){                                           /* abgehängte Streuner verschwinden, statt dem Spieler nachzureisen */
    if(!e.exR||e.dead)continue;
    e.exL=live.some(t=>Math.hypot(t.x-e.x,t.z-e.z)<75)?0:(e.exL|0)+1;
    if(e.exL>=2)e.dead=true;
  }
  const types=[];
  for(let i=0;i<X.rank&&i<EXP_ROAM.length;i++)types.push(...EXP_ROAM[i]);
  if(night)types.push('phantom');
  const weights=types.map(t=>(WAVE_WEIGHT[t]||1)*(t==='phantom'?3:1));
  for(const t of live){
    if(enemies.length>=34||expCampD(t.x,t.z)<EXP_CAMP_R)continue;
    const luck=clamp(Math.hypot(t.x-WX/2,t.z-WZ/2)/170+G.wave*.015,0,.6),budget=(2+X.rank)*(1+luck*2)*(night?2:1);
    let cost=0;
    for(const e of enemies)if(!e.dead&&e.type!=='nest'&&!ENEMY[e.type].boss&&Math.hypot(e.x-t.x,e.z-t.z)<70)cost+=ENEMY[e.type].cost*(e.elite?2:1);
    if(cost>=budget)continue;
    const ty=types[weightedIndex(weights)],D=ENEMY[ty],e=expSpawn(ty,t,!D.pack&&Math.random()<.03*X.rank,'exR');
    if(!e||!D.pack)continue;
    for(let k=1;k<D.pack;k++)if(spawnAround(ty,e.x,e.y,e.z,1,1.6,false))enemies[enemies.length-1].exR=1;
  }
}
ENEMY_AI.nest=(e,t,dt)=>{
  e.lostT=-1e9;e.kx=e.kz=e.vx=e.vy=e.vz=0;e.slowT=0;e.phase+=dt*2;      /* ortsfest: weder Rückstoss noch «verirrt» */
  if(e.burnT>0){                                                     /* Feuer macht doppelten Schaden: Brennen und Feuerflächen zählen ein zweites Mal */
    let x=10+e.maxHp*.008;
    for(const f of fires)if(f.by!==0&&Math.hypot(f.x-e.x,f.z-e.z)<f.r+e.hw){x+=FIRE.dps*f.m;break;}
    damageEnemy(e,x*dt,false,0,0,e.burnBy,0);
    if(e.dead)return;
  }
  const m=G.exp.act;
  if(!rule('missions')||!m||m.k!=='nest')return;
  e.t2-=dt;
  if(e.t2>0||Math.hypot(t.x-e.x,t.z-e.z)>36)return;
  e.t2=9.5-1.5*m.lv;
  let kids=0;
  for(const q of enemies)if(q.exK&&!q.dead)kids++;
  if(kids>=(2+m.lv)*Math.max(1,m.pts.length>>2)||enemies.length>=38)return;
  e.atk=1;
  emitEv('fx',{k:'spit',x:r2(e.x),y:r2(e.y),z:r2(e.z)});
  expGroup(m,1,e.x,e.y,e.z,2.4);
};
on('updateAuth',dt=>{
  if(!rule('missions'))return;
  const X=G.exp;
  G.wave=X.rank;
  if(G.dayT<EXP.pd-.5){                                              /* Morgen: drei neue Aufträge */
    X.day++;expRollOffers();expSync();
    emitEv('banner',{a:'TAG '+X.day,b:'Drei neue Aufträge hängen an der Tafel',ms:3200,s:'clear'});
  }
  EXP.pd=G.dayT;
  expRoam(dt);
  for(const e of enemies){                                           /* Giftmunition: Schaden über Zeit */
    if(!(e.poisT>0)||e.dead)continue;
    e.poisT-=dt;e.poisK=(e.poisK||0)-dt;
    if(e.poisK<=0){e.poisK=.5;damageEnemy(e,4+e.maxHp*.004,false,0,0,e.poisBy|0,0);}
  }
  if(X.act)expTick(X.act,dt);
});
on('start',fromSave=>{
  if(!rule('missions'))return;
  EXP.pd=G.dayT;
  if(!isAuth())return;
  if(!fromSave)expRollOffers();
  G.wave=G.exp.rank;
  expSync();
});
/* Nacht: 50 % mehr Splitter aus Kills · Varianten-Gegner lassen den Rohstoff ihres Bioms fallen (nur Host, nur Expedition) */
on('kill',d=>{
  if(!rule('missions')||!isAuth()||!has(ENEMY,d.ty))return;
  const D=ENEMY[d.ty],items=[],rk=RES_VARIANT[d.v|0];
  if(expNight()){
    const x=(D.boss?50:(d.el?8:.5*(1+Math.round(D.cost*.8))))*.5,n=Math.floor(x)+(Math.random()<x%1?1:0);
    if(n>0)items.push({k:'shard',n});
  }
  if(rk&&(d.el||Math.random()<.45))items.push({k:'res',b:rk,n:d.el?2:1});
  if(items.length)spawnLoot(items,clamp(d.x,1,WX-1),clamp(d.y,1,WY)+.6,clamp(d.z,1,WZ-1));
});

/* ---------- Rohstoffe: Abbau, Beute, Beutel ---------- */
on('harvest',(pos,t)=>{
  if(!rule('missions'))return;
  const x=pos[0],y=pos[1],z=pos[2];
  let k='',p=1;
  if(t===B.CRYSTAL)k='dust';
  else if(t===B.ICE){k='frost';p=.35;}
  else if(t===B.CACTUS){k='fiber';p=.6;}
  else if(t===B.LOG&&biomeAt(x,z)===BIOME.AUTUMN){k='resin';p=.5;}
  else if(t===B.BASALT){
    for(const n of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]])if(getB(x+n[0],y+n[1],z+n[2])===B.LAVA)k='ember';
  }
  if(k&&Math.random()<p)addRes(k,1);
});
addMod('lootValid',(ok,it)=>ok||(it.k==='res'&&(it.b==='bag'||(has(RESOURCES,it.b)&&it.n>0&&it.n<=99))));
addMod('lootCan',(v,l)=>l.k==='res'&&l.b==='bag'?l.o===NET.id:v);      /* der Beutel gehört dem, der ihn verloren hat */
addMod('pickOk',(ok,l,from)=>ok&&!(l.k==='res'&&l.b==='bag'&&l.o!==from));
addMod('lootApply',(done,l)=>{
  if(done||l.k!=='res')return done;
  if(l.b!=='bag')addRes(l.b,l.n);
  else if(l.o===NET.id&&l.c&&typeof l.c==='object'){
    for(const k of RES_ORDER)addRes(k,clamp(l.c[k]|0,0,99),true);
    popup('Beutel geborgen','mat');sfx('rare');delMarker('exbag');
  }
  return true;
});
addMod('lootDraw',(done,l,y)=>{
  if(done||l.k!=='res')return done;
  if(l.b==='bag'){
    const yy=l.y+.3+Math.sin(time*2+l.id)*.03;
    boxYP(batOpaque,l.x,yy,l.z,.5,.46,.42,[.46,.33,.20],l.id,0);boxYP(batOpaque,l.x,yy+.3,l.z,.3,.16,.26,[.36,.25,.15],l.id,0);
    boxYP(batOpaque,l.x,yy+.2,l.z,.54,.06,.46,[.85,.70,.30],l.id,0);boxAA(batGlow,l.x,l.y+1.7,l.z,.06,3.4,.06,[.22,.17,.06],.5);
    return true;
  }
  const R=RESOURCES[l.b],c=R?R.col:COL.white,sp=l.age*2.4+l.id;
  boxYP(batOpaque,l.x,y,l.z,.24,.24,.24,[c[0]*.8,c[1]*.8,c[2]*.8],sp,.6,.3);
  boxYP(batGlow,l.x,y,l.z,.34,.34,.34,[c[0]*.12,c[1]*.12,c[2]*.12],sp,.6,.3);
  boxAA(batGlow,l.x,l.y+.85,l.z,.05,1.7,.05,[c[0]*.14,c[1]*.14,c[2]*.14],.35);
  return true;
});
REQ.mBag=(d,from)=>{
  const v=expView(from),c={};
  let n=0;
  if(!rule('missions')||!v||!d.c||typeof d.c!=='object'||time-(EXP.bagT.get(from)||-99)<8)return;
  for(const k of RES_ORDER){const q=clamp(d.c[k]|0,0,99);if(q){c[k]=q;n+=q;}}
  if(!n)return;
  EXP.bagT.set(from,time);
  spawnLoot([{k:'res',b:'bag',n,c,o:from,t:EXP_BAG_T,vx:0,vy:2,vz:0}],clamp(v.x,1,WX-1),clamp(v.y,1,WY)+.4,clamp(v.z,1,WZ-1));
};
on('playerLeave',id=>EXP.bagT.delete(id));

/* ---------- Tod: Wiedereinstieg im Lager, 25 % der Splitter weg, Rohstoffe als Beutel am Todesort ---------- */
addMod('respawnT',v=>rule('missions')?10:v);
on('died',()=>{
  if(!rule('missions'))return;
  const lost=Math.floor(PR.shards*.25),c={};
  let n=0;
  EXP.deaths++;PR.shards-=lost;
  for(const k of RES_ORDER)if(inv.res[k]>0){c[k]=inv.res[k];n+=inv.res[k];}
  if(n){
    request('mBag',{c});inv.res={};
    setMarker('exbag',{x:P.x,y:P.y+1.2,z:P.z,text:'Dein Beutel',col:'#e0b060',until:time+EXP_BAG_T,edge:true});
  }
  toast('Gefallen: −'+lost+' ◆'+(n?' · deine Rohstoffe liegen 5 Minuten als Beutel am Todesort':'')+' · Wiedereinstieg im Lager');
});
on('respawn',()=>{
  if(!rule('missions'))return;
  const s=EXP.camp.sp;
  P.x=s[0]+.5;P.z=s[1]+.5;P.y=surfaceFeet(s[0],s[1])+.05;P.vx=P.vy=P.vz=0;
});

/* ---------- Kristall tragen, Schutztränke, Spezialmunition ---------- */
addMod('flags',v=>EXP.carry?v|FLAG.CARRY:v);
addMod('moveSpeed',v=>{
  if(EXP.carry&&P.sprinting&&!expDroneHelps())v*=5.2/7.6;            /* Träger sprintet nicht */
  if(P.slowT>0&&buffOn('cward'))v/=.6;
  return v;
});
/* Feuerschutz: der Brandanteil des Schadens über Zeit entfällt (Feuerfläche, Lava, Nachbrennen) */
addMod('dmgIn',(v,self)=>{
  if(!self||P.dotT!==0||!buffOn('fward')||!(P.burnT>0||P.onLava))return v;
  let f=0;
  for(const q of fires)if(Math.hypot(q.x-P.x,q.z-P.z)<q.r&&Math.abs(q.y-P.y)<2.4){f=q.by===0?16:9;break;}
  return Math.max(0,v-(3+f*.5+(P.onLava?10:0)));
});
const expAmmoOk=id=>{const d=WEAPONS[id];return !!d&&(d.kind==='hit'||d.kind==='flame'||d.kind==='chain'||d.proj==='xbolt');};
on('shoot',inst=>{
  EXP.shot='';
  if(!inst||!(inst.ammoN>0)||!has(EXP_AMMO,inst.ammoT))return;
  EXP.shot=inst.ammoT;EXP.shotW=inst.id;
  if(--inst.ammoN<=0){inst.ammoN=0;popup(EXP_AMMO[inst.ammoT].name+' verbraucht','warn');inst.ammoT='';}
});
on('hit',(e,info)=>{
  if(!EXP.shot||!info.inst||info.inst.id!==EXP.shotW||info.blocked)return;
  request('sAmmo',{id:e.id,t:EXP.shot});
  burst(info.x,info.y,info.z,EXP.shot==='burn'?[1,.5,.1]:(EXP.shot==='slow'?[.6,.9,1]:[.5,.9,.3]),4,2.5,null,{em:1});
});
addMod('hitDmg',(v,e,info)=>e.type==='nest'&&info.inst&&(info.inst.id==='flame'||(EXP.shot==='burn'&&info.inst.id===EXP.shotW))?v*2:v);
/* Wirkung am Gegner entscheidet der Host – mit den Zuständen, die Waffen und Varianten heute schon setzen */
REQ.sAmmo=(d,from)=>{
  const e=enemies.find(q=>q.id===d.id);
  if(!rule('missions')||!e||e.dead||!has(EXP_AMMO,d.t))return;
  const boss=ENEMY[e.type].boss,V=VARIANTS[e.v];
  if(d.t==='burn')igniteEnemy(e,from,3);
  else if(d.t==='slow'){if(!(V&&V.immune==='frost'))e.slowT=Math.max(e.slowT||0,boss?1.5:3);}
  else if(!(V&&V.st==='poison')){e.poisT=Math.max(e.poisT||0,boss?2:4);e.poisBy=from;}      /* Gift-Gegner sind gegen Gift gefeit */
};
on('update',dt=>{
  if(!rule('missions')){EXP.carry=false;return;}
  const m=G.exp.act;
  EXP.carry=!!m&&m.k==='geode'&&m.st==='carry'&&m.by===NET.id;
  if(EXP.carry&&!expDroneHelps())P.dashCd=Math.max(P.dashCd,.25);       /* Träger dasht nicht */
  if(buffOn('fward'))P.burnT=0;
  if(buffOn('cward'))P.slowT=0;
  if(typeof ARS_LOOT!=='undefined')for(const w of ARS_LOOT)w[1]=0;       /* neue Waffen gibt es hier nur als Bauplan */
  for(const l of loot){                                              /* Beutel liegen 5 Minuten: das Alter läuft erst zum Schluss weiter */
    if(l.k!=='res'||l.b!=='bag')continue;
    if(!Number.isFinite(l.t)||l.t>EXP_BAG_T)l.t=Number.isFinite(l.t)?EXP_BAG_T:LOOT_LIFE-l.age;
    l.t-=dt;
    if(l.age>1)l.age=Math.max(1,LOOT_LIFE-l.t);
  }
});

/* ---------- Werkbank ---------- */
/* '' = lässt sich herstellen, sonst der Grund */
function expCraftWhy(R){
  for(const k in R.res)if((inv.res[k]|0)<R.res[k])return 'Zu wenig '+RESOURCES[k].name;
  for(const b in R.mats||{})if((inv.mats[b]|0)<R.mats[b])return 'Zu wenig '+MAT_NAMES[b];
  if(R.bp)return BLUEPRINTS[R.bp].have()?'Hast du schon':'';
  if(R.k==='molotov'&&(inv.throw.molotov|0)>=throwMax('molotov'))return 'Mehr Molotows kannst du nicht tragen';
  if(R.k==='frostg'&&(inv.throw.frost|0)>=throwMax('frost'))return 'Mehr Frostgranaten kannst du nicht tragen';
  if(R.k==='med'&&PR.med>=medMax())return 'Mehr Medikits kannst du nicht tragen';
  if(R.ammo&&!expAmmoOk(inv.cur))return 'Nimm zuerst eine Schusswaffe in die Hand';
  return '';
}
function expCraft(k){
  const R=RECIPES.find(q=>q.k===k),why=R?expCraftWhy(R):'?';
  if(why||P.dead){sfx('deny');if(why)toast(why);return false;}
  request('craft',{k});
  return true;
}
REQ.craft=(d,from)=>{
  const R=RECIPES.find(q=>q.k===d.k),X=G.exp;
  if(!rule('missions')||!R)return;
  if(!expAt(from,'bn')){emitEv('msg',{to:from,t:'Herstellen geht nur an der Werkbank im Lager'});return;}
  if(R.bp?!X.bp.includes(R.bp):X.rank<R.rank){emitEv('msg',{to:from,t:R.bp?'Dafür fehlt der Bauplan':'Erst ab Rang '+R.rank});return;}
  emitEv('craft',{to:from,k:R.k});
};
EV.craft=d=>{
  const R=RECIPES.find(q=>q.k===d.k);
  if(d.to!==NET.id||!rule('missions')||!R)return;
  if(expCraftWhy(R)){sfx('deny');return;}
  for(const k in R.res)inv.res[k]-=R.res[k];
  for(const b in R.mats||{})inv.mats[b]-=R.mats[b];
  const w=inv.weapons[inv.cur];
  if(R.bp)BLUEPRINTS[R.bp].give();
  else if(R.k==='molotov')addThrow('molotov',1);
  else if(R.k==='frostg')addThrow('frost',1);
  else if(R.k==='med')PR.med++;
  else if(R.ammo){w.ammoN=w.ammoT===R.ammo?Math.min(240,(w.ammoN|0)+60):60;w.ammoT=R.ammo;}
  else PR.buffs[R.k]=BUFF_TIME;
  sfx('upgrade');
  toast((R.bp?expBpName(R.bp)+' gebaut':R.name+' hergestellt')+(R.ammo?' · '+WEAPONS[w.id].name+': '+w.ammoN+' Schuss':''));
  expUi();
};

/* ---------- Spielstand ---------- */
on('save',o=>{
  if(!rule('missions'))return;
  const am={};
  for(const id in inv.weapons){const w=inv.weapons[id];if(w.ammoN>0&&has(EXP_AMMO,w.ammoT))am[id]=[w.ammoT,w.ammoN];}
  o.exp={s:expPack(),res:Object.assign({},inv.res),am,deaths:EXP.deaths};
});
on('restore',(o,old)=>{
  if(!rule('missions'))return;
  const d=o.exp&&typeof o.exp==='object'?o.exp:{},X=G.exp=expClean(d.s),m=X.act;
  inv.res={};
  if(d.res&&typeof d.res==='object')for(const k of RES_ORDER){const n=clamp(d.res[k]|0,0,99);if(n)inv.res[k]=n;}
  if(d.am&&typeof d.am==='object')for(const id in inv.weapons){
    const a=d.am[id];
    if(Array.isArray(a)&&has(EXP_AMMO,a[0])&&a[1]>0){inv.weapons[id].ammoT=a[0];inv.weapons[id].ammoN=clamp(a[1]|0,1,240);}
  }
  EXP.deaths=clamp(d.deaths|0,0,9999);EXP.ended=!!X.fin;
  G.wave=X.rank;
  if(!m)return;
  if(old){X.act=null;return;}                                        /* Welt neu erzeugt: die Zielblöcke gibt es nicht mehr */
  /* Gegner stehen nicht im Spielstand: Elite, Boss und Abwurfzone beginnen am Ziel neu; den Kristall trägt der Host weiter */
  if(m.st==='fight'||m.st==='hold'){
    m.st='go';m.t=0;m.lim=0;
    if(m.pts.length>=4){m.x=m.pts[0]+.5;m.y=m.pts[1];m.z=m.pts[2]+.5;}
  }
  if(m.st==='carry')m.by=NET.id;
});

/* ---------- Abschluss: Abrechnung und Bestenliste ---------- */
const expScore=()=>Math.max(0,Math.round((G.exp.rep*500+Math.max(0,3600-G.stats.time)*2-EXP.deaths*400)*rule('scoreMul')));
function expFinale(){
  if(EXP.ended)return;
  EXP.ended=true;
  if(NET.headless){toast('Expedition geschafft · Die Welt bleibt offen');return;}
  const keep=G.score;
  G.score=EXP.sc=expScore();EXP.place=addHighscore();G.score=keep;          /* Bestenliste zählt Ruf, Zeit und Tode, nicht die Kill-Punkte */
  showBanner('EXPEDITION GESCHAFFT','Der Boss ist gefallen',3000);sfx('clear');
  timers.push({t:3,fn:expShowEnd});
}
function expShowEnd(){
  if((state!=='playing'&&state!=='paused')||!UI.menu)return;
  if(!EXP.end){
    const sec=el('section','screen hidden'),card=el('div','card pane'),body=el('div','card-body');
    sec.dataset.screen='expEnd';EXP.end=body;
    card.append(body);sec.append(card);UI.menu.append(sec);
  }
  const X=G.exp,t=G.stats.time,row=el('div','row end'),go=el('button','btn btn-primary','Weiterspielen'),quit=el('button','btn','Zum Hauptmenü');
  go.addEventListener('click',()=>{sfx('ui');resumeGame();});
  quit.addEventListener('click',quitRun);
  row.append(quit,go);
  const rank=el('div','exp-endrank',EXP.place?'Platz '+EXP.place+' in der Bestenliste!':'');
  EXP.end.replaceChildren(el('h2','exp-endtitle','Expedition geschafft'),rank,makeTable(['',''],[
    ['Punkte',EXP.sc],['Rang',X.rank],['Ruf',X.rep],['Erfüllte Aufträge',X.n],['Tage',X.day],
    ['Spielzeit',Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')],['Tode',EXP.deaths],['Kills',G.kills],['Stufe',PR.lvl]]),
    el('p','muted','Punkte = Ruf × 500 + 2 je Sekunde unter einer Stunde − 400 je Tod. Die Welt bleibt offen: an der Tafel hängen weiter Aufträge.'),row);
  if(state==='playing')pauseGame();
  invOpen=false;
  showScreen('expEnd');
}

/* ---------- Tafel, Werkbank, Ziele: Taste E und Hinweise ---------- */
INTERACT.push(()=>{
  if(!rule('missions')||!look||look.t>4.6)return false;
  const t=getB(look.x,look.y,look.z);
  if(t===B.BOARD)openInventory('exm');
  else if(t===B.BENCH)openInventory('exb');
  else if(t===B.MAST||t===B.GEODE)request('mUse',{x:look.x,y:look.y,z:look.z});
  else return false;
  return true;
});
PROMPTS.push(input=>{
  if(!rule('missions')||!look||look.t>4.6)return '';
  const t=getB(look.x,look.y,look.z),m=G.exp.act;
  if(t===B.BOARD)return tapPrompt(input,'Auftragstafel','Auftragstafel'+(m&&m.st==='back'?'  ·  Belohnung abholen':(m?'':'  ·  '+G.exp.offers.length+(G.exp.offers.length===1?' Auftrag':' Aufträge'))));
  if(t===B.BENCH)return tapPrompt(input,'Werkbank');
  if(t===B.MAST)return tapPrompt(input,'Einschalten','Funkmast einschalten');
  if(t===B.GEODE)return tapPrompt(input,'Aufnehmen','Kristall aufnehmen');
  return '';
});
addMod('startBanner',t=>!rule('missions')?t:(G.exp.n?'Weiter geht es – Rang '+G.exp.rank+', Ruf '+G.exp.rep
  :'Wähle deinen ersten Auftrag an der Tafel beim Lager'));
addMod('waveSub',t=>rule('missions')?'Tag '+G.exp.day+(expNight()?' · Nacht – mehr Gegner, mehr Splitter':''):t);
addMod('waveLabel',t=>rule('missions')?'Rang '+G.exp.rank+' · Ruf '+G.exp.rep:t);

/* ---------- Anzeige: Auftrag oben in der Mitte, Zielmarken, Minikarte ---------- */
const expBioText=o=>o.k==='mast'&&o.b2?[o.bio].concat(o.b2).filter((b,i,l)=>l.indexOf(b)===i).map(b=>BIOMES[b].name).join(', '):BIOMES[o.bio].name;
function expRewardText(o){
  const a=['+'+o.rep+' Ruf'];
  if(o.bp)a.push('Bauplan: '+expBpName(o.bp));
  else if(o.sh)a.push('◆ '+o.sh);
  if(o.rs)a.push(o.rs[1]+' '+RESOURCES[o.rs[0]].name);
  return a.join('  ·  ');
}
const expTargetText=m=>m.k==='bounty'?m.nm:(m.k==='boss'?enemyLabel(m.ty,BIOMES[m.bio].variant||0,false):(m.k==='geode'?'Kristall':'Abwurfzone'));
function expProgText(m){
  if(m.st==='back')return 'Belohnung an der Auftragstafel abholen';
  switch(m.k){
    case 'nest':return 'Brutknoten '+m.prog+' / '+(m.pts.length>>2);
    case 'mast':return 'Funkmasten '+m.prog+' / '+(m.pts.length>>2)+(m.dn&&m.d0===G.exp.day&&!expNight()?' · vor der Nacht: doppelt':'');
    case 'geode':return m.st==='carry'?(m.by===NET.id?'Du trägst den Kristall ins Lager':'Begleite den Träger ins Lager'):'Kristall holen';
    case 'drop':return m.st==='hold'?'Halten '+Math.floor(clamp(m.t,0,m.need))+' / '+m.need+' s · noch '+Math.max(0,Math.ceil(m.lim))+' s Zeit':'Zur Abwurfzone';
    case 'bounty':return m.nm+(m.tr.length?' ('+m.tr.map(k=>EXP_TRAITS[k]).join(', ')+')':'');
    default:return expTargetText(m);
  }
}
function expMarkers(){
  const X=G.exp,m=X.act,bd=EXP.camp.bd,want=new Map();
  const add=(id,x,y,z,text,col)=>want.set(id,{x,y,z,text,col,edge:true});
  if(rule('missions')&&m){
    const C=EXP_COL[m.k];
    if(m.st==='back'){if(bd)add('exb',bd[0]+.5,bd[1]+1.4,bd[2]+.5,'Belohnung abholen','#b9f23a');}
    else if(m.k==='nest'||m.k==='mast'){
      for(let i=0;i+3<m.pts.length;i+=4)if(!m.pts[i+3])add('ex'+i,m.pts[i]+.5,m.pts[i+1]+(m.k==='mast'?4.6:2.7),m.pts[i+2]+.5,m.k==='mast'?'Funkmast':'Brutknoten',C);
    }else if(m.st==='carry'){
      if(m.by!==NET.id)add('ex0',m.x,m.y+2.7,m.z,'Kristallträger',C);
      if(bd)add('exb',bd[0]+.5,bd[1]+1.4,bd[2]+.5,'Kristall ins Lager','#b9f23a');
    }else add('ex0',m.x,m.y+(m.st==='fight'?ENEMY[m.ty].hh+1:2),m.z,expTargetText(m),C);
  }else if(rule('missions')&&bd&&X.offers.length&&Math.hypot(P.x-bd[0],P.z-bd[2])>14)add('exb',bd[0]+.5,bd[1]+1.4,bd[2]+.5,'Auftragstafel','#ffd23f');
  for(const [id,v] of want)setMarker(id,v);
  for(const id of EXP.mk)if(!want.has(id))delMarker(id);
  EXP.mk=new Set(want.keys());
}
on('hudSlow',()=>{
  const mis=rule('missions'),lab=UI.hWave&&UI.hWave.previousElementSibling,lt=mis?'Rang':'Welle';
  if(lab&&lab.textContent!==lt&&(mis||lab.textContent==='Rang'))lab.textContent=lt;
  expMarkers();
  if(EXP.ammoEl){
    const w=inv.weapons[inv.cur],on=mis&&w&&w.ammoN>0&&has(EXP_AMMO,w.ammoT);
    EXP.ammoEl.classList.toggle('hidden',!on);
    if(on){setTxt(EXP.ammoEl,EXP_AMMO[w.ammoT].name+' · '+w.ammoN);EXP.ammoEl.style.color=EXP_AMMO[w.ammoT].css;}
  }
  if(!mis)return;
  const X=G.exp,m=X.act,nx=RANKS[X.rank],pv=RANKS[X.rank-1];
  if(UI.hClock)setTxt(UI.hClock,UI.hClock.textContent.replace(/^Tag \d+/,'Tag '+X.day));      /* ein Tageszähler: der Tag beginnt am Morgen */
  const rows=[{text:'Rang '+X.rank+' · Ruf '+X.rep+(nx?' / '+nx.rep:''),col:'#ffd23f',bar:nx?(X.rep-pv.rep)/(nx.rep-pv.rep):1}];
  if(m){
    const r={text:MISSIONS[m.k].name+' · '+expProgText(m),col:m.st==='back'?'#b9f23a':EXP_COL[m.k]};
    if(m.k==='drop'&&m.st==='hold')r.bar=m.t/m.need;
    rows.push(r);
    if(EXP.carry)rows.push({text:expDroneHelps()?'Die Drohne trägt mit – Sprint und Dash frei':'Kein Sprint, kein Dash',col:'#ffc04a'});
  }else rows.push({text:X.offers.length?'Kein Auftrag – an der Tafel im Lager '+(X.offers.length===1?'hängt einer':'hängen '+X.offers.length):'Die Tafel ist leer – am Morgen gibt es neue Aufträge'});
  setModeHud(rows);
  const boss=m&&m.k==='bounty'&&m.st==='fight'&&G.bossId?m.nm:'';
  if(boss)setTxt(UI.bossName,boss.toUpperCase());
});
/* Ziele ausserhalb der Minikarte: Punkt am Rand in ihrer Richtung */
on('minimap',dot=>{
  if(!rule('missions'))return;
  for(const id of EXP.mk){
    const m=markers.get(id);
    if(!m)continue;
    const dx=m.x-P.x,dz=m.z-P.z,d=Math.hypot(dx,dz);
    if(d<60)continue;
    dot(P.x+dx/d*41,P.z+dz/d*41,'#000',8);dot(P.x+dx/d*41,P.z+dz/d*41,m.col,6);
  }
});
window.addEventListener('load',()=>{
  if(!UI.weaponBox)return;                                           /* initUI lief schon (21-main.js hängt früher am selben Ereignis) */
  EXP.ammoEl=el('div','hidden');EXP.ammoEl.id='expAmmo';
  UI.weaponBox.append(EXP.ammoEl);
});

/* ---------- Zeichnen: Brutknoten, Lichtsäulen der Ziele, Kreis der Abwurfzone, getragener Kristall ---------- */
ENEMY_DRAW.nest=e=>{
  const p=1+.07*Math.sin(time*4+e.id),hot=(e.atk||0)>.05?1:.55+.25*Math.sin(time*6+e.id),sk=[.42,.14,.24],dk=[.26,.08,.15];
  mBox(0,.42,0,1.05*p,.84,1.05*p,sk);mBox(0,.92,0,.66,.36*p,.66,dk);
  mBox(.36,.56,.36,.3,.3,.3,[1,.55,.2],0,hot);mBox(-.4,.4,.2,.26,.26,.26,[1,.5,.15],0,hot);mBox(.1,.7,-.44,.28,.28,.28,[1,.6,.25],0,hot);
  mBox(0,1.06,0,.24,.2,.24,[1,.7,.3],0,hot);
  for(let i=0;i<4;i++){const a=i*1.57+.5;mSeg(Math.cos(a)*.45,.3,Math.sin(a)*.45,Math.cos(a)*.95,-.9,Math.sin(a)*.95,.14,dk);}
};
function expDrawGeode(x,y,z){
  const k=.85+.15*Math.sin(time*5);
  boxYP(batOpaque,x,y,z,.3,.46,.3,[1,.78,.3],time*1.5,.3,1);
  boxYP(batGlow,x,y,z,.5,.66,.5,[.4*k,.27*k,.08*k],time*1.5,.3,1);
}
on('draw',far=>{
  if(!rule('missions'))return;
  for(const o of NET.players.values())if((o.fl&FLAG.CARRY)&&!(o.fl&FLAG.DEAD))expDrawGeode(o.x,o.y+2.85,o.z);      /* über dem Namensschild */
  const m=G.exp.act;
  if(!m||m.st==='back')return;
  const C=EXP_RGB[m.k],beam=(x,y,z)=>{if(camDist(x,y,z)<far+80)boxAA(batGlow,x,y+24,z,.2,48,.2,[C[0]*.3,C[1]*.3,C[2]*.3],1);};
  if(m.k==='nest'||m.k==='mast'){for(let i=0;i+3<m.pts.length;i+=4)if(!m.pts[i+3])beam(m.pts[i]+.5,m.pts[i+1],m.pts[i+2]+.5);}
  else if(m.st==='go'||m.st==='hold')beam(m.x,m.y,m.z);
  if(m.k!=='drop'||camDist(m.x,m.y,m.z)>90)return;
  const k=m.st==='hold'?.75+.25*Math.sin(time*5):.45;
  for(let i=0;i<32;i++){
    const a=i/32*6.283+time*.15,x=m.x+Math.cos(a)*EXP_DROP.r,z=m.z+Math.sin(a)*EXP_DROP.r;
    boxYP(batGlow,x,groundFeet(Math.floor(x),Math.floor(z))+.12,z,.7,.08,.22,[C[0]*k,C[1]*k,C[2]*k],-a,0,1);
  }
});

/* ---------- Inventar: Reiter «Aufträge» und «Werkbank» ---------- */
INV_TABS.splice(Math.max(0,INV_TABS.findIndex(t=>t[0]==='shop')),0,['exm','Aufträge'],['exb','Werkbank']);
function expCard(o,act){
  const M=MISSIONS[o.k],c=el('div','exp-card'),head=el('div','exp-chead'),pips=el('span','exp-pips');
  c.style.setProperty('--tc',EXP_COL[o.k]);
  for(let i=1;i<=3;i++)pips.append(el('i',i<=o.lv?'on':''));
  pips.title='Gefahrenstufe '+o.lv;
  head.append(iconLabel('b','',M.name,{nest:'creature',bounty:'mark',geode:'crystal',drop:'loot',mast:'bolt',boss:'curse'}[o.k]),pips);
  c.append(head,el('div','exp-meta',expBioText(o)+' · Gefahrenstufe '+o.lv),el('p','',act?expProgText(act):M.desc),el('div','exp-rew',expRewardText(o)));
  return c;
}
INV_EXTRA.exm={
  show:()=>rule('missions'),
  badge:()=>{const m=G.exp.act;return m&&m.st==='back'?'!':'';},
  render(body){
    const X=G.exp,m=X.act,here=expAt(NET.id,'bd'),nx=RANKS[X.rank],pv=RANKS[X.rank-1];
    const s1=el('section','inv-sec'),h1=el('div','inv-sechead'),rk=el('div','exp-rk'),bar=el('div','exp-bar'),fill=el('i'),lad=el('div','exp-ladder');
    h1.append(el('h3','inv-sectitle','Expedition'),el('div','inv-hint','Tag '+X.day+(expNight()?' · Nacht: doppelt so viele Gegner, dafür 50 % mehr Splitter aus Kills':'')+' · am Morgen hängen drei neue Aufträge aus'));
    fill.style.width=(nx?clamp((X.rep-pv.rep)/(nx.rep-pv.rep),0,1)*100:100).toFixed(0)+'%';bar.append(fill);
    rk.append(el('b','','Rang '+X.rank),bar,el('span','','Ruf '+X.rep+(nx?' / '+nx.rep:'')));
    RANKS.forEach((r,i)=>{
      const c=el('div','exp-step'+(i<X.rank?' on':''));
      c.append(el('b','',String(i+1)),el('span','',r.text),el('small','',r.rep+' Ruf'));
      lad.append(c);
    });
    s1.append(h1,rk,lad);
    const s2=el('section','inv-sec'),h2=el('div','inv-sechead');
    h2.append(el('h3','inv-sectitle','Aktiver Auftrag'));
    s2.append(h2);
    if(m){
      const c=expCard(m,m),row=el('div','exp-btns');
      if(m.st==='back')row.append(_invBtn(here?'inv-pri':'',here?'Belohnung abholen':'Belohnung gibt es an der Tafel',()=>{request('mDone',{});renderInventory();},!here));
      row.append(_invBtn('inv-ghost','Abbrechen',()=>{request('mQuit',{});renderInventory();}));
      c.append(row);s2.append(c);
    }else s2.append(el('p','inv-empty','Kein Auftrag angenommen.'));
    const s3=el('section','inv-sec'),h3=el('div','inv-sechead'),grid=el('div','exp-grid');
    h3.append(el('h3','inv-sectitle','An der Tafel'),el('div','inv-hint',here?'ein Auftrag zur selben Zeit':'Annehmen und abrechnen geht nur an der Auftragstafel im Lager'));
    X.offers.forEach((o,i)=>{
      const c=expCard(o),row=el('div','exp-btns');
      row.append(_invBtn(here&&!m?'inv-pri':'','Annehmen',()=>{request('mTake',{i});renderInventory();},!here||!!m));
      c.append(row);grid.append(c);
    });
    s3.append(h3,X.offers.length?grid:el('p','inv-empty','Die Tafel ist leer – am Morgen hängen neue Aufträge aus.'));
    body.append(s1,s2,s3);
  }
};
function expNeed(R){
  const w=el('div','exp-need');
  const chip=(name,have,need,css)=>{
    const c=el('span','exp-chip'+(have<need?' no':''),need+' '+name+'  ('+have+')');
    if(css)c.style.setProperty('--tc',css);
    w.append(c);
  };
  for(const k in R.res)chip(RESOURCES[k].name,inv.res[k]|0,R.res[k],RESOURCES[k].css);
  for(const b in R.mats||{})chip(MAT_NAMES[b],inv.mats[b]|0,R.mats[b]);
  return w;
}
INV_EXTRA.exb={
  show:()=>rule('missions'),
  render(body){
    const X=G.exp,here=expAt(NET.id,'bn'),w=inv.weapons[inv.cur];
    const s1=el('section','inv-sec'),h1=el('div','inv-sechead'),tiles=el('div','exp-res');
    h1.append(el('h3','inv-sectitle','Rohstoffe'),el('div','inv-hint','gehören dir allein · beim Tod bleiben sie 5 Minuten als Beutel liegen'));
    for(const k of RES_ORDER){
      const R=RESOURCES[k],n=inv.res[k]|0,t=el('div','exp-tile'+(n?'':' zero')),sw=pixelIcon(VARIANT_ICONS[RES_VARIANT.indexOf(k)]);
      t.append(sw,el('b','',String(n)),el('span','',R.name),el('small','',R.src));
      tiles.append(t);
    }
    s1.append(h1,tiles);
    const mk=(title,hint,list,empty)=>{
      const s=el('section','inv-sec'),h=el('div','inv-sechead'),grid=el('div','exp-grid');
      h.append(el('h3','inv-sectitle',title),el('div','inv-hint',hint));
      for(const R of list){
        const lock=!R.bp&&X.rank<R.rank,why=lock?'':expCraftWhy(R),c=el('div','exp-card'+(lock?' lock':'')),head=el('div','exp-chead'),row=el('div','exp-btns');
        head.append(iconLabel('b','',R.bp?expBpName(R.bp):R.name,lock?'lock':R.bp?'tool':'potion'));
        if(lock)head.append(el('span','exp-lock','ab Rang '+R.rank));
        c.append(head,el('p','',R.bp?'Bauplan – einmal bauen, bleibt dir erhalten':R.desc),expNeed(R));
        if(!lock){
          row.append(_invBtn(here&&!why?'inv-pri':'',why==='Hast du schon'?'Gebaut':(R.bp?'Bauen':'Herstellen'),()=>{expCraft(R.k);renderInventory();},!here||!!why));
          if(why&&why!=='Hast du schon')row.append(el('span','exp-why',why));
          c.append(row);
        }
        grid.append(c);
      }
      s.append(h,list.length?grid:el('p','inv-empty',empty));
      return s;
    };
    const am=w&&w.ammoN>0&&has(EXP_AMMO,w.ammoT)?' · in der Hand: '+EXP_AMMO[w.ammoT].name+' '+w.ammoN:'';
    body.append(s1,mk('Rezepte',(here?'Spezialmunition gilt für die Waffe in der Hand':'Herstellen geht nur an der Werkbank im Lager')+am,RECIPES.filter(R=>!R.bp),''),
      mk('Baupläne','Auftragsbelohnung ab Rang 2',RECIPES.filter(R=>R.bp&&X.bp.includes(R.bp)),'Noch kein Bauplan. Ab Rang 2 bietet jeder dritte Auftrag einen an.'));
  }
};
