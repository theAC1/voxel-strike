'use strict';
/* Die Sammlung benutzt die Originalmodelle der Spielwelt. Entwürfe ändern die Auswahl
   erst beim Anlegen. Ein neuer Bildaufbau ist nur nach einer Interaktion nötig. */
const STUDIO={helms:false,book:false,choice:null,angle:0,tilt:0,pointer:null,dirty:true};
function studioSelect(helms,book=false){
  STUDIO.helms=helms;STUDIO.book=book;
  STUDIO.angle=helms?-.52:1.22;
  STUDIO.tilt=helms?.16:.24;
  if(book){STUDIO.angle=-.46;STUDIO.tilt=.12;}
  const id=helms?COS.helm:COS.wskin;
  STUDIO.choice=(helms?HELM_STYLES:WEAPON_SKINS).find(s=>s.id===id);
  renderSkinsScreen();
  const scroller=UI.skinGunGrid.parentElement;
  scroller.scrollTop=0;
}
function renderSkinsScreen(){
  const h=STUDIO.helms,sel=STUDIO.choice||(STUDIO.choice=WEAPON_SKINS[0]);
  const equipped=h?COS.helm:COS.wskin,open=h?cosHelmOpen(sel):cosSkinOpen(sel);
  UI.skinHelmGrid.classList.toggle('hidden',!h);
  const book=STUDIO.book;
  UI.bookPanel.classList.toggle('hidden',!book);
  UI.skinApply.classList.toggle('hidden',book);
  UI.bookPhase.classList.add('hidden');
  UI.skinCreatures.setAttribute('aria-pressed',String(book));
  UI.skinGunGrid.classList.toggle('hidden',h||book);
  UI.skinModel.classList.toggle('hidden',h||book);
  UI.skinGuns.setAttribute('aria-pressed',String(!h&&!book));
  UI.skinHelms.setAttribute('aria-pressed',String(h));
  if(book){bookRender();return;}
  UI.skinShop.style.removeProperty('--stage');
  UI.skinTitle.textContent=sel.name;
  UI.skinHint.textContent=open?(h?'Sichtbar im Mehrspieler':'Sichtbar in deiner Hand'):sel.desc;
  UI.skinApply.disabled=!open||sel.id===equipped;
  UI.skinApply.textContent=!open?'Gesperrt':sel.id===equipped?'Angelegt':'Anlegen';
  UI.skinStats.textContent=fmt(COS.stats.kills)+' Kills · '+fmt(COS.stats.heads)+' Kopftreffer · '+fmt(COS.stats.wins)+' PvP-Siege · Welle '+COS.stats.waves+' · '+fmt(COS.stats.routes)+' Echo-Routen';
  for(const [items,grid,unlocked,active] of [[WEAPON_SKINS,UI.skinGunGrid,cosSkinOpen,COS.wskin],[HELM_STYLES,UI.skinHelmGrid,cosHelmOpen,COS.helm]]){
    grid.replaceChildren();
    for(const [i,item] of items.entries()){
      const own=unlocked(item),cur=item.id===active;
      const btn=el('button','skin-card'+(cur?' cur':'')+(own?'':' locked'));
      btn.type='button';btn.setAttribute('aria-pressed',String(item===sel));
      const thumb=el('i','skin-thumb');
      thumb.style.backgroundPosition=(100*i/6)+'% '+(grid===UI.skinHelmGrid?'100%':'0%');
      thumb.setAttribute('aria-hidden','true');
      const info=el('div','skin-info');
      const sub=el('span','',cur?'Angelegt':own?'Freigeschaltet':item.desc);
      if(cur||!own)sub.prepend(pixelIcon(cur?'check':'lock'));
      info.append(el('b','',item.name),sub);
      btn.append(thumb,info);
      btn.addEventListener('click',()=>{
        sfx('ui');STUDIO.choice=item;renderSkinsScreen();
        grid.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
      });
      grid.append(btn);
    }
  }
  STUDIO.dirty=true;
}
function initStudio(){
  initBook();
  UI.skinGuns.prepend(pixelIcon('arsenal'));
  UI.skinHelms.prepend(pixelIcon('helm'));
  UI.skinCreatures.prepend(pixelIcon('creature'));
  for(const btn of [UI.skinRotateLeft,UI.skinRotateRight])
    btn.append(uiIcon('M4 9a8 8 0 1 1 1 9M4 4v6h6'));
  const c=UI.skinPreview;
  for(const id of WEAPON_ORDER)UI.skinModel.add(new Option(WEAPONS[id].name,id));
  UI.skinModel.value='rifle';
  UI.btnSkins.addEventListener('click',()=>{sfx('ui');showScreen('skins');studioSelect(false);});
  UI.skinGuns.addEventListener('click',()=>studioSelect(false));
  UI.skinHelms.addEventListener('click',()=>studioSelect(true));
  UI.skinApply.addEventListener('click',()=>{
    if(STUDIO.book)return;
    const s=STUDIO.choice,before=cosData();
    if(STUDIO.helms){
      if(!cosHelmOpen(s))return;
      COS.helm=s.id;
    }else{
      if(!cosSkinOpen(s))return;
      COS.wskin=s.id;
    }
    if(!cosSave()){Object.assign(COS,before);toast('Auswahl konnte nicht gespeichert werden');return;}
    if(STUDIO.helms&&NET.mode!=='solo')request('cos',{h:s.id});
    sfx('ui');renderSkinsScreen();
  });
  UI.skinModel.addEventListener('change',()=>{STUDIO.dirty=true;});
  function turn(a,b=0){
    STUDIO.angle+=a;
    STUDIO.tilt=clamp(STUDIO.tilt+b,-.86,.86);STUDIO.dirty=true;
  }
  UI.skinRotateLeft.addEventListener('click',()=>turn(-Math.PI/6));
  UI.skinRotateRight.addEventListener('click',()=>turn(Math.PI/6));
  c.addEventListener('keydown',e=>{
    const move={ArrowLeft:[-.22],ArrowRight:[.22],ArrowUp:[0,-.14],ArrowDown:[0,.14]}[e.key];
    if(move){e.preventDefault();turn(...move);}
  });
  c.addEventListener('pointerdown',e=>{
    if(!e.isPrimary)return;
    c.setPointerCapture(e.pointerId);
    STUDIO.pointer={id:e.pointerId,x:e.clientX,y:e.clientY};
  });
  c.addEventListener('pointermove',e=>{
    const p=STUDIO.pointer;
    if(!p||p.id!==e.pointerId)return;
    turn((e.clientX-p.x)*.015,(e.clientY-p.y)*.01);p.x=e.clientX;p.y=e.clientY;
  });
  c.addEventListener('lostpointercapture',()=>{STUDIO.pointer=null;});
  new ResizeObserver(()=>{STUDIO.dirty=true;}).observe(c);
}

