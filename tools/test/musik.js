/* Prüflauf Musik (Issue #5): tools/test/run.sh musik.js dump x 200000   (das Budget von 200000 ms ist nötig, Dauer rund 10 s)
   Headless-Chromium gibt keinen Ton aus und der AudioContext bleibt ohne echten Klick angehalten. Geprüft wird darum
   über einen OfflineAudioContext, der als AC eingesetzt wird: echte WebAudio-Knoten, die Uhr läuft nur beim Rendern,
   und vor jedem «Bild» (30 pro Sekunde) hält das Rendern an. Gemessen wird dreifach:
   musicDebug() (Sicht des Spiels), eigene Zählung aller gestarteten Quellen (start/stop/ended) und das gerenderte Signal. */
window.requestAnimationFrame=()=>0;                 /* Hauptschleife anhalten: Bilder kommen nur noch vom Prüfskript */
window.addEventListener('load',()=>setTimeout(async()=>{
  const o=document.getElementById('__out'),L=[];
  const log=(...a)=>L.push(a.join(' '));
  const flush=()=>{o.textContent=L.join('\n')+'\nJS-FEHLER:\n'+__err.join('\n');};
  const T=async(name,fn)=>{
    try{const r=await fn();log('OK  '+name+(r!==undefined?' -> '+r:''));}
    catch(e){log('ERR '+name+': '+e.message+' | '+String(e.stack).split('\n').slice(1,3).join(' < '));}
    o.textContent=L.join('\n')+'\nMusiktest läuft …';
  };
  const need=(c,msg)=>{if(!c)throw new Error(msg);};
  const f2=v=>(+v).toFixed(2),f3=v=>(+v).toFixed(3),DT=1/30,D=musicDebug;
  const frames=n=>{for(let i=0;i<n;i++)fire('frame',DT);};

  /* ---------- Offline-Kontext als AC ---------- */
  let rec=[],made=0,ended=0,frameErr=[],hold=null,hf=null;
  function useCtx(sec,sr){
    /* Kanal 0 = Ausgang des Spiels · Kanal 1 = derselbe Ausgang hinter einem steilen Hochpass (9 kHz, 48 dB/Oktave):
       Töne kommen dort kaum an, ein Knackser (Sprung im Signal) aber fast ungeschwächt */
    const oc=new OfflineAudioContext(2,Math.ceil(sec*sr),sr),out=oc.createGain(),mg=oc.createChannelMerger(2);
    out.connect(mg,0,0);mg.connect(oc.destination);
    let hp=out;for(let i=0;i<4;i++){const b=oc.createBiquadFilter();b.type='highpass';b.frequency.value=9000;b.Q.value=0;hp.connect(b);hp=b;}
    hp.connect(mg,0,1);
    const src=n=>{
      made++;
      const s0=n.start.bind(n),s1=n.stop.bind(n),r={t0:0,t1:1e9,late:0};
      n.start=(t,...a)=>{r.t0=Math.max(t||0,oc.currentTime);r.late=oc.currentTime-t;rec.push(r);s0(t,...a);};
      n.stop=t=>{r.t1=t;s1(t);};
      n.addEventListener('ended',()=>ended++);
      return n;
    };
    const c={oc,state:'running',get currentTime(){return oc.currentTime;},sampleRate:sr,destination:out,resume(){},
      createGain:()=>oc.createGain(),createBiquadFilter:()=>oc.createBiquadFilter(),createBuffer:(a,b,d)=>oc.createBuffer(a,b,d),
      createOscillator:()=>src(oc.createOscillator()),createBufferSource:()=>src(oc.createBufferSource())};
    rec=[];made=0;ended=0;
    AC=c;master=c.createGain();master.connect(c.destination);musGain=c.createGain();musGain.connect(c.destination);
    musGain.gain.value=SET.mus*.42;applyVolume();
    return c;
  }
  /* sec Sekunden rendern; vor jedem Bild läuft each(t,i), danach der Haken 'frame' */
  async function play(sec,each,sr){
    const c=useCtx(sec,sr||44100);
    let run=true;
    /* Hauptfaden beschäftigt halten: sonst läuft die virtuelle Zeit von run.sh dem Rendern davon (1 ms Budget je Runde) */
    const spin=()=>{if(!run)return;let x=0;for(let i=0;i<5e5;i++)x+=Math.sqrt(i);setTimeout(spin,1);};
    spin();
    for(let i=1;i*DT<sec-.01;i++)c.oc.suspend(i*DT).then(()=>{
      try{if(each)each(c.oc.currentTime,i);if(!hold||!hold(c.oc.currentTime))fire('frame',DT);}catch(e){frameErr.push(e.message+' @'+String(e.stack).split('\n')[1]);}
      c.oc.resume();
    });
    const buf=await c.oc.startRendering();
    run=false;hold=null;
    need(!frameErr.length,'Fehler in einem Bild: '+frameErr[0]);
    hf=buf.getChannelData(1);
    return buf.getChannelData(0);
  }
  /* Phasen nacheinander: [[dauer,einrichten,auswerten(am Ende)],…] */
  function phases(list){
    let t0=0,k=-1;const ends=[];
    for(const p of list){t0+=p[0];ends.push(t0);}
    return {total:t0,each(t){
      while(k<list.length-1&&t>=(k<0?0:ends[k])-1e-6){if(k>=0&&list[k][2])list[k][2](t);k++;list[k][1](t);}
    },done(t){if(list[k]&&list[k][2])list[k][2](t);}};
  }
  const rms=(d,sr,a,b)=>{let s=0;const i0=(a*sr)|0,i1=Math.min(d.length,(b*sr)|0);for(let i=i0;i<i1;i++)s+=d[i]*d[i];return Math.sqrt(s/Math.max(1,i1-i0));};
  const peakOf=d=>{let p=0;for(let i=0;i<d.length;i++){const v=Math.abs(d[i]);if(!(v<=p))p=v;}return p;};
  const peakIn=(d,i0,i1)=>{let p=0;for(let i=Math.max(0,i0|0);i<Math.min(d.length,i1|0);i++){const v=Math.abs(d[i]);if(v>p)p=v;}return p;};
  const stepOf=(d,i0,i1)=>{let p=0;for(let i=Math.max(1,i0|0);i<Math.min(d.length,i1|0);i++){const v=Math.abs(d[i]-d[i-1]);if(v>p)p=v;}return p;};
  /* genaue Zahl gleichzeitig klingender Quellen aus der eigenen Aufzeichnung */
  function maxVoices(){
    const ev=[];
    for(const r of rec){ev.push([r.t0,1]);ev.push([r.t1,-1]);}
    ev.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    let n=0,m=0;for(const e of ev){n+=e[1];if(n>m)m=n;}
    return m;
  }
  /* Noten laufend einsammeln (musicDebug hält nur die letzten 64) */
  let notes=[],lastN=0;
  const collect=()=>{for(const q of D().notes)if(q.n>lastN){lastN=q.n;notes.push(q);}};
  const tracksIn=(a,b)=>{const c={};for(const q of notes)if(q.t>=a&&q.t<b)c[q.tr]=(c[q.tr]||0)+1;return c;};
  const foes=(n,dist)=>{
    enemies=[];
    for(let i=0;i<n;i++){const a=i*.7,e=makeEnemy('walker',eyeX+Math.cos(a)*dist,eyeY,eyeZ+Math.sin(a)*dist,false,0);enemies.push(e);}
  };
  const boss=()=>{const e=makeEnemy('boss',eyeX+60,eyeY,eyeZ,false,0);enemies.push(e);G.bossId=e.id;};
  const calm=()=>{state='playing';enemies=[];G.bossId=0;G.waveState='inter';P.hp=maxHp();P.dead=false;P.biome=0;G.dayT=.1;};

  /* ---------- 1. Einbindung und Start ---------- */
  await T('einbindung',()=>{
    need(typeof updateMusic==='function'&&HOOKS.frame&&HOOKS.frame.includes(updateMusic),'updateMusic hängt nicht am Haken frame');
    need(SET.mus===.5,'Vorgabe SET.mus='+SET.mus);
    need(UI.setMus&&UI.vMus,'Regler fehlt');
    need(MUS_BIOME.length===BIOMES.length,'Biomtabelle passt nicht zu BIOMES');
    return 'SET.mus='+SET.mus+' Regler='+UI.setMus.value+' Anzeige="'+UI.vMus.textContent+'" Biome='+MUS_BIOME.length;
  });
  await T('vor dem ersten Klick: kein AudioContext, nichts geplant',()=>{
    need(AC===null,'AudioContext besteht schon');
    frames(60);const d=D();
    need(!d.run&&d.planned===0&&d.live===0&&!d.on,'geplant='+d.planned);
    need(Math.abs(d.t-.1)<1e-9&&d.biome===0,'Menü: Spannung '+d.t);
    return 'state='+state+' Spannung='+f2(d.t)+' geplant='+d.planned;
  });
  await T('erste Eingabe legt den AudioContext an; solange er nicht läuft, wird nichts geplant',()=>{
    window.dispatchEvent(new Event('pointerdown'));
    need(AC&&musGain&&master,'initAudio wurde nicht ausgelöst');
    const st=AC.state;                              /* im Headless ohne echte Eingabe: suspended */
    frames(90);const d=D();
    need(st==='running'||(d.planned===0&&d.live===0&&!d.on),'trotz '+st+' geplant: '+d.planned);
    return 'AudioContext='+st+' geplant='+d.planned+' Knoten='+d.live;
  });
  await T('spiel starten',()=>{
    startSolo();meshSome(5000,P.x,P.z);loadCb=null;enterPlay();
    for(let i=0;i<3;i++){time+=.033;simUpdate(.033);}
    return state+' eye='+[eyeX,eyeY,eyeZ].map(v=>v.toFixed(0));
  });

  /* ---------- 2. Spannung je Spiellage, Spuren je Spannung, Stimmen ---------- */
  let dLagen=null;
  await T('spiellagen',async()=>{
    SET.mus=.5;notes=[];lastN=D().planned;
    const rows=[],W=4.5;let maxJump=0,prevT=null,heartSeen=0;
    const row=(name,goal,want)=>t=>{
      const d=D(),tr=tracksIn(t-W,t);
      const have=['bass','drum','mel','heart'].filter(k=>tr[k]).join('+')||'-';
      rows.push({name,t:d.t,goal:d.goal,have,drum:(tr.drum||0)/W,all:Object.values(tr).reduce((a,b)=>a+b,0)/W,t1:t});
      need(Math.abs(d.goal-goal)<1e-9,name+': Ziel '+d.goal+' statt '+goal);
      need(Math.abs(d.t-goal)<.012,name+': Spannung '+f3(d.t)+' nach 9 s nicht bei '+goal);
      need(have===want,name+': Spuren '+have+' statt '+want);
      need(d.on&&d.tr.pad===1,name+': Fläche fehlt');
    };
    let mid=[];
    const ph=phases([
      [9,()=>{state='menu';},row('Menü',.1,'-')],
      [9,()=>{calm();},row('Erkunden/Pause zwischen Wellen',.15,'-')],
      [9,()=>{G.waveState='combat';foes(3,40);},row('Welle, Gegner fern',.4,'bass')],
      [9,()=>{foes(2,12);},row('2 Gegner nah',.52,'bass+drum')],
      [9,()=>{foes(4,12);},row('4 Gegner nah',.64,'bass+drum')],
      [9,()=>{foes(6,12);},row('6 Gegner nah',.76,'bass+drum+mel')],
      [9,()=>{foes(14,12);},row('14 Gegner nah (Deckel)',.85,'bass+drum+mel')],
      [9,()=>{foes(2,12);boss();},row('Boss lebt',1,'bass+drum+mel')],
      [9,()=>{P.hp=maxHp()*.2;},row('Boss + Leben 20 %',1,'bass+drum+mel+heart')],
      [9,()=>{calm();},row('zurück zum Erkunden',.15,'-')]
    ]);
    dLagen=await play(ph.total,(t,i)=>{
      ph.each(t);collect();
      const d=D();
      if(prevT!==null)maxJump=Math.max(maxJump,Math.abs(d.t-prevT));
      prevT=d.t;
      /* 3 s nach jedem Wechsel muss die Spannung zu 95 % angekommen sein */
      const k=Math.floor(t/9),into=t-k*9;
      if(into>=3&&into<3+DT)mid.push(d);
    });
    collect();ph.done(ph.total);
    for(const d of mid)need(Math.abs(d.t-d.goal)<=.06*.9+.005,'nach 3 s noch '+f3(d.t)+' statt '+d.goal);
    need(maxJump<.035,'Spannung springt: '+f3(maxJump)+' je Bild');
    for(let i=3;i<8;i++)need(rows[i+1].drum>rows[i].drum||i>=7,'Schlagwerk wird nicht dichter: '+rows[i].name+' '+f2(rows[i].drum)+' -> '+f2(rows[i+1].drum));
    const d=D(),mv=maxVoices();
    need(d.peak<=12&&mv<=12,'zu viele Stimmen: debug '+d.peak+', gezählt '+mv);
    for(const r of rows)log('      '+r.name.padEnd(32)+' Spannung '+f2(r.t)+' (Ziel '+f2(r.goal)+')  Spuren: Fläche'+(r.have==='-'?'':'+'+r.have)+'  Schlagwerk '+f2(r.drum)+'/s  Noten '+f2(r.all)+'/s  Pegel '+f3(rms(dLagen,44100,r.t1-W,r.t1)));
    return 'grösster Schritt der Spannung je Bild '+f3(maxJump)+' · Stimmen höchstens '+mv+' (gezählt) / '+d.peak+' (musicDebug) · ausgelassen '+d.skipped;
  });
  await T('signal: Menü leise, kein Übersteuern, keine Sprünge',()=>{
    const d=dLagen,sr=44100,pk=peakOf(d),menu=rms(d,sr,4,9),full=rms(d,sr,67,72),st=stepOf(d,0,d.length),stCalm=stepOf(d,sr*2,sr*18);
    need(pk===pk&&pk<.5,'Spitze '+pk);
    need(menu>.0005&&menu<full*.5,'Menü '+f3(menu)+' gegen Boss '+f3(full));
    /* Menü und Erkunden bestehen nur aus der Fläche hinter dem Tiefpass: jeder Knackser wäre ein Sprung von Abtastwert zu Abtastwert */
    need(stCalm<.004,'Sprung in der ruhigen Fläche: '+stCalm);
    need(st<.08,'Sprung im Signal: '+st);
    return 'Spitze '+f3(pk)+' · Pegel Menü '+f3(menu)+' / Boss '+f3(full)+' · grösster Sprung zwischen zwei Abtastwerten: ruhig '+stCalm.toFixed(4)+', gesamt '+f3(st);
  });

  /* ---------- 3. Biome und Tageszeit ---------- */
  await T('biome: eigene Töne, Wechsel auf den Taktanfang',async()=>{
    calm();G.waveState='combat';foes(6,12);SET.mus=.5;
    notes=[];lastN=D().planned;
    const bars=new Map(),sw=[],seen=[],bar0=D().bar,bad=[];
    const ph=[];
    for(let b=0;b<8;b++)ph.push([b?9.3:12,t=>{P.biome=b;sw.push({b,t});},null]);
    ph.push([9.3,t=>{G.dayT=.75;sw.push({b:7,t,night:true});},null]);
    ph.push([9.3,t=>{G.dayT=.1;P.biome=0;sw.push({b:0,t});},null]);
    const P2=phases(ph);
    await play(P2.total,t=>{
      P2.each(t);collect();
      const d=D();for(const q of d.bars)if(q.n>bar0)bars.set(q.n,q);
      seen.push([t,d.biome,d.night]);
    });
    collect();
    const bl=[...bars.values()].sort((a,b)=>a.n-b.n);
    /* a) Taktraster: jeder Takt beginnt genau 16 Sechzehntel nach dem vorigen */
    for(let i=1;i<bl.length;i++){const e=bl[i-1].t+16*15/bl[i-1].bpm;if(Math.abs(bl[i].t-e)>1e-6)bad.push('Takt '+bl[i].n+' bei '+f3(bl[i].t)+' statt '+f3(e));}
    /* b) Wechsel: gilt ab dem ersten Taktanfang nach dem Umschalten, vorher nicht. Ein Takt, der beim Umschalten
          schon im Vorlauf (MUS_LOOK) geplant war, behält sein Biom; dann gilt der Wechsel einen Takt später. */
    const out=[];
    for(const s of sw.slice(1)){
      const nb=bl.find(q=>q.t>s.t-1e-6&&q.bi===s.b&&(!!s.night===q.night));
      if(!nb){bad.push('Biom '+s.b+' nie übernommen');continue;}
      const first=bl.find(q=>q.t>s.t+MUS_LOOK+DT);
      if(!first||nb.t>first.t+1e-6)bad.push('Biom '+s.b+' nicht am nächsten Taktanfang');
      for(const v of seen)if(v[0]>s.t&&v[0]<nb.t-MUS_LOOK-DT&&(v[1]===s.b&&!s.night||(s.night&&v[2])))bad.push('Biom '+s.b+' vor dem Taktanfang aktiv');
      out.push(BIOMES[s.b].name+(s.night?' Nacht':'')+': umgeschaltet '+f2(s.t)+' s, gilt ab Takt '+nb.n+' bei '+f2(nb.t)+' s');
    }
    /* c) jede Note liegt in der Tonleiter des Bioms ihres Takts (bei leeren Quinten zusätzlich die Quinte darüber) */
    const pcs=MUS_BIOME.map(()=>new Set());let nNotes=0;
    for(const q of notes){
      if(!q.m)continue;
      const br=bars.get(q.bar);if(!br)continue;
      const b=MUS_BIOME[br.bi],pc=((q.m-b.root)%12+12)%12;
      if(!(b.sc.includes(pc)||(b.open&&b.sc.includes((pc+5)%12))))bad.push('Note '+q.m+' passt nicht zu '+BIOMES[br.bi].name);
      if(q.t<br.t-1e-6||q.t>br.t+16*15/br.bpm+1e-6)bad.push('Note ausserhalb ihres Takts');
      pcs[br.bi].add(q.m%12);nNotes++;
    }
    /* d) Biome unterscheiden sich paarweise in Tonvorrat oder Tempo */
    const sig=MUS_BIOME.map((b,i)=>[...pcs[i]].sort((x,y)=>x-y).join(',')+'@'+b.bpm);
    need(new Set(sig.map(s=>s.split('@')[0])).size===8,'zwei Biome haben denselben Tonvorrat: '+sig.join(' | '));
    need(new Set(MUS_BIOME.map(b=>b.bpm)).size===8,'zwei Biome haben dasselbe Tempo');
    need(new Set(MUS_BIOME.map(b=>b.sc.map(v=>(v+b.root)%12).sort((x,y)=>x-y).join(','))).size===8,'zwei Biome teilen sich die Tonleiter (gleiche Tonklassen)');
    /* e) Nacht: Fläche eine Oktave tiefer, Tempo 10 % langsamer */
    const day=bl.filter(q=>q.bi===7&&!q.night).pop(),night=bl.find(q=>q.bi===7&&q.night);
    need(day&&night,'kein Nachttakt');
    need(Math.abs(night.bpm-day.bpm*.9)<1e-9,'Nachttempo '+night.bpm);
    need((night.pad-night.ch)-(day.pad-day.ch)===-12,'Fläche nachts nicht eine Oktave tiefer');
    need(!bad.length,bad.slice(0,4).join(' · '));
    for(const s of out)log('      '+s);
    MUS_BIOME.forEach((b,i)=>log('      '+BIOMES[i].name.padEnd(12)+' Grundton '+b.root+'  Tempo '+b.bpm+'  Tonklassen {'+sig[i].split('@')[0]+'}'));
    return bl.length+' Takte, '+nNotes+' Noten geprüft · Nacht: Tempo '+day.bpm+' -> '+f2(night.bpm)+', Fläche '+day.pad+' -> '+night.pad+' · Stimmen höchstens '+maxVoices();
  });

  /* ---------- 4. Pause, Akzente, Regler, angehaltener AudioContext ---------- */
  await T('pause, akzente, regler',async()=>{
    calm();foes(2,12);boss();SET.mus=.5;mu.tens=1;
    const R={},keep=lsGet(LS.set);let c=null;
    const ph=phases([
      [6,()=>{},()=>{R.n0=D().planned;}],
      [4,()=>{state='paused';},t=>{const d=D();R.pause=d;R.n1=d.planned;}],
      [3,()=>{state='playing';},()=>{R.play=D();}],
      [4,t=>{G.waveState='inter';fire('frame',0);G.waveState='combat';R.k='horn';R.kT=t;R.min={};},null],
      [4,t=>{fire('waveClear',1,false);R.k='clear';R.kT=t;},null],
      [4,t=>{PR.lvl++;R.k='levelup';R.kT=t;},null],
      [4,t=>{const e=makeEnemy('boss',eyeX+50,eyeY,eyeZ,false,0);enemies.push(e);G.bossId=e.id;R.k='boss';R.kT=t;},()=>{R.back=D().duckNow;R.k=null;}],
      [6,t=>{UI.setMus.value='0';UI.setMus.dispatchEvent(new Event('input'));R.offT=t;R.offN=D().planned;R.offSet=SET.mus;R.offTxt=UI.vMus.textContent;},
         t=>{const d=D();R.off=d;R.offMade=made;R.offEnded=ended;R.offGain=musGain.gain.value;}],
      [6,t=>{UI.setMus.value='0.8';UI.setMus.dispatchEvent(new Event('input'));R.onT=t;},t=>{const d=D();R.on=d;R.onGain=musGain.gain.value;}],
      [4,t=>{c.state='suspended';R.susT=t;R.susN=D().planned;},()=>{R.sus=D();}],
      [5,t=>{c.state='running';R.resT=t;},()=>{R.res=D();}]
    ]);
    const prom=play(ph.total,t=>{
      ph.each(t);
      if(R.k){const v=D().duckNow,m=R.min;if(t-R.kT<.6)m[R.k]=Math.min(m[R.k]===undefined?1:m[R.k],v);}
      if(R.offT!==undefined&&R.offLive===undefined&&t>R.offT+.6)R.offLive=D().live;
    });
    c=AC;
    const d=await prom;ph.done(ph.total);
    const sr=44100;
    /* Pause */
    need(R.pause.bus===.5&&R.pause.lp===MUS_LP_PAUSE,'Pause: Ziel '+R.pause.bus+'/'+R.pause.lp);
    need(Math.abs(R.pause.busNow-.5)<.01&&R.pause.lpNow<MUS_LP_PAUSE*1.02,'Pause: Ist '+R.pause.busNow+'/'+R.pause.lpNow);
    need(R.n1>R.n0+20,'in der Pause läuft die Musik nicht weiter');
    need(R.play.busNow>.99&&R.play.lpNow>MUS_LP_OPEN*.98,'nach der Pause: '+R.play.busNow+'/'+R.play.lpNow);
    const r0=rms(d,sr,2,6),r1=rms(d,sr,7,10);
    need(r1<r0*.5,'Pause nicht leiser: '+f3(r0)+' -> '+f3(r1));
    /* Akzente */
    for(const k of ['horn','clear','levelup','boss'])need(R.min[k]<.45,'kein Wegducken bei '+k+': '+f2(R.min[k]));
    need(R.back>.95,'Lautstärke kommt nach dem Akzent nicht zurück: '+f2(R.back));
    /* Regler auf 0 */
    need(R.offSet===0&&R.offTxt==='0 %','Regler: SET.mus='+R.offSet+' Anzeige '+R.offTxt);
    need(R.off.planned===R.offN,'bei 0 weiter geplant: '+(R.off.planned-R.offN)+' Noten');
    need(!R.off.on&&R.off.live===0&&R.offLive===0,'bei 0 leben noch Knoten: '+R.offLive+'/'+R.off.live);
    need(R.offMade===R.offEnded,'gestartet '+R.offMade+', beendet '+R.offEnded);
    need(R.offGain<1e-6,'Lautstärkeknoten '+R.offGain);
    const late=rec.filter(r=>r.t0>R.offT+MUS_LOOK+DT&&r.t0<R.onT).length;
    need(late===0,late+' Quellen nach dem Abschalten gestartet');
    const r2=rms(d,sr,R.offT+.5,R.onT);
    need(r2<1e-5,'bei 0 nicht still: '+r2);
    /* Regler wieder auf */
    need(SET.mus===.8&&Math.abs(R.onGain-.8*.42)<.002,'Regler 80 %: '+SET.mus+' / '+R.onGain);
    const nb=R.on.bars.find(q=>q.t>=R.onT);
    need(R.on.on&&R.on.planned>R.offN+50&&nb&&nb.t-R.onT<.2,'Musik setzt nicht sofort mit einem Takt wieder ein');
    const sv=lsGet(LS.set);
    need(sv&&sv.mus===.8,'nicht gespeichert: '+JSON.stringify(sv&&sv.mus));
    SET.mus=.1;loadSettings();need(SET.mus===.8,'loadSettings liest mus nicht: '+SET.mus);
    lsSet(LS.set,{mus:7});loadSettings();need(SET.mus===1,'Obergrenze: '+SET.mus);
    lsSet(LS.set,{mus:-3});loadSettings();need(SET.mus===0,'Untergrenze: '+SET.mus);
    lsSet(LS.set,{mus:'laut'});SET.mus=.3;loadSettings();need(SET.mus===.3,'kaputter Wert übernommen: '+SET.mus);
    if(keep)lsSet(LS.set,keep);else localStorage.removeItem(LS.set);
    SET.mus=.5;
    /* angehaltener AudioContext */
    need(R.sus.planned===R.susN&&!R.sus.run,'bei angehaltenem AudioContext geplant: '+(R.sus.planned-R.susN));
    need(R.res.planned>R.susN+50,'nach dem Fortsetzen läuft nichts');
    const lateS=rec.filter(r=>r.t0>R.susT+MUS_LOOK+DT&&r.t0<R.resT).length;
    need(lateS===0,lateS+' Quellen während des Anhaltens gestartet');
    const pk=peakOf(d),mv=maxVoices();
    need(pk<.6&&mv<=12,'Spitze '+pk+' Stimmen '+mv);
    log('      Pause: Lautstärke '+f2(R.pause.busNow)+', Tiefpass '+Math.round(R.pause.lpNow)+' Hz, Pegel '+f3(r0)+' -> '+f3(r1)+', '+(R.n1-R.n0)+' Noten in 4 s weiter geplant');
    log('      Wegducken (tiefster Wert): Wellenbeginn '+f2(R.min.horn)+', Welle überstanden '+f2(R.min.clear)+', Stufenaufstieg '+f2(R.min.levelup)+', Boss '+f2(R.min.boss)+'; danach wieder '+f2(R.back));
    log('      Regler 0: geplant +'+(R.off.planned-R.offN)+', Knoten '+R.off.live+', Quellen gestartet/beendet '+R.offMade+'/'+R.offEnded+', Pegel '+r2.toExponential(1));
    log('      Regler 80 %: Lautstärkeknoten '+f3(R.onGain)+', neuer Takt '+f3(nb.t-R.onT)+' s nach dem Aufdrehen, gespeichert mus='+sv.mus);
    log('      AudioContext angehalten: geplant +'+(R.sus.planned-R.susN)+', danach +'+(R.res.planned-R.susN));
    return 'Spitze '+f3(pk)+' (bei 80 %) · Stimmen höchstens '+mv;
  });

  /* ---------- 5. Ohne Knackser: Rauschen stummgeschaltet, dann ist jeder Sprung im Signal ein Fehler ---------- */
  await T('übergänge ohne knackser',async()=>{
    calm();SET.mus=.5;mu.tens=.15;                  /* ruhig beginnen: im ersten Bild darf noch kein Rauschen geplant werden */
    const marks=[],m=name=>t=>marks.push([t,name]);
    const list=[
      [5,t=>{m('Einsatz der Fläche')(0);},null],
      [7,t=>{foes(2,12);boss();G.waveState='combat';m('alle Spuren setzen ein')(t);},null],
      [6,t=>{P.hp=maxHp()*.2;m('Herzschlag')(t);},null],
      [7,t=>{calm();m('alle Spuren fallen weg')(t);},null],
      [5,t=>{foes(2,12);boss();mu.tens=1;m('volle Spannung')(t);},null],
      [3,t=>{state='paused';m('Pause')(t);},null],
      [3,t=>{state='playing';m('weiter')(t);},null],
      [3,t=>{fire('waveClear',1,false);m('Wegducken')(t);},null],
      [3,t=>{P.biome=4;G.dayT=.75;m('Biom und Nacht')(t);},null],
      [3,t=>{UI.setMus.value='0';UI.setMus.dispatchEvent(new Event('input'));m('Regler 0')(t);},null],
      [4,t=>{UI.setMus.value='0.5';UI.setMus.dispatchEvent(new Event('input'));m('Regler 50 %')(t);},null]
    ];
    /* Pause und Wegducken mehrfach in kurzer Folge: ein harter Sprung der Lautstärke fällt nur auf, wenn gerade Signal anliegt */
    for(let i=0;i<16;i++)list.push([.37,t=>{state=i&1?'playing':'paused';if(!i)m('Pause in Folge')(t);},null]);
    for(let i=0;i<8;i++)list.push([.53,t=>{fire('waveClear',1,false);if(!i)m('Wegducken in Folge')(t);},null]);
    list.push([2,t=>{state='playing';},null]);
    const ph=phases(list);
    let muted=false;
    const d=await play(ph.total,t=>{
      if(!muted&&mu.ac===AC&&mu.nz){mu.nz.getChannelData(0).fill(0);muted=true;}
      ph.each(t);
    });
    const sr=44100,pk=peakOf(d),click=peakOf(hf);
    let worst=0,where='';
    for(let i=0;i<marks.length;i++){const v=peakIn(hf,(marks[i][0]-.05)*sr,(i+1<marks.length?marks[i+1][0]-.05:ph.total)*sr);if(v>worst){worst=v;where=marks[i][1];}}
    const keep=lsGet(LS.set);if(keep){keep.mus=.5;lsSet(LS.set,keep);}
    need(muted,'Rauschen nicht stummgeschaltet');
    need(pk>.05&&pk<.5,'Spitze '+f3(pk));
    need(click<.004,'Knackser: '+click.toFixed(4)+' hinter dem Hochpass, Phase «'+where+'»');
    return marks.length+' Übergänge · Spitze hinter dem Hochpass '+click.toFixed(4)+' (Phase «'+where+'», Grenze 0.004) bei Signalspitze '+f3(pk);
  });

  /* ---------- 6. Stimmengrenze: mehr als 12 werden nicht geplant ---------- */
  await T('stimmengrenze',async()=>{
    calm();foes(2,12);boss();SET.mus=.5;mu.tens=1;
    let before=null,after=null;
    await play(4,(t,i)=>{
      if(i===60){before=D();for(let k=0;k<30;k++)musOsc('mel','triangle',60+k,t+.05,.4,.05,.006,mu.duck);after=D();}
    });
    const mv=maxVoices(),add=after.planned-before.planned,skip=after.skipped-before.skipped;
    need(add+skip===30&&skip>=18,'von 30 zusätzlichen Stimmen geplant '+add+', ausgelassen '+skip);
    need(mv===12&&D().peak===12,'Stimmen gezählt '+mv+', musicDebug '+D().peak);
    mu.peak=0;mu.skipped=0;
    return '30 zusätzliche Stimmen verlangt: '+add+' geplant, '+skip+' ausgelassen · Stimmen höchstens '+mv;
  });

  /* ---------- 7. Aussetzer: Bilder fehlen (Ruckler, Ladepause) ---------- */
  await T('aussetzer',async()=>{
    calm();P.biome=5;foes(2,12);boss();SET.mus=.5;mu.tens=1;
    const bars=new Map(),bar0=D().bar,gaps=[[6,6.3],[9,9.6],[14,17]];   /* 0,3 s und 0,6 s Ruckler, 3 s Lücke */
    hold=t=>gaps.some(g=>t>=g[0]&&t<g[1]);
    notes=[];lastN=D().planned;
    await play(22,()=>{collect();for(const q of D().bars)if(q.n>bar0)bars.set(q.n,q);});
    collect();
    const bl=[...bars.values()].sort((a,b)=>a.n-b.n),late=Math.max(...rec.map(r=>r.late)),mv=maxVoices();
    let off=0,restart=null;
    for(let i=1;i<bl.length;i++){
      const e=bl[i-1].t+16*15/bl[i-1].bpm;
      if(Math.abs(bl[i].t-e)<1e-6)continue;
      if(bl[i].t>17&&bl[i].t<17.2&&!restart)restart=bl[i];else off++;
    }
    need(!off,'Taktraster verloren: '+off+' Takte daneben');
    need(restart&&restart.t-17<.1,'nach der langen Lücke kein neuer Takt');
    need(late<=.05+DT,'Noten nachgeholt: bis '+f3(late)+' s zu spät gestartet');
    for(const g of gaps){const n=notes.filter(q=>q.t>=g[0]+MUS_LOOK+DT&&q.t<g[1]-.05).length;need(!n,n+' Noten in der Lücke ab '+g[0]+' s geplant');}
    need(mv<=12,'Stimmen '+mv);
    return bl.length+' Takte im Raster über zwei Ruckler · nach 3 s Lücke neuer Takt '+f3(restart.t-17)+' s nach dem ersten Bild · späteste Note '+f3(Math.max(0,late))+' s · Stimmen höchstens '+mv;
  });

  /* ---------- 8. Dauerlauf: Knoten werden freigegeben ---------- */
  await T('dauerlauf 5 min bei voller Spannung',async()=>{
    calm();P.biome=5;foes(2,12);boss();P.hp=maxHp()*.2;SET.mus=.5;mu.tens=1;
    const S=[],n0=D().planned;let maxLive=0,maxQ=0;
    await play(300,(t,i)=>{
      const d=D();
      if(d.live>maxLive)maxLive=d.live;
      if(d.queued>maxQ)maxQ=d.queued;
      if(i%900===0)S.push({t,live:d.live,open:made-ended,q:d.queued,log:d.notes.length,v:d.voices});
    },22050);
    const d=D(),mv=maxVoices(),a=S[0],z=S[S.length-1];
    need(maxLive<=20,'lebende Knoten bis '+maxLive);
    need(z.open<=a.open+3&&z.live<=a.live+3,'Knoten wachsen an: '+a.open+' -> '+z.open);
    need(maxQ<=16&&d.notes.length<=64&&d.bars.length<=12,'Listen wachsen an: '+maxQ+'/'+d.notes.length+'/'+d.bars.length);
    need(d.peak<=12&&mv<=12,'Stimmen '+d.peak+'/'+mv);
    need(made-ended<=20,'gestartet '+made+', beendet '+ended);
    log('      offene Quellen (gestartet minus beendet) alle 30 s: '+S.map(s=>s.open).join(' '));
    return (d.planned-n0)+' Noten ('+f2((d.planned-n0)/300)+'/s) · Quellen gestartet '+made+', beendet '+ended+' · gleichzeitig lebende Knoten höchstens '+maxLive+' · Stimmen höchstens '+mv+' · ausgelassen '+d.skipped;
  });
  flush();
},800));
