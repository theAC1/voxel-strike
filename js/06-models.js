'use strict';
/* ---------------- Quader-Batches und Modelle (Gegner, Spieler, Waffen, Beute, Geschütz) ----------------
   Ein statischer Würfel, pro Instanz nur Mittelpunkt, drei Halbachsen und Farbe mit Leuchtstärke. */
const BOX_STRIDE=16;
const CUBE_FACES=[
  [[1,-1,1],[1,-1,-1],[1,1,-1],[1,1,1]],[[-1,-1,-1],[-1,-1,1],[-1,1,1],[-1,1,-1]],
  [[-1,1,1],[1,1,1],[1,1,-1],[-1,1,-1]],[[-1,-1,-1],[1,-1,-1],[1,-1,1],[-1,-1,1]],
  [[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]],[[-1,-1,-1],[-1,1,-1],[1,1,-1],[1,-1,-1]]
];
let batOpaque=null,batGlow=null,batShadow=null,batVM=null,batVMGlow=null;

function makeBatch(cube){
  const a=new Float32Array(BOX_STRIDE*512),vbo=gl.createBuffer(),vao=gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,cube);
  for(let i=0;i<2;i++){
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i,3,gl.BYTE,false,6,i*3);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
  gl.bufferData(gl.ARRAY_BUFFER,a.byteLength,gl.DYNAMIC_DRAW);
  for(let i=0;i<5;i++){
    gl.enableVertexAttribArray(i+2);
    gl.vertexAttribPointer(i+2,i===4?4:3,gl.FLOAT,false,4*BOX_STRIDE,i*12);
    gl.vertexAttribDivisor(i+2,1);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,quadIBO);
  gl.bindVertexArray(null);
  return {a,n:0,vbo,vao,cap:a.length};
}
function initBatches(){
  const cube=gl.createBuffer(),verts=[];
  for(let f=0;f<CUBE_FACES.length;f++){
    const normal=[0,0,0];
    normal[f>>1]=f%2?-1:1;
    for(const corner of CUBE_FACES[f])verts.push(...corner,...normal);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER,cube);
  gl.bufferData(gl.ARRAY_BUFFER,new Int8Array(verts),gl.STATIC_DRAW);
  batOpaque=makeBatch(cube);batGlow=makeBatch(cube);batShadow=makeBatch(cube);
  batVM=makeBatch(cube);batVMGlow=makeBatch(cube);
}
function drawBatch(b){
  if(!b.n)return;
  gl.bindVertexArray(b.vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,b.vbo);
  if(b.n>b.cap){
    b.cap=b.a.length;
    gl.bufferData(gl.ARRAY_BUFFER,b.a.byteLength,gl.DYNAMIC_DRAW);
  }
  gl.bufferSubData(gl.ARRAY_BUFFER,0,b.a,0,b.n);
  gl.drawElementsInstanced(gl.TRIANGLES,36,gl.UNSIGNED_INT,0,b.n/BOX_STRIDE);
}
/* 16 statt 240 Floats pro Quader, unabhängig von der Zahl sichtbarer Seiten. */
function boxAxes(bt,cx,cy,cz,ax,ay,az,bx,by,bz,dx,dy,dz,r,g,b,em){
  if(bt.n+BOX_STRIDE>bt.a.length){const na=new Float32Array(bt.a.length*2);na.set(bt.a);bt.a=na;}
  const a=bt.a;let n=bt.n;
  a[n++]=cx;a[n++]=cy;a[n++]=cz;
  a[n++]=ax;a[n++]=ay;a[n++]=az;
  a[n++]=bx;a[n++]=by;a[n++]=bz;
  a[n++]=dx;a[n++]=dy;a[n++]=dz;
  a[n++]=r;a[n++]=g;a[n++]=b;a[n++]=em;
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

/* ---------- Modell-Transformation: Position, Gierwinkel, Massstab, Trefferblitz, Tönung ---------- */
const M={bt:null,x:0,y:0,z:0,c:1,s:0,yw:0,k:1,fl:0,tint:null};
function mBegin(bt,x,y,z,yawM,scale,flash,tint){
  M.bt=bt;M.x=x;M.y=y;M.z=z;M.yw=yawM;M.c=Math.cos(yawM);M.s=Math.sin(yawM);M.k=scale||1;M.fl=flash||0;M.tint=tint||null;
}
function mCol(col,em){
  if(em||(!M.tint&&!M.fl))return col;
  let r=col[0],g=col[1],b=col[2];
  if(!em&&M.tint){const tk=M.tint[3]||.55;r=r*(1-tk)+M.tint[0]*tk;g=g*(1-tk)+M.tint[1]*tk;b=b*(1-tk)+M.tint[2]*tk;}
  const fl=em?0:M.fl;
  return [r*(1-fl)+fl,g*(1-fl)+fl*.3,b*(1-fl)+fl*.3];
}
function mBox(lx,ly,lz,sx,sy,sz,col,rx,em){
  const c=Math.cos(rx||0),s=Math.sin(rx||0),k=M.k,cl=mCol(col,em);
  const hx=sx/2*k,hy=sy/2*k,hz=sz/2*k;
  boxAxes(M.bt,M.x+(lx*M.c+lz*M.s)*k,M.y+ly*k,M.z+(-lx*M.s+lz*M.c)*k,
    M.c*hx,0,-M.s*hx, s*hy*M.s,c*hy,s*hy*M.c, c*hz*M.s,-s*hz,c*hz*M.c,cl[0],cl[1],cl[2],em||0);
}
/* Quader im Modellraum mit lokalem Gier- und Nickwinkel */
function mBoxY(lx,ly,lz,sx,sy,sz,col,ry,rx,em){
  const k=M.k,cl=mCol(col,em);
  boxYP(M.bt,M.x+(lx*M.c+lz*M.s)*k,M.y+ly*k,M.z+(-lx*M.s+lz*M.c)*k,sx*k,sy*k,sz*k,cl,M.yw+(ry||0),rx||0,em||0);
}
/* Segment im Modellraum zwischen zwei Punkten (z. B. Spinnenbeine, Stab) */
function mSeg(x1,y1,z1,x2,y2,z2,w,col,em){
  const k=M.k,cl=mCol(col,em);
  segBox(M.bt,M.x+(x1*M.c+z1*M.s)*k,M.y+y1*k,M.z+(-x1*M.s+z1*M.c)*k,
    M.x+(x2*M.c+z2*M.s)*k,M.y+y2*k,M.z+(-x2*M.s+z2*M.c)*k,w*k,cl,em||0);
}
/* Additiver Leuchtquader im Modellraum */
function mGlow(lx,ly,lz,sx,sy,sz,col,ry,rx,em){
  const k=M.k;
  boxYP(batGlow,M.x+(lx*M.c+lz*M.s)*k,M.y+ly*k,M.z+(-lx*M.s+lz*M.c)*k,sx*k,sy*k,sz*k,col,M.yw+(ry||0),rx||0,em==null?1:em);
}
/* Gliedmasse, die an einem Drehpunkt hängt (rx < 0 = nach vorn) */
function mLimb(px,py,pz,sx,len,sz,col,rx,em){mBox(px,py-len/2*Math.cos(rx),pz-len/2*Math.sin(rx),sx,len,sz,col,rx,em);}

const COL={eye:[.05,.05,.06],hot:[1,.35,.1],acid:[.6,1,.2],red:[1,.15,.2],elite:[.8,.4,1],
  gunM:[.33,.35,.41],gunD:[.11,.11,.14],gunW:[.42,.30,.18],plasma:[.3,.95,1],white:[1,1,1],shadow:[.55,.55,.58],
  cyan:[.22,.95,1],ice:[.70,.92,1],linen:[.92,.86,.70],fire:[1,.76,.18],steel:[.48,.52,.60]};
const TEAM_COLS=[[.2,.55,.95],[.95,.45,.2],[.3,.8,.4],[.85,.3,.8],[.9,.8,.25],[.3,.8,.8],[.9,.3,.4],[.6,.6,.9]];

/* Gegner mit Variante, Elite-Hörnern und Zuständen (Eis, Feuer) zeichnen */
function drawEnemy(e,distance){
  const fn=ENEMY_DRAW[e.type],D=ENEMY[e.type];
  if(!fn||!D)return;
  const sc=(e.elite?1.2:1)*(e.sz||1),fl=Math.min(1,(e.flash||0)*5);
  const V=e.v&&VARIANTS[e.v];
  let tint=V?[V.tint[0],V.tint[1],V.tint[2],.55]:null;
  if(e.slowT>0){
    if(tint)tint=[tint[0]*.4+.68*.6,tint[1]*.4+.90*.6,tint[2]*.4+1*.6,.74];
    else tint=[.68,.90,1,.52];
  }
  mBegin(batOpaque,e.x,e.y,e.z,e.yaw,sc,fl,tint);
  fn(e,D,distance===undefined||distance<36);
  if(e.elite){
    const hy=D.hh*1.02,hx=Math.max(.16,Math.min(.42,D.hw*.75)),hs=Math.min(1,D.hh/1.2);
    mBox(-hx,hy,0,.12*hs,.22*hs,.12*hs,COL.elite,0,1);
    mBox(hx,hy,0,.12*hs,.22*hs,.12*hs,COL.elite,0,1);
  }
  /* Kleines Merkmal je Biom-Variante */
  const hw=D.hw,hh=D.hh,mid=hh*.56,sh=hh*.74,ks=Math.min(1.4,hh/1.4);
  if(e.v===1){                                             /* Frost: Eiskristalle an Schultern und Rücken */
    mBoxY(-hw*.85,sh,-.04,.11,.28*ks,.11,COL.ice,.3,-.45);
    mBoxY(hw*.85,sh,-.04,.11,.26*ks,.11,COL.ice,-.3,-.45);
    mBoxY(0,sh*.95,-hw*.78,.12,.32*ks,.12,COL.ice,0,.55);
  }else if(e.v===2){                                       /* Dünen: helle Bandagen-Streifen */
    mBox(0,mid+.08,0,hw*2.02,.10,hw*1.26,COL.linen,.12);
    mBox(0,mid-.14,0,hw*1.92,.09,hw*1.20,COL.linen,-.18);
    mBox(hw*.32,mid,-hw*.68,.09,.34*ks,.04,COL.linen,.35+.2*Math.sin(time*5+e.id));
  }else if(e.v===3){                                       /* Glut: glühende flackernde Risse/Brocken */
    const g1=.65+.35*Math.sin(time*9+e.id),g2=.65+.35*Math.sin(time*12+e.id*2.3);
    mBox(0,mid+.05,hw*.66,hw*.95,.07,.07,[1*g1,.42*g1,.10*g1],.25,1);
    mBox(-hw*.82,sh,.04,.14,.14,.14,[1*g2,.52*g2,.12*g2],.4,1);
    mBox(hw*.66,mid-.08,-hw*.56,.15,.11,.15,[1*g1,.36*g1,.08*g1],-.3,1);
  }else if(e.v===4){                                       /* Gift: grün leuchtende Pusteln */
    const p=.85+.15*Math.sin(time*5+e.id),ac=[.50*p,1*p,.20*p];
    mBox(-hw*.78,sh,.06,.15*p,.15*p,.15*p,ac,0,1);
    mBox(hw*.24,mid+.12,-hw*.72,.18*p,.16*p,.16*p,ac,0,1);
    mBox(hw*.74,mid-.05,.08,.13*p,.13*p,.13*p,ac,0,1);
  }else if(e.v===5){                                       /* Kristall: facettierte Platten zerbrechen bei halbem Leben */
    const purple=[.30,.15,.55],rim=[.81,.62,1],facet=[.54,.36,.86];
    for(const s of [-1,1]){
      mBox(s*hw*.93,sh,0,.16*ks,.13*ks,.24*ks,purple);
      if(!enemyWounded(e)){
        mSeg(s*hw*.78,sh-.05*ks,0,s*(hw+.16*ks),sh+.22*ks,-.08*ks,.17*ks,facet,.18);
        mSeg(s*(hw+.13*ks),sh+.19*ks,-.07*ks,s*(hw+.23*ks),sh+.30*ks,-.12*ks,.09*ks,rim,.82);
        mBoxY(s*hw*.74,mid,hw*.78,hw*.84,.46*ks,.13*ks,purple,s*.44,-.08);
        mBoxY(s*hw*.74,mid,hw*.78+.065*ks,hw*.52,.32*ks,.06*ks,facet,s*.44,-.08,.38);
      }
    }
    mBox(0,mid,hw*.87,.115*ks,.15*ks,.08*ks,rim,.18,.85);
  }else if(e.v===6){                                       /* Goldlaub: aufgerichtete Blattfächer beim Ansturm */
    const fast=enemyWounded(e),pulse=Math.sin(e.phase*1.6)*.04;
    for(const s of [-1,1]){
      const x=s*hw,tilt=fast?.55+pulse:.16,ext=fast?.14:.02;
      mSeg(x*.7,sh,0,x*1.33,sh+ks*.21,-ks*.13,.065*ks,[.34,.13,.06]);
      mBoxY(x*1.25,sh+ks*.14,-ks*.04,.18*ks,.34*ks,.08*ks,[1,.48,.06],s*1.1,-tilt*s,.46);
      mBoxY(x*1.48,sh+ks*(.15+ext),-ks*.15,.12*ks,.32*ks,.06*ks,[1,.75,.10],s*.8,-s*(tilt+.32),fast?1:.45);
      mBoxY(x*.75,mid,-hw,.26*ks,.39*ks,.06*ks,[.86,.17,.04],s*.5,-.4,.18);
      if(fast)mBoxY(x*.74,mid,hw*.65,.11*ks,.26*ks,.10*ks,[1,.84,.3],s*1.2,-s*.5,1);
    }
  }
  /* Zustände: vereist (halbtransparente Eisquader) und brennend (flackernde Flammen) */
  if(e.slowT>0){
    const ic=[.08,.20,.34];
    mGlow(0,hh*.22,0,hw*1.85,hh*.36,hw*1.85,ic,.3,0,.08);
    mGlow(.05,hh*.56,0,hw*1.2,hh*.30,hw*1.2,ic,-.4,.22,.08);
    mGlow(-hw*.35,hh*.76,.05,hw*.72,hh*.22,hw*.72,ic,.8,-.28,.08);
  }
  if(e.burnT>0){
    for(let i=0;i<4;i++){
      const t=time*(6.2+i*1.7)+e.id*3.1+i*1.9,ph=t-Math.floor(t),seed=Math.floor(t);
      const lx=Math.sin(seed*2.3+i*4.1+e.id)*hw*.85,lz=Math.cos(seed*3.7+i*2.7+e.id)*hw*.85;
      const ly=hh*(.14+.74*((ph+i*.25)%1)),fs=(.10+.10*Math.sin(ph*Math.PI))*Math.max(.65,Math.min(1.4,hh/1.6));
      mGlow(lx,ly,lz,fs,fs*1.5,fs,i%2?[.68,.38,.04]:[.58,.18,.02],t*2,0,.35);
    }
  }
}

const ENEMY_DRAW={
  walker(e,D,near){
    const moss=[.34,.65,.43],bark=[.16,.30,.26],rock=[.20,.27,.36],jade=[.48,1,.68];
    const sw=Math.sin(e.phase)*.57,lu=(e.atk||0),rise=.038*Math.abs(Math.sin(e.phase)),tilt=.1+lu*.21;
    // Mooswächter. Steinmaske, Wurzeln und ein asymmetrischer Wuchs.
    for(let i=-1;i<=1;i+=2){
      const a=sw*i,r=-1.18+.15*Math.sin(e.phase*.7+i)-lu*.62;
      mLimb(i*.145,.72,0,.24,.69,.25,rock,a);
      mLimb(i*.395,1.34+rise,.02,.21,.69,.22,moss,r);
      if(near){
        mBox(i*.145,.72-.61*Math.cos(a),-.61*Math.sin(a)+.045,.265,.19,.33,bark,a);
        mBox(i*.39,1.35+rise,.04,.265,.27,.32,bark,r);
        mBox(i*.395,1.34+rise-.56*Math.cos(r),.02-.56*Math.sin(r),.24,.16,.25,bark,r);
      }
    }
    mBox(0,1.065+rise,.02,.57,.73,.38,bark,tilt);
    mBox(0,1.65+rise,.085,.52,.49,.49,moss,.06);
    mBox(0,1.68+rise,.32,.535,.166,.067,rock);
    mBox(-.115,1.68+rise,.361,.115,.058,.03,jade,0,1);
    mBox(.115,1.68+rise,.361,.076,.058,.03,jade,0,1);
    if(near){
      mBox(0,1.877+rise,.035,.565,.12,.5,bark);
      mBox(-.12,1.97+rise,-.04,.12,.18,.23,moss,-.24);
      mBox(.11,1.936+rise,.1,.10,.10,.15,moss);
      mBox(.065,1.50+rise,.325,.23,.052,.045,bark);
      mBox(0,1.18+rise,.211,.38,.26,.08,rock,tilt);
      mBox(0,1.18+rise,.255,.095,.11,.022,jade,tilt,.72);
      mBox(-.17,.86+rise,.21,.145,.22,.07,moss,.11);
    }
  },
  runner(e,D,near){
    const skin=[.72,.66,.52],rag=[.45,.20,.18],sw=Math.sin(e.phase)*.95;
    mLimb(-.11,.62,0,.18,.62,.18,rag,sw);mLimb(.11,.62,0,.18,.62,.18,rag,-sw);
    mBox(0,.92,.10,.42,.56,.26,skin,.45);
    mLimb(-.29,1.12,.16,.13,.66,.13,skin,.9-sw*.5);mLimb(.29,1.12,.16,.13,.66,.13,skin,.9+sw*.5);
    mBox(0,1.30,.30,.36,.36,.36,skin,.2);
    if(near){
      mBox(0,1.46,.27,.40,.105,.44,rag,.24);
      mBox(0,1.32,.481,.37,.12,.065,COL.gunD,.2);
      mBox(0,1.17,.364,.43,.12,.29,rag,.25);
      mSeg(-.15,1.18,.28,-.21,1.02,-.32+.06*Math.sin(e.phase),.09,rag);
      mBox(0,.93,.24,.28,.095,.06,rag,.45);
      for(let s=-1;s<=1;s+=2){
        const a=-s*sw,b=.9+s*sw*.5;
        mBox(.11*s,.62-.56*Math.cos(a),-.56*Math.sin(a)+.035,.19,.13,.26,COL.gunD,a);
        mBox(.29*s,1.12-.58*Math.cos(b),.16-.58*Math.sin(b),.15,.17,.15,rag,b);
      }
    }
    mBox(-.09,1.33,.515,.08,.06,.03,COL.red,0,1);mBox(.09,1.33,.515,.08,.06,.03,COL.red,0,1);
  },
  spitter(e,D,near){
    // Riffkröte mit pulsierenden Backen und einem Kranz aus Rückenflossen.
    const hide=[.32,.50,.26],belly=[.72,.82,.38],fin=[.12,.32,.24],sw=Math.sin(e.phase)*.55;
    const pulse=.86+.1*Math.sin(time*4+e.id)+.28*(e.atk||0),rise=.04*Math.abs(sw);
    for(let s=-1;s<=1;s+=2){
      const a=-s*sw;
      mLimb(.145*s,.65,0,.216,.64,.24,fin,a);
      mLimb(.35*s,1.20+rise,.02,.16,.52,.21,hide,-.5-a*.4);
      mBox(.31*s,1.39+rise,.08,.19*pulse,.30*pulse,.31*pulse,belly,0,.26);
      mBox(.19*s,1.67+rise,.21,.19,.19,.22,fin,-.18);
      mBox(.19*s,1.66+rise,.327,.119,.107,.038,COL.acid,0,.9);
      if(near){
        mBox(.19*s,1.66+rise,.35,.033,.092,.016,COL.eye);
        mBox(.145*s,.65-.57*Math.cos(a),-.57*Math.sin(a)+.06,.255,.15,.36,hide,a);
        mBox(.35*s,.72+rise,.26+.17*a,.19,.1,.22,belly,-.50-a*.4);
        mBox(.36*s,1.46+rise,-.07,.07,.21,.32,fin,.33);
      }
    }
    mBox(0,.94+rise,0,.57,.67,.40,hide,.17);
    mBox(0,.93+rise,.22,.42,.44,.11,belly,.17);
    mBox(0,1.06+rise,-.24,.52*pulse,.6*pulse,.32,belly,.15);
    mBox(0,1.47+rise,.07,.63,.36,.51,hide);
    mBox(0,1.41+rise,.335,.49,.19,.12,fin);
    mBox(0,1.425+rise,.404,.35,.088*pulse,.03,COL.acid,0,.9);
    mBox(0,1.31+rise,.28,.56,.11,.26,belly,.12+(e.atk||0)*.32);
    if(near){
      for(let j=0;j<3;j++)mBox(0,1.66+rise-.19*j,-.19-.12*j,.102,.28,.125,fin,-.58);
      mBox(-.12,1.37+rise,.416,.036,.15,.04,COL.acid,0,.68);
    }
  },
  bomber(e,D,near){
    // Ein wandelndes Stück Magma. Die ganze Schale hebt und weitet sich mit dem Puls.
    const rock=[.21,.15,.20],plate=[.39,.25,.23],sw=Math.sin(e.phase)*.9;
    const f=e.fuse||0,s=1+f*.32,y=.765+.055*Math.abs(sw);
    const hot=f>0?.68+.32*Math.sin(time*28):.7+.25*Math.sin(time*6+e.id);
    const core=[hot,.42*hot,.045];
    for(let d=-1;d<=1;d+=2){
      const a=-d*sw;
      mLimb(.18*d,.44,0,.19,.41,.2,plate,a);
      mBox(.18*d,.44-.34*Math.cos(a),-.34*Math.sin(a)+.04,.23,.18,.29,rock,a);
      mBox(.32*d*s,y,0,.14*s,.52*s,.61*s,plate);
      mBox(.24*d*s,y+.23*s,.27*s,.21*s,.17*s,.20*s,rock);
      if(near){
        mBox(.39*d*s,y,.04,.045*s,.12*s,.38*s,core,0,1);
        mBox(.22*d*s,y-.25*s,.31*s,.15*s,.11*s,.1*s,plate);
        mBox(.13*d*s,y+.14*s,.353*s,.13*s,.065*s,.04*s,COL.fire,0,1);
      }
    }
    mBox(0,y,0,.63*s,.68*s,.68*s,rock);
    mBox(0,y-.05*s,.35*s,.47*s,.18*s,.052*s,core,0,1);
    mBox(0,y-.075*s,.38*s,.18*s,.41*s,.035*s,core,0,1);
    mBox(0,y-.06*s,.40*s,.103*s,.116*s,.015*s,COL.fire,0,1);
    mBox(0,y+.35*s,-.02,.39*s,.12*s,.36*s,plate);
    mBox(0,y+.435*s,-.03,.17*s,.13*s,.14*s,COL.red,0,1);
  },
  drone(e,D,near){
    const hull=[.19,.23,.33],spin=time*18+e.id,y=.30+Math.sin(time*3+e.id)*.08;
    mBox(0,y,0,.50,.31,.46,hull);
    mBox(0,y+.15,-.03,.40,.065,.33,COL.steel);
    mBox(0,y,.24,.27,.22,.086,COL.eye);
    mBox(0,y,.296,.16,.14,.053,COL.red,0,1);
    if(near){
      mBox(.034,y+.026,.327,.052,.046,.018,COL.fire,0,1);
      mBox(0,y-.172,0,.32,.064,.33,COL.gunD);
      mBox(0,y-.211,.02,.17,.045,.16,COL.hot,0,.88);
    }
    for(let i=0;i<4;i++){
      const ax=i&1?.343:-.343,az=i&2?.255:-.255,a=i&1?spin:-spin;
      mSeg(ax*.51,y,az*.56,ax,y+.035,az,.073,hull);
      mBox(ax,y+.06,az,.112,.112,.112,COL.steel);
      mBoxY(ax,y+.138,az,.32,.023,.054,[.63,.76,.87],a,0);
      if(near)mBoxY(ax,y+.138,az,.054,.023,.32,[.63,.76,.87],a,0);
    }
  },
  brute(e,D,near){
    // Schwere, versetzte Felsplatten. Hände und Füsse folgen dem jeweiligen Gelenk.
    const stone=[.34,.31,.39],arm=[.47,.38,.42],plate=[.22,.22,.30],rim=[.58,.49,.49],sw=Math.sin(e.phase)*.45,lu=e.atk||0;
    const rise=.08*Math.abs(sw);
    for(let s=-1;s<=1;s+=2){
      const a=-s*sw,b=-.3-lu*1.4-s*sw*.4;
      mLimb(s*.26,1.05,0,.41,1.05,.42,plate,a);
      mBox(s*.26,1.05-.87*Math.cos(a),-.87*Math.sin(a)+.07,.46,.35,.57,stone,a);
      mLimb(s*.75,2.10+rise,0,.45,1.26,.48,arm,b);
      mBox(s*.75,2.12+rise,0,.61,.48,.71,plate,b*.26);
      mBox(s*.75,2.10+rise-1.03*Math.cos(b),-1.03*Math.sin(b),.52,.52,.55,plate,b);
      if(near){
        mBox(s*.75,2.36+rise,-.06,.51,.14,.61,rim,b*.26);
        mBox(s*.75,2.10+rise-.84*Math.cos(b),-.84*Math.sin(b),.54,.10,.57,COL.hot,b,.68);
        mBox(s*.285,1.9+rise,.31,.43,.39,.13,arm,-.05);
        mSeg(s*.48,2.04+rise,.39,s*.15,1.84+rise,.39,.061,COL.hot,.74);
        mBox(s*.18,2.26+rise,.40,.092,.20,.106,rim,.18);
      }
    }
    mBox(0,1.63+rise,0,1.05,1.13,.65,stone,-lu*.24);
    mBox(0,2.0+rise,-.2,.9,.5,.4,plate);
    mBox(0,2.42+rise,.12,.53,.46,.50,arm);
    mBox(0,2.58+rise,.18,.62,.17,.55,plate,-.1);
    mBox(0,2.45+rise,.37,.56,.13,.09,COL.eye);
    mBox(0,2.23+rise,.34,.48,.141,.26,plate);
    mBox(-.12,2.46+rise,.43,.1,.07,.03,COL.hot,0,1);mBox(.12,2.46+rise,.43,.1,.07,.03,COL.hot,0,1);
    if(near)mBox(0,1.24+rise,.02,1.09,.17,.72,plate);
  },
  boss(e,D,near){
    const skin=[.24,.22,.30],plate=[.36,.34,.44],sw=Math.sin(e.phase)*.4,lu=(e.atk||0),core=.7+.3*Math.sin(time*4);
    mLimb(-.45,1.7,0,.62,1.7,.66,[.18,.17,.24],sw);mLimb(.45,1.7,0,.62,1.7,.66,[.18,.17,.24],-sw);
    mBox(0,2.6,0,1.7,1.8,1.0,skin,-lu*.25);
    const rune=[1,.22,.53],trim=[.65,.51,.76];
    if(near){
      mBox(0,2.7,.51,.97,.96,.22,plate);
      mBox(0,2.7,.628,.71,.71,.09,COL.gunD);
      mBox(0,1.91,.48,1.72,.19,.16,plate);
      mBox(0,1.92,.58,.3,.24,.09,trim);
      for(let i=-1;i<=1;i+=2){
        const a=-.25-lu*1.5-sw*.3*i;
        mBox(i*1.2,3.2-1.51*Math.cos(a),-1.51*Math.sin(a),.74,.76,.76,plate,a);
        mBox(i*1.2,3.2-1.32*Math.cos(a),-1.32*Math.sin(a),.765,.085,.78,rune,a,1);
        mBox(i*.91,3.53,.07,.82,.245,1.03,trim);
        mBox(i*1.10,3.43,.49,.34,.08,.10,rune,0,1);
        mBox(i*.64,2.74,.51,.16,.83,.21,plate);
        mBox(i*.45,1.7-1.28*Math.cos(sw),1.28*i*Math.sin(sw)+.05,.72,.74,.84,plate,-i*sw);
        mSeg(i*.53,3.21,.59,i*.13,3.32,.60,.075,rune,.86);
        mSeg(i*.33,4.06,.11,i*.56,4.45,.14,.185,plate);
        mBox(i*.56,4.47,.14,.19,.15,.21,rune,0,1);
      }
      mBox(0,3.91,.5,.89,.23,.06,COL.gunD);
      mBox(0,4.08,.5,.94,.095,.14,trim);
      mBox(0,3.69,.525,.46,.14,.105,plate);
    }
    mBox(0,2.7,near?.69:.5,.55,.55,.08,[core,.3*core,.6*core],0,1);
    mBox(-1.0,3.35,0,.7,.5,.9,plate);mBox(1.0,3.35,0,.7,.5,.9,plate);
    mLimb(-1.2,3.2,0,.6,1.9,.6,skin,-.25-lu*1.5+sw*.3);mLimb(1.2,3.2,0,.6,1.9,.6,skin,-.25-lu*1.5-sw*.3);
    mBox(0,3.85,.1,.8,.72,.8,skin);
    if(!near){mBox(-.34,4.35,0,.14,.5,.14,plate,.3);mBox(.34,4.35,0,.14,.5,.14,plate,.3);}
    mBox(-.2,3.92,.54,.16,.1,.03,[1,.2,.5],0,1);mBox(.2,3.92,.54,.16,.1,.03,[1,.2,.5],0,1);
  },
  crawler(e,D,near){
    const shell=[.16,.095,.17],leg=[.26,.145,.18],fang=[.84,.67,.42],blood=[.59,.065,.05];
    const lunge=e.atk||0,h=.29+lunge*.11+.018*Math.sin(e.phase*2);
    mBox(0,h,.12,.39,.24,.34,shell,-lunge*.35);
    mBox(0,h+.08,-.21,.47,.34,.44,leg,.23);
    mBox(0,h+.205,-.21,.31,.12,.36,shell,.23);
    for(const side of [-1,1]){
      mBox(side*.082,h+.055,.307,.09,.073,.052,[1,.08,.02],0,1);
      if(near){
        mBox(side*.162,h+.013,.298,.04,.052,.037,COL.red,0,1);
        mBox(side*.11,h+.122,.278,.051,.045,.062,COL.red,0,1);
        mSeg(side*.13,h-.03,.25,side*.165,h-.08,.435,.078,blood);
        mSeg(side*.165,h-.08,.435,side*.07,h-.22,.49,.045,fang);
        mSeg(side*.198,h+.19,-.08,side*.08,h+.25,-.27,.054,blood,.25);
        mSeg(side*.18,h+.16,-.3,side*.22,h+.28,-.47,.047,leg);
      }
      for(let i=0;i<4;i++){
        const q=1.5-i,ph=e.phase*1.36+(i+(side>0?1:0))*Math.PI;
        const lift=Math.max(0,Math.sin(ph))*.115+(i===0?lunge*.16:0),stride=Math.cos(ph)*.095;
        const x=side*(.56-.065*Math.abs(q)),y=h+.205+lift-.025*i,z=q*.29+stride;
        mSeg(side*.15,h,q*.105,x,y,z,.062,leg);
        if(near)mBox(x,y,z,.083,.09,.083,blood);
        mSeg(x,y,z,side*(.79-.075*Math.abs(q)),.024+lift,q*.46+stride,.046,shell);
      }
    }
  },
  shield(e,D,near){
    const arm=[.26,.30,.36],dark=[.16,.18,.22],steel=COL.steel,sw=Math.sin(e.phase)*.5,lu=(e.atk||0);
    mLimb(-.15,.76,0,.25,.76,.26,dark,sw);mLimb(.15,.76,0,.25,.76,.26,dark,-sw);
    mBox(0,1.12,0,.62,.74,.36,arm);
    mBox(-.40,1.42,0,.20,.20,.30,steel);mBox(.40,1.42,0,.20,.20,.30,steel);
    mLimb(-.42,1.36,0,.20,.62,.20,arm,-1.1);
    const armR=-.75-lu*1.05+sw*.25;
    mLimb(.42,1.36,0,.20,.64,.20,arm,armR);
    /* Schlagstock in der rechten Hand */
    const hx=.42,hy=1.36-.64*Math.cos(armR),hz=-.64*Math.sin(armR),ba=.55+lu*.95;
    const bx=hx,by=hy+.48*Math.cos(ba),bz=hz+.48*Math.sin(ba);
    mSeg(hx,hy-.06,hz,bx,by,bz,.07,dark);
    mBox(bx,by,bz,.09,.09,.09,lu>.2?COL.hot:steel,0,lu>.2?1:0);
    /* Kopf schaut über dem Schild (ab y=1.50) frei heraus */
    mBox(0,1.72,.02,.44,.44,.44,arm);
    mBox(0,1.92,0,.48,.12,.48,dark);
    mBox(-.10,1.74,.25,.09,.06,.03,COL.hot,0,1);mBox(.10,1.74,.25,.09,.06,.03,COL.hot,0,1);
    /* Grosser Metallschild vor Brust bis Knie (y=0.38..1.46, lokal +z) */
    mBox(-.04,.92,.40,.76,1.08,.08,steel);
    mBox(-.04,1.42,.42,.80,.08,.09,dark);mBox(-.04,.42,.42,.80,.08,.09,dark);
    mBox(-.04,.94,.45,.20,.46,.05,dark);
    if(near){
      mBox(-.04,.94,.49,.08,.25,.035,COL.hot,0,1);
      mBox(0,1.75,.237,.48,.135,.04,dark);
      for(let i=-1;i<=1;i+=2){
        mBox(-.04+i*.342,.92,.459,.06,1,.045,dark);
        mBox(-.04+i*.229,.94,.465,.075,.22,.04,arm);
        mBox(-.04+i*.24,1.316,.456,.09,.064,.046,COL.hot,0,.9);
      }
    }
  },
  phantom(e){
    const robe=[.10,.12,.18],trim=[.18,.20,.30],lu=(e.atk||0);
    const hov=Math.sin(time*3.2+e.id)*.10,f1=Math.sin(time*13+e.id*2.1),f2=Math.sin(time*19+e.id*3.7);
    const gl=.72+.28*Math.sin(time*11+e.id),cy=[COL.cyan[0]*gl,COL.cyan[1]*gl,COL.cyan[2]*gl];
    /* Nach unten spitz zulaufender, schwebender Körper ohne Beine */
    mBox(f1*.03,.36+hov,-.04,.14,.28,.12,robe,.15);
    mBox(-f2*.02,.64+hov,-.02,.26,.34,.18,robe,.08);
    mBox(f1*.015,.94+hov,0,.36,.34,.22,robe);
    mBox(0,1.26+hov,.02,.50,.42,.28,robe,-lu*.2);
    mBox(0,1.24+hov,.17,.16,.22,.05,cy,0,1);
    mBox(-.30,1.40+hov+f1*.02,0,.15,.18,.24,trim);mBox(.30,1.40+hov-f2*.02,0,.15,.18,.24,trim);
    /* Kapuzenkopf und türkise Augen */
    mBox(0,1.62+hov,.04,.38,.38,.40,robe);
    mBox(0,1.78+hov,-.02,.42,.14,.44,trim);
    mBox(-.09,1.63+hov,.25,.08,.05,.03,cy,0,1);mBox(.09,1.63+hov,.25,.08,.05,.03,cy,0,1);
    /* Schlanke Arme; bei Angriff Klauen nach vorn */
    const ar=-.55+Math.sin(e.phase*.7)*.14-lu*1.05;
    mLimb(-.34,1.38+hov,0,.13,.62,.13,robe,ar+f1*.04);
    mLimb(.34,1.38+hov,0,.13,.62,.13,robe,ar-f2*.04);
    if(lu>.05){
      const chy=1.38+hov-.62*Math.cos(ar),chz=-.62*Math.sin(ar),cl=.28+.24*lu;
      mBox(-.34,chy,chz+cl*.5,.05,.12,cl,COL.cyan,0,1);
      mBox(.34,chy,chz+cl*.5,.05,.12,cl,COL.cyan,0,1);
    }
    mGlow(0,.34+hov,-.04,.14,.28,.14,[.04,.16,.20],0,0,.15);
  },
  shaman(e,D,near){
    const robe=[.24,.28,.22],dark=[.16,.18,.15],trim=[.46,.38,.22],mask=[.82,.76,.62];
    const sw=Math.sin(e.phase)*.5,lu=(e.atk||0);
    mLimb(-.12,.68,0,.18,.68,.18,dark,sw);mLimb(.12,.68,0,.18,.68,.18,dark,-sw);
    mBox(0,.74,0,.48,.58,.32,robe);
    mBox(0,.96,.01,.52,.10,.34,trim);
    mBox(0,1.22,0,.50,.54,.30,robe);
    mBox(0,1.44,0,.62,.16,.36,trim);
    /* Kapuze und Maske */
    mBox(0,1.68,0,.46,.46,.48,robe);
    mBox(0,1.92,-.05,.32,.16,.36,robe);
    mBox(0,1.67,.24,.34,.36,.06,mask);
    mBox(-.08,1.71,.28,.08,.05,.03,COL.acid,0,1);mBox(.08,1.71,.28,.08,.05,.03,COL.acid,0,1);
    if(near){
      mBox(0,1.56,.278,.18,.09,.055,trim);
      mBox(0,1.27,.20,.10,.14,.05,COL.acid,0,.72);
      for(let s=-1;s<=1;s+=2){
        mSeg(0,1.27,.20,.26*s,1.43,.18,.044,trim);
        mBox(.205*s,.64,.165,.078,.33,.045,trim);
      }
    }
    /* Arme und Stab mit grün leuchtender Kugel */
    mLimb(-.36,1.38,0,.16,.62,.16,robe,-.35-lu*1.0+sw*.3);
    const armR=-.72-lu*1.05+sw*.2;
    mLimb(.36,1.38,0,.16,.62,.16,robe,armR);
    const hx=.36,hz=-.62*Math.sin(armR),lift=lu*.52;
    mSeg(hx,.08+lift,hz+.04,hx,1.98+lift,hz+.22,.07,COL.gunW);
    mBox(hx,1.84+lift,hz+.20,.22,.06,.06,trim);
    if(near)for(let s=-1;s<=1;s+=2){
      mSeg(hx,1.90+lift,hz+.22,hx+s*.14,2.01+lift,hz+.22,.045,trim);
      mSeg(hx+s*.14,2.01+lift,hz+.22,hx+s*.16,2.15+lift,hz+.22,.05,trim);
    }
    const p=.85+.15*Math.sin(time*6+e.id),os=.18+lu*.07;
    const oc=[(.32+lu*.22)*p,1*p,(.14+lu*.18)*p];
    mBox(hx,2.08+lift,hz+.22,os,os,os,oc,0,1);
    if(lu>.05)mGlow(hx,2.08+lift,hz+.22,os*1.55,os*1.55,os*1.55,[.12*lu,.48*lu,.08*lu],0,0,.45);
  },
  queen(e){
    const car=[.24,.18,.26],rid=[.38,.27,.36],leg=[.20,.15,.22],rear=(e.atk||0);
    /* Riesiger aufgeblähter Hinterleib mit pulsierenden, grün leuchtenden Eiersäcken */
    mBox(0,1.50-rear*.12,-.72,1.50,1.38,1.62,car,.14-rear*.2);
    mBox(0,2.24-rear*.12,-.68,1.04,.34,1.24,rid,.14-rear*.2);
    mBox(0,1.34-rear*.18,-1.56,.92,.86,.52,car,.25);
    const sacs=[[-.80,1.64,-.36,.44],[.80,1.64,-.36,.44],[-.76,1.44,-1.04,.48],[.76,1.44,-1.04,.48],
      [-.38,2.28,-.64,.36],[.38,2.28,-.64,.36],[0,2.30,-1.22,.50]];
    for(let i=0;i<sacs.length;i++){
      const s=sacs[i],p=.86+.16*Math.sin(time*4.5+i*1.4+e.id),g=.78+.22*Math.sin(time*4.5+i*1.4+e.id);
      mBox(s[0],s[1]-rear*.12,s[2],s[3]*p,s[3]*p,s[3]*p,[.46*g,1*g,.16*g],0,1);
    }
    /* Vorderkörper und kleiner Kopf mit Zangen (bäumt sich bei Angriff auf) */
    mBox(0,1.26+rear*.34,.36,.92,.72,.86,car,-rear*.5);
    mBox(0,1.66+rear*.38,.30,.54,.22,.68,rid,-rear*.5);
    const hy=1.18+rear*.64;
    mBox(0,hy,.94,.54,.46,.52,car,-rear*.45);
    mBox(-.12,hy+.08,1.21,.11,.09,.05,COL.hot,0,1);mBox(.12,hy+.08,1.21,.11,.09,.05,COL.hot,0,1);
    mBox(-.22,hy+.03,1.14,.07,.06,.05,COL.hot,0,1);mBox(.22,hy+.03,1.14,.07,.06,.05,COL.hot,0,1);
    const sp=.22+rear*.16;
    mBoxY(-sp,hy-.12,1.28,.11,.11,.36,rid,.36+rear*.25,-rear*.3);
    mBoxY(sp,hy-.12,1.28,.11,.11,.36,rid,-.36-rear*.25,-rear*.3);
    mBoxY(-sp+.07,hy-.14,1.48,.09,.09,.26,COL.linen,-.48,-rear*.3);
    mBoxY(sp-.07,hy-.14,1.48,.09,.09,.26,COL.linen,.48,-rear*.3);
    /* 6 dicke Beine */
    for(let s=-1;s<=1;s+=2)for(let i=0;i<3;i++){
      const sz0=.46-i*.54,ph=e.phase*1.1+(i+(s>0?1:0))*Math.PI;
      const lift=Math.max(0,Math.sin(ph))*.22+(i===0?rear*.68:0),sw=Math.cos(ph)*.22;
      const sy0=1.05+(i===0?rear*.42:(i===1?rear*.12:0));
      const kx=s*1.02,ky=1.48+lift,kz=sz0+(1-i)*.30+sw;
      mSeg(s*.42,sy0,sz0,kx,ky,kz,.23,rid);
      mSeg(kx,ky,kz,s*1.18,.06+lift*.85,sz0+(1-i)*.48+sw*1.3,.17,leg);
    }
  },
  warden(e){
    const hull=[.22,.25,.30],plate=[.36,.40,.48],dark=[.14,.15,.18],blade=[.68,.72,.80];
    const bob=.68+Math.sin(time*2.6+e.id)*.12,lu=(e.atk||0),tilt=lu*.18;
    /* Gepanzerter Rumpf */
    mBox(0,bob,0,.96,.58,1.10,hull,tilt);
    mBox(0,bob+.36,-.04,.76,.20,.86,plate,tilt);
    mBox(-.54,bob+.04,.04,.18,.38,.82,plate,tilt);mBox(.54,bob+.04,.04,.18,.38,.82,plate,tilt);
    /* Rotes Zentralauge vorn */
    mBox(0,bob+.02,.57,.38,.34,.08,dark);
    const eg=.85+.15*Math.sin(time*7+e.id);
    mBox(0,bob+.02,.61,.26,.22,.06,[1*eg,.14*eg,.18*eg],0,1);
    /* Zwei Kanonenrohre */
    const rec=lu*.12;
    for(let s=-1;s<=1;s+=2){
      mBox(s*.46,bob-.20,.28,.20,.20,.36,dark);
      mBox(s*.46,bob-.20,.76-rec,.11,.11,.68,dark);
      mBox(s*.46,bob-.20,1.10-rec,.14,.14,.09,lu>.25?COL.hot:plate,0,lu>.25?1:0);
    }
    /* Bombenschacht unten */
    mBox(0,bob-.42,-.06,.56,.26,.66,dark);
    const bp=.65+.35*Math.sin(time*6+e.id);
    mBox(0,bob-.54,-.06,.34,.09,.44,[1*bp,.36*bp,.10*bp],0,1);
    /* 4 Rotorgondeln mit drehenden Blättern */
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2+Math.PI/4,nx=Math.cos(a)*.98,nz=Math.sin(a)*.98;
      const spin=time*20*(i%2?1:-1)+i*1.2;
      mSeg(nx*.42,bob+.08,nz*.42,nx,bob+.14,nz,.13,dark);
      mBox(nx,bob+.14,nz,.32,.26,.32,plate);
      mBoxY(nx,bob+.32,nz,.80,.03,.11,blade,spin,0);
      mBoxY(nx,bob+.32,nz,.11,.03,.80,blade,spin,0);
    }
  }
};

