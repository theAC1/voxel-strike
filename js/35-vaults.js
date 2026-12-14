'use strict';
/* ---------------- Gewölbe (Issue #11) ----------------
   Vier unterirdische Anlagen je Welt, in jedem Modus: Torbau an der Oberfläche, Treppe, 5–7 Räume in einer Kette, am Ende Wächter und Schatzkammer.
   Welt       on('gen') baut die Anlagen nach allen anderen Bauten, nur aus dem Seed (eigener Zufallsstrom, nie Math.random). Die Raumliste
              vaults leitet jeder Client selbst ab; sie wird weder gespeichert noch gesendet. Räume liegen zwischen Höhe 3 und 12 ganz im Fels,
              die Hülle aus Gewölbestein (Blöcke 56–61, alle in FIXED_BLOCKS) hält Wasser, Höhlen und Spitzhacken draussen. Innen darf gebaut werden.
   Räume      combat (ein Trupp, offener Rückweg) · trap (Geräte aus 32-devices.js als «Weltgeräte»: Feld w, ohne Energie, ohne Besitzer, nicht abbaubar) ·
              dark (keine Lampen, Kriecher aus Nischen) · store (zwei Kisten, Automat) · guard (Wächter mit Zusatzfähigkeit je Biom) · treasure (Truhe).
   Ablauf     Nur der Host: vaultAuth() löst Räume aus, lässt Gegner erscheinen und hält die Türen im Sollzustand (Türen = normale Block-Edits).
              Ein Kampf ruht, sobald kein stehender Spieler mehr im Raum ist (Tod, Abgang, am Boden): die Türen öffnen, der Stand bleibt.
   Zustand    G.vaults[i] = {c Bits erledigter Räume · o Truhe geöffnet · a laufender Kampfraum oder -1 · s besuchte Räume · e Eingang gesehen · rw belohnt}.
              c/a/o reisen im Schnappschuss (Schlüssel vt), s/e/rw gehören jedem Spieler selbst. Spielstand: Schlüssel vaults.
   Wellen     Die Pause zwischen zwei Wellen hält an, solange alle lebenden Spieler unter Tage sind. Eine laufende Welle folgt nach unten:
              mod('spawnSpot') setzt Gegner an den Treppenfuss und in den letzten offenen Raum, mod('target') führt sie von Wegpunkt zu Wegpunkt.
   Truhe      Wunsch vtOpen {i} -> Ereignis vault {v,by}: Beute (Quelle «vault») beim Host, Modus-Belohnung und fire('vaultCleared',nummer) bei jedem.
   Für andere Module: vaults · inVault(x,y,z) -> Nummer des Gewölbes oder 0 · vaultRoomAt(gewölbe,x,y,z) -> Raumnummer oder -1 · VKIND · VGUARD */
Object.assign(B,{VAULT:56,VDOOR:57,VLAMP:58,VCHEST:59,VRUNE:60,VOPEN:61});

/* ---------- Texturen und Blöcke ---------- */
addTile('vault_side',tileEach((x,y)=>{
  const row=y>>2,o=row%2?4:0,q=((x+o)>>3)+row*5;                    /* Quader 8×4 im Verband */
  return y%4===3||(x+o)%8===7?[30,37,43]:(hash2(q,row,57)<.3?[58,72,80]:(hash2(q,row,91)<.2?[64,84,78]:[74,90,98]));
}));
addTile('vault_top',tileEach((x,y)=>x%8===0||y%8===0?[36,44,50]:(((x>>3)+(y>>3))%2?[84,98,106]:[70,84,92])));
addTile('vdoor',tileEach((x,y)=>{
  const e=x===0||x===15||y===0||y===15,d=Math.max(Math.abs(x-7.5),Math.abs(y-7.5));
  return e?[26,22,20]:(d<1.6?[236,170,60]:(d>2.6&&d<3.6?[150,112,52]:(y===3||y===12?[132,98,46]:(x%4===0?[40,35,33]:[60,52,48]))));
}));
addTile('vchest_side',tileEach((x,y)=>{
  const band=x===2||x===3||x===12||x===13,lock=Math.abs(x-7.5)<1.6&&y>=5&&y<=8;
  return y===4?[38,26,14]:(lock?[250,214,96]:(band?[214,160,52]:(y<4?[112,72,34]:(y%4===1?[78,48,24]:[96,60,28]))));
}));
addTile('vchest_top',tileEach((x,y)=>{
  const e=x===0||x===15||y===0||y===15,band=x===2||x===3||x===12||x===13;
  return e?[60,40,20]:(band?[214,160,52]:(Math.abs(x-7.5)<1.6&&Math.abs(y-7.5)<1.6?[250,214,96]:(y%4===0?[84,52,24]:[112,72,34])));
}));
addTile('vopen_top',tileEach((x,y)=>{const d=Math.max(Math.abs(x-7.5),Math.abs(y-7.5));return d>6.6?[60,40,20]:(d>5.4?[168,124,44]:[18,13,10]);}));
addTile('vlamp',tileEach((x,y)=>{const d=Math.max(Math.abs(x-7.5),Math.abs(y-7.5));return d>6.6?[34,50,54]:(d>5?[84,168,156]:(d>2.4?[150,238,220]:[214,255,244]));}),true);
addTile('vrune',tileEach((x,y)=>{
  const d=Math.hypot(x-7.5,y-6),ring=Math.abs(d-3.6)<.75,stem=Math.abs(x-7.5)<1&&y>=6&&y<=12,foot=y===13&&Math.abs(x-7.5)<3.6;
  return ring||stem||foot?[255,178,62]:(y%4===3||(x+(y>>2)%2*4)%8===7?[16,20,24]:[30,37,43]);
}),true);
defBlock(B.VAULT,'Gewölbestein','vault_side','vault_top','vault_side',{hp:Infinity,col:[.27,.33,.36]});
defBlock(B.VDOOR,'Gewölbetür','vdoor',null,null,{hp:Infinity,col:[.24,.21,.20]});
defBlock(B.VLAMP,'Gewölbelampe','vlamp',null,null,{hp:Infinity,col:[.60,.95,.88]});
defBlock(B.VCHEST,'Gewölbetruhe','vchest_side','vchest_top','vchest_side',{hp:Infinity,col:[.80,.60,.22]});
defBlock(B.VRUNE,'Runenstein','vrune',null,null,{hp:Infinity,col:[.90,.60,.20]});
defBlock(B.VOPEN,'Leere Truhe','vchest_side','vopen_top','vchest_side',{hp:Infinity,col:[.40,.30,.16]});
for(const b of [B.VAULT,B.VDOOR,B.VLAMP,B.VCHEST,B.VRUNE,B.VOPEN])FIXED_BLOCKS.add(b);
LIGHT_BLOCKS[B.VLAMP]=[.50,.92,.84,11];LIGHT_BLOCKS[B.VCHEST]=[1,.72,.30,6];
Object.assign(PING_BLOCKS,{[B.VCHEST]:'Gewölbetruhe',[B.VDOOR]:'Gewölbetür'});
LOOT_RARITY.vault=[0,0,62,38];                                       /* Truhe: nur episch und legendär */

/* n = Gewölbe je Welt · pitch = Rastermass der Räume · keep = Abstand zum Startlager · seen = ab hier gilt ein Eingang als gesehen */
// Vor dem Ausbau gespeicherte Welten behalten Grundriss, Fallen und Blockindizes.
let wideVaults=true;
const VCFG={n:4,pitch:15,keep:45,maxQ:36,seen:26,spike:8,mineR:3.5,mineDmg:55,chestR:7,poolR:2.1,poolT:9};
const VDIR=[[1,0],[0,1],[-1,0],[0,-1]];                              /* wie DEV_DIR: Index = Blickrichtung eines Geräts */
/* h = halbe Innenmasse von–bis · H = Raumhöhe · fight = der Weg nach vorn schliesst sich bis zum Sieg */
const VKIND={
  combat:  {name:'Kampfraum',    h:[4,5],H:5,css:'#ff6a5a',fight:true},
  trap:    {name:'Fallenraum',   h:[4,5],H:4,css:'#ffb04a'},
  dark:    {name:'Dunkler Gang', h:[5,5],H:3,css:'#7f8aa0'},
  store:   {name:'Vorratskammer',h:[3,3],H:4,css:'#5df0c0'},
  guard:   {name:'Wächterraum',  h:[5,5],H:6,css:'#c77dff',fight:true},
  treasure:{name:'Schatzkammer', h:[3,3],H:5,css:'#ffd23f'}
};
/* Zusatzfähigkeit des Wächters je Biom · cd = Sekunden zwischen zwei Einsätzen */
const VGUARD={
  [BIOME.SWAMP]: {k:'pool',  name:'Sumpfwächter', info:'hinterlässt Giftpfützen',cd:3.2},
  [BIOME.ASH]:   {k:'ember', name:'Glutwächter',  info:'wirft Glutbrocken',cd:5},
  [BIOME.SHROOM]:{k:'brood', name:'Sporenwächter',info:'ruft Kriecher',cd:18},
  [BIOME.DESERT]:{k:'burrow',name:'Dünenwächter', info:'gräbt sich ein und taucht neben dir auf',cd:7},
  [BIOME.SNOW]:  {k:'frost', name:'Frostwächter', info:'Frostpuls',cd:6},
  [BIOME.AUTUMN]:{k:'charge',name:'Laubwächter',  info:'stürmt in gerader Linie',cd:6}
};
const vaultGuard=V=>VGUARD[V.bio]||VGUARD[BIOME.AUTUMN];
/* Boden, auf dem ein Eingang stehen darf: gewachsenes Gelände, keine Bauten, keine Lava */
const VNAT=new Set([B.GRASS,B.DIRT,B.STONE,B.SAND,B.SNOW,B.MUD,B.ASH,B.BASALT,B.MYCEL,B.ORE,B.CRYSTAL]);

