'use strict';
/* ---------------- Dynamische Musik (Issue #5) ----------------
   Vollständig erzeugt, keine Dateien. Eine Kennzahl steuert alles: die Spannung (0 bis 1). Sie gleitet über etwa 3 s
   zum Zielwert der Spiellage (musGoal). Die Fläche trägt in Ruhe ein leises Glockenmotiv. Dazu kommen Bass ab 0,3,
   Schlagwerk ab 0,5, Melodie ab 0,7; unter 30 % Leben zusätzlich ein Herzschlag. Biom und Tageszeit färben
   (MUS_BIOME), übernommen wird beides am Taktanfang.

   Signalweg: Stimmen -> mu.duck (Wegducken bei Akzenten) -> mu.lp (Tiefpass, in der Pause zu) -> mu.bus (Pause: halb)
              -> musGain (Regler «Musik», 09-audio.js) -> Ausgang
   Takt: updateMusic() hängt am Haken 'frame' und plant Sechzehntel rund 100 ms im Voraus über AC.currentTime.
   Geplant wird nur, wenn der AudioContext läuft und der Regler über 0 steht. Jede Stimme gibt ihre Knoten bei
   'ended' wieder frei; mehr als MUS_MAXV Stimmen gleichzeitig werden nicht geplant.
   musicDebug() liefert den Zustand für das Prüfskript (tools/test/musik.js). */
const MUS_MAXV=12,MUS_LOOK=.12,MUS_TAU=1,MUS_LP_OPEN=16000,MUS_LP_PAUSE=390;
const MUS_DET=[-7,6,-4,8];            /* Verstimmung der vier Stimmen der Fläche in Cent */
/* Je Biom (Reihenfolge wie BIOMES): root = Grundton (MIDI) · sc = Tonleiter in Halbtönen · bpm = Tempo
   prog = Stufenfolge, je zwei Takte · open = leere Quinten statt Terzschichtung · po = Fläche und Melodie höher
   thin = Fläche und Bass leiser (dünner Klang) */
const MUS_BIOME=[
  {root:48,sc:[0,2,4,5,7,9,11],bpm:96,prog:[0,5,3,4]},                  /* Wiese: Dur */
  {root:53,sc:[0,1,3,5,7,8,10],bpm:90,prog:[0,1,0,6]},                  /* Wüste: phrygisch */
  {root:57,sc:[0,2,4,7,9],bpm:88,prog:[0,2,3,1],po:12,thin:.6},         /* Schneeland: hoch und dünn */
  {root:50,sc:[0,2,5,7,10],bpm:92,prog:[0,3,0,4],open:true},            /* Felsgebirge: leere Quinten */
  {root:43,sc:[0,2,3,5,7,8,10],bpm:82,prog:[0,5,3,4]},                  /* Sumpf: tief und moll */
  {root:49,sc:[0,1,3,5,6,8,10],bpm:104,prog:[0,4,0,1]},                 /* Aschland: Tritonus über dem Grundton */
  {root:51,sc:[0,2,4,6,8,10],bpm:100,prog:[0,1,2,1]},                   /* Pilzwald: Ganzton */
  {root:45,sc:[0,2,3,5,7,9,10],bpm:94,prog:[0,3,0,6]}                   /* Herbstwald: dorisch */
];
/* Ruf und Antwort über vier Takte. Die Zahlen sind Akkordtöne, -1 lässt Platz.
   Die zweite Takthälfte variiert den Anfang, im vierten Takt bleibt ein Auftakt. */
const MUS_LEAD=[
  [0,-1,2,1,3,-1,2,-1],
  [1,2,-1,0,-1,1,2,-1],
  [0,-1,2,1,3,2,-1,1],
  [2,1,0,-1,-1,-1,0,2]
];
const MUS_BASS=[[0,3,6,8,11,14],[0,3,6,8,10,13,15]];
const mu={ac:null,duck:null,lp:null,bus:null,padLP:null,padG:null,bassLP:null,hatF:null,snF:null,nz:null,pad:null,padEnd:0,
  tens:.1,goal:.1,calcT:0,heart:false,cut:0,pg:-1,biome:0,night:false,bpm:96,sd:.15,bar:-1,step:0,next:0,chord:[48,52,55,60],
  vo:[],live:0,n:0,peak:0,skipped:0,log:[],bars:[],busGoal:-1,lpGoal:-1,duckT:0,cb:false,lvl:1,boss:0};
