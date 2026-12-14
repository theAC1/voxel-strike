'use strict';
/* ---------------- Inventar-Bildschirm (Waffen, Rucksack, Fähigkeiten, Automat) ---------------- */
let invTab='weapons';
let invShop=false,invView='stats';

const INV_SYMBOLS={weapons:'arsenal',bag:'bag',perks:'star',shop:'loot',gear:'tool',drone:'drone',
  core:'crystal',exm:'map',exb:'wall',relics:'crown'};
const ITEM_SYMBOLS={ammo:'arsenal',med:'medkit',cell:'cell',frag:'atk',molotov:'fire',frost:'frost',
  mats:'wall',turret:'turret',weapon:'loot',glider:'move',drone:'drone'};
const PERK_SYMBOLS={vital:'pulse',armor:'def',regen:'heal',power:'atk',crit:'mark',hands:'bolt',boom:'fire',speed:'move',loot:'loot'};
const INV_TABS=[['weapons','Waffen'],['bag','Rucksack'],['perks','Fähigkeiten'],['shop','Automat']];
/* Weitere Reiter aus Modulen: INV_TABS.push(['id','Titel']) und INV_EXTRA.id={render(body), show()?, badge()?}.
   render füllt das übergebene Element; show entscheidet, ob der Reiter sichtbar ist; badge liefert eine Zahl/Text oder '' */
const INV_EXTRA={};
const _invTabOk=id=>id==='shop'?invShop:!(INV_EXTRA[id]&&INV_EXTRA[id].show&&!INV_EXTRA[id].show());
let _invEl=null,_invHead=null,_invBody=null,_invScrap=null,_invScrapReset=null;

function _invBtn(cls,text,fn,disabled){
  const b=el('button','inv-btn'+(cls?' '+cls:''),text);
  b.type='button';
  if(disabled)b.disabled=true;
  if(fn)b.addEventListener('click',fn);
  return b;
}
function _invKbd(k){return el('kbd','inv-kbd',k);}
function _invPips(n,max,wrapCls,pipCls){
  const w=el('span',wrapCls);
  for(let i=0;i<max;i++)w.append(el('i',pipCls+(i<n?' inv-on':'')));
  return w;
}

function initInventory(){
  if(_invEl)return;
  const menu=document.getElementById('menu');
  if(!menu)return;
  const sec=el('section','screen hidden inv-screen');
  sec.dataset.screen='inventory';
  const box=el('div');box.id='inv';
  _invHead=el('header','inv-head');
  _invBody=el('div','inv-body');
  _invBody.id='invBody';_invBody.setAttribute('role','tabpanel');_invBody.tabIndex=0;
  sec.setAttribute('aria-label','Inventar');
  box.append(_invHead,_invBody);
  sec.append(box);
  menu.append(sec);
  _invEl=box;
  /* Beim ersten Rendern ist der Bildschirm noch ausgeblendet. Nach dem Einblenden
     sowie bei einem Orientierungswechsel muss der gewählte Reiter sichtbar sein. */
  if(window.ResizeObserver)new ResizeObserver(_invRevealTab).observe(box);
  else window.addEventListener('resize',_invRevealTab);
}

function setInvTab(name){
  const ok=INV_TABS.some(t=>t[0]===name);
  invTab=!ok||!_invTabOk(name)?'weapons':name;
  renderInventory();
}

function renderInventory(){
  if(!_invEl)return;
  if(!INV_TABS.some(t=>t[0]===invTab)||!_invTabOk(invTab))invTab='weapons';
  const same=_invBody.dataset.tab===invTab&&currentScreen==='inventory';
  const scroll=same?_invBody.scrollTop:0,focus=same?document.activeElement:null;
  const action=focus&&_invEl.contains(focus)?focus.dataset.action:null;
  _invBody.dataset.tab=invTab;
  _invBody.setAttribute('aria-labelledby','invTab-'+invTab);
  _invScrap=null;_invScrapReset=null;
  _invEl.classList.toggle('inv-shop-mode',invTab==='shop');
  _invHeadRender();
  if(invTab==='weapons')_invWeapons();
  else if(invTab==='bag')_invBag();
  else if(invTab==='perks')_invPerks();
  else if(INV_EXTRA[invTab]){const w=el('div','inv-extra inv-x-'+invTab);INV_EXTRA[invTab].render(w);_invBody.replaceChildren(w);}
  else _invShop();
  _invBody.scrollTop=scroll;
  if(action){
    const target=[..._invBody.querySelectorAll('[data-action]')].find(b=>b.dataset.action===action&&!b.disabled);
    (target||_invBody).focus({preventScroll:true});
  }
}

