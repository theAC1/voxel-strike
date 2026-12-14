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
    const da=n[0]?0:(n[1]?1:2),ua=U[0]?0:(U[1]?1:2),va=V[0]?0:(V[1]?1:2);
    out.push({n,cs,uv,ao,da,ua,va});
  }
  return out;
})();

let chunks=[];
const dirtyChunks=new Set(),meshList=[];
let meshBuf=new Uint8Array(1<<19),waterBuf=new Uint8Array(1<<15);
const meshLight=[0,0,0,0],_greedyMask=new Int32Array(CH*MAX_HEIGHT);

function initChunks(){
  for(const c of chunks){gl.deleteBuffer(c.vbo);gl.deleteBuffer(c.wvbo);gl.deleteVertexArray(c.vao);gl.deleteVertexArray(c.wvao);}
  chunks=[];dirtyChunks.clear();meshList.length=0;
  for(let cz=0;cz<NCZ;cz++)for(let cx=0;cx<NCX;cx++){
    const c={cx,cz,vbo:gl.createBuffer(),wvbo:gl.createBuffer(),vao:null,wvao:null,count:0,wcount:0,dirty:true};
    c.vao=makeChunkVAO(c.vbo);c.wvao=makeChunkVAO(c.wvbo);
    chunks.push(c);dirtyChunks.add(c);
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
    if(nx>=0&&nx<NCX&&nz>=0&&nz<NCZ&&chunks.length){
      const c=chunks[nx+nz*NCX];c.dirty=true;dirtyChunks.add(c);
    }
  }
}
function markAllDirty(){for(const c of chunks){c.dirty=true;dirtyChunks.add(c);}}

