'use strict';
/* ---------------- Audio (WebAudio, vollständig synthetisch) ---------------- */
let AC=null,master=null,musGain=null,noiseBuf=null,lastGroan=0;
function initAudio(){
  if(AC){if(AC.state==='suspended')AC.resume();return;}
  try{
    AC=new (window.AudioContext||window.webkitAudioContext)();
    master=AC.createGain();master.connect(AC.destination);
    musGain=AC.createGain();musGain.connect(AC.destination);        /* Lautstärke der Musik (26-music.js), neben der für Effekte */
    applyVolume();
  }catch(e){AC=null;}
}
function applyVolume(){if(master)master.gain.value=SET.vol*.42;if(musGain)musGain.gain.setTargetAtTime(SET.mus*.42,AC.currentTime,.02);}
function tone(type,f0,f1,dur,vol,delay){
  if(!AC||vol<=.002)return;
  const t=AC.currentTime+(delay||0),o=AC.createOscillator(),g=AC.createGain();
  o.type=type;o.frequency.setValueAtTime(Math.max(1,f0),t);
  if(f1&&f1!==f0)o.frequency.exponentialRampToValueAtTime(Math.max(1,f1),t+dur);
  g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  o.connect(g);g.connect(master);o.start(t);o.stop(t+dur+.02);
}
function noise(dur,vol,f0,f1,delay){
  if(!AC||vol<=.002)return;
  const t=AC.currentTime+(delay||0);
  if(!noiseBuf){
    const len=(AC.sampleRate*.6)|0;
    noiseBuf=AC.createBuffer(1,len,AC.sampleRate);
    const d=noiseBuf.getChannelData(0);
    for(let i=0;i<len;i++)d[i]=Math.random()*2-1;
  }
  const s=AC.createBufferSource(),f=AC.createBiquadFilter(),g=AC.createGain();
  s.buffer=noiseBuf;s.loop=true;f.type='lowpass';
  f.frequency.setValueAtTime(Math.max(40,f0),t);
  if(f1)f.frequency.exponentialRampToValueAtTime(Math.max(40,f1),t+dur);
  g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  s.connect(f);f.connect(g);g.connect(master);s.start(t,Math.random()*.4);s.stop(t+dur+.02);
}
/* v = Lautstärkefaktor (für Distanz) */
const SFX={
  pistol:v=>{tone('square',760,110,.07,.16*v);noise(.09,.36*v,2800,400);},
  rifle:v=>{tone('square',620,90,.06,.15*v);noise(.08,.38*v,2400,300);},
  shotgun:v=>{tone('sawtooth',240,50,.16,.22*v);noise(.26,.6*v,1900,160);},
  sniper:v=>{tone('square',900,60,.22,.2*v);noise(.4,.6*v,3200,120);},
  rocket:v=>{noise(.5,.5*v,500,2600);tone('sawtooth',120,50,.3,.2*v);},
  plasma:v=>{tone('sawtooth',1300,380,.09,.12*v);tone('sine',700,1500,.06,.08*v);},
  zap:v=>{tone('square',1500,200,.1,.12*v);},
  swing:v=>{noise(.12,.16*v,700,2400);},
  thud:v=>{tone('triangle',170,60,.1,.3*v);},
  hit:v=>{tone('triangle',210,80,.08,.26*v);},
  head:v=>{tone('triangle',1250,620,.09,.22*v);tone('triangle',210,80,.08,.2*v);},
  kill:v=>{tone('sawtooth',160,42,.36,.2*v);noise(.22,.16*v,900,200);},
  hurt:v=>{tone('square',135,58,.18,.3*v);noise(.12,.25*v,900,200);},
  pickup:v=>{tone('sine',520,1040,.12,.22*v);},
  rare:v=>{tone('sine',523,523,.12,.2*v);tone('sine',659,659,.12,.2*v,.1);tone('sine',784,1568,.22,.22*v,.2);},
  reload:v=>{noise(.05,.28*v,3000,1500);noise(.06,.32*v,2000,800,.5);tone('square',1200,900,.04,.1*v,.5);},
  empty:v=>{tone('square',900,700,.03,.1*v);},
  jump:v=>{noise(.08,.10*v,500,1400);},
  djump:v=>{tone('sine',320,720,.12,.14*v);noise(.1,.12*v,900,2200);},
  land:v=>{tone('triangle',110,50,.1,.26*v);noise(.08,.14*v,600,200);},
  dash:v=>{noise(.2,.32*v,2600,300);tone('sine',420,150,.16,.1*v);},
  slide:v=>{noise(.5,.2*v,1500,400);},
  grapple:v=>{tone('square',300,1200,.08,.12*v);noise(.1,.16*v,3000,1000);},
  pad:v=>{tone('sine',240,1100,.24,.22*v);},
  place:v=>{tone('triangle',180,120,.06,.24*v);},
  breakB:v=>{noise(.12,.3*v,1400,300);tone('triangle',140,70,.08,.16*v);},
  glass:v=>{noise(.18,.25*v,6000,2500);tone('sine',2400,1400,.1,.08*v);},
  crate:v=>{tone('triangle',200,300,.08,.2*v);noise(.14,.22*v,1200,500);tone('sine',660,990,.16,.14*v,.08);},
  explode:v=>{noise(.8,.9*v,1400,60);tone('sine',90,28,.6,.6*v);},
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
  blink:v=>{tone('sine',1800,200,.12,.16*v);noise(.1,.1*v,4000,800);},
  heal:v=>{tone('sine',200,330,.6,.12*v);tone('sine',203,336,.6,.1*v);tone('triangle',100,165,.6,.08*v);},
  ads:v=>{tone('square',1500,1100,.02,.03*v);},
  screech:v=>{tone('sawtooth',1500,2800,.8,.14*v);tone('square',2100,3300,.8,.08*v);noise(.7,.12*v,6000,3000);}
};
function sfx(name,v){if(AC&&SFX[name])SFX[name](v===undefined?1:v);}
/* Positions-Sound: leiser mit der Entfernung zur Kamera */
function sfxAt(name,x,y,z,gain){
  const d=Math.hypot(x-eyeX,y-eyeY,z-eyeZ),v=clamp(1-d/70,0,1);
  if(v>.02)sfx(name,v*v*(gain||1));
}
