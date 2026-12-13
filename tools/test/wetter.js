/* Wetter-Ereignisse (Issue #7): Ansage und Ende, Wirkung der acht Ereignisse, Belohnung, Mehrspieler-Schleife */
window.isPointerLocked=()=>true;
window.addEventListener('load',()=>setTimeout(()=>{
  const o=document.getElementById('__out'),L=[];
  const log=(...a)=>L.push(a.join(' '));
  const step=(n,dt)=>{for(let i=0;i<n;i++){time+=dt||.033;simUpdate(dt||.033);}};
  const T=(name,fn)=>{try{const r=fn();log('OK  '+name+(r!==undefined?' -> '+r:''));}catch(e){log('ERR '+name+': '+e.message+' | '+String(e.stack).split('\n').slice(1,4).join(' < '));}};
  const must=(c,msg)=>{if(!c)throw new Error(msg);};
  const near=(a,b,eps)=>Math.abs(a-b)<=(eps||1e-6);
  const roll0=rollEvent;
  /* Welle w unter Ereignis id laufen lassen, ohne dass sie von selbst endet (ein Gegner bleibt in der Warteschlange) */
  const force=(id,w)=>{enemies=[];projs=[];fires=[];particles=[];G.wave=w||3;G.waveState='combat';G.queue=['walker'];G.spawnT=1e9;G.event=id;wx.id=id;G.eventT=id?1:0;wx.spots=[];};
  const calm=()=>force('',3);
  const dummy=(ty,x,z,v)=>{const e=makeEnemy(ty,x,groundFeet(x|0,z|0),z,false,v||0);e.speed=0;e.dmg=0;e.cd=1e9;e.t2=e.t3=e.t4=1e9;enemies.push(e);return e;};
  const findBiome=b=>{for(let z=20;z<WZ-20;z+=3)for(let x=20;x<WX-20;x+=3)if(biomeMap[x+z*WX]===b&&surfaceFeet(x,z)>SEA+1)return [x,z];return null;};
  const put=(x,z)=>{P.x=x+.5;P.z=z+.5;P.y=surfaceFeet(x,z)+.01;P.vx=P.vy=P.vz=0;refreshTargets();};
  let home=null;

  T('start',()=>{NET.mode='solo';NET.id=1;beginRun(20261209,null,'waves');meshSome(5000,P.x,P.z);loadCb=null;enterPlay();P.hp=1e6;home=[Math.floor(P.x),Math.floor(P.z)];return state+' modus='+G.mode+' event="'+G.event+'" eventT='+G.eventT;});

  T('würfeln: Chance, Biom, Nacht, Boss-Wellen, Modus',()=>{
    const d=findBiome(BIOME.DESERT);put(d[0],d[1]);
    const count=(n,w)=>{const rnd=mulberry32(7),c={};for(let i=0;i<n;i++){const e=rollEvent(w,rnd);c[e]=(c[e]||0)+1;}return c;};
    G.interT=15;G.dayT=.25;
    const day=count(30000,3),nd=30000-(day['']||0);
    must(near(nd/30000,.3,.012),'Anteil Ereignisse '+nd/30000);
    must(!day.blood,'Blutmond am Tag');
    must(near(day.sand/nd,3/9,.02),'Sandsturm in der Wüste '+day.sand/nd);
    for(const id of EVENT_IDS)if(id!=='sand'&&id!=='blood')must(near(day[id]/nd,1/9,.015),id+' '+day[id]/nd);
    G.dayT=.75;
    const night=count(30000,4),nn=30000-(night['']||0);
    must(near(night.blood/nn,3/12,.02)&&near(night.sand/nn,3/12,.02),'Nacht: blood '+night.blood/nn+' sand '+night.sand/nn);
    const never=()=>0;
    must([1,2,5,10,15,20].every(w=>rollEvent(w,never)===''),'Ereignis vor Welle 3 oder in Boss-Welle');
    must(rollEvent(3,never)!==''&&rollEvent(6,never)!=='','kein Ereignis trotz Würfel 0');
    const m=G.mode;G.mode='expedition';const ex=rollEvent(3,never);G.mode=m;
    must(ex==='','Ereignis in Modus ohne Wellen');
    G.dayT=.25;put(home[0],home[1]);
    return 'Tag: '+Math.round(nd/300)+' % Ereignisse, Sandsturm '+Math.round(day.sand/nd*100)+' % · Nacht: Blutmond '+Math.round(night.blood/nn*100)+' %';
  });

  T('ablauf: Ansage 10 s vorher, Banner, Ende mit der Welle',()=>{
    const r=[];
    G.wave=2;G.waveState='combat';G.queue=[];enemies=[];G.dayT=.25;
    rollEvent=()=>'sand';
    step(1);                                                        /* Welle 2 überstanden -> Host würfelt für Welle 3 */
    must(G.waveState==='inter'&&G.event==='sand','nach Wellenende: '+G.waveState+'/'+G.event);
    must(wxPhase()===0&&G.eventT===0,'schon vor der Ansage sichtbar');
    must(/Welle 2/.test(UI.bannerMain.textContent),'Banner: '+UI.bannerMain.textContent);
    r.push('Pause '+G.interT.toFixed(1)+' s');
    while(G.interT>WX_LEAD)step(1);
    step(2);updateHUD(.03);
    must(wxPhase()===1,'Phase '+wxPhase());
    must(UI.bannerMain.textContent==='SANDSTURM'&&/Ein Sandsturm zieht auf/.test(UI.bannerSub.textContent),'Ansage fehlt: '+UI.bannerMain.textContent+' / '+UI.bannerSub.textContent);
    must(/Sandsturm zieht auf/.test(document.getElementById('hEvent').textContent),'HUD: '+document.getElementById('hEvent').textContent);
    r.push('Ansage bei '+G.interT.toFixed(1)+' s: «'+UI.bannerSub.textContent+'»');
    const t0=G.eventT;step(150);
    must(G.waveState==='inter'&&G.eventT>t0+.4&&G.eventT<1,'Himmel schlägt nicht um: '+t0+' -> '+G.eventT);
    must(mod('moveSpeed',10)===10&&!evOn(),'Regeln gelten schon in der Pause');
    r.push('eventT nach 5 s '+G.eventT.toFixed(2));
    while(G.waveState==='inter')step(1);
    must(G.wave===3&&G.eventT>.97,'Wellenbeginn: Welle '+G.wave+' eventT '+G.eventT);
    must(/^Sandsturm · \d+ Gegner im Anmarsch · Dünen-Gegner darunter$/.test(UI.bannerSub.textContent),'Wellen-Banner: '+UI.bannerSub.textContent);
    r.push('Banner «'+UI.bannerMain.textContent+' – '+UI.bannerSub.textContent+'»');
    step(30);updateHUD(.03);hudSlow();
    must(/^Sandsturm · /.test(document.getElementById('hEvent').textContent)&&document.getElementById('hEvent').classList.contains('on'),'HUD im Kampf');
    must(!!evOn(),'Regeln im Kampf nicht aktiv');
    rollEvent=()=>'';
    enemies=[];G.queue=[];step(1);
    must(G.waveState==='inter'&&G.event==='','Ereignis endet nicht mit der Welle: '+G.event);
    must(!evOn()&&mod('enemyAim',[1,2,3],'spit')[0]===1,'Regeln nach Wellenende noch aktiv');
    step(Math.ceil(WX_FADE/.033)+3);hudSlow();
    must(G.eventT===0&&wx.id==='','blendet nicht aus: '+G.eventT+'/'+wx.id);
    must(document.getElementById('hEvent').textContent==='','HUD nach Ende');
    r.push('nach '+WX_FADE+' s ausgeblendet');
    /* zwei Ereignis-Wellen hintereinander: erst aus-, dann einblenden */
    rollEvent=()=>'fog';G.wave=5;G.waveState='combat';G.queue=[];enemies=[];step(1);
    rollEvent=()=>'leaf';while(G.waveState==='inter')step(1);
    step(60);enemies=[];G.queue=[];step(1);
    must(G.event==='leaf'&&wx.id==='fog','Wechsel: '+G.event+'/'+wx.id);
    while(G.interT>WX_LEAD-1)step(1);
    must(wx.id==='leaf'&&G.eventT>0,'zweites Ereignis blendet nicht ein: '+wx.id+' '+G.eventT);
    rollEvent=roll0;
    return r.join(' | ');
  });

  T('sicht, himmel, partikel je Ereignis',()=>{
    const r=[];
    put(home[0],home[1]);calm();G.dayT=.25;step(40);
    const base=computeEnv(),pb=particles.length;
    r.push('normal: Sicht '+Math.round(base.fogFar)+' m, Partikel '+pb);
    for(const id of EVENT_IDS){
      const E=EVENTS[id];
      force(id,3);G.dayT=E.night?.75:.25;step(75);
      const e=computeEnv(),col=e.fog.map(c=>c.toFixed(2)).join('/');
      must(near(e.fogFar,Math.min(E.far,base.fogFar),.01),id+': Sicht '+e.fogFar);
      must(e.fogFar<base.fogFar&&e.fogNear<base.fogNear,id+': Sicht nicht kürzer');
      must(Math.hypot(e.fog[0]-base.fog[0],e.fog[1]-base.fog[1],e.fog[2]-base.fog[2])>.1,id+': Nebelfarbe wie normal '+col);
      must(Math.hypot(e.zen[0]-base.zen[0],e.zen[1]-base.zen[1],e.zen[2]-base.zen[2])>.2,id+': Himmel wie normal');
      must(particles.length>=20&&particles.length>pb+15,id+': Partikel '+particles.length);
      must(mod('ambience',BIOMES[2]).wx===null&&mod('ambience',BIOMES[2]).fog===BIOMES[2].fog,id+': Biom-Partikel laufen weiter');
      render();updateHUD(.03);
      r.push(E.name+': Sicht '+Math.round(e.fogFar)+' m, Nebel '+col+', Partikel '+particles.length);
    }
    force('sand',3);must(near(computeEnv().fogFar,25,.01),'Sandsturm 25 m');
    force('fog',3);must(near(computeEnv().fogFar,18,.01),'Nebel 18 m');
    return r.join(' | ');
  });

  T('ohne Ereignis wie bisher',()=>{
    calm();step(Math.ceil(WX_FADE/.033)+3);
    const m=MODS.env;MODS.env=[];const a=JSON.stringify(computeEnv());MODS.env=m;
    must(a===JSON.stringify(computeEnv()),'env verändert');
    must(BIOMES.every(b=>mod('ambience',b)===b),'ambience verändert');
    const v=[1,2,3];
    must(mod('enemyAim',v,'spit')===v&&mod('fireT',6)===6&&mod('bounce',10)===10&&mod('moveSpeed',5.2)===5.2,'Rechenwerte verändert');
    must(mod('waveBudget',100,G.wave,1)===100&&mod('eliteChance',.1)===.1&&mod('shardGain',10)===10&&mod('waveXp',100,3)===100,'Wellenwerte verändert');
    must(mod('variant',4,P.x,P.z)===4&&mod('waveBanner','x',G.wave)==='x','Variante/Banner verändert');
    const q=['walker','phantom','runner'];must(mod('waveQueue',q,G.wave,1).join()==='walker,phantom,runner','Warteschlange verändert');
    const p=addProj('grenade',P.x,P.y+30,P.z,0,0,0,{auth:true});step(20);
    must(p.x===P.x&&p.z===P.z,'Projektil driftet ohne Ereignis');
    const s={};fire('snap',s);must(!('wx' in s),'Schnappschuss trägt Kennung ohne Ereignis');
    return 'alle Rechenwerte unverändert, Schnappschuss ohne wx';
  });

  T('blutmond: Budget, Elite, Splitter, Nacht bleibt',()=>{
    force('blood',4);G.dayT=.75;
    must(near(mod('waveBudget',100,4,1),135)&&mod('waveBudget',100,5,1)===100,'Budget '+mod('waveBudget',100,4,1));
    must(near(mod('eliteChance',.1),.2)&&near(mod('shardGain',10),20),'Elite/Splitter');
    const d0=G.dayT;step(90);must(near(G.dayT,d0,1e-9),'Nacht läuft weiter: '+G.dayT);
    const sh=PR.shards;addShards(10);const got=PR.shards-sh;
    calm();const d1=G.dayT;step(30);must(G.dayT>d1,'Tageszeit steht ohne Ereignis');
    return 'Budget ×1.35, Elite ×2, 10 Splitter -> '+got;
  });

  T('sandsturm: Streuung, Minikarte, Dünen',()=>{
    force('sand',3);
    let sum=0,max=0;
    for(let i=0;i<400;i++){const v=mod('enemyAim',[12,3,0],i%2?'spit':'bolt'),a=Math.abs(Math.atan2(v[2],v[0]));sum+=a;max=Math.max(max,a);must(near(Math.hypot(v[0],v[2]),12,1e-6),'Tempo');}
    must(sum/400>.05&&max<=EVENTS.sand.aim+1e-9,'Streuung '+sum/400);
    const v=[12,3,0];must(mod('enemyAim',v,'rock')===v&&mod('enemyAim',v,'ember')===v,'andere Projektile streuen');
    must(mod('enemyAim','x','spit')==='x','kaputter Vektor');
    /* echter Abschuss: Spucke weicht vom gezielten Wurf ab */
    const e=dummy('spitter',P.x+9,P.z);let off=0;
    for(let i=0;i<30;i++){const n=projs.length;lobAt(e,{x:P.x,y:P.y,z:P.z},'spit',1.4,15);const p=projs[n];off+=Math.abs(Math.atan2(p.vz,-p.vx));}
    must(off/30>.04,'Wurf streut nicht: '+off/30);
    projs=[];enemies=[];
    const pix=()=>{drawMinimap();const d=mapCtx.getImageData(45,45,60,60).data;let s=0;for(let i=0;i<d.length;i+=4)s+=d[i]*3+d[i+1]*5+d[i+2]*7;return s;};
    const a=pix();calm();const b=pix();force('sand',3);
    must(a!==b,'Minikarte unverändert');
    let n=0;for(let i=0;i<600;i++)if(mod('variant',0,home[0],home[1])===2)n++;
    must(n>300&&n<420,'Dünen-Anteil '+n/600);
    must([1,3,4].every(k=>{const x=mod('variant',k,home[0],home[1]);return x===0||x===2;}),'Variante der Welle bleibt');
    return 'mittlere Abweichung '+(sum/400).toFixed(3)+' rad (höchstens '+EVENTS.sand.aim+'), Wurf '+(off/30).toFixed(3)+' rad, Minikarte Rauschen, Dünen '+Math.round(n/6)+' %';
  });

  T('blizzard: Bremse nur im Freien, Feuer halb so lang, Frost',()=>{
    put(home[0],home[1]);force('blizz',3);
    const x=Math.floor(P.x),z=Math.floor(P.z),hy=Math.floor(P.y+P.hh);
    for(let i=1;i<=WX_ROOF+3;i++)must(!solid(x,hy+i,z),'Testplatz ist nicht frei');
    const open=mod('moveSpeed',10);
    setBlock(x,hy+3,z,B.PLANK);const roof=mod('moveSpeed',10);setBlock(x,hy+3,z,0);
    setBlock(x,hy+WX_ROOF,z,B.PLANK);const roof6=mod('moveSpeed',10);setBlock(x,hy+WX_ROOF,z,0);
    setBlock(x,hy+WX_ROOF+1,z,B.PLANK);const high=mod('moveSpeed',10);setBlock(x,hy+WX_ROOF+1,z,0);
    must(near(open,8.5)&&roof===10&&roof6===10&&near(high,8.5),'frei '+open+' Dach '+roof+' Dach6 '+roof6+' zu hoch '+high);
    /* tatsächliches Lauftempo */
    const run=()=>{let best=0;for(let d=0;d<4;d++){put(home[0],home[1]);yaw=d*Math.PI/2;keys.KeyW=true;for(let i=0;i<25;i++){step(1);best=Math.max(best,Math.hypot(P.vx,P.vz));}keys.KeyW=false;step(10);}return best;};
    const sOn=run();calm();const sOff=run();force('blizz',3);
    must(near(sOn/sOff,.85,.03),'Lauftempo '+sOn+' / '+sOff);
    put(home[0],home[1]);
    fires=[];spawnFire(P.x+6,P.y,P.z,3,6,NET.id,1);const tb=fires[0].max;
    calm();fires=[];spawnFire(P.x+6,P.y,P.z,3,6,NET.id,1);const tn=fires[0].max;fires=[];
    must(tb===3&&tn===6,'Feuer '+tb+' / '+tn);
    force('blizz',3);let n=0;for(let i=0;i<400;i++)if(mod('variant',0,home[0],home[1])===1)n++;
    must(n>190,'Frost-Anteil '+n/400);
    return 'im Freien ×'+open/10+', unter Dach ×'+roof/10+', gemessen '+sOn.toFixed(2)+' statt '+sOff.toFixed(2)+' m/s · Feuer '+tb+' s statt '+tn+' s';
  });

  T('aschregen: Brocken, Feuer, Gegner brennen',()=>{
    put(home[0],home[1]);force('ash',3);P.hp=1e6;
    let ann=0;const f0=FX.wxa;FX.wxa=d=>{ann++;f0(d);};
    let mx=0;for(let i=0;i<300;i++){step(1);mx=Math.max(mx,wx.rocks.length);}
    FX.wxa=f0;
    must(ann>=5&&ann<=16,'Brocken in 10 s: '+ann);
    must(mx>0&&fires.length>0,'keine Brocken/Feuer: '+mx+'/'+fires.length);
    must(fires.every(f=>f.r<=1.6+1e-9),'Feuer zu gross');
    fires=[];wx.spots=[];
    const e=dummy('walker',P.x+12,P.z),g=dummy('walker',P.x-12,P.z,3),hp=e.hp,ghp=g.hp;
    rockHit(e.x,e.y,e.z);rockHit(g.x,g.y,g.z);
    must(e.hp<hp&&e.burnT>0,'Gegner brennt nicht');
    must(g.hp===ghp&&!(g.burnT>0),'Glut-Gegner brennt');
    const h1=e.hp;step(40);
    must(e.dead||e.hp<h1,'Feuer des Brockens schadet dem Gegner nicht');
    let n=0;for(let i=0;i<400;i++)if(mod('variant',0,home[0],home[1])===3)n++;
    must(n>190,'Glut-Anteil');
    /* Brocken trifft den Spieler */
    P.hp=100;P.armor=0;P.burnT=0;rockHit(P.x,P.y,P.z);const php=P.hp,burn=P.burnT;P.hp=1e6;P.burnT=0;
    must(php<100&&burn>0,'Spieler unversehrt: '+php+'/'+burn);
    enemies=[];fires=[];wx.spots=[];
    return ann+' Brocken in 10 s, Gegner '+Math.round(hp)+' -> '+Math.round(h1)+' LP und brennt, Glut-Gegner unversehrt, Spieler '+Math.round(php)+' LP';
  });

  T('gewitter: Takt, Vorwarnung, Radius, Blitzableiter',()=>{
    put(home[0],home[1]);force('storm',3);P.hp=1e6;wx.boltT=1;
    const warns=[],hits=[],w0=FX.wxw,b0=FX.wxb;
    FX.wxw=d=>{warns.push([time,d.x,d.y,d.z]);w0(d);};FX.wxb=d=>{hits.push([time,d.x,d.y,d.z]);b0(d);};
    const stay=n=>{for(let i=0;i<n;i+=10){put(home[0],home[1]);step(10);}};       /* Rückstoss der Einschläge soll den Spieler nicht wegtragen */
    stay(1820);                                                     /* 60 s */
    must(hits.length>=7&&hits.length<=15,'Blitze in 60 s: '+hits.length);
    for(let i=0;i<hits.length;i++){
      const w=warns[i],h=hits[i];
      must(w&&w[1]===h[1]&&w[3]===h[3]&&near(h[0]-w[0],WX_WARN,.04),'Vorwarnung '+i+': '+(w?h[0]-w[0]:'fehlt'));
      if(i)must(warns[i][0]-warns[i-1][0]>=4-.04&&warns[i][0]-warns[i-1][0]<=8+.04,'Abstand '+(warns[i][0]-warns[i-1][0]));
      must(Math.hypot(h[1]-P.x,h[3]-P.z)<15.5,'zu weit weg');
    }
    const free=hits.length,spread=new Set(hits.map(h=>h[1]+','+h[3])).size;
    must(spread>free*.7,'Blitze immer an derselben Stelle');
    /* Schaden im Radius 3 */
    const e=dummy('walker',P.x+20,P.z),far=dummy('walker',P.x+20,P.z+8),hp=e.hp,fhp=far.hp;
    P.hp=100;P.armor=0;strikeBolt(e.x,e.y,e.z,3);
    must(e.hp<hp&&far.hp===fhp&&P.hp===100,'Radius: '+e.hp+'/'+far.hp+'/'+P.hp);
    strikeBolt(P.x+1,P.y,P.z,3);const php=P.hp;P.hp=1e6;
    must(php<100&&php>40,'Spielerschaden '+php);
    enemies=[];
    /* zwei Masten: der höhere zieht den Blitz an */
    const bx=home[0]+3,bz=home[1],lx=home[0]+3,lz=home[1]+2,by=surfaceFeet(bx,bz),ly=surfaceFeet(lx,lz);
    for(let i=0;i<3;i++)setBlock(lx,ly+i,lz,B.METAL);
    const top=Math.max(by+6,ly+5);
    for(let y=by;y<=top;y++)setBlock(bx,y,bz,B.METAL);
    const rod=findRod(home[0],home[1],10);
    must(rod&&rod[0]===bx&&rod[1]===bz,'findRod nimmt nicht den höchsten: '+rod);
    setBlock(bx,top+1,bz,B.PLANK);const cov=findRod(home[0],home[1],10);setBlock(bx,top+1,bz,0);
    must(cov&&cov[0]===lx,'überdachter Mast zieht an');
    /* jede Wahl nachrechnen: höchster Metallblock unter freiem Himmel im Umkreis, bei gleicher Höhe der nähere */
    const fr0=findRod,picks=[];
    findRod=(x,z,R)=>{
      const got=fr0(x,z,R);let best=null,bt=-1,bd=1e9;
      for(let cz=z-R;cz<=z+R;cz++)for(let cx=x-R;cx<=x+R;cx++){
        const d=(cx-x)**2+(cz-z)**2;if(d>R*R)continue;
        const y=surfaceFeet(cx,cz)-1,t=getB(cx,y,cz);
        if((t===B.METAL||t===B.TURRET)&&(y>bt||(y===bt&&d<bd))){best=[cx,cz];bt=y;bd=d;}
      }
      picks.push([got,best]);return got;
    };
    wx.boltT=99;stay(40);                                           /* angesagte Blitze aus der Zeit vor den Masten abwarten */
    hits.length=0;warns.length=0;picks.length=0;wx.boltT=1;stay(1820);findRod=fr0;
    must(picks.length>=7&&picks.every(q=>String(q[0])===String(q[1])),'Wahl des Masts weicht ab: '+picks.map(q=>q[0]+'≠'+q[1]).join(' '));
    const onHigh=hits.filter(h=>h[1]===bx+.5&&h[3]===bz+.5&&h[2]===top+1).length,onLow=hits.filter(h=>h[1]===lx+.5&&h[3]===lz+.5).length;
    must(onHigh>=3&&onHigh>onLow,'Mast: '+onHigh+' hoch, '+onLow+' tief von '+hits.length);
    must(hits.every(h=>(h[1]===bx+.5&&h[3]===bz+.5)||(h[1]===lx+.5&&h[3]===lz+.5)||Math.hypot(h[1]-bx-.5,h[3]-bz-.5)>10),'Einschlag neben dem Mast');   /* im Umkreis 10 trifft es nur Masten */
    must(getB(bx,top,bz)===B.METAL,'Blitz zerstört den Mast');
    /* Geschütz zieht ebenfalls an */
    for(let y=by;y<=top;y++)setBlock(bx,y,bz,0);for(let i=0;i<3;i++)setBlock(lx,ly+i,lz,0);
    setBlock(bx,by,bz,B.TURRET);const tr=findRod(home[0],home[1],10);setBlock(bx,by,bz,0);
    must(tr&&tr[0]===bx,'Geschütz zieht nicht an');
    must(findRod(home[0],home[1],10)===null,'Mast nicht abgeräumt');
    FX.wxw=w0;FX.wxb=b0;
    return free+' Blitze in 60 s (Abstand 4–8 s, je '+WX_WARN+' s vorher angesagt, '+spread+' Stellen) · mit Mast '+onHigh+' von '+hits.length+' am höheren Mast, '+onLow+' am tieferen · Spieler im Radius '+Math.round(php)+' LP';
  });

  T('nebel: Phantome, Gift',()=>{
    force('fog',8);
    const mk=n=>{const q=[];for(let i=0;i<30;i++)q.push(i<n?'phantom':(i%2?'walker':'runner'));return q;};
    const cnt=q=>q.filter(t=>t==='phantom').length;
    const a=mod('waveQueue',mk(2),8,1),b=mod('waveQueue',mk(0),8,1),c=mod('waveQueue',mk(5),8,1);
    must(cnt(a)===6&&a.length===30&&cnt(b)===3&&cnt(c)===15,'Phantome '+cnt(a)+'/'+cnt(b)+'/'+cnt(c));
    G.wave=4;must(cnt(mod('waveQueue',mk(0),4,1))===0,'Phantome vor Welle '+ENEMY.phantom.from);
    G.wave=8;must(cnt(mod('waveQueue',mk(2),9,1))===2,'andere Welle verändert');
    let on=0,off=0;
    for(let i=0;i<40;i++)on+=cnt(buildWaveQueue(8,1));
    calm();G.wave=8;for(let i=0;i<40;i++)off+=cnt(buildWaveQueue(8,1));
    must(on>off*2.2,'Wellen: '+on+' / '+off);
    force('fog',8);let n=0;for(let i=0;i<400;i++)if(mod('variant',0,home[0],home[1])===4)n++;
    must(n>190,'Gift-Anteil');
    return '2 -> '+cnt(a)+', 0 -> '+cnt(b)+', 5 -> '+cnt(c)+' Phantome · 40 Wellen: '+on+' statt '+off;
  });

  T('sporenregen: Heilung, Pilzhut',()=>{
    put(home[0],home[1]);force('spore',3);
    const e=dummy('walker',P.x+14,P.z);e.hp=e.maxHp*.5;
    step(100);                                                      /* 3,3 s */
    const got=(e.hp/e.maxHp-.5)/(100*.033);
    must(near(got,.02,.0005),'Heilung pro Sekunde '+got);
    e.hp=e.maxHp;step(5);must(e.hp===e.maxHp,'heilt über das Maximum');
    calm();const f=dummy('walker',P.x+14,P.z);f.hp=f.maxHp*.5;step(30);must(near(f.hp,f.maxHp*.5),'heilt ohne Ereignis');
    force('spore',3);
    must(near(mod('bounce',10),13.5),'Pilzhut '+mod('bounce',10));
    let cap=null;
    for(let i=0;i<blocks.length&&!cap;i+=7)if(blocks[i]===B.CAP){const p=idxToXYZ(i);let ok=true;for(let k=1;k<=7;k++)if(getB(p[0],p[1]+k,p[2]))ok=false;if(ok)cap=p;}
    let r='';
    if(cap){
      const jump=()=>{resetPlayer(cap[0]+.5,cap[1]+5,cap[2]+.5);P.hp=1e6;let top=0,up=false;for(let i=0;i<120;i++){step(1);if(P.vy>0)up=true;if(up)top=Math.max(top,P.y);}return top-(cap[1]+1);};
      const hOn=jump();calm();const hOff=jump();
      must(hOn>hOff*1.5,'Sprunghöhe '+hOn+' / '+hOff);
      r=' · vom Pilzhut '+hOn.toFixed(1)+' m statt '+hOff.toFixed(1)+' m';
    }
    put(home[0],home[1]);enemies=[];
    return 'Gegner heilen '+(got*100).toFixed(2)+' % pro Sekunde, Absprung ×1.35'+r;
  });

  T('laubsturm: Abdrift, Rückenwind',()=>{
    put(home[0],home[1]);force('leaf',3);
    const w=windDir().slice();
    must(near(Math.hypot(w[0],w[1]),1),'Windrichtung');
    const drop=(k,team)=>{const p=addProj(k,P.x,P.y+40,P.z,0,0,0,{auth:false,team:team||'p'});step(30);const d=[(p.x-P.x),(p.z-P.z)];projs=[];return d;};
    const g=drop('grenade'),ro=drop('rocket'),mo=drop('molotov'),fr=drop('frost'),sp=drop('spit','e'),pl=drop('plasma');
    const along=d=>d[0]*w[0]+d[1]*w[1],side=d=>Math.abs(d[0]*w[1]-d[1]*w[0]);
    must(near(along(g),.5*7*.99*.99,.25)&&side(g)<1e-6,'Granate '+along(g)+'/'+side(g));
    must(near(along(ro)/along(g),1.3,.01)&&along(mo)>3&&along(fr)>3,'Rakete/Molotow/Frost');
    must(sp[0]===0&&sp[1]===0&&pl[0]===0&&pl[1]===0,'Spucke oder Plasma driftet');
    P.vx=w[0]*5;P.vz=w[1]*5;const tail=mod('moveSpeed',10);
    P.vx=-w[0]*5;P.vz=-w[1]*5;const head=mod('moveSpeed',10);
    P.vx=-w[1]*5;P.vz=w[0]*5;const cross=mod('moveSpeed',10);
    P.vx=P.vz=0;const still=mod('moveSpeed',10);
    must(near(tail,12)&&head===10&&near(cross,10)&&still===10,'Wind '+tail+'/'+head+'/'+cross+'/'+still);
    G.wave=4;const w2=windDir().slice();G.wave=3;
    must(w2[0]!==w[0],'Wind jeder Welle gleich');
    /* geworfene Granate landet abgetrieben */
    const land=()=>{put(home[0],home[1]);yaw=Math.atan2(w[1],-w[0]);pitch=.5;inv.throw.frag=3;inv.thr='frag';W.grenCd=0;throwStart();step(2);throwRelease();const p=projs[projs.length-1];step(45);const d=[p.x-P.x,p.z-P.z];projs=[];return d;};
    const lOn=land();calm();const lOff=land();
    must(along(lOn)-along(lOff)>2,'Wurf driftet nicht: '+along(lOn)+' / '+along(lOff));
    return 'Granate nach 1 s '+along(g).toFixed(2)+' m abgetrieben, Rakete ×1.3 · Rückenwind ×'+tail/10+', Gegenwind ×'+head/10+' · Wurf landet '+(along(lOn)-along(lOff)).toFixed(1)+' m weiter in Windrichtung';
  });

  T('belohnung nur bei Ereignis-Wellen',()=>{
    const r=[];
    const run=id=>{
      put(home[0],home[1]);calm();loot=[];projs=[];
      G.wave=5;G.waveState='combat';G.queue=[];enemies=[];G.waveHit=true;
      rollEvent=()=>id;step(1);                                      /* Welle 5 überstanden, Ereignis für Welle 6 */
      while(G.waveState==='inter')step(1);
      must(G.event===id&&G.wave===6,'Welle 6: '+G.event);
      projs=[];loot=[];enemies=[];G.queue=[];G.waveHit=true;
      const xp=[],g0=gainXp,items=[],s0=spawnLoot;
      gainXp=n=>{xp.push(n);g0(n);};spawnLoot=(it,x,y,z)=>{items.push(it.length);s0(it,x,y,z);};
      rollEvent=()=>'';step(1);
      gainXp=g0;
      for(let i=0;i<450&&projs.some(p=>p.kind==='supply');i++)step(1);
      step(3);spawnLoot=s0;
      return {xp:xp[0],items};
    };
    const a=run('spore'),b=run('');
    must(near(a.xp,(20+6*8)*1.5)&&near(b.xp,20+6*8),'Erfahrung '+a.xp+' / '+b.xp);
    must(a.items.join()==='5,1'&&b.items.join()==='5','Kiste '+a.items+' / '+b.items);
    rollEvent=roll0;
    return 'Ereignis-Welle: '+a.xp+' Erfahrung, Kiste '+a.items.reduce((s,n)=>s+n,0)+' Gegenstände · normale Welle: '+b.xp+' Erfahrung, Kiste '+b.items[0];
  });

  T('laden würfelt neu, Reset räumt auf',()=>{
    force('storm',3);wx.warns.push({x:1,y:1,z:1,r:3,t:1});
    const d=JSON.parse(JSON.stringify(snapshotGame()));
    must(!JSON.stringify(d).includes('storm'),'Ereignis im Spielstand');
    rollEvent=(w,rnd)=>{rollEvent.w=w;return 'fog';};
    newRun(d.seed);
    must(G.event===''&&G.eventT===0&&wx.id===''&&!wx.warns.length,'Reset: '+G.event+'/'+G.eventT+'/'+wx.id);
    restoreGame(d);G.interT=10;fire('start',true);
    const w=rollEvent.w;rollEvent=roll0;
    must(G.event==='fog'&&w===G.wave+1,'nach Laden: '+G.event+' für Welle '+w);
    fire('start',false);
    P.hp=1e6;meshSome(5000,P.x,P.z);home=[Math.floor(P.x),Math.floor(P.z)];
    return 'Spielstand ohne Ereignis, nach dem Laden für Welle '+w+' neu gewürfelt';
  });

  /* ---------- Mehrspieler: Host aufzeichnen, als Gast einspielen ---------- */
  let out=[];const fake={readyState:1,send:s=>out.push(JSON.parse(s)),close(){}};
  let hostMsgs=[];
  /* Der Blitz trifft nicht zwingend beide Spieler. Nur wer unversehrt bleibt,
     erhält vor dem gemeinsamen Wetterfaktor zusätzlich 15 EP. */
  function recordWaveXp(){
    const original=gainXp,awards=[];
    gainXp=n=>{awards.push({n,hit:G.waveHit});original(n);};
    return player=>{
      gainXp=original;
      must(awards.length===2,player+' · Anzahl Wellenbelohnungen '+awards.length);
      for(const [i,{n,hit}] of awards.entries()){
        const wave=2+i,expected=(20+8*wave+(hit?0:15))*(wave===3?1.5:1);
        must(near(n,expected),player+' · Welle '+wave+' · Erfahrung '+n+' statt '+expected+' · getroffen '+hit);
      }
      return awards.map(a=>a.n).join('/');
    };
  }
  T('host: Kennung im Schnappschuss, Blitze als Ereignisse',()=>{
    calm();G.event='';wx.id='';G.eventT=0;
    NET.mode='host';NET.id=1;NET.ws=fake;
    onNetMessage({t:'join',from:2,name:'Gast'});
    onNetMessage({t:'p',from:2,d:[P.x+3,P.y,P.z+2,.5,0,'rifle',0,80,120,3,4]});
    G.wave=2;G.waveState='combat';G.queue=[];enemies=[];G.dayT=.25;
    rollEvent=()=>'storm';
    const checkXp=recordWaveXp();
    step(1);
    while(G.waveState==='inter')step(1);
    G.spawnT=1e9;step(600);                                         /* 20 s Gewitter */
    rollEvent=()=>'';enemies=[];G.queue=[];step(1);step(200);
    rollEvent=roll0;
    const hostXp=checkXp('Host');
    const snaps=out.filter(m=>m.t==='s'),withEv=snaps.filter(m=>m.g[6].wx==='storm').length,fx=k=>out.filter(m=>m.t==='e'&&m.k==='fx'&&m.d.k===k).length;
    must(withEv>200&&snaps[snaps.length-1].g[6].wx===undefined,'Schnappschüsse mit Kennung: '+withEv);
    must(fx('wxw')>=2&&fx('wxw')===fx('wxb'),'Blitze: '+fx('wxw')+'/'+fx('wxb'));
    must(out.some(m=>m.t==='e'&&m.k==='banner'&&/^Gewitter · /.test(m.d.b)),'Wellen-Banner ohne Ereignis');
    must(JSON.stringify(snaps.find(m=>m.g[6].wx).g[6]).length<=14,'Schnappschuss zu lang');
    return snaps.length+' Schnappschüsse, '+withEv+' mit wx=storm, '+fx('wxw')+' Vorwarnungen, '+fx('wxb')+' Einschläge, Erfahrung '+hostXp;
  });
  T('gast: sieht dasselbe Ereignis',()=>{
    hostMsgs=out.filter(m=>!m.to||m.to===2);out=[];
    const seed=worldSeed;
    NET.players.clear();NET.names.clear();NET.mode='client';NET.id=2;NET.ready=false;enemies=[];loot=[];
    onNetMessage(hostMsgs.find(m=>m.t==='init'));meshSome(5000,P.x,P.z);
    if(loadCb){const cb=loadCb;loadCb=null;cb();}
    must(NET.ready&&worldSeed===seed&&G.event===''&&wx.id==='','Beitritt: '+NET.ready+'/'+G.event);
    P.hp=1e6;
    const checkXp=recordWaveXp();
    let n=0,same=0,ann='',maxT=0,warn=0,bolt=0,flash=0,seenPre=false,seenOn=false,slow=0,banner='';
    for(const m of hostMsgs){
      if(m.t==='init')continue;
      onNetMessage(m);
      if(m.t==='s'){n++;if(G.event===(m.g[6].wx||''))same++;step(2,.0417);}
      if(wxPhase()===1&&!seenPre){seenPre=true;ann=UI.bannerMain.textContent+' – '+UI.bannerSub.textContent;}
      if(wxPhase()===2&&!seenOn&&G.eventT>.9){seenOn=true;banner=UI.bannerSub.textContent;render();updateHUD(.03);hudSlow();}
      maxT=Math.max(maxT,G.eventT);warn=Math.max(warn,wx.warns.length);bolt=Math.max(bolt,wx.bolts.length);flash=Math.max(flash,wx.flash);
    }
    const xp=checkXp('Gast');
    must(same===n,'Kennung weicht ab: '+same+'/'+n);
    must(/GEWITTER – Ein Gewitter zieht auf/.test(ann),'Ansage beim Gast: '+ann);
    must(maxT>.99&&warn>0&&bolt>0&&flash>0,'Wetter beim Gast: '+maxT+'/'+warn+'/'+bolt+'/'+flash);
    must(G.event===''&&!evOn(),'Ende beim Gast');
    step(150);must(G.eventT===0,'blendet beim Gast nicht aus');
    return n+' Schnappschüsse, Kennung immer gleich · Ansage «'+ann+'» · Wellen-Banner «'+banner+'» · Erfahrung '+xp;
  });
  T('gast: Regeln aus der Kennung, kaputte Nutzdaten',()=>{
    const snap=wxv=>applyGameSnap([3,1,4,0,.25,0,wxv]);
    snap({wx:'blizz'});must(G.event==='blizz'&&G.waveState==='combat','Kennung '+G.event);
    put(Math.floor(P.x),Math.floor(P.z));
    must(near(mod('moveSpeed',10),roofed(P.x,P.y+P.hh,P.z)?10:8.5),'Blizzard beim Gast');
    snap({wx:'leaf'});const p=addProj('grenade',P.x,P.y+40,P.z,0,0,0,{auth:true});step(10);must(p.x!==P.x||p.z!==P.z,'Laubsturm beim Gast');projs=[];
    const r=[];
    for(const bad of [{wx:123},{wx:'__proto__'},{wx:'constructor'},{wx:'toString'},{wx:['sand']},{wx:{}},{wx:null},{wx:'SAND'},{}]){
      G.event='sand';
      try{snap(bad);}catch(e){r.push('WURF '+JSON.stringify(bad)+': '+e.message);}
      if(G.event!=='')r.push('Kennung bleibt bei '+JSON.stringify(bad)+': '+G.event);
    }
    G.event='sand';applyGameSnap([3,1,4,0,.25,0,'quatsch']);applyGameSnap([3,1,4,0,.25,0,null]);applyGameSnap('x');
    for(const d of [null,{},{k:'wxw'},{k:'wxb',x:'a',y:1,z:1},{k:'wxa',x:1e999,y:1,z:1},{k:'wxw',x:1,y:2},{k:'wxw',x:1,y:2,z:3,r:'riesig'},{k:'wxb',x:null,y:null,z:null},{k:'wxa',x:[1],y:{},z:1}]){
      try{onNetMessage({t:'e',k:'fx',d});}catch(e){r.push('WURF fx '+JSON.stringify(d)+': '+e.message);}
    }
    for(let i=0;i<200;i++)for(const k of ['wxw','wxb','wxa'])onNetMessage({t:'e',k:'fx',d:{k,x:P.x,y:P.y,z:P.z+5}});
    must(wx.warns.length<=16&&wx.bolts.length<=16&&wx.rocks.length<=40,'Listen wachsen unbegrenzt');
    must(wx.warns.every(w=>w.r>=1&&w.r<=6),'Radius ungeprüft');
    step(60);render();updateHUD(.03);
    must(!r.length,r.join(' ; '));
    return 'keine Ausnahme, unbekannte Kennung = kein Ereignis, Effektlisten begrenzt ('+16+'/'+16+'/'+40+')';
  });
  o.textContent=L.join('\n')+'\nJS-FEHLER:\n'+__err.join('\n');
},800));