/* Derselbe Helm und dasselbe Gesicht in der Sammlung und in der Welt. */
function playerHead(h,dark,skin){
  const y=.75*h;
  mBox(0,y+.95,0,.48,.48,.48,skin);
  mBox(0,y+1.12,0,.53,.16,.53,dark);
  mBox(0,y+1.202,0,.43,.055,.47,dark);
  mBox(0,y+1.041,.231,.54,.047,.128,dark);
  mBox(0,y+.846,.213,.49,.17,.10,COL.gunD);
  mBox(0,y+.85,.27,.25,.085,.026,dark);
  for(let i=-1;i<=1;i+=2){
    mBox(i*.232,y+.962,0,.08,.21,.41,dark);
    mBox(i*.267,y+.942,0,.064,.15,.15,COL.gunD);
    mBox(i*.101,y+.987,.241,.052,.065,.02,COL.eye);
  }
}
/* Mitspieler */
function drawRemotePlayer(p){
  const col=mod('playerCol',TEAM_COLS[p.id%TEAM_COLS.length],p),dark=[col[0]*.5,col[1]*.5,col[2]*.5],skin=[.86,.68,.52];
  const ym=p.yaw+Math.PI,down=p.fl&2,low=p.fl&1;
  if(down){mBegin(batOpaque,p.x,p.y+.2,p.z,ym,1,0);mBox(0,.1,-.5,.56,.3,1.5,dark);mBox(0,.15,.45,.46,.4,.46,skin);return;}
  mBegin(batOpaque,p.x,p.y,p.z,ym,1,0);
  const sw=Math.sin(p.phase||0)*.7,h=low?.55:1;
  mLimb(-.14,.75*h,0,.24,.75*h,.24,dark,sw);mLimb(.14,.75*h,0,.24,.75*h,.24,dark,-sw);
  mBox(0,.75*h+.35,0,.56,.7,.30,col);
  mLimb(-.39,.75*h+.63,0,.2,.66,.2,col,-1.2+p.pitch*.8);mLimb(.39,.75*h+.63,0,.2,.66,.2,col,-1.2+p.pitch*.8);
  playerHead(h,dark,skin);
  const w=WEAPONS[p.w];
  if(w)drawGunWorld(batOpaque,w,0,p.x,p.y+.75*h+.58,p.z,ym,p.pitch,1,.35);
  fire('drawRemoteExtra',p,col,h);
}

