'use strict';
/* ---------------- Chunk-Meshing mit Ambient Occlusion und Himmelslicht ----------------
   Vertex = 8 Bytes: [x,y,z,Flächenindex] [u,v,Textur-Layer,Licht]
   Licht = AO (0..3) | Himmelslicht (0..4) << 2 */
const FACE=(function(){
  const out=[];
  for(const n of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]){
    let U,V;
    if(n[1]!==0){U=[1,0,0];V=[0,0,-n[1]];}
    else{V=[0,1,0];U=[n[2],0,-n[0]];}                 /* U x V = n -> Ecken gegen den Uhrzeigersinn */
    const cs=[],uv=[],ao=[];
    for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      cs.push([.5+.5*n[0]+.5*a*U[0]+.5*b*V[0],.5+.5*n[1]+.5*a*U[1]+.5*b*V[1],.5+.5*n[2]+.5*a*U[2]+.5*b*V[2]]);
      uv.push([(a+1)/2,(1-b)/2]);
      ao.push([a*U[0],a*U[1],a*U[2],b*V[0],b*V[1],b*V[2]]);
    }
    out.push({n,cs,uv,ao});
  }
  return out;
})();

let chunks=[];
let meshBuf=new Uint8Array(1<<19),waterBuf=new Uint8Array(1<<15);
const meshLight=[0,0,0,0];

function initChunks(){
  for(const c of chunks){gl.deleteBuffer(c.vbo);gl.deleteBuffer(c.wvbo);gl.deleteVertexArray(c.vao);gl.deleteVertexArray(c.wvao);}
  chunks=[];
  for(let cz=0;cz<NCZ;cz++)for(let cx=0;cx<NCX;cx++){
    const c={cx,cz,vbo:gl.createBuffer(),wvbo:gl.createBuffer(),vao:null,wvao:null,count:0,wcount:0,dirty:true};
    c.vao=makeChunkVAO(c.vbo);c.wvao=makeChunkVAO(c.wvbo);
    chunks.push(c);
  }
}
function makeChunkVAO(vbo){
  const vao=gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.UNSIGNED_BYTE,false,8,0);
  gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,4,gl.UNSIGNED_BYTE,false,8,4);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,quadIBO);
  gl.bindVertexArray(null);
  return vao;
}
function markDirty(x,z){
  const cx=x>>4,cz=z>>4,lx=x&15,lz=z&15;
  for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
    if((dx<0&&lx>0)||(dx>0&&lx<15)||(dz<0&&lz>0)||(dz>0&&lz<15))continue;
    const nx=cx+dx,nz=cz+dz;
    if(nx>=0&&nx<NCX&&nz>=0&&nz<NCZ&&chunks.length)chunks[nx+nz*NCX].dirty=true;
  }
}
function markAllDirty(){for(const c of chunks)c.dirty=true;}

