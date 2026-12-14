'use strict';
/* ---------------- Effekte: Partikel, Leuchtspuren, dynamische Lichter ---------------- */
const MAX_PARTICLES=900;
const camDist=(x,y,z)=>Math.hypot(x-eyeX,y-eyeY,z-eyeZ);

function addParticle(x,y,z,vx,vy,vz,life,size,col,o){
  if(NET.headless)return;
  const cap=(typeof isTouchActive==='function'&&isTouchActive())?380:MAX_PARTICLES;
  if(particles.length>=cap)return;
  particles.push({x,y,z,vx,vy,vz,life,max:life,size,r:col[0],g:col[1],b:col[2],
    grav:o&&o.grav!==undefined?o.grav:16,em:(o&&o.em)||0,hit:!!(o&&o.hit),grow:(o&&o.grow)||0});
}
/* Partikelwolke; nrm = bevorzugte Richtung (z. B. Flächennormale) */
function burst(x,y,z,col,n,speed,nrm,o){
  if(NET.headless||camDist(x,y,z)>90)return;
  for(let i=0;i<n;i++){
    let vx=Math.random()*2-1,vy=Math.random()*2-1,vz=Math.random()*2-1;
    const l=Math.hypot(vx,vy,vz)||1;vx/=l;vy/=l;vz/=l;
    if(nrm){vx=vx*.6+nrm[0];vy=vy*.6+nrm[1]+.4;vz=vz*.6+nrm[2];}else vy+=.5;
    const s=speed*(.4+Math.random()*.8);
    addParticle(x,y,z,vx*s,vy*s,vz*s,.35+Math.random()*.45,.05+Math.random()*.08,col,o);
  }
}
function smokePuff(x,y,z,n,size,col){
  if(NET.headless||camDist(x,y,z)>90)return;
  for(let i=0;i<n;i++){
    const g=.25+Math.random()*.2,c=col||[g,g,g];
    addParticle(x+rr(-.4,.4)*size,y+rr(-.2,.4)*size,z+rr(-.4,.4)*size,rr(-.8,.8),rr(.6,2.2),rr(-.8,.8),
      .8+Math.random()*.9,.25*size+Math.random()*.2,c,{grav:-1,grow:.5});
  }
}
function gibs(x,y,z,cols,n,power){
  if(NET.headless||camDist(x,y,z)>80)return;
  for(let i=0;i<n;i++){
    addParticle(x+rr(-.25,.25),y+rr(-.5,.5),z+rr(-.25,.25),rr(-1,1)*power,rr(.5,1.6)*power,rr(-1,1)*power,
      .9+Math.random()*.8,.12+Math.random()*.14,pickRandom(cols),{hit:true,grav:22});
  }
}
function addLight(x,y,z,col,rad,dur){if(NET.headless)return;lights.push({x,y,z,r:col[0],g:col[1],b:col[2],rad,t:dur,max:dur});}
function addTracer(x1,y1,z1,x2,y2,z2,col,w,dur){if(NET.headless)return;tracers.push({x1,y1,z1,x2,y2,z2,col,w,t:dur,max:dur});}
function addShake(a,max){shake=Math.min(max||.25,shake+a);}