let vaults=[];                       /* Raumliste je Gewölbe (siehe vaultPlan) – entsteht mit der Welt */
G.vaults=[];
const VT={tick:0,dark:0,in:0,room:-1,hold:false,pools:[],spT:-9,mineT:-9,sig:'',snapN:0,hud:null,hudSig:'',tags:new Map(),gd:[]};
const vaultFresh=()=>({c:0,o:0,s:0,e:0,rw:0,a:-1,t:0,t2:0,out:0,bs:[0,0,0,0,0,0,0],hi:0});
SFX.vtDoor=v=>{noise(.5,.3*v,300,90);tone('square',70,45,.45,.1*v);};
SFX.vtChest=v=>{tone('triangle',520,780,.25,.14*v);tone('triangle',780,1170,.3,.13*v,.18);tone('sine',1560,1560,.5,.08*v,.4);};

/* ---------- Lage abfragen ---------- */
/* Nummer des Gewölbes (1…), in dem der Punkt liegt – Räume, Gänge und Treppe –, sonst 0 */
function inVault(x,y,z){
  for(let i=0;i<vaults.length;i++){
    const V=vaults[i],b=V.bb;
    if(x<b[0]||x>=b[2]+1||z<b[1]||z>=b[3]+1||y>=V.ytop)continue;
    if(y>=V.fy+.5&&y<V.fy+8){
      for(const R of V.rooms)if(x>=R.x0-1&&x<R.x1+2&&z>=R.z0-1&&z<R.z1+2&&y<R.y1+1)return i+1;
      if(y<V.fy+4)for(const C of V.cors)if(x>=C.x0&&x<C.x1+1&&z>=C.z0&&z<C.z1+1)return i+1;
    }
    const S=V.st,rx=x-S.x-.5,rz=z-S.z-.5,q=rx*V.d[0]+rz*V.d[1];
    if(q>-.5&&q<S.Q+.5&&Math.abs(rx*V.d[1]-rz*V.d[0])<1.5){const fl=V.fy+Math.max(0,Math.round(q)-2);if(y>=fl+.5&&y<fl+5)return i+1;}
  }
  return 0;
}
/* Raum, in dessen Innerem der Punkt liegt, oder -1 (Gang, Treppe, draussen) */
function vaultRoomAt(V,x,y,z){
  for(const R of V.rooms)if(x>=R.x0&&x<R.x1+1&&z>=R.z0&&z<R.z1+1&&y>=R.y0-.6&&y<R.y1+1)return R.i;
  return -1;
}
function vaultNode(V,x,y,z){
  let best=0,bd=1e9;
  for(let i=0;i<V.nodes.length;i++){const n=V.nodes[i],d=Math.hypot(n[0]-x,(n[1]-y)*2,n[2]-z);if(d<bd){bd=d;best=i;}}
  return best;
}
const vaultGuardRoom=V=>V.rooms.length-2;
const vaultDone=(S,r)=>!!(S.c>>r&1);
/* Alle Spieler, wie der eigene Client sie kennt: v/r = Gewölbe und Raum (-1 = keines) · ok = steht · live = lebt (auch am Boden) */
function vaultPlayers(){
  const l=[];
  const add=(id,x,y,z,fl)=>{
    const v=inVault(x,y+.4,z)-1,dead=!!(fl&FLAG.DEAD),down=!!(fl&FLAG.DOWN);
    l.push({id,x,y,z,v,r:v<0?-1:vaultRoomAt(vaults[v],x,y+.4,z),ok:!dead&&!down,live:!dead||down});
  };
  if(!NET.headless)add(NET.id,P.x,P.y,P.z,playerFlags());
  for(const o of NET.players.values())add(o.id,o.x,o.y,o.z,o.fl|0);
  return l;
}
const vaultHold=pl=>{const a=pl.filter(p=>p.live);return !!rule('waves')&&G.waveState==='inter'&&a.length>0&&a.every(p=>p.v>=0);};

/* ---------- Generator ---------- */
function vaultKinds(rnd,n){
  const base=rndShuffle(['combat','trap','dark'],rnd),l=[];
  for(let k=0;k<n-3;k++)l.push(base[k%3]);
  l.push('store','guard','treasure');
  return l;
}
/* Zufälliger Weg ohne Kreuzung über n Zellen eines 3×3-Rasters */
function vaultPath(rnd,i0,j0,n){
  const path=[[i0,j0]],used=new Set([i0+j0*3]);
  const go=()=>{
    if(path.length===n)return true;
    const c=path[path.length-1];
    for(const u of rndShuffle(VDIR.slice(),rnd)){
      const i=c[0]+u[0],j=c[1]+u[1],k=i+j*3;
      if(i<0||i>2||j<0||j>2||used.has(k))continue;
      used.add(k);path.push([i,j]);
      if(go())return true;
      path.pop();used.delete(k);
    }
    return false;
  };
  return go()?path:null;
}
/* Höhe des Geländes ohne Wasser und Eis, nach oben bei 14 gedeckelt (darüber liegen die Höhlen, darunter ist der Fels dicht) */
function vaultTop(x,z){
  let y=SEA+1;
  for(;y>0;y--){const t=blocks[x+z*WX+y*WX*WZ];if(t&&t!==B.WATER&&t!==B.ICE)break;}
  return y;
}
const vaultDry=(x,z)=>{const t=blocks[bIdx(x,SEA,z)];return !!t&&t!==B.WATER&&t!==B.ICE;};
function vaultNatural(x,z){
  for(let y=WY-1;y>0;y--){
    const t=blocks[bIdx(x,y,z)];
    if(t&&t!==B.WATER&&!PLANT_BLOCKS.has(t))return VNAT.has(t);
  }
  return false;
}
/* Platz und Grundriss für ein Gewölbe suchen, dessen Eingang im Biom bio liegt (any = irgendwo). Liefert die Raumliste oder null.
   Gelesen wird nur weiter als VCFG.keep vom Lager entfernt – dort sind die Welten aller Modi gleich. */