/* ---------- Waffen und Wurfgegenstände ---------- */
function gunColor(key,rar,wid){
  let c;
  if(key==='a')c=RARITY[rar||0].rgb;
  else if(key==='g')c=COL.plasma;
  else c=key==='w'?COL.gunW:(key==='d'?COL.gunD:COL.gunM);
  return mod('gunColor',c,key,wid);
}
function drawGunParts(bt,model,ox,oy,oz,F,R,U,k,rar,wid,magDrop,palette){
  for(const p of model){
    const c=palette?palette[p[6]]||gunColor(p[6],rar,null):gunColor(p[6],rar,wid),em=p[6]==='g'?1:0;
    const dy=(magDrop&&p[2]<-.025)?-magDrop:0;
    boxAxes(bt,ox+(F[0]*p[0]+R[0]*p[1]+U[0]*(p[2]+dy))*k,oy+(F[1]*p[0]+R[1]*p[1]+U[1]*(p[2]+dy))*k,oz+(F[2]*p[0]+R[2]*p[1]+U[2]*(p[2]+dy))*k,
      R[0]*p[3]/2*k,R[1]*p[3]/2*k,R[2]*p[3]/2*k,U[0]*p[4]/2*k,U[1]*p[4]/2*k,U[2]*p[4]/2*k,F[0]*p[5]/2*k,F[1]*p[5]/2*k,F[2]*p[5]/2*k,
      c[0],c[1],c[2],em);
  }
}
function drawGunWorld(bt,w,rar,x,y,z,yawM,pt,k,fwd){
  const cp=Math.cos(pt),sp=Math.sin(pt),sy=Math.sin(yawM),cy=Math.cos(yawM);
  const F=[sy*cp,sp,cy*cp],R=[cy,0,-sy],U=[-sy*sp,cp,-cy*sp];
  drawGunParts(bt,w.model,x+F[0]*fwd+R[0]*.3,y+F[1]*fwd,z+F[2]*fwd+R[2]*.3,F,R,U,k,rar,null,0);
}
function muzzleZ(w){let m=0;for(const p of w.model)m=Math.max(m,p[0]+p[5]/2);return m;}

