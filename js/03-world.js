'use strict';
/* ---------------- Voxel-Welt: Speicher, Generierung, Änderungen ---------------- */
const blocks=new Uint8Array(WX*WY*WZ);
const hTop=new Uint8Array(WX*WZ);      /* höchster Block je Spalte (ohne Wasser) – für Himmelslicht */
const edits=new Map();                 /* idx -> Blocktyp: Abweichungen von der generierten Welt */
const lamps=new Map();                 /* idx -> [x,y,z] Lichtquellen */
let worldSeed=0;

const bIdx=(x,y,z)=>x+z*WX+y*WX*WZ;
const inWorld=(x,y,z)=>x>=0&&x<WX&&z>=0&&z<WZ&&y>=0&&y<WY;
function getB(x,y,z){
  if(y<0)return B.BEDROCK;
  if(y>=WY||x<0||x>=WX||z<0||z>=WZ)return B.AIR;
  return blocks[bIdx(x,y,z)];
}
/* Kollision: Weltrand ist massiv, Wasser und Himmel sind offen */
function solid(x,y,z){
  if(y<0)return true;
  if(y>=WY)return false;
  if(x<0||x>=WX||z<0||z>=WZ)return true;
  const t=blocks[x+z*WX+y*WX*WZ];
  return t!==0&&t!==B.WATER;
}
function idxToXYZ(i){const y=(i/(WX*WZ))|0,r=i-y*WX*WZ,z=(r/WX)|0;return [r-z*WX,y,z];}

/* Generator-Setzer: ohne Änderungsprotokoll */
function gset(x,y,z,t){
  if(!inWorld(x,y,z))return;
  const i=bIdx(x,y,z);
  if(blocks[i]===B.LAMP)lamps.delete(i);
  blocks[i]=t;
  if(t===B.LAMP)lamps.set(i,[x+.5,y+.5,z+.5]);
}
function updTop(x,z){
  let y=WY-1;
  while(y>0){const t=blocks[bIdx(x,y,z)];if(t&&t!==B.WATER)break;y--;}
  hTop[x+z*WX]=y;
}
/* Fusshöhe auf dem obersten Block */
function surfaceFeet(x,z){
  x=clamp(x|0,0,WX-1);z=clamp(z|0,0,WZ-1);
  for(let y=WY-1;y>=0;y--){const t=blocks[bIdx(x,y,z)];if(t&&t!==B.WATER)return y+1;}
  return 1;
}
/* Fusshöhe auf dem Gelände – Bäume und Kakteen werden ignoriert */
function groundFeet(x,z){
  x=clamp(x|0,0,WX-1);z=clamp(z|0,0,WZ-1);
  for(let y=WY-1;y>=0;y--){
    const t=blocks[bIdx(x,y,z)];
    if(t&&t!==B.WATER&&t!==B.LEAF&&t!==B.LOG&&t!==B.PINE&&t!==B.CACTUS)return y+1;
  }
  return 1;
}

