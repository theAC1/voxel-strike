'use strict';
/* ---------------- Fortschritt: Stufen, Fähigkeiten, Splitter, Waffen-Verbesserung, Segen, Automat ----------------
   Der Fortschritt gehört dem einzelnen Spieler (auch im Mehrspieler) und wird mit dem Spielstand gesichert. */
let invOpen=false;                       /* Inventar-Bildschirm ist offen */
const perk=k=>PR.perks[k]|0;
const buffOn=k=>PR.buffs[k]>0;
const maxHp=()=>Math.max(1,Math.round(mod('maxHp',100+15*perk('vital'))));
const maxArmor=()=>Math.max(0,Math.round(mod('maxArmor',100+20*perk('armor'))));
const throwMax=k=>has(THROW,k)?Math.round(mod('throwMax',THROW[k].max+perk('boom'),k)):0;
const boomMul=()=>mod('boomMul',1+.12*perk('boom'));
const dashCdMax=()=>mod('dashCd',2.2*(1-.1*perk('speed'))*(buffOn('haste')?.5:1));
const medMax=()=>Math.round(mod('medMax',MAX_MED)),cellMax=()=>Math.round(mod('cellMax',MAX_CELL));
/* Preis am Automaten: Modusregel und Module (Relikte, Klassen) rechnen mit */
const priceOf=it=>Math.max(1,Math.round(mod('price',it.cost*rule('priceMul'),it.k)));

function addShards(n){
  n=Math.round(mod('shardGain',n*(1+.15*perk('loot'))));
  if(!(n>0))return;
  PR.shards=Math.min(99999,PR.shards+n);
  popup('+'+n+' ◆','shard');sfx('shard');
}
function addThrow(k,n){inv.throw[k]=Math.min(throwMax(k),(inv.throw[k]|0)+n);}
function gainXp(n){
  n=mod('xpGain',n);
  if(PR.lvl>=MAX_LEVEL||!(n>0))return;
  PR.xp+=n;
  let up=0;
  while(PR.lvl<MAX_LEVEL&&PR.xp>=xpNeed(PR.lvl)){PR.xp-=xpNeed(PR.lvl);PR.lvl++;PR.pts++;up++;}
  if(PR.lvl>=MAX_LEVEL)PR.xp=0;
  if(!up)return;
  healPlayer(25);
  popup('STUFE '+PR.lvl+'  ·  Fähigkeitspunkt','lvl');
  toast(isTouchActive()?'Tippe auf INV und wähle eine Fähigkeit':'Stufe '+PR.lvl+' erreicht – im Inventar (I) wartet ein Fähigkeitspunkt');
  sfx('levelup');
  burst(P.x,P.y+1,P.z,[.72,.95,.23],24,4,[0,1,0],{em:1,grav:2});
}
function updateProgress(dt){
  PR.useCd-=dt;
  for(const k in PR.buffs){
    if(!(PR.buffs[k]>0))continue;
    PR.buffs[k]-=dt;
    if(PR.buffs[k]<=0){delete PR.buffs[k];if(has(BUFFS,k))popup(BUFFS[k].name+' endet','warn');}
  }
}
/* Segen eines Schreins: Effekt sehen alle, die Wirkung bekommt nur der Auslöser */
function onBuff(d){
  if(Number.isFinite(d.x+d.y+d.z)){
    burst(d.x,d.y+.6,d.z,[.75,.4,1],26,5,[0,1,0],{em:1,grav:-1});
    addLight(d.x,d.y+1,d.z,[.75,.4,1],16,.9);sfxAt('shrine',d.x,d.y,d.z,1.5);
  }
  if(d.to!==NET.id||!has(BUFFS,d.k))return;
  PR.buffs[d.k]=BUFF_TIME;
  sfx('buff');
  showBanner(BUFFS[d.k].name.toUpperCase(),BUFFS[d.k].desc+' · '+BUFF_TIME+' Sekunden',2800);
}
/* Fortschritt aus einem Spielstand – alle Werte werden geprüft */
function restoreProgress(pr){
  if(!pr||typeof pr!=='object'||Array.isArray(pr))return;
  PR.lvl=Math.max(1,saveCount(pr.lvl,MAX_LEVEL));
  const need=xpNeed(PR.lvl),xp=Math.max(0,saveNumber(pr.xp));
  PR.xp=PR.lvl===MAX_LEVEL?0:(xp<need?xp:need-1);
  PR.pts=saveCount(pr.pts,200);
  PR.perks={};
  if(pr.perks&&typeof pr.perks==='object')for(const k in PERKS)if(has(pr.perks,k))PR.perks[k]=saveCount(pr.perks[k],PERKS[k].max);
  PR.shards=saveCount(pr.shards,99999);PR.med=saveCount(pr.med);PR.cell=saveCount(pr.cell);
  PR.buffs={};
  if(pr.buffs&&typeof pr.buffs==='object')for(const k of Object.getOwnPropertyNames(BUFFS)){
    const t=clamp(saveNumber(pr.buffs[k]),0,BUFF_TIME);
    if(t>0)PR.buffs[k]=t;
  }
}

