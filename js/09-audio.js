'use strict';
/* Effekte und Musik teilen sich nur den Ausgangsbegrenzer. Stimmen zählen auch
   während geplanter Verzögerungen, damit Salven keine unbeschränkte Queue bilden. */
let AC=null,master=null,musGain=null,noiseBuf=null,lastGroan=0;
let sfxOut=null,reverbSend=null,reverbOn=false,soundBus=null,sfxDelay=0,spatial=false;
const jtr=(r=.04)=>1+(Math.random()*2-1)*r;
function initAudio(){
  if(AC&&AC.state!=='closed'){
    if(AC.state==='suspended'||AC.state==='interrupted')AC.resume()?.catch(()=>{});
    return;
  }
  try{
    AC=new (window.AudioContext||window.webkitAudioContext)();
    audioGraph();
  }catch(e){AC?.close?.();AC=null;master=musGain=soundBus=null;}
}
function audioGraph(){
  const small=isTouchDevice()||isTouchActive();
  let out=AC.destination;
  if(AC.createDynamicsCompressor){
    const c=AC.createDynamicsCompressor();
    c.threshold.value=-6;c.knee.value=6;c.ratio.value=14;
    c.attack.value=.002;c.release.value=.16;c.connect(out);out=c;
  }
  master=AC.createGain();master.connect(out);
  musGain=AC.createGain();musGain.connect(out);
  noiseBuf=null;reverbOn=false;reverbSend=null;sfxOut=null;
  const low=AC.createBiquadFilter();
  low.type='lowpass';low.frequency.value=AC.sampleRate*.48;low.Q.value=-3;low.connect(master);
  soundBus={ac:AC,low,wet:null,water:false,check:0,live:0,max:small?32:56};
  /* Zwei unterschiedlich lange, dunkle Reflexionen für alle Quellen zusammen.
     Verdeckte Quellen speisen sie auch im Freien, vor dem Richtungspanorama. */
  if(AC.createDelay){
    const wet=soundBus.wet=AC.createGain();
    wet.channelCount=1;wet.channelCountMode='explicit';
    reverbSend=AC.createGain();reverbSend.gain.value=0;reverbSend.connect(wet);
    for(const side of [-1,1]){
      const dl=AC.createDelay(.15),lp=AC.createBiquadFilter(),fb=AC.createGain(),level=AC.createGain();
      dl.delayTime.value=side<0?.043:.079;lp.frequency.value=side<0?1720:1250;
      fb.gain.value=side<0?.29:.36;level.gain.value=side<0?.54:.42;
      wet.connect(dl);dl.connect(lp);lp.connect(fb);fb.connect(dl);lp.connect(level);
      if(AC.createStereoPanner){
        const pan=AC.createStereoPanner();pan.pan.value=.66*side;level.connect(pan);pan.connect(low);
      }else level.connect(low);
    }
  }
  master.gain.value=SET.vol*.42;musGain.gain.value=SET.mus*.42;
}
function applyVolume(){
  if(master)master.gain.setTargetAtTime(SET.vol*.42,AC.currentTime,.015);
  if(musGain)musGain.gain.setTargetAtTime(SET.mus*.42,AC.currentTime,.02);
}
function resetAudioEnv(){
  if(!AC||AC!==soundBus?.ac)return;
  reverbOn=false;soundBus.water=false;soundBus.check=0;
  reverbSend?.gain.setTargetAtTime(0,AC.currentTime,.04);
  soundBus.low.frequency.setTargetAtTime(AC.sampleRate*.48,AC.currentTime,.04);
}
on('reset',resetAudioEnv);
function updateAudioEnv(){
  if(!AC||AC!==soundBus?.ac||AC.state!=='running'||state!=='playing'||NET.headless||AC.currentTime<soundBus.check)return;
  const t=AC.currentTime,water=!!P.headWater;
  soundBus.check=t+.10;
  const cave=!water&&(!!inVault(P.x,P.y+P.eye,P.z)||(P.y<16&&groundFeet(P.x,P.z)>P.y+4));
  if(cave!==reverbOn){
    reverbOn=cave;
    reverbSend?.gain.setTargetAtTime(cave?.38:0,t,.12);
  }
  if(water!==soundBus.water){
    soundBus.water=water;
    soundBus.low.frequency.setTargetAtTime(water?680:AC.sampleRate*.48,t,.045);
    sfx(water?'submerge':'surface');
  }
  updateSoundscape(t);
}
function canSound(){
  return AC&&!NET.headless&&SET.vol>0&&(!AC.state||AC.state==='running')&&document.visibilityState!=='hidden';
}
function canVoice(vol){
  const b=soundBus;
  return vol>.002&&canSound()&&(!b||b.ac!==AC||b.live<b.max-(spatial?8:0));
}
/* Kurze Anstiegsflanke verhindert Sprünge, auch bei Rauschen und Rechteck. */
function startSfx(src,filter,t,dur,vol,atk){
  const b=soundBus?.ac===AC?soundBus:null,g=AC.createGain();
  g.gain.setValueAtTime(0,t);
  g.gain.linearRampToValueAtTime(vol,t+Math.min(dur*.25,atk));
  g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  if(filter)src.connect(filter);
  (filter||src).connect(g);g.connect(sfxOut||b?.low||master);
  if(!sfxOut&&b&&reverbOn&&reverbSend)g.connect(reverbSend);
  if(b)b.live++;
  src.onended=()=>{if(b)b.live--;src.disconnect();filter?.disconnect();g.disconnect();};
  if(filter)src.start(t,Math.random()*.4);else src.start(t);
  src.stop(t+dur+.006);
}
function tone(type,f0,f1,dur,vol,delay=0,atk=.002){
  if(!canVoice(vol))return;
  const t=AC.currentTime+sfxDelay+delay,o=AC.createOscillator();
  o.type=type;o.frequency.setValueAtTime(Math.max(1,f0),t);
  if(f1&&f1!==f0)o.frequency.exponentialRampToValueAtTime(Math.max(1,f1),t+dur);
  startSfx(o,null,t,dur,vol,atk);
}
function noise(dur,vol,f0,f1,delay=0,filterType='lowpass',atk=.002){
  if(!canVoice(vol))return;
  const t=AC.currentTime+sfxDelay+delay;
  if(!noiseBuf){
    const len=(AC.sampleRate*1.4)|0;
    noiseBuf=AC.createBuffer(1,len,AC.sampleRate);
    const d=noiseBuf.getChannelData(0);
    for(let i=0;i<len;i++)d[i]=Math.random()*2-1;
  }
  const s=AC.createBufferSource(),f=AC.createBiquadFilter();
  s.buffer=noiseBuf;s.loop=true;f.type=filterType;
  f.frequency.setValueAtTime(Math.max(40,f0),t);
  if(f1)f.frequency.exponentialRampToValueAtTime(Math.max(40,f1),t+dur);
  startSfx(s,f,t,dur,vol,atk);
}
/* v = Lautstärkefaktor (für Distanz) · Mehrschichtige Waffen-Sounds mit Sub-Punch & Pitch-Variation */
const SFX={
  pistol:v=>{const j=jtr(.04);tone('sine',150*j,46,.07,.24*v);tone('triangle',980*j,150,.071,.19*v);noise(.12,.43*v,4100,420);tone('sine',711*j,678,.09,.065*v,.053);},
  rifle:v=>{const j=jtr(.05);tone('sine',135*j,42,.065,.26*v);tone('sawtooth',474*j,85,.088,.15*v);noise(.134,.49*v,2800,320);noise(.025,.22*v,5500,2200,0,'highpass');},
  shotgun:v=>{const j=jtr(.04);tone('sine',110*j,30,.20,.44*v);tone('sawtooth',220*j,48,.16,.24*v);noise(.28,.66*v,2200,150);noise(.05,.25*v,4000,1500,.02,'bandpass');},
  sniper:v=>{const j=jtr(.03);tone('sine',130*j,28,.24,.45*v);tone('square',920*j,65,.20,.22*v);noise(.42,.65*v,3600,140);tone('triangle',2400*j,700,.09,.12*v,.02);},
  rocket:v=>{noise(.52,.52*v,600,2800);tone('sawtooth',120,46,.32,.26*v);tone('sine',95,36,.28,.30*v);},
  plasma:v=>{const j=jtr(.04);tone('sawtooth',1350*j,360,.09,.13*v);tone('sine',720*j,1620,.065,.10*v);tone('sine',2010*j,510,.19,.063*v,.035);noise(.06,.14*v,4200,900);},
  zap:v=>{const j=jtr(.06);tone('square',1500*j,220,.1,.13*v);noise(.07,.16*v,6000,1800,0,'highpass');},
  swing:v=>{noise(.12,.16*v,700,2400);},
  thud:v=>{tone('triangle',170,56,.1,.32*v);tone('sine',100,40,.09,.22*v);},
  hit:v=>{const j=jtr(.05);tone('triangle',240*j,95,.065,.28*v);noise(.04,.16*v,3200,1200);},
  head:v=>{const j=jtr(.03);tone('sine',1560*j,1180,.085,.24*v);tone('triangle',2400*j,1800,.06,.16*v);tone('triangle',220,85,.075,.24*v);},
  kill:v=>{tone('sawtooth',160,42,.32,.20*v);noise(.2,.15*v,900,200);},
  killConfirm:v=>{tone('sine',988,1318,.075,.16*v);tone('triangle',1480,1976,.11,.13*v,.045);},
  streak:v=>{tone('triangle',523,523,.09,.16*v);tone('triangle',659,659,.09,.16*v,.07);tone('triangle',784,1046,.18,.18*v,.14);},
  hurt:v=>{tone('square',135,54,.18,.32*v);tone('sine',95,40,.16,.24*v);noise(.12,.26*v,900,200);},
  pickup:v=>{tone('triangle',587,880,.083,.14*v);tone('sine',1319,1319,.18,.098*v,.052);},
  rare:v=>{tone('sine',523,523,.12,.2*v);tone('sine',659,659,.12,.2*v,.1);tone('sine',784,1568,.22,.22*v,.2);},
  reload:v=>{
    /* 3-stufiges mechanisches Nachladen: Auswurf -> Einsetzen -> Durchladen */
    noise(.045,.26*v,3400,1500);tone('triangle',620,340,.04,.12*v);
    noise(.055,.30*v,2200,900,.42);tone('square',900,1280,.035,.10*v,.43);
    noise(.04,.24*v,4500,1800,.72);tone('square',1400,820,.045,.11*v,.73);
  },
  empty:v=>{tone('square',920,680,.03,.12*v);},
  jump:v=>{noise(.08,.10*v,500,1400);},
  djump:v=>{tone('sine',320,720,.12,.14*v);noise(.1,.12*v,900,2200);},
  land:v=>{tone('triangle',110,48,.11,.28*v);tone('sine',80,34,.10,.22*v);noise(.08,.15*v,600,200);},
  dash:v=>{noise(.2,.32*v,2600,300);tone('sine',420,150,.16,.12*v);},
  slide:v=>{noise(.5,.2*v,1500,400);},
  grapple:v=>{tone('square',300,1200,.08,.12*v);noise(.1,.16*v,3000,1000);},
  pad:v=>{tone('sine',240,1100,.24,.22*v);},
  place:v=>{tone('triangle',193,105,.088,.21*v);tone('sine',294,293,.13,.067*v,.029);},
  breakB:v=>{noise(.12,.3*v,1400,300);tone('triangle',140,70,.08,.16*v);},
  glass:v=>{
    noise(.21,.23*v,6500,1700);
    for(const [h,t] of [[2580,0],[1630,.042],[3060,.091],[2110,.168]])tone('sine',h*jtr(),h,.19,.074*v/(1+7*t),t);
  },
  crate:v=>{tone('triangle',200,300,.08,.2*v);noise(.14,.22*v,1200,500);tone('sine',660,990,.16,.14*v,.08);},
  explode:v=>{
    noise(.09,.42*v,3900,510);tone('sine',126,31,.56,.59*v);
    noise(.92,.78*v,1280,69,.012);noise(.82,.29*v,480,80,.14,'bandpass',.061);
  },
  splat:v=>{noise(.14,.25*v,1500,300);tone('sine',300,120,.1,.1*v);},
  spit:v=>{tone('sawtooth',380,160,.14,.12*v);},
  bolt:v=>{tone('square',1100,500,.1,.08*v);},
  horn:v=>{tone('square',196,196,.28,.14*v);tone('square',294,294,.36,.14*v,.3);},
  boss:v=>{tone('sawtooth',70,38,1.2,.4*v);tone('sawtooth',74,40,1.2,.3*v);noise(1,.3*v,300,80);},
  clear:v=>{tone('sine',523,523,.14,.16*v);tone('sine',659,659,.14,.16*v,.14);tone('sine',784,784,.3,.18*v,.28);},
  combo:v=>{tone('sine',880,1320,.08,.1*v);},
  fuse:v=>{tone('square',1400,1400,.05,.12*v);},
  ui:v=>{tone('sine',880,885,.075,.09*v);tone('triangle',1760,1320,.034,.035*v,.012);},
  death:v=>{tone('sawtooth',220,40,.9,.3*v);},
  groan:v=>{
    if(!AC||AC.currentTime-lastGroan<.4)return;
    lastGroan=AC.currentTime;
    tone('sawtooth',62+Math.random()*40,48,.5,.07*v);tone('sawtooth',70+Math.random()*40,55,.5,.05*v);
  },
  throw:v=>{noise(.16,.18*v,900,2600);},
  molotov:v=>{noise(.16,.3*v,6000,2500);tone('sine',2200,1300,.08,.08*v);noise(.5,.4*v,700,120,.1);tone('sine',110,40,.45,.4*v,.1);},
  fire:v=>{noise(.3,.1*v,1800,500);tone('sawtooth',90,60,.28,.04*v);},
  frost:v=>{noise(.2,.2*v,7000,3000);tone('sine',3000,1800,.3,.1*v);tone('sine',4200,2400,.22,.06*v,.03);},
  sizzle:v=>{noise(.25,.14*v,5000,2000);},
  levelup:v=>{tone('triangle',392,392,.16,.18*v);tone('triangle',523,523,.16,.18*v,.14);tone('triangle',659,659,.16,.18*v,.28);tone('triangle',784,1046,.34,.2*v,.42);},
  perk:v=>{tone('sine',660,660,.1,.16*v);tone('sine',990,1100,.2,.18*v,.09);},
  upgrade:v=>{tone('square',900,300,.08,.12*v);noise(.1,.25*v,5000,1500);tone('sine',500,1000,.28,.16*v,.1);},
  buy:v=>{tone('square',1568,1568,.07,.1*v);tone('sine',2093,2093,.35,.16*v,.07);noise(.04,.12*v,6000,3000);},
  deny:v=>{tone('square',150,90,.18,.16*v);tone('square',110,70,.12,.12*v,.1);},
  shard:v=>{tone('sine',2600+Math.random()*600,3200,.06,.05*v);},
  med:v=>{tone('sine',440,880,.3,.16*v);tone('triangle',660,1320,.3,.08*v,.06);},
  cell:v=>{tone('sawtooth',300,1500,.25,.1*v);tone('square',1800,1800,.02,.1*v,.26);},
  shrine:v=>{tone('sine',220,220,1.2,.14*v);tone('sine',277.7,277.7,1.2,.12*v);tone('sine',331.5,331.5,1.2,.1*v);},
  buff:v=>{tone('sawtooth',180,900,.4,.14*v);tone('sine',360,1800,.4,.1*v);},
  turret:v=>{tone('square',500,100,.04,.07*v);noise(.05,.12*v,2200,500);},
  ping:v=>{tone('sine',3200,1800,.15,.1*v);tone('triangle',5000,3000,.05,.04*v);},
  /* Der Scan steigt von D über A zum nächsten D. Jeder Ton hat ein leises Echo. */
  echoFirst:v=>echoBell(587,.095*v),
  echoSecond:v=>echoBell(880,.115*v),
  echoFound:v=>echoBell(1175,.16*v),
  echoRoute:v=>{echoBell(1175,.15*v);echoBell(1480,.12*v,.16);echoBell(1760,.13*v,.32);echoBell(2349,.09*v,.48);},
  blink:v=>{tone('sine',1800,200,.12,.16*v);noise(.1,.1*v,4000,800);},
  heal:v=>{tone('sine',200,330,.6,.12*v);tone('sine',203,336,.6,.1*v);tone('triangle',100,165,.6,.08*v);},
  ads:v=>{tone('square',1500,1100,.02,.03*v);},
  screech:v=>{tone('sawtooth',1500,2800,.8,.14*v);tone('square',2100,3300,.8,.08*v);noise(.7,.12*v,6000,3000);},
  countdown:v=>{tone('sine',660,660,.09,.16*v);},
  countdownGo:v=>{tone('triangle',880,1320,.22,.22*v);}
};
function echoBell(hz,gain,delay=0){
  tone('sine',hz,hz,.52,gain,delay);
  tone('triangle',hz*2,hz*2,.17,gain*.24,delay);
  tone('sine',hz,hz,.35,gain*.28,delay+.19);
}
function sfx(name,v=1){if(AC&&!NET.headless&&SET.vol>0&&has(SFX,name)&&Number.isFinite(v)&&v>0)SFX[name](v);}
/* Länge der durchquerten Materialien per Voxel-DDA. Die Quellzelle selbst
   (Tür, Kiste, Gerät) zählt nicht. Bei d < 70 höchstens 124 Zellwechsel. */