/* ---------- Generierung ---------- */
function genWorld(seed){
  worldSeed=seed>>>0;
  blocks.fill(0);edits.clear();lamps.clear();
  const rnd=mulberry32(worldSeed^0x9e3779b9);
  const biome=new Uint8Array(WX*WZ);
  genTerrain(worldSeed,biome);
  genCaves(rnd);
  genPlants(rnd,worldSeed,biome);
  genStructures(rnd);
  for(let z=0;z<WZ;z++)for(let x=0;x<WX;x++)updTop(x,z);
}
function rawHeight(x,z,s){
  const e=fbm(x/90,z/90,s,4);
  const m=sstep(.52,.80,fbm(x/140+31,z/140-17,s+7,3));
  return {h:SEA-8+e*32+m*m*27,m};
}
function genTerrain(s,biome){
  const cx=WX/2,cz=WZ/2;
  const spawnH=clamp(rawHeight(cx,cz,s).h,SEA+4,32);
  for(let z=0;z<WZ;z++)for(let x=0;x<WX;x++){
    const raw=rawHeight(x,z,s);
    let h=raw.h;
    const edge=Math.max(Math.abs(x/WX*2-1),Math.abs(z/WZ*2-1))+(fbm(x/28,z/28,s+3,2)-.5)*.14;
    h=lerp(h,SEA-6,sstep(.78,.97,edge));                              /* Insel: Küste fällt ins Meer ab */
    h=lerp(h,spawnH,1-sstep(7,24,Math.hypot(x-cx,z-cz)));             /* Plateau am Startpunkt */
    h=clamp(Math.round(h),2,WY-10);
    const temp=fbm(x/160+100,z/160+50,s+11,2);
    let bio=0;                                                         /* 0 Wiese · 1 Wüste · 2 Schnee · 3 Fels */
    if(h>=41||(temp<.36&&h>27))bio=2;
    else if(h>=34)bio=3;
    else if(temp>.60&&raw.m<.2)bio=1;
    biome[x+z*WX]=bio;
    fillColumn(x,z,h,bio,s);
  }
}
function fillColumn(x,z,h,bio,s){
  const beach=h<=SEA+1;
  for(let y=0;y<=h;y++){
    let t;
    if(y===0)t=B.BEDROCK;
    else if(y<h-3)t=(y<h-5&&hash3(x,y,z,s)<.014)?B.ORE:B.STONE;
    else if(beach||bio===1)t=B.SAND;
    else if(bio===2)t=y===h?B.SNOW:(h>=38?B.STONE:B.DIRT);
    else if(bio===3)t=(y===h&&hash2(x,z,s+5)<.035)?B.ORE:B.STONE;
    else t=y===h?B.GRASS:B.DIRT;
    blocks[bIdx(x,y,z)]=t;
  }
  for(let y=h+1;y<=SEA;y++)blocks[bIdx(x,y,z)]=B.WATER;
}
/* Wurmhöhlen durch Hügel und Berge (nur über dem Meeresspiegel, Wasser fliesst nicht) */
function genCaves(rnd){
  for(let i=0;i<30;i++){
    let x=20+rnd()*(WX-40),z=20+rnd()*(WZ-40);
    const top=surfaceFeet(x|0,z|0);
    if(top<SEA+9)continue;
    let y=SEA+3+rnd()*(top-SEA-5),ya=rnd()*Math.PI*2,pa=(rnd()-.5)*.6;
    const len=50+rnd()*70,r=1.7+rnd()*1.1;
    for(let st=0;st<len;st++){
      carveSphere(x,y,z,r+Math.sin(st*.3)*.5);
      x+=Math.cos(ya)*Math.cos(pa)*1.3;z+=Math.sin(ya)*Math.cos(pa)*1.3;y+=Math.sin(pa)*1.3;
      ya+=(rnd()-.5)*.55;pa=clamp(pa+(rnd()-.5)*.35,-.55,.55);
      if(y<SEA+4)pa=Math.abs(pa);
      if(x<8||x>WX-8||z<8||z>WZ-8)break;
    }
  }
}
function carveSphere(cx,cy,cz,r){
  const r2s=r*r;
  for(let y=Math.floor(cy-r);y<=cy+r;y++){
    if(y<SEA+2||y>=WY)continue;
    for(let z=Math.floor(cz-r);z<=cz+r;z++)for(let x=Math.floor(cx-r);x<=cx+r;x++){
      if(!inWorld(x,y,z))continue;
      const dx=x+.5-cx,dy=y+.5-cy,dz=z+.5-cz;
      if(dx*dx+dy*dy+dz*dz<=r2s&&blocks[bIdx(x,y,z)]!==B.BEDROCK)blocks[bIdx(x,y,z)]=B.AIR;
    }
  }
}
function genPlants(rnd,s,biome){
  const used=new Uint8Array(WX*WZ);
  const cx=WX/2,cz=WZ/2;
  for(let i=0;i<2600;i++){
    const x=6+((rnd()*(WX-12))|0),z=6+((rnd()*(WZ-12))|0);
    const dens=fbm(x/50,z/50,s+21,2);
    if(rnd()>dens*dens*2.4||used[x+z*WX]||Math.hypot(x-cx,z-cz)<9)continue;
    const top=surfaceFeet(x,z)-1,t=blocks[bIdx(x,top,z)],bio=biome[x+z*WX];
    if(t===B.GRASS)plantTree(rnd,x,top,z);
    else if(t===B.SNOW)plantPine(rnd,x,top,z);
    else if(t===B.SAND&&bio===1&&top>SEA+1&&rnd()<.25){const n=2+((rnd()*3)|0);for(let k=1;k<=n;k++)gset(x,top+k,z,B.CACTUS);}
    else continue;
    for(let dz=-2;dz<=2;dz++)for(let dx=-2;dx<=2;dx++)used[clamp(x+dx,0,WX-1)+clamp(z+dz,0,WZ-1)*WX]=1;
  }
}
function leafAt(x,y,z,t){if(inWorld(x,y,z)&&blocks[bIdx(x,y,z)]===B.AIR)blocks[bIdx(x,y,z)]=t;}
function plantTree(rnd,x,h,z){
  const th=4+((rnd()*3)|0),top=h+th;
  if(top+3>=WY)return;
  for(let y=h+1;y<=top;y++)gset(x,y,z,B.LOG);
  for(let dy=top-2;dy<=top+1;dy++){
    const r=dy>=top?1:2;
    for(let dx=-r;dx<=r;dx++)for(let dz=-r;dz<=r;dz++){
      if(Math.abs(dx)===r&&Math.abs(dz)===r&&rnd()<.6)continue;
      leafAt(x+dx,dy,z+dz,B.LEAF);
    }
  }
}
function plantPine(rnd,x,h,z){
  const th=6+((rnd()*3)|0),top=h+th;
  if(top+2>=WY)return;
  for(let y=h+1;y<=top;y++)gset(x,y,z,B.LOG);
  for(let dy=h+3;dy<=top+1;dy++){
    const r=dy>top?0:((top-dy)%2===0?1:2);
    for(let dx=-r;dx<=r;dx++)for(let dz=-r;dz<=r;dz++){
      if(r===2&&Math.abs(dx)===2&&Math.abs(dz)===2)continue;
      leafAt(x+dx,dy,z+dz,B.PINE);
    }
  }
}

