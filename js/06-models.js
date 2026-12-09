'use strict';
/* ---------------- Quader-Batches und Modelle (Gegner, Spieler, Waffen, Beute) ----------------
   Vertex = 10 Floats: Position, Normale, Farbe, Leuchtstärke */
const CUBE_FACES=[
  [[1,-1,1],[1,-1,-1],[1,1,-1],[1,1,1]],[[-1,-1,-1],[-1,-1,1],[-1,1,1],[-1,1,-1]],
  [[-1,1,1],[1,1,1],[1,1,-1],[-1,1,-1]],[[-1,-1,-1],[1,-1,-1],[1,-1,1],[-1,-1,1]],
  [[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]],[[-1,-1,-1],[-1,1,-1],[1,1,-1],[1,-1,-1]]
];
let batOpaque=null,batGlow=null,batShadow=null,batVM=null,batVMGlow=null;

function makeBatch(){
  const b={a:new Float32Array(240*512),n:0,vbo:gl.createBuffer(),vao:gl.createVertexArray()};
  gl.bindVertexArray(b.vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,b.vbo);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,40,0);
  gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.FLOAT,false,40,12);
  gl.enableVertexAttribArray(2);gl.vertexAttribPointer(2,4,gl.FLOAT,false,40,24);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,quadIBO);
  gl.bindVertexArray(null);
  return b;
}
function initBatches(){batOpaque=makeBatch();batGlow=makeBatch();batShadow=makeBatch();batVM=makeBatch();batVMGlow=makeBatch();}
function drawBatch(b){
  if(!b.n)return;
  const quads=b.n/40;
  ensureQuadIBO(quads);
  gl.bindVertexArray(b.vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,b.vbo);
  gl.bufferData(gl.ARRAY_BUFFER,b.a.subarray(0,b.n),gl.DYNAMIC_DRAW);
  gl.drawElements(gl.TRIANGLES,quads*6,gl.UNSIGNED_INT,0);
}
/* Quader aus Mittelpunkt und drei halben Achsenvektoren */
function boxAxes(bt,cx,cy,cz,ax,ay,az,bx,by,bz,dx,dy,dz,r,g,b,em){
  if(bt.n+240>bt.a.length){const na=new Float32Array(bt.a.length*2);na.set(bt.a);bt.a=na;}
  const a=bt.a;let n=bt.n;
  const la=1/(Math.hypot(ax,ay,az)||1),lb=1/(Math.hypot(bx,by,bz)||1),ld=1/(Math.hypot(dx,dy,dz)||1);
  for(let f=0;f<6;f++){
    const F=CUBE_FACES[f];let nx,ny,nz;
    if(f<2){const s=f===0?la:-la;nx=ax*s;ny=ay*s;nz=az*s;}
    else if(f<4){const s=f===2?lb:-lb;nx=bx*s;ny=by*s;nz=bz*s;}
    else{const s=f===4?ld:-ld;nx=dx*s;ny=dy*s;nz=dz*s;}
    for(let k=0;k<4;k++){
      const s=F[k];
      a[n++]=cx+ax*s[0]+bx*s[1]+dx*s[2];a[n++]=cy+ay*s[0]+by*s[1]+dy*s[2];a[n++]=cz+az*s[0]+bz*s[1]+dz*s[2];
      a[n++]=nx;a[n++]=ny;a[n++]=nz;a[n++]=r;a[n++]=g;a[n++]=b;a[n++]=em;
    }
  }
  bt.n=n;
}
/* Achsparalleler Quader */
function boxAA(bt,x,y,z,sx,sy,sz,col,em){boxAxes(bt,x,y,z,sx/2,0,0,0,sy/2,0,0,0,sz/2,col[0],col[1],col[2],em||0);}
/* Quader mit Gier- und Nickwinkel (z. B. entlang einer Flugrichtung) */
function boxYP(bt,cx,cy,cz,sx,sy,sz,col,yw,pt,em){
  const ct=Math.cos(yw),st=Math.sin(yw),cp=Math.cos(pt),sp=Math.sin(pt);
  boxAxes(bt,cx,cy,cz,ct*sx/2,0,-st*sx/2,sp*st*sy/2,cp*sy/2,sp*ct*sy/2,cp*st*sz/2,-sp*sz/2,cp*ct*sz/2,col[0],col[1],col[2],em||0);
}
function segBox(bt,x1,y1,z1,x2,y2,z2,w,col,em){
  const dx=x2-x1,dy=y2-y1,dz=z2-z1,L=Math.hypot(dx,dy,dz);
  if(L<.02)return;
  boxYP(bt,(x1+x2)/2,(y1+y2)/2,(z1+z2)/2,w,w,L,col,Math.atan2(dx,dz),-Math.asin(clamp(dy/L,-1,1)),em);
}
function outlineBox(bt,x,y,z,s,col,em){
  const w=.025,h=s/2,c=[x+.5,y+.5,z+.5];
  for(const a of [-1,1])for(const b of [-1,1]){
    boxAA(bt,c[0],c[1]+a*h,c[2]+b*h,s+w,w,w,col,em);
    boxAA(bt,c[0]+a*h,c[1],c[2]+b*h,w,s+w,w,col,em);
    boxAA(bt,c[0]+a*h,c[1]+b*h,c[2],w,w,s+w,col,em);
  }
}

