'use strict';
/* ---------------- Gleiter (Issue #9) ----------------
   Gerät inv.gear.glider (Automat, 80 Splitter). In der Luft die Leertaste halten, sobald kein Luftsprung mehr übrig ist:
   der Gleiter übernimmt das Tempo (Greifhaken, Sprungfeld, Raketensprung) und ersetzt Luftsteuerung und Schwerkraft,
   bis man loslässt, landet, schiesst, dasht oder der Flug abreisst. Die Kollision bleibt bei moveEntity().

   Flugmodell (glideStep): GL.s = Tempo entlang der Flugbahn · GL.hd = Kurs, dreht dem Blick nach · GL.g = Bahnwinkel
     geradeaus    Tempo pendelt sich auf 9 m/s ein, Sinken 2,2 m/s -> Gleitzahl rund 4
     Blick tief   Sturzflug bis 16 m/s, die Bahn kippt bis rund 50° nach unten
     Blick hoch   Tempo über 9 m/s wird zu Höhe (Steigen kostet mehr Tempo, als der Sturz gebracht hat),
                  darunter bremst es nur; unter 6 m/s reisst der Flug ab
     Aufwind      über Lava (bis 20 Blöcke tief) und über Feuerflächen steigt der Gleiter mit 4 m/s

   Für andere Module:
     Rechenwerte  glideSink(v) = Sinken im Geradeausflug in m/s · glidePush([x,z]) = Schub des Windes in m/s
     Zustand      P.gliding · FLAG.GLIDE im Spielerzustand · giveGlider() für Belohnungen
     GEAR_UI      Geräte im Reiter «Geräte»: GEAR_UI.push({id,name,desc,col,keys:[[taste,text],…],state()->[text,farbe]})
                  id = Schlüssel in inv.gear (oder own()->bool) · der Reiter erscheint ab dem ersten Gerät
     Spielstand   ext.gear ist ein Objekt für alle Geräte: (o.gear||(o.gear={})).name=… – o.gear nie ersetzen */
const GLIDE={cost:80,sink:2.2,open:9,max:16,stall:6,keep:24,lift:4,turn:2.6,pitch:2.5,dive:.9,climb:.5,dead:.1,
  gDive:12,gClimb:16,brake:3,drag:2,hold:.16,lockShot:.6,lockDash:.3,lockStall:1,lavaDepth:20,fireUp:14,roll:.16};
const GL={s:0,hd:0,g:0,cvx:0,cvy:0,cvz:0,px:0,pz:0,sync:false,lock:0,hold:0,lift:0,bank:0,vis:0,t:0,alt:0};
P.gliding=false;

/* ---------- Geräte im Inventar ---------- */
const GEAR_UI=[];
const gearOwned=g=>g.own?!!g.own():!!inv.gear[g.id];
INV_TABS.splice(Math.max(0,INV_TABS.findIndex(t=>t[0]==='shop')),0,['gear','Geräte']);      /* vor dem Automaten */
INV_EXTRA.gear={
  show:()=>GEAR_UI.some(gearOwned),
  render(body){
    const sec=el('section','inv-sec'),head=el('div','inv-sechead'),list=el('div','inv-list'),own=GEAR_UI.filter(gearOwned);
    head.append(el('h3','inv-sectitle','Geräte'),el('div','inv-hint',own.length+(own.length===1?' Gerät':' Geräte')+' · immer dabei, kein Waffenplatz'));
    for(const g of own){
      const row=el('div','inv-row gear-row'),info=el('div','inv-row-info'),keys=el('div','gear-keys'),st=g.state?g.state():null;
      if(g.col)row.style.setProperty('--tc',g.col);
      info.append(iconLabel('b','',g.name,ITEM_SYMBOLS[g.id]||'tool'),el('span','',g.desc||''));
      for(const k of g.keys||[]){const d=el('div');d.append(el('kbd','inv-kbd',k[0]),' '+k[1]);keys.append(d);}
      const chip=el('span','gear-state',st?String(st[0]):'bereit');
      if(st&&st[1])chip.style.color=st[1];
      row.append(info,keys,chip);
      list.append(row);
    }
    sec.append(head,list);
    body.append(sec);
  }
};
GEAR_UI.push({id:'glider',name:'Gleiter',col:'#4fe3ff',
  desc:'Macht aus Höhe Strecke: rund 4 m weit je 1 m Höhe. Über Lava und Feuer trägt der Aufwind nach oben.',
  get keys(){return [[isTouchActive()?'▲':'Leertaste','nach dem Doppelsprung halten'],[isTouchActive()?'Wischen':'Maus','Blick tief = Sturzflug · Blick hoch = Tempo in Höhe']];},
  state:()=>P.gliding?['im Flug','#b9f23a']:(GL.lock>0?['gesperrt','#ffcf4a']:['bereit','#4fe3ff'])});