function soundBarrier(x,y,z,d){
  let a=Math.floor(eyeX),b=Math.floor(eyeY),c=Math.floor(eyeZ);
  const dx=x-eyeX,dy=y-eyeY,dz=z-eyeZ,sx=Math.sign(dx),sy=Math.sign(dy),sz=Math.sign(dz);
  const ix=Math.abs(1/dx),iy=Math.abs(1/dy),iz=Math.abs(1/dz);
  let tx=sx?(sx>0?a+1-eyeX:eyeX-a)*ix:Infinity;
  let ty=sy?(sy>0?b+1-eyeY:eyeY-b)*iy:Infinity;
  let tz=sz?(sz>0?c+1-eyeZ:eyeZ-c)*iz:Infinity;
  const ex=Math.floor(x),ey=Math.floor(y),ez=Math.floor(z);
  let loss=0;
  for(let i=0;i<124;i++){
    const enter=Math.min(tx,ty,tz);
    if(enter>=1)break;
    if(tx===enter){a+=sx;tx+=ix;}
    if(ty===enter){b+=sy;ty+=iy;}
    if(tz===enter){c+=sz;tz+=iz;}
    if(a===ex&&b===ey&&c===ez)break;
    const id=getB(a,b,c);
    if(!id)continue;
    let density=1;
    if(id===B.WATER)density=.09;
    else if(id===B.GLASS)density=.32;
    else if(id===B.LEAF||id===B.PINE||id===B.AUTUMN||id===B.SWLEAF)density=.12;
    else if(id===B.METAL||id===B.ARMOUR||id===B.SDOOR||id===B.SDOOR_HI)density=1.35;
    else if(id===B.DOOR||id===B.DOOR_HI)density=.55;
    else if(BLOCKS[id]?.soft)density=.55;
    loss+=density*(Math.min(tx,ty,tz,1)-enter)*d;
    if(loss>=4)return 4;
  }
  return loss;
}
function sfxAt(name,x,y,z,gain=1){
  if(!canSound()||!has(SFX,name)||!Number.isFinite(x+y+z+gain)||gain<=0)return;
  const dx=x-eyeX,dy=y-eyeY,dz=z-eyeZ,d=Math.hypot(dx,dy,dz);
  if(!(d<70))return;
  const b=soundBus?.ac===AC?soundBus:null;
  if(b&&b.live>=b.max-8)return;
  if(d<.5){sfx(name,gain);return;}
  const dist=Math.max(0,d-1),v=gain*(1-dist/69)/(1+.034*dist);
  if(v<.012)return;
  const wall=worldReady?soundBarrier(x,y,z,d):0;
  const back=clamp(-(dx*viewDir[0]+dy*viewDir[1]+dz*viewDir[2])/d,0,1)||0;
  const blur=wall/(wall+.55);
  const pan=clamp((dx*rightV[0]+dz*rightV[2])/Math.max(d,1.5),-.94,.94)*(1-.64*blur);
  const lp=AC.createBiquadFilter();
  lp.type='lowpass';lp.Q.value=-4;
  lp.frequency.value=Math.min(AC.sampleRate*.48,360+18500/(1+.052*dist+3.8*back+12*wall));
  let direct=lp;
  if(AC.createStereoPanner&&Number.isFinite(pan)){
    direct=AC.createStereoPanner();direct.pan.value=pan;lp.connect(direct);
  }
  direct.connect(b?.low||master);
  if(b&&reverbOn&&reverbSend)direct.connect(reverbSend);
  if(wall&&b?.wet){
    const send=AC.createGain();send.gain.value=.8*blur;lp.connect(send);send.connect(b.wet);
  }
  const prev=sfxOut,delay=sfxDelay,pos=spatial;
  try{
    sfxOut=lp;sfxDelay=Math.min(.14,dist/343);spatial=true;
    SFX[name](v*(1-.14*back)/(1+.72*wall));
  }finally{sfxOut=prev;sfxDelay=delay;spatial=pos;}
}