function vaultPlan(rnd,bio,camp,any){
  const C=VCFG,pitch=wideVaults?17:C.pitch,width=wideVaults?2:1,seeds=any?[]:biomeSeeds.filter(p=>p[2]===bio),mx0=WX/2,mz0=WZ/2;
  if(!any&&!seeds.length)return null;
  const far=(x,z,r)=>Math.hypot(x-camp.bx,z-camp.bz)>=C.keep+r&&Math.hypot(x-mx0,z-mz0)>=C.keep+r;
  for(let tries=0,max=any?500:170;tries<max;tries++){
    let mx,mz;
    if(any){mx=28+((rnd()*(WX-56))|0);mz=28+((rnd()*(WZ-56))|0);}
    else{const p=seeds[(rnd()*seeds.length)|0];mx=Math.round(p[0]+(rnd()-.5)*84);mz=Math.round(p[1]+(rnd()-.5)*84);}
    const d=VDIR[(rnd()*4)|0],n=5+((rnd()*3)|0),side=(rnd()*3)|0,pp=[-d[1],d[0]];
    if(mx<24||mz<24||mx>WX-25||mz>WZ-25||(!any&&biomeMap[mx+mz*WX]!==bio)||!far(mx,mz,8))continue;
    const g=groundFeet(mx,mz);
    if(g<SEA+3||g>SEA+17)continue;
    const kinds=vaultKinds(rnd,n),hs=kinds.map(k=>{const h=VKIND[k].h,w=h[1]-h[0]+1;const base=wideVaults&&VKIND[k].fight?6:h[0];return [base+((rnd()*w)|0),base+((rnd()*w)|0)];});
    const i0=d[0]>0?2:(d[0]<0?0:side),j0=d[1]>0?2:(d[1]<0?0:side),path=vaultPath(rnd,i0,j0,n);
    if(!path)continue;
    /* Türöffnung des ersten Raums: von der gewünschten Mündung aus die geschätzte Treppenlänge zurück */
    const sx=mx-d[0]*(g-3-(SEA-13)),sz=mz-d[1]*(g-3-(SEA-13)),h0=d[0]?hs[0][0]:hs[0][1];
    const ox=sx-d[0]*(h0+1)-7-pitch*i0,oz=sz-d[1]*(h0+1)-7-pitch*j0;
    const rooms=[];
    let ok=true;
    for(let r=0;r<n&&ok;r++){
      const k=kinds[r],hx=hs[r][0],hz=hs[r][1],X=ox+7+pitch*path[r][0],Z=oz+7+pitch*path[r][1];
      if(X-hx<8||Z-hz<8||X+hx>WX-9||Z+hz>WZ-9||!far(X,Z,9))ok=false;
      rooms.push({i:r,k,cx:X,cz:Z,hx,hz,H:VKIND[k].H,x0:X-hx,x1:X+hx,z0:Z-hz,z1:Z+hz,y0:0,y1:0,nd:0,doors:[]});
    }
    if(!ok)continue;
    /* Türöffnungen (0 = zum Eingang hin, 1 = weiter) und Gänge dazwischen */
    const door=(R,u)=>{const h=u[0]?R.hx:R.hz;return {u,x:R.cx+u[0]*(h+1),z:R.cz+u[1]*(h+1),cells:[]};};
    const cors=[];
    for(let r=0;r<n;r++){
      const R=rooms[r];
      R.doors.push(door(R,r?[Math.sign(rooms[r-1].cx-R.cx),Math.sign(rooms[r-1].cz-R.cz)]:d));
      if(r<n-1)R.doors.push(door(R,[Math.sign(rooms[r+1].cx-R.cx),Math.sign(rooms[r+1].cz-R.cz)]));
    }
    for(let r=0;r<n-1;r++){
      const a=rooms[r].doors[1],b=rooms[r+1].doors[0],u=a.u,w0=width*Math.abs(u[1]),w1=width*Math.abs(u[0]);
      cors.push({r,u,ax:a.x,az:a.z,len:Math.abs(b.x-a.x)+Math.abs(b.z-a.z),
        x0:Math.min(a.x,b.x)-w0,x1:Math.max(a.x,b.x)+w0,z0:Math.min(a.z,b.z)-w1,z1:Math.max(a.z,b.z)+w1});
    }
    /* Fels über den Räumen: die Hülle reicht bis fy+7 und darf nirgends aus dem Gelände ragen */
    let low=SEA+1;
    const scan=(x0,z0,x1,z1)=>{for(let z=z0;z<=z1&&low>=10;z++)for(let x=x0;x<=x1;x++){const t=vaultTop(x,z);if(t<low){low=t;if(low<10)return;}}};
    for(const R of rooms)scan(R.x0-1,R.z0-1,R.x1+1,R.z1+1);
    for(const c of cors)scan(c.x0-w01(c.u,1),c.z0-w01(c.u,0),c.x1+w01(c.u,1),c.z1+w01(c.u,0));
    if(low<10)continue;
    const fy=Math.min(SEA-8,low-7);
    /* Treppe: vom ersten Raum nach aussen, je Schritt eine Stufe höher, bis sie das Gelände erreicht */
    let Q=0,f=0;
    for(let q=1;q<=C.maxQ;q++){
      const x=sx+d[0]*q,z=sz+d[1]*q;
      if(x<10||z<10||x>WX-11||z>WZ-11)break;
      let dry=true;
      for(let s=-2;s<=2&&dry;s++)dry=vaultDry(x+pp[0]*s,z+pp[1]*s);
      if(!dry)break;
      const feet=fy+Math.max(0,q-2)+1;
      if(q>=3&&feet>=groundFeet(x,z)){Q=q;f=feet;break;}
    }
    if(Q<7)continue;
    const ex=sx+d[0]*(Q+1),ez=sz+d[1]*(Q+1);
    if(ex<14||ez<14||ex>WX-15||ez>WZ-15||(!any&&biomeMap[ex+ez*WX]!==bio)||!far(ex,ez,3))continue;
    /* Vorplatz: trocken, etwa eben und auf gewachsenem Boden ohne Bauten */
    for(let q=Q+1;q<=Q+4&&ok;q++)for(let s=-1;s<=1&&ok;s++){
      const x=sx+d[0]*q+pp[0]*s,z=sz+d[1]*q+pp[1]*s,gg=groundFeet(x,z),lim=q>Q+2?1:2;
      ok=vaultDry(x,z)&&gg>=f-lim-1&&gg<=f+lim;
    }
    for(let q=Math.max(1,Q-8);q<=Q+5&&ok;q++)for(let s=-4;s<=4&&ok;s++)ok=vaultNatural(sx+d[0]*q+pp[0]*s,sz+d[1]*q+pp[1]*s);
    if(!ok)continue;
    /* Umriss mit Treppe und Vorplatz; Abstand zu den anderen Gewölben */
    const bb=[1e9,1e9,-1e9,-1e9],grow=(x,z)=>{bb[0]=Math.min(bb[0],x);bb[1]=Math.min(bb[1],z);bb[2]=Math.max(bb[2],x);bb[3]=Math.max(bb[3],z);};
    for(const R of rooms){grow(R.x0-1,R.z0-1);grow(R.x1+1,R.z1+1);}
    for(const s of [-4,4]){grow(sx+pp[0]*s,sz+pp[1]*s);grow(sx+d[0]*(Q+5)+pp[0]*s,sz+d[1]*(Q+5)+pp[1]*s);}
    if(FRONTIER.mines.some(m=>m.x>=bb[0]-8&&m.x<=bb[2]+8&&m.z>=bb[1]-8&&m.z<=bb[3]+8))continue;
    if(vaults.some(o=>bb[0]<o.bb[2]+6&&bb[2]>o.bb[0]-6&&bb[1]<o.bb[3]+6&&bb[3]>o.bb[1]-6))continue;
    /* fertig: Höhen, Türzellen, Wegpunkte */
    const V={n:vaults.length,bio:any?biomeMap[ex+ez*WX]:bio,fy,d,rooms,cors,st:{x:sx,z:sz,Q},f,ent:[ex+.5,f,ez+.5],bb,ytop:f+5,
      nodes:[[ex+.5,f,ez+.5],[sx+d[0]+.5,fy+1,sz+d[1]+.5]],traps:[],flames:[],niches:[],chest:-1,gt:rnd()<.5?'brute':'shield'};
    for(const R of rooms){
      R.y0=fy+1;R.y1=fy+R.H;
      for(const D of R.doors){
        const w=!R.i&&D===R.doors[0]?1:width;
        for(let s=-w;s<=w;s++)for(let y=fy+1;y<=fy+3;y++)D.cells.push(bIdx(D.x-D.u[1]*s,y,D.z+D.u[0]*s));
      }
      V.nodes.push([R.doors[0].x+.5,fy+1,R.doors[0].z+.5],[R.cx+.5,fy+1,R.cz+.5]);
      R.nd=V.nodes.length-1;
      if(R.doors[1])V.nodes.push([R.doors[1].x+.5,fy+1,R.doors[1].z+.5]);
    }
    return V;
  }
  return null;
}
const w01=(u,ax)=>ax?Math.abs(u[1]):Math.abs(u[0]);                  /* Wandstärke quer zur Gangrichtung */
/* Quader aus Gewölbestein, innen Luft (Grenzen = Innenraum) */
function vaultBox(x0,y0,z0,x1,y1,z1){
  for(let y=y0-1;y<=y1+1;y++)for(let z=z0-1;z<=z1+1;z++)for(let x=x0-1;x<=x1+1;x++)
    gset(x,y,z,x<x0||x>x1||y<y0||y>y1||z<z0||z>z1?B.VAULT:B.AIR);
}
/* Lücke unter einem Bauteil bis zum festen Grund schliessen */
function vaultFoot(x,y,z){for(let yy=y-1,k=0;yy>0&&k<12&&!solid(x,yy,z);yy--,k++)gset(x,yy,z,B.VAULT);}
function vaultBuild(V,rnd){
  const fy=V.fy,d=V.d,pp=[-d[1],d[0]],S=V.st,f=V.f;
  for(const R of V.rooms)vaultBox(R.x0,R.y0,R.z0,R.x1,R.y1,R.z1);
  const wall=wideVaults?3:2;
  for(const c of V.cors){
    const u=c.u,q=[-u[1],u[0]];
    for(let t=0;t<=c.len;t++)for(let s=-wall;s<=wall;s++)for(let y=fy;y<=fy+4;y++)
      gset(c.ax+u[0]*t+q[0]*s,y,c.az+u[1]*t+q[1]*s,Math.abs(s)===wall||y===fy||y===fy+4?B.VAULT:B.AIR);
    const A=V.rooms[c.r].k,Bk=V.rooms[c.r+1].k;
    if(c.len>=5&&A!=='dark'&&Bk!=='dark')gset(c.ax+u[0]*(c.len>>1),fy+4,c.az+u[1]*(c.len>>1),B.VLAMP);
  }
  /* Treppe: q = 0 Türöffnung, 1–2 Vorraum, danach je Schritt eine Stufe */
  clearPlants(Math.min(S.x+d[0]*Math.max(1,S.Q-10)-3,S.x+d[0]*(S.Q+4)-3),Math.min(S.z+d[1]*Math.max(1,S.Q-10)-3,S.z+d[1]*(S.Q+4)-3),
    Math.max(S.x+d[0]*Math.max(1,S.Q-10)+3,S.x+d[0]*(S.Q+4)+3),Math.max(S.z+d[1]*Math.max(1,S.Q-10)+3,S.z+d[1]*(S.Q+4)+3));
  for(let q=0;q<=S.Q;q++){
    const x=S.x+d[0]*q,z=S.z+d[1]*q,fl=fy+Math.max(0,q-2),top=fl+(q?5:4);
    for(let s=-2;s<=2;s++){
      for(let y=fl;y<=top;y++)gset(x+pp[0]*s,y,z+pp[1]*s,Math.abs(s)===2||y===fl||y===top?B.VAULT:B.AIR);
      if(q)vaultFoot(x+pp[0]*s,fl,z+pp[1]*s);
    }
    if(q>4&&q<S.Q-3&&q%8===5)gset(x,top,z,B.VLAMP);
  }
  /* Torbau: Runen am Stollenmund, Lampe im Sturz, Vorplatz mit zwei Stelen */
  const mx=S.x+d[0]*S.Q,mz=S.z+d[1]*S.Q;
  for(const s of [-2,2])gset(mx+pp[0]*s,f+1,mz+pp[1]*s,B.VRUNE);
  gset(mx,f+4,mz,B.VLAMP);
  for(let q=S.Q+1;q<=S.Q+2;q++)for(let s=-2;s<=2;s++){
    const x=S.x+d[0]*q+pp[0]*s,z=S.z+d[1]*q+pp[1]*s;
    gset(x,f-1,z,B.VAULT);vaultFoot(x,f-1,z);
    for(let y=f;y<=f+4;y++)gset(x,y,z,B.AIR);
    if(q===S.Q+2&&Math.abs(s)===2){gset(x,f,z,B.VAULT);gset(x,f+1,z,B.VRUNE);gset(x,f+2,z,B.VAULT);}
  }
  for(const R of V.rooms)VFURN[R.k](V,R,rnd);
  for(const i of V.rooms[V.rooms.length-1].doors[0].cells){const p=idxToXYZ(i);gset(p[0],p[1],p[2],B.VDOOR);}   /* Schatzkammer bleibt zu, bis der Wächter fällt */
}
/* Einrichtung je Raumart. Was nicht zur Hülle gehört (Kisten, Kristalle), steht frei im Raum – nie in der Wand */
const VFURN={
  combat(V,R,rnd){
    gset(R.cx-2,R.y1+1,R.cz-2,B.VLAMP);gset(R.cx+2,R.y1+1,R.cz+2,B.VLAMP);
    for(const q of rndShuffle([[1,1],[-1,1],[1,-1],[-1,-1]],rnd).slice(0,3)){            /* Deckung abseits der Türachsen */
      const x=R.cx+q[0]*(2+((rnd()*2)|0)),z=R.cz+q[1]*(2+((rnd()*2)|0)),two=rnd()<.5;
      gset(x,R.y0,z,B.VAULT);
      if(two)gset(x,R.y0+1,z,B.VAULT);
    }
  },
  /* Fallenraum: ein gewundener Weg bleibt frei, daneben Stachelfelder und Minen im Boden, Flammenfallen an den Wänden */
  trap(V,R,rnd){
    const W=R.x1-R.x0+1,safe=new Uint8Array(W*(R.z1-R.z0+1)),at=(x,z)=>(x-R.x0)+(z-R.z0)*W,ins=(x,z)=>x>=R.x0&&x<=R.x1&&z>=R.z0&&z<=R.z1;
    const inn=D=>[D.x-D.u[0],D.z-D.u[1]];
    for(const D of R.doors)for(let s=-1;s<=1;s++)for(let a=1;a<=2;a++)safe[at(D.x-D.u[0]*a-D.u[1]*s,D.z-D.u[1]*a+D.u[0]*s)]=1;
    const walk=(a,b,xf)=>{
      let x=a[0],z=a[1];
      safe[at(x,z)]=1;
      for(const ax of xf?[0,1]:[1,0])while(ax?z!==b[1]:x!==b[0]){if(ax)z+=Math.sign(b[1]-z);else x+=Math.sign(b[0]-x);safe[at(x,z)]=1;}
    };
    const mid=[R.cx+((rnd()*5)|0)-2,R.cz+((rnd()*5)|0)-2];
    walk(inn(R.doors[0]),mid,rnd()<.5);walk(mid,inn(R.doors[1]),rnd()<.5);
    gset(R.cx-2,R.y1+1,R.cz+2,B.VLAMP);gset(R.cx+2,R.y1+1,R.cz-2,B.VLAMP);
    /* Flammenfallen: stehen an der Wand und blicken in den Raum; ihr Streifen (3 breit, 4 tief) meidet den sicheren Weg */
    const cand=[];
    for(let di=0;di<4;di++){
      const w=VDIR[di],lat=[-w[1],w[0]],h=w[0]?R.hx:R.hz,hl=w[0]?R.hz:R.hx;
      for(let s=-hl+1;s<=hl-1;s++){
        const x=R.cx-w[0]*h+lat[0]*s,z=R.cz-w[1]*h+lat[1]*s;
        let free=!safe[at(x,z)];
        for(let a=1;a<=4&&free;a++)for(let b=-1;b<=1&&free;b++){const px=x+w[0]*a+lat[0]*b,pz=z+w[1]*a+lat[1]*b;free=ins(px,pz)&&!safe[at(px,pz)];}
        if(free)cand.push([x,z,di]);
      }
    }
    const fl=new Set();
    for(const c of rndShuffle(cand,rnd).slice(0,3)){
      if(fl.has(at(c[0],c[1])))continue;
      fl.add(at(c[0],c[1]));
      gset(c[0],R.y0,c[1],B.FLAMER);V.traps.push([bIdx(c[0],R.y0,c[1]),c[2]]);V.flames.push(bIdx(c[0],R.y0,c[1]));
    }
    for(let z=R.z0;z<=R.z1;z++)for(let x=R.x0;x<=R.x1;x++){
      const r=rnd();
      if(safe[at(x,z)]||fl.has(at(x,z))||r>=.56)continue;
      gset(x,V.fy,z,r<.45?B.SPIKES:B.MINE);V.traps.push([bIdx(x,V.fy,z),0]);
    }
  },
  /* Dunkler Gang: der Raum ist bis auf zwei Stollen und die Mitte zugemauert; in den Wänden sitzen Nischen */
  dark(V,R){
    const w=wideVaults?2:1;
    for(let y=R.y0;y<=R.y1;y++)for(let z=R.z0;z<=R.z1;z++)for(let x=R.x0;x<=R.x1;x++)
      gset(x,y,z,Math.abs(x-R.cx)<=w&&Math.abs(z-R.cz)<=w?B.AIR:B.VAULT);
    R.doors.forEach((D,k)=>{
      const u=D.u,h=u[0]?R.hx:R.hz,na=k?4:3;
      for(let a=w+1;a<=h;a++)for(let s=-w;s<=w;s++)for(let y=R.y0;y<=R.y1;y++)gset(R.cx+u[0]*a-u[1]*s,y,R.cz+u[1]*a+u[0]*s,B.AIR);
      for(const s of [-w-1,w+1]){
        const x=R.cx+u[0]*na-u[1]*s,z=R.cz+u[1]*na+u[0]*s;
        gset(x,R.y0,z,B.AIR);gset(x,R.y0+1,z,B.AIR);
        V.niches.push([R.i,x+.5,R.y0,z+.5]);
      }
    });
  },
  store(V,R,rnd){
    const c=rndShuffle([[R.x0,R.z0],[R.x1,R.z0],[R.x0,R.z1],[R.x1,R.z1]],rnd);
    gset(c[0][0],R.y0,c[0][1],B.CRATE);gset(c[1][0],R.y0,c[1][1],B.CRATE);gset(c[2][0],R.y0,c[2][1],B.VENDOR);
    gset(R.cx,R.y1+1,R.cz,B.VLAMP);gset(c[3][0],R.y1+1,c[3][1],B.VLAMP);
  },
  guard(V,R){
    [[-3,-3],[3,3],[3,-3],[-3,3]].forEach((q,k)=>{
      for(let y=R.y0;y<=R.y1;y++)gset(R.cx+q[0],y,R.cz+q[1],y===R.y0+1?B.VRUNE:(k<2&&y===R.y0+3?B.VLAMP:B.VAULT));
    });
  },
  treasure(V,R){
    const u=R.doors[0].u,h=u[0]?R.hx:R.hz,x=R.cx-u[0]*2,z=R.cz-u[1]*2;
    gset(x,R.y0,z,B.VCHEST);V.chest=bIdx(x,R.y0,z);
    for(const s of [-1,1])gset(R.cx-u[0]*(h+1)-u[1]*s,R.y0+1,R.cz-u[1]*(h+1)+u[0]*s,B.VRUNE);
    for(const c of [[R.x0,R.z0],[R.x1,R.z0],[R.x0,R.z1],[R.x1,R.z1]]){gset(c[0],R.y0,c[1],B.VAULT);gset(c[0],R.y0+1,c[1],B.CRYSTAL);}
  }
};
function vaultGen(camp){
  vaults=[];
  const rnd=mulberry32((worldSeed^0x7a3c91e5)>>>0);
  const order=rndShuffle([BIOME.SWAMP,BIOME.ASH,BIOME.SHROOM,BIOME.DESERT,BIOME.SNOW,BIOME.AUTUMN],rnd);
  /* erst jedes Biom höchstens einmal, dann ein zweites je Biom, zuletzt irgendwo – so sind es immer VCFG.n */
  for(let pass=0;pass<3&&vaults.length<VCFG.n;pass++)for(let k=0;k<(pass<2?order.length:4)&&vaults.length<VCFG.n;k++){
    if(pass===0&&vaults.some(v=>v.bio===order[k]))continue;
    const V=vaultPlan(rnd,order[k],camp,pass===2);
    if(!V)continue;
    vaultBuild(V,rnd);
    vaults.push(V);
  }
}
/* Fallen der Gewölbe als Weltgeräte kennzeichnen: ohne Besitzer, Richtung aus dem Grundriss, darunter liegt Gewölbestein */
function vaultDevs(){
  for(const V of vaults)for(const t of V.traps){
    const dv=devs.get(t[0]);
    if(!dv)continue;
    dv.w=1;dv.o=0;dv.d=t[1];dv.hp=DEVICES[dv.k].hp;
    if(DEVICES[dv.k].flat)dv.u=B.VAULT;
  }
}
function vaultReset(){
  G.vaults=vaults.map(vaultFresh);
  Object.assign(VT,{tick:0,dark:0,in:0,room:-1,hold:false,pools:[],spT:-9,mineT:-9,sig:'',snapN:0,hudSig:'',gd:[]});
  VT.tags.clear();
}
on('gen',camp=>{
  const g=DV.grant;
  DV.grant=true;                                                      /* Fallen stehen ohne Wunsch: der Host räumt sie nicht als «am Host vorbei gesetzt» ab */
  try{vaultGen(camp);}finally{DV.grant=g;}
  vaultDevs();vaultReset();
});
on('reset',vaultReset);
on('start',()=>{
  vaultDevs();
  if(typeof mapPois!=='undefined')mapPois=mapPois.filter(q=>!vaults.some(V=>V.rooms.some(R=>q[0]>=R.x0&&q[0]<R.x1+1&&q[1]>=R.z0&&q[1]<R.z1+1&&q[2]===B.VENDOR)));
});