/* ---------- Automat und Spielstand ---------- */
const GLIDER_SHOP={k:'glider',name:'Gleiter',cost:GLIDE.cost,
  get desc(){return inv.gear.glider?'bereits im Besitz – siehe Reiter «Geräte»':'Nach dem Doppelsprung '+(isTouchActive()?'▲':'die Leertaste')+' halten und segeln';}};
SHOP.push(GLIDER_SHOP);
function giveGlider(){
  if(inv.gear.glider)return false;
  inv.gear.glider=1;
  toast('Gleiter erhalten – nach dem Doppelsprung '+(isTouchActive()?'▲':'die Leertaste')+' halten');
  return true;
}
BUY.glider=()=>{
  if(inv.gear.glider){sfx('deny');toast('Gleiter: hast du schon');return false;}
  return giveGlider();
};
on('save',o=>{if(inv.gear.glider)(o.gear&&typeof o.gear==='object'?o.gear:(o.gear={})).glider=1;});
on('restore',o=>{if(o.gear&&typeof o.gear==='object'&&o.gear.glider)inv.gear.glider=1;});
on('reset',()=>{
  P.gliding=false;
  Object.assign(GL,{s:0,g:0,sync:false,lock:0,hold:0,lift:0,bank:0,vis:0,t:0,px:0,pz:0});
  /* in Modi mit Aufträgen ist der Gleiter eine Belohnung, kein Artikel */
  const i=SHOP.indexOf(GLIDER_SHOP),sell=!rule('missions');
  if(sell&&i<0)SHOP.push(GLIDER_SHOP);else if(!sell&&i>=0)SHOP.splice(i,1);
});

/* ---------- Öffnen und Schliessen ---------- */
function glideOpen(){
  const hs=Math.hypot(P.vx,P.vz);
  P.gliding=true;
  GL.t=0;GL.hold=0;GL.bank=0;GL.lift=0;GL.g=0;GL.sync=false;GL.px=GL.pz=0;GL.cvx=P.vx;GL.cvz=P.vz;
  GL.s=clamp(hs,GLIDE.open,GLIDE.keep);                              /* Schwung bleibt, mindestens 9 m/s */
  GL.hd=hs>3?Math.atan2(-P.vx,-P.vz):yaw;
  fovPunch=Math.max(fovPunch,7);
  sfx('glideOpen');
}
function glideClose(lock,why){
  if(lock>GL.lock)GL.lock=lock;
  if(!P.gliding)return;
  P.gliding=false;GL.hold=0;
  if(why)popup(why,'warn');
  sfx('glideClose');
}

/* ---------- Aufwind und Wind ---------- */
const GLIDE_PROBE=[[0,0],[1.2,0],[-1.2,0],[0,1.2],[0,-1.2]];
function glideLiftAt(x,y,z){
  const fy=Math.floor(y);
  for(const o of GLIDE_PROBE){
    const bx=Math.floor(x+o[0]),bz=Math.floor(z+o[1]);
    for(let i=0;i<=GLIDE.lavaDepth;i++){
      const t=getB(bx,fy-i,bz);
      if(t===B.LAVA)return 1;
      if(t!==B.AIR)break;
    }
  }
  for(const f of fires){
    const dy=y-f.y;
    if(dy>-1.5&&dy<GLIDE.fireUp&&Math.hypot(f.x-x,f.z-z)<f.r+1.5)return 1;
  }
  return 0;
}
const _glidePush=[0,0];
function glidePush(){
  _glidePush[0]=_glidePush[1]=0;
  const w=mod('glidePush',_glidePush);
  let x=w?+w[0]:0,z=w?+w[1]:0;
  if(!Number.isFinite(x+z))x=z=0;
  const l=Math.hypot(x,z);
  if(l>12){x*=12/l;z*=12/l;}
  GL.px=x;GL.pz=z;
}