/* Wiederverwendbare Wurfgegenstand-Modelle (Hand, Beute, Projektil): 'frag' | 'molotov' | 'frost' */
function drawThrowable(bt,btGlow,kind,x,y,z,yw,pt,scale){
  const k=scale||1,ct=Math.cos(yw),st=Math.sin(yw),cp=Math.cos(pt),sp=Math.sin(pt);
  const rx=ct,ry=0,rz=-st,ux=sp*st,uy=cp,uz=sp*ct,fx=cp*st,fy=-sp,fz=cp*ct;
  const part=(b,lx,ly,lz,sx,sy,sz,c,em)=>boxAxes(b,
    x+(rx*lx+ux*ly+fx*lz)*k,y+(ry*lx+uy*ly+fy*lz)*k,z+(rz*lx+uz*ly+fz*lz)*k,
    rx*sx/2*k,ry*sx/2*k,rz*sx/2*k,ux*sy/2*k,uy*sy/2*k,uz*sy/2*k,fx*sz/2*k,fy*sz/2*k,fz*sz/2*k,
    c[0],c[1],c[2],em||0);
  if(kind==='molotov'){
    part(bt,0,-.04,0,.11,.18,.11,[.46,.24,.09]);
    part(bt,0,-.06,0,.118,.10,.118,[.80,.36,.08]);
    part(bt,0,.065,0,.075,.04,.075,[.42,.22,.08]);
    part(bt,0,.115,0,.045,.07,.045,[.50,.28,.11]);
    part(bt,.018,.16,0,.055,.06,.045,COL.linen);
    const f1=Math.sin(time*22+x*7+z*5),f2=Math.cos(time*31+y*5);
    part(bt,.02+f1*.012,.22+f2*.01,0,.046,.08+.02*f1,.046,[1,.82,.18],1);
    if(btGlow)part(btGlow,.02+f1*.015,.225+f2*.012,0,.078+.015*f2,.115+.025*f1,.078+.015*f2,[.55,.18,.02],.35);
  }else if(kind==='frost'){
    part(bt,0,0,0,.13,.19,.13,[.48,.78,.96]);
    part(bt,0,.11,0,.10,.04,.10,COL.gunM);
    part(bt,0,-.11,0,.10,.04,.10,COL.gunM);
    part(bt,0,0,0,.152,.042,.152,[.45,.90,1],1);
    if(btGlow){
      const p=.75+.25*Math.sin(time*8+x+z);
      part(btGlow,0,0,0,.174,.058,.174,[.10*p,.32*p,.46*p],.30);
    }
  }else{                                                   /* frag: dunkelgrüne Granate mit Bügel */
    part(bt,0,0,0,.14,.18,.14,[.18,.34,.16]);
    part(bt,0,0,0,.156,.05,.156,[.13,.24,.12]);
    part(bt,0,.11,0,.07,.05,.07,COL.gunM);
    part(bt,.045,.13,0,.085,.022,.032,COL.gunD);
    part(bt,.084,.04,0,.022,.16,.032,COL.gunD);
    part(bt,-.055,.11,0,.045,.045,.018,[.88,.74,.24]);
  }
}