/* Verdeckt dieser Block Licht (für AO)? */
function occ(x,y,z){
  if(y<0)return 1;
  if(y>=WY||x<0||x>=WX||z<0||z>=WZ)return 0;
  const t=blocks[x+z*WX+y*WX*WZ];
  return (t!==0&&t!==B.WATER&&t!==B.GLASS&&t!==B.LAMP)?1:0;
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
  return nb===B.AIR||nb===B.LAMP||nb===B.WATER||(nb===B.GLASS&&t!==B.GLASS);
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
  const yLen=Math.min(WY,ymax+1);

  /* Greedy Meshing je Flächenrichtung: einheitlich beleuchtete Nachbarflächen zu einem Quad verschmelzen,
     AO-Schattenkanten exakt als 1×1-Quad mit gedrehter Diagonale behalten -> 60–80 % weniger Dreiecke, identische Optik */
  for(let f=0;f<6;f++){
    const F=FACE[f],da=F.da,ua=F.ua,va=F.va,fn0=F.n[0],fn1=F.n[1],fn2=F.n[2];
    const dLen=da===1?yLen:CH,uLen=CH,vLen=va===1?yLen:CH;
    const tileSlot=f===2?1:(f===3?2:0);
    for(let d=0;d<dLen;d++){
      let any=false;
      for(let v=0;v<vLen;v++){
        const row=v*uLen;
        for(let u=0;u<uLen;u++){
          const lx=da===0?d:(ua===0?u:v),y=da===1?d:(ua===1?u:v),lz=da===2?d:(ua===2?u:v);
          const x=x0+lx,z=z0+lz,t=blocks[x+z*WX+y*WX*WZ];
          if(!t||t===B.LAMP||!faceVisible(t,x+fn0,y+fn1,z+fn2)){_greedyMask[row+u]=0;continue;}
          const water=t===B.WATER,tile=BLOCKS[t].tiles[tileSlot];
          if(water){
            const l=3|(skyAt(x+fn0,y+fn1,z+fn2)*4<<2);
            _greedyMask[row+u]=0x10000|((tile+1)<<8)|l;any=true;
          }else{
            const rot=cornerLight(F,x+fn0,y+fn1,z+fn2),l0=meshLight[0];
            if(l0===meshLight[1]&&l0===meshLight[2]&&l0===meshLight[3]){
              _greedyMask[row+u]=((tile+1)<<8)|l0;any=true;
            }else{
              _greedyMask[row+u]=0;
              if(n+32>meshBuf.length){const nb=new Uint8Array(meshBuf.length*2);nb.set(meshBuf);meshBuf=nb;}
              for(let i=0;i<4;i++){
                const k=(i+rot)&3,C=F.cs[k],U=F.uv[k];
                meshBuf[n++]=lx+C[0];meshBuf[n++]=y+C[1];meshBuf[n++]=lz+C[2];meshBuf[n++]=f;
                meshBuf[n++]=U[0];meshBuf[n++]=U[1];meshBuf[n++]=tile;meshBuf[n++]=meshLight[k];
              }
            }
          }
        }
      }
      if(!any)continue;
      for(let v=0;v<vLen;v++){
        const row=v*uLen;
        for(let u=0;u<uLen;u++){
          const key=_greedyMask[row+u];
          if(!key)continue;
          const water=!!(key&0x10000),lim=water?4:64;
          let w=1;
          while(u+w<uLen&&w<lim&&_greedyMask[row+u+w]===key)w++;
          let h=1;
          outer:while(v+h<vLen&&h<lim){
            const r2=(v+h)*uLen;
            for(let k=0;k<w;k++)if(_greedyMask[r2+u+k]!==key)break outer;
            h++;
          }
          for(let dv=0;dv<h;dv++){const r2=(v+dv)*uLen;for(let du=0;du<w;du++)_greedyMask[r2+u+du]=0;}
          const tile=((key>>8)&255)-1,l=key&255;
          const lx=da===0?d:(ua===0?u:v),y=da===1?d:(ua===1?u:v),lz=da===2?d:(ua===2?u:v);
          const sx=ua===0?w:(va===0?h:1),sy=ua===1?w:(va===1?h:1),sz=ua===2?w:(va===2?h:1);
          if(water){
            if(wn+32>waterBuf.length){const nb=new Uint8Array(waterBuf.length*2);nb.set(waterBuf);waterBuf=nb;}
            for(let i=0;i<4;i++){
              const C=F.cs[i],U=F.uv[i];
              waterBuf[wn++]=lx+C[0]*sx;waterBuf[wn++]=y+C[1]*sy;waterBuf[wn++]=lz+C[2]*sz;waterBuf[wn++]=f;
              waterBuf[wn++]=U[0]*w;waterBuf[wn++]=U[1]*h;waterBuf[wn++]=tile;waterBuf[wn++]=l;
            }
          }else{
            if(n+32>meshBuf.length){const nb=new Uint8Array(meshBuf.length*2);nb.set(meshBuf);meshBuf=nb;}
            for(let i=0;i<4;i++){
              const C=F.cs[i],U=F.uv[i];
              meshBuf[n++]=lx+C[0]*sx;meshBuf[n++]=y+C[1]*sy;meshBuf[n++]=lz+C[2]*sz;meshBuf[n++]=f;
              meshBuf[n++]=U[0]*w;meshBuf[n++]=U[1]*h;meshBuf[n++]=tile;meshBuf[n++]=l;
            }
          }
        }
      }
    }
  }
  gl.bindBuffer(gl.ARRAY_BUFFER,c.vbo);gl.bufferData(gl.ARRAY_BUFFER,meshBuf.subarray(0,n),gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER,c.wvbo);gl.bufferData(gl.ARRAY_BUFFER,waterBuf.subarray(0,wn),gl.STATIC_DRAW);
  c.count=n/32;c.wcount=wn/32;c.dirty=false;dirtyChunks.delete(c);
  ensureQuadIBO(Math.max(c.count,c.wcount));
}
/* Meshe schmutzige Chunks, die nächsten zuerst, bis das Zeitbudget verbraucht ist */
function meshSome(budgetMs,px,pz){
  if(!dirtyChunks.size)return 0;
  const until=performance.now()+budgetMs;
  meshList.length=0;
  for(const c of dirtyChunks){
    const dx=c.cx*CH+8-px,dz=c.cz*CH+8-pz;
    c.meshDistance=dx*dx+dz*dz;
    meshList.push(c);
  }
  meshList.sort((a,b)=>a.meshDistance-b.meshDistance);
  for(const c of meshList){
    meshChunk(c);
    if(performance.now()>=until)break;
  }
  return dirtyChunks.size;
}