/* ---------- Kopfzeile & Tabs ---------- */
function _invRevealTab(){
  const tabs=_invHead.querySelector('.inv-tabs'),active=tabs?.querySelector('.inv-active');
  if(!active||!_invHead.clientWidth)return;
  const row=tabs.parentElement;
  row.classList.toggle('inv-overflow',tabs.scrollWidth>row.clientWidth+1);
  const left=active.offsetLeft,right=left+active.offsetWidth;
  if(left<tabs.scrollLeft||right>tabs.scrollLeft+tabs.clientWidth)tabs.scrollLeft=left-(tabs.clientWidth-active.offsetWidth)/2;
  _invTabArrows(tabs);
}
function _invTabArrows(tabs){
  tabs.previousElementSibling.disabled=tabs.scrollLeft<1;
  tabs.nextElementSibling.disabled=tabs.scrollLeft+tabs.clientWidth>=tabs.scrollWidth-1;
}
function _invActivate(id){
  if(id!==invTab){sfx('ui');setInvTab(id);}
  _invHead.querySelector('.inv-active')?.focus({preventScroll:true});
}
function _invHeadRender(){
  const top=el('div','inv-top');

  /* Stufe & Erfahrung */
  const lvlBox=el('div','inv-lvlbox');
  lvlBox.append(el('div','inv-lvl','Stufe '+PR.lvl));
  const xpWrap=el('div','inv-xpwrap');
  const maxL=PR.lvl>=MAX_LEVEL,need=maxL?1:xpNeed(PR.lvl);
  const pct=maxL?100:clamp(need>0?PR.xp/need*100:0,0,100);
  const bar=el('div','inv-xpbar'),fill=el('i');
  fill.style.width=pct.toFixed(1)+'%';
  bar.append(fill);
  xpWrap.append(bar,el('div','inv-xptxt',maxL?'Maximalstufe':fmt(PR.xp)+' / '+fmt(need)+' EP'));
  lvlBox.append(xpWrap);

  /* Statuswerte: Leben, Schild, Splitter, Fähigkeitspunkte */
  const stats=el('div','inv-stats');
  const hpPill=el('div','inv-pill inv-hp');
  hpPill.append(el('span','inv-lbl','Leben'),el('b','',Math.max(0,Math.ceil(P.hp))+'/'+Math.round(maxHp())));
  const arPill=el('div','inv-pill inv-armor');
  arPill.append(el('span','inv-lbl','Schild'),el('b','',Math.max(0,Math.ceil(P.armor))+'/'+Math.round(maxArmor())));
  hpPill.title='Leben';arPill.title='Schild';
  const shPill=el('div','inv-pill inv-shards');
  shPill.title='Splitter';
  shPill.append(el('b','','◆ '+fmt(PR.shards)));
  const ptPill=el('button','inv-pill inv-pts'+(PR.pts>0?' inv-has':''));
  ptPill.type='button';
  ptPill.append(el('b','',String(PR.pts)),el('span','inv-lbl',PR.pts===1?'Punkt':'Punkte'));
  ptPill.setAttribute('aria-label','Fähigkeiten · '+PR.pts+(PR.pts===1?' Punkt':' Punkte')+' verfügbar');
  ptPill.addEventListener('click',()=>_invActivate('perks'));
  stats.append(hpPill,arPill,shPill,ptPill);

  /* Schliessen-Knopf mit Taste I */
  const closeBtn=el('button','inv-close');
  closeBtn.type='button';
  closeBtn.append('Schliessen',_invKbd('I'));
  closeBtn.setAttribute('aria-keyshortcuts','I Escape');
  closeBtn.addEventListener('click',closeInventory);

  top.append(lvlBox,stats,closeBtn);

  /* Tab-Leiste */
  const rail=el('div','inv-rail'),tabs=el('nav','inv-tabs');
  tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Inventarbereiche');
  const arrow=dir=>{
    const b=el('button','inv-arrow',dir<0?'‹':'›');
    b.type='button';
    b.setAttribute('aria-label',dir<0?'Vorherige Reiter anzeigen':'Weitere Reiter anzeigen');
    b.onclick=()=>{tabs.scrollLeft+=dir*tabs.clientWidth*.72;_invTabArrows(tabs);};
    return b;
  };
  rail.append(arrow(-1),tabs,arrow(1));
  tabs.addEventListener('scroll',()=>_invTabArrows(tabs),{passive:true});
  tabs.addEventListener('keydown',e=>{
    const all=[...tabs.children],i=all.indexOf(e.target),n=all.length;
    const to={ArrowLeft:(i+n-1)%n,ArrowRight:(i+1)%n,Home:0,End:n-1};
    if(i<0||!has(to,e.code))return;
    e.preventDefault();_invActivate(all[to[e.code]].dataset.tab);
  });
  for(const [id,label] of INV_TABS){
    if(!_invTabOk(id))continue;
    const tb=el('button','inv-tab'+(id==='shop'?' inv-tab-shop':'')+(invTab===id?' inv-active':''));
    tb.type='button';tb.id='invTab-'+id;tb.dataset.tab=id;
    tb.setAttribute('role','tab');tb.setAttribute('aria-selected',String(id===invTab));
    tb.tabIndex=id===invTab?0:-1;tb.setAttribute('aria-controls','invBody');
    tb.append(pixelIcon(INV_SYMBOLS[id]||'base'),label);
    if(id==='perks'&&PR.pts>0)tb.append(el('span','inv-badge',String(PR.pts)));
    const bd=INV_EXTRA[id]&&INV_EXTRA[id].badge?INV_EXTRA[id].badge():'';
    if(bd)tb.append(el('span','inv-badge',String(bd)));
    tb.addEventListener('click',()=>_invActivate(id));
    tabs.append(tb);
  }
  _invHead.replaceChildren(top,rail);
  _invRevealTab();
}