/* ---------- Flugmodell: ein Schritt. Rückgabe false = Flug abgerissen, die normale Luftbewegung übernimmt ---------- */
function glideStep(dt){
  if(!(dt>0))return true;
  GL.t+=dt;
  /* Wand, Explosion, Rückstoss: was die Geschwindigkeit seit dem letzten Schritt verändert hat, gilt */
  if(P.vx!==GL.cvx||P.vz!==GL.cvz){
    const hx=P.vx-GL.px,hz=P.vz-GL.pz,h=Math.hypot(hx,hz);
    GL.s=Math.min(h,GLIDE.keep);
    if(h>1)GL.hd=Math.atan2(-hx,-hz);
  }
  if(P.vy!==GL.cvy)GL.sync=false;
  let d=yaw-GL.hd;d=Math.atan2(Math.sin(d),Math.cos(d));
  GL.hd+=clamp(d,-GLIDE.turn*dt,GLIDE.turn*dt);
  GL.bank+=(clamp(d*1.6,-1,1)-GL.bank)*Math.min(1,dt*5);
  let sink=+mod('glideSink',GLIDE.sink);
  if(!(sink>=0))sink=GLIDE.sink;
  sink=Math.min(sink,12);
  /* Bahnwinkel folgt dem Blick: tief = Sturzflug, hoch = steigen, solange Tempo über 9 m/s da ist */
  const up=clamp((pitch-GLIDE.dead)/.5,0,1),dn=clamp((-pitch-GLIDE.dead)/.9,0,1),over=clamp((GL.s-GLIDE.open)/1.5,0,1);
  const want=dn>0?-dn*GLIDE.dive:up*GLIDE.climb*over;
  GL.g+=clamp(want-GL.g,-GLIDE.pitch*dt,GLIDE.pitch*dt);
  const sg=Math.sin(GL.g),top=lerp(GLIDE.open,GLIDE.max,clamp(-GL.g/GLIDE.dive,0,1));
  if(sg>0)GL.s-=GLIDE.gClimb*sg*dt;                                  /* steigen kostet Tempo */
  else if(!(up>0)&&GL.s<top)GL.s=Math.min(top,GL.s+((GL.s<GLIDE.open?3:0)-GLIDE.gDive*sg)*dt);   /* sinkende Bahn bringt Tempo */
  if(up>0)GL.s-=GLIDE.brake*up*(1-over)*dt;                          /* Blick hoch ohne Überschuss bremst nur */
  else if(GL.s>top)GL.s=Math.max(top,GL.s-GLIDE.drag*dt);
  if(GL.s<GLIDE.stall){glideClose(GLIDE.lockStall,'Strömungsabriss');return false;}
  GL.lift+=(glideLiftAt(P.x,P.y,P.z)-GL.lift)*Math.min(1,dt*3);
  const vyT=GL.s*sg-sink*Math.cos(GL.g)+GL.lift*(GLIDE.lift+sink);
  if(!GL.sync){                                                      /* Sprungbogen läuft aus, ein Fall wird abgefangen */
    P.vy=P.vy>vyT?Math.max(vyT,P.vy-gravNow()*dt):Math.min(vyT,P.vy+34*dt);
    GL.sync=P.vy===vyT;
  }else P.vy=vyT;
  GL.cvy=P.vy;
  glidePush();
  const h=GL.s*Math.cos(GL.g);
  P.vx=GL.cvx=-Math.sin(GL.hd)*h+GL.px;P.vz=GL.cvz=-Math.cos(GL.hd)*h+GL.pz;
  if(GL.lift>.4&&Math.random()<dt*14)
    addParticle(P.x+rr(-1.8,1.8),P.y+rr(-1.2,.4),P.z+rr(-1.8,1.8),rr(-.3,.3),rr(4,7),rr(-.3,.3),.55,.07,[1,.6,.2],{em:1,grav:-2});
  return true;
}
/* Absprung aus updatePlayer(): true = der Gleiter hat Luftsteuerung und Schwerkraft dieses Schritts gerechnet */
addMod('airMove',(v,dt,inp)=>{
  if(v){glideClose(0);return v;}                                     /* ein anderes Modul fliegt bereits */
  const can=!!inv.gear.glider&&inp&&!!keys.Space&&!P.grounded&&!P.inWater&&P.airJumps<=0&&!P.grapple.on&&GL.lock<=0;
  if(!P.gliding){
    GL.hold=can?GL.hold+dt:0;                                        /* kurz halten: ein Tipper bleibt ein Doppelsprung */
    if(GL.hold<GLIDE.hold)return false;
    glideOpen();
  }else if(!can){glideClose(0);return false;}
  return glideStep(dt);
});
addMod('flags',v=>P.gliding?v|FLAG.GLIDE:v);
on('shoot',()=>glideClose(GLIDE.lockShot));                          /* Werfen schliesst nicht: Bombenabwurf ist gewollt */
on('died',()=>glideClose(0));
on('downed',()=>glideClose(0));                                     /* Koop: «am Boden» kommt vor «died» */
on('update',dt=>{
  if(GL.lock>0)GL.lock-=dt;
  if(P.dashT>0)glideClose(GLIDE.lockDash);
  else if(P.gliding&&(P.grounded||P.inWater||P.dead))glideClose(0);
  if(P.gliding&&!SET.steady){camRoll+=GL.bank*GLIDE.roll*Math.min(1,dt*9);if(fovPunch<4)fovPunch=4;}   /* Schräglage, weiteres Sichtfeld */
  GL.vis+=((P.gliding?1:0)-GL.vis)*Math.min(1,dt*9);
  if(!(dt>0))return;
  for(const o of NET.players.values()){                              /* Schräglage der Mitspieler aus ihrer Drehung */
    if(!(o.fl&FLAG.GLIDE)){o.gr=0;o.gy=o.yaw;continue;}
    const dy=o.yaw-(Number.isFinite(o.gy)?o.gy:o.yaw);
    o.gy=o.yaw;
    o.gr=(+o.gr||0)+(Math.atan2(Math.sin(dy),Math.cos(dy))/dt-(+o.gr||0))*Math.min(1,dt*3);
  }
});
PROMPTS.push(()=>{
  if(!inv.gear.glider||P.gliding||P.grounded||P.inWater||P.dead||P.grapple.on||GL.lock>0||P.vy>-8)return '';
  const jump=isTouchActive()?'▲':'Leertaste';
  return jump+(P.airJumps>0?'  Doppelsprung · danach halten für Gleiter':' halten  Gleiter öffnen');
});

