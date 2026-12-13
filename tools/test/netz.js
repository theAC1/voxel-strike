/* Mehrspieler-Schleifentest: Host-Nachrichten aufzeichnen, dann als Gast wieder einspielen und umgekehrt */
window.isPointerLocked=()=>true;
window.addEventListener('load',()=>setTimeout(()=>{
  const o=document.getElementById('__out'),L=[];
  const log=(...a)=>L.push(a.join(' '));
  const step=(n,dt)=>{for(let i=0;i<n;i++){time+=dt||.033;simUpdate(dt||.033);netTick(dt||.033);}};
  const T=(name,fn)=>{try{const r=fn();log('OK  '+name+(r!==undefined?' -> '+r:''));}catch(e){log('ERR '+name+': '+e.message+' | '+String(e.stack).split('\n').slice(1,4).join(' < '));}};
  let out=[];const fake={readyState:1,send:s=>out.push(JSON.parse(s)),close(){}};
  const kinds=l=>{const c={};for(const m of l){const k=m.t+(m.k?':'+m.k:'');c[k]=(c[k]||0)+1;}return Object.keys(c).sort().map(k=>k+'×'+c[k]).join(' ');};
  let hostMsgs=[],guestMsgs=[],seed=0;
  T('host starten',()=>{startSolo();meshSome(5000,P.x,P.z);loadCb=null;enterPlay();NET.mode='host';NET.id=1;NET.ws=fake;seed=worldSeed;return state;});
  T('Fünf freie Gastplätze unter einem Dach, ohne Überschneidung',()=>{
    const old={x:P.x,y:P.y,z:P.z,grounded:P.grounded},world=blocks.slice();
    try{
      Object.assign(P,{x:64.5,y:40,z:64.5,grounded:true});
      for(let x=60;x<=68;x++)for(let z=60;z<=68;z++){
        for(let y=38;y<45;y++)blocks[bIdx(x,y,z)]=y===39||y===42?B.BRICK:B.AIR;
      }
      blocks[bIdx(65,39,64)]=B.LAVA;blocks[bIdx(62,41,64)]=B.STONE;
      const places=[[P.x,P.z]];
      for(let id=2;id<=6;id++){
        const [x,y,z]=teamSpawn();
        if(y!==40||overlaps(x,y,z,.3,2)||getB(x|0,y-1,z|0)!==B.BRICK)throw Error('Kein freier Boden');
        if(places.some(([px,pz])=>Math.hypot(x-px,z-pz)<1.35))throw Error('Platz belegt');
        places.push([x,z]);NET.players.set(id,{tx:x,ty:y,tz:z});
      }
    }finally{blocks.set(world);Object.assign(P,old);NET.players.clear();}
  });
  T('gast tritt bei',()=>{onNetMessage({t:'join',from:2,name:'Gast'});return 'spieler='+NET.players.size+' '+kinds(out);});
  T('gastzustand',()=>{onNetMessage({t:'p',from:2,d:[P.x+3,P.y,P.z+2,.5,0,'rifle',0,80,120,3,4]});const g=NET.players.get(2);return 'lvl='+g.lvl+' w='+g.w+' hp='+g.hp;});
  T('host spielt',()=>{
    P.hp=1e6;let i=0;
    for(const ty of ENEMY_TYPES){const a=i++*.5,x=P.x+Math.cos(a)*9,z=P.z+Math.sin(a)*9;enemies.push(makeEnemy(ty,x,groundFeet(x|0,z|0)+(ENEMY[ty].fly?5:0),z,i%4===0&&!ENEMY[ty].boss,i%5));}
    for(const id of WEAPON_ORDER)inv.weapons[id]=newWeapon(id,2,null,1);
    for(const id of WEAPON_ORDER){switchWeapon(id);step(12);firing=true;fireEdge=true;step(10);firing=false;step(3);}
    for(const k of THROW_ORDER){inv.throw[k]=2;inv.thr=k;W.grenCd=0;throwStart();step(3);throwRelease();step(110);}
    G.interT=0;step(200);
    return kinds(out);
  });
  T('gast-wünsche am host',()=>{
    const n=out.length,e=enemies.find(q=>!q.dead),lo=loot[0];
    const reqs=[['hit',{id:e?e.id:0,dmg:20,head:1,x:P.x,y:P.y+1,z:P.z}],['boom',{x:P.x+6,y:P.y+1,z:P.z,r:4,dmg:60,bp:1,k:'frag'}],['boom',{x:P.x+6,y:P.y+1,z:P.z,r:5,dmg:5,bp:0,k:'frost'}],
      ['fire',{x:P.x+5,y:P.y,z:P.z+5,r:3,t:6,m:1}],['pick',{id:lo?lo.id:-1}],['shot',{l:[P.x,P.y+1,P.z,P.x+9,P.y+1,P.z]}],
      ['proj',{k:'grenade',x:P.x,y:P.y+1.5,z:P.z,vx:6,vy:5,vz:0,tk:'frag'}],['proj',{k:'molotov',x:P.x,y:P.y+1.5,z:P.z,vx:0,vy:5,vz:6}],
      ['drop',{w:{id:'shotgun',r:1,lvl:0,mag:4,res:12}}],['edits',{l:[bIdx(Math.floor(P.x)+3,surfaceFeet(Math.floor(P.x)+3,Math.floor(P.z)),Math.floor(P.z)),B.TURRET]}],
      ['open',{x:1,y:1,z:1}],['barrel',{x:1,y:1,z:1}],['shrine',{x:1,y:1,z:1}],
      ['hit',null],['boom',{}],['proj',{k:'quatsch'}],['fire',{x:'a'}],['drop',{}],['drop',{w:{id:'gibtsnicht'}}],['edits',{l:[1,2,3]}],['unbekannt',{}]];
    const r=[];
    for(const [k,d] of reqs){try{onNetMessage({t:'q',from:2,k,d});}catch(er){r.push('WURF bei '+k+' '+JSON.stringify(d)+': '+er.message);}}
    step(120);
    return (r.length?r.join(' ; '):'keine Ausnahme')+' | neu: '+kinds(out.slice(n))+' turrets='+turrets.size;
  });
  T('gast verlässt/kommt wieder',()=>{onNetMessage({t:'leave',from:2});const a=NET.players.size;onNetMessage({t:'join',from:3,name:'Zwei'});return a+'->'+NET.players.size;});
  T('umschalten auf gast',()=>{
    hostMsgs=out.filter(m=>!m.to||m.to===2);out=[];
    NET.players.clear();NET.names.clear();NET.mode='client';NET.id=2;NET.ready=false;enemies=[];loot=[];
    const init=hostMsgs.find(m=>m.t==='init');
    onNetMessage(init);meshSome(5000,P.x,P.z);
    if(loadCb){const cb=loadCb;loadCb=null;cb();}
    return 'state='+state+' ready='+NET.ready+' seedgleich='+(worldSeed===seed)+' loot='+loot.length+' welle='+G.wave;
  });
  T('host-nachrichten einspielen',()=>{
    let n=0;P.hp=1e6;
    for(const m of hostMsgs){if(m.t==='init')continue;onNetMessage(m);if(++n%6===0){step(1);if(n%60===0){render();updateHUD(.03);}}}
    return n+' Nachrichten, gegner='+enemies.length+' mitspieler='+NET.players.size+' loot='+loot.length+' feuer='+fires.length+' welle='+G.wave;
  });
  T('gast spielt',()=>{
    const n=out.length;P.hp=1e6;
    for(const id of WEAPON_ORDER)inv.weapons[id]=newWeapon(id,2,null,1);
    for(const id of WEAPON_ORDER){switchWeapon(id);step(12);aiming=true;firing=true;fireEdge=true;step(10);firing=false;aiming=false;step(3);}
    for(const k of THROW_ORDER){inv.throw[k]=2;inv.thr=k;W.grenCd=0;throwStart();step(3);throwRelease();step(110);}
    PR.shards=500;openInventory();for(const it of SHOP)buyItem(it.k);dropWeapon('shotgun');closeInventory();
    render();updateHUD(.03);
    guestMsgs=out.slice(n);
    return kinds(guestMsgs);
  });
  T('tabelle/speichern als gast',()=>{const s=saveGame(true);return 'save='+s;});
  o.textContent=L.join('\n')+'\nJS-FEHLER:\n'+__err.join('\n');
},800));
