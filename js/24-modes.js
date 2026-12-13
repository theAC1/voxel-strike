'use strict';
/* ---------------- Spielmodi: Auswahl im Menü, Marken in der Welt, Anzeige je Modus ----------------
   Die Regeln je Modus stehen in MODES (00-config.js), abgefragt über rule('name').
   Module ab 25-*.js hängen sich über die Erweiterungspunkte aus 02-state.js ein:

   Ereignisse  on(name,fn) – ausgelöst mit fire(name,…)
     reset                 Lauf wird zurückgesetzt (resetRunState)
     start(ausStand)       Lauf beginnt (Host/Solo nach newRun bzw. restoreGame, Gast nach init)
     enter                 Laden beendet, HUD aktiv, vor dem Einfangen der Maus (ausser Headless)
     update(dt)            jeder Simulationsschritt, bei allen
     updateAuth(dt)        jeder Simulationsschritt, nur Host/Solo
     frame(dt)             jedes Bild, auch im Menü und in der Pause
     waveStart(n)          Welle beginnt (nur Host/Solo)
     waveCleared(n)        Welle überstanden (nur Host/Solo, vor dem Autosave)
     waveClear(n,makellos) Welle überstanden (bei allen)
     kill(d)               Gegner gestorben (bei allen) · d={id,ty,x,y,z,by,h,el,v}
     boom(d)               Explosion kommt an (bei allen, vor dem eigenen Schaden) · d={x,y,z,r,dmg,by,k,st}
     myKill(d)             Gegner durch den eigenen Spieler getötet
     hit(e,info)           eigener Treffer · info={dmg,head,inst,blocked,x,y,z,dir}
     shoot(inst,d)         eigener Schuss aus einer Schusswaffe (nicht Nahkampf, nicht Wurf)
     meleeHit(d)           Nahkampftreffer eines Gegners am eigenen Spieler · d={a,x,z,kb,st}
     dash(dx,dz)           eigener Dash beginnt
     land(vy)              eigener Spieler landet · vy = Fallgeschwindigkeit vor dem Aufprall (negativ)
     thrown(sorte,pos,vel) Wurfgegenstand geworfen
     crateOpen(x,y,z)      eigener Spieler öffnet eine Kiste (vor dem Wunsch 'open')
     died / respawn        eigener Spieler stirbt / steigt wieder ein
     downed / revived(von) eigener Spieler geht im Koop zu Boden / wird aufgehoben (27-coop.js; 'died' folgt erst nach der Frist)
     medUsed(n)            Medikit benutzt
     over                  Runde zu Ende (vor der Abrechnung)
     beforeJoin(id)         Host registriert Spieler vor dem ersten Schnappschuss
     beforeInit(m)          Gast erzeugt die Arena vor dem Einspielen der Bauänderungen
     playerJoin(id) / playerLeave(id)   nur Host
     save(o) / restore(o,alt)   Spielstand: eigenen Teil unter eigenem Schlüssel in o ablegen bzw. auslesen
     snap(o) / snapApply(o)     Netz-Schnappschuss 12×/s: Host füllt o (kurze Schlüssel!), Gäste lesen
     hud(dt) / hudSlow     HUD je Bild / alle 0,2 s
     minimap(dot,ctx,k)    Minikarte: dot(x,z,farbe,grösse)
     draw(weite)           eigene Modelle in die Stapel batOpaque/batGlow zeichnen
     projStep(p,D,dt)      Projektil vor jedem Flugschritt (bei allen) – z. B. Abdrift im Wind
     startKit              Startausrüstung ist verteilt (Ende von giveStartKit(); ein geladener Stand überschreibt sie danach)
     export(d) / import(d) Spielstand-Datei: d vor dem Herunterladen ergänzen bzw. nach der Prüfung auslesen (36-profile.js)
     missionDone / vaultCleared   Auftrag erfüllt / Gewölbe ausgeräumt (Expedition, Gewölbe) – das Profil schreibt dafür Marken gut
     camp(at,y,put)        Weltgenerator baut das Startlager: at(u,v)->[x,z] · y = Boden · put(u,v,dy,block) ohne Änderungsprotokoll
     harvest([x,y,z],block) eigener Spieler hat einen Block abgebaut (nach dem Wunsch 'edits')
     missionDone(auftrag)  Auftrag der Expedition erfüllt (bei allen) · auftrag={id,k,bio,lv,rep,sh,rs,bp}
     gen(lager)            Weltgenerator ist fertig: eigene Bauten mit gset() setzen (lager = {ox,oz,bx,bz} des Startlagers)
     blockSet(i,alt,neu)   ein Block ändert sich (Generator, Spielstand, Netz, Bauen) – bei allen
     enemyDmg(e,dmg,von)   Gegner nimmt Schaden (nur Host/Solo) · von = Spieler-ID, 0 = Gegner, −1 = Geschütz/Gerät
     boomAuth(d)           Explosion beim Host/Solo, vor dem Ereignis 'boom' · d={x,y,z,r,dmg,by,k}

   Rechenwerte  addMod(name,fn(v,a,b)->v) – abgefragt mit mod(name,v,a,b)
     maxHp · maxArmor · throwMax(v,sorte) · boomMul · dashCd · medMax · cellMax · medHeal · regenCap · moveSpeed · airJumps
     dmgOut(v,waffe) · magSize(v,waffe) · reload(v,waffe) · headMul(v,waffe) · hitDmg(v,gegner,info)
     enemyDmg(v,gegner,von) – Schaden an einem Gegner bei der Authority, aus jeder Quelle (von = Spieler-ID, 0 Gegner, -1 Geschütz)
     goDown(false) – true = Modul übernimmt den Tod (Koop: am Boden) · deadPrompt(text) · nameTag(text,mitspieler)
     price(v,artikel) · upgradeCost(v,waffe) · shardGain · xpGain · waveXp(v,welle)
     waveBudget(v,welle,spieler) · waveQueue(liste,welle,spieler) · eliteChance · variant(v,x,z) · interT(v,welle)
     waveBanner(text,welle) · waveSub(text) · startBanner(text) · startLoot(true) · overRows(zeilen) · overTitle(text)
     airMove(false,dt,eingabe) -> true = Modul hat Luftsteuerung und Schwerkraft dieses Schritts selbst gerechnet (Gleiter)
     glideSink(v) = Sinken des Gleiters in m/s · glidePush([x,z]) = Schub des Windes auf den Gleiter in m/s
     dmgIn(v,selbst) · boomDmgIn(v,d,feindlich) · surviveDeath(false) · respawnT · flags (Bits aus FLAG)
     grapple(false,treffer)->true, wenn das Modul den Haken verbraucht · projOpts(o,sorte) eigenes Projektil, o={dmg,r,bp}
     scoreHead(spalten) · scoreRow(zeile,mitspieler|null) Punktetafel
     env(env) Licht, Himmel, Nebel je Bild · ambience(biom) Biom-Stimmung (fog, fogK, wx) · fireT Brenndauer einer Feuerfläche
     enemyAim([vx,vy,vz],sorte) Gegnerprojektil beim Abschuss · bounce Absprungtempo vom Pilzhut
     enemySpeed(v,gegner) · slotWeapon(waffe,platz) – Zifferntaste · projHit(false,projektil)->true = Einschlag behandelt
     lootCan(null,beute)->true/false · lootApply(false,beute)->true · lootDraw(false,beute,y)->true = Beute selbst behandelt
     mineSpeed(1) Fortschritt je Schlag der Hacke
     dashUse(v) Abklingzeit, die ein Dash auslöst (zweite Ladung) · viewBob(v) Wippen des Blicks beim Laufen · reviveT(v,helfer) Dauer des Aufhebens
     shopLock(null,artikel) -> Text = Artikel ist am Automaten gesperrt (Grund; Anzeige und Kaufknopf in _invShop(), buyItem() selbst prüft nicht)
     playerCol(rgb,mitspieler) Farbe der Figur
     rule(v,name) Regel des Modus, wie rule('name') sie liefert · gravity(v) Schwerkraft für Spieler und Gegner (gravNow())
     waveNight(nacht,welle) zählt die Welle als Nachtwelle? · eventCtx([biom,nacht],welle) Gewichte beim Würfeln des Wetter-Ereignisses
     canPlace(true,block) -> false = der Block lässt sich jetzt nicht setzen · supplyLoot(liste,projektil) Inhalt der Versorgungskiste
     modePick(false,modus,art) -> true = Modul übernimmt nach der Moduswahl (Klassenwahl) · art = 'solo' | 'host'
     lootValid(false,beute)->true = eigene Beuteart ist gültig (Prüfung bei allen) · waveLabel(text) Wellenangabe der Punktetafel
     regenWorld(false)->true = newRun() erzeugt die Welt auch bei gleichem Seed neu (Lager hängt vom Modus ab)
     pickOk(true,beute,von)->false = Host lehnt den Wunsch 'pick' dieses Spielers ab (Beute gehört jemand anderem)
     regen(false,seed)->true = die Welt entsteht beim Start neu, auch wenn Seed und Welt unberührt sind
     targets(liste) weitere Ziele für Gegner anhängen, z. B. {id:0,core:true,x,y,z,hh,dead} · target(ziel,gegner,dt) Zielwahl je Gegner
     spawnSpot(null,typ,ziele)->[x,y,z] eigener Ort für neue Gegner · melee(false,gegner,ziel)->true = Modul nimmt den Nahkampftreffer an
     place(false,baustoff)->true = Modul setzt den gewählten Baustoff selbst · tilePainters(tabelle) eigene Texturen (siehe addTile)
     harvest(false,i,typ)->true = Modul baut den Block selbst ab (eigener Spieler, statt Wunsch 'edits' und Ertrag)
     energyMax(v) Energie-Kapazität · devAnchor(null)->{x,z,r,name} Umkreis, in dem Geräte stehen dürfen (32-devices.js)
     wxOff(false)->true = Wetterpartikel und Wettergeräusche ruhen beim eigenen Spieler (28-weather.js; Gewölbe: unter Tage)

   Tabellen  REQ[k]=fn(d,from) · EV[k]=fn(d) · FX[k]=fn(d) · KEYDOWN/KEYUP[code]=fn(e) · MOUSEDOWN[taste]=fn(e)
             INTERACT.push(fn()->bool) · PROMPTS.push(fn()->text) · BUY[k]=fn()->bool (+ Eintrag in SHOP)
             INV_TABS.push([id,titel]) + INV_EXTRA[id]={render(el),show(),badge()}
             FIRE_KIND[kind]=fn(inst,d,dt) – eigene Feuerart einer Waffe (11-weapons.js) · FLAG.FIRE = Dauerfeuer

   Zufall  runRnd(strom,welle,i) · runGen(strom,welle) – an den Stellen, die den Ablauf einer Runde festlegen (Wellen, Varianten,
           Wetter, Reliktangebot, Versorgungskiste). Ausserhalb der täglichen Herausforderung Math.random() (37-daily.js) */