/* ---------- Modell-Transformation: Position, Gierwinkel, Massstab, Trefferblitz ---------- */
const M={bt:null,x:0,y:0,z:0,c:1,s:0,k:1,fl:0};
function mBegin(bt,x,y,z,yawM,scale,flash){M.bt=bt;M.x=x;M.y=y;M.z=z;M.c=Math.cos(yawM);M.s=Math.sin(yawM);M.k=scale||1;M.fl=flash||0;}
function mBox(lx,ly,lz,sx,sy,sz,col,rx,em){
  const c=Math.cos(rx||0),s=Math.sin(rx||0),k=M.k,fl=em?0:M.fl;
  const hx=sx/2*k,hy=sy/2*k,hz=sz/2*k;
  boxAxes(M.bt,M.x+(lx*M.c+lz*M.s)*k,M.y+ly*k,M.z+(-lx*M.s+lz*M.c)*k,
    M.c*hx,0,-M.s*hx, s*hy*M.s,c*hy,s*hy*M.c, c*hz*M.s,-s*hz,c*hz*M.c,
    col[0]*(1-fl)+fl,col[1]*(1-fl)+fl*.3,col[2]*(1-fl)+fl*.3,em||0);
}
/* Gliedmasse, die an einem Drehpunkt hängt (rx < 0 = nach vorn) */
function mLimb(px,py,pz,sx,len,sz,col,rx,em){mBox(px,py-len/2*Math.cos(rx),pz-len/2*Math.sin(rx),sx,len,sz,col,rx,em);}

const COL={eye:[.05,.05,.06],hot:[1,.35,.1],acid:[.6,1,.2],red:[1,.15,.2],elite:[.8,.4,1],
  gunM:[.33,.35,.41],gunD:[.11,.11,.14],gunW:[.42,.30,.18],plasma:[.3,.95,1],white:[1,1,1],shadow:[.55,.55,.58]};
const TEAM_COLS=[[.2,.55,.95],[.95,.45,.2],[.3,.8,.4],[.85,.3,.8],[.9,.8,.25],[.3,.8,.8],[.9,.3,.4],[.6,.6,.9]];