/* ---------- Ablauf beim Host ---------- */
function vaultSpawn(V,R,type,elite,tag,at){
  const D=ENEMY[type],sc=elite?1.32:1.1;
  for(let k=0;k<28;k++){
    const x=at&&k<1?at[0]:R.x0+.6+Math.random()*(R.x1-R.x0-.2),z=at&&k<1?at[1]:R.z0+.6+Math.random()*(R.z1-R.z0-.2),y=R.y0;
    if(overlaps(x,y,z,D.hw*sc,D.hh*sc)||(frameTargets.some(q=>!q.dead&&!q.core&&Math.abs(q.y-y)<4&&Math.hypot(q.x-x,q.z-z)<4.5)||enemies.some(e=>!e.dead&&Math.hypot(e.x-x,e.y-y,e.z-z)<1.8)))continue;
    const e=makeEnemy(type,x,y,z,!!elite,(BIOMES[V.bio]||BIOMES[0]).variant||0);
    e.vr=tag;e.vv=V.n+1;e.vw=vaultNode(V,x,y,z);
    enemies.push(e);
    emitEv('fx',{k:'spawn',x:r2(x),y:r2(y+e.hh/2),z:r2(z)});
    return e;
  }
  return null;
}
/* Ein Trupp pro Raum, keine zweite Welle im Rücken. */
function vaultBatch(){
  const pool=['walker','runner','spitter','shield'].filter(t=>ENEMY[t].from<=G.wave+2);
  const out=['walker','crawler'];
  const n=Math.min(6,2+playerCount());
  while(out.length<n)out.push(pickRandom(pool));
  return out;
}
function vaultSay(i,r,s){emitEv('vroom',{v:i,r,s});}
function vaultFight(i,r){
  const S=G.vaults[i];
  S.a=r;S.t=1.2;S.t2=0;S.out=0;
  vaultSay(i,r,1);
}
function vaultSpawnBatch(V,S,R,tag){
  S.bs[R.i]++;
  if(R.k==='guard'){
    if(VT.gd.some(e=>e.vg===V.n+1))return;
    const e=vaultSpawn(V,R,V.gt,true,tag,[R.cx+.5,R.cz+.5]);
    if(!e){S.bs[R.i]--;return;}
    e.vg=V.n+1;e.va=3;e.vc=0;
    e.hp=e.maxHp=e.hp*1.08*(1+.4*(playerCount()-1));
    VT.gd.push(e);
    vaultSay(V.n,R.i,4);
    return;
  }
  let placed=0;
  for(const t of vaultBatch())if(vaultSpawn(V,R,t,false,tag))placed++;
  if(!placed)S.bs[R.i]--;
}
/* Kriecher aus den Nischen des dunklen Gangs: einmal je Raum */
function vaultAmbush(V,r){
  const seed=worldSeed,go=()=>{
    if(worldSeed!==seed||vaults[V.n]!==V||G.over)return;
    if(!frameTargets.some(p=>!p.dead&&vaultRoomAt(V,p.x,p.y+.4,p.z)===r))return;
    let count=0;
    for(const nc of V.niches){
      if(count>=Math.min(4,1+playerCount()))break;
      if(frameTargets.some(p=>!p.dead&&Math.hypot(nc[1]-p.x,nc[3]-p.z)<3))continue;
      if(nc[0]!==r||overlaps(nc[1],nc[2],nc[3],.33,.65))continue;
      const e=makeEnemy('crawler',nc[1],nc[2],nc[3],false,(BIOMES[V.bio]||BIOMES[0]).variant||0);
      count++;e.vr=V.n*8+r+1;e.vv=V.n+1;e.vw=vaultNode(V,e.x,e.y,e.z);
      enemies.push(e);
      emitEv('fx',{k:'spawn',x:r2(e.x),y:r2(e.y+.3),z:r2(e.z)});
    }
    emitEv('fx',{k:'screech',x:r2(V.rooms[r].cx+.5),y:V.fy+2,z:r2(V.rooms[r].cz+.5)});
  };
  timers.push({t:1.2,fn:go});
}
/* Zusatzfähigkeit des Wächters */
function vaultGuardAct(V,e,dt,pl){
  const A=vaultGuard(V),R=V.rooms[vaultGuardRoom(V)];
  if(e.vc>0){                                                         /* Sturmlauf: gerade Linie, wer im Weg steht, wird überrannt */
    e.vc-=dt;e.kx=e.vcx*13;e.kz=e.vcz*13;
    for(const p of pl){
      if(!p.ok||e.vch.includes(p.id)||Math.hypot(p.x-e.x,p.z-e.z)>e.hw+1||Math.abs(p.y-e.y)>e.hh)continue;
      e.vch.push(p.id);
      emitEv('dmg',{to:p.id,a:Math.round(e.dmg*1.3),x:r2(e.x),z:r2(e.z),kb:12,st:''});
    }
    return;
  }
  let t=null,bd=24;
  for(const p of pl)if(p.ok&&p.v===V.n){const dd=Math.hypot(p.x-e.x,p.z-e.z);if(dd<bd){bd=dd;t=p;}}
  if(!t)return;
  e.va-=dt;
  if(e.va>0)return;
  e.va=A.cd;
  switch(A.k){
    case 'pool':emitEv('fx',{k:'vtPool',x:r2(e.x),y:r2(e.y),z:r2(e.z)});break;
    case 'ember':
      e.atk=1;
      for(let i=0;i<3;i++)lobAt(e,{x:t.x+(i?rr(-2.6,2.6):0),y:t.y,z:t.z+(i?rr(-2.6,2.6):0)},'ember',e.hh*.7,11);
      emitEv('fx',{k:'spit',x:r2(e.x),y:r2(e.y),z:r2(e.z)});
      break;
    case 'brood':{
      const tag=V.n*8+R.i+1;
      if((VT.tags.get(tag)||0)>1){e.va=6;break;}
      e.atk=1;
      emitEv('fx',{k:'screech',x:r2(e.x),y:r2(e.y),z:r2(e.z)});
      for(let i=0;i<Math.min(2,playerCount());i++)vaultSpawn(V,R,'crawler',false,tag);
      break;
    }
    case 'burrow':{
      e.va=1.5;
      if(bd<4)break;
      for(let k=0;k<12;k++){
        const a=Math.random()*6.283,x=t.x+Math.cos(a)*2.4,z=t.z+Math.sin(a)*2.4;
        if(vaultRoomAt(V,x,R.y0,z)!==R.i||overlaps(x,R.y0,z,e.hw,e.hh))continue;
        emitEv('fx',{k:'vtDig',x:r2(e.x),y:r2(e.y),z:r2(e.z),x2:r2(x),z2:r2(z)});
        e.x=x;e.z=z;e.y=R.y0;e.vx=e.vy=e.vz=0;e.kx=e.kz=0;e.cd=Math.max(e.cd,.9);e.stuckT=0;e.lastD=1e9;e.va=A.cd;
        break;
      }
      break;
    }
    case 'frost':
      e.atk=1;
      emitEv('fx',{k:'dvFrost',x:r2(e.x),y:r2(e.y+1),z:r2(e.z),r:7});
      for(const p of pl)if(p.live&&Math.hypot(p.x-e.x,p.z-e.z)<7&&Math.abs(p.y-e.y)<4)emitEv('dmg',{to:p.id,a:10,x:r2(e.x),z:r2(e.z),kb:0,st:'slow'});
      break;
    default:
      if(bd<3.5||bd>18){e.va=1;break;}
      e.vcx=(t.x-e.x)/bd;e.vcz=(t.z-e.z)/bd;e.vc=.9;e.vch=[];e.atk=1;
      emitEv('fx',{k:'roar',x:r2(e.x),y:r2(e.y),z:r2(e.z)});
  }
}
/* Steht jemand in dieser Zelle? Eine Tür schliesst erst, wenn sie frei ist */
function vaultCellBusy(i,pl){
  const p=idxToXYZ(i);
  for(const q of pl)if(q.live&&boxHitsCell(q.x,q.y,q.z,.34,1.8,p[0],p[1],p[2]))return true;
  for(const e of enemies)if(!e.dead&&boxHitsCell(e.x,e.y,e.z,e.hw,e.hh,p[0],p[1],p[2]))return true;
  return false;
}
/* Im Kampf schliesst sich die vordere Tür. Die Schatzkammer bleibt bis zum Sieg über den Wächter zu.
   Läuft dauernd – so öffnet sich auch nach dem Laden mitten im Kampf oder nach einem Abbruch alles wieder von selbst. */
