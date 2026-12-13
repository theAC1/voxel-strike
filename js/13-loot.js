'use strict';
/* ---------------- Beute: Tabellen, Seltenheiten, Aufsammeln, Kisten ---------------- */
function rollRarity(src,luck){
  const w=LOOT_RARITY[src].slice(),m=w[0]*clamp(luck,0,.6);
  w[0]-=m;w[1]+=m*.6;w[2]+=m*.3;w[3]+=m*.1;
  return weightedIndex(w);
}
function rollWeapon(src,luck){
  const id=LOOT_WEAPONS[weightedIndex(LOOT_WEAPONS.map(w=>w[1]))][0],rar=rollRarity(src,luck);
  const affix=(rar>=2||(rar===1&&Math.random()<.3))?pickRandom(Object.keys(AFFIX)):null;
  return {k:'weapon',w:{id,rar,affix,lvl:0}};
}
function rollMisc(){
  const r=Math.random();
  if(r<.27)return {k:'ammo'};
  if(r<.43)return {k:'health'};
  if(r<.57)return {k:'armor'};
  if(r<.71)return {k:'mats',b:pickRandom([B.PLANK,B.PLANK,B.BRICK,B.BRICK,B.METAL,B.GLASS,B.LAMP,B.PAD]),n:5+((Math.random()*8)|0)};
  if(r<.74)return {k:'mats',b:B.TURRET,n:1};
  if(r<.84)return {k:'shard',n:3+((Math.random()*6)|0)};
  return {k:'grenade',t:r<.92?'frag':(r<.97?'molotov':'frost'),n:1};
}
/* Beute je Quelle. Glück steigt mit der Entfernung vom Startpunkt und der Welle */
function rollLoot(src,x,z){
  const luck=clamp(Math.hypot(x-WX/2,z-WZ/2)/170+G.wave*.015,0,.6),out=[];
  switch(src){
    case 'enemy':{const r=Math.random();if(r<.06)out.push(rollWeapon(src,luck));else if(r<.40)out.push(rollMisc());break;}
    case 'elite':out.push(rollWeapon(src,luck),rollMisc());break;
    case 'crate':if(Math.random()<.65)out.push(rollWeapon(src,luck));out.push({k:'ammo'},rollMisc());if(Math.random()<.5)out.push(rollMisc());break;
    case 'supply':out.push(rollWeapon(src,luck),{k:'ammo'},{k:'health'},rollMisc(),rollMisc());break;
    case 'boss':out.push(rollWeapon(src,luck),rollWeapon(src,luck),{k:'armor'},{k:'health'},{k:'ammo'},{k:'grenade',t:'frag',n:2},{k:'grenade',t:'molotov',n:2},{k:'mats',b:B.TURRET,n:1});break;
  }
  return out;
}
/* Authority: Gegenstände in die Welt werfen */
function spawnLoot(items,x,y,z){
  const l=items.map(it=>Object.assign({id:nextLootId++,x:r2(x),y:r2(y),z:r2(z),vx:r2(rr(-2.5,2.5)),vy:r2(rr(3,6)),vz:r2(rr(-2.5,2.5))},it));
  if(l.length)emitEv('lootAdd',{l});
}
function validLoot(it){
  if(!it||!Number.isFinite(it.id)||!Number.isFinite(it.x+it.y+it.z))return false;
  if(it.k==='weapon')return !!it.w&&has(WEAPONS,it.w.id)&&Number.isInteger(it.w.rar)&&it.w.rar>=0&&it.w.rar<RARITY.length;
  if(it.k==='mats')return BUILD_LIST.includes(it.b)&&it.n>0&&it.n<100;
  if(it.k==='shard')return it.n>0&&it.n<=200;
  if(it.k==='grenade')return it.t===undefined||has(THROW,it.t);
  return it.k==='ammo'||it.k==='health'||it.k==='armor'||mod('lootValid',false,it);
}
function onLootAdd(d){
  if(!Array.isArray(d.l))return;
  for(const it of d.l){
    if(!validLoot(it)||loot.some(q=>q.id===it.id))continue;
    loot.push(Object.assign({vx:0,vy:0,vz:0},it,{age:+it.age||0,rest:false,req:0}));
  }
}
function onLootDel(d){
  const l=loot.find(q=>q.id===d.id);
  if(!l)return;
  loot=loot.filter(q=>q!==l);
  if(d.by===NET.id)applyLoot(l);
}
function openCrate(x,y,z){
  if(getB(x,y,z)!==B.CRATE)return;
  emitEv('edits',{l:[bIdx(x,y,z),0]});
  spawnLoot(rollLoot('crate',x,z),x+.5,y+.5,z+.5);
  emitEv('fx',{k:'crate',x:x+.5,y:y+.5,z:z+.5});
}
const restsOn=(x,y,z)=>solid(x,y,z)||getB(x,y,z)===B.WATER;
function updateLoot(dt){
  const expired=[];
  for(const l of loot){
    l.age+=dt;l.req-=dt;
    if(!l.rest){
      l.vy-=18*dt;
      const nx=l.x+l.vx*dt,nz=l.z+l.vz*dt;
      if(solid(Math.floor(nx),Math.floor(l.y+.1),Math.floor(nz))){l.vx=0;l.vz=0;}else{l.x=nx;l.z=nz;}
      const ny=l.y+l.vy*dt;
      if(restsOn(Math.floor(l.x),Math.floor(ny),Math.floor(l.z))){if(l.vy<0){l.y=Math.floor(ny)+1;l.rest=true;}l.vy=0;}
      else l.y=ny;
    }else if(!restsOn(Math.floor(l.x),Math.floor(l.y-.1),Math.floor(l.z)))l.rest=false;
    if(l.age>LOOT_LIFE)expired.push(l.id);
    if(NET.headless||P.dead||l.age<.6||l.req>0||(l.no===NET.id&&l.age<6))continue;
    const dx=l.x-P.x,dy=l.y-P.y,dz=l.z-P.z,d2=dx*dx+dz*dz;
    if(l.k==='shard'&&d2<30&&d2>.3&&Math.abs(dy)<4){                 /* Splitter fliegen dem Spieler zu */
      const d=Math.sqrt(d2),k=Math.min(1,9*dt/d);
      l.x-=dx*k;l.z-=dz*k;l.y+=(P.y+.4-l.y)*Math.min(1,6*dt);l.rest=true;
    }
    if(d2<2.6&&dy>-1.5&&dy<2.2&&canUseLoot(l)){l.req=1;request('pick',{id:l.id});}
  }
  if(isAuth())for(const id of expired)emitEv('lootDel',{id,by:0});
}
function canUseLoot(l){
  const x=mod('lootCan',null,l);
  if(x!==null)return x;
  switch(l.k){
    case 'ammo':return Object.values(inv.weapons).some(w=>{const d=WEAPONS[w.id];return d.kind!=='melee'&&d.res!==Infinity&&w.res<wstat(w).resMax;});
    case 'health':return P.hp<maxHp()||PR.med<medMax();
    case 'armor':return P.armor<maxArmor()||PR.cell<cellMax();
    case 'grenade':{const t=l.t||'frag';return (inv.throw[t]|0)<throwMax(t);}
    default:return true;
  }
}
function addAmmo(w,mags){
  const d=WEAPONS[w.id];
  if(d.kind==='melee'||d.res===Infinity)return;
  const s=wstat(w);
  w.res=Math.min(s.resMax,w.res+Math.max(1,Math.round(s.mag*mags*(1+.15*perk('loot')))));
}
function weaponLabel(w){return RARITY[w.rar].name+' · '+WEAPONS[w.id].name+(w.lvl?' +'+w.lvl:'')+(w.affix?' ['+AFFIX[w.affix].name+']':'');}
function applyLoot(l){
  G.stats.looted++;
  if(mod('lootApply',false,l))return;
  switch(l.k){
    case 'weapon':applyWeaponLoot(l.w);break;
    case 'ammo':for(const id in inv.weapons)addAmmo(inv.weapons[id],1.5);popup('+Munition','ammo');sfx('pickup');break;
    case 'health':                                              /* bei vollem Leben wandert die Heilung als Medikit in den Rucksack */
      if(P.hp<maxHp()){healPlayer(35);popup('+35 LP','heal');}
      else{PR.med=Math.min(medMax(),PR.med+1);popup(isTouchActive()?'+Medikit':'+Medikit (H)','heal');}
      sfx('pickup');break;
    case 'armor':
      if(P.armor<maxArmor()){P.armor=Math.min(maxArmor(),P.armor+35);popup('+35 Schild','armor');}
      else{PR.cell=Math.min(cellMax(),PR.cell+1);popup(isTouchActive()?'+Schildzelle':'+Schildzelle (J)','armor');}
      sfx('pickup');break;
    case 'grenade':{
      const t=has(THROW,l.t)?l.t:'frag';
      addThrow(t,l.n||1);popup('+'+THROW[t].name,'ammo');sfx('pickup');break;
    }
    case 'shard':addShards(l.n|0);break;
    case 'mats':addMat(l.b,l.n);popup('+'+l.n+' '+MAT_NAMES[l.b],'mat');sfx('pickup');break;
  }
}
function applyWeaponLoot(lw){
  const own=inv.weapons[lw.id],name=WEAPONS[lw.id].name;
  if(!own){
    inv.weapons[lw.id]=newWeapon(lw.id,lw.rar,lw.affix,lw.lvl);
    popup('NEU: '+weaponLabel(lw),'r'+lw.rar);sfx(lw.rar>0?'rare':'pickup');
    if(inv.cur==='pistol'||inv.cur==='pick')switchWeapon(lw.id);
  }else if(lw.rar>own.rar){
    const n=newWeapon(lw.id,lw.rar,lw.affix,Math.max(own.lvl|0,lw.lvl|0));     /* Verbesserungsstufe bleibt erhalten */
    n.res=Math.min(wstat(n).resMax,own.res+n.res);
    inv.weapons[lw.id]=n;
    if(inv.cur===lw.id){W.reloading=false;W.switchT=.25;}
    popup('UPGRADE: '+weaponLabel(lw),'r'+lw.rar);sfx('rare');
  }else{
    addAmmo(own,1.5);popup('+Munition · '+name,'ammo');sfx('pickup');
    addShards(3+lw.rar*6);                                       /* doppelte Waffe wird zu Splittern */
  }
}
