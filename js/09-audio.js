'use strict';
/* ---------------- Audio (WebAudio, vollständig synthetisch + 3D-Panning + Gewölbe-Hall + Schritte) ---------------- */
let AC=null,master=null,musGain=null,noiseBuf=null,lastGroan=0;
let sfxOut=null,reverbSend=null,reverbOn=false;
const jtr=(r=.04)=>1+(Math.random()*2-1)*r;
function initAudio(){
  if(AC){if(AC.state==='suspended')AC.resume();return;}
  try{
    AC=new (window.AudioContext||window.webkitAudioContext)();
    master=AC.createGain();master.connect(AC.destination);
    musGain=AC.createGain();musGain.connect(AC.destination);        /* Lautstärke der Musik (26-music.js), neben der für Effekte */
    sfxOut=master;
    /* Leichter gemeinsamer Gewölbe-Hall (1 Delay-Loop, kaum CPU-Last; guard für Test-Mocks) */
    if(typeof AC.createDelay==='function'){
      reverbSend=AC.createGain();reverbSend.gain.value=0;
      const dl=AC.createDelay(.25),fb=AC.createGain(),lp=AC.createBiquadFilter();
      dl.delayTime.value=.11;fb.gain.value=.32;lp.type='lowpass';lp.frequency.value=1900;
      reverbSend.connect(dl);dl.connect(lp);lp.connect(master);lp.connect(fb);fb.connect(dl);
    }
    applyVolume();
  }catch(e){AC=null;}
}
function applyVolume(){if(master)master.gain.value=SET.vol*.42;if(musGain)musGain.gain.setTargetAtTime(SET.mus*.42,AC.currentTime,.02);}
/* Gewölbe-/Höhlen-Hall dynamisch umschalten (günstig, nur 1× bei Zustandswechsel) */
function updateAudioEnv(){
  if(!AC||!reverbSend)return;
  const cave=state==='playing'&&((typeof inVault==='function'&&inVault())||(!P.headWater&&P.y<16&&groundFeet(Math.floor(P.x),Math.floor(P.z))>P.y+4));
  if(cave!==reverbOn){
    reverbOn=cave;
    reverbSend.gain.setTargetAtTime(cave?.26:0,AC.currentTime,.18);
  }
}
function connectSfx(node){
  const dst=sfxOut||master;
  node.connect(dst);
  if(reverbOn&&reverbSend&&dst===master)node.connect(reverbSend);
}
function tone(type,f0,f1,dur,vol,delay){
  if(!AC||vol<=.002)return;
  const t=AC.currentTime+(delay||0),o=AC.createOscillator(),g=AC.createGain();
  o.type=type;o.frequency.setValueAtTime(Math.max(1,f0),t);
  if(f1&&f1!==f0)o.frequency.exponentialRampToValueAtTime(Math.max(1,f1),t+dur);
  g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  o.connect(g);connectSfx(g);o.start(t);o.stop(t+dur+.02);
}
function noise(dur,vol,f0,f1,delay,filterType){
  if(!AC||vol<=.002)return;
  const t=AC.currentTime+(delay||0);
  if(!noiseBuf){
    const len=(AC.sampleRate*.6)|0;
    noiseBuf=AC.createBuffer(1,len,AC.sampleRate);
    const d=noiseBuf.getChannelData(0);
    for(let i=0;i<len;i++)d[i]=Math.random()*2-1;
  }
  const s=AC.createBufferSource(),f=AC.createBiquadFilter(),g=AC.createGain();
  s.buffer=noiseBuf;s.loop=true;f.type=filterType||'lowpass';
  f.frequency.setValueAtTime(Math.max(40,f0),t);
  if(f1)f.frequency.exponentialRampToValueAtTime(Math.max(40,f1),t+dur);
  g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  s.connect(f);f.connect(g);connectSfx(g);s.start(t,Math.random()*.4);s.stop(t+dur+.02);
}
/* v = Lautstärkefaktor (für Distanz) · Mehrschichtige Waffen-Sounds mit Sub-Punch & Pitch-Variation */
const SFX={
  pistol:v=>{const j=jtr(.04);tone('sine',150*j,46,.07,.24*v);tone('square',760*j,120,.055,.15*v);noise(.085,.38*v,3200,420);},
  rifle:v=>{const j=jtr(.05);tone('sine',135*j,42,.065,.26*v);tone('square',600*j,95,.055,.15*v);noise(.085,.42*v,2800,320);noise(.025,.22*v,5500,2200,0,'highpass');},
  shotgun:v=>{const j=jtr(.04);tone('sine',110*j,30,.20,.44*v);tone('sawtooth',220*j,48,.16,.24*v);noise(.28,.66*v,2200,150);noise(.05,.25*v,4000,1500,.02,'bandpass');},
  sniper:v=>{const j=jtr(.03);tone('sine',130*j,28,.24,.45*v);tone('square',920*j,65,.20,.22*v);noise(.42,.65*v,3600,140);tone('triangle',2400*j,700,.09,.12*v,.02);},
  rocket:v=>{noise(.52,.52*v,600,2800);tone('sawtooth',120,46,.32,.26*v);tone('sine',95,36,.28,.30*v);},
  plasma:v=>{const j=jtr(.04);tone('sawtooth',1350*j,360,.09,.13*v);tone('sine',720*j,1620,.065,.10*v);noise(.06,.14*v,4200,900);},
  zap:v=>{const j=jtr(.06);tone('square',1500*j,220,.1,.13*v);noise(.07,.16*v,6000,1800,0,'highpass');},
  swing:v=>{noise(.12,.16*v,700,2400);},
  thud:v=>{tone('triangle',170,56,.1,.32*v);tone('sine',100,40,.09,.22*v);},
  hit:v=>{const j=jtr(.05);tone('triangle',240*j,95,.065,.28*v);noise(.04,.16*v,3200,1200);},
  head:v=>{const j=jtr(.03);tone('sine',1560*j,1180,.085,.24*v);tone('triangle',2400*j,1800,.06,.16*v);tone('triangle',220,85,.075,.24*v);},
  kill:v=>{tone('sawtooth',160,42,.32,.20*v);noise(.2,.15*v,900,200);},
  killConfirm:v=>{tone('sine',988,1318,.075,.16*v);tone('triangle',1480,1976,.11,.13*v,.045);},
  streak:v=>{tone('triangle',523,523,.09,.16*v);tone('triangle',659,659,.09,.16*v,.07);tone('triangle',784,1046,.18,.18*v,.14);},
  hurt:v=>{tone('square',135,54,.18,.32*v);tone('sine',95,40,.16,.24*v);noise(.12,.26*v,900,200);},
  pickup:v=>{tone('sine',520,1040,.12,.22*v);},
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
  place:v=>{tone('triangle',180,120,.06,.24*v);},
  breakB:v=>{noise(.12,.3*v,1400,300);tone('triangle',140,70,.08,.16*v);},
  glass:v=>{noise(.18,.25*v,6000,2500);tone('sine',2400,1400,.1,.08*v);},
  crate:v=>{tone('triangle',200,300,.08,.2*v);noise(.14,.22*v,1200,500);tone('sine',660,990,.16,.14*v,.08);},
  explode:v=>{noise(.85,.92*v,1400,55);tone('sine',92,24,.65,.66*v);},
  splat:v=>{noise(.14,.25*v,1500,300);tone('sine',300,120,.1,.1*v);},
  spit:v=>{tone('sawtooth',380,160,.14,.12*v);},
  bolt:v=>{tone('square',1100,500,.1,.08*v);},
  horn:v=>{tone('square',196,196,.28,.14*v);tone('square',294,294,.36,.14*v,.3);},
  boss:v=>{tone('sawtooth',70,38,1.2,.4*v);tone('sawtooth',74,40,1.2,.3*v);noise(1,.3*v,300,80);},
  clear:v=>{tone('sine',523,523,.14,.16*v);tone('sine',659,659,.14,.16*v,.14);tone('sine',784,784,.3,.18*v,.28);},
  combo:v=>{tone('sine',880,1320,.08,.1*v);},
  fuse:v=>{tone('square',1400,1400,.05,.12*v);},
  ui:v=>{tone('sine',660,880,.05,.1*v);},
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
  /* Schrittgeräusche nach Untergrund */
  stepSoft:v=>{const j=jtr(.12);noise(.055,.11*v,1100*j,360);tone('sine',90*j,55,.04,.05*v);},
  stepStone:v=>{const j=jtr(.10);noise(.035,.13*v,2600*j,900);tone('triangle',240*j,110,.035,.07*v);},
  stepWood:v=>{const j=jtr(.10);tone('triangle',185*j,95,.05,.10*v);noise(.04,.08*v,1600*j,600);},
  stepMetal:v=>{const j=jtr(.08);tone('square',420*j,260,.045,.06*v);noise(.045,.12*v,4200*j,1800);},
  stepWater:v=>{const j=jtr(.12);noise(.11,.15*v,2200*j,500,0,'bandpass');tone('sine',220*j,120,.06,.05*v);},
  countdown:v=>{tone('sine',660,660,.09,.16*v);},
  countdownGo:v=>{tone('triangle',880,1320,.22,.22*v);}
};
function playStep(blockId,sprint,gain){
  if(!AC)return;
  const v=(sprint?.85:.52)*(gain===undefined?1:gain);
  if(blockId===B.WATER||blockId===B.MUD){sfx('stepWater',v);return;}
  if(blockId===B.METAL||blockId===B.PAD||blockId===B.TURRET||blockId===B.VENDOR||blockId===B.BARREL){sfx('stepMetal',v);return;}
  if(blockId===B.PLANK||blockId===B.LOG||blockId===B.CRATE||blockId===B.DEADWOOD||blockId===B.STEM){sfx('stepWood',v);return;}
  if(blockId===B.STONE||blockId===B.BRICK||blockId===B.BASALT||blockId===B.MOSS||blockId===B.SANDSTONE||blockId===B.ICE||blockId===B.ORE||blockId===B.BEDROCK){sfx('stepStone',v);return;}
  sfx('stepSoft',v);
}
function echoBell(hz,gain,delay=0){
  tone('sine',hz,hz,.52,gain,delay);
  tone('triangle',hz*2,hz*2,.17,gain*.24,delay);
  tone('sine',hz,hz,.35,gain*.28,delay+.19);
}
function sfx(name,v){if(!NET.headless&&AC&&SFX[name])SFX[name](v===undefined?1:v);}
/* 3D-Positions-Sound: Stereo-Panning links/rechts aus Kamerarichtung + Entfernungsabfall */
function sfxAt(name,x,y,z,gain){
  if(NET.headless||!AC||!SFX[name]||!Number.isFinite(x+y+z))return;
  const dx=x-eyeX,dy=y-eyeY,dz=z-eyeZ,d=Math.hypot(dx,dy,dz);
  if(!Number.isFinite(d))return;
  const v=clamp(1-d/70,0,1);
  if(v<=.02)return;
  const vol=v*v*(Number.isFinite(gain)?gain:1);
  if(d<1.2||typeof AC.createStereoPanner!=='function'){sfx(name,vol);return;}
  const pan=clamp((dx*rightV[0]+dz*rightV[2])/d,-.92,.92);
  if(!Number.isFinite(pan)){sfx(name,vol);return;}
  const behind=(dx*viewDir[0]+dy*viewDir[1]+dz*viewDir[2])/d;
  const pNode=AC.createStereoPanner();
  pNode.pan.value=pan;
  if(behind<-.25){
    const lp=AC.createBiquadFilter();
    lp.type='lowpass';lp.frequency.value=2600;
    lp.connect(pNode);pNode.connect(master);
    const prev=sfxOut;sfxOut=lp;
    SFX[name](vol*.9);
    sfxOut=prev;
  }else{
    pNode.connect(master);
    const prev=sfxOut;sfxOut=pNode;
    SFX[name](vol);
    sfxOut=prev;
  }
}
