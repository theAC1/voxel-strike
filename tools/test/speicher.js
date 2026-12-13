/* Spielstände und Dateiimport. Testet die tatsächlichen Speicher- und Modul-Hooks. */
window.addEventListener('load',()=>setTimeout(async()=>{
  const out=[],check=(v,msg)=>{if(!v)throw Error(msg);};
  const eq=(a,b,msg)=>check(a===b,msg+' · '+a+' statt '+b);
  const T=async(name,fn)=>{
    try{await fn();out.push('OK  '+name);}
    catch(e){out.push('ERR '+name+' · '+e.message+' · '+e.stack.split('\n')[1]);}
  };
  const seed=worldSeed,clone=o=>JSON.parse(JSON.stringify(o));
  const begin=(mode='waves')=>{G.mode=mode;newRun(seed);};
  const load=d=>{begin(d.mode);restoreGame(clone(d));};
  /* Chromium kann beim virtuellen Zeitbudget die Seite schon vor dem letzten Datei-Ereignis ausgeben. */
  const read=(data,id='2')=>new Promise(resolve=>importSave({data:typeof data==='string'?data:JSON.stringify(data),size:64},id,resolve));
  const keep=new Map([LS.save+'2',LS.prof,LS.hs].map(k=>[k,localStorage.getItem(k)]));
  const profile=profData(),carry=PF.carry,Reader=window.FileReader;
  try{
    window.FileReader=class {
      readAsText(file){this.result=file.data;queueMicrotask(()=>this.onload());}
    };
    NET.mode='solo';NET.id=1;
    await T('Relikte, Schild und vergrössertes Magazin',()=>{
      PROF.un.pack1=PROF.un.pack2=1;
      begin('hardcore');
      PR.perks={vital:4,armor:2};PR.relics={drum:3,bulwark:3,glass:1};
      inv.weapons.rifle=newWeapon('rifle',2,'mag',3);
      inv.cur='rifle';inv.last='pistol';P.armor=maxArmor()-.25;P.hp=maxHp()-.5;
      const before=snapshotGame(),mag=inv.weapons.rifle.mag;
      check(P.armor>200&&mag>60,'Prüfaufbau');
      load(before);
      eq(P.armor,before.player.armor,'Schild');eq(P.hp,before.player.hp,'Leben');
      eq(inv.weapons.rifle.mag,mag,'Magazin');eq(inv.last,'pistol','vorherige Auswahl');
      before.player.hp=1e7;before.inv.weapons.find(w=>w.id==='rifle').mag=1e7;
      load(before);
      eq(P.hp,maxHp(),'Glaskanone');eq(inv.weapons.rifle.mag,wstat(inv.weapons.rifle).mag,'Magazin-Grenze');
    });
    await T('Träger-Drohne und Feldapotheke',()=>{
      begin('hardcore');
      PR.relics={pharmacy:2};giveDrone();inv.gear.drone.lines.carry=2;
      PR.med=medMax();PR.cell=cellMax();inv.throw.frag=throwMax('frag');
      const d=snapshotGame();delete d.ext.gear.drone.t;
      load(d);
      eq(PR.med,6,'Medikits');eq(PR.cell,4,'Schildzellen');eq(inv.throw.frag,throwMax('frag'),'Zusatzplatz');
      d.pr.med=500;d.pr.cell=500;load(d);eq(PR.med,medMax(),'Medikit-Grenze');eq(PR.cell,cellMax(),'Zellen-Grenze');
    });
    await T('Schrein, Schutztränke, Lampe und angebrochene EP',()=>{
      begin();
      let index=blocks.indexOf(B.SHRINE);
      if(index<0){setBlock(10,WY-2,10,B.SHRINE);index=bIdx(10,WY-2,10);}
      P.flashlight=true;PR.buffs={haste:12.5,fward:9.75};PR.xp=xpNeed(PR.lvl)-.25;
      shrineCd.set(index,time+35);const d=snapshotGame();
      P.flashlight=false;time+=20;load(d);
      eq(P.flashlight,true,'Lampe');eq(PR.buffs.haste,12.5,'Segen');eq(PR.buffs.fward,9.75,'Trank');
      eq(shrineCd.get(index)-time,35,'Restzeit');eq(PR.xp,d.pr.xp,'EP vor dem Stufenwechsel');
      updateProgress(10);check(!buffOn('fward')&&buffOn('haste'),'Restzeiten laufen weiter');
      const count=PROF.cnt.buffs||0;
      fire('start',true);simUpdate(.016,true);
      eq(PROF.cnt.buffs||0,count,'Kein doppelter Segen im Profil');
      d.gen=-1;load(d);eq(shrineCd.size,0,'Keine alte Schreinposition in einer neuen Welt');
    });
    await T('Stand aus 4.6 ohne neue Felder sowie Stand aus 2.0',()=>{
      begin();
      const d=snapshotGame();
      delete d.inv.last;delete d.player.flashlight;delete d.pr.buffs;delete d.shrines;
      d.score=1234;d.player.x+=2;d.wave=6;d.pr.lvl=7;
      load(d);eq(PR.lvl,7,'Stufe');eq(P.x,d.player.x,'Position');eq(P.px,P.x,'Interpolation');eq(inv.last,'pick','vorherige Auswahl');
      d.v=1;delete d.ext;delete d.gen;delete d.mode;delete d.pr;delete d.inv.throw;d.inv.grenades=3;
      check(validSave(d),'Stand aus 2.0');load(d);
      eq(P.x,P.spawnX,'Neue Welt');eq(inv.throw.frag,3,'Alter Rucksack');eq(G.wave,6,'Welle');eq(G.score,1234,'Punkte');
    });
    await T('Defekte optionale Daten und unbekannte Ausrüstung',()=>{
      begin();
      const d=snapshotGame();
      d.player.yaw='Infinity';d.player.hp=0;d.player.x=null;d.player.z=5;
      d.stats.time=-1;d.inv.cur='constructor';d.inv.weapons=[null,{id:'__proto__'},{id:'rifle',lvl:1e6,affix:'falsch'}];
      d.pr.buffs={haste:1e6,constructor:123,fward:'18',regen:-5};d.pr.cell=1000;
      load(d);
      eq(yaw,0,'Blickwinkel');eq(P.z,P.spawnZ,'Ungültige Position');eq(G.stats.time,0,'Spielzeit');
      eq(inv.cur,'pistol','Auswahl');eq(inv.weapons.rifle.affix,null,'Zusatz');eq(PR.cell,cellMax(),'Schildzellen');
      eq(Object.keys(PR.buffs).join(),'haste','Gültige Effekte');eq(PR.buffs.haste,BUFF_TIME,'Höchstdauer');
    });
    await T('Ungültiger Dateiinhalt lässt den bisherigen Platz intakt',async()=>{
      begin();G.score=987;check(saveGame('2',true),'Ausgangsstand');
      const d=snapshotGame();d.score=5000;
      for(const broken of ['{',null,{...d,seed:-1},{...d,ts:1e18},{...d,mode:'falsch'},{...d,mode:'vs'},{...d,mode:'hardcore'},
        {...d,ext:{daily:{}}},{...d,edits:[123]},{...d,edits:[-1,1]},{...d,edits:[123,666]},
        {...d,player:{}},{...d,inv:{weapons:[]}}]){
        eq(await read(broken),false,'Ungültiger Import '+JSON.stringify(broken)?.slice(0,36));
        eq(readSave('2').score,987,'Alter Stand');
      }
      eq(await read(d,'run'),false,'Einmaliger Platz');eq(await read(d,'falsch'),false,'Fremder Platz');
    });
    await T('Ungültiger Lauf und volle Bestenliste',()=>{
      begin();G.score=2**32+15;check(saveGame('2',true),'Gültiger Stand');
      load(readSave('2'));eq(G.score,2**32+15,'Punkte ohne Überlauf');
      G.score=123;P.hp=NaN;eq(saveGame('2',true),false,'Ungültiger Lauf');
      eq(readSave('2').score,2**32+15,'Alter Stand');
      lsSet(LS.hs,[{score:50,wave:-1,ts:1e30}]);
      eq(getHighscores()[0].wave,0,'Welle');check(Number.isFinite(new Date(getHighscores()[0].ts).getTime()),'Datum');
      const original=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){if(k===LS.hs)throw Error('voll');original.call(this,k,v);};
      try{eq(addHighscore(),0,'Kein fiktiver Rang');}
      finally{Storage.prototype.setItem=original;}
      eq(getHighscores()[0].score,50,'Alte Bestenliste');
    });
    await T('Kein Profilwechsel bei fehlgeschlagener Dateispeicherung',async()=>{
      begin();G.score=987;check(saveGame('2',true),'Ausgangsstand');
      const d=snapshotGame();d.score=444;d.profile=profData();d.profile.marks=PROF.marks+77;
      const marks=PROF.marks,original=Storage.prototype.setItem;PF.carry=true;
      Storage.prototype.setItem=function(k,v){if(k===LS.save+'2')throw Error('voll');original.call(this,k,v);};
      try{eq(await read(d),false,'Fehler gemeldet');}
      finally{Storage.prototype.setItem=original;}
      eq(readSave('2').score,987,'Stand unverändert');eq(PROF.marks,marks,'Marken unverändert');
      eq(await read(d),true,'Import');eq(PROF.marks,marks+77,'Profil aus Datei');eq(readSave('2').score,444,'Punkte');
      check(!has(readSave('2'),'profile'),'Profil nicht doppelt im Stand ablegen');
    });
  }finally{
    window.FileReader=Reader;
    PF.carry=carry;profSet(profile);
    for(const [k,v] of keep)if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v);
    document.getElementById('__out').textContent=out.join('\n')+'\nJS-FEHLER:\n'+__err.join('\n');
  }
},600));
