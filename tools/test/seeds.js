window.isPointerLocked=()=>true;
window.addEventListener('load',()=>setTimeout(()=>{
  const o=document.getElementById('__out'),L=[];
  const step=(n,dt)=>{for(let i=0;i<n;i++){time+=dt||.033;simUpdate(dt||.033);}};
  for(const seed of [1,7,42,1234,99999,20261209,3141592,777777]){
    try{
      NET.mode='solo';NET.id=1;beginRun(seed,null);meshSome(3000,P.x,P.z);if(loadCb){const cb=loadCb;loadCb=null;cb();}else enterPlay();
      const c=new Array(8).fill(0);for(let i=0;i<biomeMap.length;i++)c[biomeMap[i]]++;
      let sh=0,ve=0;for(let i=0;i<blocks.length;i++){if(blocks[i]===B.SHRINE)sh++;else if(blocks[i]===B.VENDOR)ve++;}
      P.hp=1e6;G.interT=0;step(5);
      G.wave=11;G.queue=buildWaveQueue(12,1);G.spawnT=0;step(400);
      const stuck=enemies.filter(e=>!Number.isFinite(e.x+e.y+e.z)).length,vs={};for(const e of enemies)vs[e.v]=(vs[e.v]||0)+1;
      render();updateHUD(.03);
      /* Gewölbe (#11): vier je Welt, jedes mit Truhe; ihre Automaten (Vorratskammer) und Lampen zählen oben mit */
      let tr=0;for(const V of vaults)if(blocks[V.chest]===B.VCHEST)tr++;
      if(vaults.length!==4||tr!==4)throw new Error(vaults.length+' Gewölbe, '+tr+' Truhen');
      L.push('seed '+seed+': state='+state+' biome='+c.join('/')+' schrein='+sh+' automat='+ve+' gegner='+enemies.length+' varianten='+JSON.stringify(vs)+' NaN='+stuck+' welle='+G.wave+' lichter='+lamps.size+
        ' gewölbe='+vaults.map(V=>BIOMES[V.bio].name+' '+V.rooms.length).join(', '));
      state='menu';
    }catch(e){L.push('ERR seed '+seed+': '+e.message+' | '+String(e.stack).split('\n').slice(1,4).join(' < '));}
  }
  o.textContent=L.join('\n')+'\nJS-FEHLER:\n'+__err.join('\n');
},800));