function explosionFx(x,y,z,r,kind){
  const d=camDist(x,y,z);
  if(kind==='acid'){
    burst(x,y,z,COL.acid,14,4,null,{em:1});addLight(x,y,z,[.5,1,.2],r*2.5,.25);sfxAt('splat',x,y,z);return;
  }
  if(kind==='bolt'){burst(x,y,z,COL.red,10,4,null,{em:1});addLight(x,y,z,[1,.25,.3],r*3,.2);sfxAt('splat',x,y,z);return;}
  if(kind==='plasma'){burst(x,y,z,COL.plasma,12,5,null,{em:1});addLight(x,y,z,[.3,.9,1],r*3,.22);sfxAt('zap',x,y,z);return;}
  if(kind==='supply'){smokePuff(x,y,z,10,1.4,[.7,.62,.45]);sfxAt('land',x,y,z);return;}
  if(kind==='frost'){
    burst(x,y,z,[.7,.92,1],Math.round(r*8),r*2.6,null,{em:1,grav:5});burst(x,y,z,[.9,.97,1],Math.round(r*5),r*1.6,null,{grav:9});
    addLight(x,y,z,[.4,.8,1],r*4,.5);sfxAt('frost',x,y,z,1.4);addShake(clamp((r*4-d)*.008,0,.1),.2);return;
  }
  if(kind==='molotov'){burst(x,y,z,[1,.6,.15],16,5,null,{em:1,grav:8});burst(x,y,z,[.5,.8,.6],8,3);sfxAt('molotov',x,y,z,1.3);return;}
  if(kind==='ember'){burst(x,y,z,[1,.5,.1],12,4,null,{em:1,grav:6});addLight(x,y,z,[1,.5,.15],r*3,.25);sfxAt('molotov',x,y,z,.8);return;}
  addLight(x,y,z,[1,.62,.25],r*4.5,.45);
  if(d<110){
    burst(x,y,z,[1,.75,.25],Math.round(r*7),r*3.2,null,{em:1,grav:6});
    burst(x,y,z,[1,.4,.1],Math.round(r*5),r*2,null,{em:1,grav:3});
    smokePuff(x,y+.5,z,Math.round(r*3.5),r*.5);
  }
  addShake(clamp((r*5-d)*.012,0,.22),.3);
  sfxAt('explode',x,y,z,1.6);
}
function updateFx(dt){
  for(const p of particles){
    p.vy-=p.grav*dt;
    const nx=p.x+p.vx*dt,ny=p.y+p.vy*dt,nz=p.z+p.vz*dt;
    if(p.hit&&solid(Math.floor(nx),Math.floor(ny),Math.floor(nz))){p.vy=Math.abs(p.vy)*.35;p.vx*=.5;p.vz*=.5;if(p.vy<1){p.vy=0;p.grav=0;p.vx=0;p.vz=0;}}
    else{p.x=nx;p.y=ny;p.z=nz;}
    if(p.grow)p.size+=p.grow*dt;
    p.life-=dt;
  }
  particles=particles.filter(p=>p.life>0);
  for(const t of tracers)t.t-=dt;
  tracers=tracers.filter(t=>t.t>0);
  for(const l of lights)l.t-=dt;
  lights=lights.filter(l=>l.t>0);
}
/* Wetter, Gewölbe und verzögerte Weltereignisse gehören zur Simulation.
   Die fertige Liste vor dem Aufruf abtrennen, da ein Ereignis weitere planen kann. */
function updateTimers(dt){
  if(!timers.length)return;
  for(const t of timers)t.t-=dt;
  const due=timers.filter(t=>t.t<=0);
  timers=timers.filter(t=>t.t>0);
  for(const t of due)t.fn();
}
function drawFx(){
  for(const p of particles){
    if(!sphereVisible(p.x,p.y,p.z,p.size))continue;
    const k=p.life/p.max,s=p.grow?p.size:p.size*(.4+.6*k);
    if(p.em)boxAA(batGlow,p.x,p.y,p.z,s,s,s,[p.r*k,p.g*k,p.b*k],1);
    else boxAA(batOpaque,p.x,p.y,p.z,s,s,s,[p.r,p.g,p.b],0);
  }
  for(const f of fires){                                             /* Flammenzungen auf dem Boden, flackernd */
    if(camDist(f.x,f.y,f.z)>90)continue;
    const fade=Math.min(1,f.t*1.5,(f.max-f.t)*4+.2);
    for(let i=0;i<f.spots.length;i++){
      const s=f.spots[i],fl=.55+.45*Math.sin(time*(11+i%5)+i*2.1),h=(.35+.55*fl)*fade,w=(.34+.1*Math.sin(time*7+i))*fade;
      boxAA(batGlow,s[0],s[1]+h/2,s[2],w,h,w,[.9*fl*fade,.32*fl*fade,.05*fade],1);
      boxAA(batGlow,s[0],s[1]+h*.3,s[2],w*.5,h*.6,w*.5,[.9*fade,.7*fade,.2*fade],1);
    }
  }
  for(const t of tracers){
    const k=t.t/t.max;
    segBox(batGlow,t.x1,t.y1,t.z1,t.x2,t.y2,t.z2,t.w,[t.col[0]*k,t.col[1]*k,t.col[2]*k],1);
  }
}
/* Die acht wichtigsten Lichtquellen für die Shader auswählen */
const lightPos=new Float32Array(32),lightCol=new Float32Array(24);
let lightCount=0;
function collectLights(){
  const cand=[];
  for(const l of lights){const k=l.t/l.max;cand.push([camDist(l.x,l.y,l.z)-l.rad,l.x,l.y,l.z,l.rad,l.r*k,l.g*k,l.b*k]);}
  for(const p of lamps.values()){
    const d=camDist(p[0],p[1],p[2]);
    if(d<60){
      const c=LIGHT_BLOCKS[p[3]]||LIGHT_BLOCKS[B.LAMP],k=p[3]===B.LAMP?lanternFlicker(p[0],p[2]):1;
      cand.push([d,p[0],p[1],p[2],c[3],c[0]*k,c[1]*k,c[2]*k]);
    }
  }
  for(const f of fires){const k=Math.min(1,f.t)*(.8+.2*Math.sin(time*23+f.x));cand.push([camDist(f.x,f.y,f.z)-f.r*3,f.x,f.y+.8,f.z,f.r*3.4,1*k,.5*k,.14*k]);}
  for(const p of projs){const c=PROJ[p.kind].col;if(p.kind!=='grenade'&&p.kind!=='frost'&&p.kind!=='rock'&&p.kind!=='supply')cand.push([camDist(p.x,p.y,p.z)-6,p.x,p.y,p.z,7,c[0],c[1],c[2]]);}
  cand.sort((a,b)=>a[0]-b[0]);
  lightCount=Math.min(8,cand.length);
  for(let i=0;i<lightCount;i++){
    const c=cand[i];
    lightPos[i*4]=c[1];lightPos[i*4+1]=c[2];lightPos[i*4+2]=c[3];lightPos[i*4+3]=c[4];
    lightCol[i*3]=c[5];lightCol[i*3+1]=c[6];lightCol[i*3+2]=c[7];
  }
}