function drawEnemy(e){
  const D=ENEMY[e.type],sc=(e.elite?1.2:1),fl=Math.min(1,(e.flash||0)*5);
  mBegin(batOpaque,e.x,e.y,e.z,e.yaw,sc,fl);
  ENEMY_DRAW[e.type](e,D);
  if(e.elite){mBox(-.3,D.hh/sc*.95,0,.12,.22,.12,COL.elite,0,1);mBox(.3,D.hh/sc*.95,0,.12,.22,.12,COL.elite,0,1);}
}
const ENEMY_DRAW={
  walker(e){
    const skin=[.36,.60,.30],shirt=[.20,.36,.44],pants=[.22,.22,.36],sw=Math.sin(e.phase)*.6,lu=(e.atk||0)*.5;
    mLimb(-.14,.75,0,.24,.75,.24,pants,sw);mLimb(.14,.75,0,.24,.75,.24,pants,-sw);
    mBox(0,1.1,0,.56,.7,.30,shirt,-lu*.4);
    const ap=-Math.PI/2+.12*Math.sin(e.phase*.7)-lu;
    mLimb(-.39,1.38,0,.2,.7,.2,skin,ap);mLimb(.39,1.38,0,.2,.7,.2,skin,ap+.15);
    mBox(0,1.70,.02,.5,.5,.5,skin);
    mBox(-.12,1.74,.26,.09,.09,.04,COL.eye);mBox(.12,1.74,.26,.09,.09,.04,COL.eye);
  },
  runner(e){
    const skin=[.72,.66,.52],rag=[.45,.20,.18],sw=Math.sin(e.phase)*.95;
    mLimb(-.11,.62,0,.18,.62,.18,rag,sw);mLimb(.11,.62,0,.18,.62,.18,rag,-sw);
    mBox(0,.92,.10,.42,.56,.26,skin,.45);
    mLimb(-.29,1.12,.16,.13,.66,.13,skin,.9-sw*.5);mLimb(.29,1.12,.16,.13,.66,.13,skin,.9+sw*.5);
    mBox(0,1.30,.30,.36,.36,.36,skin,.2);
    mBox(-.09,1.33,.49,.08,.06,.03,COL.red,0,1);mBox(.09,1.33,.49,.08,.06,.03,COL.red,0,1);
  },
  spitter(e){
    const skin=[.50,.56,.26],sack=[.66,.80,.30],sw=Math.sin(e.phase)*.5,pulse=.9+.1*Math.sin(time*5+e.id);
    mLimb(-.15,.68,0,.22,.68,.22,[.3,.32,.2],sw);mLimb(.15,.68,0,.22,.68,.22,[.3,.32,.2],-sw);
    mBox(0,1.0,0,.5,.62,.34,skin);
    mBox(0,1.05,-.26,.44*pulse,.5*pulse,.3,sack);
    mLimb(-.34,1.22,0,.14,.55,.14,skin,.2);mLimb(.34,1.22,0,.14,.55,.14,skin,-.2);
    mBox(0,1.50,.06,.56,.46,.50,skin);
    mBox(0,1.42,.32,.30,.16,.06,COL.acid,0,(e.atk||0)>.05?1:.6);
    mBox(-.14,1.60,.31,.08,.08,.03,COL.eye);mBox(.14,1.60,.31,.08,.08,.03,COL.eye);
  },
  bomber(e){
    const shell=[.30,.20,.20],sw=Math.sin(e.phase)*.9;
    const hot=e.fuse>0?(Math.sin(time*40)>0?1:.2):(.6+.4*Math.sin(time*6+e.id));
    mLimb(-.18,.4,0,.16,.4,.16,shell,sw);mLimb(.18,.4,0,.16,.4,.16,shell,-sw);
    const s=1+(e.fuse||0)*.35;
    mBox(0,.78,0,.72*s,.72*s,.72*s,shell);
    mBox(0,.78,0,.5*s,.78*s,.5*s,[1*hot,.35*hot,.1*hot],0,1);
    mBox(0,.78,0,.78*s,.3*s,.5*s,[1*hot,.35*hot,.1*hot],0,1);
    mBox(0,1.2*s,0,.1,.16,.1,COL.red,0,1);
  },
  drone(e){
    const hull=[.26,.28,.34],spin=time*18+e.id,bobY=.3+Math.sin(time*3+e.id)*.08;
    mBox(0,bobY,0,.5,.3,.5,hull);
    mBox(0,bobY,.26,.16,.14,.06,COL.red,0,1);
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2+Math.PI/4,ax=Math.cos(a)*.42,az=Math.sin(a)*.42;
      mBox(ax,bobY+.02,az,.1,.08,.1,hull);
      mBox(ax+Math.cos(spin+i)*.14,bobY+.12,az+Math.sin(spin+i)*.14,.3,.02,.06,[.6,.62,.7]);
    }
    mBox(0,bobY-.2,0,.12,.1,.12,COL.red,0,.8);
  },
  brute(e){
    const skin=[.44,.36,.40],arm=[.52,.40,.42],plate=[.30,.30,.34],sw=Math.sin(e.phase)*.45,lu=(e.atk||0);
    mLimb(-.26,1.05,0,.40,1.05,.42,[.26,.24,.30],sw);mLimb(.26,1.05,0,.40,1.05,.42,[.26,.24,.30],-sw);
    mBox(0,1.65,0,1.05,1.15,.62,skin,-lu*.3);
    mBox(0,2.0,-.2,.9,.5,.4,plate);
    mLimb(-.74,2.1,0,.42,1.25,.42,arm,-.3-lu*1.4+sw*.4);mLimb(.74,2.1,0,.42,1.25,.42,arm,-.3-lu*1.4-sw*.4);
    mBox(0,2.42,.12,.5,.46,.5,skin);
    mBox(-.12,2.46,.38,.1,.07,.03,COL.hot,0,1);mBox(.12,2.46,.38,.1,.07,.03,COL.hot,0,1);
  },
  boss(e){
    const skin=[.24,.22,.30],plate=[.36,.34,.44],sw=Math.sin(e.phase)*.4,lu=(e.atk||0),core=.7+.3*Math.sin(time*4);
    mLimb(-.45,1.7,0,.62,1.7,.66,[.18,.17,.24],sw);mLimb(.45,1.7,0,.62,1.7,.66,[.18,.17,.24],-sw);
    mBox(0,2.6,0,1.7,1.8,1.0,skin,-lu*.25);
    mBox(0,2.7,.5,.55,.55,.08,[1*core,.3*core,.6*core],0,1);
    mBox(-1.0,3.35,0,.7,.5,.9,plate);mBox(1.0,3.35,0,.7,.5,.9,plate);
    mLimb(-1.2,3.2,0,.6,1.9,.6,skin,-.25-lu*1.5+sw*.3);mLimb(1.2,3.2,0,.6,1.9,.6,skin,-.25-lu*1.5-sw*.3);
    mBox(0,3.85,.1,.8,.72,.8,skin);
    mBox(-.34,4.35,0,.14,.5,.14,plate,.3);mBox(.34,4.35,0,.14,.5,.14,plate,.3);
    mBox(-.2,3.92,.51,.16,.1,.03,[1,.2,.5],0,1);mBox(.2,3.92,.51,.16,.1,.03,[1,.2,.5],0,1);
  }
};

