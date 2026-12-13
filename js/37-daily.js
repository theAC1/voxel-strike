'use strict';
/* ---------------- Tägliche Herausforderung (Issue #13) ----------------
   Jeden Tag (UTC) eine Runde, die für alle gleich ist: Welt, Modus, Startausrüstung, zwei Sonderregeln, Wellen, Wetter und
   Angebote leiten sich allein aus dem Datum ab. Kein eigener Modus: die Herausforderung liegt als Zusatz über einem Modus mit Wellen.
   G.daily   Datum 'JJJJ-MM-TT' der laufenden Herausforderung oder '' · G.muts = Kennungen der aktiven Sonderregeln (MUTATORS)
   Zufall    runRnd()/runGen() ersetzen Math.random() an den Stellen, die den Tag festlegen. Jede Stelle hat einen eigenen Strom
             aus Datum, Name und Wellennummer – was der Spieler dazwischen tut, verschiebt nichts. Ausserhalb: Math.random().
   Wertung   Der erste Start eines Tages ist der gewertete Versuch (Eintrag in der Tagesliste ab dem Start), jeder weitere Training.
             Der Eintrag wächst mit jeder Welle und schliesst mit dem Ende der Runde: dann gibt es den Ergebnis-Code und die Marken.
   Speicher  LS.daily = {v,days:{datum:{s,w,t,k,m,n,ts,done,mk,tb,tw}},fr:{datum:[{n,s,w,t}]}} · fr = per Code eingetragene Freunde
   Stand     Regel saves:'suspend' wie im Hardcore, auch über «Überleben»: unterbrechen ja, zurückladen nein.
   Nur Einzelspieler: beim Hosten und Beitreten bleibt G.daily leer.
   Offen     Die Tagesliste im Heimnetz über server.js (zweite Etappe des Issues) fehlt. */
LS.daily='voxelstrike.daily';
G.daily='';G.muts=[];

const MUTATORS={
  heads:   {name:'Nur Kopfschüsse',    desc:'Körpertreffer machen halben Schaden, Kopftreffer doppelten'},
  lowgrav: {name:'Leichte Schwerkraft',desc:'Schwerkraft 60 % – für dich und für die Gegner'},
  bosses:  {name:'Doppelte Bosse',     desc:'Jede Boss-Welle bringt zwei Bosse'},
  noshop:  {name:'Kein Automat',       desc:'Alle Automaten sind ausser Betrieb'},
  boom:    {name:'Sprengstoffwoche',   desc:'Doppelt so viele Wurfgegenstände, deine Explosionen reichen 30 % weiter'},
  night:   {name:'Ewige Nacht',        desc:'Es bleibt Nacht'},
  fragile: {name:'Zerbrechlich',       desc:'50 Leben, dafür doppelter Schild'},
  pacifist:{name:'Pazifist am Bau',    desc:'Keine Geschütze und Fallen'},
  variant: {name:'Eine Variante',      desc:'Alle Gegner haben dieselbe Biom-Variante'},
  rush:    {name:'Schnelle Wellen',    desc:'Keine Pause zwischen den Wellen'}
};
const MUT_ORDER=Object.keys(MUTATORS);
const DAILY_MUT={grav:.6,boomR:1.3,hp:.5,armor:2,interT:2,nightT:.75};
/* Startausrüstung des Tages: Spitzhacke und Pistole hat jeder, dazu w = Waffen · thr = Wurfgegenstände · med/cell = zusätzlich zum Medikit
   mats = Baumaterial zusätzlich · turret = Geschütze (bei «Pazifist am Bau» stattdessen Metall) */
const DAILY_KITS=[
  {w:['xbow'],thr:{molotov:4}},
  {w:['shotgun'],thr:{frost:3}},
  {w:['rifle'],thr:{frag:3}},
  {w:['sniper'],thr:{frag:1},med:1},
  {w:['flame'],thr:{molotov:2}},
  {w:['saw','shotgun'],thr:{frag:1}},
  {w:['rocket'],thr:{frost:1},cell:1},
  {w:['plasma'],thr:{frost:2}},
  {w:['tesla'],thr:{frag:2}},
  {w:['rifle'],thr:{frag:1},mats:{[B.PLANK]:30,[B.BRICK]:24,[B.METAL]:10},turret:1}
];
const DAILY_MARKS=10,DAILY_STREAK_MARKS=2,DAILY_STREAK_CAP=15;      /* Marken für den gewerteten Versuch · je Tag der Serie · bis zu so vielen Tagen */
const DAILY={next:null,cur:null,seed:0,rated:false,rs:{},list:null,sig:'',chk:0,msg:'',msgOk:false,ui:null};

/* ---------- Datum (UTC) ---------- */
let dailyNow=()=>Date.now();                    /* die Uhr der Herausforderung – Prüfskripte überschreiben sie */
const DAY_MS=864e5;
const dayNum=d=>/^\d{4}-\d\d-\d\d$/.test(d)?Math.round(Date.parse(d+'T00:00:00Z')/DAY_MS):NaN;
const dayOf=n=>Number.isFinite(n)&&Math.abs(n)<2e6?new Date(n*DAY_MS).toISOString().slice(0,10):'';
const validDay=d=>typeof d==='string'&&d!==''&&dayOf(dayNum(d))===d;
const dailyToday=()=>dayOf(Math.floor(dailyNow()/DAY_MS));
const fmtDay=d=>d.slice(8,10)+'.'+d.slice(5,7)+'.'+d.slice(0,4);
const fmtTime=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
const WEEKDAYS=['Sonntag','Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag'];
const weekday=d=>WEEKDAYS[new Date(d+'T00:00:00Z').getUTCDay()];