/* ---------- Modelle ---------- */
const _glv=(a,ka,b,kb)=>[a[0]*ka+b[0]*kb,a[1]*ka+b[1]*kb,a[2]*ka+b[2]*kb];
function _glBox(bt,O,R,U,F,lx,ly,lz,sx,sy,sz,c,em){
  boxAxes(bt,O[0]+R[0]*lx+U[0]*ly+F[0]*lz,O[1]+R[1]*lx+U[1]*ly+F[1]*lz,O[2]+R[2]*lx+U[2]*ly+F[2]*lz,
    R[0]*sx/2,R[1]*sx/2,R[2]*sx/2,U[0]*sy/2,U[1]*sy/2,U[2]*sy/2,F[0]*sz/2,F[1]*sz/2,F[2]*sz/2,c[0],c[1],c[2],em||0);
}
/* Mitspieler: Segel über dem Kopf (zwei flache, gepfeilte Flächen am Kiel), Streben zu den Schultern, Steuerbügel */
function glideDrawWing(o){
  const col=TEAM_COLS[o.id%TEAM_COLS.length]||TEAM_COLS[0],dark=[.13,.14,.17],pale=[col[0]*.4+.6,col[1]*.4+.6,col[2]*.4+.6];
  const sy=Math.sin(o.yaw),cy=Math.cos(o.yaw),pt=clamp(+o.pitch||0,-.7,.5)*.55,b=clamp((+o.gr||0)*.4,-.6,.6);
  const F0=[-sy,0,-cy],R0=[cy,0,-sy],U0=[0,1,0];
  const F=_glv(F0,Math.cos(pt),U0,Math.sin(pt)),U1=_glv(U0,Math.cos(pt),F0,-Math.sin(pt));
  const R=_glv(R0,Math.cos(b),U1,Math.sin(b)),U=_glv(U1,Math.cos(b),R0,-Math.sin(b));
  const O=[o.x,o.y+2.3,o.z],bt=batOpaque;
  _glBox(bt,O,R,U,F,0,0,-.12,.07,.07,1.7,dark);                       /* Kiel */
  for(const sg of [-1,1]){
    const cs=Math.cos(.3),ss=Math.sin(.3)*sg,cd=Math.cos(.14),sd=Math.sin(.14)*sg;
    const R1=_glv(R,cs,F,-ss),F1=_glv(F,cs,R,ss),R2=_glv(R1,cd,U,sd),U2=_glv(U,cd,R1,-sd);
    _glBox(bt,O,R2,U2,F1,sg*.78,0,-.05,1.56,.035,1.04,col);           /* Segel */
    _glBox(bt,O,R2,U2,F1,sg*1.72,0,-.05,.32,.04,1.04,pale);           /* helle Flügelspitze */
    _glBox(bt,O,R2,U2,F1,sg*.94,.012,.5,1.9,.065,.08,dark);           /* Vorderkante */
    const sx=o.x+R0[0]*sg*.3,sz=o.z+R0[2]*sg*.3,hx=o.x+R0[0]*sg*.42+F0[0]*.46,hz=o.z+R0[2]*sg*.42+F0[2]*.46;
    segBox(bt,sx,o.y+1.5,sz,O[0]+R[0]*sg*.55,O[1]+R[1]*sg*.55,O[2]+R[2]*sg*.55,.035,dark,0);
    segBox(bt,hx,o.y+1.28,hz,O[0]+F[0]*.5,O[1]+F[1]*.5,O[2]+F[2]*.5,.03,dark,0);
  }
  segBox(bt,o.x-R0[0]*.44+F0[0]*.46,o.y+1.28,o.z-R0[2]*.44+F0[2]*.46,o.x+R0[0]*.44+F0[0]*.46,o.y+1.28,o.z+R0[2]*.44+F0[2]*.46,.045,pale,0);
}
/* Eigene Sicht: zwei Flügelspitzen am oberen Bildrand (Stapel der Waffe in der Hand) */
function glideDrawTips(){
  const col=TEAM_COLS[NET.id%TEAM_COLS.length]||TEAM_COLS[0],dark=[.13,.14,.17],pale=[1,1,1];
  const F=viewDir,R=rightV,U=upV,sail=[col[0]*.7+.3,col[1]*.7+.3,col[2]*.7+.3];   /* Unterseite liegt im Schatten: heller färben */
  for(const sg of [-1,1]){
    const cs=Math.cos(.35),ss=Math.sin(.35)*sg,cd=Math.cos(.5),sd=Math.sin(.5)*sg;
    const R1=_glv(R,cs,F,-ss),F1=_glv(F,cs,R,ss),R2=_glv(R1,cd,U,-sd),U2=_glv(U,cd,R1,sd);   /* gepfeilt, Spitze hängt ins Bild */
    const up=.475+(1-GL.vis)*.3+sg*GL.bank*.05,fw=.8,rt=sg*.7;
    const C=[eyeX+F[0]*fw+R[0]*rt+U[0]*up,eyeY+F[1]*fw+R[1]*rt+U[1]*up,eyeZ+F[2]*fw+R[2]*rt+U[2]*up];
    _glBox(batVM,C,R2,U2,F1,0,0,0,.62,.012,.13,sail);
    _glBox(batVM,C,R2,U2,F1,sg*.27,-.002,0,.09,.014,.13,pale);
    _glBox(batVM,C,R2,U2,F1,0,.004,.065,.64,.024,.024,dark);
  }
}
on('draw',far=>{
  for(const o of NET.players.values())
    if((o.fl&FLAG.GLIDE)&&!(o.fl&FLAG.DEAD)&&Number.isFinite(o.x+o.y+o.z+o.yaw)&&camDist(o.x,o.y,o.z)<far)glideDrawWing(o);
  if(GL.vis>.02&&!P.dead&&state!=='menu')glideDrawTips();
});

