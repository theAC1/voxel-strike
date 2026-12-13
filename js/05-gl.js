'use strict';
/* ---------------- WebGL2: Shader, Texturen, Framebuffer ---------------- */
let graphicsLost=false,canvas=null,gl=null,quadIBO=null,quadCap=0,emptyVAO=null,texArray=null;
let progWorld=null,progEnt=null,progSky=null,progBright=null,progBlur=null,progComp=null;
const post={ok:false,w:0,h:0,fbScene:null,rbColor:null,rbDepth:null,fbResolve:null,texScene:null,fbA:null,texA:null,fbB:null,texB:null};

const GLSL_LIGHT=`
uniform mediump vec3 uSunDir,uSunCol,uAmb,uFogCol;
uniform highp vec3 uCam;
uniform mediump vec2 uFog;
uniform highp vec4 uLP[8];
uniform mediump vec3 uLC[8];
uniform int uLightN;
uniform mediump vec4 uFlash;
mediump vec3 lit(mediump vec3 alb,mediump vec3 n,highp vec3 wp,mediump float ao,mediump float sky){
  mediump vec3 l=uAmb*(.35+.65*sky)*ao+uSunCol*max(dot(n,uSunDir),0.)*sky*(.55+.45*ao);
  for(int i=0;i<8;i++){
    if(i>=uLightN)break;
    highp vec3 d=uLP[i].xyz-wp;highp float dist=length(d);
    mediump float a=max(0.,1.-dist/uLP[i].w);
    if(a>0.){mediump vec3 ld=d/max(dist,.001);l+=uLC[i]*a*a*(.4+.6*max(dot(n,ld),0.));}
  }
  if(uFlash.w>.01){
    highp vec3 tc=wp-uCam;highp float td=max(length(tc),.001);
    mediump vec3 fd=tc/td;
    mediump float sp=max(dot(fd,uFlash.xyz),0.);
    l+=vec3(1.,.94,.8)*uFlash.w*smoothstep(.88,.97,sp)*max(0.,1.-td/42.)*(.35+.65*max(dot(n,-fd),0.));
  }
  return alb*l;
}
mediump float fogF(highp vec3 wp){mediump float d=length(wp-uCam);mediump float f=clamp((d-uFog.x)/(uFog.y-uFog.x),0.,1.);return f*f*(3.-2.*f);}
`;
const VS_WORLD=`#version 300 es
layout(location=0) in vec4 aP;layout(location=1) in vec4 aD;
uniform mat4 uMVP;uniform vec3 uOrg;uniform float uTime,uWater;
out vec3 vW;out vec3 vUV;out vec2 vL;flat out vec3 vN;
void main(){
  vec3 p=aP.xyz+uOrg;
  if(uWater>.5)p.y+=-.14+sin(uTime*1.6+p.x*.9+p.z*.7)*.04;
  vW=p;vUV=aD.xyz;
  // FACE: +X, -X, +Y, -Y, +Z, -Z. Dynamische Tabellenindizes für
  // die Normale liefern auf einigen Android-GL-Treibern falsche Farben.
  float axis=floor(aP.w*.5);
  vN=(1.-2.*mod(aP.w,2.))*vec3(equal(vec3(axis),vec3(0.,1.,2.)));
  vL=vec2(mod(aD.w,4.)/3.,floor(aD.w/4.)/4.);
  gl_Position=uMVP*vec4(p,1.);
}`;
const FS_WORLD=`#version 300 es
precision highp float;precision highp sampler2DArray;
in vec3 vW;in vec3 vUV;in vec2 vL;flat in vec3 vN;
uniform sampler2DArray uTex;uniform float uTime,uWater,uLamp;
${GLSL_LIGHT}
out vec4 o;
void main(){
  vec3 n=vN;float f=fogF(vW);
  if(uWater>.5){
    vec3 v=normalize(uCam-vW);float fr=pow(1.-max(v.y,0.),3.);
    float wv=.5+.5*sin(vW.x*1.3+uTime)*sin(vW.z*1.1-uTime*.8);
    vec3 c=lit(mix(vec3(.07,.30,.50),vec3(.15,.48,.64),wv),n,vW,1.,vL.y);
    c=mix(c,uFogCol,fr*.45);
    vec3 h=normalize(v+uSunDir);
    c+=uSunCol*pow(max(h.y,0.),120.)*.9*vL.y;
    o=vec4(mix(c,uFogCol,f),mix(.62,.92,fr));
    return;
  }
  vec4 t=texture(uTex,vUV);
  if(t.a<.5)discard;
  float em=vUV.z>uLamp-.5?1.:0.;
  vec3 c=mix(lit(t.rgb,n,vW,mix(.40,1.,vL.x),vL.y),t.rgb*1.25,em);
  o=vec4(mix(c,uFogCol,f),em*(1.-f));
}`;
const VS_ENT=`#version 300 es
layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;
layout(location=2) in vec3 aOrigin;
layout(location=3) in vec3 aX;layout(location=4) in vec3 aY;layout(location=5) in vec3 aZ;
layout(location=6) in vec4 aC;
uniform mat4 uMVP;
out vec3 vW;out vec3 vN;out vec4 vC;
void main(){
  mat3 axes=mat3(aX,aY,aZ);
  vW=aOrigin+axes*aP;
  vN=axes*aN;
  vC=aC;
  gl_Position=uMVP*vec4(vW,1.);
}`;
/* uMode: 0 = beleuchtet/leuchtend · 1 = additiv (Glühen) · 2 = multiplikativ (Schatten) */
const FS_ENT=`#version 300 es
precision highp float;
in vec3 vW;in vec3 vN;in vec4 vC;
uniform float uMode;
${GLSL_LIGHT}
out vec4 o;
void main(){
  float f=fogF(vW);
  if(uMode>1.5){o=vec4(mix(vC.rgb,vec3(1.),f),0.);return;}
  if(uMode>.5){o=vec4(vC.rgb*(1.-f),vC.a*(1.-f));return;}
  float em=step(.5,vC.a);
  vec3 c=mix(lit(vC.rgb,normalize(vN),vW,1.,1.),vC.rgb,em);
  o=vec4(mix(c,uFogCol,f),em*(1.-f));
}`;
const VS_FULL=`#version 300 es
out vec2 vUV;
void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));vUV=p;gl_Position=vec4(p*2.-1.,0.,1.);}`;
/* Himmel auf Tiefe z=1.0: nach der Welt mit DEPTH_TEST+LEQUAL gezeichnet -> Early-Z überspringt verdeckte Pixel */
const VS_SKY=`#version 300 es
out vec2 vUV;
void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));vUV=p;gl_Position=vec4(p*2.-1.,1.,1.);}`;
const FS_SKY=`#version 300 es
precision highp float;
in vec2 vUV;
uniform vec3 uF,uR,uU,uZen,uHor,uSunP,uSunC,uCam;uniform vec2 uTan;uniform float uTime,uNight,uCloud;
out vec4 o;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float h31(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
void main(){
  vec2 q=vUV*2.-1.;
  vec3 d=normalize(uF+uR*q.x*uTan.x+uU*q.y*uTan.y);
  vec3 c=mix(uHor,uZen,pow(max(d.y,0.),.55));
  if(d.y<0.)c=mix(uHor,uHor*.55,min(1.,-d.y*3.));
  float sd=max(dot(d,uSunP),0.),disc=smoothstep(.9990,.9995,sd);
  c+=uSunC*(disc+pow(sd,64.)*.35+pow(sd,8.)*.10);
  float md=max(dot(d,-uSunP),0.),moon=smoothstep(.9993,.9996,md)*uNight;
  c+=vec3(.82,.87,1.)*(moon+pow(md,90.)*.12*uNight);
  if(uNight>.01&&d.y>0.){
    // Zwei gestufte Lichtschleier. Der Winkel folgt der Welt, nicht der Kamera.
    if(d.y<.89){
      vec2 a=floor(normalize(d.xz)*128.)/128.;
      float t=uTime*.105;
      float k=dot(a,vec2(5.8,3.7));
      float band=.27+.11*sin(k+t)+.033*sin(4.6*k-t*1.3);
      float y=floor(d.y*156.)/156.-band;
      float v=sin(k*8.-t*1.7)*.5+.5;
      float glow=smoothstep(-.05,.018,y)*(1.-smoothstep(.015,.30,y));
      float violet=smoothstep(.015,.095,y)*(1.-smoothstep(.095,.41,y));
      float rays=.68+.16*sin(k*25.+t)+.16*v;
      c+=uNight*uNight*rays*(vec3(.045,.53,.395)*glow+vec3(.19,.08,.35)*violet);
    }
    float s=h31(floor(d*170.));
    c+=vec3(step(.9972,s))*uNight*min(1.,d.y*4.)*(.55+.45*sin(uTime*2.+s*90.));
  }
  if(d.y>.02){
    float t=(160.-uCam.y)/d.y;vec2 p=uCam.xz+d.xz*t;p.x+=uTime*1.6;
    vec2 g=floor(p/9.);
    float n=vn(g*.11)*.62+vn(g*.27+7.)*.38;
    float cov=smoothstep(.56,.60,n)*exp(-t*.0017);
    c=mix(c,mix(uHor,vec3(1.),.7)*uCloud,cov*.92);
  }
  o=vec4(c,max(disc,moon*.6));
}`;
const FS_BRIGHT=`#version 300 es
precision highp float;
in vec2 vUV;uniform sampler2D uT;uniform vec2 uPx;out vec4 o;
vec3 tap(vec2 uv){vec4 s=texture(uT,uv);float l=dot(s.rgb,vec3(.299,.587,.114));return s.rgb*max(s.a,smoothstep(.93,1.,l)*.22);}
void main(){o=vec4((tap(vUV+uPx*vec2(-1,-1))+tap(vUV+uPx*vec2(1,-1))+tap(vUV+uPx*vec2(-1,1))+tap(vUV+uPx*vec2(1,1)))*.25,1.);}`;
const FS_BLUR=`#version 300 es
precision highp float;
in vec2 vUV;uniform sampler2D uT;uniform vec2 uDir;out vec4 o;
void main(){
  vec3 c=texture(uT,vUV).rgb*.227;
  c+=(texture(uT,vUV+uDir*1.38).rgb+texture(uT,vUV-uDir*1.38).rgb)*.316;
  c+=(texture(uT,vUV+uDir*3.23).rgb+texture(uT,vUV-uDir*3.23).rgb)*.070;
  o=vec4(c,1.);
}`;
const FS_COMP=`#version 300 es
precision highp float;
in vec2 vUV;uniform sampler2D uS,uB;uniform float uBloom,uDmg,uWaterT,uTime,uLow;out vec4 o;
void main(){
  vec2 uv=vUV;
  if(uWaterT>.01)uv+=vec2(sin(uv.y*24.+uTime*2.2),cos(uv.x*20.+uTime*1.8))*.0035*uWaterT;
  vec3 c=texture(uS,uv).rgb+texture(uB,uv).rgb*uBloom;
  c=mix(c,c*vec3(.30,.62,.90)+vec3(0.,.03,.07),uWaterT*.85);
  float l=dot(c,vec3(.299,.587,.114));
  c=mix(vec3(l),c,1.10-uLow*.6);
  c=c*(1.+c*.06)/(1.+.06);
  float r=length(vUV-.5);
  c*=1.-.34*pow(r*1.25,2.6);
  c=mix(c,vec3(.75,.02,.02),clamp(uDmg,0.,1.)*smoothstep(.22,.78,r)*.8);
  o=vec4(c,1.);
}`;