const musHz=m=>440*Math.pow(2,(m-69)/12);
const musLv=thr=>clamp((mu.tens-thr)/.1,0,1);       /* Pegel einer Spur: blendet ab ihrer Schwelle über 0,1 Spannung ein */
const musMenu=()=>state==='menu'||state==='loading'||!worldReady;

/* Zielwert der Spannung aus der Spiellage. Die Nähe-Regel gilt auch ohne laufende Welle (Modi ohne Wellen). */
function musGoal(){
  if(musMenu())return .1;
  if(state==='over')return .15;
  let n=0;
  for(const e of enemies){
    if(e.dead)continue;
    if(G.bossId&&e.id===G.bossId)return 1;
    if(camDist(e.x,e.y,e.z)<25)n++;
  }
  if(n)return Math.min(.85,.4+.06*n);
  return G.waveState==='combat'?.4:.15;
}
/* Akzente haben eigene Effekte (horn, clear, levelup, boss): die Musik duckt sich nur kurz weg. hold = Sekunden bis zur Rückkehr */
function musDuck(hold){
  if(!AC||mu.ac!==AC||AC.state!=='running')return;
  const t=AC.currentTime,g=mu.duck.gain;
  g.cancelScheduledValues(t);g.setTargetAtTime(.3,t,.04);g.setTargetAtTime(1,t+hold,.4);
  mu.duckT=t+hold;
}
function musAccents(){
  const cb=G.waveState==='combat';
  if(cb&&!mu.cb)musDuck(.8);                        /* Wellenbeginn (bei Gästen über den Schnappschuss) */
  if(PR.lvl>mu.lvl)musDuck(.9);                     /* Stufenaufstieg */
  if(G.bossId&&G.bossId!==mu.boss)musDuck(1.4);     /* Bossauftritt */
  mu.cb=cb;mu.lvl=PR.lvl;mu.boss=G.bossId;
}
function musSync(){mu.cb=G.waveState==='combat';mu.lvl=PR.lvl;mu.boss=G.bossId;}

