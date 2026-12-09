'use strict';
/* ---------------- Inventar-Bildschirm (Waffen, Rucksack, Fähigkeiten, Automat) ---------------- */
let invTab='weapons';
let invShop=false;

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
  box.append(_invHead,_invBody);
  sec.append(box);
  menu.append(sec);
  _invEl=box;
}

function setInvTab(name){
  const ok=INV_TABS.some(t=>t[0]===name);
  invTab=!ok||!_invTabOk(name)?'weapons':name;
  renderInventory();
}

function renderInventory(){
  if(!_invEl)return;
  if(!_invTabOk(invTab))invTab='weapons';
  _invScrap=null;_invScrapReset=null;
  _invEl.classList.toggle('inv-shop-mode',invTab==='shop');
  _invHeadRender();
  if(invTab==='weapons')_invWeapons();
  else if(invTab==='bag')_invBag();
  else if(invTab==='perks')_invPerks();
  else if(INV_EXTRA[invTab]){const w=el('div','inv-extra inv-x-'+invTab);INV_EXTRA[invTab].render(w);_invBody.replaceChildren(w);}
  else _invShop();
}

/* ---------- Kopfzeile & Tabs ---------- */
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
  const shPill=el('div','inv-pill inv-shards');
  shPill.append(el('b','','◆ '+fmt(PR.shards)));
  const ptPill=el('button','inv-pill inv-pts'+(PR.pts>0?' inv-has':''));
  ptPill.type='button';
  ptPill.append(el('b','',String(PR.pts)),el('span','inv-lbl',PR.pts===1?'Punkt':'Punkte'));
  ptPill.addEventListener('click',()=>{sfx('ui');setInvTab('perks');});
  stats.append(hpPill,arPill,shPill,ptPill);

  /* Schliessen-Knopf mit Taste I */
  const closeBtn=el('button','inv-close');
  closeBtn.type='button';
  closeBtn.append('Schliessen',_invKbd('I'));
  closeBtn.addEventListener('click',()=>{sfx('ui');closeInventory();});

  top.append(lvlBox,stats,closeBtn);

  /* Tab-Leiste */
  const tabs=el('nav','inv-tabs');
  for(const [id,label] of INV_TABS){
    if(!_invTabOk(id))continue;
    const tb=el('button','inv-tab'+(id==='shop'?' inv-tab-shop':'')+(invTab===id?' inv-active':''));
    tb.type='button';
    tb.append(label);
    if(id==='perks'&&PR.pts>0)tb.append(el('span','inv-badge',String(PR.pts)));
    const bd=INV_EXTRA[id]&&INV_EXTRA[id].badge?INV_EXTRA[id].badge():'';
    if(bd)tb.append(el('span','inv-badge',String(bd)));
    tb.addEventListener('click',()=>{if(invTab!==id){sfx('ui');setInvTab(id);}});
    tabs.append(tb);
  }
  _invHead.replaceChildren(top,tabs);
}

/* ---------- Tab: Waffen ---------- */
function _invStat(label,val){
  const s=el('div','inv-stat');
  s.append(el('span','',label),el('b','',val));
  return s;
}
function _invWeapons(){
  const grid=el('div','inv-wgrid');
  for(const id of WEAPON_ORDER){
    const d=WEAPONS[id],w=inv.weapons[id];
    if(!w){
      const card=el('div','inv-wcard inv-locked');
      const head=el('div','inv-whead'),title=el('div','inv-wtitle');
      title.append(_invKbd(String(d.slot+1)),el('span','inv-wname',d.name));
      head.append(title);
      card.append(head,el('div','inv-locked-msg','noch nicht gefunden'));
      grid.append(card);
      continue;
    }
    const rar=clamp(w.rar|0,0,RARITY.length-1),R=RARITY[rar];
    const lvl=clamp(w.lvl|0,0,UPGRADE_COST.length);
    const st=wstat(w),melee=d.kind==='melee',eq=inv.cur===id;
    const card=el('div','inv-wcard'+(eq?' inv-cur':''));
    card.style.setProperty('--rc',R.css);

    /* Kopf: Taste, Name, Seltenheit, Stufe */
    const head=el('div','inv-whead'),title=el('div','inv-wtitle');
    title.append(_invKbd(String(d.slot+1)),el('span','inv-wname',d.name),el('span','inv-wrar',R.name));
    const lvlEl=el('div','inv-wlvl');
    if(lvl>0)lvlEl.append(el('span','inv-wlvl-txt','+'+lvl));
    lvlEl.append(_invPips(lvl,UPGRADE_COST.length,'inv-pips','inv-pip'));
    head.append(title,lvlEl);
    card.append(head);

    /* Zusatz (Affix) */
    if(w.affix&&AFFIX[w.affix]){
      const af=AFFIX[w.affix],box=el('div','inv-affix');
      box.append(el('b','',af.name),' – '+af.desc);
      card.append(box);
    }

    /* Werte */
    const stats=el('div','inv-wstats'+(melee?' inv-melee':''));
    const dmgTxt=d.pellets>1?d.pellets+' × '+fmt(st.dmg):fmt(st.dmg);
    stats.append(_invStat('Schaden',dmgTxt),_invStat(melee?'Schläge/s':'Schuss/s',(1/d.cd).toFixed(1)+' /s'));
    if(!melee){
      const curMag=w.mag!==undefined?w.mag:st.mag;
      const resTxt=d.res===Infinity?'∞':(w.res!==undefined?w.res:st.resMax)+' / '+st.resMax;
      stats.append(
        _invStat('Magazin',curMag+' / '+st.mag),
        _invStat('Reserve',resTxt),
        _invStat('Nachladen',st.reload.toFixed(1)+' s')
      );
    }
    card.append(stats);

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
      acts.append(ub);
    }

    if(canScrap(id)){
      acts.append(el('span','inv-spacer'));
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
    card.append(acts);
    grid.append(card);
  }
  _invBody.replaceChildren(grid);
}