/* ---------- Tab: Waffen ---------- */
function _invStat(label,val,delta,lowerBetter=false){
  const s=el('div','inv-stat');
  s.append(el('span','',label),el('b','',val));
  if(Number.isFinite(delta)){
    const change=Math.round(delta*10)/10,better=lowerBetter?change<0:change>0;
    s.append(el('em',change===0?'':better?'inv-gain':'inv-loss',change===0?'±0':(change>0?'+':'')+change));
  }
  return s;
}
/* Vergleich und Vorschau verwenden dieselben Werte wie die Simulation.
   Eine Vorschau verändert weder die Ausrüstung noch den Splitterstand. */
function _invWeaponStats(w){
  const d=WEAPONS[w.id],st=wstat(w),melee=d.kind==='melee';
  const preview=invView==='upgrade'&&upgradeCost(w)!==null;
  const other=preview?{...w,lvl:w.lvl+1}:invView==='compare'&&w.id!==inv.cur?inv.weapons[inv.cur]:null;
  const ref=other&&wstat(other),rd=other&&WEAPONS[other.id];
  const comparable=ref&&!melee&&rd.kind!=='melee';
  const diff=(current,otherVal)=>preview?otherVal-current:current-otherVal;
  const stats=el('div','inv-wstats'+(melee?' inv-melee':''));
  const damage=Math.round(st.dmg),pellets=d.pellets||1;
  stats.append(_invStat('Schaden',pellets>1?pellets+' × '+damage:damage,
    ref?diff(damage*pellets,Math.round(ref.dmg)*(rd.pellets||1)):null));
  stats.append(_invStat('Pro Sek.',(1/d.cd).toFixed(1),ref?diff(1/d.cd,1/rd.cd):null));
  if(!melee){
    stats.append(
      _invStat('Magazin',(w.mag??st.mag)+' / '+st.mag,comparable?diff(st.mag,ref.mag):null),
      _invStat('Reserve',st.resMax===Infinity?'∞':(w.res??st.resMax)+' / '+st.resMax,
        comparable?diff(st.resMax,ref.resMax):null),
      _invStat('Nachladen',st.reload.toFixed(1)+' s',comparable?diff(st.reload,ref.reload):null,true)
    );
  }
  return stats;
}
function _invWeapons(){
  const tools=el('div','inv-views'),group=el('div','inv-switch');
  group.setAttribute('role','group');group.setAttribute('aria-label','Werte anzeigen');
  for(const [view,title] of [['stats','Werte'],['compare','Vergleich'],['upgrade','Vorschau']]){
    const b=_invBtn('',title,()=>{invView=view;renderInventory();});
    b.setAttribute('aria-pressed',String(view===invView));b.dataset.action=view;
    group.append(b);
  }
  const hint=invView==='compare'?'Vergleich mit '+WEAPONS[inv.cur].name+' · Gesamtschaden und Kapazität':
    invView==='upgrade'?'Nächste Stufe · Änderung von Gesamtschaden und Kapazität':
    Object.keys(inv.weapons).length+' von '+WEAPON_ORDER.length+' gefunden';
  tools.append(group,el('span','inv-view-hint',hint));
  const grid=el('div','inv-wgrid');
  for(const id of WEAPON_ORDER){
    const d=WEAPONS[id],w=inv.weapons[id];
    if(!w){
      const card=el('div','inv-wcard inv-locked');
      const head=el('div','inv-whead'),title=el('div','inv-wtitle');
      title.append(_invKbd(d.special?'✦':String(d.slot+1)),equipmentIcon(id),el('span','inv-wname',d.name));
      head.append(title);
      card.append(head,el('div','inv-locked-msg',d.special?'Expedition · Fundort ✦ auf der Feldkarte':'noch nicht gefunden'));
      grid.append(card);
      continue;
    }
    const rar=clamp(w.rar|0,0,RARITY.length-1),R=RARITY[rar];
    const lvl=clamp(w.lvl|0,0,UPGRADE_COST.length);
    const eq=inv.cur===id;
    const card=el('div','inv-wcard'+(eq?' inv-cur':''));
    card.dataset.weapon=id;
    card.style.setProperty('--rc',R.css);

    /* Kopf: Taste, Name, Seltenheit, Stufe */
    const head=el('div','inv-whead'),title=el('div','inv-wtitle');
    title.append(_invKbd(d.special?'✦':String(d.slot+1)),equipmentIcon(id),el('span','inv-wname',d.name),el('span','inv-wrar',R.name));
    const lvlEl=el('div','inv-wlvl');
    if(lvl>0)lvlEl.append(el('span','inv-wlvl-txt','+'+lvl));
    lvlEl.append(_invPips(lvl,UPGRADE_COST.length,'inv-pips','inv-pip'));
    head.append(title,lvlEl);
    card.append(head);

    if(d.special)card.append(el('div','inv-hint',d.desc));

    /* Zusatz (Affix) */
    if(w.affix&&AFFIX[w.affix]){
      const af=AFFIX[w.affix],box=el('div','inv-affix');
      box.append(pixelIcon('bolt'),el('b','',af.name),' – '+af.desc);
      card.append(box);
    }

    /* Werte */
    card.append(_invWeaponStats(w));

    /* Aktionen */
    const acts=el('div','inv-wacts');
    if(eq)acts.append(_invBtn('inv-equipped','Ausgerüstet',null,true));
    else acts.append(_invBtn('inv-pri','Ausrüsten',()=>{equipWeapon(id);renderInventory();}));

    const cost=upgradeCost(w);
    if(cost===null||cost===undefined){
      acts.append(_invBtn('','Max',null,true));
    }else{
      const ub=_invBtn('inv-cyan',undefined,()=>{upgradeWeapon(id);renderInventory();},PR.shards<cost);
      ub.append('Verbessern ',el('span','inv-shard','◆ '+fmt(cost)));
      ub.dataset.action='upgrade-'+id;
      ub.title=PR.shards<cost?'Es fehlen '+fmt(cost-PR.shards)+' Splitter':d.name+' auf +'+(lvl+1)+' verbessern';
      acts.append(ub);
    }

    if(canScrap(id)){
      acts.append(_invBtn('inv-ghost','Ablegen',()=>{dropWeapon(id);renderInventory();}));
      const sv=scrapValue(w);
      const sb=_invBtn('inv-danger',undefined,null,false);
      const fillScrap=()=>{
        sb.className='inv-btn inv-danger';
        sb.replaceChildren('Zerlegen ',el('span','inv-shard','+◆ '+fmt(sv)));
      };
      fillScrap();
      sb.addEventListener('click',()=>{
        if(_invScrap===id){
          _invScrap=null;_invScrapReset=null;
          scrapWeapon(id);renderInventory();
        }else{
          if(_invScrapReset)_invScrapReset();
          _invScrap=id;
          _invScrapReset=fillScrap;
          sb.className='inv-btn inv-confirm';
          sb.replaceChildren('Sicher?');
          sfx('ui');
        }
      });
      acts.append(sb);
    }
    acts.setAttribute('role','group');acts.setAttribute('aria-label',d.name);
    card.append(acts);
    grid.append(card);
  }
  _invBody.replaceChildren(tools,grid);
}