/* Feste Knoten einmal je AudioContext aufbauen */
function musGraph(){
  const f=(type,hz,to)=>{const b=AC.createBiquadFilter();b.type=type;b.frequency.value=hz;b.Q.value=.5;b.connect(to);return b;};
  mu.ac=AC;
  mu.bus=AC.createGain();mu.bus.connect(musGain);
  mu.lp=f('lowpass',MUS_LP_OPEN,mu.bus);mu.lp.Q.value=0;
  mu.duck=AC.createGain();mu.duck.connect(mu.lp);
  mu.padG=AC.createGain();mu.padG.gain.value=0;mu.padG.connect(mu.duck);
  mu.padLP=f('lowpass',420,mu.padG);
  mu.bassLP=f('lowpass',380,mu.duck);mu.hatF=f('highpass',6500,mu.duck);mu.snF=f('bandpass',1700,mu.duck);
  const len=(AC.sampleRate*.3)|0,d=(mu.nz=AC.createBuffer(1,len,AC.sampleRate)).getChannelData(0);
  for(let i=0;i<len;i++)d[i]=Math.random()*2-1;
  mu.pad=null;mu.padEnd=0;mu.vo.length=0;mu.live=0;mu.next=0;mu.busGoal=mu.lpGoal=mu.pg=-1;mu.cut=0;mu.duckT=0;mu.log.length=0;mu.bars.length=0;
}
/* Pause: Tiefpass zu und halbe Lautstärke · Tab im Hintergrund: stumm, weil dort kein Bild und damit kein Takt mehr läuft */
function musMix(t){
  const pz=state==='paused',bus=document.visibilityState==='hidden'?0:(pz?.5:1),lp=pz?MUS_LP_PAUSE:MUS_LP_OPEN;
  if(bus!==mu.busGoal){mu.busGoal=bus;mu.bus.gain.setTargetAtTime(bus,t,.08);}
  if(lp!==mu.lpGoal){
    mu.lpGoal=lp;mu.lp.frequency.setTargetAtTime(lp,t,.1);
    mu.lp.Q.setTargetAtTime(pz?-10:0,t,.1);     /* auch den Bass in der Pause zurücknehmen */
  }
}
/* Wie viele Stimmen klingen irgendwann zwischen t0 und t1? Geplant wird in zeitlicher Folge, darum ist das beim Start einer Stimme genau */
function musCount(t0,t1){
  let n=mu.pad?mu.pad.length:0;
  for(let i=0;i<mu.vo.length;i+=2)if(mu.vo[i]<t1&&mu.vo[i+1]>t0)n++;
  return n;
}
/* Eine Stimme planen: Quelle -> eigene Hüllkurve -> Ziel. Hüllkurve beginnt bei 0 und endet bei fast 0 (kein Knacksen). */
function musVoice(tr,src,t,dur,vol,atk,to,m){
  if(vol<=.003)return false;
  const t1=t+dur+.03,c=musCount(t,t1)+1;
  if(c>MUS_MAXV){mu.skipped++;return false;}
  const g=AC.createGain();
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+atk);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  src.connect(g);g.connect(to);
  src.onended=()=>{src.disconnect();g.disconnect();mu.live--;};
  src.start(t);src.stop(t1);
  mu.live++;mu.n++;mu.vo.push(t,t1);
  if(c>mu.peak)mu.peak=c;
  mu.log.push({n:mu.n,tr,t,d:t1-t,m:m||0,bar:mu.bar});
  if(mu.log.length>64)mu.log.shift();
  return true;
}
function musOsc(tr,type,m,t,dur,vol,atk,to,f1){
  const o=AC.createOscillator();
  o.type=type;o.frequency.setValueAtTime(m>0?musHz(m):-m,t);          /* m<0 = Frequenz in Hertz (Schlagwerk) */
  if(f1)o.frequency.exponentialRampToValueAtTime(f1,t+dur);
  musVoice(tr,o,t,dur,vol,atk,to,m>0?m:0);
}
function musNoise(tr,t,dur,vol,to){
  const s=AC.createBufferSource();
  s.buffer=mu.nz;
  musVoice(tr,s,t,dur,vol,.002,to);
}
/* Taktanfang: Biom, Tageszeit und Tempo übernehmen, Akkord wählen, Fläche nachführen */
function musBar(t){
  mu.bar++;
  mu.biome=musMenu()?0:clamp(P.biome|0,0,MUS_BIOME.length-1);
  mu.night=Math.sin(G.dayT*Math.PI*2)<0;
  const b=MUS_BIOME[mu.biome],n=b.sc.length,d=b.prog[(mu.bar>>1)%b.prog.length];
  const tone=k=>b.root+b.sc[(d+k)%n]+12*Math.floor((d+k)/n);
  mu.bpm=b.bpm*(mu.night?.9:1);mu.sd=15/mu.bpm;
  mu.chord=b.open?[tone(0),tone(0)+7,tone(0)+12,tone(0)+12]:[tone(0),tone(2),tone(4),tone(0)+12];
  const po=(b.po||0)-(mu.night?12:0);
  if(!mu.pad){
    mu.pad=mu.chord.map((m,i)=>{
      const o=AC.createOscillator();
      o.type=i===0||i===2?'triangle':'sawtooth';o.detune.value=MUS_DET[i];o.frequency.value=musHz(o._m=m+po);
      o.connect(mu.padLP);o.start(t);mu.live++;
      return o;
    });
  }else mu.pad.forEach((o,i)=>{const m=mu.chord[i]+po;if(o._m!==m)o.frequency.setTargetAtTime(musHz(o._m=m),t,.07);});
  mu.bars.push({n:mu.bar,t,bi:mu.biome,night:mu.night,bpm:mu.bpm,ch:mu.chord[0],pad:mu.chord[0]+po});
  if(mu.bars.length>12)mu.bars.shift();
}
/* Die Intervalle des Fundsignals (Grundton, Quinte, None, Dezime)
   an die jeweilige Skala anpassen, im Folgetakt leise abwärts antworten. */
