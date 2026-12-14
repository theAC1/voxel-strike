'use strict';
/* ---------------- Bildaufbau: Himmel, Welt, Figuren, Wasser, Glühen, Waffe, Nachbearbeitung ---------------- */
const v3mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
/* Tageszeit -> Sonnenstand, Lichtfarben, Himmel und Nebel */
function computeEnv(){
  const a=G.dayT*Math.PI*2;
  let sx=Math.cos(a),sy=Math.sin(a),sz=.35;
  const l=Math.hypot(sx,sy,sz);sx/=l;sy/=l;sz/=l;
  const day=sstep(-.12,.25,sy),dusk=clamp(1-Math.abs(sy)/.3,0,1);
  let zen=v3mix([.025,.035,.11],[.155,.405,.835],day),hor=v3mix([.065,.105,.18],[.78,.876,.97],day);
  hor=v3mix(hor,[1.,.49,.235],dusk*.88*sstep(-.25,.05,sy));
  zen=v3mix(zen,[.29,.19,.52],dusk*.68);
  const sunI=sstep(-.02,.2,sy)*.80,moonI=sstep(.05,.3,-sy)*.24,sunC=v3mix([1,.55,.25],[1,.95,.84],sstep(0,.4,sy));
  const up=sy>0,disc=sstep(-.08,.05,sy);
  const env={sun:[sx,sy,sz],lightDir:up?[sx,sy,sz]:[-sx,-sy,-sz],
    lightCol:up?[sunC[0]*sunI,sunC[1]*sunI,sunC[2]*sunI]:[.55*moonI,.66*moonI,moonI],
    amb:v3mix([.135,.175,.30],[.39,.44,.54],day),zen,hor,fog:hor,fogNear:SET.dist*.44,fogFar:SET.dist,
    night:1-day,cloud:lerp(.14,1,day),sunC:[sunC[0]*disc,sunC[1]*disc,sunC[2]*disc],water:false};
  if(amb.k>.01&&state!=='menu'){                                      /* Biom-Dunst: färbt Nebel und Horizont, verkürzt die Sicht */
    const dl=.12+.88*day,f=[amb.fog[0]*dl,amb.fog[1]*dl,amb.fog[2]*dl];
    env.hor=v3mix(hor,f,amb.k*.75);env.fog=v3mix(hor,f,amb.k);
    env.fogNear=SET.dist*.44*(1-amb.k*.65);env.fogFar=SET.dist*(1-amb.k*.4);
  }
  if(P.headWater&&state!=='menu'){env.fog=v3mix([.02,.08,.14],[.06,.26,.40],day);env.fogNear=1;env.fogFar=24;env.water=true;}
  return mod('env',env);
}
function setCommon(pr,env,mvp){
  const u=pr.u;
  gl.useProgram(pr.p);
  gl.uniformMatrix4fv(u.uMVP,false,mvp);
  gl.uniform3fv(u.uSunDir,env.lightDir);gl.uniform3fv(u.uSunCol,env.lightCol);gl.uniform3fv(u.uAmb,env.amb);
  gl.uniform3fv(u.uFogCol,env.fog);gl.uniform3f(u.uCam,eyeX,eyeY,eyeZ);gl.uniform2f(u.uFog,env.fogNear,env.fogFar);
  gl.uniform4fv(u.uLP,lightPos);gl.uniform3fv(u.uLC,lightCol);
  if(u.uLightN!==undefined)gl.uniform1i(u.uLightN,lightCount);
  gl.uniform4f(u.uFlash,viewDir[0],viewDir[1],viewDir[2],P.flashlight&&state!=='menu'?1.3:0);
}
/* Die sechs Ebenen des tatsächlichen Sichtvolumens prüfen. Für einen ganzen Chunk
   zählt jeweils seine äusserste Ecke, auch beim Blick nach unten und bei Kamerarolle. */
const _visChunks=[],chunkPlanes=new Float64Array(18),viewPlanes=new Float64Array(24);
/* Dieselben Ebenen für bewegliche Modelle. Eine umschliessende Kugel lässt auch
   Figuren am Bildrand sichtbar, deren Mittelpunkt bereits ausserhalb liegt. */