/* ---------- Waffen im Inventar ---------- */
const upgradeCost=w=>(w.lvl|0)>=UPGRADE_COST.length?null:Math.max(1,Math.round(mod('upgradeCost',UPGRADE_COST[w.lvl|0],w)));
const canScrap=id=>id!=='pick'&&id!=='pistol'&&has(inv.weapons,id);
function scrapValue(w){
  let v=SCRAP_VALUE[w.rar]||0;
  for(let i=0;i<(w.lvl|0)&&i<UPGRADE_COST.length;i++)v+=UPGRADE_COST[i]*.5;      /* halbe Verbesserungskosten zurück */
  return Math.round(v);
}
function equipWeapon(id){
  if(!has(inv.weapons,id)||P.dead)return false;
  switchWeapon(id);
  return true;
}
function upgradeWeapon(id){
  if(!has(inv.weapons,id))return false;
  const w=inv.weapons[id],c=upgradeCost(w);
  if(c===null||PR.shards<c){sfx('deny');return false;}
  PR.shards-=c;w.lvl=(w.lvl|0)+1;
  sfx('upgrade');toast(WEAPONS[id].name+' verbessert auf +'+w.lvl);
  return true;
}
function removeWeapon(id){
  delete inv.weapons[id];
  if(inv.cur===id){inv.cur='pistol';W.reloading=false;W.zoom=0;W.zlvl=0;W.switchT=.25;}
  if(inv.last===id)inv.last='pick';
}
function scrapWeapon(id){
  if(!canScrap(id)){sfx('deny');return false;}
  const v=scrapValue(inv.weapons[id]);
  removeWeapon(id);
  PR.shards=Math.min(99999,PR.shards+v);
  sfx('buy');toast(WEAPONS[id].name+' zerlegt: +'+v+' Splitter');
  return true;
}
/* Ablegen: die Waffe fliegt als Beute vor die Füsse (z. B. für Mitspieler) */
function dropWeapon(id){
  if(!canScrap(id)||P.dead){sfx('deny');return false;}
  const w=inv.weapons[id];
  computeViewBasis();
  request('drop',{w:{id:w.id,rar:w.rar,affix:w.affix,lvl:w.lvl|0},p:[r2(P.x+viewDir[0]*.8),r2(P.y+1.2),r2(P.z+viewDir[2]*.8)],
    v:[r2(viewDir[0]*4.5),0,r2(viewDir[2]*4.5)]});
  removeWeapon(id);
  sfx('throw');
  return true;
}

/* ---------- Fähigkeiten und Verbrauchsgüter ---------- */
function addPerk(k){
  if(!has(PERKS,k)||PR.pts<=0||perk(k)>=PERKS[k].max){sfx('deny');return false;}
  PR.pts--;PR.perks[k]=perk(k)+1;
  if(k==='vital')healPlayer(15);
  if(k==='armor')P.armor=Math.min(maxArmor(),P.armor+20);
  sfx('perk');
  return true;
}
function useMed(){
  if(P.dead||PR.useCd>0)return false;
  if(PR.med<=0){popup('Kein Medikit','warn');sfx('empty');return false;}
  if(P.hp>=maxHp()&&P.burnT<=0&&P.poisonT<=0){popup('Leben ist voll','warn');return false;}
  PR.med--;PR.useCd=.8;
  const hl=mod('medHeal',50);
  if(!(hl>0)){PR.med++;PR.useCd=0;popup('Medikits wirken nicht','warn');return false;}
  healPlayer(hl);P.burnT=0;P.poisonT=0;
  fire('medUsed',hl);
  popup('+'+Math.round(hl)+' LP','heal');sfx('med');
  return true;
}
function useCell(){
  if(P.dead||PR.useCd>0)return false;
  if(PR.cell<=0){popup('Keine Schildzelle','warn');sfx('empty');return false;}
  if(P.armor>=maxArmor()){popup('Schild ist voll','warn');return false;}
  PR.cell--;PR.useCd=.8;
  P.armor=Math.min(maxArmor(),P.armor+50);
  popup('+50 Schild','armor');sfx('cell');
  return true;
}
function selectThrow(k){
  if(!has(THROW,k))return false;
  if(inv.thr!==k){inv.thr=k;sfx('ui');}
  return true;
}

/* ---------- Automat ---------- */
function buyItem(k){
  const it=SHOP.find(q=>q.k===k);
  if(!it||P.dead)return false;
  const cost=priceOf(it);
  if(PR.shards<cost){sfx('deny');toast('Zu wenig Splitter');return false;}
  const full=what=>{sfx('deny');toast(what+': mehr kannst du nicht tragen');return false;};
  switch(k){
    case 'ammo':for(const id in inv.weapons)addAmmo(inv.weapons[id],2.5);break;
    case 'med':if(PR.med>=medMax())return full('Medikits');PR.med++;break;
    case 'cell':if(PR.cell>=cellMax())return full('Schildzellen');PR.cell++;break;
    case 'frag':case 'molotov':case 'frost':if((inv.throw[k]|0)>=throwMax(k))return full(THROW[k].name);addThrow(k,1);break;
    case 'mats':addMat(B.PLANK,20);addMat(B.BRICK,10);addMat(B.METAL,4);break;
    case 'turret':addMat(B.TURRET,1);break;
    case 'weapon':{
      const w=rollWeapon('shop',.3).w;
      applyWeaponLoot(w);toast('Waffenkiste: '+weaponLabel(w));
      break;
    }
    default:if(!has(BUY,k)||!BUY[k]())return false;              /* Artikel aus Modulen */
  }
  PR.shards-=cost;
  sfx('buy');
  return true;
}