/* ---------- Tages-Setup ---------- */
function dailySeed(date){const n=dayNum(date);return (Math.floor(hash2(n,n>>>5,7741)*0x7ffffffe)+1)|0;}
/* Modi mit Wellen, die schon spielbar sind – «Kernverteidigung» kommt von selbst dazu */
const dailyModes=()=>MODE_ORDER.filter(id=>{const m=MODES[id];return !m.soon&&(has(m,'waves')?m.waves:MODES.waves.waves);});
const gcd=(a,b)=>b?gcd(b,a%b):a;
/* Modus, Ausrüstung und zwei Sonderregeln eines Tages. Die erste Sonderregel und die Ausrüstung wandern Tag für Tag weiter
   (zwei Tage hintereinander gleichen sich nie), der Rest ist aus dem Seed gewürfelt – jede Wahl aus einem eigenen Generator */
function dailySetup(date){
  const n=dayNum(date),seed=dailySeed(date),g=k=>mulberry32(seed^k)(),modes=dailyModes(),M=MUT_ORDER.length;
  const kits=DAILY_KITS.filter(k=>k.w.every(id=>has(WEAPONS,id))),step=[7,11,13,17,19].find(p=>gcd(p,kits.length)===1)||1;
  const a=(n*3+1)%M,b=(a+1+Math.floor(g(0x52)*(M-1)))%M;
  const S={date,seed,mode:modes[Math.floor(g(0x51)*modes.length)]||'waves',muts:[MUT_ORDER[a],MUT_ORDER[b]],
    kit:kits[(n*step)%kits.length]||{w:[],thr:{}},variant:1+Math.floor(g(0x53)*(VARIANTS.length-1))};
  const pz=S.muts.indexOf('pacifist');                              /* Kernverteidigung ohne Geräte wäre kein Spiel: dort die nächste freie Regel */
  if(pz>=0&&MODES[S.mode].devices)S.muts[pz]=MUT_ORDER.find(k=>k!=='pacifist'&&!S.muts.includes(k));
  return S;
}
const mut=k=>G.muts.length>0&&G.muts.includes(k);
const dailyNoDevices=()=>mut('pacifist');       /* für die Geräte (32-devices.js): wahr = keine Geschütze und Fallen setzen */
const mutDesc=(k,S)=>k==='variant'&&S&&VARIANTS[S.variant]?'Alle Gegner sind '+VARIANTS[S.variant].name+'-Gegner':MUTATORS[k].desc;
function kitText(S){
  const K=S.kit,boom=S.muts.includes('boom')?2:1,l=['Pistole'].concat(K.w.map(id=>WEAPONS[id].name)),x=[];
  for(const k of THROW_ORDER)if(K.thr[k])x.push(K.thr[k]*boom+'× '+THROW[k].short);
  if(K.med)x.push('+'+K.med+' Medikit');
  if(K.cell)x.push(K.cell+' Schildzelle');
  if(K.mats)x.push('mehr Baumaterial');
  if(K.turret)x.push(S.muts.includes('pacifist')?'Metall statt Geschütz':K.turret+' Geschütz');
  return l.join(', ')+(x.length?' · '+x.join(', '):'');
}

/* ---------- Gesäter Zufall ---------- */
const strHash=s=>{let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return h|0;};
const runSeed=(name,wave,i)=>(hash2(DAILY.seed^strHash(name),wave|0,(i|0)+1)*4294967296)|0;
/* Zufallszahl 0..1 für eine Stelle, die den Tag festlegt. Mit i (Platz in der Warteschlange o. ä.) ohne Zustand: dieselbe Zahl für
   dasselbe Element, egal wie oft gefragt wird. Ohne i ein fortlaufender Strom je (strom, welle); sein Stand liegt im Spielstand */
function runRnd(name,wave,i){
  if(!G.daily)return Math.random();
  if(i!==undefined)return mulberry32(runSeed(name,wave,i))();
  const k=name+':'+(wave|0);
  let a=has(DAILY.rs,k)?DAILY.rs[k]:runSeed(name,wave,-1);
  a=a+0x6D2B79F5|0;DAILY.rs[k]=a;                                   /* Schritt von mulberry32 mit offenem Zustand */
  let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;
  return ((t^t>>>14)>>>0)/4294967296;
}
/* frischer Generator für eine Stelle, die ihre Welle in einem Zug auswürfelt (Wellenliste, Wetter, Reliktkarten, Kiste) */
function runGen(name,wave){return G.daily?mulberry32(runSeed(name,wave,-2)):Math.random;}
/* Die Beute-Funktionen würfeln mit Math.random(); für die Versorgungskiste des Tages bekommen sie für einen Aufruf den Tagesgenerator */
function withRnd(rnd,fn){const o=Math.random;Math.random=rnd;try{return fn();}finally{Math.random=o;}}
/* Tageszeit zählt für die Wellen nach Plan statt nach der Uhr des Spielers: je vier Wellen Tag, vier Wellen Nacht */
const dailyNight=w=>mut('night')||Math.sin((.07+.12*w)*Math.PI*2)<0;
function dailySupply(w){
  const luck=clamp(w*.015,0,.6);                                    /* Glück ohne den Standort des Spielers */
  return withRnd(runGen('supply',w),()=>[rollWeapon('supply',luck),{k:'ammo'},{k:'health'},rollMisc(),rollMisc()]);
}
addMod('waveNight',(v,w)=>G.daily?dailyNight(w):v);
addMod('eventCtx',(v,w)=>G.daily?[-1,dailyNight(w)]:v);              /* kein Biom-Vorteil, Nacht nach Plan */
addMod('supplyLoot',(items,p)=>G.daily?dailySupply(p&&p.dw?p.dw:G.wave):items);
on('waveCleared',n=>{                                                /* Kiste dieser Welle merken – sie landet oft erst in der nächsten */
  if(G.daily)for(let i=projs.length-1;i>=0;i--)if(projs[i].kind==='supply'&&projs[i].auth&&!projs[i].dw){projs[i].dw=n;break;}
});

