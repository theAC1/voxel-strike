'use strict';
/* ---------------- Profil, Klassen, Freischaltungen (Issue #12) ----------------
   Profil     PROF liegt im Browser (LS.prof) und gilt für alle Modi: Marken, Freischaltungen, Erfolge, Zähler. Es ist nicht Teil
              eines Spielstands; Export und Import laufen über den Bildschirm «Profil» oder mit dem Schalter «Profil mitnehmen»
              über die Spielstand-Dateien (Ereignisse export/import).
   Klasse     PR.cls = Klasse des Laufs, PR.ablCd = Abklingzeit der Sonderfähigkeit. Gewählt wird nach dem Modus (Rechenwert
              modePick) bzw. vor dem Beitritt; die Wahl wartet in PF.next, bis giveStartKit() das Ereignis startKit auslöst.
              Ohne Wahl (Fortsetzen, Laden, Prüfläufe) gilt «Rekrut»: Start und Regeln wie ohne dieses Modul.
   Vorteile   laufen über Rechenwerte (price, headMul, mineSpeed, dashUse, viewBob, reviveT, enemyDmg), die Sonderfähigkeit über
              die Taste CLS.key und Wünsche an den Host: edits (Barrikade) · mark {l,t} · aura {t} · mheal {a} (Medikit des Sanitäters).
   Netz       Die Klasse reist gleich nach dem Beitritt als Wunsch cls {c,col}; der Host prüft und meldet allen die Liste cls {l}.
              (server.js reicht im Beitritt nur den Namen weiter.) Kaputte Werte werden beim Host zu Rekrut und Standardfarbe.
   Marken     Zähler je Lauf in PF.earn [Wellen, Bosse, Aufträge, Gewölbe]; abgerechnet wird bei 'over', beim Verlassen über das
              Pausenmenü und wenn der Host geht. PROF.paid merkt je Lauf, was schon bezahlt ist: ein Stand zahlt nie doppelt.
   Für andere Module: fire('missionDone') / fire('vaultCleared') schreiben Marken gut · clsOf(id) = Klasse eines Spielers ·
              Geräte melden ihren Preis als mod('price',kosten,{k:'dev_…',dev:true}) und bekommen so den Nachlass des Pioniers. */
LS.prof='voxelstrike.profile';

/* ---------- Tabellen ---------- */
const CLS={key:'KeyZ',cost:40,rank:[0,0,60,120],rankCd:.8,lockWave:4,
  mine:1.5,devCut:.8,headMul:1.15,armor:50,dashGap:.3,medR:5,
  wallW:5,wallH:2,markT:8,markT3:12,markMul:1.25,markR:90,auraT:6,auraHps:8,auraR:5,auraR3:7,adrT:6,adrRate:1.3,adrMove:1.2};
/* start/perk/abil = Texte für die Karten · abil.cd = Abklingzeit in s · abil.r3 = Verstärkung auf Rang 3 · free = ohne Marken wählbar */
const CLASSES={
  rekrut:{name:'Rekrut',tag:'RK',css:'#c3ccd6',free:true,start:'Hacke, Pistole und Granaten',perk:'Standardausrüstung ohne Klassenbonus',abil:null},
  pionier:{name:'Pionier',tag:'PI',css:'#ffb347',free:true,start:'1 Geschütz, 1 Baupaket',perk:'baut 50 % schneller ab · Geräte kosten 20 % weniger Splitter',
    abil:{name:'Sofort-Barrikade',short:'Barrikade',cd:45,desc:'gezackte Brustwehr mit Seitenflügeln und zwei Laternen',r3:'verstärkte Stahlplatten'}},
  sniper:{name:'Scharfschütze',tag:'SC',css:'#7fd4ff',start:'Präzisionsgewehr',perk:'+15 % Kopfschuss-Schaden · Visier wackelt nicht',
    abil:{name:'Markieren',short:'Markieren',cd:60,desc:'alle Gegner im Blickfeld 8 s durch Wände sichtbar und +25 % verwundbar',r3:'die Markierung hält 12 s'}},
  medic:{name:'Sanitäter',tag:'SA',css:'#7dff8a',start:'2 Medikits',perk:'Medikits heilen auch Mitspieler in 5 m zur Hälfte · hebt doppelt so schnell auf',
    abil:{name:'Heilfeld',short:'Heilfeld',cd:60,desc:'6 s lang 8 Leben pro Sekunde im Umkreis von 5 m',r3:'Umkreis 7 m, löscht Feuer und Gift'}},
  storm:{name:'Sturmsoldat',tag:'ST',css:'#ff6a5a',start:'Schrotflinte, 50 Schild',perk:'zwei Dash-Ladungen',
    abil:{name:'Adrenalin',short:'Adrenalin',cd:50,desc:'6 s lang 30 % schnelleres Feuern ohne Nachladen',r3:'dazu 20 % mehr Lauftempo'}}
};
const CLASS_ORDER=['rekrut','pionier','sniper','medic','storm'];
/* Farben der eigenen Figur im Mehrspieler; ohne Wahl gilt die Farbe aus der Spielernummer (TEAM_COLS) */
const COLORS=[
  {k:'karmin',name:'Karmin',css:'#dc2a36',rgb:[.86,.16,.21]},{k:'bernstein',name:'Bernstein',css:'#ffa81f',rgb:[1,.66,.12]},
  {k:'limette',name:'Limette',css:'#9eea33',rgb:[.62,.92,.2]},{k:'smaragd',name:'Smaragd',css:'#1aad73',rgb:[.1,.68,.45]},
  {k:'eis',name:'Eisblau',css:'#8cdbff',rgb:[.55,.86,1]},{k:'kobalt',name:'Kobalt',css:'#294de6',rgb:[.16,.3,.9]},
  {k:'violett',name:'Violett',css:'#8f4deb',rgb:[.56,.3,.92]},{k:'graphit',name:'Graphit',css:'#3d424d',rgb:[.24,.26,.3]}
];
/* Relikt-Pakete: kommen nur in den Pool (RELICS/RELIC_ORDER), wenn der Host das Paket besitzt – siehe profPacksSync() */
const RELIC_PACKS=[
  {id:'pack1',name:'Schmiede',relics:{
    overclock:{name:'Übertakt',      tag:'ÜT',cat:'atk',rar:1,max:3,desc:n=>'Schusswaffen feuern '+8*n+' % schneller'},
    drum:     {name:'Trommelmagazin',tag:'TM',cat:'atk',rar:0,max:3,desc:n=>'+'+20*n+' % Magazin'},
    steady:   {name:'Ruhige Hand',   tag:'RH',cat:'atk',rar:0,max:3,desc:n=>'+'+15*n+' % Kopfschuss-Schaden'},
    fuse:     {name:'Lange Lunte',   tag:'LL',cat:'atk',rar:1,max:2,desc:n=>'+'+20*n+' % Explosions- und Feuerschaden'},
    coup:     {name:'Gnadenstoss',   tag:'GS',cat:'atk',rar:3,max:2,desc:n=>'Treffer auf Gegner unter einem Viertel Leben machen '+50*n+' % mehr Schaden'},
    tithe:    {name:'Zehnt',         tag:'ZE',cat:'curse',rar:3,max:2,curse:true,desc:n=>'+'+100*n+' % Erfahrung',bad:n=>'Der Automat kostet '+25*n+' % mehr'}}},
  {id:'pack2',name:'Wanderer',relics:{
    bulwark:  {name:'Bollwerk',      tag:'BW',cat:'def',rar:0,max:3,desc:n=>'+'+25*n+' maximaler Schild'},
    hide:     {name:'Hornhaut',      tag:'HH',cat:'def',rar:3,max:2,desc:n=>'−'+12*n+' % erlittener Schaden'},
    pharmacy: {name:'Feldapotheke',  tag:'FA',cat:'def',rar:1,max:2,desc:n=>'+'+n+' Medikit tragbar, nach jeder Welle ein Medikit'},
    stride:   {name:'Leichtfuss',    tag:'LF',cat:'move',rar:0,max:3,desc:n=>'+'+6*n+' % Lauftempo'},
    burner:   {name:'Nachbrenner',   tag:'NB',cat:'move',rar:1,max:3,desc:n=>'Dash lädt '+15*n+' % schneller'},
    magnet:   {name:'Magnet',        tag:'MG',cat:'loot',rar:0,max:3,desc:n=>'Splitter fliegen aus '+(5+4*n)+' m heran, +'+10*n+' % Splitter'}}}
];
/* Freischaltungen. Grundsatz: Auswahl, keine rohe Stärke – keine erhöht Schaden oder Leben dauerhaft (Prüflauf profil.js).
   kind = class | rank | kit | shop | relics | color · need = Freischaltung, die vorher da sein muss */
const UNLOCKS=[];
for(const c of CLASS_ORDER){
  const C=CLASSES[c];
  if(!C.abil)continue;
  if(!C.free)UNLOCKS.push({id:'cls_'+c,kind:'class',cls:c,cost:CLS.cost,name:'Klasse '+C.name,desc:'Klasse wählbar'});
  UNLOCKS.push({id:'rank2_'+c,kind:'rank',cls:c,cost:CLS.rank[2],need:C.free?'':'cls_'+c,name:C.name+' Rang 2',desc:C.abil.name+': Abklingzeit −20 %'},
    {id:'rank3_'+c,kind:'rank',cls:c,cost:CLS.rank[3],need:'rank2_'+c,name:C.name+' Rang 3',desc:C.abil.name+': '+C.abil.r3});
}
UNLOCKS.push({id:'vorrat',kind:'kit',cost:30,name:'Startpaket «Vorrat»',desc:'Start mit 1 Medikit und 1 Splittergranate mehr – für jede Klasse; der Rekrut startet immer wie bisher'},
  {id:'shop',kind:'shop',cost:50,name:'Automat-Sortiment',desc:'Gleiter und Drohne stehen von Beginn an im Automaten statt erst ab Welle '+CLS.lockWave});