/* ---------- Modusauswahl ---------- */
let modeKind='solo',scoreMode='waves';
function openModeScreen(kind){modeKind=kind==='host'?'host':'solo';sfx('ui');showScreen('mode');}
function bestScore(mode){
  let b=0;
  for(const e of getHighscores())if(e.gm===mode&&e.score>b)b=e.score;
  return b;
}
const MODE_COVERS={
  waves:{src:'assets/mode-waves.webp',tag:'Endlose Wellen',accent:'#bcf675'},
  core:{src:'assets/mode-core.webp',tag:'20 Wellen',accent:'#77dcff'},
  expedition:{src:'assets/mode-expedition.webp',tag:'Freie Erkundung',accent:'#ffcc76'},
  hardcore:{src:'assets/mode-hardcore.webp',tag:'Ein Leben',accent:'#ff8dba'},
  vs:{src:'assets/arena-skybridge.webp',tag:'PvP',accent:'#78eee8'}
};
function renderModes(){
  UI.modeTitle.textContent=modeKind==='host'?'LAN-Spiel erstellen':'Spielmodus wählen';
  UI.modeList.replaceChildren();
  const list=modeKind==='host'?MODE_ORDER.concat(['vs']):MODE_ORDER;
  for(const id of list){
    const m=MODES[id],b=el('button','modeCard'+(m.soon?' soon':''));
    b.type='button';b.disabled=!!m.soon;
    const best=bestScore(id),cover=MODE_COVERS[id];
    b.dataset.mode=id;
    b.style.setProperty('--tone',cover.accent);
    const img=el('img'),info=el('div','modeInfo');
    img.src=cover.src;img.alt='';img.draggable=false;
    const top=el('div','modeMeta');
    top.append(el('small','',cover.tag));
    if(best)top.append(el('span','','Rekord '+fmt(best)));
    info.append(top,el('h3','',m.name),el('p','',m.desc));
    b.append(img,info);
    b.addEventListener('click',()=>{
      sfx('ui');
      if(id==='vs'){openVsLobby('host');return;}
      const opts=modeKind==='host'&&typeof lanHostOpts==='function'?lanHostOpts(id):null;
      if(!(opts&&opts.headless)&&mod('modePick',false,id,modeKind))return;
      if(modeKind==='host'){showScreen('multi');hostGame(false,id,opts);}
      else startSolo(id);
    });
    UI.modeList.append(b);
  }
}
function renderScoreTabs(){
  UI.scoreTabs.replaceChildren();
  for(const id of MODE_ORDER){
    if(MODES[id].soon)continue;
    const b=el('button','menu-tab',MODES[id].name);
    b.setAttribute('aria-pressed',String(id===scoreMode));
    b.prepend(pixelIcon({waves:'creature',core:'crystal',expedition:'map',hardcore:'curse'}[id]||'trophy'));
    b.addEventListener('click',()=>{scoreMode=id;sfx('ui');renderScores();UI.scoreList.scrollTop=0;});
    UI.scoreTabs.append(b);
  }
}