function sphereVisible(x,y,z,radius){
  for(let k=0;k<24;k+=4){
    if(viewPlanes[k]*x+viewPlanes[k+1]*y+viewPlanes[k+2]*z+viewPlanes[k+3]<-radius)return false;
  }
  return true;
}
const enemyRadius=e=>e.hh+e.hw*1.5+.35;
function collectVisChunks(m){
  _visChunks.length=0;
  const half=CH/2,maxD2=(SET.dist+CH*1.5)**2;
  for(let i=0;i<6;i++){
    const axis=i>>1,sign=i%2?-1:1;
    const x=m[3]+sign*m[axis],y=m[7]+sign*m[4+axis],z=m[11]+sign*m[8+axis];
    const k=4*i,s=1/Math.hypot(x,y,z);
    viewPlanes[k]=x*s;viewPlanes[k+1]=y*s;viewPlanes[k+2]=z*s;
    viewPlanes[k+3]=(m[15]+sign*m[12+axis])*s+.001;
    chunkPlanes[3*i]=x;
    chunkPlanes[3*i+1]=z;
    chunkPlanes[3*i+2]=m[15]+sign*m[12+axis]+half*(Math.abs(x)+Math.abs(z))+Math.max(y*WY,-y*.2)+.001;
  }
  next:for(const c of chunks){
    if(!c.count&&!c.wcount)continue;
    const x=c.cx*CH+half,z=c.cz*CH+half,d2=(x-eyeX)**2+(z-eyeZ)**2;
    if(d2>maxD2)continue;
    for(let p=0;p<18;p+=3){
      if(chunkPlanes[p]*x+chunkPlanes[p+1]*z+chunkPlanes[p+2]<0)continue next;
    }
    c._d2=d2;
    _visChunks.push(c);
  }
  _visChunks.sort((a,b)=>a._d2-b._d2);
}
function drawChunks(water){
  gl.uniform1f(progWorld.u.uWater,water?1:0);
  for(let i=0;i<_visChunks.length;i++){
    const c=_visChunks[i],n=water?c.wcount:c.count;
    if(!n)continue;
    gl.uniform3f(progWorld.u.uOrg,c.cx*CH,0,c.cz*CH);
    gl.bindVertexArray(water?c.wvao:c.vao);
    gl.drawElements(gl.TRIANGLES,n*6,gl.UNSIGNED_INT,0);
  }
}
function drawSky(env,view,fov,aspect){
  const u=progSky.u,th=Math.tan(fov/2);
  gl.useProgram(progSky.p);
  gl.uniform3f(u.uR,view[0],view[4],view[8]);gl.uniform3f(u.uU,view[1],view[5],view[9]);gl.uniform3f(u.uF,-view[2],-view[6],-view[10]);
  gl.uniform2f(u.uTan,th*aspect,th);
  gl.uniform3fv(u.uZen,env.zen);gl.uniform3fv(u.uHor,env.hor);gl.uniform3fv(u.uSunP,env.sun);gl.uniform3fv(u.uSunC,env.sunC);
  gl.uniform3f(u.uCam,eyeX,eyeY,eyeZ);
  gl.uniform1f(u.uTime,time);gl.uniform1f(u.uNight,env.night);gl.uniform1f(u.uCloud,env.cloud);
  drawFullscreen();
}
/* Alle beweglichen Dinge in die Quader-Batches schreiben */
function buildScene(){
  batOpaque.n=batGlow.n=batShadow.n=batVM.n=batVMGlow.n=0;
  const far=SET.dist+12;
  for(const e of enemies){
    if(e.dead)continue;
    const d=camDist(e.x,e.y,e.z);
    if(d>far)continue;
    if(sphereVisible(e.x,e.y+e.hh*.5,e.z,enemyRadius(e)))drawEnemy(e,d);
    if(d<50)blobShadow(e.x,e.y,e.z,e.hw*1.4);
  }
  for(const o of NET.players.values()){
    const inside=!isVs()&&Math.abs(o.y+1-eyeY)<1.3&&(o.x-eyeX)**2+(o.z-eyeZ)**2<.36;
    if(!inside&&sphereVisible(o.x,o.y+1,o.z,2.4))drawRemotePlayer(o);
    blobShadow(o.x,o.y,o.z,.45);
  }
  for(const l of loot){
    // Seltene Beute hat eine hohe Lichtsäule, die über Mauern hinausragen kann.
    if(camDist(l.x,l.y,l.z)<80&&sphereVisible(l.x,l.y+2.8,l.z,4))drawLootItem(l);
  }
  for(const p of projs)if(p.kind==='supply'||sphereVisible(p.x,p.y,p.z,1.4))drawProjectile(p);
  for(const t of turrets.values())if(camDist(t.x,t.y,t.z)<far&&sphereVisible(t.x,t.y+.5,t.z,1.7))drawTurret(t);
  fire('draw',far);                                                  /* Module zeichnen eigene Modelle in dieselben Stapel */
  drawThrowArc();
  drawFx();
  drawBuildGhost();
  const g=P.grapple;
  if(g.on){
    const hx=eyeX+rightV[0]*.25-upV[0]*.25+viewDir[0]*.4,hy=eyeY-upV[1]*.25+viewDir[1]*.4,hz=eyeZ+rightV[2]*.25-upV[2]*.25+viewDir[2]*.4;
    segBox(batOpaque,hx,hy,hz,g.x,g.y,g.z,.035,[.12,.12,.14],0);
    boxAA(batGlow,g.x,g.y,g.z,.18,.18,.18,[.3,.8,1],1);
  }
  drawViewModel();
}
function render(alpha){
  computeViewBasis(alpha===undefined?1:alpha);
  collectLights();
  const w=canvas.width,h=canvas.height,usePost=SET.bloom&&post.ok,env=computeEnv();
  const fov=fovCur*Math.PI/180,aspect=w/h;
  const view=m4_mul(m4_rotZ(-camRoll),m4_mul(m4_rotX(-(pitch+kick)),m4_mul(m4_rotY(-(yaw+kickYaw)),m4_translate(-eyeX,-eyeY,-eyeZ))));
  const mvp=m4_mul(m4_perspective(fov,aspect,.06,460),view);
  lastMVP=mvp;
  gl.bindFramebuffer(gl.FRAMEBUFFER,usePost?post.fbScene:null);
  gl.viewport(0,0,w,h);
  gl.depthMask(true);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);
  gl.clearColor(env.fog[0],env.fog[1],env.fog[2],0);
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);
  /* Welt zuerst (Front-to-Back + Frustum-Culling -> Early-Z spart massiv Overdraw) */
  collectVisChunks(mvp);
  setCommon(progWorld,env,mvp);
  gl.uniform1f(progWorld.u.uTime,time);gl.uniform1f(progWorld.u.uLamp,tileIndex('lamp'));
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D_ARRAY,texArray);gl.uniform1i(progWorld.u.uTex,0);
  gl.enable(gl.CULL_FACE);drawChunks(false);gl.disable(gl.CULL_FACE);
  /* Figuren und Effekte (opak) */
  buildScene();
  const um=progEnt.u.uMode;
  setCommon(progEnt,env,mvp);
  gl.uniform1f(um,0);drawBatch(batOpaque);
  /* Himmel erst NACH Welt & opaken Figuren auf z=1.0 -> Early-Z überspringt 70-85 % aller Pixel */
  if(!env.water){gl.depthMask(false);drawSky(env,view,fov,aspect);gl.depthMask(true);}
  gl.enable(gl.BLEND);gl.depthMask(false);
  gl.blendFuncSeparate(gl.DST_COLOR,gl.ZERO,gl.ZERO,gl.ONE);
  gl.useProgram(progEnt.p);gl.uniform1f(um,2);drawBatch(batShadow);
  gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ZERO,gl.ONE);
  gl.useProgram(progWorld.p);drawChunks(true);
  gl.useProgram(progEnt.p);
  gl.blendFunc(gl.ONE,gl.ONE);
  gl.uniform1f(um,1);drawBatch(batGlow);
  gl.disable(gl.BLEND);gl.depthMask(true);
  /* Waffe in der Hand: eigener Tiefenpuffer und festes Sichtfeld */
  if(batVM.n){
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(progEnt.u.uMVP,false,m4_mul(m4_perspective(62*Math.PI/180,aspect,.02,12),view));
    gl.uniform1f(um,0);drawBatch(batVM);
    if(batVMGlow.n){gl.enable(gl.BLEND);gl.uniform1f(um,1);drawBatch(batVMGlow);gl.disable(gl.BLEND);}
  }
  gl.bindVertexArray(null);
  if(usePost)postProcess(env,w,h);
}
function postProcess(env,w,h){
  const qw=Math.max(2,w>>2),qh=Math.max(2,h>>2);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER,post.fbScene);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,post.fbResolve);
  gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT,gl.NEAREST);
  gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);
  gl.activeTexture(gl.TEXTURE0);
  /* helle Bereiche herausziehen */
  gl.bindFramebuffer(gl.FRAMEBUFFER,post.fbA);gl.viewport(0,0,qw,qh);
  gl.useProgram(progBright.p);gl.bindTexture(gl.TEXTURE_2D,post.texScene);
  gl.uniform1i(progBright.u.uT,0);gl.uniform2f(progBright.u.uPx,1/w,1/h);
  drawFullscreen();
  /* zweimal weichzeichnen (horizontal, vertikal) */
  gl.useProgram(progBlur.p);gl.uniform1i(progBlur.u.uT,0);
  gl.bindFramebuffer(gl.FRAMEBUFFER,post.fbB);gl.bindTexture(gl.TEXTURE_2D,post.texA);gl.uniform2f(progBlur.u.uDir,1/qw,0);drawFullscreen();
  gl.bindFramebuffer(gl.FRAMEBUFFER,post.fbA);gl.bindTexture(gl.TEXTURE_2D,post.texB);gl.uniform2f(progBlur.u.uDir,0,1/qh);drawFullscreen();
  /* zusammensetzen */
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,w,h);
  const u=progComp.u;
  gl.useProgram(progComp.p);
  gl.bindTexture(gl.TEXTURE_2D,post.texScene);gl.uniform1i(u.uS,0);
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,post.texA);gl.uniform1i(u.uB,1);
  gl.uniform1f(u.uBloom,1.15);gl.uniform1f(u.uDmg,0);gl.uniform1f(u.uWaterT,env.water?1:0);
  gl.uniform1f(u.uTime,time);gl.uniform1f(u.uLow,P.hp<30&&state!=='menu'?(30-P.hp)/30:0);
  drawFullscreen();
  gl.activeTexture(gl.TEXTURE0);
  gl.enable(gl.DEPTH_TEST);
}