RELIC_PACKS.forEach((p,i)=>UNLOCKS.push({id:p.id,kind:'relics',pack:i,cost:40,name:'Relikt-Paket «'+p.name+'»',
  desc:'6 weitere Relikte im Hardcore-Pool, wenn du hostest oder allein spielst: '+Object.values(p.relics).map(r=>r.name).join(', ')}));
COLORS.forEach((c,i)=>UNLOCKS.push({id:'col_'+c.k,kind:'color',col:i,cost:15,name:'Farbe '+c.name,desc:'Farbe der eigenen Figur im Mehrspieler'}));
const UNLOCK_BY={};
for(const u of UNLOCKS)UNLOCK_BY[u.id]=u;

/* Erfolge: k = Zähler im Profil (PROF.cnt) · goal = Ziel · marks = Marken beim Erreichen
   best = der Zähler hält den besten Wert einer Runde (sonst die Summe über alle Runden) · bits = Zähler ist eine Bitmaske, es zählen die Bits */
const ACHIEVEMENTS=[
  {id:'kills1',name:'Erste Schritte',desc:'50 Gegner besiegen',k:'kills',goal:50,marks:5},
  {id:'kills2',name:'Veteran',desc:'500 Gegner besiegen',k:'kills',goal:500,marks:10},
  {id:'kills3',name:'Legion',desc:'2500 Gegner besiegen',k:'kills',goal:2500,marks:20},
  {id:'heads',name:'Augenmass',desc:'100 Gegner per Kopfschuss besiegen',k:'heads',goal:100,marks:10},
  {id:'headwave',name:'Zehn auf einen Streich',desc:'10 Kopfschuss-Kills in einer Welle',k:'headWave',goal:10,marks:10,best:1},
  {id:'airkills',name:'Luftakrobat',desc:'25 Gegner aus der Luft besiegen',k:'airKills',goal:25,marks:10},
  {id:'longkills',name:'Weitblick',desc:'25 Gegner aus über 45 m besiegen',k:'longKills',goal:25,marks:10},
  {id:'combo',name:'Im Rausch',desc:'eine Kombo von 20 Kills',k:'combo',goal:20,marks:10,best:1},
  {id:'multi',name:'Vierfachkill',desc:'4 Gegner kurz nacheinander besiegen',k:'multi',goal:4,marks:10,best:1},
  {id:'turretkills',name:'Feuer frei',desc:'100 Gegner fallen durch Geschütze',k:'turretKills',goal:100,marks:10},
  {id:'wave5',name:'Angekommen',desc:'Welle 5 überstehen',k:'wave',goal:5,marks:5,best:1},
  {id:'wave10',name:'Durchhalter',desc:'Welle 10 überstehen',k:'wave',goal:10,marks:10,best:1},
  {id:'wave15',name:'Wellenbrecher',desc:'Welle 15 überstehen',k:'wave',goal:15,marks:15,best:1},
  {id:'wave20',name:'Unbeugsam',desc:'Welle 20 überstehen',k:'wave',goal:20,marks:25,best:1},
  {id:'noturret',name:'Handarbeit',desc:'Welle 15 überstehen, ohne dass je ein Geschütz steht',k:'waveNoTurret',goal:15,marks:20,best:1},
  {id:'flawless',name:'Makellos',desc:'3 Wellen einer Runde ohne Treffer überstehen',k:'flawless',goal:3,marks:10,best:1},
  {id:'boss1',name:'Riesentöter',desc:'einen Boss besiegen',k:'bosses',goal:1,marks:5},
  {id:'boss10',name:'Bossjäger',desc:'10 Bosse besiegen',k:'bosses',goal:10,marks:20},
  {id:'bosstypes',name:'Dreigestirn',desc:'Koloss, Brutmutter und Sturmvogt besiegen',k:'bossBits',goal:3,marks:15,bits:1},
  {id:'score',name:'Punktejäger',desc:'100 000 Punkte in einer Runde',k:'score',goal:100000,marks:15,best:1},
  {id:'level',name:'Aufsteiger',desc:'Stufe 15 in einer Runde',k:'level',goal:15,marks:10,best:1},
  {id:'biomes',name:'Weltenbummler',desc:'7 Biome in einer Runde betreten',k:'biomes',goal:7,marks:15,best:1},
  {id:'built',name:'Baumeister',desc:'500 Blöcke bauen',k:'built',goal:500,marks:10},
  {id:'mined',name:'Bergwerk',desc:'300 Blöcke abbauen',k:'mined',goal:300,marks:10},
  {id:'looted',name:'Sammler',desc:'300 Beutestücke aufsammeln',k:'looted',goal:300,marks:5},
  {id:'crates',name:'Kistenknacker',desc:'40 Kisten öffnen',k:'crates',goal:40,marks:5},
  {id:'buffs',name:'Gesegnet',desc:'15 Segen an Schreinen holen',k:'buffs',goal:15,marks:5},
  {id:'shards',name:'Splitterkönig',desc:'5000 Splitter sammeln',k:'shards',goal:5000,marks:10},
  {id:'glide',name:'Segelflieger',desc:'1000 m mit dem Gleiter fliegen',k:'glide',goal:1000,marks:10},
  {id:'abils',name:'Eingespielt',desc:'50-mal eine Sonderfähigkeit einsetzen',k:'abils',goal:50,marks:10},
  {id:'classes',name:'Vielseitig',desc:'mit jeder der vier Klassen Welle 5 überstehen',k:'classBits',goal:4,marks:20,bits:1},
  {id:'revives',name:'Kamerad',desc:'10 Mitspieler aufheben',k:'revives',goal:10,marks:10},
  {id:'hard5',name:'Ohne Netz',desc:'Welle 5 im Hardcore überstehen',k:'waveHard',goal:5,marks:10,best:1},
  {id:'hard10',name:'Eisern',desc:'Welle 10 im Hardcore überstehen',k:'waveHard',goal:10,marks:25,best:1},
  {id:'relics',name:'Reliktjäger',desc:'8 Reliktstufen in einer Runde sammeln',k:'relics',goal:8,marks:15,best:1},
  {id:'core5',name:'Reaktorwache',desc:'Welle 5 in der Kernverteidigung überstehen',k:'waveCore',goal:5,marks:10,best:1},
  {id:'missions',name:'Auftragnehmer',desc:'10 Aufträge der Expedition erfüllen',k:'missions',goal:10,marks:15},
  {id:'vaults',name:'Grabräuber',desc:'3 Gewölbe ausräumen',k:'vaults',goal:3,marks:15},
  {id:'marks',name:'Sparfuchs',desc:'300 Marken verdienen',k:'marksTotal',goal:300,marks:10}
];
const ACH_BY={};
for(const a of ACHIEVEMENTS)(ACH_BY[a.k]||(ACH_BY[a.k]=[])).push(a);
/* Marken am Rundenende: [Einzahl, Mehrzahl, Marken] in der Reihenfolge von PF.earn */
const MARK_SRC=[['Welle','Wellen',2],['Boss','Bosse',10],['Auftrag','Aufträge',6],['Gewölbe','Gewölbe',8]];
const MARK_HARD=1.5;

/* ---------- Profil-Speicher ---------- */
function profBlank(){return {v:1,marks:0,total:0,cls:'rekrut',col:-1,un:{},cnt:{},ach:{},paid:[],last:0};}
const PROF=profBlank();
/* Laufzeitzustand. next = gewählte Klasse, bis der Lauf beginnt · earn = unbezahlte Zähler des Laufs · run = Zähler für Erfolge je Runde
   pc = Klassen der Mitspieler: id -> [Index in CLASS_ORDER, Farbe] · host = Host: letzte Fähigkeiten je Spieler · packs = Bits der Relikt-Pakete */
const PF={inspect:null,next:null,nextT:0,fresh:false,dirty:false,hold:false,carry:false,saveT:0,rid:'',earn:[0,0,0,0],bill:null,achRun:[],
  run:{bio:0,fl:0,tur:0,hw:0,wn:0},sb:0,sm:0,sl:0,bf:{},gl:0,kid:0,dc:0,adr:false,wasClient:false,
  pc:new Map(),host:new Map(),auras:[],packs:0,tab:'classes',sel:'rekrut',pickKind:'solo',pickMode:'waves',keyLabel:'Y',hud:null};
PR.cls='rekrut';PR.ablCd=0;

