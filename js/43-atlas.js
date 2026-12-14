'use strict';
/* Feldkarte und Echo-Route. Persönliche Ziele und Scans ändern weder Blöcke noch Netzwerkpakete.
   Die Standorte entstehen auf der unveränderten Insel, vor dem Einspielen von Bauarbeiten. */
const ATLAS={pin:null,sites:[],bits:0,fromPause:false,cursor:null,scan:0,near:-1,refresh:0,routeSig:''};
const ECHO={radius:3.5,seconds:3,colour:'#63ffe0',rgb:[.31,1,.82]};
const echoActive=()=>!G.daily&&!NET.headless&&(G.mode==='expedition'||G.mode==='waves')&&ATLAS.sites.length===3;
const echoDone=i=>!!(ATLAS.bits&(1<<i));
const echoCount=()=>ATLAS.sites.filter((s,i)=>echoDone(i)).length;
const atlasJammed=()=>!!evOn()?.noMap;
const atlasDistance=q=>Math.round(Math.hypot(q.x-P.x,q.z-P.z));
const atlasGround=(x,z)=>Math.max(SEA+1,hTop[(x|0)+(z|0)*WX]+1);
const atlasCell=(x,z)=>String.fromCharCode(65+Math.floor(x/32))+(1+Math.floor(z/32));

on('gen',()=>{
  /* Pro Biom eine freie, trockene Spalte, bevorzugt mit flachen Nachbarn.
     Lokaler Hash statt Zufallsstrom des Generators: alte Welten bleiben unverändert. */
  const best=new Map(),ground=new Set([B.GRASS,B.SAND,B.SNOW,B.STONE,B.MUD,B.ASH,B.BASALT,B.MYCEL,B.ICE]);
  for(let z=14;z<WZ-14;z+=3)for(let x=14;x<WX-14;x+=3){
    const bio=biomeAt(x,z),r=Math.hypot(x-WX/2,z-WZ/2);
    if(!bio||r<36||r>130)continue;
    const y=surfaceFeet(x,z);
    if(y<=SEA||y>WY-5||!ground.has(getB(x,y-1,z)))continue;
    let score=hash2(x,z,worldSeed^0x4a72)*16-Math.abs(80-r)*.15;
    for(const [dx,dz] of [[2,0],[-2,0],[0,2],[0,-2]]){
      const h=surfaceFeet(x+dx,z+dz);
      if(h<=SEA||Math.abs(y-h)>1||getB(x+dx,h-1,z+dz)===B.LAVA)score-=6;
    }
    if(!best.has(bio)||score>best.get(bio).score)best.set(bio,{x:x+.5,y,z:z+.5,bio,score});
  }
  const pool=[...best.values()].sort((a,b)=>hash2(a.bio,73,worldSeed)-hash2(b.bio,73,worldSeed));
  ATLAS.sites=[];
  for(const min of [42,0])for(const q of pool){
    if(ATLAS.sites.length<3&&!ATLAS.sites.includes(q)&&ATLAS.sites.every(p=>Math.hypot(p.x-q.x,p.z-q.z)>=min))ATLAS.sites.push(q);
  }
});
on('reset',()=>{
  Object.assign(ATLAS,{bits:0,pin:null,cursor:null,near:-1,scan:0,routeSig:''});
  UI.echoScan.classList.add('hidden');
});
on('start',()=>{
  UI.atlasOpen.disabled=!!isVs();
  UI.atlasOpen.title=isVs()?'Minikarte':'Feldkarte (M)';
});
on('save',o=>{
  const q=ATLAS.pin;
  o.atlas={bits:echoActive()?ATLAS.bits:0,pin:q?[q.x,q.z]:null};
});
on('restore',(o,old)=>{
  if(old||!o.atlas)return;
  ATLAS.bits=echoActive()?(o.atlas.bits|0)&7:0;
  const p=o.atlas.pin;
  if(Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&p[0]>=0&&p[0]<WX&&p[1]>=0&&p[1]<WZ)atlasPin(...p,false);
});

