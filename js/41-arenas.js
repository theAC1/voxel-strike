'use strict';
/* ============================================================
   VOXEL STRIKE – Handgebaute PvP-Arenen & PvP-Balance-Tabelle
   3 symmetrische Voxel-Arenen (+ Zufallswelt) für Klassisch VS:
   - yard:      Container-Hof (schnell, Nah-/Mitteldistanz, Mittelbrücke, 4 Sprungfelder)
   - fortress:  Zwillings-Festung (Rot vs. Blau Burgen, Sniper-Türme, Innenhof)
   - skybridge: Himmelsbrücke (2 Ebenen über Lava-Abgrund, vertikaler Kampf)
   - wild:      Zufallswelt (offenes Gelände der Welt)
   ============================================================ */

/* Übersichtliche PvP-Balance-Tabelle (für späteres Feintuning zentral an einer Stelle).
   pvpMul = Schadensfaktor gegen Spieler (100 HP + 50 Schild) · headMul = Kopfschuss-Faktor im PvP */
const VS_BALANCE={
  pick:   {pvpMul:.85, headMul:1.0},
  pistol: {pvpMul:.78, headMul:1.8},
  rifle:  {pvpMul:.68, headMul:1.75},
  shotgun:{pvpMul:.52, headMul:1.45},   /* Nahkampf stark, kein unfairer Mitteldistanz-One-Shot */
  sniper: {pvpMul:.82, headMul:2.0},    /* Körpertreffer ~75-85, Kopfschuss = One-Shot */
  rocket: {pvpMul:.68, headMul:1.0},
  plasma: {pvpMul:.65, headMul:1.5},
  flame:  {pvpMul:.55, headMul:1.0},
  xbow:   {pvpMul:.78, headMul:1.9},
  tesla:  {pvpMul:.62, headMul:1.2},
  saw:    {pvpMul:.75, headMul:1.0}
};

const VS_ARENAS={
  yard:{
    id:'yard',name:'Container-Hof',
    desc:'Symmetrischer Industrie-Hof mit Metall-Containern, Kreuz-Brücke und 4 Eck-Sprungfeldern.',
    img:'assets/arena-yard.webp',rad:36,floorY:20,
    hills:[[0,4,0],[-14,0,0],[14,0,0]]
  },
  fortress:{
    id:'fortress',name:'Zwillings-Festung',
    desc:'Zwei Stein-Burgen (Rot & Blau) mit Zinnen, Sniper-Türmen und gedecktem Innenhof.',
    img:'assets/arena-fortress.webp',rad:42,floorY:20,
    hills:[[0,0,0],[0,0,-16],[0,0,16]]
  },
  skybridge:{
    id:'skybridge',name:'Himmelsbrücke',
    desc:'Mehrstöckige schwebende Brücken über glühender Lava – Sprungfelder verbinden alle Ebenen.',
    img:'assets/arena-skybridge.webp',rad:38,floorY:24,
    hills:[[0,0,0],[-16,0,0],[16,0,0]]
  },
  wild:{
    id:'wild',name:'Zufallswelt',
    desc:'Offene Natur-Arena im zufällig erzeugten Gelände der Welt (64 m Radius).',
    img:'',rad:64,floorY:0,
    hills:[[0,0,0],[-18,0,10],[18,0,-10]]
  }
};
const VS_ARENA_ORDER=['yard','fortress','skybridge','wild'];