/* Alles aus dem Speicher oder einer Datei wird geprüft: nur bekannte Schlüssel, Zahlen in Grenzen, Abhängigkeiten stimmig */
function profClean(d){
  if(!d||typeof d!=='object'||Array.isArray(d)||d.v!==1||!Number.isFinite(d.marks))return null;
  const o=profBlank(),int=(v,max)=>clamp(Math.floor(+v)||0,0,max),obj=q=>q&&typeof q==='object'&&!Array.isArray(q)?q:{};
  const un=obj(d.un),cnt=obj(d.cnt),ach=obj(d.ach);
  o.marks=int(d.marks,999999);o.total=Math.max(o.marks,int(d.total,9999999));o.last=int(d.last,999999);
  for(const u of UNLOCKS)if(un[u.id]&&(!u.need||o.un[u.need]))o.un[u.id]=1;         /* Reihenfolge der Tabelle = Reihenfolge der Abhängigkeiten */
  for(const k in ACH_BY)if(Number.isFinite(cnt[k]))o.cnt[k]=int(cnt[k],1e9);
  for(const a of ACHIEVEMENTS)if(ach[a.id])o.ach[a.id]=int(ach[a.id],9e15)||1;
  if(has(CLASSES,d.cls)&&(CLASSES[d.cls].free||o.un['cls_'+d.cls]))o.cls=d.cls;
  if(Number.isInteger(d.col)&&d.col>=0&&d.col<COLORS.length&&o.un['col_'+COLORS[d.col].k])o.col=d.col;
  if(Array.isArray(d.paid))for(const p of d.paid.slice(-8))
    if(Array.isArray(p)&&typeof p[0]==='string'&&/^[a-z0-9]{4,12}$/.test(p[0]))o.paid.push([p[0],int(p[1],99999),int(p[2],99999),int(p[3],99999),int(p[4],99999)]);
  return o;
}
const profData=()=>JSON.parse(JSON.stringify(PROF));
function profSet(o){for(const k in PROF)delete PROF[k];Object.assign(PROF,o||profBlank());}
function profLoad(){profSet(profClean(lsGet(LS.prof)));PF.dirty=false;}
function profSave(){
  PF.saveT=3;
  if(PF.hold)return false;
  const ok=lsSet(LS.prof,PROF);
  PF.dirty=!ok;
  return ok;
}
function profReset(){profSet(null);PF.dirty=false;try{localStorage.removeItem(LS.prof);}catch(e){console.warn('Löschen fehlgeschlagen:',e.message);}}
/* Datei: {app:'voxel-strike',kind:'profil',profile:{…}} – beim Import genügt auch ein Spielstand mit dem Feld profile */
const profExportText=()=>JSON.stringify({app:'voxel-strike',kind:'profil',ts:Date.now(),profile:PROF,cosmetics:cosData()});
function profImport(x){
  const o=profClean(x&&typeof x==='object'&&!Array.isArray(x)&&x.profile!==undefined?x.profile:x);
  const cosmetics=x?.cosmetics===undefined?null:cosClean(x.cosmetics);
  if(!o||PF.hold||(x?.cosmetics!==undefined&&!cosmetics))return false;
  // Ein älteres Profil ohne Sammlung lässt die lokalen Freischaltungen stehen.
  const old=cosmetics&&lsGet(LS_COS);
  if(cosmetics&&!lsSet(LS_COS,cosmetics))return false;
  if(!lsSet(LS.prof,o)){
    if(cosmetics){
      if(old)lsSet(LS_COS,old);
      else try{localStorage.removeItem(LS_COS);}catch(e){}
    }
    return false;
  }
  if(cosmetics)Object.assign(COS,cosmetics);
  profSet(o);PF.dirty=false;PF.saveT=3;
  return true;
}
function profImportText(s){
  let x=null;
  try{x=JSON.parse(String(s));}catch(e){return false;}
  return profImport(x);
}
function profExportFile(){downloadJson('voxel-strike-profil.json',profExportText());}
function profImportFile(file,cb){
  if(!file||file.size>1e6){cb(false);return;}
  const r=new FileReader();
  r.onerror=r.onabort=()=>cb(false);
  r.onload=()=>cb(profImportText(r.result));
  try{r.readAsText(file);}catch(e){cb(false);}
}
on('export',d=>{if(PF.carry&&d&&typeof d==='object'){d.profile=profData();d.cosmetics=cosData();}});
on('import',d=>{
  if(!d||typeof d!=='object'||d.profile===undefined)return;
  const p=d.profile,cosmetics=d.cosmetics;
  delete d.cosmetics;delete d.profile;                                                 /* das Profil gehört nicht in den Speicherplatz */
  if(PF.carry)toast(profImport({profile:p,cosmetics})?'Profil aus der Datei übernommen':'Das Profil in der Datei ist beschädigt – deines bleibt');
});

/* ---------- Besitz, Kauf, Zähler, Erfolge ---------- */
const profOwns=id=>!!PROF.un[id];
const classOpen=c=>has(CLASSES,c)&&(!!CLASSES[c].free||profOwns('cls_'+c));
const classRankOf=c=>has(CLASSES,c)&&CLASSES[c].abil?1+(profOwns('rank2_'+c)?1+(profOwns('rank3_'+c)?1:0):0):1;
const clsRank=()=>classRankOf(PR.cls);
const cls=k=>PR.cls===k;
const clsOf=id=>id===NET.id?PR.cls:CLASS_ORDER[(PF.pc.get(id)||[0])[0]]||'rekrut';
const profPackBits=()=>RELIC_PACKS.reduce((b,p,i)=>b|(profOwns(p.id)?1<<i:0),0);
const bitCount=v=>{let n=0;for(v>>>=0;v;v&=v-1)n++;return n;};
/* Grund als Text, warum eine Freischaltung jetzt nicht zu kaufen ist – '' = kaufbar */
function profCanBuy(u){
  if(!u)return 'unbekannt';
  if(profOwns(u.id))return 'schon freigeschaltet';
  if(u.need&&!profOwns(u.need))return 'zuerst: '+UNLOCK_BY[u.need].name;
  return PROF.marks<u.cost?'zu wenig Marken':'';
}
function profBuy(id){
  const u=has(UNLOCK_BY,id)?UNLOCK_BY[id]:null,why=profCanBuy(u);
  if(why){sfx('deny');toast(u?u.name+': '+why:'Unbekannte Freischaltung');return false;}
  PROF.marks-=u.cost;PROF.un[id]=1;
  if(u.kind==='color')PROF.col=u.col;
  profSave();
  sfx('buy');toast(u.name+' freigeschaltet');
  return true;
}
function profGain(n){
  n=Math.round(n);
  if(!(n>0))return;
  PROF.marks=Math.min(999999,PROF.marks+n);PROF.total=Math.min(9999999,PROF.total+n);PF.dirty=true;
  cntMax('marksTotal',PROF.total);
}
const achVal=a=>a.bits?bitCount(PROF.cnt[a.k]|0):(PROF.cnt[a.k]||0);
function achCheck(k){
  const l=ACH_BY[k];
  if(l)for(const a of l)if(!PROF.ach[a.id]&&achVal(a)>=a.goal)achReach(a);
}
function achReach(a){
  const m=Math.round(a.marks*(G.mode==='hardcore'&&state!=='menu'?MARK_HARD:1));
  PROF.ach[a.id]=Date.now();PF.achRun.push([a.id,m]);
  profGain(m);profSave();
  toast('Erfolg: '+a.name+' · +'+m+' Marken');sfx('rare');
}
function cntAdd(k,n){if(n>0){PROF.cnt[k]=Math.min(1e9,(PROF.cnt[k]||0)+n);PF.dirty=true;achCheck(k);}}
function cntMax(k,v){if(v>(PROF.cnt[k]||0)){PROF.cnt[k]=Math.min(1e9,v);PF.dirty=true;achCheck(k);}}
function cntBit(k,i){if(i>=0&&i<30&&!((PROF.cnt[k]|0)&(1<<i))){PROF.cnt[k]=(PROF.cnt[k]|0)|(1<<i);PF.dirty=true;achCheck(k);}}

/* ---------- Abrechnung ---------- */
/* Auch mehrere Runden im selben Zeitstempel und identische Spiel-Seeds sicher trennen.
   Zwölf Zeichen bleiben mit bisherigen Spielstand- und Profilformaten kompatibel. */
const runPrefix=crypto.getRandomValues(new Uint32Array(1))[0].toString(36).padStart(7,'0');
let runSerial=0;
const newRid=()=>runPrefix+(++runSerial).toString(36).padStart(5,'0');
/* Schreibt gut, was dieser Lauf seit der letzten Abrechnung verdient hat. Mehrfach aufrufbar: PROF.paid hält den Stand je Lauf */
function profSettle(){
  if(!PF.rid)return 0;
  let p=PROF.paid.find(q=>q[0]===PF.rid);
  if(!p){p=[PF.rid,0,0,0,0];PROF.paid.push(p);while(PROF.paid.length>8)PROF.paid.shift();}
  const hc=G.mode==='hardcore'?MARK_HARD:1,b=PF.bill||(PF.bill={n:[0,0,0,0],m:[0,0,0,0],sum:0,hc:false});
  let sum=0;
  for(let i=0;i<4;i++){
    const n=Math.max(0,PF.earn[i]-p[i+1]),m=Math.round(n*MARK_SRC[i][2]*hc);
    p[i+1]=Math.max(p[i+1],PF.earn[i]);
    b.n[i]+=n;b.m[i]+=m;sum+=m;
  }
  b.sum+=sum;b.hc=hc>1;
  profGain(sum);
  PROF.last=b.sum+PF.achRun.reduce((s,q)=>s+q[1],0);
  profSave();
  return sum;
}
on('over',()=>{cntMax('score',G.score);cntMax('level',PR.lvl);profSettle();});
addMod('overRows',rows=>{
  const b=PF.bill;
  if(!b)return rows;
  if(PR.cls!=='rekrut')rows.push(['Klasse',CLASSES[PR.cls].name+' · Rang '+clsRank()]);
  for(let i=0;i<4;i++)if(b.n[i])rows.push(['Marken · '+b.n[i]+' '+MARK_SRC[i][b.n[i]===1?0:1],'+'+b.m[i]]);
  const am=PF.achRun.reduce((s,q)=>s+q[1],0);
  if(PF.achRun.length)rows.push(['Marken · '+PF.achRun.length+(PF.achRun.length===1?' Erfolg':' Erfolge'),'+'+am]);
  rows.push(['Marken diese Runde'+(b.hc?' (Hardcore ×1,5)':''),'+'+(b.sum+am)],['Marken im Profil',PROF.marks]);
  return rows;
});