function vaultDoors(pl){
  const l=[];
  vaults.forEach((V,i)=>{
    const S=G.vaults[i],last=V.rooms.length-1;
    for(const R of V.rooms){
      // Nur der Weg vorwärts schliesst sich. Rückzug bleibt jederzeit möglich.
      for(const D of R.doors){
        const shut=(S.a===R.i&&D===R.doors[1])||(R.i===last&&!vaultDone(S,vaultGuardRoom(V)));
        let n=l.length;
        for(const c of D.cells){
          const t=blocks[c];
          if(shut?t===B.AIR&&!vaultCellBusy(c,pl):t===B.VDOOR)l.push(c,shut?B.VDOOR:0);
        }
        if(l.length>n)emitEv('fx',{k:'vtDoor',x:D.x+.5,y:V.fy+2,z:D.z+.5});
      }
    }
  });
  if(l.length)emitEv('edits',{l});
}
function vaultAuth(dt){
  if(!vaults.length||G.vaults.length!==vaults.length)return;
  const pl=vaultPlayers(),slow=(VT.tick-=dt)<=0;
  if(slow)VT.tick=.25;
  if(vaultHold(pl))G.interT+=dt;                                      /* die Pause hält an, solange alle unter Tage sind (updateWaves hat eben dt abgezogen) */
  /* Raumgegner zählen, Wächter merken */
  VT.tags.clear();VT.gd.length=0;
  for(const e of enemies){
    if(e.dead||!e.vv)continue;
    if(e.vr)VT.tags.set(e.vr,(VT.tags.get(e.vr)||0)+1);
    if(e.vg)VT.gd.push(e);
  }
  for(let i=0;i<vaults.length;i++){
    const V=vaults[i],S=G.vaults[i],here=pl.filter(p=>p.v===i);
    if(S.a<0){
      if(slow)for(const p of here){
        if(!p.ok||p.r<0||vaultDone(S,p.r))continue;
        const R=V.rooms[p.r],K=VKIND[R.k];
        if(!K.fight){
          S.c|=1<<p.r;
          if(R.k==='dark')vaultAmbush(V,p.r);
        }else if(p.x>R.x0+1.6&&p.x<R.x1-.6&&p.z>R.z0+1.6&&p.z<R.z1-.6){vaultFight(i,p.r);break;}
      }
    }else{
      const r=S.a,R=V.rooms[r],tag=i*8+r+1,alive=VT.tags.get(tag)||0,need=1;
      S.out=here.some(p=>p.ok&&p.r===r)?0:S.out+dt;
      S.t-=dt;S.t2+=dt;
      if(S.out>.6){S.a=-1;vaultSay(i,r,3);}                            /* niemand mehr im Raum: der Kampf ruht, die Türen öffnen */
      else if(S.bs[r]<need){
        if(S.t<=0&&S.out===0){vaultSpawnBatch(V,S,R,tag);S.t=1;S.t2=0;}
      }else if(alive===0&&S.t<=0){
        S.c|=1<<r;S.a=-1;
        vaultSay(i,r,2);
      }
    }
    for(const e of VT.gd){
      if(e.vg!==i+1)continue;
      const gr=vaultGuardRoom(V),fight=S.a===gr;
      if(fight&&S.out===0)vaultGuardAct(V,e,dt,pl);
      if(fight&&!G.bossId)G.bossId=e.id;                               /* Lebensbalken oben: wie ein Boss */
      else if(!fight&&G.bossId===e.id)G.bossId=0;
    }
    /* Fallen: auch Spieler lösen Flammenfallen aus; Weltgeräte verschleissen nicht */
    if(here.length)for(const fi of V.flames){
      const dv=devs.get(fi);
      if(!dv||dv.cd>.2)continue;
      const D=DEVICES.flamer,w=DEV_DIR[dv.d],y0=dv.y-.5;
      for(const p of here){
        const a=(p.x-dv.x)*w[0]+(p.z-dv.z)*w[1],s=Math.abs((p.x-dv.x)*w[1]-(p.z-dv.z)*w[0]);
        if(!p.live||a<=.4||a>=D.len+.5||s>=1.2||p.y>=y0+2||p.y+1.8<=y0-.5)continue;
        dv.cd=D.cd;
        for(const k of [1.4,3.2])spawnFire(dv.x+w[0]*k,y0+.2,dv.z+w[1]*k,1.15,2.6,-1,1);
        emitEv('fx',{k:'dvFlame',x:dv.x,y:dv.y,z:dv.z,d:dv.d});
        break;
      }
    }
    if(slow)for(const t of V.traps){const dv=devs.get(t[0]);if(dv&&dv.hp<DEVICES[dv.k].hp)dv.hp=DEVICES[dv.k].hp;}
  }
  if(slow)vaultDoors(pl);
}
on('updateAuth',vaultAuth);
on('kill',d=>{if(G.bossId&&d.id===G.bossId&&isAuth())G.bossId=0;});