/* Verdeckt dieser Block Licht (für AO)? */
function occ(x,y,z){
  if(y<0)return 1;
  if(y>=WY||x<0||x>=WX||z<0||z>=WZ)return 0;
  const t=blocks[x+z*WX+y*WX*WZ];
  return (t!==0&&t!==B.WATER&&t!==B.GLASS)?1:0;
}
function skyAt(x,y,z){
  if(x<0||x>=WX||z<0||z>=WZ)return 1;
  return y>hTop[x+z*WX]?1:0;
}
/* Ist die Fläche von Block t zum Nachbarn nb sichtbar? */
function faceVisible(t,x,y,z){
  if(y<0)return false;
  if(y>=WY)return true;
  if(x<0||x>=WX||z<0||z>=WZ)return false;
  const nb=blocks[x+z*WX+y*WX*WZ];
  if(t===B.WATER)return nb===B.AIR;
  return nb===B.AIR||nb===B.WATER||(nb===B.GLASS&&t!==B.GLASS);
}
function cornerLight(F,ax,ay,az){
  let flip0=0,flip1=0;
  for(let k=0;k<4;k++){
    const o=F.ao[k];
    const s1=occ(ax+o[0],ay+o[1],az+o[2]),s2=occ(ax+o[3],ay+o[4],az+o[5]);
    const cn=occ(ax+o[0]+o[3],ay+o[1]+o[4],az+o[2]+o[5]);
    const aoV=(s1&&s2)?0:3-(s1+s2+cn);
    let sum=skyAt(ax,ay,az),cnt=1;
    if(!s1){sum+=skyAt(ax+o[0],ay+o[1],az+o[2]);cnt++;}
    if(!s2){sum+=skyAt(ax+o[3],ay+o[4],az+o[5]);cnt++;}
    if(!cn&&!(s1&&s2)){sum+=skyAt(ax+o[0]+o[3],ay+o[1]+o[4],az+o[2]+o[5]);cnt++;}
    meshLight[k]=aoV|(Math.round(sum/cnt*4)<<2);
    if(k&1)flip1+=aoV;else flip0+=aoV;
  }
  return flip0<flip1?1:0;      /* Diagonale drehen, damit AO nicht streifig wirkt */
}
function meshChunk(c){
  const x0=c.cx*CH,z0=c.cz*CH;
  let n=0,wn=0,ymax=SEA;
  for(let z=z0;z<z0+CH;z++)for(let x=x0;x<x0+CH;x++)ymax=Math.max(ymax,hTop[x+z*WX]);
  for(let y=0;y<=ymax;y++)for(let z=z0;z<z0+CH;z++)for(let x=x0;x<x0+CH;x++){
    const t=blocks[x+z*WX+y*WX*WZ];
    if(!t)continue;
    const water=t===B.WATER,tiles=BLOCKS[t].tiles;
    if(n+192>meshBuf.length){const nb=new Uint8Array(meshBuf.length*2);nb.set(meshBuf);meshBuf=nb;}
    if(wn+192>waterBuf.length){const nb=new Uint8Array(waterBuf.length*2);nb.set(waterBuf);waterBuf=nb;}
    for(let f=0;f<6;f++){
      const F=FACE[f],ax=x+F.n[0],ay=y+F.n[1],az=z+F.n[2];
      if(!faceVisible(t,ax,ay,az))continue;
      let rot=0;
      if(water){const l=3|(skyAt(ax,ay,az)*4<<2);meshLight[0]=meshLight[1]=meshLight[2]=meshLight[3]=l;}
      else rot=cornerLight(F,ax,ay,az);
      const tile=tiles[f===2?1:(f===3?2:0)],buf=water?waterBuf:meshBuf;
      let p=water?wn:n;
      for(let i=0;i<4;i++){
        const k=(i+rot)&3,C=F.cs[k],U=F.uv[k];
        buf[p++]=x-x0+C[0];buf[p++]=y+C[1];buf[p++]=z-z0+C[2];buf[p++]=f;
        buf[p++]=U[0];buf[p++]=U[1];buf[p++]=tile;buf[p++]=meshLight[k];
      }
      if(water)wn=p;else n=p;
    }
  }
  gl.bindBuffer(gl.ARRAY_BUFFER,c.vbo);gl.bufferData(gl.ARRAY_BUFFER,meshBuf.subarray(0,n),gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER,c.wvbo);gl.bufferData(gl.ARRAY_BUFFER,waterBuf.subarray(0,wn),gl.STATIC_DRAW);
  c.count=n/32;c.wcount=wn/32;c.dirty=false;
  ensureQuadIBO(Math.max(c.count,c.wcount));
}
/* Meshe schmutzige Chunks, die nächsten zuerst, bis das Zeitbudget verbraucht ist */
function meshSome(budgetMs,px,pz){
  const t0=performance.now();
  let pending=0;
  const list=[];
  for(const c of chunks)if(c.dirty){
    const dx=c.cx*CH+8-px,dz=c.cz*CH+8-pz;
    list.push([dx*dx+dz*dz,c]);
  }
  if(!list.length)return 0;
  list.sort((a,b)=>a[0]-b[0]);
  for(const [,c] of list){
    if(performance.now()-t0>budgetMs){pending++;continue;}
    meshChunk(c);
  }
  return pending;
}