/* ---------- Sonderregeln ---------- */
addMod('rule',(v,k)=>k==='saves'&&G.daily?'suspend':v);
addMod('hitDmg',(v,e,info)=>mut('heads')&&e&&!ENEMY[e.type].nohead?v*(info&&info.head?2:.5):v);     /* Gegner ohne Kopf bleiben, wie sie sind */
addMod('gravity',v=>mut('lowgrav')?v*DAILY_MUT.grav:v);
addMod('waveQueue',q=>{
  if(mut('bosses'))for(let i=q.length-1;i>=0;i--)if(ENEMY[q[i]].boss)q.splice(i,0,q[i]);
  return q;
});
addMod('waveBanner',(t,w)=>{
  if(!G.daily||w!==G.wave)return t;
  if(mut('bosses')&&w%5===0)t+=' Gleich zweimal!';
  const V=mut('variant')&&DAILY.cur?VARIANTS[DAILY.cur.variant]:null;
  return V?String(t).replace(/ · [^·]*-Gegner darunter$/,'')+(w%5===0?'':' · nur '+V.name+'-Gegner'):t;
});
on('updateAuth',()=>{                                               /* Boss-Leiste: nach dem ersten Boss dem zweiten folgen */
  if(!mut('bosses')||G.bossId||G.wave%5!==0)return;
  const b=enemies.find(e=>!e.dead&&ENEMY[e.type].boss);
  if(b)G.bossId=b.id;
});
const atVendor=()=>!!look&&look.t<4.6&&getB(look.x,look.y,look.z)===B.VENDOR;
INTERACT.push(()=>{
  if(!mut('noshop')||!atVendor())return false;
  popup('Automat ausser Betrieb','warn');sfx('empty');
  return true;
});
PROMPTS.push(()=>mut('noshop')&&atVendor()?'Automat ausser Betrieb  ·  Sonderregel «Kein Automat»':'');
addMod('shopLock',(v,k)=>{
  if(mut('noshop'))return 'Sonderregel «Kein Automat»';
  if(v||!G.daily)return v;
  if(mut('pacifist')&&k==='turret')return 'Sonderregel «Pazifist am Bau»';
  /* gleiche Bedingungen für alle: die Freischaltung «Automat-Sortiment» aus dem Profil ruht in der Herausforderung */
  return (k==='glider'||k==='drone')&&typeof CLS==='object'&&G.wave<CLS.lockWave?'In der Herausforderung ab Welle '+CLS.lockWave+' im Sortiment':v;
});
addMod('throwMax',v=>mut('boom')?v*2:v);
addMod('projOpts',o=>{if(mut('boom')&&o&&o.r>0)o.r*=DAILY_MUT.boomR;return o;});
on('update',()=>{if(mut('night')&&isAuth())G.dayT=DAILY_MUT.nightT;});
addMod('maxHp',v=>mut('fragile')?v*DAILY_MUT.hp:v);
addMod('maxArmor',v=>mut('fragile')?v*DAILY_MUT.armor:v);
addMod('canPlace',(v,b)=>{
  if(!v||!mut('pacifist')||(b!==B.TURRET&&!(typeof DEV_BY_BLOCK!=='undefined'&&DEV_BY_BLOCK[b])))return v;
  popup('Pazifist am Bau: keine Geschütze und Fallen','warn');sfx('empty');build.cd=.45;
  return false;
});
addMod('variant',v=>mut('variant')&&DAILY.cur?DAILY.cur.variant:v);
addMod('interT',v=>mut('rush')?Math.min(v,DAILY_MUT.interT):v);

