'use strict';
/* ---------------- Bauen und Interaktion mit der Welt ---------------- */
let look=null;                       /* Block im Fadenkreuz (bis 6 m) oder null */
function updateLook(){
  computeViewBasis();
  look=P.dead?null:rayVoxel(eyeX,eyeY,eyeZ,viewDir[0],viewDir[1],viewDir[2],6);
}
function interact(){
  if(state!=='playing'||P.dead)return;
  for(const f of INTERACT)if(f())return;                           /* Module zuerst (Mitspieler aufheben, Reaktor, Auftragstafel …) */
  if(!look||look.t>4.6)return;
  const t=getB(look.x,look.y,look.z);
  if(t===B.CRATE){fire('crateOpen',look.x,look.y,look.z);request('open',{x:look.x,y:look.y,z:look.z});}
  else if(t===B.SHRINE)request('shrine',{x:look.x,y:look.y,z:look.z});
  else if(t===B.VENDOR)openInventory('shop',true);
}
function toggleBuild(){
  if(P.dead)return;
  build.on=!build.on;W.zoom=0;W.reloading=false;W.aimThrow=false;
  if(SET.adsToggle||(typeof isTouchActive==='function'&&isTouchActive()))aiming=false;
  sfx('ui');
}
const boxHitsCell=(px,py,pz,hw,hh,x,y,z)=>px+hw>x&&px-hw<x+1&&pz+hw>z&&pz-hw<z+1&&py+hh>y&&py<y+1;
function cellFree(x,y,z){
  if(!inWorld(x,y,z)||y>=WY-1)return false;
  const t=getB(x,y,z);
  if(t!==B.AIR&&t!==B.WATER)return false;
  if(boxHitsCell(P.x,P.y,P.z,P.hw,P.hh,x,y,z))return false;
  for(const o of NET.players.values())if(boxHitsCell(o.x,o.y,o.z,.3,1.8,x,y,z))return false;
  return true;
}
/* Zellen der gewählten Form, ausgerichtet an der Blickrichtung */
function buildCells(){
  if(!look)return [];
  const ax=look.x+look.nx,ay=look.y+look.ny,az=look.z+look.nz;
  const wide=Math.abs(viewDir[0])>Math.abs(viewDir[2]);
  const fx=wide?(viewDir[0]>0?1:-1):0,fz=wide?0:(viewDir[2]>0?1:-1),sx=-fz,sz=fx,out=[];
  switch(build.shape){
    case 1:for(let h=0;h<3;h++)for(let s=-1;s<=1;s++)out.push([ax+sx*s,ay+h,az+sz*s]);break;
    case 2:for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)out.push([ax+a,ay,az+b]);break;
    case 3:for(let i=0;i<3;i++)for(let s=-1;s<=1;s++)out.push([ax+fx*i+sx*s,ay+i,az+fz*i+sz*s]);break;
    default:out.push([ax,ay,az]);
  }
  return out.filter(c=>cellFree(c[0],c[1],c[2]));
}
function updateBuild(dt){
  build.cd-=dt;
  if(!build.on||P.dead){build.cells=[];return;}
  build.cells=buildCells();
  if(state!=='playing'||build.cd>0)return;
  if(firing||(fireEdge&&fireBufT>0)){fireEdge=false;placeBlocks();}
  else if((aiming||(aimEdge&&aimBufT>0))&&look){aimEdge=false;build.cd=.2;W.swing=1;mineBlock(look);}       /* Rechtsklick: abbauen */
}
function placeBlocks(){
  const mat=BUILD_LIST[build.mat],have=inv.mats[mat]||0;
  build.cd=.16;
  if(!mod('canPlace',true,mat))return;                             /* ein Modul verbietet diesen Baustoff (Sonderregel) */
  if(mod('place',false,mat))return;                                /* ein Modul setzt diesen Baustoff selbst (Geräte) */
  if(!build.cells.length)return;
  if(have<=0){popup('Kein Material: '+MAT_NAMES[mat],'warn');sfx('empty');build.cd=.45;return;}
  const cells=build.cells.slice(0,have),l=[];
  for(const c of cells)l.push(bIdx(c[0],c[1],c[2]),mat);
  inv.mats[mat]=have-cells.length;G.stats.built+=cells.length;
  request('edits',{l});
  sfx('place');
  fire('blockPlaced',cells[0],mat);
}
/* Authority: Bau-/Abbauwünsche prüfen, bevor sie für alle gelten */
function reqEdits(flat){
  if(!Array.isArray(flat)||flat.length>128)return;
  const out=[],max=WX*WY*WZ;
  for(let k=0;k+1<flat.length;k+=2){
    const i=flat[k],t=flat[k+1];
    if(!Number.isInteger(i)||i<0||i>=max)continue;
    const old=blocks[i];
    if(t===0){if(old&&!FIXED_BLOCKS.has(old))out.push(i,0);}
    else if((BUILD_LIST.includes(t)||t===B.RAMPART||t===B.ARMOUR)&&(old===B.AIR||old===B.WATER))out.push(i,t);
  }
  if(out.length)emitEv('edits',{l:out});
}
/* Blockänderungen kommen bei allen an */
function onEdits(d){
  if(!Array.isArray(d.l))return;
  const max=WX*WY*WZ;
  let fx=0;
  for(let k=0;k+1<d.l.length;k+=2){
    const i=d.l[k],t=d.l[k+1];
    if(!Number.isInteger(i)||i<0||i>=max||!validBlock(t))continue;
    const p=idxToXYZ(i),old=blocks[i];
    if(!setBlock(p[0],p[1],p[2],t))continue;
    if(t===0&&old&&BLOCKS[old]&&fx<10){fx++;burst(p[0]+.5,p[1]+.5,p[2]+.5,BLOCKS[old].col,6,2.4,null,{hit:true});}
  }
}
function drawBuildGhost(){
  const pickOut=inv.cur==='pick'&&!build.on;
  if(look&&(build.on||pickOut)&&!P.dead)outlineBox(batOpaque,look.x,look.y,look.z,1.01,[.05,.05,.06],1);
  if(!build.on)return;
  const pulse=.75+.25*Math.sin(time*6);
  for(const c of build.cells)boxAA(batGlow,c[0]+.5,c[1]+.5,c[2]+.5,.96,.96,.96,[.08*pulse,.30*pulse,.40*pulse],1);
}