/* ---------- Tab: Rucksack ---------- */
function _invBag(){
  const wrap=el('div','inv-bag');
  const top=el('div','inv-bag-top');

  /* Wurfgegenstände */
  const thrSec=el('section','inv-sec');
  const thrHead=el('div','inv-sechead');
  const thrHint=el('div','inv-hint');
  if(isTouchActive())thrHint.append('Sorte hier auswählen');
  else thrHint.append(_invKbd('G'),' werfen · ',_invKbd('V'),' wechseln');
  thrHead.append(el('h3','inv-sectitle','Wurfgegenstände'),thrHint);
  const thrList=el('div','inv-list');
  for(const kind of THROW_ORDER){
    const t=THROW[kind],n=(inv.throw&&inv.throw[kind])||0,mx=throwMax(kind),sel=inv.thr===kind;
    const row=el('div','inv-row'+(sel?' inv-sel':''));
    row.style.setProperty('--tc',t.css);
    const info=el('div','inv-row-info');
    info.append(iconLabel('b','',t.name,ITEM_SYMBOLS[kind]));
    const cnt=el('span','inv-cnt'+(n?'':' inv-zero'),n+' / '+mx);
    const btn=sel
      ?_invBtn('inv-equipped','Ausgewählt',null,true)
      :_invBtn('',n?'Auswählen':'Leer',()=>{selectThrow(kind);renderInventory();},!n);
    row.append(info,cnt,btn);
    thrList.append(row);
  }
  thrSec.append(thrHead,thrList);

  /* Verbrauchsgüter */
  const useSec=el('section','inv-sec');
  const useHead=el('div','inv-sechead');
  useHead.append(el('h3','inv-sectitle','Verbrauchsgüter'));
  const useList=el('div','inv-list');
  const heal=mod('medHeal',50);
  const items=[
    ['Medikit','Heilt bis zu '+Math.round(heal)+' Leben',PR.med,medMax(),'H','#7dff8a','inv-pri',useMed,
      !heal?'Unwirksam':P.hp>=maxHp()&&P.burnT<=0&&P.poisonT<=0?'Leben voll':''],
    ['Schildzelle','+50 Schild',PR.cell,cellMax(),'J','#4fe3ff','inv-cyan',useCell,P.armor>=maxArmor()?'Schild voll':'']
  ];
  for(const [name,desc,n,mx,key,col,bcls,fn,reason] of items){
    const row=el('div','inv-row');
    row.style.setProperty('--tc',col);
    const info=el('div','inv-row-info');
    info.append(iconLabel('b','',name,key==='H'?'medkit':'cell'),el('span','',desc));
    const cnt=el('span','inv-cnt'+(n?'':' inv-zero'),n+' / '+mx);
    const blocked=!n?'Leer':reason||(PR.useCd>0&&NET.mode==='solo'?'Abklingzeit':'');
    const btn=_invBtn(blocked?'':bcls,blocked||'Benutzen',()=>{fn();renderInventory();},!!blocked);
    if(!blocked&&!isTouchActive())btn.append(_invKbd(key));
    row.append(info,cnt,btn);
    useList.append(row);
  }
  useSec.append(useHead,useList);
  top.append(thrSec,useSec);

  /* Baumaterial */
  const matSec=el('section','inv-sec');
  const matHead=el('div','inv-sechead');
  matHead.append(el('h3','inv-sectitle','Baumaterial'));
  const matGrid=el('div','inv-mats');
  for(const b of BUILD_LIST){
    const n=(inv.mats&&inv.mats[b])||0;
    const c=BLOCKS[b]?BLOCKS[b].col:[.5,.5,.5];
    const tile=el('div','inv-mat'+(n?'':' inv-zero'));
    const left=el('div','inv-mat-l');
    const sw=el('i','inv-swatch');
    sw.style.background='rgb('+Math.round(c[0]*255)+','+Math.round(c[1]*255)+','+Math.round(c[2]*255)+')';
    left.append(sw,el('span','',MAT_NAMES[b]||String(b)));
    tile.append(left,el('b','',fmt(n)));
    matGrid.append(tile);
  }
  if(!isVs()){
    const canCraft=()=>inv.mats[B.PLANK]>=2&&inv.mats[B.BRICK]>=1&&inv.mats[B.LAMP]<=997;
    const craft=_invBtn('inv-cyan','2 Laternen · 2 Holz + 1 Stein',()=>{
      if(!canCraft())return;
      inv.mats[B.PLANK]-=2;inv.mats[B.BRICK]--;addMat(B.LAMP,2);
      sfx('place');renderInventory();
    },!canCraft());
    craft.id='craftLantern';craft.prepend(pixelIcon('fire'));matHead.append(craft);
  }
  matSec.append(matHead,matGrid);
  if(rule('missions'))matSec.append(el('div','inv-hint','Laternen verhindern neue Streuner im Umkreis von 10 m. Wände blockieren den Schutz.'));


  /* Aktive Segen */
  const buffSec=el('section','inv-sec');
  const buffHead=el('div','inv-sechead');
  buffHead.append(el('h3','inv-sectitle','Aktive Segen'));
  const active=[];
  for(const id of Object.keys(BUFFS)){
    const rem=PR.buffs&&PR.buffs[id]>0?PR.buffs[id]:0;
    if(rem>0)active.push([id,BUFFS[id],rem]);
  }
  if(active.length){
    const bGrid=el('div','inv-buffs');
    for(const [,bf,rem] of active){
      const card=el('div','inv-buff');
      card.style.setProperty('--bc',bf.css);
      const info=el('div','inv-buff-info');
      info.append(iconLabel('b','',bf.name,'potion'),el('span','',bf.desc));
      const bar=el('div','inv-buff-bar'),fill=el('i');
      fill.style.width=clamp(rem/BUFF_TIME*100,0,100).toFixed(1)+'%';
      bar.append(fill);
      card.append(info,el('span','inv-buff-t',Math.ceil(rem)+' s'),bar);
      bGrid.append(card);
    }
    buffSec.append(buffHead,bGrid);
  }else{
    buffSec.append(buffHead,el('p','inv-empty','Schreine in der Welt verleihen Segen'));
  }

  wrap.append(top,matSec,buffSec);
  _invBody.replaceChildren(wrap);
}