/* ---------- Relikt-Pakete: Pool an den Besitz des Hosts anpassen ---------- */
function profPacksSync(bits){
  PF.packs=bits;
  RELIC_PACKS.forEach((p,i)=>{
    const want=!!(bits&(1<<i));
    for(const k in p.relics){
      const at=RELIC_ORDER.indexOf(k);
      if(want){RELICS[k]=p.relics[k];if(at<0)RELIC_ORDER.push(k);}
      else{delete RELICS[k];if(at>=0)RELIC_ORDER.splice(at,1);delete PR.relics[k];}
    }
  });
}
on('snap',x=>{if(PF.packs)x.rp=PF.packs;});
on('snapApply',x=>{
  const b=clamp(x.rp|0,0,(1<<RELIC_PACKS.length)-1);
  if(NET.mode==='client'&&b!==PF.packs)profPacksSync(b);
});
on('shoot',(inst,d)=>{const n=relic('overclock');if(n)W.cd/=1+.08*n;});
addMod('magSize',v=>v*(1+.2*relic('drum')));
addMod('headMul',v=>v*(1+.15*relic('steady')));
addMod('boomMul',v=>v*(1+.2*relic('fuse')));
addMod('hitDmg',(v,e)=>{const n=relic('coup');return n&&e&&e.hp<e.maxHp*.25?v*(1+.5*n):v;});
addMod('xpGain',v=>v*(1+relic('tithe')));
addMod('price',v=>v*(1+.25*relic('tithe')));
addMod('maxArmor',v=>v+25*relic('bulwark'));
addMod('dmgIn',v=>v*(1-.12*relic('hide')));
addMod('medMax',v=>v+relic('pharmacy'));
addMod('moveSpeed',v=>v*(1+.06*relic('stride')));
addMod('dashCd',v=>v*(1-.15*relic('burner')));
addMod('shardGain',v=>v*(1+.1*relic('magnet')));
on('waveClear',()=>{if(relic('pharmacy')&&!P.dead&&PR.med<medMax()){PR.med++;popup('+Medikit · Feldapotheke','heal');}});
function relicMagnet(n,dt){
  const R=5+4*n;
  for(const l of loot){
    if(l.k!=='shard'||l.age<.6)continue;
    const dx=l.x-P.x,dz=l.z-P.z,d=Math.hypot(dx,dz);
    if(d<5.4||d>R||Math.abs(l.y-P.y)>6)continue;                    /* den letzten Rest zieht das Spiel selbst heran */
    const k=Math.min(1,12*dt/d);
    l.x-=dx*k;l.z-=dz*k;l.y+=(P.y+.4-l.y)*Math.min(1,6*dt);l.rest=true;
  }
}

/* ---------- Klasse des Laufs: Start, Spielstand ---------- */
const KIT={
  pionier(){addMat(B.TURRET,1);addMat(B.PLANK,20);addMat(B.BRICK,10);addMat(B.METAL,4);},
  sniper(){inv.weapons.sniper=newWeapon('sniper',0);inv.cur='sniper';inv.last='pistol';},
  medic(){PR.med+=2;},
  storm(){inv.weapons.shotgun=newWeapon('shotgun',0);inv.cur='shotgun';inv.last='pistol';}     /* die 50 Schild folgen bei 'start' */
};
on('reset',()=>{
  PR.cls='rekrut';PR.ablCd=0;
  Object.assign(PF,{fresh:false,rid:newRid(),earn:[0,0,0,0],bill:null,achRun:[],run:{bio:0,fl:0,tur:0,hw:0,wn:0},sb:0,sm:0,sl:0,bf:{},gl:0,kid:0,dc:0,adr:false,
    wasClient:NET.mode==='client'});
  PF.auras.length=0;PF.pc.clear();PF.host.clear();
  clearMarkers('cm');
  profPacksSync(NET.mode==='client'||!rule('relics')?0:profPackBits());   /* Gäste erfahren die Pakete des Hosts aus dem Schnappschuss */
});
on('startKit',()=>{
  const c=PF.next&&performance.now()-PF.nextT<90000&&classOpen(PF.next)?PF.next:null;
  PF.next=null;PF.fresh=!!c;
  PR.cls=c||'rekrut';
  if(PR.cls==='rekrut')return;                                      /* Rekrut: nichts anfassen */
  KIT[PR.cls]();
  if(profOwns('vorrat')){PR.med++;inv.throw.frag=Math.min(throwMax('frag'),(inv.throw.frag|0)+1);}
});
on('start',fromSave=>{
  if(!fromSave&&PF.fresh&&cls('storm'))P.armor=Math.min(maxArmor(),CLS.armor);
  PF.fresh=false;
  PF.sb=G.stats.built;PF.sm=G.stats.mined;PF.sl=G.stats.looted;PF.bf=fromSave?{...PR.buffs}:{};
  if(NET.mode==='client')request('cls',{c:CLASS_ORDER.indexOf(PR.cls),col:PROF.col});
});
on('save',o=>{
  o.prof={c:PR.cls,cd:PR.ablCd,id:PF.rid,e:PF.earn.slice(),r:[PF.run.bio,PF.run.fl,PF.run.tur]};
  if(cls('storm')){o.prof.adr=PR.buffs.adren||0;o.prof.dc=Math.max(0,PF.dc);}
});
on('restore',o=>{
  const s=o.prof;
  PR.cls='rekrut';PF.fresh=false;                                   /* ein Stand ohne Klasse (älter als dieses Modul) ist ein Rekrut */
  if(!s||typeof s!=='object'||Array.isArray(s))return;
  if(has(CLASSES,s.c))PR.cls=s.c;
  PR.ablCd=clamp(saveNumber(s.cd),0,120);
  if(cls('storm')){
    PF.dc=clamp(saveNumber(s.dc),0,dashCdMax());
    if(Number.isFinite(s.adr)&&s.adr>0){
      PR.buffs.adren=Math.min(CLS.adrT,s.adr);
      PF.adr=true;
    }
  }
  if(typeof s.id==='string'&&/^[a-z0-9]{4,12}$/.test(s.id))PF.rid=s.id;
  if(Array.isArray(s.e))for(let i=0;i<4;i++)PF.earn[i]=clamp(s.e[i]|0,0,99999);
  if(Array.isArray(s.r)){PF.run.bio=(s.r[0]|0)&255;PF.run.fl=clamp(s.r[1]|0,0,9999);PF.run.tur=s.r[2]?1:0;}
});

/* ---------- Vorteile der Klassen ---------- */
addMod('mineSpeed',v=>cls('pionier')?v*CLS.mine:v);
addMod('price',(v,a)=>cls('pionier')&&(a==='turret'||(!!a&&a.dev===true))?v*CLS.devCut:v);
addMod('headMul',v=>cls('sniper')?v*CLS.headMul:v);
addMod('viewBob',v=>cls('sniper')?v*(1-W.zoom):v);                    /* im Visier steht das Bild still */
addMod('reviveT',(v,by)=>clsOf(by)==='medic'?v/2:v);
/* zweite Dash-Ladung: der erste Dash verbraucht die Reserve (PF.dc lädt sie nach), die Haupt-Ladung bleibt nach kurzer Pause frei */
addMod('dashUse',v=>{
  if(!cls('storm')||PF.dc>0)return v;
  PF.dc=v;
  return CLS.dashGap;
});
addMod('moveSpeed',v=>PR.buffs.adren>0&&clsRank()>=3?v*CLS.adrMove:v);
addMod('enemyDmg',(v,e)=>e.cMark>time?v*CLS.markMul:v);
addMod('shopLock',(v,k)=>v||((k==='glider'||k==='drone')&&G.mode!=='expedition'&&G.wave<CLS.lockWave&&!profOwns('shop')
  ?'Ab Welle '+CLS.lockWave+' im Sortiment – oder von Beginn an mit der Freischaltung «Automat-Sortiment» im Profil':v));
on('shoot',(inst,d)=>{
  if(cls('sniper')&&W.zoom>.5){kickYaw=0;shake=Math.max(0,shake-d.kick*.25);}     /* kein seitliches Verreissen, kein Zittern */
  if(PR.buffs.adren>0){W.cd/=CLS.adrRate;if(!buffOn('ammo'))inst.mag++;}          /* Adrenalin: schneller, der Schuss kostet nichts */
});
on('medUsed',hl=>{if(cls('medic')&&NET.mode!=='solo')request('mheal',{a:Math.round(hl/2)});});