/* ---------- Tagesliste (localStorage) ---------- */
const dInt=(v,max)=>clamp(Math.floor(+v)||0,0,max);
const dRow=r=>({n:cleanName(r.n),s:dInt(r.s,268435455),w:dInt(r.w,1023),t:dInt(r.t,65535)});
/* Einträge werden beim Lesen bereinigt – der Speicher könnte von Hand verändert sein */
function dailyClean(d){
  const o={v:1,days:{},fr:{}};
  if(!d||typeof d!=='object'||Array.isArray(d))return o;
  if(d.days&&typeof d.days==='object')for(const k of Object.keys(d.days).filter(validDay).sort().slice(-400)){
    const e=d.days[k];
    if(!e||typeof e!=='object')continue;
    o.days[k]=Object.assign(dRow(e),{k:dInt(e.k,1e6),m:has(MODES,e.m)?e.m:'waves',ts:+e.ts||0,done:e.done?1:0,mk:dInt(e.mk,999),tb:dInt(e.tb,268435455),tw:dInt(e.tw,1023)});
  }
  if(d.fr&&typeof d.fr==='object')for(const k of Object.keys(d.fr).filter(validDay).sort().slice(-60)){
    if(Array.isArray(d.fr[k]))o.fr[k]=d.fr[k].filter(r=>r&&typeof r==='object').slice(0,30).map(dRow);
  }
  return o;
}
function dailyLoad(){DAILY.list=dailyClean(lsGet(LS.daily));return DAILY.list;}
function dailyStore(){return lsSet(LS.daily,DAILY.list);}
function dailyReset(){DAILY.list=dailyClean(null);try{localStorage.removeItem(LS.daily);}catch(e){console.warn('Löschen fehlgeschlagen:',e.message);}}
const dailyEntry=date=>has(DAILY.list.days,date)?DAILY.list.days[date]:null;
/* Tage in Folge mit gewertetem Versuch, endend an ref (ist ref noch offen, zählt die Serie bis gestern weiter) */
function dailyStreak(ref){
  let n=dayNum(ref||dailyToday()),c=0;
  if(!dailyEntry(dayOf(n)))n--;
  while(dailyEntry(dayOf(n))){c++;n--;}
  return c;
}
function dailyBest(){
  let b=null;
  for(const d in DAILY.list.days){const e=DAILY.list.days[d];if(e.done&&(!b||e.s>b.s))b={d,s:e.s,w:e.w};}
  return b;
}
/* Liegt ein unterbrochener gewerteter Versuch dieses Tages im Speicherplatz «run»? */
function dailySuspended(date){
  const d=readSave('run'),s=d&&d.ext&&typeof d.ext==='object'?d.ext.daily:null;
  return !!(s&&typeof s==='object'&&s.d===date&&s.r);
}
/* Lauf beginnt: wahr = gewerteter Versuch (der erste des Tages) */
function dailyBegin(S){
  if(dailyEntry(S.date))return false;
  DAILY.list.days[S.date]={n:cleanName(SET.name),s:0,w:0,t:0,k:0,m:S.mode,ts:dailyNow(),done:0,mk:0,tb:0,tw:0};
  dailyStore();
  return true;
}
/* Abschluss des gewerteten Versuchs: Marken über das Profil – 10, dazu 2 je Tag der Serie */
function dailyClose(date){
  const e=dailyEntry(date);
  if(!e||e.done)return 0;
  e.done=1;
  e.mk=DAILY_MARKS+DAILY_STREAK_MARKS*Math.min(DAILY_STREAK_CAP,dailyStreak(date));
  if(typeof profGain==='function'){profGain(e.mk);profSave();}
  dailyStore();
  return e.mk;
}
/* Stand der laufenden Runde in die Tagesliste schreiben; final = Runde ist zu Ende */
function dailyRecord(final){
  if(!G.daily)return;
  let e=dailyEntry(G.daily);
  if(DAILY.rated){
    if(!e)e=DAILY.list.days[G.daily]={n:'',s:0,w:0,t:0,k:0,m:G.mode,ts:dailyNow(),done:0,mk:0,tb:0,tw:0};
    if(e.done)return;
    Object.assign(e,dRow({n:SET.name,s:G.score,w:G.wave,t:G.stats.time}),{k:dInt(G.kills,1e6),m:G.mode});
    if(final)dailyClose(G.daily);
  }else if(e&&G.score>e.tb){e.tb=dInt(G.score,268435455);e.tw=dInt(G.wave,1023);}
  dailyStore();
}
/* Offene Einträge, deren Runde sich nicht mehr fortsetzen lässt (Tab geschlossen, Stand überschrieben), zählen mit ihrem letzten Stand */
function dailySweep(){
  if(state!=='menu')return;
  for(const d in DAILY.list.days)if(!DAILY.list.days[d].done&&!dailySuspended(d))dailyClose(d);
}

/* ---------- Ergebnis-Code ----------
   Datum, Punkte, Welle, Zeit und Name als Bitfolge, dahinter 20 Bit Prüfsumme; je 5 Bit ein Zeichen aus einem Alphabet ohne
   0, 1, I und O. Die Prüfsumme fängt Tippfehler ab, keine Fälschung. */
