'use strict';
/* ---------------- Kollision und Strahltests ---------------- */
function overlaps(x,y,z,hw,hh){
  const x0=Math.floor(x-hw+.001),x1=Math.floor(x+hw-.001);
  const y0=Math.floor(y+.001),y1=Math.floor(y+hh-.001);
  const z0=Math.floor(z-hw+.001),z1=Math.floor(z+hw-.001);
  for(let yy=y0;yy<=y1;yy++)for(let zz=z0;zz<=z1;zz++)for(let xx=x0;xx<=x1;xx++)
    if(solid(xx,yy,zz))return true;
  return false;
}
/* Achsengetrennte Bewegung mit Teilschritten (kein Durchtunneln bei Dash/Explosionen).
   Rückgabe: grounded, bx/bz = Richtung, in der eine Wand getroffen wurde, ceil = Decke */
function moveEntity(e,dt){
  const E=.001,hw=e.hw,hh=e.hh;
  const maxV=Math.max(Math.abs(e.vx),Math.abs(e.vy),Math.abs(e.vz));
  const n=Math.max(1,Math.min(12,Math.ceil(maxV*dt/.4))),h=dt/n;
  let grounded=false,bx=0,bz=0,ceil=false;
  for(let i=0;i<n;i++){
    let nx=e.x+e.vx*h;
    if(overlaps(nx,e.y,e.z,hw,hh)){
      if(e.vx>0){nx=Math.floor(nx+hw)-hw-E;bx=1;}
      else if(e.vx<0){nx=Math.floor(nx-hw)+1+hw+E;bx=-1;}
      else nx=e.x;
      e.vx=0;
    }
    e.x=nx;
    let nz=e.z+e.vz*h;
    if(overlaps(e.x,e.y,nz,hw,hh)){
      if(e.vz>0){nz=Math.floor(nz+hw)-hw-E;bz=1;}
      else if(e.vz<0){nz=Math.floor(nz-hw)+1+hw+E;bz=-1;}
      else nz=e.z;
      e.vz=0;
    }
    e.z=nz;
    let ny=e.y+e.vy*h;
    if(overlaps(e.x,ny,e.z,hw,hh)){
      if(e.vy<0){ny=Math.floor(ny)+1;grounded=true;}
      else if(e.vy>0){ny=Math.floor(ny+hh)-hh-E;ceil=true;}
      else ny=e.y;
      e.vy=0;
    }
    e.y=ny;
  }
  /* Bodenkontakt unabhängig von der Bildrate: bei sehr kleinen Zeitschritten ist der Fallweg je Frame kleiner
     als die Kollisionstoleranz – ohne diese Probe würde «am Boden» flackern */
  if(!grounded&&e.vy<=0&&overlaps(e.x,e.y-.02,e.z,hw,hh)){
    e.y=Math.floor(e.y-.02)+1;e.vy=0;grounded=true;
  }
  return {grounded,bx,bz,ceil};
}
/* Voxel-Strahl (DDA). Liefert Treffer mit Distanz, Block und Flächennormale oder null */
function rayVoxel(ox,oy,oz,dx,dy,dz,maxD){
  let x=Math.floor(ox),y=Math.floor(oy),z=Math.floor(oz);
  const sx=dx>0?1:(dx<0?-1:0),sy=dy>0?1:(dy<0?-1:0),sz=dz>0?1:(dz<0?-1:0);
  const tdx=dx!==0?Math.abs(1/dx):Infinity,tdy=dy!==0?Math.abs(1/dy):Infinity,tdz=dz!==0?Math.abs(1/dz):Infinity;
  let tx=dx!==0?((sx>0?(x+1-ox):(ox-x))*tdx):Infinity;
  let ty=dy!==0?((sy>0?(y+1-oy):(oy-y))*tdy):Infinity;
  let tz=dz!==0?((sz>0?(z+1-oz):(oz-z))*tdz):Infinity;
  let nx=0,ny=0,nz=0,t=0;
  for(let i=0;i<700;i++){
    if(solid(x,y,z))return {t,x,y,z,nx,ny,nz};
    if(tx<ty&&tx<tz){x+=sx;t=tx;tx+=tdx;nx=-sx;ny=0;nz=0;}
    else if(ty<tz){y+=sy;t=ty;ty+=tdy;nx=0;ny=-sy;nz=0;}
    else{z+=sz;t=tz;tz+=tdz;nx=0;ny=0;nz=-sz;}
    if(t>maxD)return null;
  }
  return null;
}
/* Strahl gegen achsparallele Box. Liefert Eintrittsdistanz oder -1 */
function rayBox(ox,oy,oz,dx,dy,dz,x0,y0,z0,x1,y1,z1){
  let tmin=0,tmax=1e9;
  if(Math.abs(dx)<1e-9){if(ox<x0||ox>x1)return -1;}
  else{let a=(x0-ox)/dx,b=(x1-ox)/dx;if(a>b){const s=a;a=b;b=s;}tmin=Math.max(tmin,a);tmax=Math.min(tmax,b);if(tmin>tmax)return -1;}
  if(Math.abs(dy)<1e-9){if(oy<y0||oy>y1)return -1;}
  else{let a=(y0-oy)/dy,b=(y1-oy)/dy;if(a>b){const s=a;a=b;b=s;}tmin=Math.max(tmin,a);tmax=Math.min(tmax,b);if(tmin>tmax)return -1;}
  if(Math.abs(dz)<1e-9){if(oz<z0||oz>z1)return -1;}
  else{let a=(z0-oz)/dz,b=(z1-oz)/dz;if(a>b){const s=a;a=b;b=s;}tmin=Math.max(tmin,a);tmax=Math.min(tmax,b);if(tmin>tmax)return -1;}
  return tmin;
}
function rayEnemy(e,ox,oy,oz,dx,dy,dz,fat){
  const f=fat||0;
  return rayBox(ox,oy,oz,dx,dy,dz,e.x-e.hw-f,e.y-f,e.z-e.hw-f,e.x+e.hw+f,e.y+e.hh+f,e.z+e.hw+f);
}
/* Freie Sichtlinie zwischen zwei Punkten? */
function lineOfSight(x1,y1,z1,x2,y2,z2){
  const dx=x2-x1,dy=y2-y1,dz=z2-z1,d=Math.hypot(dx,dy,dz);
  if(d<.01)return true;
  return !rayVoxel(x1,y1,z1,dx/d,dy/d,dz/d,d);
}