function musChimes(st,t,b){
  const slot=mu.bar&3,reply=slot===1;
  if(slot>1||mu.tens>=.4)return;
  const k=reply?[4,10,13].indexOf(st):[0,5,8,11].indexOf(st);
  if(k<0)return;
  const fifth=b.sc.findIndex(x=>x>=6);
  const d=b.prog[(mu.bar>>1)%b.prog.length],n=b.sc.length;
  const degree=d+[0,fifth,n+1,n+2][reply?2-k:k];
  const m=b.root+12+b.sc[degree%n]+12*Math.floor(degree/n);
  const level=(reply?.038:.056)*(1-musLv(.3))*(mu.night?.68:1);
  musOsc('chime','sine',m,t,mu.sd*5,level,.018,mu.duck);
  if(!reply)musOsc('chime','sine',m+12,t,mu.sd*1.6,level*.2,.009,mu.duck);
}
/* Ein Sechzehntel planen (st = 0..15 im Takt) */
function musStep(st,t){
  const T=mu.tens,b=MUS_BIOME[mu.biome],thin=b.thin||1,sd=mu.sd,c=mu.chord;
  if(!(st&3)){                                                         /* Fläche: je Viertel Filter und Pegel nachführen, nur bei Änderung */
    const cut=Math.round((300+1500*T)*(b.po?1.6:1)/20)*20,pg=(.03+.02*Math.round(T*10)/10)*thin;
    if(cut!==mu.cut)mu.padLP.frequency.setTargetAtTime(mu.cut=cut,t,.25);
    if(pg!==mu.pg)mu.padG.gain.setTargetAtTime(mu.pg=pg,t,.5);
  }
  const lb=musLv(.3),ld=musLv(.5),lm=musLv(.7);
  musChimes(st,t,b);
  if(lb>0&&MUS_BASS[mu.bar&1].includes(st)){
    const m=st===6?c[2]-12:st>=14?c[0]:c[0]-12;
    musOsc('bass','sawtooth',m,t,sd*(st&3?1.32:2.3),(st&3?.31:.44)*lb*thin,.008,mu.bassLP);
  }
  if(ld>0){                                                            /* Schlagwerk: wird mit der Spannung dichter */
    if(st===0||st===8||(T>=.65&&st===10)||(T>=.8&&(st===4||st===12))||(T>=.95&&st===14))musOsc('drum','sine',-125,t,.15,.5*ld,.003,mu.duck,45);
    if(T>=.6&&(st===4||st===12))musNoise('drum',t,.11,.3*ld,mu.snF);
    if(T>=.85||(!(st&1)&&(T>=.7||(st&3)===2)))musNoise('drum',t,.04,(st&1?.07:.11)*ld,mu.hatF);
  }
  if(lm>0){
    const phrase=MUS_LEAD[mu.bar&3],k=phrase[st>>1];
    if(!(st&1)&&k>=0)musOsc('mel','triangle',c[k]+24,t,sd*1.76,.126*lm,.006,mu.duck);
    if((st&1)&&T>=.9&&k>=0)musOsc('mel','sine',c[(k+2)%4]+12,t,sd*.92,.114*lm,.004,mu.duck);
  }
  if(mu.heart&&(st&3)<2)musOsc('heart','sine',-(st&3?74:86),t,st&3?.11:.13,st&3?.3:.4,.004,mu.duck,st&3?44:48);
}
function musStop(t){
  mu.next=0;
  if(!mu.pad)return;
  const g=mu.padG.gain;
  g.cancelScheduledValues(t);g.setTargetAtTime(0,t,.05);mu.pg=-1;
  for(const o of mu.pad){o.onended=()=>{o.disconnect();mu.live--;};o.stop(t+.3);}
  mu.pad=null;mu.padEnd=t+.32;
}
function updateMusic(dt){
  if(NET.headless){
    if(AC&&mu.ac===AC&&mu.pad)musStop(AC.currentTime);
    return;
  }
  if((mu.calcT-=dt)<=0){
    mu.calcT=.12;mu.goal=musGoal();
    mu.heart=(state==='playing'||state==='paused')&&!P.dead&&P.hp>0&&P.hp<maxHp()*.3;
  }
  mu.tens+=(mu.goal-mu.tens)*(1-Math.exp(-dt/MUS_TAU));
  musAccents();
  if(!AC||!musGain||AC.state!=='running')return;                       /* ohne laufenden AudioContext wird nichts geplant */
  if(mu.ac!==AC)musGraph();
  const now=AC.currentTime;
  if(SET.mus<=0){musStop(now);return;}                                 /* Regler auf 0: nichts mehr planen, Fläche aus */
  if(now<mu.padEnd)return;
  musMix(now);
  if(!mu.next||now-mu.next>1){mu.step=(mu.step+15)&~15;mu.next=now+.03;}   /* Einsatz oder lange Lücke: mit einem neuen Takt beginnen */
  else if(mu.next<now-.05)while(mu.next<now){                              /* kurzer Aussetzer: Verpasstes auslassen, im Raster bleiben */
    if(!(mu.step&15))musBar(mu.next);
    mu.next+=mu.sd;mu.step++;
  }
  while(mu.next<now+MUS_LOOK){
    const st=mu.step&15;
    if(!st)musBar(mu.next);
    musStep(st,mu.next);
    mu.next+=mu.sd;mu.step++;
  }
  let j=0;
  for(let i=0;i<mu.vo.length;i+=2)if(mu.vo[i+1]>now){mu.vo[j++]=mu.vo[i];mu.vo[j++]=mu.vo[i+1];}
  mu.vo.length=j;
}
/* Zustand für Prüfskripte: Spannung, Spuren, Stimmen, zuletzt geplante Noten und Takte */
function musicDebug(){
  const on=!!AC&&mu.ac===AC,now=AC?AC.currentTime:0;
  return {run:!!AC&&AC.state==='running',on:!!mu.pad,now,t:mu.tens,goal:mu.goal,heart:mu.heart,biome:mu.biome,night:mu.night,bpm:mu.bpm,
    bar:mu.bar,step:mu.step,tr:{pad:mu.pad?1:0,bass:musLv(.3),drum:musLv(.5),mel:musLv(.7),heart:mu.heart?1:0},
    voices:on?musCount(now,now):0,peak:mu.peak,planned:mu.n,skipped:mu.skipped,live:mu.live,queued:mu.vo.length/2,
    bus:mu.busGoal,lp:mu.lpGoal,duck:now<mu.duckT,busNow:on?mu.bus.gain.value:0,lpNow:on?mu.lp.frequency.value:0,duckNow:on?mu.duck.gain.value:1,
    bars:mu.bars.slice(),notes:mu.log.slice()};
}
on('frame',updateMusic);
on('waveClear',()=>musDuck(.7));                    /* Welle überstanden */
on('start',musSync);on('reset',musSync);            /* neuer Lauf oder geladener Stand: kein Akzent */
document.addEventListener('visibilitychange',()=>{if(AC&&mu.ac===AC&&AC.state==='running')musMix(AC.currentTime);});
/* Der Browser gibt Ton erst nach einer Eingabe frei: beim ersten Klick oder Tastendruck starten, damit die Musik schon im Menü läuft */
for(const ev of ['pointerdown','pointerup','keydown','touchend'])
  window.addEventListener(ev,()=>{if(!AC||AC.state!=='running')initAudio();},{capture:true,passive:true});
