'use strict';
/* ---------------- Voxel-Welt: Speicher, Generierung, Änderungen ---------------- */
let blocks=new Uint8Array(WX*WY*WZ);
let hTop=new Uint8Array(WX*WZ);      /* höchster Block je Spalte (ohne Wasser) – für Himmelslicht */
let biomeMap=new Uint8Array(WX*WZ);  /* Biom je Spalte (BIOME.*) */
const edits=new Map();                 /* idx -> Blocktyp: Abweichungen von der generierten Welt */
const lamps=new Map();                 /* idx -> [x,y,z,Blocktyp] Lichtquellen (Blockmitte) */
const turrets=new Map();               /* idx -> {x,y,z,cd,yaw} Geschütze (Blockmitte) */
let worldSeed=0;
let biomeSeeds=[];                     /* Keimpunkte der Regionen [x,z,Biom] · Index 0 = Wiese am Startpunkt */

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
function biomeAt(x,z){return biomeMap[clamp(Math.floor(x),0,WX-1)+clamp(Math.floor(z),0,WZ-1)*WX];}

/* Lichtquellen und Geschütze nachführen, wenn aus Block old der Block t wird */
function trackBlock(i,x,y,z,old,t){
  if(LIGHT_BLOCKS[old])lamps.delete(i);
  if(old===B.TURRET)turrets.delete(i);
  if(emitsLight(t,x,z))lamps.set(i,[x+.5,y+.5,z+.5,t]);
  if(t===B.TURRET)turrets.set(i,{x:x+.5,y:y+.5,z:z+.5,cd:0,yaw:0});
  fire('blockSet',i,old,t);
}
/* Generator-Setzer: ohne Änderungsprotokoll */
function gset(x,y,z,t){
  if(!inWorld(x,y,z))return;
  const i=bIdx(x,y,z),old=blocks[i];
  if(old===t)return;
  blocks[i]=t;
  trackBlock(i,x,y,z,old,t);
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
/* Fusshöhe auf dem Gelände – Pflanzen (Bäume, Kakteen, Pilze) werden ignoriert */
function groundFeet(x,z){
  x=clamp(x|0,0,WX-1);z=clamp(z|0,0,WZ-1);
  for(let y=WY-1;y>=0;y--){
    const t=blocks[bIdx(x,y,z)];
    if(t&&t!==B.WATER&&!PLANT_BLOCKS.has(t))return y+1;
  }
  return 1;
}

/* ---------- Generierung ---------- */
// Die Kantenlänge bestimmt sämtliche Blockindizes, auch in Bauwerken und Spielständen.
function worldSize(mode,size){
  return mode==='expedition'&&(size===EXP_SIZE||size===LEGACY_EXP_SIZE)?size:CLASSIC_SIZE;
}
const worldHeight=size=>size===EXP_SIZE?MAX_HEIGHT:64;
function resizeWorld(size){
  if(WX===size)return false;
  WY=worldHeight(size);SEA=size===EXP_SIZE?25:13;
  WX=WZ=size;NCX=NCZ=size/CH;
  blocks=new Uint8Array(size*size*WY);
  hTop=new Uint8Array(size*size);biomeMap=new Uint8Array(size*size);
  if(mapBase){mapBase.width=mapBase.height=size;}
  initChunks();
  return true;
}
function genWorld(seed){
  worldSeed=seed>>>0;
  frontierReset();
  blocks.fill(0);edits.clear();lamps.clear();turrets.clear();
  const rnd=mulberry32(worldSeed^0x9e3779b9);
  biomeSeeds=genBiomeSeeds(mulberry32(worldSeed^0x51ed270b),worldSeed);
  genTerrain(worldSeed);
  genCrystals(rnd,genCaves(rnd));
  const camp=campSpot(rnd);
  genPlants(rnd,worldSeed,camp);
  genStructures(rnd,camp);
  fire('gen',camp);                                                  /* Module setzen eigene Bauten (nach allem anderen: der Zufallsstrom bleibt gleich) */
  for(let z=0;z<WZ;z++)for(let x=0;x<WX;x++)updTop(x,z);
}
function rndShuffle(a,rnd){
  for(let i=a.length-1;i>0;i--){const j=(rnd()*(i+1))|0,t=a[i];a[i]=a[j];a[j]=t;}
  return a;
}
function rawHeight(x,z,s){
  const e=fbm(x/90,z/90,s,4);
  const m=sstep(.52,.80,fbm(x/140+31,z/140-17,s+7,3));
  const ridge=WX===EXP_SIZE?m*m*18:0;
  return {h:SEA-8+e*32+m*m*27+ridge,m};
}
/* Rohhöhe mit Küstenabfall, aber ohne Biom-Formung – zum Beurteilen von Keimpunkten */
function coastHeight(x,z,s){
  return lerp(rawHeight(x,z,s).h,SEA-6,sstep(.78,.97,Math.max(Math.abs(x/WX*2-1),Math.abs(z/WZ*2-1))));
}
/* Regionen: ein fester Wiesen-Keim in der Kartenmitte, dazu bis zu 11 Keime mit Mindestabstand.
   Die ersten sechs bekommen je eines der Sonder-Biome – so enthält jede Welt alle Biome. */
function genBiomeSeeds(rnd,s){
  const pts=[[WX/2,WZ/2,BIOME.MEADOW]];
  for(let pass=0;pass<3&&pts.length<12;pass++){
    const minD=[48,42,34][pass];
    for(let t=0;t<300&&pts.length<12;t++){
      const x=34+rnd()*(WX-68),z=34+rnd()*(WZ-68);
      if(pts.some(p=>Math.hypot(p[0]-x,p[1]-z)<minD))continue;
      if(pass<2){                                       /* bevorzugt begehbares Land, weder Meer noch Hochgebirge */
        let ok=0;
        for(const [dx,dz] of [[0,0],[14,0],[-14,0],[0,14],[0,-14]]){const h=coastHeight(x+dx,z+dz,s);if(h>SEA+1&&h<SEA+19)ok++;}
        if(ok<4)continue;
      }
      pts.push([x,z,BIOME.MEADOW]);
    }
  }
  const first=rndShuffle([BIOME.DESERT,BIOME.SNOW,BIOME.SWAMP,BIOME.ASH,BIOME.SHROOM,BIOME.AUTUMN],rnd);
  const rest=rndShuffle([BIOME.MEADOW,BIOME.AUTUMN,BIOME.DESERT,BIOME.SNOW,BIOME.SWAMP,BIOME.ASH,BIOME.SHROOM],rnd);
  for(let i=1;i<pts.length;i++)pts[i][2]=i<=6?first[i-1]:rest[(i-7)%7];
  return pts;
}
function genTerrain(s){
  const cx=WX/2,cz=WZ/2,S=biomeSeeds,n=S.length;
  const spawnH=clamp(rawHeight(cx,cz,s).h,SEA+4,SEA+19);
  for(let z=0;z<WZ;z++)for(let x=0;x<WX;x++){
    let h=rawHeight(x,z,s).h,lava=false;
    const rc=Math.hypot(x-cx,z-cz);
    /* Region = nächster Keim in verrauschten Koordinaten · gap = Abstand zur Regionsgrenze (0 an der Grenze) */
    const qx=x+(fbm(x/34+7,z/34-3,s+31,2)-.5)*30,qz=z+(fbm(x/34-11,z/34+5,s+37,2)-.5)*30;
    let d1=1e9,d2=1e9,k=0;
    for(let i=0;i<n;i++){
      let d=Math.hypot(qx-S[i][0],qz-S[i][1]);
      if(i===0)d-=26+40*(1-sstep(24,34,rc));                           /* Startwiese: Radius 28 bleibt sicher Wiese */
      if(d<d1){d2=d1;d1=d;k=i;}else if(d<d2)d2=d;
    }
    const reg=S[k][2],gap=d2-d1,w=sstep(1,20,gap);
    if(reg===BIOME.SWAMP)h=lerp(h,SEA+.2+(fbm(x/13,z/13,s+41,3)-.5)*6,sstep(1,30,gap));   /* flach, mit Tümpeln */
    else if(reg===BIOME.ASH){
      const pool=fbm(x/12,z/12,s+55,2);
      h=lerp(h+(fbm(x/9,z/9,s+51,2)-.5)*9*w,h-1.2,sstep(.67,.735,pool)*w);                 /* zerklüftet, Lavatümpel eben */
      lava=w>.55&&(pool>.735||(Math.abs(fbm(x/21,z/21,s+53,2)-.5)<.011&&vnoise(x/8,z/8,s+57)>.35));
    }else if(reg===BIOME.DESERT)h+=Math.sin((x*.8+z*.5)/3+fbm(x/30,z/30,s+65,2)*9)*1.5*w; /* Dünen */
    const edge=Math.max(Math.abs(x/WX*2-1),Math.abs(z/WZ*2-1))+(fbm(x/28,z/28,s+3,2)-.5)*.14;
    h=lerp(h,SEA-6,sstep(.78,.97,edge));                              /* Insel: Küste fällt ins Meer ab */
    h=Math.min(h,SEA+19.4+Math.max(0,rc-28)*1.2);                         /* kein Fels und kein Gipfel auf der Startwiese */
    h=lerp(h,spawnH,1-sstep(7,24,rc));                                /* Plateau am Startpunkt */
    h=clamp(Math.round(h),2,WY-10);
    let bio=reg;                                                       /* Gipfel und Fels entstehen aus der Höhe */
    if(h>=SEA+28)bio=BIOME.SNOW;
    else if(h>=SEA+21&&reg!==BIOME.SNOW)bio=BIOME.ROCK;
    biomeMap[x+z*WX]=bio;
    fillColumn(x,z,h,bio,reg,s,lava&&bio===BIOME.ASH&&h>SEA+1);
  }
}
function fillColumn(x,z,h,bio,reg,s,lava){
  const beach=h<=SEA+1,ashy=reg===BIOME.ASH;
  let top=B.GRASS,sub=B.DIRT;
  if(bio===BIOME.ROCK){sub=ashy?B.BASALT:B.STONE;top=hash2(x,z,s+5)<.035?B.ORE:sub;}
  else if(bio===BIOME.SWAMP){sub=B.MUD;top=h>=SEA+2&&fbm(x/9,z/9,s+43,2)>.52?B.GRASS:B.MUD;}
  else if(bio===BIOME.ASH){sub=B.BASALT;top=lava?B.LAVA:(h<SEA||vnoise(x/4,z/4,s+9)>.7?B.BASALT:B.ASH);}
  else if(beach||bio===BIOME.DESERT)top=sub=B.SAND;
  else if(bio===BIOME.SNOW){top=B.SNOW;sub=h>=SEA+25?B.STONE:B.DIRT;}
  else if(bio===BIOME.SHROOM)top=B.MYCEL;
  for(let y=0;y<=h;y++){
    let t;
    if(y===0)t=B.BEDROCK;
    else if(y<h-3)t=(y<h-5&&hash3(x,y,z,s)<.014)?B.ORE:B.STONE;
    else t=y===h?top:sub;
    blocks[bIdx(x,y,z)]=t;
  }
  if(bio===BIOME.DESERT&&h>4)blocks[bIdx(x,h-3,z)]=B.SANDSTONE;
  for(let y=h+1;y<=SEA;y++)blocks[bIdx(x,y,z)]=B.WATER;
  /* Schneeland: Seen und flache Küste sind zugefroren */
  if(reg===BIOME.SNOW&&h<SEA&&h>=SEA-3-((vnoise(x/9,z/9,s+71)*4)|0))blocks[bIdx(x,SEA,z)]=B.ICE;
  if(lava&&emitsLight(B.LAVA,x,z))lamps.set(bIdx(x,h,z),[x+.5,h+.5,z+.5,B.LAVA]);
}
/* Wurmhöhlen durch Hügel und Berge (nur über dem Meeresspiegel, Wasser fliesst nicht).
   Gibt Punkte entlang der Gänge zurück – dort wachsen später Kristalle */
function genCaves(rnd){
  const pts=[];
  for(let i=0;i<(WX===EXP_SIZE?58:30);i++){
    let x=20+rnd()*(WX-40),z=20+rnd()*(WZ-40);
    const top=surfaceFeet(x|0,z|0);
    if(top<SEA+9)continue;
    let y=SEA+3+rnd()*(top-SEA-5),ya=rnd()*Math.PI*2,pa=(rnd()-.5)*.6;
    const len=50+rnd()*70,r=1.7+rnd()*1.1;
    for(let st=0;st<len;st++){
      if(Math.hypot(x-WX/2,z-WZ/2)>20)carveSphere(x,y,z,r+Math.sin(st*.3)*.5);   /* Startplatz bleibt heil */
      if(st%4===2)pts.push([x,y,z]);
      x+=Math.cos(ya)*Math.cos(pa)*1.3;z+=Math.sin(ya)*Math.cos(pa)*1.3;y+=Math.sin(pa)*1.3;
      ya+=(rnd()-.5)*.55;pa=clamp(pa+(rnd()-.5)*.35,-.55,.55);
      if(y<SEA+4)pa=Math.abs(pa);
      if(x<8||x>WX-8||z<8||z>WZ-8)break;
    }
  }
  if(WX===EXP_SIZE)deepCaves(pts);
  return pts;
}
function carveSphere(cx,cy,cz,r,minY=SEA+2){
  const r2s=r*r;
  for(let y=Math.floor(cy-r);y<=cy+r;y++){
    if(y<minY||y>=WY)continue;
    for(let z=Math.floor(cz-r);z<=cz+r;z++)for(let x=Math.floor(cx-r);x<=cx+r;x++){
      if(!inWorld(x,y,z))continue;
      const dx=x+.5-cx,dy=y+.5-cy,dz=z+.5-cz,t=blocks[bIdx(x,y,z)];
      if(dx*dx+dy*dy+dz*dz<=r2s&&t!==B.BEDROCK&&t!==B.LAVA)blocks[bIdx(x,y,z)]=B.AIR;
    }
  }
}
/* Kristalle: kleine Gruppen in Höhlenwänden, dazu einzelne im offenen Fels. Jeder Kristall ist eine Lichtquelle,
   deshalb insgesamt höchstens rund 130 */
function genCrystals(rnd,pts){
  const NB=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
  const rock=t=>t===B.STONE||t===B.BASALT;
  const open=(x,y,z)=>NB.some(d=>getB(x+d[0],y+d[1],z+d[2])===B.AIR);
  const stride=Math.max(1,Math.ceil(pts.length/110));
  let n=0;
  for(let c=(rnd()*stride)|0;c<pts.length&&n<96;c+=stride)for(let tryN=0,hit=false;tryN<6&&!hit;tryN++){
    const p=pts[c],a=rnd()*Math.PI*2,e=(rnd()-.4)*1.5,dx=Math.cos(a)*Math.cos(e),dy=Math.sin(e),dz=Math.sin(a)*Math.cos(e);
    for(let st=1;st<14;st++){                                  /* vom Gang aus bis zur Wand tasten */
      const x=Math.floor(p[0]+dx*st*.5),y=Math.floor(p[1]+dy*st*.5),z=Math.floor(p[2]+dz*st*.5),t=getB(x,y,z);
      if(t===B.AIR)continue;
      if(rock(t)&&y>1){
        gset(x,y,z,B.CRYSTAL);n++;hit=true;
        for(let k=(rnd()*3)|0;k>0;k--){
          const d=NB[(rnd()*6)|0],ex=x+d[0],ey=y+d[1],ez=z+d[2];
          if(rock(getB(ex,ey,ez))&&ey>1&&open(ex,ey,ez)){gset(ex,ey,ez,B.CRYSTAL);n++;}
        }
      }
      break;
    }
  }
  /* offener Fels; in Welten fast ohne Gebirge notfalls irgendwo im Gelände */
  const want=Math.max(64,n+16);
  for(let t=0;t<7000&&n<want;t++){
    const x=8+((rnd()*(WX-16))|0),z=8+((rnd()*(WZ-16))|0),y=surfaceFeet(x,z)-1,b=blocks[bIdx(x,y,z)];
    if(y<=SEA+1||Math.hypot(x-WX/2,z-WZ/2)<26)continue;
    if(rock(b)?biomeMap[x+z*WX]===BIOME.ROCK||t>=3000:t>=5000&&b!==B.LAVA&&b!==B.ICE&&b!==B.CRYSTAL){gset(x,y,z,B.CRYSTAL);n++;}
  }
}
function genPlants(rnd,s,camp){
  const used=new Uint8Array(WX*WZ);
  const cx=WX/2,cz=WZ/2;
  for(let i=0;i<3600;i++){
    const x=6+((rnd()*(WX-12))|0),z=6+((rnd()*(WZ-12))|0),bio=biomeMap[x+z*WX];
    const dn=fbm(x/50,z/50,s+21,2),dens=dn*dn*2.4;
    const p=bio===BIOME.SWAMP?.3:(bio===BIOME.SHROOM?.8:(bio===BIOME.ASH?.55:(bio===BIOME.AUTUMN?.4+dens:dens)));
    if(rnd()>p||used[x+z*WX]||Math.hypot(x-cx,z-cz)<9||Math.hypot(x-camp.bx,z-camp.bz)<7)continue;
    const top=surfaceFeet(x,z)-1,t=blocks[bIdx(x,top,z)];
    let r=2;
    if(bio===BIOME.SWAMP){
      if(top<SEA-1||(t!==B.MUD&&t!==B.GRASS))continue;               /* auch im flachen Wasser */
      plantSwampTree(rnd,x,top,z);r=4;
    }
    else if(t===B.GRASS)plantTree(rnd,x,top,z,bio===BIOME.AUTUMN&&rnd()<.9?B.AUTUMN:B.LEAF);
    else if(t===B.SNOW)plantPine(rnd,x,top,z);
    else if(t===B.SAND&&bio===BIOME.DESERT&&top>SEA+1){
      const q=rnd();
      if(q<.25){const n=2+((rnd()*3)|0);for(let k=1;k<=n;k++)gset(x,top+k,z,B.CACTUS);}
      else if(q<.32)plantRock(rnd,x,top,z);
      else continue;
    }
    else if(t===B.MYCEL){
      if(rnd()<.45)r=plantShroom(rnd,x,top,z)+3;                       /* Abstand hält die Hüte oben frei */
      else{gset(x,top+1,z,B.STEM);gset(x,top+2,z,B.CAP);r=1;}
    }
    else if((t===B.ASH||t===B.BASALT)&&bio===BIOME.ASH&&top>SEA){
      const q=rnd();
      if(q<.4)plantDeadTree(rnd,x,top,z);
      else if(q<.75)plantBasalt(rnd,x,top,z);
      else continue;
    }
    else continue;
    for(let dz=-r;dz<=r;dz++)for(let dx=-r;dx<=r;dx++)used[clamp(x+dx,0,WX-1)+clamp(z+dz,0,WZ-1)*WX]=1;
  }
}
function leafAt(x,y,z,t){if(inWorld(x,y,z)&&blocks[bIdx(x,y,z)]===B.AIR)blocks[bIdx(x,y,z)]=t;}
function plantTree(rnd,x,h,z,leaf){
  const th=4+((rnd()*3)|0),top=h+th;
  if(top+3>=WY)return;
  for(let y=h+1;y<=top;y++)gset(x,y,z,B.LOG);
  for(let dy=top-2;dy<=top+1;dy++){
    const r=dy>=top?1:2;
    for(let dx=-r;dx<=r;dx++)for(let dz=-r;dz<=r;dz++){
      if(Math.abs(dx)===r&&Math.abs(dz)===r&&rnd()<.6)continue;
      leafAt(x+dx,dy,z+dz,leaf||B.LEAF);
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
/* Sumpfbaum: kurzer Stamm (ragt 3–4 über Boden bzw. Wasser), breite flache Krone, hängende Ranken */
function plantSwampTree(rnd,x,h,z){
  const th=3+((rnd()*2)|0),top=Math.max(h,SEA)+th;
  for(let y=h+1;y<=top;y++)gset(x,y,z,B.LOG);
  for(let dx=-3;dx<=3;dx++)for(let dz=-3;dz<=3;dz++){
    const d=dx*dx+dz*dz;
    if(d>10||(d>=9&&rnd()<.5))continue;
    leafAt(x+dx,top+1,z+dz,B.SWLEAF);
    if(d<=2)leafAt(x+dx,top+2,z+dz,B.SWLEAF);
    if(d>=4&&rnd()<.2)for(let k=(rnd()*(th-2))|0;k>=0;k--)leafAt(x+dx,top-k,z+dz,B.SWLEAF);   /* Kopfhöhe bleibt frei */
  }
}
/* Verkohlter Baum ohne Laub */
function plantDeadTree(rnd,x,h,z){
  const th=3+((rnd()*4)|0);
  for(let y=h+1;y<=h+th;y++)gset(x,y,z,B.DEADWOOD);
  for(let k=1+((rnd()*3)|0);k>0;k--){
    const a=(rnd()*4)|0,dx=[1,-1,0,0][a],dz=[0,0,1,-1][a],y=h+2+((rnd()*(th-1))|0);
    leafAt(x+dx,y,z+dz,B.DEADWOOD);
    if(rnd()<.6)leafAt(x+dx*2,y+1,z+dz*2,B.DEADWOOD);
  }
}
/* Basaltsäulen: 1–3 Säulen nebeneinander, 2–6 hoch */
function plantBasalt(rnd,x,h,z){
  for(let k=(rnd()*3)|0;k>=0;k--){
    const px=x+(k?((rnd()*3)|0)-1:0),pz=z+(k?((rnd()*3)|0)-1:0);
    for(let y=h+2+((rnd()*5)|0);y>0&&!solid(px,y,pz);y--)gset(px,y,pz,B.BASALT);
  }
}
/* Riesenpilz: Stamm 4–8, flach gewölbter Hut (Radius 2–3, 1–2 Lagen). Gibt den Hutradius zurück */
function plantShroom(rnd,x,h,z){
  const th=4+((rnd()*5)|0),r=2+((rnd()*2)|0),cy=h+th+1,two=rnd()<.65;
  if(cy+3>=WY)return r;
  for(let y=h+1;y<cy;y++)gset(x,y,z,B.STEM);
  for(let dx=-r;dx<=r;dx++)for(let dz=-r;dz<=r;dz++){
    const d=dx*dx+dz*dz;
    if(d>r*r+1)continue;
    leafAt(x+dx,r===3&&d>=8?cy-1:cy,z+dz,B.CAP);                      /* grosser Hut: Rand hängt eine Stufe tiefer */
    if(two&&d<=(r-1)*(r-1)+1)leafAt(x+dx,cy+1,z+dz,B.CAP);
  }
  return r;
}
/* Sandsteinfelsen in der Wüste */
function plantRock(rnd,x,h,z){
  for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
    const mid=!dx&&!dz;
    if(!mid&&rnd()<.45)continue;
    const g=surfaceFeet(x+dx,z+dz);
    if(Math.abs(g-h-1)>1)continue;
    for(let k=(mid?2:1)+((rnd()*2)|0);k>0;k--)gset(x+dx,g+k-1,z+dz,B.SANDSTONE);
  }
}

/* ---------- Bauwerke ---------- */
/* Bauplatz suchen. o.bio = verlangtes Biom (gesucht wird rund um dessen Keimpunkte) ·
   o.wet = Boden am oder knapp unter dem Wasserspiegel erlaubt (Sumpf: Fundament bzw. Stelzen im Wasser) */
function findSite(rnd,sites,w,d,minDist,o){
  o=o||{};
  const seeds=o.bio===undefined?null:biomeSeeds.filter(p=>p[2]===o.bio);
  if(seeds&&!seeds.length)return null;
  for(let tries=0,max=o.tries||60;tries<max;tries++){
    let x0,z0;
    if(seeds){
      const p=seeds[(rnd()*seeds.length)|0];
      x0=Math.round(p[0]+(rnd()-.5)*80-w/2);z0=Math.round(p[1]+(rnd()-.5)*80-d/2);
      if(x0<14||z0<14||x0>WX-14-w||z0>WZ-14-d||biomeMap[x0+(w>>1)+(z0+(d>>1))*WX]!==o.bio)continue;
    }else{x0=14+((rnd()*(WX-28-w))|0);z0=14+((rnd()*(WZ-28-d))|0);}
    if(Math.hypot(x0+w/2-WX/2,z0+d/2-WZ/2)<24)continue;
    let lo=99,hi=0;
    for(const [px,pz] of [[0,0],[w-1,0],[0,d-1],[w-1,d-1],[w>>1,d>>1]]){
      const g=groundFeet(x0+px,z0+pz);lo=Math.min(lo,g);hi=Math.max(hi,g);
    }
    if((o.wet?lo<SEA-1:lo<=SEA+2)||hi-lo>3||hi>WY-18)continue;
    if(sites.some(s=>Math.hypot(s[0]-x0,s[1]-z0)<minDist))continue;
    sites.push([x0,z0]);
    return {x0,z0,y:o.wet?Math.max(hi,SEA+1):hi};
  }
  return null;
}
/* Fundament auffüllen und Raum darüber freiräumen */
function prepSite(x0,z0,w,d,y,floor){
  clearPlants(x0,z0,x0+w-1,z0+d-1);
  for(let z=z0;z<z0+d;z++)for(let x=x0;x<x0+w;x++){
    for(let yy=y-1;yy>y-7&&yy>0;yy--){
      if(yy<y-1&&solid(x,yy,z))break;
      gset(x,yy,z,yy===y-1?floor:B.STONE);
    }
    for(let yy=y;yy<Math.min(WY,y+11);yy++)gset(x,yy,z,B.AIR);
  }
}
/* Bäume, Pilze und Kakteen in einem Rechteck entfernen (Grenzen inklusive). Fällt dabei ein Stamm, verschwindet
   auch seine Krone ausserhalb des Rechtecks – sonst blieben Laubreste in der Luft hängen */
function clearPlants(x0,z0,x1,z1){
  const trunk=t=>t===B.LOG||t===B.STEM||t===B.DEADWOOD||t===B.CACTUS;
  const strip=(x,z,all)=>{
    let hit=false;
    for(let y=WY-1;y>0;y--){
      const t=blocks[bIdx(x,y,z)];
      if(!PLANT_BLOCKS.has(t)){if(t&&t!==B.WATER)break;continue;}
      if(trunk(t)){
        if(all)hit=true;
        else if(t!==B.STEM||getB(x,y+1,z)===B.STEM||getB(x,y-1,z)===B.STEM)continue;      /* kleiner Pilz ohne Hut: weg damit */
      }
      gset(x,y,z,B.AIR);
    }
    return hit;
  };
  x0=Math.max(0,x0);z0=Math.max(0,z0);x1=Math.min(WX-1,x1);z1=Math.min(WZ-1,z1);
  for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
    if(!strip(x,z,true))continue;
    for(let dz=-3;dz<=3;dz++)for(let dx=-3;dx<=3;dx++){
      const px=x+dx,pz=z+dz;
      if(px>=0&&px<WX&&pz>=0&&pz<WZ&&(px<x0||px>x1||pz<z0||pz>z1))strip(px,pz,false);
    }
  }
}
function genStructures(rnd,camp){
  const sites=[];
  let s;
  buildCamp(camp);
  if(WX===EXP_SIZE)planMines(sites);
  for(let i=0;i<7;i++){s=findSite(rnd,sites,9,7,34);if(s)buildBunker(rnd,s);}
  /* Schreine: je einer in Sumpf, Aschland, Pilzwald, Wüste, Schneeland und Herbstwald, der Rest irgendwo */
  let shrines=0;
  for(const bio of [BIOME.SWAMP,BIOME.ASH,BIOME.SHROOM,BIOME.DESERT,BIOME.SNOW,BIOME.AUTUMN]){
    if((s=findSite(rnd,sites,5,5,20,{bio,wet:bio===BIOME.SWAMP,tries:260}))){buildShrine(rnd,s);shrines++;}
  }
  for(let i=2+((rnd()*2)|0);i>0;i--)if((s=findSite(rnd,sites,9,9,26,{bio:BIOME.DESERT,tries:140})))buildPyramid(rnd,s);
  for(let i=2+((rnd()*2)|0);i>0;i--)if((s=findSite(rnd,sites,5,5,18,{bio:BIOME.SWAMP,wet:true,tries:140})))buildHut(rnd,s);
  for(let i=0;i<8;i++){s=findSite(rnd,sites,7,7,30);if(s)buildTower(rnd,s);}
  for(let i=0;i<8&&shrines<9;i++)if((s=findSite(rnd,sites,5,5,20))){buildShrine(rnd,s);shrines++;}
  for(let i=0;i<16;i++){s=findSite(rnd,sites,7,7,22);if(s)buildRuin(rnd,s);}
  for(let i=0;i<16;i++){s=findSite(rnd,sites,5,5,18);if(s)buildDepot(rnd,s);}
  for(let i=0;i<60;i++){
    const x=10+((rnd()*(WX-20))|0),z=10+((rnd()*(WZ-20))|0),y=groundFeet(x,z);
    if(y<=SEA+1||getB(x,y,z)!==B.AIR||getB(x,y-1,z)===B.LAVA||Math.hypot(x-WX/2,z-WZ/2)<8)continue;
    gset(x,y,z,i%2?B.CRATE:B.BARREL);
  }
}
/* Startlager: Automat, Kiste und Lampenpfosten bei einem Holzunterstand, 10–14 Blöcke vom Startpunkt
   und zur Kartenmitte hin offen. Der Platz wird vor den Pflanzen festgelegt, damit dort keine Bäume wachsen */
function campSpot(rnd){
  const k=(rnd()*4)|0,ox=[1,-1,0,0][k],oz=[0,0,1,-1][k],j=((rnd()*5)|0)-2;
  return {ox,oz,bx:(WX>>1)+ox*11-oz*j,bz:(WZ>>1)+oz*11+ox*j};
}
function buildCamp(c){
  const {ox,oz,bx,bz}=c,lx=-oz,lz=ox;
  const at=(u,v)=>[bx+lx*u+ox*v,bz+lz*u+oz*v];                        /* u = seitlich · v = vom Startpunkt weg */
  const a=at(-3,-1),b=at(3,2),x0=Math.min(a[0],b[0]),z0=Math.min(a[1],b[1]),w=Math.abs(a[0]-b[0])+1,d=Math.abs(a[1]-b[1])+1;
  const f=at(0,-1),y=groundFeet(f[0],f[1]);
  prepSite(x0,z0,w,d,y,B.PLANK);
  const put=(u,v,dy,t)=>{const p=at(u,v);gset(p[0],y+dy,p[1],t);};
  for(let u=-2;u<=2;u++)for(let v=0;v<=2;v++){
    put(u,v,3,B.PLANK);
    if(Math.abs(u)===2&&v!==1)for(let dy=0;dy<3;dy++)put(u,v,dy,B.LOG);
    else if(v===2)for(let dy=0;dy<3;dy++)put(u,v,dy,B.PLANK);
  }
  put(0,1,0,B.VENDOR);put(1,1,0,B.CRATE);
  put(3,-1,0,B.LOG);put(3,-1,1,B.LOG);put(3,-1,2,B.LAMP);
  fire('camp',at,y,put);
  if(WX===EXP_SIZE)detailSite('camp',{at,y,put});
}
/* Schrein: Sockel 5×5, Podest 3×3, darauf der Schreinblock; an den Ecken 2–4 niedrige Säulen */
function buildShrine(rnd,s){
  const {x0,z0,y}=s,mat=biomeAt(x0+2,z0+2)===BIOME.ASH?B.BASALT:B.MOSS;
  prepSite(x0,z0,5,5,y,mat);
  for(let z=1;z<4;z++)for(let x=1;x<4;x++)gset(x0+x,y,z0+z,mat);
  gset(x0+2,y+1,z0+2,B.SHRINE);
  const corners=rndShuffle([[0,0],[4,0],[0,4],[4,4]],rnd);
  for(let i=2+((rnd()*3)|0);i>0;i--)for(let k=1+((rnd()*2)|0);k>=0;k--)gset(x0+corners[i-1][0],y+k,z0+corners[i-1][1],mat);
}
/* Stufenpyramide 9×9 mit Kammer (2 Kisten, Lampe in der Decke) und Gang von einer Seite */
function buildPyramid(rnd,s){
  const {x0,z0,y}=s,side=(rnd()*4)|0;
  const at=(u,v)=>side===0?[x0+u,z0+v]:(side===1?[x0+8-u,z0+8-v]:(side===2?[x0+v,z0+u]:[x0+8-v,z0+8-u]));
  prepSite(x0,z0,9,9,y,B.SANDSTONE);
  for(let k=0;k<5;k++)for(let z=k;z<9-k;z++)for(let x=k;x<9-k;x++)gset(x0+x,y+k,z0+z,B.SANDSTONE);
  const put=(u,v,dy,t)=>{const p=at(u,v);gset(p[0],y+dy,p[1],t);};
  for(let u=3;u<=5;u++)for(let v=3;v<=5;v++){put(u,v,0,B.AIR);put(u,v,1,B.AIR);}
  for(let v=0;v<3;v++){put(4,v,0,B.AIR);put(4,v,1,B.AIR);}
  put(3,5,0,B.CRATE);put(5,5,0,B.CRATE);put(4,4,2,B.LAMP);
}
/* Pfahlhütte im Sumpf: Plattform auf vier Stelzen, Stufen vor der Tür, innen Kiste und Lampe */
function buildHut(rnd,s){
  const {x0,z0,y}=s,py=y+2;
  clearPlants(x0,z0-2,x0+4,z0+4);
  for(let z=0;z<5;z++)for(let x=0;x<5;x++){
    const corner=(x===0||x===4)&&(z===0||z===4),rim=x===0||x===4||z===0||z===4;
    for(let yy=py+1;yy<py+6;yy++)gset(x0+x,yy,z0+z,B.AIR);
    gset(x0+x,py,z0+z,B.PLANK);gset(x0+x,py+3,z0+z,B.PLANK);
    if(corner)for(let yy=py+3;yy>0&&(yy>=py||!solid(x0+x,yy,z0+z));yy--)gset(x0+x,yy,z0+z,B.LOG);
    else if(rim){gset(x0+x,py+1,z0+z,B.PLANK);gset(x0+x,py+2,z0+z,B.PLANK);}
  }
  gset(x0+2,py+1,z0,B.AIR);gset(x0+2,py+2,z0,B.AIR);                  /* Tür */
  gset(x0,py+2,z0+2,B.AIR);gset(x0+4,py+2,z0+2,B.AIR);gset(x0+2,py+2,z0+4,B.AIR);   /* Fensterluken */
  gset(x0+2,py+3,z0+2,B.LAMP);gset(x0+1,py+1,z0+3,B.CRATE);
  for(let k=1;k<=4;k++){                                               /* Stufen bis auf den Boden */
    const top=py-k,g=groundFeet(x0+2,z0-k);
    if(top<g)break;
    for(let yy=top;yy>0&&!solid(x0+2,yy,z0-k);yy--)gset(x0+2,yy,z0-k,B.PLANK);
  }
  if(WX===EXP_SIZE)detailSite('hut',s);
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
  const shrine=rnd()<.5,kz=2+((rnd()*3)|0);
  let kx=2+((rnd()*3)|0);
  if(shrine){                                                          /* Schrein auf einem Sockel in der Mitte */
    if(kx===3&&kz===3)kx=2;
    gset(x0+3,y,z0+3,B.MOSS);gset(x0+3,y+1,z0+3,B.SHRINE);
  }else{for(let k=0;k<4;k++)gset(x0+3,y+k,z0,B.MOSS);gset(x0+3,y+4,z0,B.LAMP);}
  gset(x0+kx,y,z0+kz,B.CRATE);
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
  gset(x0+1,y,z0+2,B.VENDOR);                                          /* Automat an der Innenwand */
  gset(x0+6,y,z0-1,B.BARREL);gset(x0+1,y,z0-1,B.BARREL);
  if(WX===EXP_SIZE){
    detailSite('bunker',s);
    FRONTIER.sites.push([x0+6,y,z0+4]);
  }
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
  if(WX===EXP_SIZE){
    detailSite('tower',s);
    FRONTIER.sites.push([x0+5,y+7,z0+2]);
  }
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
  blocks[i]=t;edits.set(i,t);blockDmg.delete(i);
  trackBlock(i,x,y,z,old,t);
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