/* Mitspieler */
function drawRemotePlayer(p){
  const col=TEAM_COLS[p.id%TEAM_COLS.length],dark=[col[0]*.5,col[1]*.5,col[2]*.5],skin=[.86,.68,.52];
  const ym=p.yaw+Math.PI,down=p.fl&2,low=p.fl&1;
  if(down){mBegin(batOpaque,p.x,p.y+.2,p.z,ym,1,0);mBox(0,.1,-.5,.56,.3,1.5,dark);mBox(0,.15,.45,.46,.4,.46,skin);return;}
  mBegin(batOpaque,p.x,p.y,p.z,ym,1,0);
  const sw=Math.sin(p.phase||0)*.7,h=low?.55:1;
  mLimb(-.14,.75*h,0,.24,.75*h,.24,dark,sw);mLimb(.14,.75*h,0,.24,.75*h,.24,dark,-sw);
  mBox(0,.75*h+.35,0,.56,.7,.30,col);
  mLimb(-.39,.75*h+.63,0,.2,.66,.2,col,-1.2+p.pitch*.8);mLimb(.39,.75*h+.63,0,.2,.66,.2,col,-1.2+p.pitch*.8);
  mBox(0,.75*h+.95,0,.48,.48,.48,skin);
  mBox(0,.75*h+1.12,0,.52,.16,.52,dark);
  const w=WEAPONS[p.w];
  if(w)drawGunWorld(batOpaque,w,0,p.x,p.y+.75*h+.58,p.z,ym,p.pitch,1,.35);
}

/* ---------- Waffen ---------- */
function gunColor(key,rar){
  if(key==='a')return RARITY[rar].rgb;
  if(key==='g')return COL.plasma;
  return key==='w'?COL.gunW:(key==='d'?COL.gunD:COL.gunM);
}
function drawGunParts(bt,model,ox,oy,oz,F,R,U,k,rar){
  for(const p of model){
    const c=gunColor(p[6],rar),em=p[6]==='g'?1:0;
    boxAxes(bt,ox+(F[0]*p[0]+R[0]*p[1]+U[0]*p[2])*k,oy+(F[1]*p[0]+R[1]*p[1]+U[1]*p[2])*k,oz+(F[2]*p[0]+R[2]*p[1]+U[2]*p[2])*k,
      R[0]*p[3]/2*k,R[1]*p[3]/2*k,R[2]*p[3]/2*k,U[0]*p[4]/2*k,U[1]*p[4]/2*k,U[2]*p[4]/2*k,F[0]*p[5]/2*k,F[1]*p[5]/2*k,F[2]*p[5]/2*k,
      c[0],c[1],c[2],em);
  }
}
function drawGunWorld(bt,w,rar,x,y,z,yawM,pt,k,fwd){
  const cp=Math.cos(pt),sp=Math.sin(pt),sy=Math.sin(yawM),cy=Math.cos(yawM);
  const F=[sy*cp,sp,cy*cp],R=[cy,0,-sy],U=[-sy*sp,cp,-cy*sp];
  drawGunParts(bt,w.model,x+F[0]*fwd+R[0]*.3,y+F[1]*fwd,z+F[2]*fwd+R[2]*.3,F,R,U,k,rar);
}
function muzzleZ(w){let m=0;for(const p of w.model)m=Math.max(m,p[0]+p[5]/2);return m;}