/* ---------- Tab: Rucksack ---------- */
function _invBag(){
  const wrap=el('div','inv-bag');
  const top=el('div','inv-bag-top');

  /* Wurfgegenstände */
  const thrSec=el('section','inv-sec');
  const thrHead=el('div','inv-sechead');
  const thrHint=el('div','inv-hint');
  thrHint.append(_invKbd('G'),' werfen · ',_invKbd('V'),' wechseln');
  thrHead.append(el('h3','inv-sectitle','Wurfgegenstände'),thrHint);
  const thrList=el('div','inv-list');
  for(const kind of THROW_ORDER){
    const t=THROW[kind],n=(inv.throw&&inv.throw[kind])||0,mx=throwMax(kind),sel=inv.thr===kind;
    const row=el('div','inv-row'+(sel?' inv-sel':''));
    row.style.setProperty('--tc',t.css);
    const info=el('div','inv-row-info');
    info.append(el('b','',t.name));
    const cnt=el('span','inv-cnt'+(n?'':' inv-zero'),n+' / '+mx);
    const btn=sel
      ?_invBtn('inv-equipped','Ausgewählt',null,true)
      :_invBtn('','Auswählen',()=>{selectThrow(kind);renderInventory();});
    row.append(info,cnt,btn);
    thrList.append(row);
  }
  thrSec.append(thrHead,thrList);

  /* Verbrauchsgüter */
  const useSec=el('section','inv-sec');
  const useHead=el('div','inv-sechead');
  useHead.append(el('h3','inv-sectitle','Verbrauchsgüter'));
  const useList=el('div','inv-list');
  const items=[
    ['Medikit','Heilt 50 Leben',PR.med,medMax(),'H','#7dff8a','inv-pri',useMed],
    ['Schildzelle','+50 Schild',PR.cell,cellMax(),'J','#4fe3ff','inv-cyan',useCell]
  ];
  for(const [name,desc,n,mx,key,col,bcls,fn] of items){
    const row=el('div','inv-row');
    row.style.setProperty('--tc',col);
    const info=el('div','inv-row-info');
    info.append(el('b','',name),el('span','',desc));
    const cnt=el('span','inv-cnt'+(n?'':' inv-zero'),n+' / '+mx);
    const btn=_invBtn(n>0?bcls:'',undefined,()=>{fn();renderInventory();},n<=0);
    btn.append('Benutzen ',_invKbd(key));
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
  matSec.append(matHead,matGrid);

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
      info.append(el('b','',bf.name),el('span','',bf.desc));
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
    row.append(el('div','inv-pname',p.name),el('div','inv-pdesc',p.desc),rank,btn);
    list.append(row);
  }
  wrap.append(list);
  _invBody.replaceChildren(wrap);
}

/* ---------- Tab: Automat ---------- */
function _invShop(){
  const wrap=el('div','inv-shop');
  const bar=el('div','inv-shop-bar');
  bar.append(el('span','inv-shop-title','Automat – Ausrüstung & Vorräte'),el('span','inv-shop-bal','◆ '+fmt(PR.shards)+' Splitter'));
  wrap.append(bar);

  const grid=el('div','inv-sgrid');
  for(const it of SHOP){
    const cost=priceOf(it),lock=mod('shopLock',null,it.k),can=PR.shards>=cost&&!lock;
    const card=el('div','inv-scard'+(can?'':' inv-cant'));
    const top=el('div','inv-scard-top');
    top.append(el('div','inv-sname',it.name),el('div','inv-sdesc',lock||it.desc));
    const foot=el('div','inv-scard-foot');
    foot.append(
      el('span','inv-sprice','◆ '+fmt(cost)),
      _invBtn(can?'inv-cyan':'','Kaufen',()=>{buyItem(it.k);renderInventory();},!can)
    );
    card.append(top,foot);
    grid.append(card);
  }
  wrap.append(grid);
  _invBody.replaceChildren(wrap);
}