const CODE_ABC='23456789ABCDEFGHJKLMNPQRSTUVWXYZ',CODE_VER=1,CODE_DAY0=19723;      /* Tag 0 = 01.01.2024 */
function codeSum(bits){
  let h=0x811c9dc5^0x5a17;
  for(let i=0;i<bits.length;i++)h=Math.imul(h^(bits[i]+1+(i&7)),16777619);
  h^=h>>>15;h=Math.imul(h,0x2c1b3c6d);h^=h>>>12;
  return (h>>>0)%1048576;
}
function dailyCode(r){
  const bits=[],put=(v,n)=>{for(let i=n-1;i>=0;i--)bits.push(Math.floor(v/Math.pow(2,i))%2);};
  const q=dRow(r),nb=Array.from(new TextEncoder().encode(q.n)).slice(0,63);
  put(CODE_VER,3);put(clamp(dayNum(r.d)-CODE_DAY0,0,32767),15);put(q.s,28);put(q.w,10);put(q.t,16);put(nb.length,6);
  for(const b of nb)put(b,8);
  while(bits.length%5)bits.push(0);
  put(codeSum(bits),20);
  let s='';
  for(let i=0;i<bits.length;i+=5)s+=CODE_ABC[bits[i]*16+bits[i+1]*8+bits[i+2]*4+bits[i+3]*2+bits[i+4]];
  return s.replace(/(.{5})(?=.)/g,'$1-');
}
/* -> {d,n,s,w,t} oder {err:'verständliche Meldung'} */
function dailyReadCode(text){
  const s=String(text||'').toUpperCase().replace(/[\s\-–—_.:]/g,''),bits=[];
  if(!s)return {err:'Bitte zuerst einen Ergebnis-Code einfügen.'};
  for(const c of s){
    const v=CODE_ABC.indexOf(c);
    if(v<0)return {err:'Das Zeichen «'+c+'» kommt in Ergebnis-Codes nicht vor (es gibt weder 0 und 1 noch I und O). Bitte den Code prüfen.'};
    for(let i=4;i>=0;i--)bits.push(v>>i&1);
  }
  if(bits.length<100)return {err:'Der Code ist zu kurz – da fehlt ein Stück.'};
  const body=bits.slice(0,-20),bad={err:'Die Prüfsumme stimmt nicht: Der Code ist vertippt oder unvollständig.'};
  let p=0;
  const get=n=>{let v=0;for(let i=0;i<n;i++)v=v*2+(body[p++]||0);return v;};
  if(bits.slice(-20).reduce((v,b)=>v*2+b,0)!==codeSum(body))return bad;
  if(get(3)!==CODE_VER)return {err:'Der Code stammt aus einer anderen Spielversion.'};
  const d=dayOf(get(15)+CODE_DAY0),sc=get(28),w=get(10),t=get(16),n=get(6),rest=body.length-p-n*8;
  if(!d||rest<0||rest>=5)return bad;
  const nb=new Uint8Array(n);
  for(let i=0;i<n;i++)nb[i]=get(8);
  return {d,n:cleanName(new TextDecoder().decode(nb)),s:sc,w,t};
}
/* Code eines Freundes in die Tagesliste von heute eintragen -> {ok,msg} */
function dailyAddCode(text){
  const r=dailyReadCode(text),today=dailyToday();
  if(r.err)return {ok:false,msg:r.err};
  if(r.d!==today)return {ok:false,msg:'Dieser Code gehört zur Herausforderung vom '+fmtDay(r.d)+'. Eintragen lassen sich nur Ergebnisse von heute ('+fmtDay(today)+').'};
  const e=dailyEntry(today),same=q=>q.n===r.n&&q.s===r.s&&q.w===r.w&&q.t===r.t;
  if(e&&e.done&&same(e))return {ok:false,msg:'Das ist dein eigener Code – dein Ergebnis steht schon in der Liste.'};
  const l=DAILY.list.fr[today]||(DAILY.list.fr[today]=[]),i=l.findIndex(q=>q.n===r.n),row={n:r.n,s:r.s,w:r.w,t:r.t};
  if(i>=0&&same(l[i]))return {ok:false,msg:r.n+' steht mit diesem Ergebnis schon in der Liste.'};
  if(i<0&&l.length>=30)return {ok:false,msg:'Die Tagesliste ist voll (30 Einträge).'};
  if(i>=0)l[i]=row;else l.push(row);
  dailyStore();
  return {ok:true,msg:r.n+' eingetragen: '+fmt(r.s)+' Punkte, Welle '+r.w+'.'};
}
/* Zeilen der Tagesliste eines Datums, beste zuerst · me = eigener Eintrag */
function dailyRows(date){
  const e=dailyEntry(date),rows=(DAILY.list.fr[date]||[]).map(r=>Object.assign({me:false,open:false},r));
  if(e)rows.push({me:true,open:!e.done,n:e.n,s:e.s,w:e.w,t:e.t});
  return rows.sort((a,b)=>b.s-a.s||b.w-a.w||a.t-b.t);
}

/* ---------- Ablauf ---------- */
/* Herausforderung von heute starten (S = anderes Setup, für Prüfskripte). Der erste Start des Tages wird gewertet */
function startDaily(S){
  DAILY.next=S||dailySetup(dailyToday());
  NET.mode='solo';NET.id=1;
  beginRun(DAILY.next.seed,null,DAILY.next.mode);
}
function dailyResume(){
  if(dailySuspended(dailyToday()))loadSlot('run');
}
on('reset',()=>{
  const S=DAILY.next;
  DAILY.next=null;DAILY.cur=null;DAILY.rs={};DAILY.rated=false;DAILY.seed=0;
  G.daily='';G.muts=[];
  if(!S||NET.mode!=='solo')return;
  G.daily=S.date;G.muts=S.muts.filter(k=>has(MUTATORS,k));
  DAILY.cur=S;DAILY.seed=dailySeed(S.date);DAILY.rated=dailyBegin(S);
  if(typeof profPacksSync==='function')profPacksSync(0);            /* gleiches Reliktangebot für alle: ohne die Pakete aus dem Profil */
});
/* Alle spielen als Rekrut mit der Ausrüstung des Tages – was giveStartKit() und eine Klasse eben verteilt haben, wird ersetzt.
   Am Ereignis 'start' statt 'startKit': dort ist die Klasse des Profils schon gesetzt */