/* ---------- Biom-Stimmung: Wetterpartikel um die Kamera, Nebelfarbe ---------- */
const amb={fog:[0,0,0],k:0,acc:0};
function updateAmbience(dt){
  const bi=biomeAt(Math.floor(P.x),Math.floor(P.z)),bm=mod('ambience',BIOMES[bi]||BIOMES[0]),kk=Math.min(1,dt*.9);
  P.biome=bi;
  const tf=bm.fog||amb.fog;
  for(let i=0;i<3;i++)amb.fog[i]+=(tf[i]-amb.fog[i])*kk;
  amb.k+=((bm.fog?bm.fogK:0)-amb.k)*kk;
  if(!bm.wx||P.headWater||particles.length>620)return;
  const night=Math.sin(G.dayT*Math.PI*2)<.05;
  if(bm.wx==='firefly'&&!night)return;
  amb.acc+=dt*({snow:46,ember:16,dust:22,spore:12,firefly:7,leaf:9}[bm.wx]||0);
  while(amb.acc>=1){
    amb.acc-=1;
    const x=eyeX+rr(-15,15)+P.vx*.6,z=eyeZ+rr(-15,15)+P.vz*.6,y=eyeY+rr(-3,9);
    if(y<=hTop[clamp(Math.floor(x),0,WX-1)+clamp(Math.floor(z),0,WZ-1)*WX]+1)continue;        /* nicht unter Dächern oder im Boden */
    switch(bm.wx){
      case 'snow':addParticle(x,y,z,rr(-.6,.2),rr(-2.2,-1.2),rr(-.3,.3),3.2,.06,[.95,.97,1],{grav:0});break;
      case 'ember':addParticle(x,eyeY+rr(-4,3),z,rr(-.5,.5),rr(.6,1.8),rr(-.5,.5),2.6,.05,[1,.45,.1],{em:1,grav:-.4});break;
      case 'dust':addParticle(x,eyeY+rr(-2,3),z,rr(2,4.5),rr(-.2,.3),rr(-.5,.5),2.2,.05,[.86,.76,.52],{grav:0});break;
      case 'spore':addParticle(x,eyeY+rr(-3,4),z,rr(-.3,.3),rr(.1,.5),rr(-.3,.3),4,.05,Math.random()<.5?[.4,1,.8]:[.8,.5,1],{em:1,grav:0});break;
      case 'firefly':addParticle(x,eyeY+rr(-2,2),z,rr(-.7,.7),rr(-.2,.4),rr(-.7,.7),3.5,.06,[.85,1,.35],{em:1,grav:0});break;
      case 'leaf':addParticle(x,y,z,rr(-.8,.8),rr(-1.6,-.8),rr(-.8,.8),4,.08,Math.random()<.5?[.9,.5,.12]:[.75,.25,.1],{grav:.3});break;
    }
  }
}