/* ---------- Gegner: Wege unter Tage ---------- */
/* Scheinziel am Wegpunkt: der Gegner läuft dorthin statt geradewegs gegen die Wand (vw = kein Spieler, Nahkampf entfällt) */
function vaultWay(e,V,j){
  const n=V.nodes[j],t=e.vt||(e.vt={id:0,vw:1,vn:0,x:0,y:0,z:0,hh:1.8,dead:false});
  t.x=n[0];t.y=n[1];t.z=n[2];t.vn=V.n;
  return t;
}
/* Wegpunkt erreicht? Gegner halten von ihrem Ziel Abstand (groundMove) und holen in Reichweite zum Schlag aus – vorher gilt der Punkt als erreicht */
const vaultNear=(e,n)=>Math.hypot(n[0]-e.x,n[2]-e.z)<e.hw+Math.max(1.25,ENEMY[e.type].reach-.2);
addMod('target',(t,e)=>{
  if(e.vr){
    const V=vaults[(e.vr-1)>>3],r=(e.vr-1)&7;
    if(!V)return null;
    // Im Koop zählt der nächste Spieler im Raum, niemals ein Gast hinter der Tür.
    let best=Infinity;t=null;
    for(const p of frameTargets){
      if(p.dead||p.core||vaultRoomAt(V,p.x,p.y+.4,p.z)!==r)continue;
      const d=Math.hypot(e.x-p.x,e.z-p.z);
      if(d<best){best=d;t=p;}
    }
    return t;
  }
  if(!t||!vaults.length)return t;
  const ve=inVault(e.x,e.y+.4,e.z),vt=t.core?0:inVault(t.x,t.y+.4,t.z);
  if(!ve&&!vt){e.vv=e.vr||e.vg?e.vv:0;return t;}
  if(!ve){                                                            /* Ziel unter Tage, Gegner oben: zum Eingang, dann die Treppe hinab */
    const V=vaults[vt-1],n=V.nodes[0];
    return vaultWay(e,V,vaultNear(e,n)&&Math.abs(n[1]-e.y)<3?1:0);
  }
  const V=vaults[ve-1];
  let i=e.vw;
  if(e.vv!==ve||!(i>=0&&i<V.nodes.length)||Math.hypot(V.nodes[i][0]-e.x,V.nodes[i][2]-e.z)>13){i=e.vw=vaultNode(V,e.x,e.y,e.z);e.vv=ve;}
  const it=vt===ve?vaultNode(V,t.x,t.y,t.z):-1;
  if(i===it)return t;
  if(it<0&&i===0){const n=V.nodes[0];return vaultNear(e,n)?t:vaultWay(e,V,0);}
  if(Math.abs(i-it)===1&&lineOfSight(e.x,e.y+Math.min(1.4,e.hh*.8),e.z,t.x,t.y+1,t.z))return t;
  const j=i+(i<it?1:-1),n=V.nodes[j];
  if(vaultNear(e,n)&&Math.abs(n[1]-e.y)<2.5){
    e.vw=j;
    if(j===it)return t;
    return vaultWay(e,V,clamp(j+(j<it?1:-1),0,V.nodes.length-1));
  }
  return vaultWay(e,V,j);
});
addMod('melee',(v,e,t)=>v||!!t.vw);
/* Freie Stelle in einem Raum, möglichst nicht direkt neben einem Spieler */
function vaultSpot(V,R,D){
  for(let k=0;k<20;k++){
    const x=R.x0+.6+Math.random()*(R.x1-R.x0-.2),z=R.z0+.6+Math.random()*(R.z1-R.z0-.2);
    if(overlaps(x,R.y0,z,D.hw*1.2,D.hh*1.2)||(k<12&&frameTargets.some(q=>!q.dead&&!q.core&&Math.hypot(q.x-x,q.z-z)<5)))continue;
    return [x,R.y0+(D.fly?1:0),z];
  }
  return null;
}
/* Wellengegner für Spieler unter Tage: am Treppenfuss und im letzten offenen Raum. Laufende Kämpfe bleiben frei.
   Bosse passen nicht durch die Gänge und warten am Eingang. In der Kernverteidigung hat der Reaktor schon entschieden (v). */
addMod('spawnSpot',(v,type,ts)=>{
  if(v||!vaults.length||!Array.isArray(ts)||!ts.length||!has(ENEMY,type))return v;
  const t=pickRandom(ts),vn=t.vw?t.vn+1:(t.core?0:inVault(t.x,t.y+.4,t.z));
  if(!vn)return v;
  const V=vaults[vn-1],S=G.vaults[vn-1],D=ENEMY[type];
  if(!S||D.boss)return [V.ent[0],V.ent[1]+(D.fly?6:0),V.ent[2]];
  if(S.a>=0)return [V.ent[0],V.ent[1]+(D.fly?6:0),V.ent[2]];
  let fr=V.rooms.length-1;                               /* letzter offener Raum: vor dem ersten ungelösten Kampf ist Schluss */
  for(const R of V.rooms)if(VKIND[R.k].fight&&!vaultDone(S,R.i)){fr=R.i-1;break;}
  if(fr===V.rooms.length-1&&!vaultDone(S,vaultGuardRoom(V)))fr--;
  const p=fr>=0&&V.rooms[fr].k!=='dark'&&Math.random()<.5?vaultSpot(V,V.rooms[fr],D):null;
  if(p)return p;
  const n=V.nodes[1];
  return overlaps(n[0],n[1],n[2],D.hw*1.2,Math.min(D.hh*1.2,3.9))?[V.ent[0],V.ent[1],V.ent[2]]:[n[0],n[1],n[2]];
});