/* Hilfsfunktionen für schnellen, deterministischen Voxel-Arenabau */
function _arSet(x,y,z,t){
  x|=0;y|=0;z|=0;
  if(x<2||x>=WX-2||z<2||z>=WZ-2||y<1||y>=WY-1)return;
  gset(x,y,z,t);                                                     /* Lampen, Geräte und abgetragene Weltblöcke nachführen */
}
function _arFill(x0,y0,z0,x1,y1,z1,t){
  const ax=Math.min(x0,x1)|0,bx=Math.max(x0,x1)|0;
  const ay=Math.min(y0,y1)|0,by=Math.max(y0,y1)|0;
  const az=Math.min(z0,z1)|0,bz=Math.max(z0,z1)|0;
  for(let y=ay;y<=by;y++)for(let z=az;z<=bz;z++)for(let x=ax;x<=bx;x++)_arSet(x,y,z,t);
}
function _arBox(x0,y0,z0,x1,y1,z1,wall,roof){
  _arFill(x0,y0,z0,x1,y1,z1,wall);
  if(x1-x0>=2&&z1-z0>=2&&y1-y0>=2)_arFill(x0+1,y0,z0+1,x1-1,y1-1,z1-1,B.AIR);
  if(roof!==undefined)_arFill(x0,y1,z0,x1,y1,z1,roof);
}
/* Treppe entlang X (dir=+1/-1) oder Z */
function _arStairX(x0,y0,z0,z1,steps,dir,t){
  for(let i=0;i<steps;i++)_arFill(x0+i*dir,y0,z0,x0+i*dir,y0+i,z1,t);
}
function _arStairZ(x0,x1,y0,z0,steps,dir,t){
  for(let i=0;i<steps;i++)_arFill(x0,y0,z0+i*dir,x1,y0+i,z0+i*dir,t);
}
function _arRefreshTop(cx,cz,r){
  const x0=Math.max(2,cx-r-2),x1=Math.min(WX-3,cx+r+2);
  const z0=Math.max(2,cz-r-2),z1=Math.min(WZ-3,cz+r+2);
  for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
    let top=1;
    for(let y=WY-2;y>=1;y--){
      const b=blocks[bIdx(x,y,z)];
      if(b&&b!==B.WATER){top=y;break;}
    }
    hTop[x+z*WX]=top;
  }
}

/* ---------- Arena 1: Container-Hof ---------- */
function _buildArenaYard(cx,cz){
  const y=20,R=26;
  /* Klarer Hofboden + Luft drüber */
  _arFill(cx-R-2,y-4,cz-R-2,cx+R+2,y-1,cz+R+2,B.BASALT);
  _arFill(cx-R,y,cz-R,cx+R,y,cz+R,B.STONE);
  _arFill(cx-R-1,y+1,cz-R-1,cx+R+1,WY-1,cz+R+1,B.AIR);
  /* Bodengitter-Markierung (Steinstreifen) */
  _arFill(cx-R,y,cz-1,cx+R,y,cz+1,B.BASALT);
  _arFill(cx-1,y,cz-R,cx+1,y,cz+R,B.BASALT);
  /* Umfassungsmauer mit Scheinwerfer-Pfosten */
  for(const s of [-1,1]){
    _arFill(cx-R,y+1,cz+s*R,cx+R,y+4,cz+s*R,B.METAL);
    _arFill(cx+s*R,y+1,cz-R,cx+s*R,y+4,cz+R,B.METAL);
    for(let k=-20;k<=20;k+=10){
      _arFill(cx+k,y+5,cz+s*R,cx+k,y+7,cz+s*R,B.METAL);
      _arSet(cx+k,y+8,cz+s*R,B.LAMP);
      _arFill(cx+s*R,y+5,cz+k,cx+s*R,y+7,cz+k,B.METAL);
      _arSet(cx+s*R,y+8,cz+k,B.LAMP);
    }
  }
  /* Zentrale Kreuz-Brücke (Höhe y+4) mit 4 Treppen */
  _arFill(cx-3,y+4,cz-3,cx+3,y+4,cz+3,B.METAL);
  _arFill(cx-2,y+1,cz-2,cx-2,y+3,cz-2,B.METAL);
  _arFill(cx+2,y+1,cz-2,cx+2,y+3,cz-2,B.METAL);
  _arFill(cx-2,y+1,cz+2,cx-2,y+3,cz+2,B.METAL);
  _arFill(cx+2,y+1,cz+2,cx+2,y+3,cz+2,B.METAL);
  _arFill(cx-10,y+4,cz-1,cx+10,y+4,cz+1,B.METAL);
  _arFill(cx-1,y+4,cz-10,cx+1,y+4,cz+10,B.METAL);
  _arStairX(cx-14,y+1,cz-1,cz+1,4,1,B.BRICK);
  _arStairX(cx+14,y+1,cz-1,cz+1,4,-1,B.BRICK);
  _arStairZ(cx-1,cx+1,y+1,cz-14,4,1,B.BRICK);
  _arStairZ(cx-1,cx+1,y+1,cz+14,4,-1,B.BRICK);
  /* Symmetrische Container (Holz/Ziegel/Metall/Sandstein) mit Durchgängen & Kisten */
  for(const sx of [-1,1])for(const sz of [-1,1]){
    /* Innerer schräger Container */
    const mx=cx+sx*9,mz=cz+sz*9;
    _arFill(mx-3,y+1,mz-1,mx+3,y+3,mz+1,sx===sz?B.BRICK:B.PLANK);
    /* Äusserer Flanken-Container (begehbar oben via Sprungfeld!) */
    const ox=cx+sx*18,oz=cz+sz*11;
    _arFill(ox-2,y+1,oz-4,ox+2,y+4,oz+4,sx>0?B.SANDSTONE:B.METAL);
    /* Deckungs-Kisten & Sprengfässer */
    _arFill(cx+sx*6,y+1,cz+sz*17,cx+sx*9,y+2,cz+sz*19,B.CRATE);
    _arSet(cx+sx*13,y+1,cz+sz*4,B.BARREL);
    /* Eck-Sprungfeld */
    _arSet(cx+sx*19,y,cz+sz*19,B.PAD);
    _arSet(cx+sx*20,y+1,cz+sz*20,B.LAMP);
  }
  /* Mittel-Deckung auf Brücke */
  _arSet(cx-3,y+5,cz-3,B.CRATE);_arSet(cx+3,y+5,cz+3,B.CRATE);
  _arSet(cx-3,y+5,cz+3,B.CRATE);_arSet(cx+3,y+5,cz-3,B.CRATE);
  _arRefreshTop(cx,cz,R+3);
  return {
    spawnsRed:[[cx-21,y+1,cz-6],[cx-21,y+1,cz+6],[cx-21,y+1,cz],[cx-15,y+1,cz-19],[cx-15,y+1,cz+19]],
    spawnsBlue:[[cx+21,y+1,cz-6],[cx+21,y+1,cz+6],[cx+21,y+1,cz],[cx+15,y+1,cz-19],[cx+15,y+1,cz+19]],
    pads:[
      [cx,y+5,cz],          /* Sniper auf Mittelbrücke */
      [cx-19,y+5,cz-11],    /* Rakete auf NW-Container */
      [cx,y+1,cz-16],       /* Schild Nord */
      [cx+19,y+5,cz+11],    /* Plasma auf SO-Container */
      [cx,y+1,cz+16],       /* Medikit Süd */
      [cx,y+1,cz]           /* Armbrust unter der Brücke */
    ],
    hills:[[cx,y+5,cz],[cx,y+2,cz-14],[cx,y+2,cz+14]]
  };
}

