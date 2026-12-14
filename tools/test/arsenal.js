/* Prüflauf zu Issue #8: Flammenwerfer, Armbrust, Tesla-Kanone, Kettensäge.
   Teil 1 Einzelspieler (Abnahmepunkte), Teil 2 Mehrspieler als Schleife wie netz.js (Host aufzeichnen, als Gast einspielen).
   Jede Prüfung wirft bei einer Abweichung, die Zeile beginnt dann mit ERR. */
window.isPointerLocked=()=>true;
window.addEventListener('load',()=>setTimeout(()=>{
  const o=document.getElementById('__out'),L=[];
  const log=(...a)=>L.push(a.join(' '));
  const step=(n,dt)=>{for(let i=0;i<n;i++){time+=dt||.033;simUpdate(dt||.033);}};
  const T=(name,fn)=>{try{const r=fn();log('OK  '+name+(r!==undefined?' -> '+r:''));}catch(e){log('ERR '+name+': '+e.message+' | '+String(e.stack).split('\n').slice(1,4).join(' < '));}};
  const ok=(c,msg)=>{if(!c)throw new Error(msg);};
  const NEW=['flame','xbow','tesla','saw'],OLD=['pick','pistol','rifle','shotgun','sniper','rocket','plasma'];
  /* Wünsche mitschreiben und Haken zählen */
  let reqs=[],hookN=0,modN=0,modK=1;
  const req0=request;request=function(k,d){reqs.push([k,d]);return req0(k,d);};
  on('hit',()=>{hookN++;});addMod('hitDmg',v=>{modN++;return v*modK;});
  const hits=id=>reqs.filter(r=>r[0]==='hit'&&(id===undefined||r[1].id===id)).map(r=>r[1].d);
  const sum=a=>a.reduce((s,v)=>s+v,0);
  /* Arena: ebene Steinplatte hoch über dem Gelände, Blick nach -z */
  const CX=60,CZ=60,FY=56;
  function arena(){
    for(let x=CX-24;x<=CX+24;x++)for(let z=CZ-24;z<=CZ+24;z++){blocks[bIdx(x,FY,z)]=B.STONE;for(let y=FY+1;y<WY;y++)blocks[bIdx(x,y,z)]=B.AIR;}
  }
  function home(pt){
    for(let x=CX-8;x<=CX+24;x++)for(let z=CZ-14;z<=CZ+6;z++)for(let y=FY;y<=FY+6;y++)blocks[bIdx(x,y,z)]=y===FY?B.STONE:B.AIR;   /* Reste früherer Prüfungen, Krater vom Fass */
    enemies=[];projs=[];loot=[];fires=[];particles=[];reqs=[];firing=false;fireEdge=false;aiming=false;
    P.x=CX+.5;P.z=CZ+.5;P.y=FY+1;P.vx=P.vy=P.vz=0;P.hp=1e6;yaw=0;pitch=pt||0;kick=0;kickYaw=0;G.interT=1e9;G.waveState='inter';W.reloading=false;W.cd=0;
    step(2);
  }
  function foe(ty,dx,dz,v){
    const e=makeEnemy(ty,P.x+dx,FY+1,P.z+dz,false,v||0),D=ENEMY[ty];
    Object.assign(e,{sz:1,hw:D.hw,hh:D.hh,hp:1e5,maxHp:1000,speed:0,dmg:0,cd:99,t2:99,t3:99,t4:99,yaw:Math.atan2(-dx,-dz)});
    enemies.push(e);return e;
  }
  const hold=n=>{firing=true;fireEdge=true;step(n);firing=false;};
  const take=(id,rar,affix,lvl)=>{inv.weapons[id]=newWeapon(id,rar||0,affix||null,lvl||0);return inv.weapons[id];};
  const use=id=>{switchWeapon(id);step(10);ok(inv.cur===id,'Wechsel auf '+id+' ging nicht');return inv.weapons[id];};
  const key=code=>onKeyDown({code,target:null,repeat:false,preventDefault(){}});
  const hash=s=>{let h=5381;for(let i=0;i<s.length;i++)h=(h*33^s.charCodeAt(i))>>>0;return h;};

  T('start',()=>{startSolo();meshSome(3000,P.x,P.z);loadCb=null;enterPlay();arena();home();return state+' modus='+G.mode;});
  T('tabellen',()=>{
    for(const id of NEW){ok(has(WEAPONS,id),'fehlt in WEAPONS: '+id);ok(WEAPON_ORDER.includes(id),'fehlt in WEAPON_ORDER: '+id);ok(LOOT_WEAPONS.some(w=>w[0]===id),'fehlt in LOOT_WEAPONS: '+id);}
    ok(WEAPONS.flame.kind==='flame'&&WEAPONS.tesla.kind==='chain'&&WEAPONS.saw.kind==='saw'&&WEAPONS.xbow.kind==='proj'&&WEAPONS.xbow.proj==='xbolt','Waffenarten');
    ok(has(PROJ,'xbolt')&&PROJ.xbolt.grav>0&&!PROJ.xbolt.r&&PLAYER_PROJ.includes('xbolt'),'Projektil xbolt');
    for(const s of ['flame','saw','xbow','tcharge','tzap'])ok(typeof SFX[s]==='function','Ton fehlt: '+s);
    for(const k of ['flame','chain','saw'])ok(typeof FIRE_KIND[k]==='function','Feuerart fehlt: '+k);
    ok(WEAPON_ORDER.length===11+DISCOVERY_IDS.length&&WEAPON_ORDER[7]==='flame'&&WEAPON_ORDER[8]==='xbow'&&WEAPON_ORDER[9]==='tesla','Plätze 8, 9, 0');
    return 'order='+WEAPON_ORDER.join(',');
  });
  T('sieben alte Waffen: Tabellen unverändert',()=>{
    const sig=JSON.stringify([OLD.map(id=>WEAPONS[id]),WEAPON_ORDER.slice(0,7),LOOT_WEAPONS.slice(0,6),['rocket','plasma','grenade','molotov','frost','spit','bolt','ember','rock','supply'].map(k=>PROJ[k]),PLAYER_PROJ.slice(0,5)]);
    const h=hash(sig);
    ok(h===4217502597,'Tabellen der bestehenden Waffen weichen ab: Prüfsumme '+h+' (Stand vor Issue #8: 4217502597)');
    return 'prüfsumme '+h+' ('+sig.length+' Zeichen)';
  });
  T('sieben alte Waffen: Schaden und Tasten unverändert',()=>{
    const r=[];
    for(const [id,dz,want] of [['pick',-2.5,40],['pistol',-6,25],['rifle',-6,21],['sniper',-6,140]]){
      home(-.12);const e=foe('walker',0,dz);take(id);use(id);reqs=[];hold(2);step(3);
      const d=hits(e.id);ok(d.length>=1&&d[0]===want,id+': Treffer '+d+' statt '+want);r.push(id+'='+d[0]);
    }
    home();for(const id of OLD)take(id);
    OLD.forEach((id,i)=>{key('Digit'+(i+1));ok(inv.cur===id,'Taste '+(i+1)+' wählt '+inv.cur+' statt '+id);step(10);});
    key('Digit1');ok(inv.cur==='pick','1 ohne Säge');step(10);key('Digit1');ok(inv.cur==='pick','1 zweimal ohne Säge bleibt Hacke');
    for(const c of ['Digit8','Digit9','Digit0']){key(c);ok(inv.cur==='pick',c+' ohne die Waffe darf nichts wählen');}
    return r.join(' ')+' tasten 1–7 ok';
  });
  T('Sprengsatz an der Schrotflinte · ein Impuls und sichere Landung',()=>{
    home(-1.55);
    const w=take('shotgun',3,'boom');
    use('shotgun');P.hp=100;P.armor=0;reqs=[];
    fireWeapon(w,WEAPONS.shotgun);
    ok(reqs.filter(([k])=>k==='boom').length===1,'Mehrfacher Sprengsatz');
    ok(reqs.find(([k])=>k==='shot')[1].l.length===6*WEAPONS.shotgun.pellets,'Unvollständige Salve');
    ok(P.vy>0&&P.vy<22&&P.hp>90,'Rückstoss '+P.vy+' bei '+P.hp+' HP');
    const hp=P.hp;step(150,1/60);
    ok(P.grounded&&!P.dead&&P.hp>=hp,'Fallschaden auf ebenem Boden');
    onBoom({x:P.x,y:P.y+.899,z:P.z,by:NET.id,k:'plasma',dmg:22,r:1.9});
    ok(P.vy>0&&P.vy<=20,'Impuls im Zentrum '+P.vy);
    home();
  });
  T('finden: Beute ab Welle 4, 6, 9',()=>{
    const r=[],want={3:'',4:'xbow',5:'xbow',6:'flame,saw,xbow',8:'flame,saw,xbow',9:'flame,saw,tesla,xbow'};
    for(const w of [3,4,5,6,8,9]){
      G.wave=w;step(1);
      const seen={};let n=0;
      for(let i=0;i<4000;i++){const id=rollWeapon(i%2?'shop':'crate',.3).w.id;if(NEW.includes(id)){seen[id]=1;n++;}}
      const got=Object.keys(seen).sort().join(',');
      ok(got===want[w],'Welle '+w+': '+got+' statt '+want[w]);r.push(w+':['+got+'] '+(n/40).toFixed(1)+'%');
    }
    G.wave=0;step(1);
    const mx=Math.max(...LOOT_WEAPONS.filter(w=>NEW.includes(w[0])).map(w=>w[3])),mn=Math.min(...LOOT_WEAPONS.slice(0,6).map(w=>w[1]));
    ok(mx<mn,'neue Waffen müssen seltener sein als die bestehenden');
    return r.join(' ');
  });
  T('ausrüsten, verbessern, ablegen, aufheben, zerlegen',()=>{
    home();const r=[];
    for(const id of NEW){
      delete inv.weapons[id];
      applyLoot({k:'weapon',w:{id,rar:1,affix:null,lvl:0}});ok(has(inv.weapons,id),id+' nicht bekommen');
      ok(equipWeapon(id)&&inv.cur===id,id+' nicht ausgerüstet');step(10);
      PR.shards=1000;ok(upgradeWeapon(id)&&inv.weapons[id].lvl===1,id+' nicht verbessert');
      const dmg=wstat(inv.weapons[id]).dmg;ok(Math.abs(dmg-WEAPONS[id].dmg*RARITY[1].mul*1.1)<.01,id+': Schaden nach Stufe 1 ist '+dmg);
      ok(dropWeapon(id)&&!has(inv.weapons,id),id+' nicht abgelegt');
      const l=loot.find(q=>q.k==='weapon'&&q.w.id===id);ok(l&&l.w.lvl===1&&l.w.rar===1,id+' liegt nicht als Beute da');
      onLootDel({id:l.id,by:NET.id});ok(has(inv.weapons,id)&&inv.weapons[id].lvl===1,id+' nicht wieder aufgehoben');
      const sh=PR.shards;ok(scrapWeapon(id)&&!has(inv.weapons,id)&&PR.shards>sh,id+' nicht zerlegt');
      r.push(id+' ok');
    }
    for(const id of NEW)take(id,2,'mag',5);
    openInventory('weapons');const txt=document.querySelector('#inv').textContent;closeInventory();
    for(const id of NEW)ok(txt.includes(WEAPONS[id].name),'Inventar zeigt '+id+' nicht');
    const kb=[...document.querySelectorAll('#inv .inv-wcard')].map(c=>c.querySelector('kbd').textContent).join('');
    ok(kb==='12345678901'+'✦'.repeat(DISCOVERY_IDS.length),'Tasten auf den Inventarkarten: '+kb);
    const d=JSON.parse(JSON.stringify(snapshotGame()));ok(validSave(d),'Spielstand ungültig');
    return r.join(' ')+' inventar-tasten='+kb+' spielstand-waffen='+d.inv.weapons.length;
  });
  T('tasten 8, 9, 0 und 1 doppelt',()=>{
    home();for(const id of WEAPON_ORDER)take(id);
    const seq=[['Digit8','flame'],['Digit9','xbow'],['Digit0','tesla'],['Digit1','pick'],['Digit1','saw'],['Digit1','pick'],['Digit1','saw'],['Digit3','rifle'],['Digit1','pick']],r=[];
    for(const [c,want] of seq){key(c);ok(inv.cur===want,c+' wählt '+inv.cur+' statt '+want);r.push(c.slice(5)+'→'+inv.cur);step(10);}
    build.on=true;build.mat=3;key('Digit0');ok(build.mat===3,'0 im Baumodus');key('Digit9');ok(build.mat===3,'9 im Baumodus');key('Digit2');ok(build.mat===1,'2 im Baumodus');build.on=false;
    cycleWeapon(-1);ok(inv.cur==='prism','Letzter Fund');
    for(const id of DISCOVERY_IDS)delete inv.weapons[id];inv.cur='pick';
    cycleWeapon(-1);ok(inv.cur==='saw','Mausrad zurück von der Hacke: '+inv.cur);step(10);
    clearKeys();
    return r.join(' ');
  });
  T('flammenwerfer: Kegel, Brand, Glut-Gegner, Sicht',()=>{
    home();const w=take('flame');use('flame');
    const a=foe('walker',.5,-4),g=foe('walker',-.5,-4,3),far=foe('walker',0,-9.5),side=foe('walker',4,-3);
    hookN=modN=0;reqs=[];const m0=w.mag;
    hold(30);
    const da=hits(a.id);
    ok(da.length>=9&&da.length<=11,'Treffer in 1 s: '+da.length);ok(da.every(v=>v===9),'Schaden je Treffer: '+da);
    ok(a.burnT>0&&a.burnBy===NET.id,'Gegner brennt nicht');
    ok(!hits(g.id).length&&g.burnT===0&&g.hp===1e5,'Glut-Gegner: Treffer '+hits(g.id).length+' burn '+g.burnT+' hp '+g.hp);
    ok(!hits(far.id).length&&!hits(side.id).length,'Gegner ausserhalb des Kegels getroffen');
    ok(hookN===da.length&&modN===da.length,'Haken hit '+hookN+' / hitDmg '+modN+' bei '+da.length+' Treffern');
    ok(m0-w.mag>=9&&m0-w.mag<=11,'Brennstoff in 1 s: '+(m0-w.mag));
    ok(reqs.some(r=>r[0]==='ign'),'kein Wunsch ign');ok(playerFlags()&FLAG.FIRE,'Bit FIRE fehlt');
    const fl=particles.filter(p=>p.em).length;ok(fl>20,'kein Flammenstrahl ('+fl+' Partikel)');
    step(40);const burnDmg=1e5-a.hp-sum(da);ok(burnDmg>0,'kein Brandschaden nach dem Strahl');ok(g.hp===1e5,'Glut-Gegner nimmt Brandschaden');
    ok(!(playerFlags()&FLAG.FIRE),'Bit FIRE bleibt hängen');
    modK=2;reqs=[];hold(8);modK=1;ok(hits(a.id).every(v=>v===18),'hitDmg wirkt nicht: '+hits(a.id));
    /* hinter einer Mauer */
    home();for(let x=-1;x<=1;x++)for(let y=1;y<=3;y++)blocks[bIdx(CX+x,FY+y,CZ-3)]=B.STONE;
    const b=foe('walker',0,-5);use('flame');reqs=[];hold(15);
    ok(!hits(b.id).length&&b.burnT===0,'Flamme geht durch die Mauer');
    for(let x=-1;x<=1;x++)for(let y=1;y<=3;y++)blocks[bIdx(CX+x,FY+y,CZ-3)]=B.AIR;
    return 'treffer='+da.length+'×9 brand='+Math.round(burnDmg)+' glut=0 brennstoff=-'+(m0-w.mag)+' partikel='+fl;
  });
  T('flammenwerfer: Holz und Fass',()=>{
    home();use('flame');
    const y=Math.floor(P.y+P.eye);
    blocks[bIdx(CX,y,CZ-3)]=B.LOG;blocks[bIdx(CX,y+1,CZ-3)]=B.LEAF;blocks[bIdx(CX,y-1,CZ-3)]=B.LOG;
    hold(8);
    ok(getB(CX,y,CZ-3)===B.AIR,'Stamm brennt nicht weg');ok(fires.length===1,'kein Feuer am Holz: '+fires.length);
    hold(45);step(60);
    ok(fires.length<=3,'zu viele Bodenfeuer: '+fires.length);
    blocks[bIdx(CX,y,CZ-3)]=B.STONE;hold(15);ok(getB(CX,y,CZ-3)===B.STONE,'Fels brennt');
    blocks[bIdx(CX,y,CZ-3)]=B.AIR;blocks[bIdx(CX,y,CZ-6)]=B.BARREL;reqs=[];hold(12);
    ok(getB(CX,y,CZ-6)===B.AIR&&reqs.some(r=>r[0]==='barrel'),'Fass geht nicht hoch');
    for(let d=-1;d<=1;d++)blocks[bIdx(CX,y+d,CZ-3)]=B.AIR;
    return 'stamm weg, feuer gelegt, fass explodiert';
  });
  T('armbrust: Bolzen am Boden einsammeln',()=>{
    home(-.45);const w=take('xbow');use('xbow');const n0=w.mag+w.res;
    ok(!playerFlags()||!(playerFlags()&FLAG.FIRE),'FIRE ohne Dauerfeuer');
    firing=true;fireEdge=true;step(1);firing=false;ok(projs.some(p=>p.kind==='xbolt'),'kein Bolzen in der Luft');ok(w.mag===0,'Bolzen nicht verschossen');
    step(45);
    const l=loot.find(q=>q.k==='ammo'&&q.b==='bolt');ok(l,'kein Bolzen am Boden');ok(!projs.length,'Bolzen fliegt noch');
    ok(Math.abs(l.z-(P.z-3.2))<1.2&&l.y>=FY+1,'Bolzen liegt nicht am Einschlag: '+[l.x,l.y,l.z]);
    ok(w.mag+w.res===n0-1,'Bolzenzahl nach dem Schuss');
    const lw=inv.weapons;inv.weapons={pick:lw.pick,pistol:lw.pistol};
    ok(canUseLoot(l)===false,'Bolzen ohne Armbrust aufnehmbar');inv.weapons=lw;
    ok(canUseLoot(l)===true,'Bolzen mit Armbrust nicht aufnehmbar');
    P.x=l.x;P.z=l.z;step(30);
    ok(!loot.includes(l)&&w.mag+w.res===n0,'Bolzen nicht eingesammelt: '+(w.mag+w.res)+' statt '+n0);
    /* gewöhnliche Munition bleibt, wie sie war */
    w.res=0;applyLoot({k:'ammo'});ok(w.res===2,'Munitionsbeute für die Armbrust: '+w.res);
    w.res=wstat(w).resMax;ok(canUseLoot({k:'ammo',b:'bolt',n:1})===false,'voller Köcher nimmt Bolzen');
    return 'verschossen, liegt bei z='+l.z+', eingesammelt ('+n0+' Bolzen)';
  });
  T('armbrust: Schaden, Kopf, festnageln, Bolzen beim toten Gegner',()=>{
    home(-.08);const w=take('xbow');w.res=12;use('xbow');
    const e=foe('walker',0,-8);hookN=modN=0;reqs=[];
    const sp=()=>{const s=e.speed;e.speed=3;const v=espeed(e);e.speed=s;return v;};
    ok(sp()===3,'Tempo vor dem Treffer');
    hold(2);step(12);
    ok(String(hits(e.id))==='110','Körpertreffer: '+hits(e.id));ok(reqs.find(r=>r[0]==='hit')[1].h===0,'Kopf statt Körper');
    ok(e.pinT>1&&sp()<.2,'nicht festgenagelt: pinT='+e.pinT+' tempo='+sp());ok(hookN===1&&modN===1,'Haken hit/hitDmg');
    step(48);ok(e.pinT<=0&&sp()===3,'bleibt festgenagelt');ok(!loot.length,'Bolzen fiel vor dem Tod heraus');
    pitch=.045;reqs=[];hold(2);step(12);
    ok(String(hits(e.id))==='220'&&reqs.find(r=>r[0]==='hit')[1].h===1,'Kopftreffer ×2: '+hits(e.id));
    step(40);e.hp=20;pitch=-.08;reqs=[];hold(2);step(14);
    ok(e.dead&&!enemies.includes(e),'Gegner lebt noch');
    const l=loot.find(q=>q.b==='bolt');ok(l&&l.n===3,'Bolzen beim toten Gegner: '+(l?l.n:'keiner'));
    ok(Math.hypot(l.x-e.x,l.z-e.z)<1.5,'Bolzen liegen nicht beim Gegner');
    /* Schildträger von vorn: prallt ab, nagelt nicht fest, Bolzen liegt am Boden */
    home(-.08);w.res=12;w.mag=1;use('xbow');const s=foe('shield',0,-8);step(2);reqs=[];hold(2);step(12);
    ok(String(hits(s.id))==='17'&&!(s.pinT>0),'Schild: Treffer '+hits(s.id)+' pinT '+s.pinT);step(20);ok(loot.some(q=>q.b==='bolt'),'abgeprallter Bolzen fehlt');
    return 'körper=110 kopf=220 pin=1,5 s, 3 Bolzen beim toten Gegner, schild=17';
  });
  T('tesla: aufladen, 5 Sprünge, Schild, Wasser',()=>{
    home(-.1);const w=take('tesla');use('tesla');
    const es=[foe('shield',0,-8)];for(let i=1;i<=5;i++)es.push(foe('walker',4*i,-8));
    blocks[bIdx(Math.floor(es[2].x),FY+1,Math.floor(es[2].z))]=B.WATER;
    step(2);hookN=modN=0;reqs=[];
    hold(12);ok(w.mag===8&&!hits().length,'Schuss vor dem Aufladen');
    step(40);ok(w.mag===8&&ARS.chg===0,'Ladung bleibt nach dem Loslassen');
    firing=true;step(23);ok(w.mag===8&&ARS.chg>.9&&(playerFlags()&FLAG.FIRE),'lädt nicht: '+ARS.chg);
    step(3);firing=false;
    const d=es.map(e=>hits(e.id).join('+')||'-');
    ok(w.mag===7,'Zelle nicht verbraucht');
    ok(d.join(' ')==='60 48 58 31 25 -','Kette: '+d.join(' ')+' (soll 60 48 58 31 25 -)');
    ok(hookN===5&&modN===5,'Haken hit '+hookN+' / hitDmg '+modN);
    const z=reqs.find(r=>r[0]==='zap');ok(z&&z[1].l.length===18,'Wunsch zap mit 6 Punkten fehlt');
    ok(ARS.zaps.length===1,'Blitz wird nicht gezeichnet');render();
    blocks[bIdx(Math.floor(es[2].x),FY+1,Math.floor(es[2].z))]=B.AIR;
    aiming=true;step(25);ok(W.zoom>.5&&ARS.marks.length===5&&ARS.marks[0]===es[0],'Visier markiert '+ARS.marks.length);render();aiming=false;step(10);ok(!ARS.marks.length,'Marken bleiben');
    /* ins Leere: Blitz endet an der Wand, kein Treffer */
    home(-.1);use('tesla');reqs=[];firing=true;step(27);firing=false;ok(!hits().length&&reqs.some(r=>r[0]==='zap'),'Blitz ins Leere');
    return 'schaden '+d.join(' ')+' · schild voll getroffen · wasser +50 %';
  });
  T('kettensäge: Brennstoff, Schaden, kleine Gegner',()=>{
    home();const w=take('saw');use('saw');const m0=w.mag;
    step(90);ok(w.mag===m0,'verbraucht im Leerlauf: '+(m0-w.mag));
    const e=foe('walker',0,-2);hookN=modN=0;reqs=[];hold(30);
    const d=hits(e.id);ok(d.every(v=>v===14)&&sum(d)>=126&&sum(d)<=154,'Schaden in 1 s: '+sum(d)+' ('+d.length+' Treffer)');
    ok(hookN===d.length&&modN===d.length,'Haken hit/hitDmg');
    ok(m0-w.mag>=4&&m0-w.mag<=6,'Brennstoff in 1 s: '+(m0-w.mag));
    const m1=w.mag;step(60);ok(w.mag===m1,'verbraucht nach dem Loslassen');
    home();use('saw');const r=foe('runner',0,-2),b=foe('brute',2.2,-2.2);r.cd=0;b.cd=0;r.speed=5;
    yaw=0;hold(10);ok(r.cd>=.3&&r.pinT>0&&espeed(r)<.5,'Hetzer kommt nicht aus dem Tritt: cd='+r.cd);r.speed=0;
    yaw=-Math.atan2(2.2,2.2);hold(10);ok(b.cd<=0&&!(b.pinT>0),'Brocken kommt aus dem Tritt');yaw=0;
    return 'leerlauf=0 schaden/s='+sum(d)+' brennstoff/s='+(m0-m1)+' hetzer cd='+r.cd.toFixed(2);
  });
  T('kettensäge: Baum fünfmal so schnell wie die Spitzhacke',()=>{
    const y=Math.floor(FY+1+P.eye),fell=(id,t)=>{
      home();take(id);use(id);let n=0;
      for(let k=0;k<8;k++){blocks[bIdx(CX,y,CZ-2)]=t;firing=true;for(let i=0;i<400&&getB(CX,y,CZ-2)===t;i++){step(1);n++;}}
      firing=false;return n;
    };
    const m0=inv.mats[B.PLANK]|0,saw=fell('saw',B.LOG),got=(inv.mats[B.PLANK]|0)-m0,pick=fell('pick',B.LOG),leafS=fell('saw',B.LEAF),leafP=fell('pick',B.LEAF);
    ok(got===16,'Holz aus 8 Stämmen: '+got);
    ok(pick/saw>=4.5&&pick/saw<=5.6,'Stämme: Hacke '+pick+' Schritte, Säge '+saw);
    ok(leafP/leafS>=3,'Laub: Hacke '+leafP+' Schritte, Säge '+leafS);      /* Laub fällt schon mit einem Hieb: die Säge ist hier nur um ihren Takt schneller */
    home();use('saw');blocks[bIdx(CX,y,CZ-2)]=B.STONE;hold(60);ok(getB(CX,y,CZ-2)===B.STONE&&W.mineP===0,'Säge baut Fels ab');blocks[bIdx(CX,y,CZ-2)]=B.AIR;
    return '8 Stämme: Hacke '+pick+' Schritte, Säge '+saw+' (×'+(pick/saw).toFixed(1)+') · Laub ×'+(leafP/leafS).toFixed(1)+' · Fels bleibt';
  });
  T('brennstoff: gemeinsame Reserve',()=>{
    home();const a=take('flame'),b=take('saw');step(2);
    ok(a.res===200&&b.res===200,'Start: '+a.res+'/'+b.res);
    use('flame');hold(30);a.mag=0;startReload();step(90);
    ok(a.mag===100&&a.res===b.res&&a.res===100,'nach dem Nachfüllen des Flammenwerfers: '+a.res+'/'+b.res);
    applyLoot({k:'ammo'});step(2);ok(a.res===250&&b.res===250,'Munitionsbeute zählt einmal: '+a.res+'/'+b.res);
    delete inv.weapons.saw;inv.cur='flame';step(2);a.res=40;take('saw');step(2);ok(a.res===200&&inv.weapons.saw.res===200,'neue Säge bringt ihren Vorrat mit: '+a.res);
    return 'geteilt: '+a.res+' / '+inv.weapons.saw.res;
  });
  T('zusätze und zeichnen',()=>{
    const r=[];
    for(const id of NEW){home(-.1);const w=take(id,3,'boom',5);if(id==='flame')take('saw',3,'vamp',5);use(id);foe('walker',0,-2.2);foe('runner',1.5,-3);
      aiming=true;hold(40);aiming=false;render();updateHUD(.03);step(30);render();r.push(id+':mag='+w.mag);}
    home();
    return r.join(' ')+' fires='+fires.length;
  });
  T('waffenleiste: Plätze',()=>{
    home();for(const id of NEW)delete inv.weapons[id];inv.cur='pistol';hudSlow();
    const vis=()=>[...UI.slots.children].filter(s=>getComputedStyle(s).display!=='none').sort((a,b)=>(+a.style.order||0)-(+b.style.order||0)).map(s=>s.firstElementChild.textContent+s.lastElementChild.textContent).join(' ');
    const a=vis();ok(a.split(' ').length===7,'ohne neue Waffen: '+a);
    for(const id of NEW)take(id);hudSlow();const b=vis();
    ok(b.split(' ').length===11&&b.startsWith('1Hacke 1Säge 2Pistole')&&b.endsWith('8Flamme 9Armbrust 0Tesla'),'mit allen: '+b);
    return b;
  });

  /* ---------------- Mehrspieler als Schleife ---------------- */
  let out=[];const fake={readyState:1,send:s=>out.push(JSON.parse(s)),close(){}};
  const kinds=l=>{const c={};for(const m of l){const k=m.t+(m.k?':'+m.k+(m.k==='fx'&&m.d?'/'+m.d.k:''):'');c[k]=(c[k]||0)+1;}return Object.keys(c).sort().map(k=>k+'×'+c[k]).join(' ');};
  const nstep=n=>{for(let i=0;i<n;i++){step(1);netTick(.033);}};
  let hostMsgs=[];
  T('host: Gast tritt bei, Host schiesst mit allen vier',()=>{
    home(-.1);NET.mode='host';NET.id=1;NET.ws=fake;out=[];
    onNetMessage({t:'join',from:2,name:'Gast'});ok(NET.players.size===1,'Gast fehlt');
    for(const id of NEW)take(id);
    const es=[foe('shield',0,-6)];for(let i=1;i<=3;i++)es.push(foe('walker',3*i,-6));
    const snap=()=>out.filter(m=>m.t==='s').pop();
    use('flame');firing=true;nstep(20);
    let s=snap();ok(s&&s.p[0][6]==='flame'&&(s.p[0][7]&FLAG.FIRE),'Schnappschuss ohne Waffe/Bit FIRE: '+(s&&s.p[0]));
    firing=false;nstep(12);s=snap();ok(!(s.p[0][7]&FLAG.FIRE),'Bit FIRE bleibt im Schnappschuss');
    use('saw');firing=true;nstep(12);ok(snap().p[0][6]==='saw'&&(snap().p[0][7]&FLAG.FIRE),'Säge im Schnappschuss');firing=false;nstep(8);
    use('tesla');firing=true;nstep(27);firing=false;nstep(6);
    const z=out.find(m=>m.t==='e'&&m.k==='fx'&&m.d.k==='zap');ok(z&&z.d.by===1&&z.d.l.length===15,'Ereignis fx zap fehlt');
    use('xbow');pitch=-.08;hold(2);nstep(14);
    ok(out.some(m=>m.t==='e'&&m.k==='proj'&&m.d.k==='xbolt'),'Ereignis proj xbolt fehlt');ok(out.some(m=>m.t==='e'&&m.k==='pin'&&m.d.id===es[0].id)||out.some(m=>m.t==='e'&&m.k==='lootAdd'),'weder pin noch Bolzenbeute');
    inv.weapons.xbow.mag=1;W.reloading=false;yaw=-Math.atan2(3,6);pitch=-.08;nstep(10);hold(2);nstep(14);     /* zweiter Bolzen in den Schlurfer daneben */
    ok(out.some(m=>m.t==='e'&&m.k==='pin'&&m.d.id===es[1].id&&m.d.t===1.5),'Ereignis pin fehlt');
    inv.weapons.xbow.mag=1;W.reloading=false;pitch=-.5;yaw=2;nstep(10);hold(2);nstep(40);yaw=0;pitch=-.1;
    ok(out.some(m=>m.t==='e'&&m.k==='lootAdd'&&m.d.l.some(q=>q.b==='bolt')),'Bolzenbeute geht nicht an die Gäste');
    return kinds(out);
  });
  T('host: Gast mit Flammenwerfer, Säge, Tesla ist zu sehen',()=>{
    const g=NET.players.get(2),r=[];
    for(const w of NEW){
      onNetMessage({t:'p',from:2,d:[P.x+2,P.y,P.z-3,.4,0,w,FLAG.FIRE,80,0,0,1]});ok(g.w===w&&(g.fl&FLAG.FIRE),'Zustand des Gasts: '+g.w+'/'+g.fl);
      step(12);particles=[];step(8);render();r.push(w+':'+particles.length);      /* erst ankommen lassen: die Figur gleitet vom Startpunkt her */
      if(w==='flame')ok(particles.filter(p=>p.em&&p.grow===1.2&&Math.hypot(p.x-g.x,p.z-g.z)<9).length>4,'kein Strahl beim Gast');
    }
    onNetMessage({t:'p',from:2,d:[P.x+2,P.y,P.z-3,.4,0,'flame',0,80,0,0,1]});particles=[];step(8);ok(!particles.filter(p=>p.em&&p.grow===1.2).length,'Strahl ohne Bit FIRE');
    onNetMessage({t:'p',from:2,d:[P.x+2,P.y,P.z-3,.4,0,'gibtsnicht',FLAG.FIRE,80,0,0,1]});ok(g.w==='flame','unbekannte Waffe übernommen');
    return 'partikel '+r.join(' ');
  });
  T('host: Wünsche des Gasts, auch kaputte',()=>{
    enemies=[];loot=[];const e=foe('walker',0,-6),ru=foe('runner',2,-6);ru.cd=0;step(1);
    const n=out.length,q=(k,d)=>onNetMessage({t:'q',from:2,k,d});
    q('ign',{l:[e.id]});ok(e.burnT>0&&e.burnBy===2,'ign zündet nicht');
    const gl=foe('walker',4,-6,3);q('ign',{l:[gl.id]});ok(gl.burnT===0,'Glut-Gegner brennt');
    q('xb',{id:e.id});ok(e.pinT>1&&e.bolts===1,'xb nagelt nicht fest');
    q('xb',{x:P.x,y:P.y+1,z:P.z-2});ok(loot.filter(l=>l.b==='bolt').length===1,'xb legt keinen Bolzen');
    q('stag',{id:ru.id});ok(ru.cd>=.5,'stag wirkt nicht');{const c0=e.cd;q('stag',{id:e.id});ok(e.cd===c0&&!(e.pinT>1.5),'stag auf grossen Gegner');}
    q('zap',{l:[1,2,3,4,5,6]});q('hit',{id:e.id,d:14,h:0,x:0,z:-1});
    const good=kinds(out.slice(n)),n2=out.length,bad=[];
    const junk=[['ign',null],['ign',{}],['ign',{l:'x'}],['ign',{l:[null,{},'a',1e99,-1]}],['ign',{l:new Array(5000).fill(e.id)}],['ign',{l:{length:3}}],
      ['xb',null],['xb',{}],['xb',{id:'a'}],['xb',{id:NaN}],['xb',{id:{}}],['xb',{id:-5}],['xb',{x:1,y:'b',z:3}],['xb',{x:NaN,y:1,z:1}],['xb',{x:Infinity,y:1,z:1}],['xb',{x:[1],y:[2],z:[3]}],
      ['stag',null],['stag',{}],['stag',{id:{}}],['stag',{id:99999}],['zap',null],['zap',{}],['zap',{l:[1,2,3]}],['zap',{l:[1,2,3,4,5,'x']}],['zap',{l:[1,2,3,4,5,6,7]}],
      ['zap',{l:new Array(999).fill(0)}],['zap',{l:{length:6}}],['zap',{l:[1,2,3,4,5,null]}],['proj',{k:'xbolt'}],['proj',{k:'xbolt',p:[1,2,'x'],v:[0,0,0]}],['hit',{id:e.id,d:'viel'}]];
    for(const [k,d] of junk){try{q(k,d);}catch(er){bad.push('WURF bei '+k+' '+JSON.stringify(d)+': '+er.message);}}
    ok(!bad.length,bad.join(' ; '));
    ok(out.length===n2,'kaputte Wünsche lösen Ereignisse aus: '+kinds(out.slice(n2)));
    for(let i=0;i<80;i++)q('xb',{x:1e99,y:-1e99,z:P.z+i});
    const nb=loot.filter(l=>l.b==='bolt').length;ok(nb===40,'Obergrenze der Bolzen: '+nb);
    e.hp=1;q('hit',{id:e.id,d:50,h:0,x:0,z:-1});step(2);ok(loot.some(l=>l.b==='bolt'&&Math.hypot(l.x-e.x,l.z-e.z)<1.5)||nb===40,'Bolzen des toten Gegners');
    step(30);
    return 'gültig: '+good+' | '+junk.length+' kaputte ohne Ausnahme und ohne Ereignis | bolzen höchstens '+nb;
  });
  T('umschalten auf Gast',()=>{
    onNetMessage({t:'leave',from:2});onNetMessage({t:'join',from:2,name:'Gast'});
    hostMsgs=out.filter(m=>!m.to||m.to===2);out=[];
    const init=hostMsgs.filter(m=>m.t==='init').pop();ok(init.loot.some(l=>l.b==='bolt'&&l.k==='ammo'),'init ohne Bolzenbeute');
    NET.players.clear();NET.names.clear();NET.mode='client';NET.id=2;NET.ready=false;enemies=[];loot=[];
    onNetMessage(init);meshSome(3000,P.x,P.z);
    if(loadCb){const cb=loadCb;loadCb=null;cb();}
    ok(state==='playing'&&NET.ready,'Gast ist nicht im Spiel');ok(loot.some(l=>l.b==='bolt'),'Bolzen fehlen beim Gast');
    return 'loot='+loot.length+' davon bolzen='+loot.filter(l=>l.b==='bolt').length;
  });
  T('gast: sieht Waffe, Strahl, Blitz, Bolzen des Hosts',()=>{
    let n=0,flame=0,zap=0,pin=0,saw=0,bolt=0;const ws={};P.hp=1e6;particles=[];
    for(const m of hostMsgs){
      if(m.t==='init')continue;
      onNetMessage(m);n++;
      const h=NET.players.get(1);
      if(m.t==='s'){
        step(1);
        if(h){ws[h.w]=1;
          if(h.w==='flame'&&(h.fl&FLAG.FIRE))flame=Math.max(flame,particles.filter(p=>p.em&&p.grow===1.2&&Math.hypot(p.x-h.x,p.z-h.z)<9).length);
          if(h.w==='saw'&&(h.fl&FLAG.FIRE))saw++;}
        if(n%20===0){render();updateHUD(.03);}
      }
      zap=Math.max(zap,ARS.zaps.length);pin=Math.max(pin,enemies.filter(e=>e.pinT>0&&e.bolt).length);
      bolt=Math.max(bolt,projs.filter(p=>p.kind==='xbolt').length);
    }
    ok(NEW.every(w=>ws[w]),'Waffen des Hosts beim Gast: '+Object.keys(ws));
    ok(flame>4,'Strahl des Hosts nicht zu sehen ('+flame+')');ok(zap>=1,'Blitz des Hosts nicht zu sehen');ok(saw>=1,'Säge des Hosts läuft nicht');
    ok(bolt>=1,'Bolzen des Hosts fliegt nicht');ok(pin>=1,'festgenagelter Gegner beim Gast nicht zu sehen');
    render();
    return n+' Nachrichten · waffen='+Object.keys(ws).filter(w=>NEW.includes(w))+' strahl-partikel='+flame+' blitze='+zap+' bolzen='+bolt+' festgenagelt='+pin;
  });
  T('gast: schiesst mit allen vier',()=>{
    const r=[];arena();                                               /* die Welt des Gasts kommt frisch aus init: Platte neu legen */
    const ge=(ty,dx,dz)=>{const e=foe(ty,dx,dz);e.tx=e.x;e.ty=e.y;e.tz=e.z;return e;};
    for(const id of NEW){
      enemies=[];projs=[];P.x=CX+.5;P.z=CZ+.5;P.y=FY+1;yaw=0;pitch=-.08;P.hp=1e6;take(id).res=12;use(id);
      ge('walker',0,-2.2);ge('runner',1.2,-2.6);out=[];hookN=0;
      firing=true;fireEdge=true;for(let i=0;i<34;i++){step(1);for(const e of enemies){e.tx=e.x;e.ty=e.y;e.tz=e.z;}}firing=false;step(6);
      const k=kinds(out);r.push(id+': '+k);
      ok(out.some(m=>m.t==='q'&&m.k==='hit')&&hookN>0,id+' schickt keinen Wunsch hit');
      ok(id!=='flame'||out.some(m=>m.k==='ign'),'flame ohne ign');ok(id!=='tesla'||out.some(m=>m.k==='zap'),'tesla ohne zap');
      ok(id!=='xbow'||(out.some(m=>m.k==='proj'&&m.d.k==='xbolt')&&out.some(m=>m.k==='xb')),'xbow ohne proj/xb');
      ok(id!=='saw'||out.some(m=>m.k==='stag')||out.some(m=>m.k==='hit'),'saw ohne Wunsch');
      const p=out.filter(m=>m.t==='p').pop();ok(id==='xbow'||!p||p.d[5]===id,'Zustand meldet '+(p&&p.d[5]));
    }
    render();updateHUD(.03);
    return r.join(' | ');
  });
  o.textContent=L.join('\n')+'\nJS-FEHLER:\n'+__err.join('\n');
},800));