/* Kurze, je Art wiedererkennbare Rufe. Der Host sendet Ort und Art, jeder Gast mischt in Stereo. */
const CREATURE_VOICE={
  walker:v=>{noise(.54,.31*v,380,115);tone('triangle',140,52,.55,.19*v);},
  runner:v=>{for(const t of [0,.105]){noise(.12,.25*v,1600,320,t);tone('sawtooth',335,104,.14,.064*v,t);}},
  crawler:v=>{for(const t of [0,.048,.112,.24]){tone('triangle',1720,430,.042,.14*v,t);noise(.05,.28*v,5600,2200,t);}noise(.3,.17*v,4600,1200,.28);},
  bomber:v=>{noise(.46,.26*v,1200,4800);tone('sine',185,740,.38,.12*v);},
  brute:v=>{for(const t of [0,.36]){tone('sine',90,36,.46,.38*v,t);noise(.26,.3*v,220,65,t);}},
  spitter:v=>{for(const t of [0,.13,.19])tone('sine',245,610,.09,.15*v,t);noise(.24,.22*v,2300,650,.26);},
  drone:v=>{tone('sawtooth',94,151,.54,.06*v);tone('sine',950,635,.26,.065*v,.25);},
  shield:v=>{for(const t of [0,.22]){noise(.08,.26*v,3500,850,t);tone('sine',610,590,.22,.13*v,t);tone('sine',898,860,.14,.08*v,t);}},
  phantom:v=>{tone('sine',656,216,.88,.14*v);tone('sine',673,218,.92,.09*v,.08);noise(.52,.12*v,3300,900);},
  shaman:v=>{for(const [t,h] of [[0,315],[.18,472],[.42,395]])tone('triangle',h,h*.96,.35,.17*v,t);},
  queen:v=>{CREATURE_VOICE.crawler(v);tone('sawtooth',540,98,.7,.085*v,.3);noise(.5,.3*v,2900,470,.24);},
  warden:v=>{tone('triangle',980,174,.61,.22*v);tone('triangle',730,138,.6,.12*v,.16);},
  boss:v=>{noise(.58,.38*v,440,80);tone('sawtooth',99,36,.8,.18*v);tone('triangle',52,29,.9,.36*v);},
  nest:v=>{for(const t of [0,.16])tone('sine',118,58,.21,.23*v,t);}
};
for(const [id,voice] of Object.entries(CREATURE_VOICE))SFX['call_'+id]=voice;
const lastVoice=new Map();
FX.voice=d=>{
  if(!has(CREATURE_VOICE,d.ty)||camDist(d.x,d.y,d.z)>48)return;
  if(time-(lastVoice.get(d.ty)??-10)<.6)return;
  lastVoice.set(d.ty,time);
  sfxAt('call_'+d.ty,d.x,d.y,d.z,d.alert?1.4:.85);
};
function enemyCall(e,alert){
  if(frameTargets.some(t=>!t.dead&&!t.core&&Math.hypot(t.x-e.x,t.y-e.y,t.z-e.z)<48))
    emitEv('fx',{k:'voice',ty:e.type,x:r2(e.x),y:r2(e.y+e.hh*.6),z:r2(e.z),alert:!!alert});
  e.groanT=rr(6,12);
}
function enemyCalls(e,dt){if((e.groanT-=dt)<=0)enemyCall(e,false);}