function atlasPin(x,z,sound=true){
  if(!Number.isFinite(x)||!Number.isFinite(z)||isVs())return;
  x=clamp(Math.floor(x),0,WX-1)+.5;z=clamp(Math.floor(z),0,WZ-1)+.5;
  ATLAS.pin={x,z};ATLAS.cursor=null;
  if(sound)sfx('ping');
  atlasMarker();
}
function atlasClear(){
  ATLAS.pin=null;ATLAS.cursor=null;delMarker('atlas');
}
function atlasMarker(){
  const q=ATLAS.pin;
  if(!q||atlasJammed()||isVs()){delMarker('atlas');return;}
  const y=atlasGround(q.x,q.z);
  setMarker('atlas',{x:q.x,y:y+1.7,z:q.z,text:atlasCell(q.x,q.z),col:ECHO.colour,edge:true,map:false});
}
on('hudSlow',atlasMarker);
on('minimap',dot=>{
  if(atlasJammed()||isVs()||VT.dark>.5)return;
  if(echoActive())ATLAS.sites.forEach((q,i)=>{
    if(!echoDone(i)&&atlasDistance(q)<42){dot(q.x,q.z,'#082033',8);dot(q.x,q.z,ECHO.colour,5);}
  });
  const q=ATLAS.pin;
  if(!q)return;
  const k=Math.min(1,40/Math.max(1,Math.hypot(q.x-P.x,q.z-P.z)));
  const x=P.x+(q.x-P.x)*k,z=P.z+(q.z-P.z)*k;
  dot(x,z,'#051521',11);dot(x,z,ECHO.colour,8);dot(x,z,'#051521',4);
});

function echoComplete(i){
  if(echoDone(i)||!echoActive())return;
  const q=ATLAS.sites[i];
  ATLAS.bits|=1<<i;
  const done=ATLAS.bits===7;
  addShards(done?30:10);gainXp(done?80:25);
  burst(q.x,q.y+1.6,q.z,ECHO.rgb,26,5,[0,1,0],{em:1,grav:2});
  addLight(q.x,q.y+2,q.z,ECHO.rgb,9,.8);
  sfx(done?'echoRoute':'echoFound');mobVibe(18);
  if(done)cosBump('routes',1);
  toast(done?'Echo-Route abgeschlossen · 3 / 3':'Echo erfasst · '+echoCount()+' / 3 · '+BIOMES[q.bio].name);
  if(ATLAS.pin&&ATLAS.pin.x===q.x&&ATLAS.pin.z===q.z){
    atlasClear();
    const next=ATLAS.sites.filter((s,j)=>!echoDone(j)).sort((a,b)=>atlasDistance(a)-atlasDistance(b))[0];
    if(next)atlasPin(next.x,next.z,false);
  }
}
on('update',dt=>{
  if(ATLAS.pin&&!P.dead&&atlasDistance(ATLAS.pin)<=2&&Math.abs(P.y-atlasGround(ATLAS.pin.x,ATLAS.pin.z))<4){
    if(!echoActive()||!ATLAS.sites.some((q,i)=>!echoDone(i)&&q.x===ATLAS.pin.x&&q.z===ATLAS.pin.z)){
      atlasClear();toast('Ziel erreicht');sfx('ui');
    }
  }
  if(!echoActive())return;
  const i=state==='playing'&&!P.dead&&!CO.down?ATLAS.sites.findIndex((q,j)=>!echoDone(j)&&
    Math.hypot(P.x-q.x,P.z-q.z)<=ECHO.radius&&Math.abs(P.y-q.y)<3):-1;
  if(i!==ATLAS.near){ATLAS.near=i;ATLAS.scan=0;}
  if(i<0)return;
  const previous=Math.floor(ATLAS.scan+1e-8);
  ATLAS.scan+=dt;
  if(ATLAS.scan>=ECHO.seconds-1e-8){echoComplete(i);ATLAS.near=-1;ATLAS.scan=0;}
  else if(Math.floor(ATLAS.scan+1e-8)>previous)sfx(previous?'echoSecond':'echoFirst');
});
on('hud',()=>{
  const box=UI.echoScan,i=ATLAS.near;
  box.classList.toggle('hidden',i<0);
  if(i>=0){
    setTxt(box.firstElementChild,'Echo '+(i+1)+' · '+Math.ceil(ECHO.seconds-ATLAS.scan-1e-8)+' s im Kreis bleiben');
    setW(box.lastElementChild.firstElementChild,ATLAS.scan/ECHO.seconds*100);
  }
});
on('draw',far=>{
  if(!echoActive())return;
  ATLAS.sites.forEach(({x,y,z},i)=>{
    const d=camDist(x,y,z);
    if(d>Math.min(115,far))return;
    const done=echoDone(i),a=time*.7+i,h=y+1.65+Math.sin(a*3)*.13;
    boxYP(batOpaque,x,y+.15,z,.95,.3,.95,[.13,.21,.31],.785,0,0);
    boxYP(batOpaque,x,y+.34,z,.77,.08,.77,done?[.24,.34,.36]:ECHO.rgb,.785,0,done?0:1);
    if(done)return;
    boxYP(batOpaque,x,h,z,.56,.56,.56,ECHO.rgb,a,.785,1);
    boxYP(batGlow,x,h,z,.78,.78,.78,[.08,.35,.3],a,.785,1);
    boxAA(batGlow,x,y+9,z,.1,18,.1,[.09,.34,.27],1);
    if(d>32)return;
    for(let j=0;j<4;j++){
      const t=a+j*Math.PI/2;
      boxYP(batOpaque,x+Math.sin(t)*.72,h+Math.sin(2*t)*.3,z+Math.cos(t)*.72,.14,.33,.14,[.69,.46,1],t,.28,1);
    }
    for(let j=0;j<32;j++){
      const t=Math.PI*j/16;
      boxYP(batGlow,x+Math.sin(t)*ECHO.radius,y+.16,z+Math.cos(t)*ECHO.radius,.52,.09,.08,
        j/32<ATLAS.scan/ECHO.seconds&&ATLAS.near===i?[.85,1,.33]:[.08,.62,.54],t,0,1);
    }
  });
});

