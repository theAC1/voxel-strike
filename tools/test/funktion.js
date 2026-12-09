window.addEventListener('load',()=>setTimeout(()=>{
  const o=document.getElementById('__out'),L=[];
  const log=(...a)=>L.push(a.join(' '));
  const step=(n,dt)=>{for(let i=0;i<n;i++){time+=dt||.033;simUpdate(dt||.033);}};
  const T=(name,fn)=>{try{const r=fn();log('OK  '+name+(r!==undefined?' -> '+r:''));}catch(e){log('ERR '+name+': '+e.message+' | '+String(e.stack).split('\n').slice(1,4).join(' < '));}};
  T('startSolo',()=>{startSolo();return state+' modus='+G.mode;});
  T('enterPlay',()=>{meshSome(5000,P.x,P.z);loadCb=null;enterPlay();return state;});
  T('sim 2s',()=>{step(60);return 'hp='+P.hp+' biome='+P.biome+' loot='+loot.length;});
  T('alle Gegnertypen',()=>{
    let i=0;
    for(const ty of ENEMY_TYPES)for(const v of [0,1,2,3,4]){
      if(ENEMY[ty].boss&&v)continue;
      const a=i++*.4,x=P.x+Math.cos(a)*(9+i*.2),z=P.z+Math.sin(a)*(9+i*.2);
      enemies.push(makeEnemy(ty,x,groundFeet(x|0,z|0)+(ENEMY[ty].fly?6:0),z,i%7===0&&!ENEMY[ty].boss,v));
    }
    return enemies.length;
  });
  T('sim 6s mit Gegnern',()=>{P.hp=1e6;step(180);return 'enemies='+enemies.length+' projs='+projs.length+' fires='+fires.length+' hp='+Math.round(P.hp)+' burn='+P.burnT+' slow='+P.slowT+' poison='+P.poisonT;});
  T('render',()=>{render();updateHUD(.03);});
  T('waffen',()=>{
    const out=[];
    for(const id of WEAPON_ORDER){inv.weapons[id]=newWeapon(id,2,'boom',2);}
    for(const id of WEAPON_ORDER){switchWeapon(id);step(12);aiming=true;firing=true;fireEdge=true;step(20);firing=false;step(4);out.push(id+':z='+W.zoom.toFixed(2)+',fov='+fovCur.toFixed(0));aiming=false;step(10);render();updateHUD(.03);}
    return out.join(' ');
  });
  T('wurf',()=>{
    const out=[];
    for(const k of THROW_ORDER){inv.throw[k]=3;inv.thr=k;W.grenCd=0;throwStart();step(3);render();throwRelease();out.push(k+':'+inv.throw[k]);step(130);}
    return out.join(' ')+' fires='+fires.length+' enemies='+enemies.length+' kills='+G.kills;
  });
  T('feuer direkt',()=>{spawnFire(P.x+2,P.y,P.z,3,6,NET.id,1);P.hp=1e6;P.x+=2;step(40);return 'fires='+fires.length+' burn='+P.burnT.toFixed(1);});
  T('xp',()=>{const l=PR.lvl;gainXp(5000);return l+'->'+PR.lvl+' pts='+PR.pts;});
  T('perks',()=>{const r=[];for(const k in PERKS)r.push(k+'='+addPerk(k));return r.join(' ')+' maxHp='+maxHp()+' pts='+PR.pts;});
  T('inventar',()=>{
    PR.shards=5000;
    openInventory();const r=['open:'+state+'/'+invOpen+'/'+invTab];
    for(const t of ['weapons','bag','perks','shop']){invShop=true;setInvTab(t);r.push(t+':'+document.querySelector('#inv').textContent.length);}
    r.push('upg='+upgradeWeapon('rifle')+' lvl='+inv.weapons.rifle.lvl);
    for(const it of SHOP)r.push(it.k+'='+buyItem(it.k));
    r.push('med='+useMed()+' cell='+useCell());
    r.push('drop='+dropWeapon('shotgun')+' scrap='+scrapWeapon('sniper')+' shards='+PR.shards);
    renderInventory();
    closeInventory();r.push('close:'+state+'/'+invOpen);
    return r.join(' ');
  });
  T('schrein/automat',()=>{
    let sh=null,ve=null;
    for(let i=0;i<blocks.length;i++){if(blocks[i]===B.SHRINE&&!sh)sh=idxToXYZ(i);if(blocks[i]===B.VENDOR&&!ve)ve=idxToXYZ(i);}
    const r=['shrine='+sh,'vendor='+ve];
    if(sh){useShrine(sh[0],sh[1],sh[2],NET.id);r.push('buffs='+Object.keys(PR.buffs));useShrine(sh[0],sh[1],sh[2],NET.id);}
    return r.join(' ');
  });
  T('geschuetz',()=>{
    const x=Math.floor(P.x)+2,z=Math.floor(P.z),y=surfaceFeet(x,z);
    request('edits',{l:[bIdx(x,y,z),B.TURRET]});
    const ex=x+6.5,ez=z+.5;enemies.push(makeEnemy('walker',ex,surfaceFeet(ex|0,ez|0),ez,false,0));
    const hp0=enemies[enemies.length-1].hp;step(40);render();
    return 'turrets='+turrets.size+' lamps='+lamps.size;
  });
  T('wellen',()=>{enemies=[];G.interT=0;step(5);const q=G.queue.slice(0,12).join(',');return 'wave='+G.wave+' queue='+G.queue.length+' ['+q+']';});
  T('bosswellen',()=>[5,10,15,20].map(w=>buildWaveQueue(w,1).filter(t=>ENEMY[t].boss)).join(' '));
  T('sim 20s Welle',()=>{step(600);render();updateHUD(.03);return 'enemies='+enemies.length+' loot='+loot.length+' particles='+particles.length+' kills='+G.kills;});
  T('speichern/laden',()=>{const d=JSON.parse(JSON.stringify(snapshotGame()));const ok=validSave(d);const sh=PR.shards,lv=PR.lvl;newRun(d.seed);restoreGame(d);return 'valid='+ok+' lvl='+lv+'->'+PR.lvl+' shards='+sh+'->'+PR.shards+' thr='+JSON.stringify(inv.throw)+' weapons='+Object.keys(inv.weapons)+' riflelvl='+(inv.weapons.rifle&&inv.weapons.rifle.lvl);});
  T('alter stand v1',()=>{const d=JSON.parse(JSON.stringify(snapshotGame()));d.v=1;delete d.pr;d.inv.grenades=3;delete d.inv.throw;newRun(d.seed);restoreGame(d);return 'lvl='+PR.lvl+' thr='+JSON.stringify(inv.throw);});
  T('biome',()=>{const c=new Array(8).fill(0);for(let i=0;i<biomeMap.length;i++)c[biomeMap[i]]++;return c.map((n,i)=>BIOMES[i].name+':'+n).join(' ');});
  T('blockeffekte',()=>{
    const r=[];
    for(const [nm,b] of [['Eis',B.ICE],['Schlamm',B.MUD],['Lava',B.LAVA],['Pilzhut',B.CAP],['Kaktus',B.CACTUS]]){
      let f=null;for(let i=0;i<blocks.length&&!f;i+=7){if(blocks[i]===b){const p=idxToXYZ(i);if(!solid(p[0],p[1]+1,p[2])&&!solid(p[0],p[1]+2,p[2])&&getB(p[0],p[1]+1,p[2])!==B.WATER)f=p;}}
      if(!f){r.push(nm+':-');continue;}
      resetPlayer(f[0]+.5,f[1]+1.01,f[2]+.5);P.hp=100;step(30);
      r.push(nm+':ice='+P.onIce+',mud='+P.onMud+',lava='+P.onLava+',burn='+P.burnT.toFixed(1)+',hp='+Math.round(P.hp)+',vy='+P.vy.toFixed(1));
    }
    return r.join(' | ');
  });
  o.textContent=L.join('\n')+'\nJS-FEHLER:\n'+__err.join('\n');
},800));