function compileShader(type,src){
  const s=gl.createShader(type);
  gl.shaderSource(s,src);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error('Shader: '+gl.getShaderInfoLog(s));
  return s;
}
/* Programm + Tabelle aller aktiven Uniforms */
function makeProgram(vs,fs){
  const p=gl.createProgram();
  gl.attachShader(p,compileShader(gl.VERTEX_SHADER,vs));
  gl.attachShader(p,compileShader(gl.FRAGMENT_SHADER,fs));
  gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error('Programm: '+gl.getProgramInfoLog(p));
  const u={},n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);
  for(let i=0;i<n;i++){const name=gl.getActiveUniform(p,i).name.replace('[0]','');u[name]=gl.getUniformLocation(p,name);}
  return {p,u};
}
function ensureQuadIBO(quads){
  if(quads<=quadCap)return;
  quadCap=Math.max(quads,quadCap*2,16384);
  const a=new Uint32Array(quadCap*6);
  for(let i=0,v=0;i<a.length;i+=6,v+=4){a[i]=v;a[i+1]=v+1;a[i+2]=v+2;a[i+3]=v;a[i+4]=v+2;a[i+5]=v+3;}
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,quadIBO);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,a,gl.STATIC_DRAW);
}
function initGL(){
  canvas=document.getElementById('game');
  /* Auf scharfen High-DPI-Handys (>2x DPR) spart MSAA=false massiv Tile-GPU-Bandbreite ohne sichtbaren Verlust */
  const wantAA=!(typeof isTouchDevice==='function'&&isTouchDevice()&&(window.devicePixelRatio||1)>=2);
  gl=canvas.getContext('webgl2',{antialias:wantAA,alpha:false,powerPreference:'high-performance'});
  if(!gl)throw new Error('WebGL2 ist in diesem Browser nicht verfügbar. Bitte aktuellen Chrome, Edge oder Firefox verwenden.');
  progWorld=makeProgram(VS_WORLD,FS_WORLD);
  progEnt=makeProgram(VS_ENT,FS_ENT);
  progSky=makeProgram(VS_SKY,FS_SKY);
  progBright=makeProgram(VS_FULL,FS_BRIGHT);
  progBlur=makeProgram(VS_FULL,FS_BLUR);
  progComp=makeProgram(VS_FULL,FS_COMP);
  quadIBO=gl.createBuffer();emptyVAO=gl.createVertexArray();
  ensureQuadIBO(16384);
  texArray=buildTextures();
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
}
function drawFullscreen(){gl.bindVertexArray(emptyVAO);gl.drawArrays(gl.TRIANGLES,0,3);}