/* ---------- Truhe ---------- */
REQ.vtOpen=(d,from)=>{
  if(!Number.isInteger(d.i))return;
  const i=vaults.findIndex(V=>V.chest===d.i),V=vaults[i],S=G.vaults[i],who=devWho(from);
  if(!V||!S||!who||S.o||blocks[V.chest]!==B.VCHEST)return;
  const p=idxToXYZ(V.chest);
  if(Math.hypot(who.x-p[0]-.5,who.y-p[1],who.z-p[2]-.5)>VCFG.chestR)return;
  if(!vaultDone(S,vaultGuardRoom(V))){emitEv('msg',{to:from,t:'Die Truhe ist versiegelt – erst fällt der Wächter'});return;}
  S.o=1;S.c|=(1<<V.rooms.length)-1;
  emitEv('edits',{l:[V.chest,B.VOPEN]});
  const n=playerCount(),items=[];
  for(let k=0;k<n;k++)items.push(rollWeapon('vault',.6));             /* je Spieler eine Waffe, sicher episch oder legendär */
  let sh=Math.round((60+Math.random()*40)*(1+.5*(n-1)));               /* 60–100 Splitter, im Koop mehr */
  while(sh>0){const k=Math.min(sh,25);items.push({k:'shard',n:k});sh-=k;}
  items.push({k:'ammo'},{k:'health'},{k:'armor'});
  spawnLoot(items,p[0]+.5,p[1]+1.2,p[2]+.5);
  emitEv('vault',{v:i,by:from});
};
/* Truhe offen: bei jedem Spieler die Belohnung seines Modus und das Ereignis für Profil und Expedition */
EV.vault=d=>{
  const i=d.v,V=vaults[i],S=G.vaults[i];
  if(!Number.isInteger(i)||!V||!S)return;
  S.o=1;S.c|=(1<<V.rooms.length)-1;
  const p=idxToXYZ(V.chest),x=p[0]+.5,y=p[1]+1,z=p[2]+.5;
  burst(x,y,z,[1,.82,.3],26,5,[0,1,0],{em:1,grav:5});addLight(x,y+.5,z,[1,.8,.35],16,.9);sfxAt('vtChest',x,y,z,1.6);
  if(S.rw)return;
  S.rw=1;
  let txt='';
  if(rule('relics')){                                                 /* Hardcore: ein legendäres Relikt zur Wahl */
    const free=k=>!RELICS[k].curse&&relicCanTake(k);
    let c=RELIC_ORDER.filter(k=>RELICS[k].rar===3&&free(k));
    if(!c.length)c=RELIC_ORDER.filter(free);
    c=rndShuffle(c,Math.random).slice(0,3);
    if(c.length&&!P.dead&&!G.over){RL.pend.push({w:G.wave,c});while(RL.pend.length>3)relicAutoPick();txt='Wähle ein legendäres Relikt';}
  }else if(!rule('missions')){PR.pts=Math.min(200,PR.pts+1);txt='+1 Fähigkeitspunkt';}
  if(!rule('missions'))showBanner('GEWÖLBE GERÄUMT',(d.by===NET.id?'':coopName(d.by)+' hat die Truhe geöffnet · ')+txt,3600);
  fire('vaultCleared',i+1);
};
/* Meldungen aus den Räumen: nur wer im selben Gewölbe steht, bekommt sie zu sehen */
EV.vroom=d=>{
  const V=vaults[d.v],R=V&&V.rooms[d.r];
  if(!Number.isInteger(d.v)||!Number.isInteger(d.r)||!R)return;
  const x=R.cx+.5,y=R.y0+1,z=R.cz+.5,near=inVault(P.x,P.y+.4,P.z)===d.v+1;
  if(d.s===1){sfxAt('vtDoor',x,y,z,1.4);if(near)showBanner(R.k==='guard'?'WÄCHTERRAUM':'KAMPFRAUM','Gold markiert den offenen Rückweg',2200);}
  else if(d.s===2){
    sfxAt('clear',x,y,z,1.2);burst(x,y+1,z,[.5,1,.85],18,5,null,{em:1,grav:2});
    if(near)showBanner(R.k==='guard'?'WÄCHTER BESIEGT':'RAUM GERÄUMT',R.k==='guard'?'Die Schatzkammer steht offen':'Die Türen öffnen sich',2600);
  }else if(d.s===3){if(near)toast('Der Kampf ruht – die Türen öffnen sich');}
  else if(d.s===4){
    const A=vaultGuard(V);
    sfxAt('boss',x,y,z,1.4);
    if(near)showBanner(A.name.toUpperCase(),'Elite-'+ENEMY[V.gt].name+' · '+A.info,3200);
  }
};
FX.vtDoor=d=>{if(Number.isFinite(d.x+d.y+d.z))sfxAt('vtDoor',d.x,d.y,d.z,1.2);};
FX.vtPool=d=>{
  if(!Number.isFinite(d.x+d.y+d.z))return;
  if(VT.pools.length>=14)VT.pools.shift();
  VT.pools.push({x:d.x,y:d.y,z:d.z,t:VCFG.poolT});
  burst(d.x,d.y+.3,d.z,[.5,1,.25],10,2.5,null,{em:1,grav:6});sfxAt('splat',d.x,d.y,d.z,.9);
};
FX.vtDig=d=>{
  if(!Number.isFinite(d.x+d.y+d.z+d.x2+d.z2))return;
  for(const q of [[d.x,d.z],[d.x2,d.z2]]){burst(q[0],d.y+.4,q[1],[.86,.74,.48],22,5,[0,1,0],{grav:9});smokePuff(q[0],d.y+.8,q[1],6,1,[.7,.62,.42]);}
  sfxAt('thud',d.x2,d.y,d.z2,1.6);
  if(camDist(d.x2,d.y,d.z2)<8)addShake(.06,.18);
};
/* Mine: ein Spieler ist daraufgetreten (Gegner lösen sie in 32-devices.js aus) */
REQ.vtMine=(d,from)=>{
  if(!Number.isInteger(d.i))return;
  const dv=devs.get(d.i),who=devWho(from);
  if(!dv||!dv.w||dv.k!=='mine'||!who||Math.hypot(who.x-dv.x,who.y-dv.y,who.z-dv.z)>3)return;
  devRemove(dv,0,'m');
  doBoom({x:dv.x,y:dv.y+.8,z:dv.z,r:VCFG.mineR,dmg:VCFG.mineDmg,bp:0,k:''},0);
};
const vaultChestLook=()=>look&&look.t<4.6?getB(look.x,look.y,look.z):0;
INTERACT.push(()=>{
  const t=vaultChestLook();
  if(t===B.VOPEN){popup('Die Truhe ist leer','warn');return true;}
  if(t!==B.VCHEST)return false;
  request('vtOpen',{i:bIdx(look.x,look.y,look.z)});
  return true;
});
PROMPTS.push(input=>{
  const t=vaultChestLook();
  if(t===B.VOPEN)return 'Truhe · leer';
  if(t!==B.VCHEST)return '';
  const i=vaults.findIndex(V=>V.chest===bIdx(look.x,look.y,look.z)),S=G.vaults[i];
  return S&&vaultDone(S,vaultGuardRoom(vaults[i]))?tapPrompt(input,'Truhe öffnen'):'Truhe · versiegelt, bis der Wächter fällt';
});

/* ---------- Bei jedem Spieler: eigene Lage, Fallen, Pfützen ---------- */
on('update',dt=>{
  if(!vaults.length||G.vaults.length!==vaults.length)return;
  const was=VT.in;
  VT.in=inVault(P.x,P.y+.4,P.z);
  const V=vaults[VT.in-1],S=G.vaults[VT.in-1];
  VT.room=V?vaultRoomAt(V,P.x,P.y+.4,P.z):-1;
  if(V&&VT.room>=0)S.s|=1<<VT.room;
  if(V&&!was&&!S.hi&&!P.dead){S.hi=1;S.e=1;showBanner('GEWÖLBE',(BIOMES[V.bio]||BIOMES[0]).name+' · '+V.rooms.length+' Räume · '+(isTouchActive()?'Licht oben antippen':'T = Taschenlampe'),3000);}
  VT.tick2=(VT.tick2||0)-dt;
  if(VT.tick2<=0){
    VT.tick2=.3;
    vaults.forEach((W,i)=>{if(!G.vaults[i].e&&Math.hypot(W.ent[0]-P.x,W.ent[2]-P.z)<VCFG.seen&&Math.abs(W.ent[1]-P.y)<14)G.vaults[i].e=1;});
    VT.hold=vaultHold(vaultPlayers());
  }
  for(const q of VT.pools){
    q.t-=dt;
    if(!P.dead&&Math.hypot(q.x-P.x,q.z-P.z)<VCFG.poolR&&Math.abs(q.y-P.y)<1.6)applyStatus('poison',2);
    if(Math.random()<dt*5)addParticle(q.x+rr(-1.5,1.5),q.y+.1,q.z+rr(-1.5,1.5),0,rr(.4,1.2),0,.8,.07,[.55,1,.3],{em:1,grav:-.5});
  }
  if(VT.pools.length&&VT.pools[0].t<=0)VT.pools=VT.pools.filter(q=>q.t>0);
  /* Fallen im Boden treffen auch den eigenen Spieler */
  if(!V||P.dead||!P.grounded)return;
  const bx=Math.floor(P.x),by=Math.floor(P.y-.5),bz=Math.floor(P.z),t=getB(bx,by,bz);
  if(t!==B.SPIKES&&t!==B.MINE)return;
  const i=bIdx(bx,by,bz),dv=devs.get(i);
  if(!dv||!dv.w)return;
  if(t===B.SPIKES){
    applyStatus('slow',.5);
    if(time-VT.spT>=.5){VT.spT=time;damagePlayer(VCFG.spike,P.x,P.z,true);burst(P.x,P.y+.2,P.z,[.7,.74,.8],5,2.5,[0,1,0],{hit:true});}
  }else if(time>VT.mineT){VT.mineT=time+.6;request('vtMine',{i});}
});

/* ---------- Licht, Sicht und Wetter unter Tage ---------- */
on('frame',dt=>{
  let k=0;
  if(vaults.length&&state!=='menu'){
    const v=inVault(eyeX,eyeY-.4,eyeZ);
    if(v)k=clamp((vaults[v-1].f-eyeY+1.2)/4,0,1);                    /* auf der Treppe wird es mit jedem Schritt dunkler */
  }
  VT.dark+=(k-VT.dark)*Math.min(1,(dt||.016)*4);
  if(Math.abs(k-VT.dark)<.004)VT.dark=k;
});
const VAULT_AMB={name:'Gewölbe',fog:null,fogK:0,wx:null,variant:0};
addMod('ambience',bm=>VT.dark>.5?VAULT_AMB:bm);                       /* kein Biom-Dunst, keine Biom-Partikel */
addMod('wxOff',v=>v||VT.dark>.5);                                     /* Wetter-Ereignisse: weder Partikel noch Wind */
/* nach dem Wetter (28-weather.js): unter Tage zählen weder Tageszeit noch Ereignis – kaum Grundlicht, kurze Sicht ins Schwarze */
addMod('env',env=>{
  const k=smooth(VT.dark);
  if(k<=0||env.water||state==='menu')return env;
  const F=[.010,.014,.020];
  env.fog=v3mix(env.fog,F,k);env.hor=v3mix(env.hor,F,k);env.zen=v3mix(env.zen,F,k);
  env.fogNear=lerp(env.fogNear,7,k);env.fogFar=lerp(env.fogFar,52,k);
  env.amb=v3mix(env.amb,[.105,.122,.15],k);
  env.lightCol=env.lightCol.map(c=>c*(1-k));env.sunC=env.sunC.map(c=>c*(1-k));
  env.cloud*=1-k;env.night*=1-k;
  return env;
});
addMod('waveSub',t=>VT.hold?'Wellenpause hält an – alle im Gewölbe':t);