/* ---------- Tab: Fähigkeiten ---------- */
function _invPerks(){
  const wrap=el('div','inv-perks');
  const ban=el('div','inv-banner'+(PR.pts>0?' inv-has':''));
  const msg=el('span');
  msg.append(el('b','',String(PR.pts)),PR.pts===1
    ?' Fähigkeitspunkt verfügbar – jede Stufe bringt einen Punkt'
    :' Fähigkeitspunkte verfügbar – jede Stufe bringt einen Punkt');
  ban.append(msg);
  wrap.append(ban);

  const list=el('div','inv-plist');
  for(const id of Object.keys(PERKS)){
    const p=PERKS[id],r=perk(id),maxed=r>=p.max,can=PR.pts>0&&!maxed;
    const row=el('div','inv-prow'+(maxed?' inv-pmax':''));
    const rank=el('div','inv-prank');
    rank.append(_invPips(r,p.max,'inv-ppips','inv-ppip'),el('span','inv-prank-num',r+'/'+p.max));
    const btn=_invBtn(can?'inv-pri inv-pbtn':'inv-pbtn','+',()=>{addPerk(id);renderInventory();},!can);
    btn.dataset.action='perk-'+id;btn.setAttribute('aria-label',p.name+' verbessern · '+r+' von '+p.max);
    row.append(iconLabel('div','inv-pname',p.name,PERK_SYMBOLS[id]||'star'),el('div','inv-pdesc',p.desc),rank,btn);
    list.append(row);
  }
  wrap.append(list);
  _invBody.replaceChildren(wrap);
}