function atlasPoints(){
  const list=mapPois.map(([x,z,t])=>({x,z,colour:t===B.VENDOR?'#42ecff':'#d092ff',symbol:t===B.VENDOR?'A':'S'}));
  vaults.forEach((v,i)=>{
    if(G.vaults[i]?.e)list.push({x:v.ent[0],z:v.ent[2],symbol:'G',colour:G.vaults[i].o?'#9bb1be':'#ffc453'});
  });
  for(const [id,m] of markers)if(m.map!==false&&id!=='atlas')list.push({x:m.x,z:m.z,symbol:'!',colour:m.col||'#fff'});
  if(coreOn())list.push({x:CR.x+.5,z:CR.z+.5,colour:'#4fe3ff',symbol:'R'});
  list.push({x:EXP.camp.x,z:EXP.camp.z,colour:'#c1fa4e',symbol:'L'});
  if(echoActive())ATLAS.sites.forEach((q,i)=>list.push({...q,symbol:echoDone(i)?'✓':String(i+1),colour:echoDone(i)?'#9baea8':ECHO.colour}));
  for(const site of FRONTIER.finds.values())if(blocks[site.i]===B.CACHE)
    list.push({x:site.x+.5,z:site.z+.5,symbol:'✦',colour:'#ffba51'});
  for(const m of FRONTIER.mines)list.push({x:m.x+.5,z:m.z+.5,symbol:'↓',colour:'#76e6ff'});
  return list;
}
function atlasRoute(){
  const active=echoActive(),sig=[active,ATLAS.bits,ATLAS.pin?.x,ATLAS.pin?.z,atlasJammed()].join('/');
  if(ATLAS.routeSig===sig)return;
  ATLAS.routeSig=sig;
  const box=UI.atlasRoute;
  box.classList.toggle('hidden',!active||atlasJammed());
  if(!active||atlasJammed())return;
  const nav=el('div','echo-list');
  ATLAS.sites.forEach((q,i)=>{
    const btn=el('button','echo-site'),done=echoDone(i);
    btn.append(el('b','',done?'✓':String(i+1)),el('span','',BIOMES[q.bio].name),el('small','',atlasCell(q.x,q.z)));
    btn.disabled=done;
    btn.setAttribute('aria-pressed',String(ATLAS.pin?.x===q.x&&ATLAS.pin.z===q.z));
    btn.onclick=()=>{atlasPin(q.x,q.z);drawAtlas();UI.atlasMap.focus({preventScroll:true});};
    nav.append(btn);
  });
  box.replaceChildren(el('h3','','Echo-Route · '+echoCount()+' / 3'),nav,el('p','muted',ATLAS.bits===7?
    'Route abgeschlossen · Polarlicht freigeschaltet':'Bleib je 3 Sekunden im Kreis für EP und Splitter. Drei Echos schalten «Polarlicht» frei.'));
}
function drawAtlas(){
  const jam=atlasJammed(),q=ATLAS.pin,c=UI.atlasMap.getContext('2d'),S=UI.atlasMap.width,k=S/WX;
  flushMapEdits();
  c.fillStyle='#101d26';c.fillRect(0,0,S,S);
  UI.atlasHome.disabled=jam;UI.atlasClear.disabled=!q;
  UI.atlasPing.classList.toggle('hidden',!coopOn());
  const tooFar=q&&Math.hypot(q.x-P.x,q.z-P.z,atlasGround(q.x,q.z)-P.y)>COOP.pingRange;
  UI.atlasPing.disabled=!q||jam||!!tooFar||P.dead;
  UI.atlasPing.textContent=tooFar?'Über '+COOP.pingRange+' m':'Team-Ping';
  setTxt(UI.atlasStatus,(NET.mode==='solo'?'Pausiert':NET.online?'Online · Spiel läuft':'LAN läuft weiter')+'   /   '+MODES[G.mode].name);
  setTxt(UI.atlasCoord,jam?'Signal gestört':atlasCell(P.x,P.z)+'  ·  '+BIOMES[biomeAt(P.x,P.z)].name);
  setTxt(UI.atlasReadout,jam?'Sandsturm · Karte vorübergehend gestört':q?'Ziel '+atlasCell(q.x,q.z)+' · '+BIOMES[biomeAt(q.x,q.z)].name+' · '+atlasDistance(q)+' m':'Wähle ein Ziel auf der Karte');
  atlasRoute();
  if(jam)return;
  c.imageSmoothingEnabled=false;c.drawImage(mapBase,0,0,S,S);
  c.fillStyle='rgba(3,14,28,.20)';c.fillRect(0,0,S,S);
  c.textAlign='center';c.textBaseline='middle';c.font='bold 16px monospace';
  const cell=S*32/WX;
  for(let i=0;i<WX/32;i++){
    const p=i*cell;
    c.fillStyle='#e6fbff42';c.fillRect(p,0,1,S);c.fillRect(0,p,S,1);
    c.fillStyle='#fff';c.fillText(String.fromCharCode(65+i),p+cell/2,16);c.fillText(i+1,14,p+cell/2);
  }
  if(q){
    c.save();c.setLineDash([11,8]);c.strokeStyle=ECHO.colour;c.lineWidth=4;c.beginPath();
    c.moveTo(P.x*k,P.z*k);c.lineTo(q.x*k,q.z*k);c.stroke();c.restore();
  }
  function circle(x,z,r,colour,width){
    c.beginPath();c.arc(x*k,z*k,r,0,Math.PI*2);
    if(width){c.lineWidth=width;c.strokeStyle=colour;c.stroke();}else{c.fillStyle=colour;c.fill();}
  }
  c.font='bold 21px sans-serif';
  for(const p of atlasPoints()){
    circle(p.x,p.z,17,'#08101c');circle(p.x,p.z,16,p.colour,2);
    c.fillStyle=p.colour;c.fillText(p.symbol,p.x*k,p.z*k+1);
  }
  for(const p of NET.players.values())if(!(p.fl&FLAG.DEAD)){circle(p.x,p.z,9,'#08101c');circle(p.x,p.z,6,'#47baff');}
  if(q){circle(q.x,q.z,23,'#061a28',7);circle(q.x,q.z,23,ECHO.colour,4);}
  c.save();c.translate(P.x*k,P.z*k);c.rotate(-yaw);c.beginPath();
  c.moveTo(0,-20);c.lineTo(13,14);c.lineTo(0,8);c.lineTo(-13,14);c.closePath();
  c.strokeStyle='#041422';c.lineWidth=6;c.stroke();c.fillStyle='#fff';c.fill();c.restore();
  if(ATLAS.cursor){const {x,z}=ATLAS.cursor;c.fillStyle='#fff';c.fillRect(x*k-14,z*k-2,28,4);c.fillRect(x*k-2,z*k-14,4,28);}
}
function openAtlas(){
  if(NET.headless||isVs()||!(state==='playing'||currentScreen==='pause'))return;
  ATLAS.fromPause=state==='paused';ATLAS.cursor=null;ATLAS.routeSig='';
  if(!ATLAS.fromPause)pauseGame();
  showScreen('atlas');sfx('ui');
  UI.atlasHint.textContent=isTouchActive()?'Tippe auf die Karte oder auf einen Ort.':'Klick setzt das Ziel. Mit Pfeiltasten und Enter geht es auch. M schliesst die Karte.';
  const legend=[['L','Lager','#c1fa4e'],['A','Automat','#42ecff'],['S','Schrein','#d092ff'],['G','Gewölbe','#ffc453'],['!','Ziel','#fff']];
  if(FRONTIER.finds.size)legend.push(['✦','Fundort','#ffba51'],['↓','Mine','#76e6ff']);
  if(coreOn())legend.push(['R','Reaktor','#4fe3ff']);
  UI.atlasLegend.replaceChildren(...legend.map(([symbol,label,col])=>{
    const item=el('span'),mark=el('b','',symbol);
    mark.style.color=col;item.append(mark,label);return item;
  }));
  UI.atlasLegend.parentNode.scrollTop=0;
  drawAtlas();UI.atlasMap.focus({preventScroll:true});
}
function closeAtlas(){
  if(ATLAS.fromPause)showScreen('pause');else resumeGame();
}
KEYDOWN.KeyM=openAtlas;
on('frame',dt=>{
  if(currentScreen!=='atlas'||NET.mode==='solo')return;
  ATLAS.refresh-=dt;
  if(ATLAS.refresh<=0){drawAtlas();ATLAS.refresh=.2;}
});
window.addEventListener('load',()=>{
  UI.atlasOpen.onclick=openAtlas;
  UI.btnAtlas.onclick=openAtlas;
  UI.atlasBack.onclick=closeAtlas;
  UI.atlasClear.onclick=()=>{atlasClear();drawAtlas();};
  UI.atlasHome.onclick=()=>{atlasPin(EXP.camp.x,EXP.camp.z);drawAtlas();};
  UI.atlasPing.onclick=()=>{
    const q=ATLAS.pin;
    if(!q||!coopOn()||atlasJammed())return;
    request('ping',{k:'p',x:q.x,y:atlasGround(q.x,q.z)+1,z:q.z});
  };
  UI.atlasMap.onclick=e=>{
    if(atlasJammed())return;
    const r=UI.atlasMap.getBoundingClientRect(),x=(e.clientX-r.left)*WX/r.width,z=(e.clientY-r.top)*WZ/r.height;
    let best=null,d=11*WX/r.width;
    for(const p of atlasPoints()){
      const dist=Math.hypot(x-p.x,z-p.z);
      if(dist<d){best=p;d=dist;}
    }
    atlasPin(best?best.x:x,best?best.z:z);drawAtlas();
  };
  UI.atlasMap.onkeydown=e=>{
    if(atlasJammed())return;
    const dirs={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    if(has(dirs,e.code)){
      const [dx,dz]=dirs[e.code],q=ATLAS.cursor||ATLAS.pin||P,s=e.shiftKey?12:2;
      ATLAS.cursor={x:clamp(q.x+dx*s,.5,WX-.5),z:clamp(q.z+dz*s,.5,WZ-.5)};
    }else if(e.code==='Enter'||e.code==='Space'){
      const q=ATLAS.cursor||ATLAS.pin||P;atlasPin(q.x,q.z);
    }else return;
    e.preventDefault();drawAtlas();
  };
});