/* ---------- Bauwerke ---------- */
function findSite(rnd,sites,w,d,minDist){
  for(let tries=0;tries<60;tries++){
    const x0=14+((rnd()*(WX-28-w))|0),z0=14+((rnd()*(WZ-28-d))|0);
    if(Math.hypot(x0+w/2-WX/2,z0+d/2-WZ/2)<24)continue;
    let lo=99,hi=0;
    for(const [px,pz] of [[0,0],[w-1,0],[0,d-1],[w-1,d-1],[w>>1,d>>1]]){
      const g=groundFeet(x0+px,z0+pz);lo=Math.min(lo,g);hi=Math.max(hi,g);
    }
    if(lo<=SEA+2||hi-lo>3||hi>WY-18)continue;
    if(sites.some(s=>Math.hypot(s[0]-x0,s[1]-z0)<minDist))continue;
    sites.push([x0,z0]);
    return {x0,z0,y:hi};
  }
  return null;
}
/* Fundament auffüllen und Raum darüber freiräumen */
function prepSite(x0,z0,w,d,y,floor){
  for(let z=z0;z<z0+d;z++)for(let x=x0;x<x0+w;x++){
    for(let yy=y-1;yy>y-7&&yy>0;yy--){
      if(yy<y-1&&solid(x,yy,z))break;
      gset(x,yy,z,yy===y-1?floor:B.STONE);
    }
    for(let yy=y;yy<Math.min(WY,y+11);yy++)gset(x,yy,z,B.AIR);
  }
}
function genStructures(rnd){
  const sites=[];
  for(let i=0;i<16;i++){const s=findSite(rnd,sites,7,7,22);if(s)buildRuin(rnd,s);}
  for(let i=0;i<7;i++){const s=findSite(rnd,sites,9,7,34);if(s)buildBunker(rnd,s);}
  for(let i=0;i<8;i++){const s=findSite(rnd,sites,7,7,30);if(s)buildTower(rnd,s);}
  for(let i=0;i<16;i++){const s=findSite(rnd,sites,5,5,18);if(s)buildDepot(rnd,s);}
  for(let i=0;i<60;i++){
    const x=10+((rnd()*(WX-20))|0),z=10+((rnd()*(WZ-20))|0),y=groundFeet(x,z);
    if(y<=SEA+1||getB(x,y,z)!==B.AIR)continue;
    gset(x,y,z,i%2?B.CRATE:B.BARREL);
  }
}
function buildRuin(rnd,s){
  const {x0,z0,y}=s;
  prepSite(x0,z0,7,7,y,B.MOSS);
  for(let z=0;z<7;z++)for(let x=0;x<7;x++){
    if(x>0&&x<6&&z>0&&z<6)continue;
    if(rnd()<.22)continue;
    const h=1+((rnd()*4)|0);
    for(let k=0;k<h;k++)gset(x0+x,y+k,z0+z,rnd()<.7?B.MOSS:B.BRICK);
  }
  gset(x0+2+((rnd()*3)|0),y,z0+2+((rnd()*3)|0),B.CRATE);
  if(rnd()<.5)gset(x0+3,y+4,z0,B.LAMP);
}
function buildBunker(rnd,s){
  const {x0,z0,y}=s;
  prepSite(x0,z0,9,7,y,B.BRICK);
  for(let z=0;z<7;z++)for(let x=0;x<9;x++){
    const wall=x===0||x===8||z===0||z===6;
    if(wall)for(let k=0;k<3;k++)gset(x0+x,y+k,z0+z,B.BRICK);
    gset(x0+x,y+3,z0+z,B.METAL);
  }
  for(let k=0;k<2;k++){gset(x0+4,y+k,z0,B.AIR);gset(x0+3,y+k,z0,B.AIR);}       /* Tor */
  gset(x0,y+1,z0+3,B.GLASS);gset(x0+8,y+1,z0+3,B.GLASS);gset(x0+4,y+1,z0+6,B.GLASS);
  gset(x0+4,y+3,z0+3,B.LAMP);
  gset(x0+1,y,z0+5,B.CRATE);gset(x0+7,y,z0+5,B.CRATE);
  if(rnd()<.6)gset(x0+7,y,z0+1,B.CRATE);
  gset(x0+6,y,z0-1,B.BARREL);gset(x0+1,y,z0-1,B.BARREL);
}
function buildTower(rnd,s){
  const {x0,z0,y}=s,py=y+6;
  prepSite(x0,z0,7,7,y,B.PLANK);
  for(const [px,pz] of [[0,0],[6,0],[0,6],[6,6]])for(let k=0;k<6;k++)gset(x0+px,y+k,z0+pz,B.LOG);
  for(let z=0;z<7;z++)for(let x=0;x<7;x++){
    const hole=x>=2&&x<=4&&z>=2&&z<=4;
    if(!hole)gset(x0+x,py,z0+z,B.PLANK);
    const rim=x===0||x===6||z===0||z===6;
    if(rim&&(x+z)%2===0)gset(x0+x,py+1,z0+z,B.PLANK);
  }
  gset(x0+3,y-1,z0+3,B.PAD);                 /* Sprungfeld befördert auf die Plattform */
  gset(x0+1,py+1,z0+1,B.CRATE);
  gset(x0,py+2,z0,B.LAMP);
  if(rnd()<.5)gset(x0+5,py+1,z0+5,B.BARREL);
}
function buildDepot(rnd,s){
  const {x0,z0}=s;
  const n=4+((rnd()*3)|0);
  for(let i=0;i<n;i++){
    const x=x0+((rnd()*5)|0),z=z0+((rnd()*5)|0),y=groundFeet(x,z);
    if(getB(x,y,z)!==B.AIR)continue;
    gset(x,y,z,i<2?B.CRATE:B.BARREL);
  }
}