/* ---------- Tab: Automat ---------- */
function _invStock(k){
  if(k==='ammo'&&!canUseLoot({k:'ammo'}))return 'Kein Bedarf';
  if((k==='med'&&PR.med>=medMax())||(k==='cell'&&PR.cell>=cellMax())||
     (has(THROW,k)&&inv.throw[k]>=throwMax(k))||(k==='turret'&&inv.mats[B.TURRET]>=999)||
     (k==='mats'&&[B.PLANK,B.BRICK,B.METAL].every(b=>inv.mats[b]>=999)))return 'Voll';
  if((k==='glider'||k==='drone')&&inv.gear[k])return 'Im Besitz';
  return '';
}
function _invShop(){
  const wrap=el('div','inv-shop');
  const bar=el('div','inv-shop-bar');
  bar.append(el('span','inv-shop-title','Automat – Ausrüstung & Vorräte'),el('span','inv-shop-bal','◆ '+fmt(PR.shards)+' Splitter'));
  wrap.append(bar);

  const grid=el('div','inv-sgrid');
  for(const it of SHOP){
    const cost=priceOf(it),lock=mod('shopLock',null,it.k),stock=_invStock(it.k);
    const reason=lock?'Gesperrt':stock||(PR.shards<cost?'Fehlen ◆ '+fmt(cost-PR.shards):'');
    const can=!reason,inspect=it.k==='ammo'&&!lock&&!!stock;
    const card=el('div','inv-scard'+(can?'':' inv-cant'));
    const top=el('div','inv-scard-top');
    top.append(iconLabel('div','inv-sname',it.name,ITEM_SYMBOLS[it.k]||'loot'),el('div','inv-sdesc',lock||it.desc));
    const foot=el('div','inv-scard-foot');
    const buy=_invBtn(can?'inv-cyan':'',inspect?'Vorrat prüfen':reason||'Kaufen',()=>{
      if(inspect){
        _invActivate('weapons');
        toast('Kein Kauf nötig · alle Reserven voll oder unbegrenzt');
        return;
      }
      if(!_invStock(it.k)&&!mod('shopLock',null,it.k))buyItem(it.k);
      renderInventory();
    },!can&&!inspect);
    buy.dataset.action='buy-'+it.k;
    buy.setAttribute('aria-label',it.name+' · '+(inspect?'Vorrat prüfen':reason||'Kaufen für '+fmt(cost)+' Splitter'));
    foot.append(el('span','inv-sprice','◆ '+fmt(cost)),buy);
    card.append(top,foot);
    grid.append(card);
  }
  wrap.append(grid);
  _invBody.replaceChildren(wrap);
}