/* Waffe in der Hand (Ego-Perspektive), wird nach dem Löschen des Tiefenpuffers gezeichnet */
let swayX=0,swayY=0;
function drawViewModel(){
  if(P.dead||state==='menu')return;
  const inst=inv.weapons[inv.cur];if(!inst)return;
  const w=WEAPONS[inst.id],hs=Math.hypot(P.vx,P.vz),amp=P.grounded?Math.min(1,hs/5):0;
  const zoomHide=w.zoom?W.zoom:0;
  if(zoomHide>.85||build.on)return;
  const sw=Math.max(0,W.switchT)/.25,rl=W.reloading?Math.sin(Math.PI*(1-W.reloadT/W.reloadMax)):0;
  let tp=-sw*.9-rl*.7+W.recoil*(w.kind==='melee'?0:.10)-(P.sprinting?.12:0),ty=(P.sprinting&&!firing?.35:0)*(1-zoomHide);
  if(w.kind==='melee')tp+=-Math.sin(W.swing*Math.PI)*1.1+.25;
  const ct=Math.cos(tp),st=Math.sin(tp),cyw=Math.cos(ty),syw=Math.sin(ty);
  let F=[viewDir[0]*ct+upV[0]*st,viewDir[1]*ct+upV[1]*st,viewDir[2]*ct+upV[2]*st];
  const U=[upV[0]*ct-viewDir[0]*st,upV[1]*ct-viewDir[1]*st,upV[2]*ct-viewDir[2]*st];
  const R=[rightV[0]*cyw+F[0]*syw,rightV[1]*cyw+F[1]*syw,rightV[2]*cyw+F[2]*syw];
  F=[F[0]*cyw-rightV[0]*syw,F[1]*cyw-rightV[1]*syw,F[2]*cyw-rightV[2]*syw];
  const side=lerp(.25,0,zoomHide),bob=SET.bob?1:0,VK=.82;        /* VK = Massstab der Waffe in der Hand */
  const fo=.5-W.recoil*.07+(P.sliding?-.05:0),rg=side+Math.cos(walkPhase)*.018*amp*bob-swayX,
    up=-.21+Math.sin(walkPhase*2)*.014*amp*bob+swayY-clamp(P.vy,-8,8)*.004-rl*.1-sw*.2;
  const ox=eyeX+viewDir[0]*fo+rightV[0]*rg+upV[0]*up,oy=eyeY+viewDir[1]*fo+rightV[1]*rg+upV[1]*up,oz=eyeZ+viewDir[2]*fo+rightV[2]*rg+upV[2]*up;
  drawGunParts(batVM,w.model,ox,oy,oz,F,R,U,VK,inst.rar);
  const mz=muzzleZ(w)*VK;
  W.muzzle=[ox+F[0]*mz+U[0]*.02,oy+F[1]*mz+U[1]*.02,oz+F[2]*mz+U[2]*.02];
  if(W.flash>0&&w.kind!=='melee'){
    const fs=.10+Math.random()*.10,c=w.proj==='plasma'?COL.plasma:[1,.82,.38],m=W.muzzle;
    boxAxes(batVMGlow,m[0]+F[0]*.06,m[1]+F[1]*.06,m[2]+F[2]*.06,R[0]*fs,R[1]*fs,R[2]*fs,U[0]*fs,U[1]*fs,U[2]*fs,F[0]*.12,F[1]*.12,F[2]*.12,c[0],c[1],c[2],1);
  }
}

