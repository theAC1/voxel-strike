'use strict';
/* eigener Schlüssel einer Tabelle? (wehrt 'constructor', '__proto__' usw. aus Spielständen und Netzwerk ab) */
const has=(o,k)=>typeof k==='string'&&Object.prototype.hasOwnProperty.call(o,k);
/* ---------------- Mathe, Zufall, Rauschen, Matrizen ---------------- */
const clamp=(v,a,b)=>v<a?a:(v>b?b:v);
const lerp=(a,b,t)=>a+(b-a)*t;
const smooth=t=>t*t*(3-2*t);
const sstep=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const rr=(a,b)=>a+Math.random()*(b-a);
const pickRandom=arr=>arr[(Math.random()*arr.length)|0];
const r2=v=>Math.round(v*100)/100;

function mulberry32(a){
  return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
}
/* Gewichtete Auswahl: gibt den Index zurück */
function weightedIndex(weights,rnd){
  let sum=0;for(const w of weights)sum+=w;
  let v=(rnd?rnd():Math.random())*sum;
  for(let i=0;i<weights.length;i++){v-=weights[i];if(v<=0)return i;}
  return weights.length-1;
}
/* Ganzzahl-Hash -> 0..1 (deterministisch, wichtig für identische Welten im Multiplayer) */
function hash2(x,z,s){
  let h=Math.imul(x|0,374761393)^Math.imul(z|0,668265263)^Math.imul(s|0,1274126177);
  h=Math.imul(h^(h>>>13),1274126177);h^=h>>>16;
  return (h>>>0)/4294967296;
}
function hash3(x,y,z,s){return hash2(x+Math.imul(y|0,7919),z-Math.imul(y|0,104729),s);}
function vnoise(x,z,s){
  const x0=Math.floor(x),z0=Math.floor(z),fx=smooth(x-x0),fz=smooth(z-z0);
  const a=hash2(x0,z0,s),b=hash2(x0+1,z0,s),c=hash2(x0,z0+1,s),d=hash2(x0+1,z0+1,s);
  return (a+(b-a)*fx)*(1-fz)+(c+(d-c)*fx)*fz;
}
function fbm(x,z,s,oct){
  let v=0,amp=.5,norm=0;
  for(let i=0;i<oct;i++){v+=vnoise(x,z,s+i*131)*amp;norm+=amp;amp*=.5;x*=2.03;z*=2.03;}
  return v/norm;
}

/* 4x4-Matrizen (spaltenweise, wie WebGL sie erwartet) */
function m4_perspective(fov,aspect,near,far){
  const f=1/Math.tan(fov/2),o=new Float32Array(16);
  o[0]=f/aspect;o[5]=f;o[10]=(far+near)/(near-far);o[11]=-1;o[14]=2*far*near/(near-far);
  return o;
}
function m4_rotX(a){const c=Math.cos(a),s=Math.sin(a),o=new Float32Array(16);o[0]=1;o[5]=c;o[6]=s;o[9]=-s;o[10]=c;o[15]=1;return o;}
function m4_rotY(a){const c=Math.cos(a),s=Math.sin(a),o=new Float32Array(16);o[0]=c;o[2]=-s;o[5]=1;o[8]=s;o[10]=c;o[15]=1;return o;}
function m4_rotZ(a){const c=Math.cos(a),s=Math.sin(a),o=new Float32Array(16);o[0]=c;o[1]=s;o[4]=-s;o[5]=c;o[10]=1;o[15]=1;return o;}
function m4_translate(x,y,z){const o=new Float32Array(16);o[0]=1;o[5]=1;o[10]=1;o[15]=1;o[12]=x;o[13]=y;o[14]=z;return o;}
function m4_mul(a,b){
  const o=new Float32Array(16);
  for(let c=0;c<4;c++)for(let r=0;r<4;r++){
    o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];
  }
  return o;
}
