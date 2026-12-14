'use strict';
window.isPointerLocked=()=>true;
window.addEventListener('load',()=>setTimeout(()=>{
  const lines=[];
  const T=(name,f)=>{try{f();lines.push('OK  '+name);}catch(e){lines.push('ERR '+name+' '+e.message);}};
  const ok=(v,m)=>{if(!v)throw Error(m);};
  const start=(seed,save)=>{beginRun(seed,save,'expedition');loadCb=null;enterPlay();};
  const aim=(x,y,z)=>{look={x,y,z,t:2};interact();};
  for(const seed of [111,2323,7777,816312])T('Vollständige Fundorte und Stollen · '+seed,()=>{
    start(seed);
    ok(WX===416&&WY===96&&SEA===25,'Abmessungen');
    const fs=[...FRONTIER.finds.values()];
    ok(FRONTIER.mines.length===4&&fs.filter(f=>f.y===7).length===4,'Minen');
    ok(fs.length===11&&new Set(fs.map(f=>f.id)).size===11,'Verteilung');
    for(const f of fs){
      ok(blocks[f.i]===B.CACHE&&solid(f.x,f.y-1,f.z)&&!getB(f.x,f.y+1,f.z),'Sockel '+f.id);
      ok(discoveryIcon(f.id).querySelector('svg')&&WEAPONS[f.id].model.length>=9,'Modell '+f.id);
    }
    for(const m of FRONTIER.mines){
      for(let k=0;k<18;k++){
        const z=m.z+k*m.dir;
        ok(solid(m.x,6,z)&&!getB(m.x,7,z)&&!getB(m.x,8,z),'Steg '+k);
      }
    }
  });
  T('Fahrstuhl hin und zurück, blockierter Ausstieg',()=>{
    const {x,y,z,dir}=FRONTIER.mines[0];
    Object.assign(P,{x:x+.5,y,z:z+.5,vy:-25});
    setBlock(x,8,z,B.PLANK);aim(x,y+1,z-dir);ok(P.y===y,'in Wand angekommen');
    setBlock(x,8,z,0);aim(x,y+1,z-dir);ok(P.y===7&&!P.vy,'Abfahrt');
    aim(x,8,z-dir);ok(P.y===y&&!P.vy,'Rückfahrt');
  });
  T('Nur vor Ort und nur einmal, Speichern und Laden',()=>{
    const fs=[...FRONTIER.finds.values()];
    for(const {x,y,z,id,i} of fs){
      request('recover',{i});ok(!inv.weapons[id],'Fernzugriff '+id);
      Object.assign(P,{x:x+.5,y,z:z+1.5});aim(x,y,z);
      ok(inv.weapons[id]&&inv.cur===id&&blocks[i]===B.SPENT,'Aufnahme '+id);
      const shards=PR.shards;request('recover',{i});ok(PR.shards===shards,'Doppelbonus');
    }
    for(const id of WEAPON_ORDER)if(!inv.weapons[id])inv.weapons[id]=newWeapon(id,0);
    const save=JSON.parse(JSON.stringify(snapshotGame()));
    ok(validSave(save),'Speichergrenze');start(save.seed,save);
    ok(fs.every(f=>inv.weapons[f.id]&&blocks[f.i]===B.SPENT&&FRONTIER.finds.get(f.i)?.id===f.id),'Wiederherstellung');
  });
  T('Alle 22 Einträge im schnellen Netzwerkpaket',()=>{
    const prev=NET.ws,cur=inv.cur;let packet;
    NET.ws={readyState:1,send:t=>packet=JSON.parse(t)};
    const o={};NET.players.set(99,o);
    try{
      for(const id of WEAPON_ORDER){
        inv.cur=id;sendFastTick();packet.p[0]=99;packet.p.length=7;clientOnFast(packet);
        ok(o.w===id&&o.fl===playerFlags(),'Übertragung '+id);
      }
    }finally{NET.ws=prev;NET.players.delete(99);inv.cur=cur;}
  });
  T('Vorschauwelt bleibt 352 × 352 × 64',()=>{
    newRun(333,352,true);fire('start',false);setBlock(340,59,340,B.LAMP);
    const d=snapshotGame();start(816312);start(d.seed,d);
    ok(WX===352&&WY===64&&SEA===13&&!FRONTIER.finds.size&&!FRONTIER.mines.length&&getB(340,59,340)===B.LAMP,'alte Welt');
  });
  document.getElementById('__out').textContent=lines.join('\n')+'\nJS-FEHLER:\n'+__err.join('\n');
},800));