/* ---------- Netz und Spielstand ---------- */
on('snap',x=>{
  if(!vaults.length)return;
  const l=[];
  let any=false;
  for(const S of G.vaults){l.push(S.c,S.a+1,S.o);if(S.c||S.o||S.a>=0)any=true;}
  const sig=l.join();
  if(sig===VT.sig&&!(any&&VT.snapN++%12===0))return;                  /* Änderungen sofort, der ganze Stand einmal je Sekunde */
  VT.sig=sig;x.vt=l;
});
on('snapApply',x=>{
  const l=x.vt;
  if(!Array.isArray(l))return;
  for(let i=0;i<G.vaults.length&&i*3+2<l.length;i++){
    const S=G.vaults[i],c=l[i*3],a=l[i*3+1],o=l[i*3+2];
    if(!Number.isFinite(c)||!Number.isFinite(a))continue;
    S.c=clamp(c|0,0,127);S.a=clamp(a|0,0,vaults[i].rooms.length)-1;S.o=o?1:0;
  }
});
on('save',o=>{if(vaults.length)o.vaults={l:G.vaults.map(S=>[S.c,S.o,S.s,S.e,S.rw])};});
on('restore',(o,old)=>{
  vaultDevs();                                                        /* 32-devices.js hat eben Richtung und Untergrund aus dem Stand gesetzt */
  const l=o.vaults&&o.vaults.l;
  if(old||!Array.isArray(l))return;
  for(let i=0;i<G.vaults.length&&i<l.length;i++){
    const a=l[i],S=G.vaults[i];
    if(!Array.isArray(a))continue;
    S.c=clamp(a[0]|0,0,127);S.o=a[1]?1:0;S.s=clamp(a[2]|0,0,127);S.e=a[3]?1:0;S.rw=a[4]?1:0;S.hi=S.s?1:0;
  }
});

/* ---------- Anzeige: Minikarte, Zeile unter der Karte, Pfützen ---------- */
on('minimap',(dot,c,k)=>{
  if(!vaults.length||G.vaults.length!==vaults.length)return;
  const V=vaults[VT.in-1];
  if(!V||VT.dark<.5){                                                 /* über Tage: gesehene Eingänge als Tor-Symbol */
    vaults.forEach((W,i)=>{
      const S=G.vaults[i],x=(W.ent[0]-P.x)*k,z=(W.ent[2]-P.z)*k;
      if(!S.e||Math.hypot(x,z)>78)return;
      c.fillStyle='#000';c.fillRect(x-6,z-6,12,12);
      c.fillStyle=S.o?'#8a94a2':'#ffd23f';c.fillRect(x-4.5,z-4.5,9,9);
      c.fillStyle='#10141c';c.fillRect(x-1.5,z-1.5,3,6);
    });
    return;
  }
  /* unter Tage: statt der Oberfläche der Grundriss der besuchten Räume */
  const S=G.vaults[VT.in-1],X=x=>(x-P.x)*k,rect=(x0,z0,x1,z1,col)=>{c.fillStyle=col;c.fillRect(X(x0),(z0-P.z)*k,(x1-x0)*k,(z1-z0)*k);};
  c.fillStyle='#07090d';c.fillRect(-110,-110,220,220);
  const seen=r=>!!(S.s>>r&1),st=V.st,d=V.d,w=d[0]?[0,1]:[1,0];
  rect(Math.min(st.x,st.x+d[0]*st.Q)+.5-w[0]*1.5,Math.min(st.z,st.z+d[1]*st.Q)+.5-w[1]*1.5,
    Math.max(st.x,st.x+d[0]*st.Q)+.5+w[0]*1.5,Math.max(st.z,st.z+d[1]*st.Q)+.5+w[1]*1.5,'#39424f');
  for(const q of V.cors)if(seen(q.r)||seen(q.r+1))rect(q.x0,q.z0,q.x1+1,q.z1+1,'#39424f');
  for(const R of V.rooms){
    if(!seen(R.i))continue;
    const cur=R.i===VT.room,col=cur?'#566476':'#39424f';
    if(R.k==='dark'){
      rect(R.cx-1,R.cz-1,R.cx+2,R.cz+2,col);
      for(const D of R.doors){const u=D.u;rect(Math.min(R.cx,D.x)-Math.abs(u[1]),Math.min(R.cz,D.z)-Math.abs(u[0]),Math.max(R.cx,D.x)+1+Math.abs(u[1]),Math.max(R.cz,D.z)+1+Math.abs(u[0]),col);}
    }else rect(R.x0,R.z0,R.x1+1,R.z1+1,col);
    c.strokeStyle=VKIND[R.k].css;c.globalAlpha=vaultDone(S,R.i)&&!cur?.45:1;c.lineWidth=cur?2:1.2;
    c.strokeRect(X(R.x0),(R.z0-P.z)*k,(R.x1-R.x0+1)*k,(R.z1-R.z0+1)*k);
    c.globalAlpha=1;
    for(const D of R.doors)if(blocks[D.cells[0]]===B.VDOOR)rect(D.x-Math.abs(D.u[1])*1,D.z-Math.abs(D.u[0])*1,D.x+1+Math.abs(D.u[1])*1,D.z+1+Math.abs(D.u[0])*1,'#ff4a3d');
  }
  const p=idxToXYZ(V.chest);
  if(seen(V.rooms.length-1)&&!S.o){dot(p[0]+.5,p[2]+.5,'#000',7);dot(p[0]+.5,p[2]+.5,'#ffd23f',5);}
  dot(V.nodes[1][0],V.nodes[1][2],'#000',7);dot(V.nodes[1][0],V.nodes[1][2],'#fff',4);      /* Treppenfuss: hier geht es hinaus */
  for(const l of loot)if(l.k==='weapon'&&inVault(l.x,l.y+.4,l.z)===VT.in)dot(l.x,l.z,RARITY[l.w.rar].css,4);
  for(const e of enemies){
    if(e.dead||inVault(e.x,e.y+.4,e.z)!==VT.in)continue;
    const r=vaultRoomAt(V,e.x,e.y+.4,e.z);
    if(r<0||seen(r))dot(e.x,e.z,e.vg?'#ff5ac0':(e.elite?'#c77dff':'#ff3b30'),e.vg?8:(e.type==='crawler'?3:4));
  }
  for(const o of NET.players.values())dot(o.x,o.z,'#4fe3ff',6);
});
on('hudSlow',()=>{
  if(!VT.hud){
    if(!UI.hBiome)return;
    VT.hud=el('div');VT.hud.id='vtHud';UI.hBiome.after(VT.hud);
  }
  const V=vaults[VT.in-1],S=G.vaults[VT.in-1];
  if(V)setTxt(UI.hBiome,(BIOMES[V.bio]||BIOMES[0]).name);            /* unter Tage zählt das Biom des Eingangs, nicht das über dem Kopf */
  if(G.bossId){                                                      /* Lebensbalken des Wächters trägt seinen Namen */
    const e=enemies.find(q=>q.id===G.bossId),vn=e&&!ENEMY[e.type].boss?inVault(e.x,e.y+.4,e.z):0;
    if(vn)setTxt(UI.bossName,vaultGuard(vaults[vn-1]).name.toUpperCase());
  }
  let a='',b='';
  if(V&&S){
    const R=V.rooms[VT.room],n=V.rooms.length;
    let done=0;
    for(let r=0;r<n;r++)if(vaultDone(S,r))done++;
    a='Gewölbe · '+done+' / '+n+' Räume';
    if(R){
      const alive=enemies.reduce((q,e)=>q+(!e.dead&&vaultRoomAt(V,e.x,e.y+.4,e.z)===R.i?1:0),0);
      b=VKIND[R.k].name+(S.a===R.i?' · '+alive+' Gegner':(VKIND[R.k].fight&&!vaultDone(S,R.i)?' · noch nicht geräumt':(R.k==='treasure'&&S.o?' · geplündert':'')));
    }else b=S.o?'ausgeräumt':'Wächter: '+vaultGuard(V).info;
  }
  const sig=a+'|'+b+'|'+(V&&V.rooms[VT.room]?V.rooms[VT.room].k:'');
  if(sig===VT.hudSig)return;
  VT.hudSig=sig;
  VT.hud.className=a?'on':'';
  VT.hud.replaceChildren(el('b','',a),el('span','',b));
  if(V&&V.rooms[VT.room])VT.hud.lastChild.style.color=VKIND[V.rooms[VT.room].k].css;
});
on('draw',far=>{
  const V=vaults[VT.in-1];
  if(V)for(const R of V.rooms){
    const D=R.doors[0],[dx,dz]=D.u;
    if(camDist(D.x,R.y0,D.z)>32||blocks[D.cells[0]]===B.VDOOR)continue;
    const gold=[1,.53,.09],w=R.i&&wideVaults?2.58:1.58;
    mBegin(batOpaque,D.x+.5-dx*.56,R.y0,D.z+.5-dz*.56,Math.atan2(-dx,-dz),1,0);
    for(const side of [-1,1]){
      mBox(side*w,1.55,0,.11,2.9,.07,gold,0,.91);
      for(const y of [3.13,3.46])mSeg(side*.49,y,0,0,y+.25,0,.105,gold,1);
    }
  }
  for(const q of VT.pools){
    if(camDist(q.x,q.y,q.z)>far)continue;
    const f=Math.min(1,q.t/1.5)*(.8+.2*Math.sin(time*3+q.x)),r=VCFG.poolR*1.7;
    boxAA(batGlow,q.x,q.y+.06,q.z,r,.06,r,[.03*f,.13*f,.02*f],1);
    boxAA(batGlow,q.x,q.y+.09,q.z,r*.55,.07,r*.55,[.05*f,.20*f,.03*f],1);
  }
});