/* ---------- Anzeige: Tempo links, Steigen/Sinken rechts vom Fadenkreuz · Chip bei den Fähigkeiten ---------- */
let _glHud=null;
function glideHudInit(){
  if(!UI.hud||!UI.abilities)return null;
  const box=el('div'),l=el('div','gl l'),r=el('div','gl r'),ab=el('div','abil hidden');
  box.id='gliderHud';ab.id='abGlide';
  const spd=el('b'),warn=el('em'),vl=el('small'),vs=el('b'),tag=el('em'),alt=el('span');
  l.append(el('small','','Tempo'),spd,warn);r.append(vl,vs,tag,alt);
  box.append(l,r);UI.hud.append(box);
  ab.append(el('kbd','kbd kbd-sm','Leertaste'),el('span','','Gleiter'));UI.abilities.append(ab);
  return {box,spd,warn,vl,vs,tag,alt,ab,r};
}
on('hud',()=>{
  const H=_glHud||(_glHud=glideHudInit());
  if(!H)return;
  const own=!!inv.gear.glider,fly=P.gliding&&!P.dead;
  H.ab.classList.toggle('hidden',!own);
  H.ab.classList.toggle('on',fly);H.ab.classList.toggle('cd',!fly&&GL.lock>0);
  H.box.classList.toggle('on',fly);
  if(!fly)return;
  const rise=P.vy>.25,low=GL.s<GLIDE.stall+1.5;
  setTxt(H.spd,GL.s.toFixed(0)+' m/s');
  setTxt(H.warn,low?'Abriss droht':'');
  H.box.classList.toggle('low',low);
  setTxt(H.vl,P.vy>0?'Steigen':'Sinken');setTxt(H.vs,(P.vy>0?'▲ ':'▼ ')+Math.abs(P.vy).toFixed(1));
  H.r.classList.toggle('rise',rise);
  setTxt(H.tag,GL.lift>.5?'Aufwind':'');
  setTxt(H.alt,GL.alt>0?Math.round(GL.alt)+' m über Grund':'');
});
on('hudSlow',()=>{
  if(!P.gliding)return;
  const x=Math.floor(P.x),z=Math.floor(P.z);
  let y=Math.floor(P.y-.01);
  while(y>=0&&getB(x,y,z)===B.AIR)y--;
  GL.alt=P.y-(y+1);
});