/* ---------- Beute und Projektile ---------- */
function drawLootItem(l){
  const y=l.y+.45+Math.sin(l.age*3+l.id)*.08,spin=l.age*2+l.id;
  if(LOOT_LIFE-l.age<8&&Math.floor(l.age*6)%2===0)return;
  let rar=0;
  switch(l.k){
    case 'weapon':rar=l.w.rar;drawGunWorld(batOpaque,WEAPONS[l.w.id],rar,l.x,y+.15,l.z,spin,.2,1.5,-.1);break;
    case 'ammo':boxYP(batOpaque,l.x,y,l.z,.34,.24,.22,[.32,.36,.22],spin,0);boxYP(batOpaque,l.x,y+.05,l.z,.36,.06,.24,[.95,.8,.25],spin,0);break;
    case 'health':boxYP(batOpaque,l.x,y,l.z,.46,.15,.15,COL.red,spin,0,.6);boxYP(batOpaque,l.x,y,l.z,.15,.46,.15,COL.red,spin,0,.6);break;
    case 'armor':boxYP(batOpaque,l.x,y,l.z,.4,.46,.1,[.3,.7,1],spin,0,.6);boxYP(batOpaque,l.x,y+.02,l.z,.24,.3,.14,[.8,.93,1],spin,0);break;
    case 'grenade':boxYP(batOpaque,l.x,y,l.z,.2,.26,.2,[.2,.36,.2],spin,0);boxYP(batOpaque,l.x,y+.17,l.z,.08,.08,.08,COL.acid,spin,0,1);break;
    default:boxYP(batOpaque,l.x,y,l.z,.3,.3,.3,BLOCKS[l.b]?BLOCKS[l.b].col:COL.white,spin,.4);
  }
  if(l.k==='weapon'||rar>0){
    const c=RARITY[rar].rgb,hgt=2.5+rar*1.2,g=.22+rar*.1;
    boxAA(batGlow,l.x,l.y+hgt/2,l.z,.07,hgt,.07,[c[0]*g,c[1]*g,c[2]*g],1);
  }
}
function drawProjectile(p){
  const D=PROJ[p.kind],yw=Math.atan2(p.vx,p.vz),sp=Math.hypot(p.vx,p.vy,p.vz)||1,pt=-Math.asin(clamp(p.vy/sp,-1,1)),s=D.size;
  switch(p.kind){
    case 'rocket':boxYP(batOpaque,p.x,p.y,p.z,s,s,.5,[.3,.32,.36],yw,pt);
      boxYP(batGlow,p.x-p.vx/sp*.35,p.y-p.vy/sp*.35,p.z-p.vz/sp*.35,s*1.4,s*1.4,.3,[1,.55,.15],yw,pt,1);break;
    case 'grenade':boxYP(batOpaque,p.x,p.y,p.z,s*1.5,s*1.5,s*1.5,[.2,.36,.2],p.life*9,p.life*7);
      if(Math.sin(p.life*22)>0)boxAA(batGlow,p.x,p.y+s,p.z,.08,.08,.08,COL.red,1);break;
    case 'rock':boxYP(batOpaque,p.x,p.y,p.z,s*2,s*2,s*2,[.42,.42,.46],p.life*4,p.life*3);break;
    case 'supply':boxAA(batOpaque,p.x,p.y+.5,p.z,1,1,1,[.62,.45,.22]);boxAA(batOpaque,p.x,p.y+.5,p.z,1.04,.2,1.04,[.95,.75,.2]);
      boxAA(batGlow,p.x,p.y+14,p.z,.2,28,.2,[.5,.4,.12],1);break;
    default:boxYP(batOpaque,p.x,p.y,p.z,s,s,s*2.4,D.col,yw,pt,1);
      boxYP(batGlow,p.x,p.y,p.z,s*2.2,s*2.2,s*3,[D.col[0]*.4,D.col[1]*.4,D.col[2]*.4],yw,pt,1);
  }
}
/* Weicher Schatten auf dem Boden unter einer Figur */
function blobShadow(x,y,z,r){
  const bx=Math.floor(x),bz=Math.floor(z);
  for(let yy=Math.floor(y+.2);yy>y-9&&yy>=0;yy--){
    if(solid(bx,yy,bz)){boxAA(batShadow,x,yy+1.02,z,r*2,.01,r*2,COL.shadow,0);return;}
  }
}
