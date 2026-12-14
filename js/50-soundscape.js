'use strict';
/* Materialklänge: Impuls, Resonanz und zeitversetztes Abrollen. Dieselbe
   Klangfarbe beim Auftreten, Landen, Setzen und Zerlegen eines Blocks. */
const STEP_BY_BLOCK=[];
function surfaceSound(name,ids,play){
  SFX[name]=v=>play(v,jtr(.095));
  for(const id of ids)STEP_BY_BLOCK[id]=name;
}
surfaceSound('stepSoft',[B.DIRT,B.MYCEL,B.CACTUS,B.NEST],(v,j)=>{
  tone('sine',135*j,52,.095,.125*v);noise(.115,.16*v,1320*j,380,.012);
});
surfaceSound('stepGrass',[B.GRASS,B.LEAF,B.PINE,B.AUTUMN,B.SWLEAF],(v,j)=>{
  tone('sine',105*j,59,.083,.1*v);
  noise(.09,.13*v,2600*j,850,0,'bandpass');noise(.105,.075*v,3900*j,1700,.045,'bandpass',.016);
});
surfaceSound('stepSand',[B.SAND,B.ASH],(v,j)=>{
  noise(.19,.23*v,1300*j,320);noise(.17,.08*v,3600*j,1250,.024,'highpass',.026);
});
surfaceSound('stepSnow',[B.SNOW],(v,j)=>{
  noise(.16,.19*v,3400*j,630,0,'bandpass',.016);noise(.09,.12*v,4900*j,1600,.048);
  tone('triangle',490*j,230,.1,.038*v,.016,.022);
});
surfaceSound('stepMud',[B.MUD],(v,j)=>{
  noise(.17,.27*v,780*j,170);tone('sine',175*j,58,.12,.13*v);
  tone('sine',118*j,365,.14,.095*v,.074,.018);
});
surfaceSound('stepWater',[B.WATER],(v,j)=>{
  noise(.21,.2*v,3300*j,580,0,'bandpass');tone('sine',186*j,520,.105,.09*v,.017);
  tone('sine',460*j,930,.082,.053*v,.103);
});
surfaceSound('stepWood',[B.PLANK,B.LOG,B.CRATE,B.DEADWOOD,B.STEM,B.BOARD,B.BENCH,B.RAMPART,B.VCHEST],(v,j)=>{
  tone('triangle',221*j,174*j,.135,.115*v);tone('sine',430*j,387*j,.085,.056*v,.036);
  noise(.054,.12*v,1830*j,680);
});
surfaceSound('stepStone',[B.STONE,B.BRICK,B.BASALT,B.MOSS,B.SANDSTONE,B.ORE,B.BEDROCK,B.SHRINE,B.VAULT,B.VRUNE],(v,j)=>{
  tone('triangle',275*j,87,.08,.12*v);noise(.066,.18*v,3000*j,790);
  noise(.055,.105*v,2200*j,950,.048);
});
surfaceSound('stepMetal',[B.METAL,B.PAD,B.TURRET,B.VENDOR,B.BARREL,B.MAST,B.MASTON,B.ARMOUR,
  B.SPIKES,B.MINE,B.FLAMER,B.FROSTT,B.TESLA,B.VDOOR],(v,j)=>{
  noise(.063,.18*v,4800*j,1200);tone('triangle',341*j,293*j,.135,.085*v);
  tone('sine',991*j,974*j,.22,.064*v,.008);tone('sine',1540*j,1520*j,.12,.03*v,.012);
});
surfaceSound('stepIce',[B.ICE,B.GLASS,B.CRYSTAL,B.GEODE,B.LAMP,B.VLAMP],(v,j)=>{
  noise(.083,.12*v,5100*j,1900);tone('sine',1380*j,1350*j,.18,.064*v);
  tone('sine',2160*j,2080*j,.19,.047*v,.032);
});
surfaceSound('stepCap',[B.CAP],(v,j)=>{
  tone('sine',231*j,64,.16,.13*v);tone('triangle',128*j,366,.18,.055*v,.043);
});
surfaceSound('stepLava',[B.LAVA],(v,j)=>{
  noise(.25,.16*v,4900*j,720);tone('sine',96*j,43,.18,.12*v);
});
/* Architektur und Fundorte registrieren ihre Blocknummern erst nach diesem Modul. */
window.addEventListener('load',()=>{
  for(const id of [B.DOOR,B.DOOR_HI,B.SHELF,B.TABLE])STEP_BY_BLOCK[id]='stepWood';
  for(const id of [B.SDOOR,B.SDOOR_HI,B.LIFT,B.STOVE,B.SPENT,B.SWITCH,B.SWITCH_ON])STEP_BY_BLOCK[id]='stepMetal';
  for(const id of [B.LAMP_OFF,B.CACHE])STEP_BY_BLOCK[id]='stepIce';
});
const stepName=id=>STEP_BY_BLOCK[id]||'stepSoft';
let leftStep=false;
function playStep(blockId,sprint,gain=1){
  leftStep=!leftStep;
  sfx(stepName(blockId),gain*(sprint?1:.68)*(P.crouchHeld?.46:1)*(leftStep?.92:1.04));
}
function footBlock(o){
  const x=Math.floor(o.x),y=Math.floor(o.y+.08),z=Math.floor(o.z);
  return getB(x,y,z)===B.WATER?B.WATER:getB(x,y-1,z);
}
on('land',vy=>{
  if(vy<-6&&!P.dead)sfx(stepName(footBlock(P)),clamp(-vy/14,.48,1.28));
});
on('blockPlaced',([x,y,z],id)=>sfxAt(stepName(id),x+.5,y+.5,z+.5,1.1));
on('harvest',([x,y,z],id)=>{
  if(id!==B.GLASS)sfxAt(stepName(id),x+.5,y+.5,z+.5,1.24);
});
/* Schrittphase stammt bereits aus der Interpolation. Keine zusätzlichen Pakete. */
const heardStride=new WeakMap();
function remoteSteps(){
  for(const o of NET.players.values()){
    const stride=Math.floor(o.phase/Math.PI),prev=heardStride.get(o);
    if(stride===prev)continue;
    heardStride.set(o,stride);
    if(prev===undefined||o.fl&(FLAG.DEAD|FLAG.GLIDE)||camDist(o.x,o.y,o.z)>21)continue;
    const id=footBlock(o);
    if(id&&o.y-Math.floor(o.y+.08)<.23)sfxAt(stepName(id),o.x,o.y+.12,o.z,o.fl&FLAG.CROUCH?.28:.88);
  }
}