/* ---------- Ton: Öffnen, Schliessen und Fahrtwind, dessen Tonhöhe mit dem Tempo steigt ---------- */
SFX.glideOpen=v=>{noise(.26,.3*v,500,2600);tone('sine',190,430,.18,.08*v);};
SFX.glideClose=v=>{noise(.14,.18*v,1900,500);};
let _glWind=null,_glWindOn=false;
on('frame',()=>{
  const fly=P.gliding&&state==='playing';
  if(!AC||!master||(!fly&&!_glWindOn))return;
  if(!_glWind){
    try{
      const len=(AC.sampleRate*1.4)|0,buf=AC.createBuffer(1,len,AC.sampleRate),d=buf.getChannelData(0);
      for(let i=0;i<len;i++)d[i]=Math.random()*2-1;
      const s=AC.createBufferSource(),f=AC.createBiquadFilter(),g=AC.createGain();
      s.buffer=buf;s.loop=true;f.type='bandpass';f.Q.value=.8;g.gain.value=0;
      s.connect(f);f.connect(g);g.connect(master);s.start();
      _glWind={f,g};
    }catch(e){console.warn('Fahrtwind nicht verfügbar:',e.message);_glWind={f:null,g:null};}
  }
  _glWindOn=fly;
  if(!_glWind.g)return;
  const t=AC.currentTime;
  _glWind.g.gain.setTargetAtTime(fly?clamp(.04+GL.s*.012,0,.32):0,t,.12);
  if(fly)_glWind.f.frequency.setTargetAtTime(240+GL.s*75,t,.1);
});
