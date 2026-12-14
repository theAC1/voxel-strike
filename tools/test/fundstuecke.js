'use strict';
/* Kartenfunde: Tabellen, Abzug, Munition, Takt und Effekte (tools/test/run.sh fundstuecke.js) */
window.isPointerLocked=()=>true;
window.addEventListener('load',()=>setTimeout(()=>{try{
  const lines=[];
  const T=(name,f)=>{try{f();lines.push('OK  '+name);}catch(e){lines.push('ERR '+name+' '+e.message);}};
  const ok=(v,m)=>{if(!v)throw Error(m);};
  beginRun(4711,null,'survival');loadCb=null;enterPlay();
  const sent=[],oldReq=request;
  request=(k,d)=>{sent.push([k,d]);return oldReq(k,d);};
  const give=id=>{inv.weapons[id]=newWeapon(id,0);inv.cur=id;W.cd=0;W.switchT=0;W.reloading=false;};
  const shoot=id=>{sent.length=0;W.cd=0;return fireDiscovery(id);};
  const kinds=()=>sent.map(s=>s[0]+(s[1].k?':'+s[1].k:'')+(s[1].f?':'+s[1].f:''));
  const ids=['thorn','swarm','arc','heavy','spark','caster','spike','maul','burst','disrupt','prism'];
  const foe=(dz,y)=>{const e={id:9000+Math.random()*1e5|0,type:'walker',x:eyeX,y:(y??eyeY-1),z:eyeZ+dz,hw:.4,hh:1.8,hp:500,maxHp:500,dead:false,yaw:0,slowT:0,flash:0};enemies.push(e);return e;};
  P.x=eyeX=128.5;P.z=eyeZ=128.5;P.y=90;eyeY=91.6;
  T('Elf IDs in fester Reihenfolge, registriert und eingereiht',()=>{
    ok(JSON.stringify(DISCOVERY_IDS)===JSON.stringify(ids),'Reihenfolge');
    ok(JSON.stringify(WEAPON_ORDER.slice(-11))===JSON.stringify(ids),'WEAPON_ORDER');
    for(const id of ids){
      const w=WEAPONS[id];
      ok(w&&w.special===id&&w.name&&w.short&&w.desc&&w.desc.length<120&&Array.isArray(w.model)&&w.model.length,'Eintrag '+id);
      ok(w.dmg>0&&w.cd>0,'Werte '+id);
      if(w.proj)ok(has(PROJ,w.proj)&&PLAYER_PROJ.includes(w.proj),'Projektil '+id);
    }
    ok(WEAPONS.prism.name==='Prismenecho'&&WEAPONS.heavy.name==='Erzstrom','Namen');
  });
  T('Hook in fireWeapon leitet an fireDiscovery',()=>{
    give('spark');sent.length=0;const m=inv.weapons.spark.mag;fireWeapon(inv.weapons.spark,WEAPONS.spark);
    ok(inv.weapons.spark.mag===m-1&&kinds().some(k=>k.startsWith('proj')),'kein Umweg '+kinds());
  });
  T('Jeder Fund verbraucht Munition und setzt seinen Takt',()=>{
    for(const id of ids){
      give(id);const inst=inv.weapons[id],m=inst.mag;
      ok(shoot(id),'kein Schuss '+id);
      ok(Math.abs(W.cd-WEAPONS[id].cd)<1e-9,'Takt '+id);
      if(id!=='maul')ok(inst.mag===m-1,'Munition '+id+' '+m+'->'+inst.mag);
      ok(sent.length>0,'nichts gesendet '+id);
    }
  });
  T('Leeres Magazin lädt nach statt zu feuern',()=>{
    give('spark');const inst=inv.weapons.spark;inst.mag=0;W.reloading=false;
    ok(!shoot('spark')&&W.reloading,'kein Nachladen');
  });
  T('Mitspieler sehen die Effekte',()=>{
    give('heavy');shoot('heavy');ok(kinds().includes('shot:heavy'),'Erzstrom-Spur');
    give('caster');shoot('caster');ok(kinds().filter(k=>k.startsWith('proj')).length===5,'Fächer');
    give('swarm');shoot('swarm');ok(kinds().filter(k=>k.startsWith('proj')).length===3,'Irrlichter');
    give('maul');shoot('maul');ok(kinds().includes('boom:plasma'),'Schockwelle');
  });
  T('Gezeitenhammer trifft vorne, nicht hinten',()=>{
    enemies=[];give('maul');yaw=0;pitch=0;computeViewBasis();
    const front=foe(viewDir[2]>0?2.5:-2.5),back=foe(viewDir[2]>0?-3:3);
    shoot('maul');
    const hits=sent.filter(s=>s[0]==='hit').map(s=>s[1].id);
    ok(hits.includes(front.id)&&!hits.includes(back.id),'Kegel '+hits.join(','));
    enemies=[];
  });
  T('Dreiklang feuert drei Impulse',()=>{
    DSC.pending.length=0;give('burst');const inst=inv.weapons.burst,m=inst.mag;shoot('burst');
    for(let i=0;i<10;i++)dscUpdate(.02);
    ok(inst.mag===m-3,'Magazin '+m+'->'+inst.mag);
  });
  T('Prismenecho spaltet sich am Treffpunkt auf',()=>{
    enemies=[];give('prism');
    DSC.echoes.length=0;
    const a=foe(3),b=foe(-3);
    sent.length=0;
    const n=dscEcho({x:eyeX,y:eyeY-.4,z:eyeZ,dmg:20,inst:inv.weapons.prism});
    ok(n===2&&sent.filter(s=>s[0]==='hit').length===2&&kinds().includes('shot'),'Echo '+n);
    kick=kickYaw=yaw=pitch=0;shoot('prism');ok(DSC.echoes.length===1,'nicht geplant');
    dscUpdate(1);ok(DSC.echoes.length===0,'nicht ausgelöst');
    enemies=[];
  });
  T('Splitterchor: fünf Treffer lösen Resonanz aus',()=>{
    enemies=[];const e=foe(5);sent.length=0;let r=0;
    for(let i=0;i<5;i++)r=dscThornHit({x:e.x,y:e.y+1,z:e.z});
    ok(r===2&&kinds().includes('boom:plasma')&&e.dscThorn===0,'Resonanz');
    dscThornHit({x:e.x,y:e.y+1,z:e.z});dscUpdate(3);dscThornHit({x:e.x,y:e.y+1,z:e.z});
    ok(e.dscThorn===1,'Ladungen verfallen nicht');
    enemies=[];
  });
  T('Haften, Abprallen, Verlangsamen',()=>{
    sent.length=0;
    ok(mod('projHit',false,{kind:'dsc_spike',team:'p',x:P.x,y:P.y,z:P.z,dmg:100,r:3,bp:.5,vx:0,vy:0,vz:0}),'Klettstern');
    ok(projs.some(p=>p.kind==='dsc_spikeS'&&p.rest),'haftet nicht');
    ok(mod('projHit',false,{kind:'dsc_arc',team:'p',x:P.x,y:P.y,z:P.z,dmg:50,r:2,bp:0,vx:5,vy:-5,vz:0,dscHops:1}),'Bogen');
    ok(projs.some(p=>p.kind==='dsc_arc'&&p.dscHops===0&&p.vy>0),'kein Abpraller');
    ok(mod('projHit',false,{kind:'dsc_disrupt',team:'p',x:P.x,y:P.y,z:P.z,dmg:8,r:2,bp:0})&&kinds().includes('boom:frost'),'Störfunke');
    projs=projs.filter(p=>!p.kind.startsWith('dsc_'));
  });
  T('Erzstrom bremst beim Tragen',()=>{
    give('heavy');const slow=mod('moveSpeed',10);give('spark');const fast=mod('moveSpeed',10);
    ok(slow<fast&&Math.abs(slow/fast-.65)<.01,slow+' '+fast);
  });
  T('Netz nimmt die neuen Spuren an',()=>{ok(has(FLIGHT,'heavy')&&has(FLIGHT,'burst')&&has(FLIGHT,'prism'),'FLIGHT');});
  request=oldReq;
  document.getElementById('__out').textContent=lines.join('\n')+'\nJS-FEHLER:\n'+__err.join('\n');
}catch(e){document.getElementById('__out').textContent='ABBRUCH '+e.message+'\n'+e.stack+'\n'+__err.join('\n');}},800));