/* ---------- Sonderfähigkeiten ---------- */
const ablCdMax=()=>{const a=CLASSES[PR.cls].abil;return a?a.cd*(clsRank()>=2?CLS.rankCd:1):0;};
function useAbility(){
  const a=CLASSES[PR.cls].abil;
  if(!a||P.dead||state!=='playing'||G.over)return false;
  if(PR.ablCd>0){sfx('deny');popup(a.short+' in '+Math.ceil(PR.ablCd)+' s','warn');return false;}
  if(!ABIL[PR.cls]())return false;
  PR.ablCd=ablCdMax();
  cntAdd('abils',1);
  return true;
}
{const prev=KEYDOWN[CLS.key];KEYDOWN[CLS.key]=e=>{if(prev)prev(e);useAbility();};}
/* Zweireihige Brustwehr. Der Durchblick in der Mitte bleibt auf Augenhöhe frei. */
Object.assign(B,{RAMPART:62,ARMOUR:63});
for(const steel of [false,true]){
  const tile=steel?'armoured':'rampart';
  addTile(tile,tileEach((x,y)=>{
    const seam=x%4,grain=(x*11+(y>>2)*3)%13;
    if(steel){
      if(x%8===0)return [41,55,67];
      if(x%8===1)return [139,165,176];
      return [76+grain,96+grain,110+grain];
    }
    if(!seam)return [62,41,29];
    const v=grain+(seam===1?23:0)-(x>>2)*4;
    return [132+v,88+v,45+v];
  }));
  defBlock(steel?B.ARMOUR:B.RAMPART,steel?'Stahlwehr':'Brustwehr',tile,steel?'metal':'log_top','metal',
    {hp:steel?10:5,col:steel?[.42,.56,.62]:[.53,.34,.18]});
}
// Beschläge folgen den tatsächlichen Blöcken, auch nach Abbau und Laden.
const ramparts=new Map();
on('gen',()=>ramparts.clear());
on('blockSet',(i,old,t)=>{
  if(old===B.RAMPART||old===B.ARMOUR)ramparts.delete(i);
  if(t===B.RAMPART||t===B.ARMOUR)ramparts.set(i,idxToXYZ(i));
});
on('draw',far=>{
  const iron=[.23,.29,.34],bolt=[.78,.71,.53],stripe=[1,.55,.09];
  for(const [x,y,z] of ramparts.values()){
    if(camDist(x+.5,y+.5,z+.5)>Math.min(far,52)||!sphereVisible(x+.5,y+.5,z+.5,2))continue;
    const t=getB(x,y,z),top=getB(x,y+1,z)!==t,base=getB(x,y-1,z)!==t;
    if(top)boxAA(batOpaque,x+.5,y+.98,z+.5,1.07,.09,1.07,iron);
    for(const [dx,dz] of [[0,1],[0,-1],[1,0],[-1,0]]){
      if(solid(x+dx,y,z+dz))continue;
      mBegin(batOpaque,x+.5+dx*.53,y+.5,z+.5+dz*.53,Math.atan2(dx,dz),1,0);
      mBox(0,base?-.39:.35,0,1,.17,.1,iron);
      if(!base){
        for(let i=-1;i<=1;i++)mSeg(i*.28-.06,.27,.06,i*.28+.06,.43,.06,.075,stripe,.22);
        continue;
      }
      const slope=(x+z)%2?1:-1,h=top||solid(x+dx,y+1,z+dz) ? .38 : 1.35;
      mSeg(-.39*slope,-.39,.044,.39*slope,h,.044,.14,iron);
      for(const d of [-1,1])mBox(.39*d*slope,d<0?-.39:h,.123,.088,.088,.05,bolt);
    }
  }
});
function barricadeCells(){
  const sy=-Math.sin(yaw),cy=-Math.cos(yaw),wide=Math.abs(sy)>Math.abs(cy);
  const fx=wide?Math.sign(sy):0,fz=wide?0:Math.sign(cy),cells=[];
  const half=(CLS.wallW-1)>>1,mat=clsRank()>=3?B.ARMOUR:B.RAMPART;
  const column=(s,depth,height,light)=>{
    const x=Math.floor(P.x)+fx*depth-fz*s,z=Math.floor(P.z)+fz*depth+fx*s;
    let y=Math.floor(P.y+.3);
    for(let i=0;i<2&&solid(x,y,z);i++)y++;
    for(let i=0;i<3&&!solid(x,y-1,z);i++)y--;
    if(!solid(x,y-1,z)||getB(x,y-1,z)===B.LAVA)return;
    for(let h=0;h<height+(light?1:0);h++){
      if(!cellFree(x,y+h,z)||enemies.some(e=>!e.dead&&boxHitsCell(e.x,e.y,e.z,e.hw,e.hh,x,y+h,z)))break;
      cells.push([x,y+h,z,h===height?B.LAMP:mat]);
    }
  };
  for(let s=-half;s<=half;s++)column(s,2,s?CLS.wallH:1,Math.abs(s)===half);
  if(!cells.length)return [];
  for(const side of [-half,half]){column(side,1,2,false);column(side,0,1,false);}
  return cells;
}
const ABIL={
  pionier(){
    const cells=barricadeCells(),l=[];
    if(!cells.length){popup('Kein Platz für die Barrikade','warn');sfx('empty');return false;}
    for(const [x,y,z,mat] of cells){l.push(bIdx(x,y,z),mat);burst(x+.5,y+.5,z+.5,BLOCKS[mat].col,4,2.4,null,{grav:6});}
    request('edits',{l});
    sfx('place');sfx('thud',.8);addShake(.04,.12);
    return true;
  },
  sniper(){
    computeViewBasis();
    const lim=Math.cos(clamp(fovCur*.62,8,60)*Math.PI/180),l=[];
    for(const e of enemies){
      if(e.dead)continue;
      const dx=e.x-eyeX,dy=e.y+e.hh*.5-eyeY,dz=e.z-eyeZ,d=Math.hypot(dx,dy,dz);
      if(d<CLS.markR&&(d<2||(dx*viewDir[0]+dy*viewDir[1]+dz*viewDir[2])/d>=lim))l.push([d,e.id]);
    }
    if(!l.length){popup('Kein Gegner im Blickfeld','warn');sfx('empty');return false;}
    l.sort((a,b)=>a[0]-b[0]);
    request('mark',{l:l.slice(0,40).map(q=>q[1]),t:clsRank()>=3?1:0});
    return true;
  },
  medic(){request('aura',{t:clsRank()>=3?1:0});return true;},
  storm(){
    PR.buffs.adren=CLS.adrT;PF.adr=true;
    const w=inv.weapons[inv.cur];
    if(w&&WEAPONS[w.id].kind!=='melee'&&(W.reloading||w.mag<=0)&&(WEAPONS[w.id].res===Infinity||w.res>0))finishReload(w);   /* volles Magazin sofort */
    fovPunch=Math.max(fovPunch,9);sfx('buff');
    popup('ADRENALIN · '+CLS.adrT+' s','lvl');
    burst(P.x,P.y+1,P.z,[1,.35,.3],18,4,[0,1,0],{em:1,grav:2});
    return true;
  }
};
/* Host: wo ein Spieler steht und ob er eine Fähigkeit schon wieder einsetzen darf (k = Art, gap = Mindestabstand in s) */
function hostPos(id){
  if(id===NET.id)return {x:P.x,y:P.y,z:P.z,dead:P.dead};
  const o=NET.players.get(id);
  return o?{x:o.tx,y:o.ty,z:o.tz,dead:!!(o.fl&FLAG.DEAD)}:null;
}
function hostRate(id,k,gap){
  let s=PF.host.get(id);
  if(!s)PF.host.set(id,s={});
  if(time-(s[k]===undefined?-1e9:s[k])<gap)return false;
  s[k]=time;
  return true;
}
const hostAbil=(from,c)=>clsOf(from)===c&&hostRate(from,'a',CLASSES[c].abil.cd*CLS.rankCd-3);
REQ.mark=(d,from)=>{
  const a=hostPos(from);
  if(!a||a.dead||!Array.isArray(d.l)||d.l.length>48||!hostAbil(from,'sniper'))return;
  const l=[];
  for(const id of d.l){
    const e=Number.isInteger(id)?enemies.find(q=>q.id===id&&!q.dead):null;
    if(e&&!l.includes(id)&&Math.hypot(e.x-a.x,e.y-a.y,e.z-a.z)<CLS.markR+15)l.push(id);
  }
  if(l.length)emitEv('mark',{l,t:d.t===1?CLS.markT3:CLS.markT,by:from});
};
EV.mark=d=>{
  if(!Array.isArray(d.l))return;
  const t=clamp(+d.t||0,1,20);
  let n=0;
  for(const id of d.l.slice(0,48)){
    const e=enemies.find(q=>q.id===id&&!q.dead);
    if(!e)continue;
    e.cMark=time+t;n++;
    setMarker('cm'+id,{ent:e,x:e.x,y:e.y+e.hh+.3,z:e.z,text:'',col:'#ffb23f',until:time+t,map:false,dist:false,mark:1});
  }
  if(!n)return;
  sfx('ping',.8);
  if((d.by|0)===NET.id)popup(n+(n===1?' Gegner markiert':' Gegner markiert'),'score');
};
REQ.aura=(d,from)=>{
  const a=hostPos(from);
  if(!a||a.dead||!hostAbil(from,'medic'))return;
  emitEv('aura',{x:r2(a.x),y:r2(a.y),z:r2(a.z),r:d.t===1?CLS.auraR3:CLS.auraR,t:CLS.auraT,c:d.t===1?1:0,by:from});
};
EV.aura=d=>{
  if(!Number.isFinite(d.x+d.y+d.z))return;
  if(PF.auras.length>=8)PF.auras.shift();
  PF.auras.push({x:d.x,y:d.y,z:d.z,r:clamp(+d.r||CLS.auraR,1,8),until:time+clamp(+d.t||CLS.auraT,1,8),c:d.c===1,pt:0});
  burst(d.x,d.y+.4,d.z,[.4,1,.5],22,4,[0,1,0],{em:1,grav:-1});
  addLight(d.x,d.y+1,d.z,[.3,1,.4],14,.8);sfxAt('heal',d.x,d.y+1,d.z,1.4);
};
REQ.mheal=(d,from)=>{
  const a=hostPos(from),n=clamp(Math.round(+d.a)||0,0,100);
  if(!a||a.dead||!n||NET.mode==='solo'||clsOf(from)!=='medic'||!hostRate(from,'m',.6))return;
  emitEv('mheal',{x:r2(a.x),y:r2(a.y),z:r2(a.z),a:n,by:from});
};
EV.mheal=d=>{
  const n=clamp(+d.a||0,0,100);
  if(!Number.isFinite(d.x+d.y+d.z)||!n)return;
  burst(d.x,d.y+1,d.z,[.4,1,.5],10,3,[0,1,0],{em:1,grav:-2});
  if((d.by|0)===NET.id||P.dead||Math.hypot(P.x-d.x,P.y-d.y,P.z-d.z)>CLS.medR)return;
  healPlayer(n);P.burnT=0;P.poisonT=0;
  popup('+'+n+' LP · Sanitäter','heal');sfx('med');
};