/* Kamera und Licht sind vom Spiel unabhängig. Das Modell wird einmal in einen
   Ausschnitt der vorhandenen WebGL-Fläche gezeichnet und als Vorschau übernommen. */
function renderStudio(){
  if(!STUDIO.dirty||!STUDIO.choice)return;
  const out=UI.skinPreview,rect=out.getBoundingClientRect();
  if(rect.width<=0||rect.height<=0)return;
  const scale=Math.min(2,devicePixelRatio||1,canvas.width/rect.width,canvas.height/rect.height);
  const w=Math.max(2,Math.round(rect.width*scale)),h=Math.max(2,Math.round(rect.height*scale));
  const asp=w/h,selection=STUDIO.choice;
  batOpaque.n=batGlow.n=0;
  if(STUDIO.book)bookModel(asp);
  else if(STUDIO.helms){
    const uniform=COLORS[PROF.col]?.rgb||[.28,.46,.65];
    const dark=uniform.map(x=>x*.52);
    mBegin(batOpaque,0,-1.72*Math.min(asp,1),0,Math.min(asp,1),0);
    mBox(0,1.15,0,.62,.61,.4,uniform);
    mBox(0,1.416,0,.62,.126,.48,dark);
    for(let i=-1;i<=1;i+=2){
      mBox(i*.40,1.26,0,.235,.38,.405,dark);
      mBox(i*.40,1.382,0,.245,.13,.415,uniform);
    }
    playerHead(1,dark,[.86,.68,.52]);
    drawHelmet(selection.id,1);
  }else{
    const model=WEAPONS[UI.skinModel.value].model;
    let l=Infinity,r=-Infinity,t=-Infinity,b=Infinity;
    for(const p of model){
      l=Math.min(l,p[0]-p[5]/2);r=Math.max(r,p[0]+p[5]/2);
      b=Math.min(b,p[2]-p[4]/2);t=Math.max(t,p[2]+p[4]/2);
    }
    const k=Math.min(.78*asp/(r-l),.60/(t-b),1.42/(r-l));
    drawGunParts(batOpaque,model,0,-k*(t+b)*.5,-k*(l+r)*.5,[0,0,1],[1,0,0],[0,1,0],k,0,null,0,selection.col||{});
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.viewport(0,0,w,h);
  gl.depthMask(true);gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);
  gl.clearColor(0,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  const view=m4_mul(m4_translate(0,0,-2.6),m4_mul(m4_rotX(STUDIO.tilt),m4_rotY(STUDIO.angle)));
  const mvp=m4_mul(m4_perspective(.42,asp,.05,8),view);
  const u=progEnt.u;
  gl.useProgram(progEnt.p);
  gl.uniformMatrix4fv(u.uMVP,false,mvp);
  gl.uniform3f(u.uSunDir,-.49,.67,.56);gl.uniform3f(u.uSunCol,.71,.69,.67);
  gl.uniform3f(u.uAmb,.57,.64,.74);gl.uniform2f(u.uFog,6,10);gl.uniform3f(u.uCam,0,0,2.6);
  gl.uniform1i(u.uLightN,2);gl.uniform4f(u.uFlash,0,0,0,0);
  gl.uniform4fv(u.uLP,[.52,.41,-.65,1.4,-.85,.15,.72,1.7]);
  gl.uniform3fv(u.uLC,[.29,.58,1.1,1,.81,.46]);
  gl.uniform1f(u.uMode,0);
  drawBatch(batOpaque);
  if(batGlow.n){
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.depthMask(false);
    drawBatch(batGlow);gl.depthMask(true);gl.disable(gl.BLEND);
  }
  gl.bindVertexArray(null);
  if(out.width!==w)out.width=w;
  if(out.height!==h)out.height=h;
  out.getContext('2d').drawImage(canvas,0,canvas.height-h,w,h,0,0,w,h);
  STUDIO.dirty=false;
}