function dailyKit(){
  const K=DAILY.cur.kit,boom=mut('boom')?2:1;
  if(typeof PR.cls==='string')PR.cls='rekrut';
  PR.med=1+(K.med|0);PR.cell=K.cell|0;P.armor=0;
  inv.weapons={pick:newWeapon('pick',0),pistol:newWeapon('pistol',0)};
  for(const id of K.w)if(has(WEAPONS,id))inv.weapons[id]=newWeapon(id,0);
  inv.cur=K.w.find(id=>has(inv.weapons,id)&&WEAPONS[id].kind!=='saw')||'pistol';inv.last=inv.cur==='pistol'?'pick':'pistol';
  for(const k of THROW_ORDER)inv.throw[k]=Math.min(throwMax(k),(K.thr[k]|0)*boom);
  inv.thr=THROW_ORDER.find(k=>inv.throw[k]>0)||'frag';
  for(const b of BUILD_LIST)inv.mats[b]=0;
  inv.mats[B.PLANK]=24;inv.mats[B.BRICK]=12;inv.mats[B.PAD]=2;
  if(K.mats)for(const b in K.mats)inv.mats[b]+=K.mats[b];
  if(K.turret){if(mut('pacifist'))inv.mats[B.METAL]+=8*K.turret;else inv.mats[B.TURRET]+=K.turret;}
}
addMod('startLoot',v=>G.daily?false:v);                              /* kein Gewehr am Startpunkt: die Ausrüstung des Tages gilt */
addMod('startBanner',t=>G.daily&&!G.wave?'Herausforderung vom '+fmtDay(G.daily)+' · '+G.muts.map(k=>MUTATORS[k].name).join(' · '):t);
on('start',fromSave=>{
  dailyHudFill();
  if(!G.daily)return;
  if(!fromSave&&DAILY.cur)dailyKit();
  P.hp=Math.min(P.hp,maxHp());
  if(mut('night'))G.dayT=DAILY_MUT.nightT;
  if(!fromSave)toast(DAILY.rated?'Gewerteter Versuch – er zählt für die Tagesliste':'Training – zählt nicht für die Tagesliste');
});
on('waveStart',n=>{for(const k in DAILY.rs)if(+k.split(':')[1]<n-1)delete DAILY.rs[k];});
on('waveClear',()=>dailyRecord(false));
on('over',()=>dailyRecord(true));
on('save',o=>{
  if(!G.daily||!DAILY.cur)return;
  o.daily={d:G.daily,m:G.muts.slice(),va:DAILY.cur.variant|0,r:DAILY.rated?1:0,rs:Object.assign({},DAILY.rs),a:Math.round(P.armor),th:Object.assign({},inv.throw)};
});
on('restore',o=>{
  const s=o.daily;
  if(!s||typeof s!=='object'||Array.isArray(s)||!validDay(s.d))return;
  if(NET.mode!=='solo'){                                             /* Herausforderung gibt es nur allein: der Stand verfällt als solcher */
    if(ownSuspend(readSave('run')))deleteSave('run');
    toast('Die Herausforderung gibt es nur im Einzelspieler – die Runde läuft als gewöhnliches Spiel weiter');
    return;
  }
  G.daily=s.d;G.muts=[...new Set(Array.isArray(s.m)?s.m.filter(k=>has(MUTATORS,k)):[])].slice(0,4);
  DAILY.cur=Object.assign(dailySetup(s.d),{mode:G.mode,muts:G.muts.slice(),variant:clamp(s.va|0,1,VARIANTS.length-1)});
  DAILY.seed=dailySeed(s.d);DAILY.rated=!!s.r;DAILY.rs={};
  /* die laufende Welle beginnt nach dem Laden neu: ihre Ströme fangen wieder vorn an */
  if(s.rs&&typeof s.rs==='object')for(const k of Object.keys(s.rs).slice(0,64))if(/^\w{1,16}:\d{1,4}$/.test(k)&&+k.split(':')[1]<=G.wave)DAILY.rs[k]=s.rs[k]|0;
  if(typeof profPacksSync==='function')profPacksSync(0);
  /* Leben, Schild und Würfe wurden vor den Sonderregeln geladen */
  P.hp=clamp(P.hp,1,maxHp());P.armor=clamp(+s.a||0,0,maxArmor());
  if(s.th&&typeof s.th==='object')for(const k of THROW_ORDER)inv.throw[k]=clamp(s.th[k]|0,0,throwMax(k));
  if(DAILY.rated&&!dailyEntry(s.d))dailyRecord(false);
});
addMod('overRows',rows=>{
  if(!G.daily)return rows;
  const e=dailyEntry(G.daily),st=dailyStreak(G.daily);
  rows.splice(1,0,['Herausforderung',fmtDay(G.daily)+' · '+(DAILY.rated?'gewertet':'Training')],['Sonderregeln',G.muts.map(k=>MUTATORS[k].name).join(' · ')||'keine']);
  if(DAILY.rated&&e)rows.push(['Serie',st+(st===1?' Tag':' Tage')+' in Folge'],['Marken für die Herausforderung','+'+e.mk]);
  else if(e)rows.push(['Gewerteter Versuch',fmt(e.s)+' Punkte · Welle '+e.w],['Bestes Training heute',fmt(e.tb)+' Punkte']);
  return rows;
});

/* ---------- Oberfläche: Karte im Hauptmenü, Bildschirm «Herausforderung», Pausenmenü, HUD, Abrechnung ---------- */
const MUT_SYMBOLS={heads:'mark',lowgrav:'move',bosses:'curse',noshop:'lock',boom:'fire',
  night:'timer',fragile:'pulse',pacifist:'wall',variant:'creature',rush:'bolt'};