/* ---------- Nachbearbeitung (MSAA-Szene -> Bloom -> Komposition) ---------- */
function makeTarget(w,h){
  const tex=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  const fb=gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw new Error('Framebuffer unvollständig');
  return {fb,tex};
}
function freePost(){
  for(const k of ['fbScene','fbResolve','fbA','fbB'])if(post[k]){gl.deleteFramebuffer(post[k]);post[k]=null;}
  for(const k of ['texScene','texA','texB'])if(post[k]){gl.deleteTexture(post[k]);post[k]=null;}
  for(const k of ['rbColor','rbDepth'])if(post[k]){gl.deleteRenderbuffer(post[k]);post[k]=null;}
  post.ok=false;
}
function initPost(w,h){
  freePost();
  try{
    const denseTouch=isTouchDevice()&&(window.devicePixelRatio||1)>=2;
    const samples=denseTouch?0:Math.min(4,gl.getParameter(gl.MAX_SAMPLES)||0);
    post.rbColor=gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER,post.rbColor);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER,samples,gl.RGBA8,w,h);
    post.rbDepth=gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER,post.rbDepth);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER,samples,gl.DEPTH_COMPONENT24,w,h);
    post.fbScene=gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER,post.fbScene);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,post.rbColor);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,post.rbDepth);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw new Error('Szenen-Framebuffer unvollständig');
    const r=makeTarget(w,h);post.fbResolve=r.fb;post.texScene=r.tex;
    const qw=Math.max(2,w>>2),qh=Math.max(2,h>>2);
    const a=makeTarget(qw,qh),b=makeTarget(qw,qh);
    post.fbA=a.fb;post.texA=a.tex;post.fbB=b.fb;post.texB=b.tex;
    post.w=w;post.h=h;post.ok=true;
  }catch(e){
    console.warn('Nachbearbeitung deaktiviert:',e.message);
    freePost();
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
}
let drsScale=1,drsT=0,drsGood=0,dispMinMs=16.6;
function updateDRS(rawDt,renderMs){
  if(rawDt>.003&&rawDt<.04){
    const ms=rawDt*1000;
    if(ms<dispMinMs)dispMinMs=Math.max(7.5,ms);                        /* Display-Refreshrate erkennen (60 / 90 / 120 Hz) */
  }
  if(!SET.drs){if(drsScale!==1){drsScale=1;onResize();}return;}
  if(state!=='playing')return;
  drsT+=rawDt;
  if(drsT<1.2)return;
  drsT=0;
  const capMs=SET.fpsCap>0?1000/SET.fpsCap:dispMinMs;
  const targetMs=Math.max(8.3,capMs);
  const frameMs=NET.avgFrameMs||targetMs;
  let next=drsScale;
  if(frameMs>targetMs*1.16&&renderMs>2.5){
    drsGood=0;next=Math.max(.68,Math.round((drsScale-.06)*100)/100);
  }else if(frameMs<=targetMs*1.06){
    drsGood++;
    if(drsGood>=2&&drsScale<1){drsGood=0;next=Math.min(1,Math.round((drsScale+.04)*100)/100);}
  }else drsGood=0;
  if(next!==drsScale){drsScale=next;onResize();}
}
function onResize(){
  pausedFrame=false;
  if(!canvas)return;
  const rs=Math.min(window.devicePixelRatio||1,1.5)*SET.scale*drsScale;
  const w=Math.max(2,Math.floor(innerWidth*rs)),h=Math.max(2,Math.floor(innerHeight*rs));
  if(canvas.width!==w)canvas.width=w;
  if(canvas.height!==h)canvas.height=h;
  if(gl&&!graphicsLost){
    if(SET.bloom&&(!post.ok||post.w!==w||post.h!==h))initPost(w,h);
    else if(!SET.bloom&&post.ok)freePost();
  }
}