/* Waffe oder Wurfgegenstand in der Hand (Ego-Perspektive), eigener Tiefenpuffer */
let swayX=0,swayY=0;
function drawViewModel(){
  if(P.dead||state==='menu'||build.on)return;
  const hs=Math.hypot(P.vx,P.vz),amp=P.grounded?Math.min(1,hs/5):0,bobOn=SET.bob&&!SET.steady?1:0;
  /* Wurfgegenstand in der erhobenen rechten Hand, solange G gehalten wird */
  if(W.aimThrow){
    const fo=.48,rg=.25+Math.cos(walkPhase)*.014*amp*bobOn-swayX,
      up=-.07+Math.sin(walkPhase*2)*.012*amp*bobOn+swayY-clamp(P.vy,-8,8)*.004;
    const ox=eyeX+viewDir[0]*fo+rightV[0]*rg+upV[0]*up,
      oy=eyeY+viewDir[1]*fo+rightV[1]*rg+upV[1]*up,
      oz=eyeZ+viewDir[2]*fo+rightV[2]*rg+upV[2]*up;
    drawThrowable(batVM,batVMGlow,inv.thr||'frag',ox,oy,oz,yaw+Math.PI+.35,-pitch+.18,1);
    return;
  }
  const inst=inv.weapons[inv.cur];if(!inst)return;
  const w=WEAPONS[inst.id],ads=w.ads,z=ads?W.zoom:0,iron=!!ads&&ads.style==='iron';
  if(ads&&!iron&&z>.85)return;
  const sw=Math.max(0,W.switchT)/.25;
  /* 3-Phasen-Nachlade-Animation: seitliches Kippen -> Magazin aus/ein -> Verschluss-Ruck */
  const rp=W.reloading?clamp(1-W.reloadT/Math.max(.05,W.reloadMax),0,1):0;
  const rl=W.reloading?Math.sin(Math.PI*rp):0;
  const magDrop=W.reloading?(rp<.45?sstep(.10,.38,rp)*.26:(rp<.80?(1-sstep(.50,.78,rp))*.26:0)):0;
  const boltKick=W.reloading&&rp>.80&&rp<.96?Math.sin((rp-.80)/.16*Math.PI)*.05:0;
  let tp=-sw*.9-rl*.32+W.recoil*(w.kind==='melee'?0:.11)-(P.sprinting?.12:0)*(1-z)+boltKick*1.8;
  const ty=(P.sprinting&&!firing?.35:0)*(1-z)-rl*.26;
  const tr=rl*.48;
  if(w.kind==='melee')tp+=-Math.sin(W.swing*Math.PI)*1.1+.25;
  const ct=Math.cos(tp),st=Math.sin(tp),cyw=Math.cos(ty),syw=Math.sin(ty),cr=Math.cos(tr),sr=Math.sin(tr);
  let F=[viewDir[0]*ct+upV[0]*st,viewDir[1]*ct+upV[1]*st,viewDir[2]*ct+upV[2]*st];
  let U=[upV[0]*ct-viewDir[0]*st,upV[1]*ct-viewDir[1]*st,upV[2]*ct-viewDir[2]*st];
  let R=[rightV[0]*cyw+F[0]*syw,rightV[1]*cyw+F[1]*syw,rightV[2]*cyw+F[2]*syw];
  F=[F[0]*cyw-rightV[0]*syw,F[1]*cyw-rightV[1]*syw,F[2]*cyw-rightV[2]*syw];
  if(tr>.001){
    const R2=[R[0]*cr+U[0]*sr,R[1]*cr+U[1]*sr,R[2]*cr+U[2]*sr];
    U=[U[0]*cr-R[0]*sr,U[1]*cr-R[1]*sr,U[2]*cr-R[2]*sr];
    R=R2;
  }
  const side=lerp(.25,0,z),bob=bobOn*lerp(1,.2,z),swK=lerp(1,.25,z),VK=.82;
  const fo=lerp(.5,iron?.38:.42,z)-W.recoil*lerp(.07,.035,z)+(P.sliding?-.05:0)-boltKick;
  const rg=side+Math.cos(walkPhase)*.018*amp*bob-swayX*swK-rl*.04;
  const up=lerp(-.21,iron?-.115:-.15,z)+Math.sin(walkPhase*2)*.014*amp*bob+swayY*swK-clamp(P.vy,-8,8)*.004-rl*.06-sw*.2;
  const ox=eyeX+viewDir[0]*fo+rightV[0]*rg+upV[0]*up,oy=eyeY+viewDir[1]*fo+rightV[1]*rg+upV[1]*up,oz=eyeZ+viewDir[2]*fo+rightV[2]*rg+upV[2]*up;
  drawGunParts(batVM,w.model,ox,oy,oz,F,R,U,VK,inst.rar,inst.id,magDrop);
  const mz=muzzleZ(w)*VK;
  W.muzzle=[ox+F[0]*mz+U[0]*.02,oy+F[1]*mz+U[1]*.02,oz+F[2]*mz+U[2]*.02];
  if(W.flash>0&&w.kind!=='melee'){
    const fs=.10+Math.random()*.10,c=w.proj==='plasma'?COL.plasma:[1,.82,.38],m=W.muzzle;
    boxAxes(batVMGlow,m[0]+F[0]*.06,m[1]+F[1]*.06,m[2]+F[2]*.06,R[0]*fs,R[1]*fs,R[2]*fs,U[0]*fs,U[1]*fs,U[2]*fs,F[0]*.12,F[1]*.12,F[2]*.12,c[0],c[1],c[2],1);
  }
}