/* ---------- Arena 2: Zwillings-Festung ---------- */
function _buildArenaFortress(cx,cz){
  const y=20,RX=32,RZ=24;
  _arFill(cx-RX-2,y-4,cz-RZ-2,cx+RX+2,y-1,cz+RZ+2,B.STONE);
  _arFill(cx-RX,y,cz-RZ,cx+RX,y,cz+RZ,B.MOSS);
  _arFill(cx-RX-1,y+1,cz-RZ-1,cx+RX+1,WY-1,cz+RZ+1,B.AIR);
  /* Stein-Hof in der Mitte */
  _arFill(cx-12,y,cz-18,cx+12,y,cz+18,B.BRICK);
  /* Seitenwände Nord/Süd */
  for(const sz of [-1,1]){
    _arFill(cx-RX,y+1,cz+sz*RZ,cx+RX,y+5,cz+sz*RZ,B.STONE);
    for(let k=-24;k<=24;k+=8)_arSet(cx+k,y+6,cz+sz*RZ,B.LAMP);
  }
  /* Zwei symmetrische Burgen West (Rot, s=-1) & Ost (Blau, s=+1) */
  for(const s of [-1,1]){
    const bx=cx+s*22;
    const xMin=Math.min(cx+s*14,cx+s*31),xMax=Math.max(cx+s*14,cx+s*31);
    /* Rückwand & Burgmauer */
    _arFill(cx+s*31,y+1,cz-RZ,cx+s*31,y+8,cz+RZ,B.BRICK);
    /* Frontmauer mit 3 Toren (Mitte + 2 Flanken) */
    const fx=cx+s*14;
    _arFill(fx,y+1,cz-18,fx,y+5,cz+18,B.BRICK);
    _arFill(fx,y+1,cz-2,fx,y+3,cz+2,B.AIR);      /* Haupttor */
    _arFill(fx,y+1,cz-13,fx,y+3,cz-10,B.AIR);    /* Nord-Ausfalltor */
    _arFill(fx,y+1,cz+10,fx,y+3,cz+13,B.AIR);    /* Süd-Ausfalltor */
    /* Wehrgang oben auf Höhe y+5 */
    _arFill(s<0?fx-3:fx,y+5,cz-18,s<0?fx:fx+3,y+5,cz+18,B.PLANK);
    /* Zinnen an der Front */
    for(let z=cz-18;z<=cz+18;z+=2)_arSet(fx,y+6,z,B.BRICK);
    /* Zwei Ecktürme (Sniper-Posten) */
    for(const sz of [-1,1]){
      const tx=cx+s*16,tz=cz+sz*17;
      _arBox(tx-2,y+1,tz-2,tx+2,y+8,tz+2,B.BRICK,B.PLANK);
      _arFill(tx-1,y+6,tz-2,tx+1,y+7,tz+2,B.AIR);
      _arFill(tx-2,y+6,tz-1,tx+2,y+7,tz+1,B.AIR);
      _arSet(tx+s*2,y+9,tz+sz*2,s<0?B.LAMP:B.CRYSTAL);   /* Turmsignal neben dem Aufnahmefeld */
      /* Treppe vom Burghof auf den Wehrgang */
      _arStairX(cx+s*22,y+1,cz+sz*8,cz+sz*10,5,-s,B.PLANK);
      /* Sprungfeld hinter dem Turm */
      _arSet(cx+s*25,y,cz+sz*17,B.PAD);
    }
    /* Team-Lampen am Haupttor */
    _arSet(fx,y+4,cz-3,B.LAMP);_arSet(fx,y+4,cz+3,B.LAMP);
    /* Deckung im Burghof */
    _arFill(bx,y+1,cz-3,bx+s*2,y+2,cz+3,B.CRATE);
  }
  /* Zentraler Innenhof: taktische Deckungsmauern & Kisten */
  _arFill(cx-2,y+1,cz-2,cx+2,y+2,cz+2,B.CRATE);
  for(const sx of [-1,1])for(const sz of [-1,1]){
    _arFill(cx+sx*7,y+1,cz+sz*5,cx+sx*8,y+2,cz+sz*9,B.SANDSTONE);
    _arFill(cx+sx*4,y+1,cz+sz*14,cx+sx*7,y+3,cz+sz*15,B.PLANK);
    _arSet(cx+sx*10,y+1,cz+sz*12,B.BARREL);
  }
  _arRefreshTop(cx,cz,RX+3);
  return {
    spawnsRed:[[cx-27,y+1,cz],[cx-27,y+1,cz-8],[cx-27,y+1,cz+8],[cx-20,y+1,cz-14],[cx-20,y+1,cz+14]],
    spawnsBlue:[[cx+27,y+1,cz],[cx+27,y+1,cz-8],[cx+27,y+1,cz+8],[cx+20,y+1,cz-14],[cx+20,y+1,cz+14]],
    pads:[
      [cx-16,y+9,cz-17],    /* Sniper NW-Turm */
      [cx,y+3,cz],          /* Rakete Hof-Mitte */
      [cx,y+1,cz-16],       /* Schild Nord-Flanke */
      [cx+16,y+9,cz+17],    /* Plasma SO-Turm */
      [cx,y+1,cz+16],       /* Medikit Süd-Flanke */
      [cx,y+1,cz-7]         /* Armbrust Innenhof */
    ],
    hills:[[cx,y+3,cz],[cx,y+1,cz-15],[cx,y+1,cz+15]]
  };
}