/* ---------- Prozedurale Texturen (16x16 je Block-Seite, als Textur-Array) ---------- */
function buildTextures(){
  const N=TILES.length,data=new Uint8Array(16*16*4*N),rnd=mulberry32(1337);
  const painters=mod('tilePainters',tilePainters(rnd));
  TILES.forEach((name,layer)=>{
    const put=(x,y,c,a)=>{
      const i=((layer*16+y)*16+x)*4;
      data[i]=clamp(c[0],0,255);data[i+1]=clamp(c[1],0,255);data[i+2]=clamp(c[2],0,255);data[i+3]=a===undefined?255:a;
    };
    painters[name](put);
  });
  const t=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D_ARRAY,t);
  gl.texImage3D(gl.TEXTURE_2D_ARRAY,0,gl.RGBA8,16,16,N,0,gl.RGBA,gl.UNSIGNED_BYTE,data);
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.NEAREST_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_S,gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_T,gl.REPEAT);
  return t;
}
function tilePainters(rnd){
  const sh=(c,f)=>[c[0]*f,c[1]*f,c[2]*f];
  const each=fn=>put=>{for(let y=0;y<16;y++)for(let x=0;x<16;x++)fn(put,x,y);};
  const noise=(base,amp,extra)=>each((put,x,y)=>{
    const c=extra&&extra(x,y);
    put(x,y,sh(c||base,1+(rnd()*2-1)*amp));
  });
  const GR=[104,168,62],DI=[132,95,60],ST=[124,124,128],WD=[178,138,84],SN=[238,242,248];
  const topped=(top,depth)=>put=>{
    noise(DI,.12)(put);
    for(let x=0;x<16;x++){const d=depth+((rnd()*3)|0);for(let y=0;y<d;y++)put(x,y,sh(top,1+(rnd()*2-1)*.08));}
  };
  const framed=(inner,frame,deco)=>each((put,x,y)=>{
    const edge=x===0||y===0||x===15||y===15;
    put(x,y,sh((deco&&deco(x,y))||(edge?frame:inner),1+(rnd()*2-1)*.06));
  });
  const mix3=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
  const sq=(x,y)=>Math.max(Math.abs(x-7.5),Math.abs(y-7.5));
  const MY=[124,84,142],CAPR=[198,50,62],CAPD=[246,234,214];
  const capDot=(x,y)=>((x+2)%8<2&&(y+1)%8<2)||((x+6)%8<2&&(y+5)%8<2);
  const RUNES=['','','  #   #   ###','  #  #    # #','  ###     ###','  #  #      #','  #   #   ###','','',
    '   #     #   #','  ###    #   #',' # # #   #####','   #       #','   #       #','',''];
  return {
    grass_top:noise(GR,.10,()=>rnd()<.08?[84,146,52]:null),
    grass_side:topped(GR,2),
    dirt:noise(DI,.12,()=>rnd()<.05?[104,74,46]:null),
    stone:noise(ST,.07,(x,y)=>rnd()<.07?[96,96,100]:((x*3+y*5)%17===0?[104,104,108]:null)),
    log_side:each((put,x,y)=>put(x,y,sh([[102,80,50],[86,67,41],[114,90,56],[94,74,46]][(x*7+((x*x)>>1))%4],1+(rnd()*2-1)*.06))),
    log_top:each((put,x,y)=>{const d=Math.max(Math.abs(x-7.5),Math.abs(y-7.5));
      put(x,y,sh(d>6.5?[92,72,44]:(Math.floor(d)%2===0?[150,120,74]:[128,102,62]),1+(rnd()*2-1)*.05));}),
    leaf:noise([52,116,44],.16,()=>{const r=rnd();return r<.10?[30,74,28]:(r<.15?[76,148,58]:null);}),
    sand:noise([220,206,150],.06,()=>rnd()<.04?[200,184,128]:null),
    bedrock:noise([58,58,62],.25,(x,y)=>((x>>1)+(y>>1))%2===0&&rnd()<.3?[32,32,36]:null),
    water:noise([40,110,170],.05),
    snow:noise(SN,.03,()=>rnd()<.05?[214,224,240]:null),
    snow_side:topped(SN,3),
    plank:each((put,x,y)=>{const seam=y%4===3,nail=(y%4===1)&&(x===1||x===14);
      put(x,y,sh(nail?[92,70,44]:(seam?[128,96,56]:WD),1+(rnd()*2-1)*.06));}),
    brick:each((put,x,y)=>{const row=y>>2,mortar=y%4===3||((x+(row%2)*4)%8===7);
      put(x,y,sh(mortar?[104,104,106]:[150,150,154],1+(rnd()*2-1)*.07));}),
    metal:framed([142,152,166],[96,104,116],(x,y)=>((x===2||x===13)&&(y===2||y===13))?[210,216,226]:(x===8?[122,132,146]:null)),
    glass:each((put,x,y)=>{
      const edge=x===0||y===0||x===15||y===15,streak=(x+y===9||x+y===10)&&x>2&&x<8;
      if(edge)put(x,y,[196,226,236]);else if(streak)put(x,y,[236,250,255]);else put(x,y,[0,0,0],0);}),
    lamp:each((put,x,y)=>{const d=Math.max(Math.abs(x-7.5),Math.abs(y-7.5));
      put(x,y,d>6.5?[92,80,52]:(d>4.5?[255,214,120]:[255,244,200]));}),
    crate_side:framed([176,130,70],[110,78,40],(x,y)=>(x===y||x===15-y)?[128,92,48]:((x===7||x===8)&&(y===7||y===8)?[250,204,70]:null)),
    crate_top:framed([186,140,78],[110,78,40],(x,y)=>(x===7||x===8)?[128,92,48]:null),
    barrel_side:each((put,x,y)=>{const band=y===2||y===13,haz=y>=6&&y<=9;
      const c=band?[70,20,18]:(haz?(((x+y)>>1)%2?[240,196,40]:[40,36,30]):[190,44,36]);
      put(x,y,sh(c,(x<2||x>13?.8:1)*(1+(rnd()*2-1)*.05)));}),
    barrel_top:each((put,x,y)=>{const d=Math.hypot(x-7.5,y-7.5);put(x,y,d>7.5?[70,20,18]:(d<2?[60,60,64]:[176,40,34]));}),
    ore:noise(ST,.07,(x,y)=>hash2(x>>1,y>>1,77)<.22?[232,170,70]:null),
    pad_top:each((put,x,y)=>{const edge=x===0||y===0||x===15||y===15,ax=Math.abs(x-7.5);
      const arrow=(y>=3&&y<=12)&&Math.abs(ax-((y-3)%5)*1.2)<1.1&&ax<7;
      put(x,y,edge?[60,70,84]:(arrow?[90,240,250]:[36,46,60]));}),
    moss:each((put,x,y)=>{const row=y>>2,mortar=y%4===3||((x+(row%2)*4)%8===7),green=hash2(x>>1,y>>1,5)<.3;
      put(x,y,sh(green?[78,120,70]:(mortar?[86,90,86]:[128,132,128]),1+(rnd()*2-1)*.08));}),
    cactus_side:each((put,x,y)=>put(x,y,sh(x%4===1?[58,110,48]:(x%4===3&&y%5===2?[214,226,170]:[84,150,66]),1+(rnd()*2-1)*.06))),
    cactus_top:noise([92,158,72],.08,(x,y)=>(x===0||y===0||x===15||y===15)?[58,110,48]:null),
    pine:noise([34,84,58],.18,()=>{const r=rnd();return r<.12?[20,54,40]:(r<.16?[58,112,78]:null);}),
    /* --- Biom-Blöcke --- */
    mud:noise([62,50,36],.10,()=>{const r=rnd();return r<.10?[44,35,26]:(r<.14?[88,74,54]:null);}),
    ash:noise([74,70,72],.09,()=>{const r=rnd();return r<.09?[52,48,50]:(r<.14?[102,98,100]:null);}),
    basalt:each((put,x,y)=>{
      const crack=((x+(y>>3)*3)%7===2&&hash2(x,y>>2,31)<.4)||(y%8===6&&hash2(x>>2,y>>3,33)<.35);
      put(x,y,sh(crack?[24,22,30]:(hash2(x,y,35)<.08?[68,66,78]:[50,48,58]),1+(rnd()*2-1)*.10));}),
    ice:each((put,x,y)=>{
      const crack=((x+y*2)%13===4&&hash2(x>>1,y>>2,41)<.7)||((x*2-y+32)%17===3&&hash2(x>>2,y>>1,43)<.6);
      put(x,y,sh(crack?[232,246,255]:(hash2(x>>2,y>>2,45)<.3?[178,220,248]:[164,210,244]),1+(rnd()*2-1)*.025));}),
    mycel_top:noise(MY,.12,()=>{const r=rnd();return r<.10?[162,116,182]:(r<.17?[90,58,108]:null);}),
    mycel_side:topped(MY,2),
    stem:each((put,x,y)=>put(x,y,sh(x%4===1?[198,186,158]:(hash2(x,y>>1,51)<.06?[188,170,140]:[224,212,186]),1+(rnd()*2-1)*.05))),
    cap_side:each((put,x,y)=>put(x,y,sh(capDot(x,y)&&y<14?CAPD:CAPR,(y>=14?.8:1)*(1+(rnd()*2-1)*.07)))),
    cap_top:each((put,x,y)=>put(x,y,sh(capDot(x,y)||sq(x,y)<1?CAPD:CAPR,(sq(x,y)>6.5?.86:1)*(1+(rnd()*2-1)*.07)))),
    deadwood:each((put,x,y)=>put(x,y,sh(hash2(x,y,61)<.05?[92,84,80]:[[46,40,38],[32,28,27],[58,50,46],[40,35,33]][(x*7+((x*x)>>1))%4],1+(rnd()*2-1)*.08))),
    autumn:noise([214,116,36],.14,()=>{const r=rnd();return r<.13?[166,60,28]:(r<.24?[240,172,52]:null);}),
    swleaf:noise([36,64,36],.16,()=>{const r=rnd();return r<.14?[22,40,26]:(r<.24?[74,94,44]:null);}),
    shrine_side:each((put,x,y)=>{
      const edge=x===0||y===0||x===15||y===15,rune=RUNES[y].charAt(x)==='#';
      put(x,y,sh(rune?[196,120,255]:(edge?[28,26,38]:[48,44,60]),rune?1:1+(rnd()*2-1)*.10));}),
    vendor_side:each((put,x,y)=>{
      const edge=x===0||y===0||x===15||y===15;
      let c=edge?[28,82,82]:[50,150,140];
      if(x>=3&&x<=12&&y>=2&&y<=6)c=(y===3&&x>=4&&x<=10)||(y===5&&x>=4&&x<=7)?[120,255,220]:[14,32,38];
      else if(x>=4&&x<=11&&y>=10&&y<=12)c=[12,16,20];
      else if(x>=4&&x<=11&&y===9)c=[110,210,200];
      else if((x===13)&&(y===10||y===11))c=[250,204,70];
      else if((x===2||x===13)&&y===14)c=[190,226,222];
      put(x,y,sh(c,1+(rnd()*2-1)*.04));}),
    vendor_top:framed([120,134,146],[66,78,90],(x,y)=>((x===2||x===13)&&(y===2||y===13))?[206,214,224]:(y%3===1&&x>=4&&x<=11&&y>=4&&y<=11?[78,90,102]:null)),
    turret_side:each((put,x,y)=>{
      const edge=x===0||y===0||x===15||y===15,d=Math.hypot(x-7.5,y-7.5);
      let c=edge?[62,68,80]:[108,116,128];
      if(d<2.6)c=[20,22,26];else if(d<4.1)c=[172,180,192];
      else if((x===11||x===12)&&(y===2||y===3))c=[255,72,60];
      else if(y===13||y===14)c=((x+y)>>1)%2?[240,196,40]:[40,36,30];
      put(x,y,sh(c,1+(rnd()*2-1)*.05));}),
    turret_top:each((put,x,y)=>{
      const edge=x===0||y===0||x===15||y===15,d=Math.hypot(x-7.5,y-7.5);
      put(x,y,sh(edge?[66,72,84]:(d<1.6?[204,212,224]:(d>4.4&&d<6.1?[56,62,74]:[132,142,156])),1+(rnd()*2-1)*.05));}),
    sandstone:each((put,x,y)=>{
      const row=y+(hash2(x>>2,0,71)<.5?1:0);
      put(x,y,sh(row%5===4?[176,146,90]:(row%5<2?[220,194,132]:[204,176,112]),1+(rnd()*2-1)*.06));}),
    /* --- Expedition (ohne rnd, damit die Texturen danach unverändert bleiben) --- */
    board_side:each((put,x,y)=>{
      const edge=x===0||y===0||x===15||y===15,n1=x>=2&&x<=6&&y>=2&&y<=6,n2=x>=9&&x<=13&&y>=3&&y<=8,n3=x>=3&&x<=8&&y>=9&&y<=13;
      const pin=(x===4&&y===2)||(x===11&&y===3)||(x===5&&y===9),ln=(n1||n2||n3)&&y%2===0&&x%5!==1;
      put(x,y,sh(pin?[214,58,50]:(edge?[84,60,36]:(n1?[236,230,206]:(n2?[232,214,150]:(n3?[204,226,232]:[168,128,84])))),ln?.8:.94+hash2(x,y,81)*.1));}),
    bench_side:each((put,x,y)=>{
      const leg=x<=2||x>=13,dr=x>=5&&x<=10&&y>=6&&y<=9;
      const c=y<3?[112,82,48]:(leg?[92,68,40]:(y>=12?[34,27,22]:(dr?((x===7||x===8)&&y===7?[214,204,172]:[124,90,52]):[152,114,68])));
      put(x,y,sh(c,y===3?.8:.94+hash2(x,y,83)*.1));}),
    bench_top:each((put,x,y)=>{
      const pap=x>=4&&x<=10&&y>=8&&y<=13,saw=y===4&&x>=3&&x<=9,grip=y>=3&&y<=5&&x>=10&&x<=12;
      const c=grip?[96,60,34]:(saw?[178,184,194]:(pap?(x===7||y===10?[214,232,250]:[76,128,196]):(y%4===3?[122,90,52]:[164,124,74])));
      put(x,y,sh(c,.94+hash2(x,y,85)*.1));}),
    mast_side:each((put,x,y)=>{
      const edge=x===0||x===15||y===0||y===15,cross=x===y||x===15-y||x===y+1||x===14-y,box=x>=6&&x<=9&&y>=6&&y<=9;
      put(x,y,sh(box?((x===7||x===8)&&(y===7||y===8)?[120,34,30]:[30,34,40]):(edge?[104,112,126]:(cross?[128,138,154]:[46,52,62])),.94+hash2(x,y,87)*.1));}),
    /* --- ab hier leuchtende Texturen (siehe TILES) --- */
    lava:each((put,x,y)=>{
      const f=.5+.5*Math.sin(x*.9+Math.sin(y*.7)*2.2)*Math.cos(y*.8+Math.sin(x*.6)*1.7);
      put(x,y,sh(f<.2?[124,30,8]:mix3([214,66,10],[255,216,72],sstep(.2,.95,f)),1+(rnd()*2-1)*.06));}),
    crystal:each((put,x,y)=>{
      const k=((x+y)>>2)+((x-y+16)>>2)*2,line=(x+y)%8===3||(x-y+16)%8===5;
      put(x,y,sh(line?[236,252,255]:[[118,220,255],[76,188,246],[168,240,255],[58,160,232]][k%4],1+(rnd()*2-1)*.05));}),
    cap_glow:each((put,x,y)=>{
      const d=Math.hypot(x-7.5,y-7.5),a=Math.atan2(y-7.5,x-7.5),lam=Math.floor((a+Math.PI)*12/Math.PI)%2===0;
      put(x,y,d<2.2?[214,255,236]:(sq(x,y)>6.5?[26,96,88]:(lam?[130,255,214]:[34,142,124])));}),
    shrine_top:each((put,x,y)=>{
      const d=sq(x,y),cross=(x===y||x===15-y)&&d<4;
      put(x,y,d>6.5?[58,32,108]:((d>4&&d<5.5)||cross?[232,184,255]:[150,84,232]));}),
    /* --- Expedition, leuchtend --- */
    nest:each((put,x,y)=>{
      const hot=hash2(x>>2,y>>2,91)<.3&&(x&3)>0&&(x&3)<3&&(y&3)>0&&(y&3)<3,vein=(x+((y*3)>>2))%5===0;
      put(x,y,sh(hot?[255,150,60]:(vein?[130,34,58]:[44,18,32]),.9+hash2(x,y,93)*.2));}),
    mast_on:each((put,x,y)=>{
      const edge=x===0||x===15||y===0||y===15,cross=x===y||x===15-y||x===y+1||x===14-y,box=x>=5&&x<=10&&y>=5&&y<=10;
      put(x,y,box?((x+y)%2?[150,255,206]:[96,240,176]):(edge?[40,70,66]:(cross?[56,120,108]:[14,22,24])));}),
    geode:each((put,x,y)=>{
      const k=((x+y)>>2)+((x-y+16)>>2)*2,line=(x+y)%8===2||(x-y+16)%8===6;
      put(x,y,sh(line?[255,244,204]:[[255,196,80],[236,146,38],[255,224,134],[208,108,28]][k%4],.95+hash2(x,y,95)*.1));})
  };
}