/* ---------- Netz: Klasse und Farbe aller Spieler ---------- */
const validCls=c=>Number.isInteger(c)&&c>=0&&c<CLASS_ORDER.length?c:0;
const validCol=c=>Number.isInteger(c)&&c>=0&&c<COLORS.length?c:-1;
function clsList(){
  const l=[NET.id,CLASS_ORDER.indexOf(PR.cls),validCol(PROF.col)];
  for(const [id,q] of PF.pc)if(NET.players.has(id))l.push(id,q[0],q[1]);
  return l;
}
REQ.cls=(d,from)=>{                                                  /* je Beitritt einmal; kaputte Werte: Rekrut, Standardfarbe */
  if(NET.mode!=='host'||from===NET.id||!NET.players.has(from)||PF.pc.has(from))return;
  PF.pc.set(from,[validCls(d.c),validCol(d.col)]);
  emitEv('cls',{l:clsList()});
};
EV.cls=d=>{
  if(isAuth()||!Array.isArray(d.l))return;
  PF.pc.clear();
  for(let i=0;i+2<d.l.length&&i<48;i+=3)if((d.l[i]|0)!==NET.id)PF.pc.set(d.l[i]|0,[validCls(d.l[i+1]),validCol(d.l[i+2])]);
};
on('playerJoin',()=>emitEv('cls',{l:clsList()}));
on('rejoin',()=>request('cls',{c:CLASS_ORDER.indexOf(PR.cls),col:PROF.col}));
on('playerLeave',id=>{PF.pc.delete(id);PF.host.delete(id);emitEv('cls',{l:clsList()});});
const anyClass=()=>PR.cls!=='rekrut'||[...PF.pc.values()].some(q=>q[0]>0);
addMod('playerCol',(col,p)=>{const q=p&&PF.pc.get(p.id);return q&&COLORS[q[1]]?COLORS[q[1]].rgb:col;});
addMod('scoreHead',h=>{if(anyClass())h.push('Klasse');return h;});
addMod('scoreRow',(r,o)=>{if(anyClass())r.push(CLASSES[o?clsOf(o.id):PR.cls].name);return r;});
addMod('nameTag',(v,o)=>{const c=clsOf(o.id);return c==='rekrut'?v:v+' · '+CLASSES[c].name;});
{const prev=EV.revive;EV.revive=d=>{                                /* Erfolg «Kamerad»: ein Aufheben, das der eigene Spieler abschliesst */
  if(prev)prev(d);
  if(d&&d.p===1&&(d.by|0)===NET.id&&(d.id|0)!==NET.id&&NET.mode!=='solo')cntAdd('revives',1);
};}

/* ---------- Zähler für Marken und Erfolge ---------- */
on('waveClear',(n,flawless)=>{
  PF.earn[0]++;
  cntMax('wave',n);cntMax('score',G.score);cntMax('level',PR.lvl);
  if(G.mode==='hardcore')cntMax('waveHard',n);
  if(G.mode==='core')cntMax('waveCore',n);
  if(!PF.run.tur)cntMax('waveNoTurret',n);
  if(flawless)cntMax('flawless',++PF.run.fl);
  if(n>=5&&PR.cls!=='rekrut')cntBit('classBits',CLASS_ORDER.indexOf(PR.cls)-1);
});
on('kill',d=>{
  if(!d||d.id===PF.kid)return;                                      /* ein Kill zählt einmal, auch wenn er doppelt gemeldet würde */
  PF.kid=d.id;
  if(d.by===-1)cntAdd('turretKills',1);
  if(has(ENEMY,d.ty)&&ENEMY[d.ty].boss){PF.earn[1]++;cntAdd('bosses',1);cntBit('bossBits',BOSS_ORDER.indexOf(d.ty));}
});
on('myKill',d=>{
  cntAdd('kills',1);
  if(d.h){cntAdd('heads',1);cntMax('headWave',++PF.run.hw);}
  if(!P.grounded&&!P.inWater)cntAdd('airKills',1);
  if(Math.hypot(d.x-P.x,d.z-P.z)>45)cntAdd('longKills',1);
  cntMax('combo',G.maxCombo);cntMax('multi',G.multiN);
});
on('missionDone',()=>{PF.earn[2]++;cntAdd('missions',1);});
on('vaultCleared',()=>{PF.earn[3]++;cntAdd('vaults',1);});
on('crateOpen',()=>cntAdd('crates',1));
addMod('shardGain',v=>{if(v>=.5)cntAdd('shards',Math.round(v));return v;});
on('update',dt=>{
  if(PR.ablCd>0)PR.ablCd=Math.max(0,PR.ablCd-dt);
  if(PF.dc>0)PF.dc-=dt;
  if(PF.adr&&!(PR.buffs.adren>0)){PF.adr=false;popup('Adrenalin endet','warn');}
  const n=relic('magnet');
  if(!NET.headless&&n&&!P.dead)relicMagnet(n,dt);
  /* Heilfelder: jeder heilt sich selbst, solange er darin steht */
  for(let i=PF.auras.length-1;i>=0;i--){
    const a=PF.auras[i];
    if(time>a.until){PF.auras.splice(i,1);continue;}
    a.pt-=dt;
    if(a.pt<=0&&camDist(a.x,a.y,a.z)<70){
      a.pt=.07;
      const g=Math.random()*6.283,q=a.r*Math.sqrt(Math.random());
      addParticle(a.x+Math.cos(g)*q,a.y+.1,a.z+Math.sin(g)*q,0,rr(1.2,2.6),0,.7,.07,[.4,1,.5],{em:1,grav:-1});
    }
    if(P.dead||Math.hypot(P.x-a.x,P.z-a.z)>a.r||Math.abs(P.y-a.y)>3.5)continue;
    healPlayer(CLS.auraHps*dt);
    if(a.c){P.burnT=0;P.poisonT=0;}
  }
  /* Zähler aus dem Bestand: Blöcke, Beute, Segen, Biome, Geschütze, Gleiter */
  const s=G.stats;
  if(s.built>PF.sb)cntAdd('built',s.built-PF.sb);
  if(s.mined>PF.sm)cntAdd('mined',s.mined-PF.sm);
  if(s.looted>PF.sl)cntAdd('looted',s.looted-PF.sl);
  PF.sb=s.built;PF.sm=s.mined;PF.sl=s.looted;
  for(const k in BUFFS){
    const v=PR.buffs[k]>0?PR.buffs[k]:0;
    if(v>(PF.bf[k]||0)+1)cntAdd('buffs',1);
    PF.bf[k]=v;
  }
  if(G.wave!==PF.run.wn){PF.run.wn=G.wave;PF.run.hw=0;}
  const b=1<<(P.biome&7);
  if(!(PF.run.bio&b)){PF.run.bio|=b;cntMax('biomes',bitCount(PF.run.bio));}
  if(turrets.size)PF.run.tur=1;
  if(P.gliding){
    PF.gl+=Math.hypot(P.vx,P.vz)*dt;
    if(PF.gl>=1){const m=Math.floor(PF.gl);PF.gl-=m;cntAdd('glide',m);}
  }
});
on('hudSlow',()=>{if(rule('relics'))cntMax('relics',relicCount());});
on('frame',dt=>{
  if(PF.wasClient&&NET.mode==='solo'){PF.wasClient=false;if(!G.over)profSettle();}     /* der Host ist gegangen */
  if(PF.dirty&&(PF.saveT-=dt)<=0)profSave();
});
addEventListener('pagehide',()=>{if(PF.dirty)profSave();});

/* ---------- Zeichnen: markierte Gegner, Heilfelder ---------- */
on('draw',far=>{
  const p=.7+.3*Math.sin(time*9);
  for(const e of enemies){
    if(e.dead||!(e.cMark>time)||camDist(e.x,e.y,e.z)>far)continue;
    const w=e.hw+.12,c=[1*p,.6*p,.12*p];
    for(const sx of [-1,1])for(const sz of [-1,1])boxAA(batGlow,e.x+sx*w,e.y+e.hh*.5,e.z+sz*w,.05,e.hh+.1,.05,c,1);
    boxAA(batGlow,e.x,e.y+e.hh+.32,e.z,.22,.22,.22,c,1);
  }
  for(const a of PF.auras){
    if(camDist(a.x,a.y,a.z)>far)continue;
    const k=clamp(a.until-time,0,1)*(.6+.2*Math.sin(time*5)),n=Math.round(a.r*5);
    for(let i=0;i<n;i++){
      const g=i/n*6.283+time*.5,x=a.x+Math.cos(g)*a.r,z=a.z+Math.sin(g)*a.r;
      boxAA(batGlow,x,groundFeet(Math.floor(x),Math.floor(z))+.12,z,.16,.12,.16,[.15*k,.9*k,.3*k],1);
    }
  }
});