/* Scharnier, Riegel und Rahmen. Beim Öffnen kommt der Riegel zuerst. */
SFX.click=v=>{
  noise(.04,.24*v,5200,1350);tone('triangle',860,460,.052,.15*v);
  tone('sine',392,290,.065,.11*v,.034);
};
SFX.doorOpen=v=>{
  const j=jtr();
  noise(.055,.22*v,3800,810);tone('triangle',622*j,312,.064,.12*v);
  tone('triangle',184*j,346*j,.41,.095*v,.041,.065);
  noise(.39,.17*v,470,1420,.04,'bandpass',.08);
  tone('sine',130,73,.12,.115*v,.32);
};
SFX.doorClose=v=>{
  tone('triangle',310*jtr(),155,.28,.086*v,0,.04);
  noise(.24,.19*v,1460,370,0,'bandpass',.04);
  tone('sine',153,42,.24,.31*v,.165);noise(.13,.3*v,1800,160,.165);
  tone('triangle',681,420,.075,.12*v,.21);
};
/* Wiederkehrende Signatur D–A–E–Fis, als kurze Antwort auf den Echo-Scan. */
SFX.relicFind=v=>{
  if(typeof musDuck==='function')musDuck(.78);
  noise(.47,.085*v,600,4600,0,'bandpass',.115);
  for(const [i,h] of [587.33,880,1318.51,1479.98].entries()){
    const t=[0,.108,.18,.36][i];
    tone('sine',h,h,.74,.145*v,t,.009);
    tone('sine',h*2.012,h*2,.27,.039*v,t);
  }
  tone('triangle',293.66,293.66,1.13,.115*v,.36,.026);
};
SFX.submerge=v=>{noise(.55,.52*v,1700,170);tone('sine',242,64,.46,.19*v);};
SFX.surface=v=>{noise(.43,.24*v,470,5100,0,'bandpass',.058);SFX.stepWater(.86*v);};
SFX.drip=v=>{
  const h=475*jtr(.29);
  tone('sine',h,h*2.1,.132,.1*v);tone('sine',h*1.8,h*2.6,.081,.046*v,.083);
};
SFX.reeds=v=>{
  const h=1820*jtr(.22);
  for(const t of [0,.155,.232])tone('sine',h,h*1.09,.077,.026*v,t,.012);
};
SFX.lark=v=>{
  const h=1340*jtr(.21);
  tone('sine',h,h*1.34,.18,.048*v,0,.038);
  tone('sine',h*1.48,h*1.13,.23,.04*v,.13,.04);
};

/* Die Kamera ruft diesen Haken höchstens zehnmal pro Sekunde auf.
   Keine dauernden Schleifen: Windböen und einzelne Rufe klingen von selbst aus. */
let nextGust=0,nextCall=0;
const WIND_HZ=[760,1220,510,380,650,280,910,1650];
function updateSoundscape(t){
  if(!canSound()||state!=='playing'||!worldReady)return;
  remoteSteps();
  const underwater=soundBus.water,bi=P.biome|0;
  if(t>=nextGust){
    nextGust=t+1.3+Math.random()*.8;
    const hz=underwater?210:reverbOn?320:WIND_HZ[bi]||760;
    const gain=underwater?.18:reverbOn?.065:roofed(P.x,P.y+P.eye,P.z)?.018:.055;
    noise(3.6,gain,hz*jtr(.35),hz*.55,0,'bandpass',.86);
  }
  if(t<nextCall||G.waveState==='combat')return;
  nextCall=t+4+Math.random()*6;
  const angle=Math.random()*Math.PI*2,x=eyeX+Math.cos(angle)*6,z=eyeZ+Math.sin(angle)*6;
  if(underwater||reverbOn||P.inWater)sfxAt('drip',x,eyeY,z,.75);
  else if(bi===BIOME.SWAMP||bi===BIOME.SHROOM)sfxAt('reeds',x,eyeY,z);
  else if(bi===BIOME.MEADOW||bi===BIOME.AUTUMN)sfxAt(Math.sin(G.dayT*2*Math.PI)<0?'reeds':'lark',x,eyeY+2,z);
}
on('reset',()=>{nextGust=nextCall=0;leftStep=false;lastVoice.clear();});