/* ---------- Geschütz-Drehkopf (Welt und Beute) ---------- */
function drawTurretHead(x,y,z,yw,pt,fl,scale){
  const k=scale||1,sy=Math.sin(yw),cy=Math.cos(yw),cp=Math.cos(pt),sp=Math.sin(pt);
  const F=[sy*cp,sp,cy*cp],R=[cy,0,-sy],U=[-sy*sp,cp,-cy*sp];
  /* Sockel auf der Oberseite des Blocks */
  boxYP(batOpaque,x,y+.06*k,z,.52*k,.12*k,.52*k,COL.gunD,yw,0);
  boxYP(batOpaque,x,y+.18*k,z,.24*k,.16*k,.24*k,COL.gunM,yw,0);
  const py=y+.34*k;
  const tp=(bt,lx,ly,lz,sx,sy2,sz,c,em)=>boxAxes(bt,
    x+(R[0]*lx+U[0]*ly+F[0]*lz)*k,py+(R[1]*lx+U[1]*ly+F[1]*lz)*k,z+(R[2]*lx+U[2]*ly+F[2]*lz)*k,
    R[0]*sx/2*k,R[1]*sx/2*k,R[2]*sx/2*k,U[0]*sy2/2*k,U[1]*sy2/2*k,U[2]*sy2/2*k,F[0]*sz/2*k,F[1]*sz/2*k,F[2]*sz/2*k,
    c[0],c[1],c[2],em||0);
  tp(batOpaque,0,0,-.04,.38,.26,.46,COL.gunM);
  tp(batOpaque,0,.15,-.08,.30,.08,.34,COL.gunD);
  tp(batOpaque,0,-.01,.21,.30,.14,.08,COL.gunD);
  tp(batOpaque,-.10,-.01,.44,.07,.07,.46,COL.gunD);
  tp(batOpaque,.10,-.01,.44,.07,.07,.46,COL.gunD);
  tp(batOpaque,0,.08,.20,.10,.07,.05,COL.red,1);
  if(fl>0){
    const fs=.09+Math.random()*.06;
    tp(batGlow,-.10,-.01,.71,fs,fs,.15,[.72,.44,.10],.55);
    tp(batGlow,.10,-.01,.71,fs,fs,.15,[.72,.44,.10],.55);
  }
}
function drawTurret(t){
  drawTurretHead(t.x,t.y+.5,t.z,t.yaw||0,t.pitch||0,t.flash||0,1);
}