/* ---------- Arena 3: Himmelsbrücke ---------- */
function _buildArenaSkybridge(cx,cz){
  const y=24,R=28;
  /* Lava-Abgrund unten + freier Luftraum */
  _arFill(cx-R-2,y-10,cz-R-2,cx+R+2,y-9,cz+R+2,B.BEDROCK);
  _arFill(cx-R-1,y-8,cz-R-1,cx+R+1,y-8,cz+R+1,B.LAVA);
  _arFill(cx-R-1,y-7,cz-R-1,cx+R+1,WY-1,cz+R+1,B.AIR);
  /* Zentral-Plattform (Hauptebene y) + Stützpfeiler in die Lava */
  _arFill(cx-5,y-1,cz-5,cx+5,y,cz+5,B.BASALT);
  _arFill(cx-2,y-8,cz-2,cx+2,y-2,cz+2,B.BASALT);
  _arSet(cx-4,y+1,cz-4,B.LAMP);_arSet(cx+4,y+1,cz+4,B.LAMP);
  _arSet(cx-4,y+1,cz+4,B.LAMP);_arSet(cx+4,y+1,cz-4,B.LAMP);
  /* 4 Hauptbrücken nach N, S, W, O (5 Blöcke breit, Geländer-Pfosten) */
  _arFill(cx-22,y,cz-2,cx+22,y,cz+2,B.STONE);
  _arFill(cx-2,y,cz-22,cx+2,y,cz+22,B.STONE);
  /* 4 Bastions-Inseln am Ende jeder Brücke */
  const ends=[[-21,0],[21,0],[0,-21],[0,21]];
  for(const [ex,ez] of ends){
    _arFill(cx+ex-4,y-1,cz+ez-4,cx+ex+4,y,cz+ez+4,B.BRICK);
    _arFill(cx+ex-1,y-8,cz+ez-1,cx+ex+1,y-2,cz+ez+1,B.BASALT);
    /* Deckung + Lampen auf den Bastionen */
    _arFill(cx+ex-2,y+1,cz+ez-2,cx+ex-2,y+2,cz+ez+2,B.STONE);
    _arFill(cx+ex+2,y+1,cz+ez-2,cx+ex+2,y+2,cz+ez+2,B.STONE);
    _arSet(cx+ex+2,y+3,cz+ez-2,B.LAMP);
  }
  /* 4 schwebende Eck-Plattformen auf Ober-Ebene (y+5) + Sprungfelder */
  for(const sx of [-1,1])for(const sz of [-1,1]){
    const px=cx+sx*12,pz=cz+sz*12;
    _arFill(px-3,y+5,pz-3,px+3,y+5,pz+3,B.METAL);
    _arSet(px+sx*2,y+6,pz+sz*2,B.CRYSTAL);
    /* Verbindungs-Stege von den Brücken zu den Sprungfeldern */
    _arFill(cx+sx*11,y,cz+sz*3,cx+sx*13,y,cz+sz*8,B.PLANK);
    _arSet(cx+sx*12,y,cz+sz*8,B.PAD);          /* Katapultiert hoch auf die Eck-Plattform */
    /* Tiefe Neben-Brücke (y-3) zwischen den Inseln */
    _arFill(cx+sx*9,y-3,cz+sz*13,cx+sx*17,y-3,cz+sz*15,B.BASALT);
    _arSet(cx+sx*16,y-3,cz+sz*14,B.PAD);       /* Zurück hoch! */
  }
  /* Obere Mittel-Deckung */
  _arFill(cx-1,y+1,cz-4,cx+1,y+2,cz-4,B.METAL);
  _arFill(cx-1,y+1,cz+4,cx+1,y+2,cz+4,B.METAL);
  _arRefreshTop(cx,cz,R+2);
  return {
    spawnsRed:[[cx-21,y+1,cz],[cx-21,y+1,cz-3],[cx-21,y+1,cz+3],[cx,y+1,cz-21],[cx-12,y+6,cz-12]],
    spawnsBlue:[[cx+21,y+1,cz],[cx+21,y+1,cz-3],[cx+21,y+1,cz+3],[cx,y+1,cz+21],[cx+12,y+6,cz+12]],
    pads:[
      [cx-12,y+6,cz-12],    /* Sniper NW-Oberplattform */
      [cx+12,y+6,cz+12],    /* Rakete SO-Oberplattform */
      [cx-12,y+6,cz+12],    /* Schild SW-Oberplattform */
      [cx+12,y+6,cz-12],    /* Plasma NO-Oberplattform */
      [cx,y+1,cz-12],       /* Medikit Nordbrücke */
      [cx,y+1,cz+12]        /* Armbrust Südbrücke */
    ],
    hills:[[cx,y+1,cz],[cx,y+1,cz-19],[cx,y+1,cz+19]]
  };
}

function buildVsArena(mapId,cx,cz){
  cx=clamp(Math.floor(cx||WX/2),48,WX-48);
  cz=clamp(Math.floor(cz||WZ/2),48,WZ-48);
  let res=null;
  if(mapId==='yard')res=_buildArenaYard(cx,cz);
  else if(mapId==='fortress')res=_buildArenaFortress(cx,cz);
  else if(mapId==='skybridge')res=_buildArenaSkybridge(cx,cz);
  if(res){
    markAllDirty();
    if(typeof rebuildMinimap==='function')rebuildMinimap();
  }
  return res;
}