function dailyChips(muts,S,cls){
  const w=el('div','daily-muts'+(cls?' '+cls:''));
  for(const k of muts){
    const c=el('div','daily-mut');
    c.append(pixelIcon(MUT_SYMBOLS[k]),el('b','',MUTATORS[k].name),el('span','',mutDesc(k,S)));
    w.append(c);
  }
  return w;
}
function dailyCopy(text,input){
  if(input){input.focus();input.select();}
  try{
    if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(text).then(()=>toast('Code kopiert'),()=>toast('Code ist markiert – mit Strg+C kopieren'));
    else toast('Code ist markiert – mit Strg+C kopieren');
  }catch(e){toast('Code ist markiert – mit Strg+C kopieren');}
}
function dailyCodeBox(code,label){
  const box=el('div','daily-code'),inp=el('input','input'),b=el('button','btn btn-sm','Kopieren');
  inp.readOnly=true;inp.value=code;inp.setAttribute('aria-label',label);
  inp.addEventListener('focus',()=>inp.select());
  b.type='button';b.addEventListener('click',()=>{sfx('ui');dailyCopy(code,inp);});
  box.append(el('small','',label),inp,b);
  return box;
}
const dailyLeft=()=>{const ms=DAY_MS-dailyNow()%DAY_MS,h=Math.floor(ms/36e5),m=Math.floor(ms%36e5/6e4);return (h?h+' h ':'')+m+' min';};
/* Karte im Hauptmenü */
function dailyRenderCard(){
  const U=DAILY.ui;
  if(!U)return;
  dailySweep();
  const today=dailyToday(),S=dailySetup(today),e=dailyEntry(today),st=dailyStreak(today);
  const head=el('div','daily-card-head');
  head.append(pixelIcon('trophy'),el('small','','Tägliche Herausforderung'),el('b','',MODES[S.mode].name),el('span','',weekday(today)+', '+fmtDay(today)));
  const foot=el('div','daily-card-foot');
  foot.append(el('span',e?(e.done?'done':'open'):'new',e?(e.done?'Heute gewertet: '+fmt(e.s)+' Punkte · Welle '+e.w:(dailySuspended(today)?'Gewerteter Versuch unterbrochen':'Gewerteter Versuch läuft')):'Dein gewerteter Versuch ist offen'),
    el('span','',st?'Serie '+st+(st===1?' Tag':' Tage'):''));
  U.card.replaceChildren(head,dailyChips(S.muts,S,'small'),foot,el('span','daily-link','Zur Herausforderung  →'));
}
function dailyTable(head,rows){
  const t=el('table','table table-sm daily-table'),th=el('tr');
  for(const h of head)th.append(el('th','',h));
  t.append(th);
  for(const r of rows){
    const tr=el('tr',r.cls||'');
    r.c.forEach((c,i)=>tr.append(el('td',i>0&&typeof c==='number'?'num':'',typeof c==='number'?fmt(c):String(c))));
    t.append(tr);
  }
  return t;
}
/* Bildschirm «Herausforderung» */
function dailyRender(){
  const U=DAILY.ui;
  if(!U)return;
  dailySweep();
  const today=dailyToday(),S=dailySetup(today),e=dailyEntry(today),susp=dailySuspended(today),st=dailyStreak(today),best=dailyBest();
  DAILY.sig=today;
  U.date.replaceChildren(el('b','',weekday(today)+', '+fmtDay(today)),el('span','','wechselt in '+dailyLeft()+' (Mitternacht UTC)'));
  /* links: was heute gilt */
  const facts=el('dl','daily-facts');
  for(const [k,v] of [['Modus',MODES[S.mode].name],['Startausrüstung',kitText(S)],['Klasse','Rekrut – für alle gleich'],['Welt','Nr. '+S.seed]])facts.append(el('dt','',k),el('dd','',v));
  const state2=el('p','daily-state '+(e?(e.done?'done':'open'):'new'),e
    ?(e.done?'Dein gewerteter Versuch von heute: '+fmt(e.s)+' Punkte, Welle '+e.w+', '+fmtTime(e.t)+' · +'+e.mk+' Marken. Jeder weitere Start ist Training.'
      :(susp?'Unterbrochen. Du kannst den Versuch einmal fortsetzen.':'Dein gewerteter Versuch läuft noch.'))
    :'Der erste Versuch zählt auch bei Abbruch. Danach ist jeder Start Training.');
  const go=el('button','btn btn-primary',susp?'Gewerteten Versuch fortsetzen':(e?'Training starten':'Gewerteten Versuch starten'));
  go.type='button';go.id='dailyGo';
  go.addEventListener('click',()=>{sfx('ui');if(dailySuspended(dailyToday()))dailyResume();else startDaily();});
  const left=el('div','daily-col');
  const stat=el('div','daily-stats');
  for(const [v,l] of [[st+(st===1?' Tag':' Tage'),'in Folge'],[best?fmt(best.s):'–',best?'Bestwert · '+fmtDay(best.d):'Bestwert'],[String(Object.keys(DAILY.list.days).length),'gespielte Tage']]){
    const c=el('div');c.append(el('b','',v),el('small','',l));stat.append(c);
  }
  left.append(facts,el('h3','daily-sub','Sonderregeln des Tages'),dailyChips(S.muts,S),el('h3','daily-sub','Deine Serie'),stat);
  state2.prepend(pixelIcon(e?.done?'check':e?'timer':'star'));
  U.actions.replaceChildren(state2,go);
  /* rechts: Tagesliste, Code, Serie */
  const right=el('div','daily-col'),rows=dailyRows(today);
  right.append(el('h3','daily-sub','Tagesliste'));
  right.append(rows.length?dailyTable(['#','Name','Punkte','Welle','Zeit'],rows.map((r,i)=>({cls:r.me?'me':'',c:[String(i+1),r.n+(r.me?(r.open?' (du, läuft)':' (du)'):''),r.s,r.w,fmtTime(r.t)]})))
    :el('p','muted','Noch kein Ergebnis von heute. Spiel den gewerteten Versuch oder trag den Code eines Freundes ein.'));
  if(e&&e.tb)right.append(el('p','muted','Dein bestes Training heute: '+fmt(e.tb)+' Punkte, Welle '+e.tw+' (zählt nicht).'));
  if(e&&e.done)right.append(dailyCodeBox(dailyCode(Object.assign({d:today},e)),'Dein Ergebnis-Code'));
  const add=el('form','daily-add'),inp=el('input','input'),ab=el('button','btn','Eintragen');
  inp.id='dailyCodeIn';inp.placeholder='Code eines Freundes, z. B. K7M2P-9QXTR-…';inp.autocomplete='off';inp.spellcheck=false;inp.maxLength=160;
  inp.setAttribute('aria-label','Ergebnis-Code eines Freundes');
  ab.type='submit';
  add.addEventListener('submit',ev=>{
    ev.preventDefault();
    const r=dailyAddCode(inp.value);
    DAILY.msg=r.msg;DAILY.msgOk=r.ok;sfx(r.ok?'pickup':'empty');
    if(r.ok)dailyRender();
    else{U.msg.textContent=r.msg;U.msg.className='daily-msg err';}
  });
  add.append(inp,ab);
  U.msg=el('p','daily-msg'+(DAILY.msg?(DAILY.msgOk?' ok':' err'):''),DAILY.msg);
  U.msg.setAttribute('role','status');
  right.append(add,U.msg);
  const past=Object.keys(DAILY.list.days).filter(d=>d!==today).sort().reverse().slice(0,4);
  if(past.length)right.append(el('h3','daily-sub','Deine letzten Tage'),dailyTable(['Datum','Modus','Punkte','Welle','Zeit'],past.map(d=>{const q=DAILY.list.days[d];return {c:[fmtDay(d),MODES[q.m].name,q.s,q.w,fmtTime(q.t)]};})));
  U.body.replaceChildren(left,right);
}
function openDaily(){
  DAILY.msg='';
  dailyRender();
  showScreen('daily');
}
/* Pausenmenü und HUD: die Sonderregeln der laufenden Runde */
function dailyHudFill(){
  const U=DAILY.ui;
  if(!U)return;
  U.pause.classList.toggle('hidden',!G.daily);U.hud.classList.toggle('hidden',!G.daily);U.over.classList.add('hidden');
  if(!G.daily)return;
  const kind=DAILY.rated?'gewertet':'Training';
  U.pause.replaceChildren(el('h3','daily-sub','Herausforderung vom '+fmtDay(G.daily)+' · '+kind),dailyChips(G.muts,DAILY.cur,'small'));
  U.hud.replaceChildren(el('b','','Tageslauf · '+kind),...G.muts.map(k=>{
    const item=el('span','',MUTATORS[k].name);item.prepend(pixelIcon(MUT_SYMBOLS[k]));return item;
  }));
}
function dailyInitUi(){
  const menu=$('menu'),hud=$('hud'),main=document.querySelector('[data-screen=main]'),nav=document.querySelector('.mainnav');
  if(DAILY.ui||!menu||!hud||!main||!nav)return;
  const U=DAILY.ui={};
  /* Karte im Hauptmenü */
  U.card=el('button','daily-card');
  U.card.type='button';U.card.id='dailyCard';
  U.card.addEventListener('click',()=>{sfx('ui');openDaily();});
  nav.after(U.card);
  /* Bildschirm «Herausforderung» */
  const sec=el('section','screen hidden'),pane=el('div','card pane daily-pane'),cb=el('div','card-body'),head=el('header','daily-head'),foot=el('div','row end'),
    back=el('button','btn','Zurück');
  sec.dataset.screen='daily';sec.classList.add('sheet');
  U.date=el('div','daily-date');U.body=el('div','daily-cols');U.body.id='dailyBody';
  head.append(el('h2','card-title','Tägliche Herausforderung'),U.date);
  back.type='button';back.dataset.back='';
  U.actions=el('div','daily-action');
  foot.classList.add('daily-foot');foot.append(U.actions,back);
  cb.append(head,U.body,foot);pane.append(cb);sec.append(pane);menu.append(sec);
  /* Pausenmenü */
  U.pause=el('div','daily-pause hidden');U.pause.id='dailyPause';
  const pt=$('pauseTitle');
  if(pt)pt.parentNode.insertBefore(U.pause,pt.nextSibling);
  /* HUD */
  U.hud=el('div','hidden');U.hud.id='dailyHud';
  hud.append(U.hud);
  /* Abrechnung: Ergebnis-Code zum Kopieren */
  U.over=el('div','hidden');U.over.id='dailyOver';
  const os=$('overStats');
  if(os)os.parentNode.insertBefore(U.over,os);
}
on('over',()=>{                                                      /* nach dailyRecord(true): der Code steht fest */
  const U=DAILY.ui,e=G.daily?dailyEntry(G.daily):null;
  if(!U||!G.daily)return;
  U.hud.classList.add('hidden');
  U.over.classList.toggle('hidden',!(DAILY.rated&&e&&e.done));
  if(DAILY.rated&&e&&e.done)U.over.replaceChildren(dailyCodeBox(dailyCode(Object.assign({d:G.daily},e)),'Dein Ergebnis-Code – Freunde tragen ihn unter «Tägliche Herausforderung» ein'));
});
/* Im Menü: Karte aktuell halten, um Mitternacht (UTC) wechselt die Herausforderung auch bei offenem Bildschirm */
on('frame',()=>{
  const now=performance.now(),U=DAILY.ui;
  if(!U||state!=='menu'||now-DAILY.chk<1000)return;
  DAILY.chk=now;
  const today=dailyToday(),e=dailyEntry(today),sig=today+'|'+(e?e.done+':'+e.s:'')+'|'+dailyStreak(today);
  if(U.card._sig!==sig){U.card._sig=sig;dailyRenderCard();}
  if(DAILY.sig&&DAILY.sig!==today&&!U.body.closest('.screen').classList.contains('hidden')){DAILY.msg='';dailyRender();}
});

dailyLoad();
dailyInitUi();
dailyRenderCard();