/* ---------- Beute und Projektile ---------- */
function drawLootItem(l){
  const y=l.y+.45+Math.sin(l.age*3+l.id)*.08,spin=l.age*2+l.id;
  if(LOOT_LIFE-l.age<8&&Math.floor(l.age*6)%2===0)return;
  if(mod('lootDraw',false,l,y))return;
  let rar=0;
  switch(l.k){
    case 'weapon':rar=l.w.rar;drawGunWorld(batOpaque,WEAPONS[l.w.id],rar,l.x,y+.15,l.z,spin,.2,1.5,-.1);break;
    case 'ammo':boxYP(batOpaque,l.x,y,l.z,.34,.24,.22,[.32,.36,.22],spin,0);boxYP(batOpaque,l.x,y+.05,l.z,.36,.06,.24,[.95,.8,.25],spin,0);break;
    case 'health':boxYP(batOpaque,l.x,y,l.z,.46,.15,.15,COL.red,spin,0,.6);boxYP(batOpaque,l.x,y,l.z,.15,.46,.15,COL.red,spin,0,.6);break;
    case 'armor':boxYP(batOpaque,l.x,y,l.z,.4,.46,.1,[.3,.7,1],spin,0,.6);boxYP(batOpaque,l.x,y+.02,l.z,.24,.3,.14,[.8,.93,1],spin,0);break;
    case 'grenade':drawThrowable(batOpaque,batGlow,l.t||'frag',l.x,y,l.z,spin,.18,1.35);break;
    case 'shard':{
      const sp=l.age*4.8+l.id,k=.85+clamp((l.n||1)/60,0,1)*.55;
      boxYP(batOpaque,l.x,y,l.z,.10*k,.38*k,.10*k,COL.cyan,sp,.28,1);
      boxYP(batOpaque,l.x,y,l.z,.10*k,.34*k,.10*k,[.45,.95,1],sp+Math.PI/2,-.28,1);
      boxYP(batGlow,l.x,y,l.z,.16*k,.42*k,.16*k,[.06,.22,.28],sp,0,.30);
      boxAA(batGlow,l.x,l.y+.85,l.z,.05,1.7,.05,[.05,.22,.26],.35);
      break;
    }
    default:
      if(l.k==='mats'&&l.b===B.TURRET){
        boxYP(batOpaque,l.x,y-.07,l.z,.30,.24,.30,BLOCKS[B.TURRET].col,spin,0);
        drawTurretHead(l.x,y+.05,l.z,spin,.15,0,.52);
      }else{
        boxYP(batOpaque,l.x,y,l.z,.3,.3,.3,BLOCKS[l.b]?BLOCKS[l.b].col:COL.white,spin,.4);
      }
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
    case 'grenade':drawThrowable(batOpaque,batGlow,'frag',p.x,p.y,p.z,p.life*9,p.life*7,1.2);
      if(Math.sin(p.life*22)>0)boxAA(batGlow,p.x,p.y+s,p.z,.09,.09,.09,COL.red,1);break;
    case 'molotov':drawThrowable(batOpaque,batGlow,'molotov',p.x,p.y,p.z,p.life*8,p.life*11,1.25);break;
    case 'frost':drawThrowable(batOpaque,batGlow,'frost',p.x,p.y,p.z,p.life*9,p.life*7,1.2);
      if(Math.sin(p.life*20)>0)boxAA(batGlow,p.x,p.y+s,p.z,.11,.11,.11,COL.cyan,1);break;
    case 'ember':{
      const fl=.8+.2*Math.sin(time*25+p.life*15);
      boxYP(batOpaque,p.x,p.y,p.z,s*1.1,s*1.1,s*1.1,[1,.66*fl,.12],p.life*6,p.life*5,1);
      boxYP(batGlow,p.x,p.y,p.z,s*2.0,s*2.0,s*2.0,[.55*fl,.18*fl,.02],p.life*4,-p.life*3,.45);break;
    }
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
    if(solid(bx,yy,bz)){
      // Auch ein fliegender Gegner ausserhalb des Bildes kann einen sichtbaren Schatten werfen.
      if(sphereVisible(x,yy+1.02,z,r*1.42))boxAA(batShadow,x,yy+1.02,z,r*2,.01,r*2,COL.shadow,0);
      return;
    }
  }
}