/* ---------- Oberfläche ---------- */
const MARK_SIGN='✦';
function profBtn(label,cls2,fn){
  const b=el('button','btn btn-sm'+(cls2?' '+cls2:''),label);
  b.type='button';
  b.addEventListener('click',fn);
  return b;
}
/* Knopf für eine Freischaltung; after() läuft nach dem Kauf (neu zeichnen) */
function buyBtn(id,label,after){
  const u=UNLOCK_BY[id],why=profCanBuy(u),b=profBtn('',why?'':'btn-primary',()=>{if(profBuy(id))after();});
  b.append(label+' ',el('span','prof-cost',MARK_SIGN+' '+u.cost));
  if(why){b.disabled=true;b.title=why;}
  return b;
}
function profPips(n,max){
  const w=el('span','prof-pips');
  for(let i=0;i<max;i++)w.append(el('i',i<n?'on':''));
  return w;
}
/* Eigene Porträts aus dem Voxel-Renderer. Die Web-Version bettet die Pfade direkt ein. */
const CLASS_ART={
  rekrut:{portrait:'assets/class-rekrut.webp',kit:'pick',perk:'tool',skill:'map'},
  pionier:{portrait:'assets/class-pionier.webp',kit:'turret',perk:'tool',skill:'wall'},
  sniper:{portrait:'assets/class-sniper.webp',kit:'sniper',perk:'atk',skill:'mark'},
  medic:{portrait:'assets/class-medic.webp',kit:'medkit',perk:'potion',skill:'heal'},
  storm:{portrait:'assets/class-storm.webp',kit:'shotgun',perk:'move',skill:'pulse'}
};
function clsLine(icon,label,text){
  const d=el('div','cls-line');
  d.append(WEAPON_ORDER.includes(icon)?equipmentIcon(icon):pixelIcon(icon),el('small','',label),el('span','',text));
  return d;
}
function classLoadout(c){
  const C=CLASSES[c],rk=classRankOf(c),a=C.abil,art=CLASS_ART[c];
  const kit=clsLine(art.kit,'Start',C.start);
  if(!a)return [
    kit,
    clsLine(art.perk,'Erste Deckung','Baue mit der Hacke Blöcke ab und setze sie als Mauer.'),
    clsLine(art.skill,'Einstieg','Ohne Sonderfähigkeit. Sammle Marken für weitere Klassen.')
  ];
  return [
    kit,
    clsLine(art.perk,'Vorteil',C.perk),
    clsLine(art.skill,a.name,a.desc+' · alle '+Math.round(a.cd*(rk>=2?CLS.rankCd:1))+' s'+(rk>=3?' · '+a.r3:''))
  ];
}
/* Karte einer Klasse. pick = Auswahl vor dem Lauf (anklickbar), sonst Profil (mit Kaufknöpfen) */
function clsCard(c,pick,after){
  const C=CLASSES[c],open=classOpen(c),rk=classRankOf(c),a=C.abil;
  const card=el('div','cls-card'+(open?'':' cls-locked')+(pick&&PF.sel===c?' cls-sel':'')+(!pick&&PROF.cls===c?' cls-last':''));
  card.style.setProperty('--cc',C.css);
  const head=el('div','cls-head'),ttl=el('div','cls-ttl'),portrait=el('div','cls-portrait'),photo=el('img');
  photo.src=CLASS_ART[c].portrait;photo.alt='';photo.width=480;photo.height=432;photo.draggable=false;
  portrait.append(photo);
  if(!open||card.classList.contains('cls-sel'))portrait.append(pixelIcon(open?'check':'lock'));
  ttl.append(el('b','',C.name),el('span','',!open?'gesperrt':(a?'Rang '+rk+' von 3':'Grundausrüstung')));
  if(a&&open)ttl.lastChild.append(profPips(rk,3));
  head.append(portrait,ttl);
  card.append(head);
  if(!pick)card.append(...classLoadout(c));
  const foot=el('div','cls-foot');
  if(!open){
    const buy=buyBtn('cls_'+c,'Freischalten',()=>{
      if(pick){PF.sel=c;PF.inspect=null;}
      after();
    });
    buy.setAttribute('aria-label',C.name+' freischalten für '+UNLOCK_BY['cls_'+c].cost+' Marken');
    foot.append(buy);
  }
  else if(pick){
    const role=el('span','cls-state',a?a.short:'Allrounder');
    role.prepend(pixelIcon(CLASS_ART[c].skill));foot.append(role);
  }
  else if(a&&rk<3)foot.append(buyBtn('rank'+(rk+1)+'_'+c,'Rang '+(rk+1),after),el('span','cls-next',rk===1?'Abklingzeit −20 %':a.r3));
  else foot.append(el('span','cls-state',a?'höchster Rang':'immer verfügbar'));
  card.append(foot);
  if(pick){
    const target=open?card:head;
    target.tabIndex=0;target.setAttribute('role','button');
    target.setAttribute('aria-pressed',String((PF.inspect||PF.sel)===c));
    target.setAttribute('aria-label',C.name+(open?' wählen':' ansehen'));
    if(PF.inspect===c)card.classList.add('cls-inspect');
    const sel=()=>{
      if((PF.inspect||PF.sel)===c)return;
      PF.inspect=open?null:c;
      if(open)PF.sel=c;
      sfx('ui');after();
      const current=$('clsList').children[CLASS_ORDER.indexOf(c)];
      (open?current:current.querySelector('.cls-head')).focus({preventScroll:true});
    };
    target.addEventListener('click',sel);
    target.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();sel();}});
  }
  return card;
}
/* Farbwahl: Standard (aus der Spielernummer) und die acht kaufbaren Farben */
function colorRow(after){
  const row=el('div','prof-cols'),std=el('button','prof-col std'+(PROF.col<0?' on':''));
  std.type='button';std.title='Standard: Farbe aus der Spielernummer';std.append(el('i'),el('span','','Standard'));
  std.addEventListener('click',()=>{if(PROF.col>=0){PROF.col=-1;profSave();sfx('ui');after();}});
  row.append(std);
  COLORS.forEach((c,i)=>{
    const own=profOwns('col_'+c.k),b=el('button','prof-col'+(PROF.col===i?' on':'')+(own?'':' lock')),sw=el('i');
    b.type='button';sw.style.background=c.css;
    b.append(sw,el('span','',own?c.name:c.name+' · '+MARK_SIGN+' 15'));
    if(!own&&profCanBuy(UNLOCK_BY['col_'+c.k])){b.disabled=true;b.title=profCanBuy(UNLOCK_BY['col_'+c.k]);}
    b.addEventListener('click',()=>{
      if(own){if(PROF.col!==i){PROF.col=i;profSave();sfx('ui');after();}}
      else if(profBuy('col_'+c.k))after();
    });
    row.append(b);
  });
  return row;
}
function profTabClasses(body){
  const grid=el('div','cls-grid');
  for(const c of CLASS_ORDER)grid.append(clsCard(c,false,profRender));
  body.append(el('p','muted','Der Rekrut startet mit der Grundausrüstung. Die anderen Klassen haben eine eigene Spezialfähigkeit.'+(isTouchActive()?'':' Aktiviere sie mit '+PF.keyLabel+'.')),
    grid,el('h3','prof-sub','Farbe der Figur im Mehrspieler'),colorRow(profRender));
}
function profTabUnlocks(body){
  body.append(el('p','muted','Freischaltungen bringen Auswahl, keine rohe Stärke: nichts davon erhöht Schaden oder Leben. Eine frische Runde ist für alle gleich schwer.'));
  const list=el('div','prof-list');
  for(const u of UNLOCKS){
    if(u.kind==='class'||u.kind==='rank'||u.kind==='color')continue;       /* stehen im Reiter «Klassen» */
    const row=el('div','prof-row'+(profOwns(u.id)?' own':'')),info=el('div');
    info.append(el('b','',u.name),el('span','',u.desc));
    row.append(info,profOwns(u.id)?el('span','cls-state','freigeschaltet'):buyBtn(u.id,'Freischalten',profRender));
    list.append(row);
  }
  body.append(list);
}
function profTabAch(body){
  const done=ACHIEVEMENTS.filter(a=>PROF.ach[a.id]).length,grid=el('div','ach-grid');
  body.append(el('p','muted',done+' von '+ACHIEVEMENTS.length+' Erfolgen erreicht. Jeder bringt einmal Marken, im Hardcore das Anderthalbfache.'));
  for(const a of ACHIEVEMENTS){
    const ok=!!PROF.ach[a.id],v=Math.min(a.goal,achVal(a)),card=el('div','ach'+(ok?' done':'')),top=el('div','ach-top'),bar=el('div','ach-bar'),fill=el('i');
    top.append(el('b','',a.name),el('span','ach-marks',(ok?'✓ ':'')+MARK_SIGN+' '+a.marks));
    fill.style.width=(ok?100:Math.round(v/a.goal*100))+'%';
    bar.append(fill);
    card.append(top,el('span','ach-desc',a.desc),bar,el('small','',ok?'erreicht':fmt(v)+' / '+fmt(a.goal)+(a.best?' · bester Wert einer Runde':'')));
    grid.append(card);
  }
  body.append(grid);
}
const PROF_TABS=[['classes','Klassen',profTabClasses],['unlocks','Freischaltungen',profTabUnlocks],['ach','Erfolge',profTabAch]];
function profRender(){
  const body=$('profBody'),tabs=$('profTabs');
  if(!body||!tabs)return;
  $('profMarks').textContent=fmt(PROF.marks);
  $('profLast').textContent=PROF.last?'letzte Runde +'+fmt(PROF.last):'verdient am Ende jeder Runde';
  tabs.replaceChildren(...PROF_TABS.map(t=>{
    const b=el('button','prof-tab'+(PF.tab===t[0]?' on':''),t[1]);
    b.type='button';
    b.prepend(pixelIcon({classes:'helm',unlocks:'loot',ach:'trophy'}[t[0]]));
    b.setAttribute('aria-pressed',String(PF.tab===t[0]));
    if(t[0]==='ach')b.append(el('span','prof-badge',ACHIEVEMENTS.filter(a=>PROF.ach[a.id]).length+'/'+ACHIEVEMENTS.length));
    b.addEventListener('click',()=>{if(PF.tab!==t[0]){PF.tab=t[0];sfx('ui');profRender();body.scrollTop=0;}});
    return b;
  }));
  const w=el('div','prof-x prof-x-'+PF.tab);
  (PROF_TABS.find(t=>t[0]===PF.tab)||PROF_TABS[0])[2](w);
  body.replaceChildren(w);
}
function openProfile(tab){
  if(has({classes:1,unlocks:1,ach:1},tab))PF.tab=tab;
  profRender();
  showScreen('profile');
}
/* Klassenwahl: zweiter Schritt nach dem Modus (solo/host) bzw. vor dem Beitritt (join) */
function renderClassScreen(){
  const list=$('clsList');
  if(!list)return;
  const k=PF.pickKind,m=has(MODES,PF.pickMode)?MODES[PF.pickMode].name:'';
  if(!classOpen(PF.sel))PF.sel='rekrut';
  $('clsTitle').textContent='Klasse wählen';
  $('clsSub').textContent=(k==='join'?'Beitritt zum Spiel des Hosts':(k==='host'?m+' · gehostetes Spiel':m+' · Einzelspieler'))+'  ·  '+MARK_SIGN+' '+fmt(PROF.marks)+' Marken';
  list.replaceChildren(...CLASS_ORDER.map(c=>clsCard(c,true,renderClassScreen)));
  const details=$('clsDetails'),preview=PF.inspect||PF.sel;
  details.style.setProperty('--cc',CLASSES[preview].css);
  details.replaceChildren(...classLoadout(preview));
  if(PF.inspect)details.firstChild.querySelector('small').textContent=CLASSES[preview].name+' · Vorschau';
  const cols=$('clsCols');
  cols.classList.toggle('hidden',k==='solo');
  if(k!=='solo')cols.replaceChildren(el('h3','prof-sub','Farbe deiner Figur'),colorRow(renderClassScreen));
  $('clsGo').replaceChildren(pixelIcon('play'),(k==='join'?'Beitreten':(k==='host'?'Hosten':'Starten'))+' als '+CLASSES[PF.sel].name);
}
function openClassScreen(kind,mode){
  PF.pickKind=kind==='host'||kind==='join'?kind:'solo';PF.pickMode=has(MODES,mode)?mode:'waves';
  PF.inspect=null;PF.sel=classOpen(PROF.cls)?PROF.cls:'rekrut';
  renderClassScreen();
  showScreen('class');
}
function classGo(){
  const c=classOpen(PF.sel)?PF.sel:'rekrut',k=PF.pickKind;
  sfx('ui');
  if(PROF.cls!==c){PROF.cls=c;profSave();}
  PF.next=c;PF.nextT=performance.now();
  if(k==='host'){showScreen('multi');hostGame(false,PF.pickMode,typeof lanHostOpts==='function'?lanHostOpts(PF.pickMode):null);}
  else if(k==='join'){showScreen('multi');joinGame();}
  else startSolo(PF.pickMode);
}
addMod('modePick',(v,id,kind)=>{
  if(v)return v;
  openClassScreen(kind==='host'?'host':'solo',id);
  return true;
});
function profInitUi(){
  const menu=$('menu'),nav=document.querySelector('.mainnav');
  if(!menu||!nav||$('profBody'))return;
  /* Hauptmenü */
  const mb=el('button','btn btn-lg','Profil');
  mb.type='button';mb.id='btnProfile';
  mb.addEventListener('click',()=>{sfx('ui');openProfile();});
  const count=el('small');count.id='profileCount';mb.append(count);
  nav.insertBefore(mb,$('btnSkins'));
  /* Bildschirm «Profil» */
  const sec=el('section','screen hidden'),pane=el('div','card pane prof-pane'),cb=el('div','card-body'),head=el('header','prof-head');
  sec.dataset.screen='profile';sec.classList.add('sheet');
  const marks=el('div','prof-marks'),mk=el('b'),last=el('span'),tabs=el('nav','prof-tabs'),body=el('div'),foot=el('div','row end');
  mk.id='profMarks';last.id='profLast';tabs.id='profTabs';body.id='profBody';
  marks.append(el('i','',MARK_SIGN),mk,el('small','','Marken'),last);
  head.append(el('h2','card-title','Profil'),marks);
  const file=el('input'),back=el('button','btn','Zurück');
  file.type='file';file.accept='application/json,.json';file.hidden=true;file.id='profFile';
  file.addEventListener('change',()=>{
    const f=file.files[0];
    file.value='';
    if(f)profImportFile(f,ok=>{toast(ok?'Profil importiert':'Import fehlgeschlagen · Datei oder Speicherplatz prüfen');profRender();});
  });
  back.dataset.back='';
  foot.append(profBtn('Profil exportieren','',()=>{sfx('ui');profExportFile();}),profBtn('Profil importieren','',()=>confirmAction('Profil ersetzen?','Beim Import werden deine Marken, Klassen, Erfolge und gegebenenfalls die Sammlung durch das gewählte Profil ersetzt.','Datei wählen',()=>file.click())),file,el('span','prof-gap'),back);
  cb.append(head,tabs,body,foot);pane.append(cb);sec.append(pane);menu.append(sec);
  /* Bildschirm «Klasse wählen» */
  const cs=el('section','screen hidden'),cp=el('div','card pane prof-pane'),cc=el('div','card-body'),ct=el('h2','card-title'),sub=el('p','muted'),
    cl=el('div','cls-grid'),co=el('div','hidden'),cf=el('div','row end'),go=el('button','btn btn-primary');
  cs.dataset.screen='class';ct.id='clsTitle';sub.id='clsSub';cl.id='clsList';co.id='clsCols';go.id='clsGo';go.type='button';
  go.addEventListener('click',classGo);
  cf.append(profBtn('Zurück','',()=>{sfx('ui');showScreen(PF.pickKind==='join'?'multi':'mode');}),go);
  cf.firstElementChild.className='btn';
  const details=el('div');details.id='clsDetails';details.setAttribute('aria-atomic','true');
  details.setAttribute('aria-live','polite');
  cc.append(ct,sub,cl,details,co,cf);cp.append(cc);cs.append(cp);menu.append(cs);
  /* Gäste wählen vor dem Beitritt: dieser Hörer sitzt vor dem von bindMenu() */
  const bj=$('btnJoin');
  if(bj)bj.addEventListener('click',e=>{e.stopImmediatePropagation();if(ONLINE.on&&!onlineSession())return;sfx('ui');openClassScreen('join');},true);
  /* Spielstände: Schalter «Profil mitnehmen» für Export und Import */
  const sl=$('saveList');
  if(sl){
    const lab=el('label','field inline'),box=el('input','toggle toggle-primary');
    box.type='checkbox';box.id='profCarry';
    box.addEventListener('change',()=>{PF.carry=box.checked;});
    lab.id='profCarryRow';
    lab.append(el('span','','Profil und Sammlung beim Export und Import mitnehmen'),box);
    sl.parentNode.insertBefore(lab,sl);
  }
  /* Steuerung */
  const keys2=document.querySelector('[data-screen=controls] .keys');
  if(keys2){
    const d=el('div'),k=el('kbd','kbd',PF.keyLabel);
    k.id='profKey';
    d.append(k,el('span','','Sonderfähigkeit der Klasse (Taste links unten neben X)'));
    keys2.insertBefore(d,keys2.children[14]||null);
  }
}
/* Beschriftung der Taste nach der Tastatur: auf der Schweizer Tastatur steht dort Y */
function profKeyLabel(){
  try{
    if(!navigator.keyboard||!navigator.keyboard.getLayoutMap)return;
    navigator.keyboard.getLayoutMap().then(m=>{
      const v=m.get(CLS.key);
      if(!v)return;
      PF.keyLabel=String(v).toUpperCase().slice(0,3);
      const k=$('profKey');
      if(k)k.textContent=PF.keyLabel;
    }).catch(()=>{/* bleibt bei Y */});
  }catch(e){/* bleibt bei Y */}
}
/* HUD: Sonderfähigkeit mit Abklingzeit, Dash-Ladungen des Sturmsoldaten */
function profHudInit(){
  if(!UI.abilities)return null;
  const ab=el('div','abil hidden'),key=el('kbd','kbd kbd-sm'),name=el('span'),cd=el('b'),bar=el('i');
  ab.id='abClass';
  ab.append(key,name,cd,bar);
  UI.abilities.append(ab);
  return {ab,key,name,cd,bar,dash:UI.abDash?UI.abDash.children[1]:null};
}
on('hud',()=>{
  const H=PF.hud||(PF.hud=profHudInit());
  if(!H)return;
  const C=CLASSES[PR.cls],a=C.abil;
  H.ab.classList.toggle('hidden',!a);
  if(H.dash)setTxt(H.dash,cls('storm')?'Dash ×'+((P.dashCd>0?0:1)+(PF.dc>0?0:1)):'Dash');
  for(const [id,m] of markers)if(m.mark&&m.el&&!m.el._cm){m.el._cm=1;m.el.classList.add('cmk');}
  if(!a)return;
  const max=ablCdMax(),on2=cls('storm')&&PR.buffs.adren>0;
  if(H.ab._c!==PR.cls){H.ab._c=PR.cls;H.ab.style.setProperty('--cc',C.css);}
  setTxt(H.key,PF.keyLabel);setTxt(H.name,a.short);
  setTxt(H.cd,on2?Math.ceil(PR.buffs.adren)+' s':(PR.ablCd>0?Math.ceil(PR.ablCd)+' s':'bereit'));
  H.ab.classList.toggle('cd',PR.ablCd>0&&!on2);H.ab.classList.toggle('on',on2);
  setW(H.bar,max>0?(1-clamp(PR.ablCd/max,0,1))*100:100);
});

profLoad();
profInitUi();
profKeyLabel();