/* ---------- Laufzeit-Änderungen ---------- */
function setBlock(x,y,z,t){
  if(!inWorld(x,y,z))return false;
  const i=bIdx(x,y,z),old=blocks[i];
  if(old===t)return false;
  if(old===B.LAMP)lamps.delete(i);
  blocks[i]=t;edits.set(i,t);blockDmg.delete(i);
  if(t===B.LAMP)lamps.set(i,[x+.5,y+.5,z+.5]);
  updTop(x,z);markDirty(x,z);mapMark(x,z);
  return true;
}
const validBlock=t=>t===0||(Number.isInteger(t)&&!!BLOCKS[t]);
/* flache Liste [idx,typ,idx,typ,…] aus Spielstand oder Netzwerk – wird geprüft */
function applyEditList(flat){
  if(!Array.isArray(flat))return;
  const max=WX*WY*WZ;
  for(let k=0;k+1<flat.length;k+=2){
    const i=flat[k],t=flat[k+1];
    if(!Number.isInteger(i)||i<0||i>=max||!validBlock(t))continue;
    const p=idxToXYZ(i);setBlock(p[0],p[1],p[2],t);
  }
}
function editsToFlat(){const a=[];for(const [i,t] of edits)a.push(i,t);return a;}
function spawnPoint(){const x=WX>>1,z=WZ>>1;return [x+.5,surfaceFeet(x,z),z+.5];}