/* ---------- Marken in der Welt ----------
   setMarker(id,{x,y,z,text,col,until,edge,map,ent}) – erscheint im Bild (auch durch Wände) und auf der Minikarte.
   until = Spielzeit, ab der die Marke verschwindet (ohne: bleibt) · edge = klebt am Bildrand, wenn das Ziel nicht im Bild ist
   map = false blendet sie auf der Minikarte aus · ent = Gegner-Objekt, dem die Marke folgt · dist = Entfernung anzeigen */
const markers=new Map();
function setMarker(id,m){
  const old=markers.get(id);
  if(old&&old.el)m.el=old.el;
  markers.set(id,m);
}
function delMarker(id){
  const m=markers.get(id);
  if(m&&m.el)m.el.remove();
  markers.delete(id);
}
function clearMarkers(prefix){for(const id of [...markers.keys()])if(!prefix||String(id).startsWith(prefix))delMarker(id);}
function hudMarkers(){
  if(!UI.markers)return;
  const cy=Math.cos(yaw),sy=Math.sin(yaw);
  for(const [id,m] of markers){
    if(m.ent){if(m.ent.dead){delMarker(id);continue;}m.x=m.ent.x;m.y=m.ent.y+m.ent.hh+.3;m.z=m.ent.z;}
    if(m.until!==undefined&&time>m.until){delMarker(id);continue;}
    if(!m.el){m.el=el('div','mk');m.el.append(el('i'),el('span'),el('small'));UI.markers.append(m.el);}
    let p=worldToScreen(m.x,m.y,m.z),off=false;
    // Auf kleinen Bildschirmen bleibt der persönliche Wegweiser zwischen den Daumen.
    const nav=id==='atlas'&&isTouchActive();
    m.el.classList.toggle('nav',nav);
    if(nav){
      const dx=m.x-P.x,dz=m.z-P.z,a=Math.atan2(dx*cy-dz*sy,-dx*sy-dz*cy);
      const w=innerWidth,h=innerHeight;
      const x=w*.5+Math.sin(a)*Math.min(w*.13,182),y=h*.5-Math.cos(a)*Math.min(h*.16,95);
      const centred=p&&Math.abs(p[0]-w*.5)<w*.14&&Math.abs(p[1]-h*.5)<h*.19;
      off=!centred;
      p=centred?[p[0],clamp(p[1]-32,h*.34,h*.66)]:[x,y];
      if(Math.abs(p[0]-w*.5)<55&&Math.abs(p[1]-h*.5)<28)p[1]=h*.5-31;
      m.el.firstElementChild.style.transform='rotate('+a.toFixed(3)+'rad)';
    }else if(id==='atlas')m.el.firstElementChild.style.transform='';
    if(p&&(p[0]<24||p[0]>innerWidth-24||p[1]<24||p[1]>innerHeight-24))p=null;
    if(!p&&m.edge){
      const dx=m.x-P.x,dz=m.z-P.z,a=Math.atan2(dx*cy-dz*sy,-dx*sy-dz*cy);
      p=[innerWidth/2+Math.sin(a)*innerWidth*.42,innerHeight/2-Math.cos(a)*innerHeight*.38];off=true;
    }
    m.el.style.display=p?'':'none';
    if(!p)continue;
    m.el.style.left=p[0].toFixed(0)+'px';m.el.style.top=p[1].toFixed(0)+'px';
    m.el.style.color=m.col||'#fff';
    m.el.classList.toggle('off',off);
    setTxt(m.el.children[1],m.text||'');
    setTxt(m.el.children[2],m.dist===false?'':Math.round(Math.hypot(m.x-P.x,m.y-P.y,m.z-P.z))+' m');
  }
}
on('hud',hudMarkers);
on('minimap',dot=>{for(const m of markers.values())if(m.map!==false&&Math.hypot(m.x-P.x,m.z-P.z)<60){dot(m.x,m.z,'#000',7);dot(m.x,m.z,m.col||'#fff',5);}});
on('reset',()=>clearMarkers());

/* ---------- Anzeige je Modus (oben Mitte) ----------
   setModeHud(zeilen) – zeilen = [{text,col?,bar?:0..1}] oder null zum Ausblenden */
function setModeHud(rows){
  const box=UI.modeHud;
  if(!box)return;
  const sig=rows?rows.map(r=>r.text+'|'+(r.col||'')+'|'+(r.bar===undefined?'':Math.round(r.bar*100))).join('#'):'';
  if(box._sig===sig)return;
  box._sig=sig;
  box.classList.toggle('hidden',!rows||!rows.length);
  if(!rows)return;
  box.replaceChildren(...rows.map(r=>{
    const d=el('div','mh');
    d.append(el('span','',r.text));
    if(r.col)d.style.color=r.col;
    if(r.bar!==undefined){const b=el('div','bar'),i=el('i');i.style.width=Math.round(clamp(r.bar,0,1)*100)+'%';if(r.col)i.style.background=r.col;b.append(i);d.append(b);}
    return d;
  }));
}
on('reset',()=>setModeHud(null));