// Die Lichtquelle sitzt im Käfig. In der Ferne genügt das leuchtende Glas.
const lanternFlicker=(x,z)=>1+.045*Math.sin(7*time+x)+.03*Math.sin(13*time+z);
on('draw',far=>{
  for(const [x,y,z,t] of lamps.values()){
    if(t!==B.LAMP||!sphereVisible(x,y,z,1))continue;
    const d=camDist(x,y,z);
    if(d>far)continue;
    const iron=[.16,.19,.23],brass=[.72,.41,.14];
    mBegin(batOpaque,x,y,z,0,1,0);
    mBox(0,-.055,0,.52,.56,.52,[1,.76,.31],0,lanternFlicker(x,z));
    if(d>48)continue;
    for(const h of [-.36,.25]){
      mBox(0,h,0,.72,.09,.72,iron);
      mBox(0,h-.045,0,.62,.04,.62,brass);
    }
    mBox(0,-.455,0,.56,.09,.56,iron);
    mBox(0,.337,0,.46,.09,.46,brass);
    for(const s of [-1,1]){
      mBox(0,-.12,s*.277,.56,.042,.04,iron);
      mBox(s*.277,-.12,0,.04,.042,.56,iron);
      for(const r of [-1,1])mBox(s*.27,-.045,r*.27,.055,.56,.055,iron);
      mBox(s*.125,.425,0,.04,.12,.04,iron);
    }
    mBox(0,.478,0,.28,.043,.04,iron);
  }
});
