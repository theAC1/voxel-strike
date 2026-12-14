'use strict';
/* Mine und Fundorte sind aus dem Seed rekonstruierbar. Nur ein geleerter
   Sockel ist eine Weltänderung und reist als normaler Block mit dem Spielstand. */
const FRONTIER={sites:[],mines:[],finds:new Map()};
function frontierReset(){
  FRONTIER.sites.length=0;FRONTIER.mines.length=0;FRONTIER.finds.clear();
}
Object.assign(B,{LIFT:75,CACHE:76,SPENT:77,LIFT_BASE:78});
addTile('lift',tileEach((x,y)=>{
  const u=Math.abs(x-7.5),v=Math.abs(y-7.5);
  return u<5&&Math.abs(u+v-5)<1.2?[66,226,255]:u>6||v>6?[37,58,76]:[12,22,32];
}),true);
addTile('relic',tileEach((x,y)=>{
  const u=Math.abs(x-7.5),v=Math.abs(y-7.5);
  return u*v<3&&u+v<6?[255,192,72]:u+v===7?[154,86,25]:[33,28,38];
}),true);
defBlock(B.LIFT,'Grubenlift','lift','dev_top','metal',{col:[.22,.86,1]});
defBlock(B.CACHE,'Fundstück','relic','relic','metal',{col:[1,.66,.19]});
defBlock(B.SPENT,'Leerer Sockel','metal','dev_top','metal');
defBlock(B.LIFT_BASE,'Liftboden','dev_side','dev_top','metal');
for(const t of [B.LIFT,B.CACHE,B.SPENT,B.LIFT_BASE])FIXED_BLOCKS.add(t);
LIGHT_BLOCKS[B.CACHE]=[1,.55,.18,6];
LIGHT_BLOCKS[B.LIFT]=[.25,.75,1,6];

function deepCaves(pts){
  const rnd=mulberry32(worldSeed^0xbaf674c);
  for(let i=0;i<48;i++){
    let x=12+rnd()*(WX-24),z=12+rnd()*(WZ-24),a=rnd()*Math.PI*2;
    const phase=rnd()*7;
    for(let k=0;k<84;k++){
      const y=8+2*Math.sin(k*.095+phase);
      carveSphere(x,y,z,2.45+.68*Math.cos(k*.18),2);
      if(k%6===0)pts.push([x,y,z]);
      a+=.6*(rnd()-.5);x+=Math.sin(a)*1.35;z+=Math.cos(a)*1.35;
      if(x<6||z<6||x>WX-6||z>WZ-6)break;
    }
  }
}
function planMines(sites){
  const rnd=mulberry32(worldSeed^0x368ad8);
  for(let n=0;n<4;n++){
    const s=findSite(rnd,sites,9,9,42,{tries:420});
    if(!s)continue;
    const {x0,y,z0}=s,x=x0+4,z=z0+4,dir=z<WZ/2?1:-1;
    clearPlants(x0-1,z0-1,x0+9,z0+9);
    prepSite(x0,z0,9,9,y,B.BRICK);
    FRONTIER.mines.push({x,y,z,dir});
    // Stollen mit durchgehendem Laufsteg, Stützen und einer Kristallkammer.
    for(let k=-3;k<=21;k++){
      const width=k<4?4:k<15?2:Math.min(4,23-k);
      for(let u=-width;u<=width;u++){
        const xx=x+u,zz=z+k*dir;
        for(let h=7;h<=(k>=15?12:10);h++)gset(xx,h,zz,B.AIR);
        gset(xx,6,zz,Math.abs(u)<=1?B.PLANK:B.STONE);
        if(k>=4&&k<=14&&k%5===4){
          if(Math.abs(u)===2)for(let h=7;h<10;h++)gset(xx,h,zz,B.LOG);
          gset(xx,10,zz,u===0?B.LAMP:B.PLANK);
        }
        if(k>=15&&Math.abs(u)===width){
          gset(xx,7,zz,B.ORE);
          if(k%3===0)gset(xx,8,zz,B.CRYSTAL);
        }
      }
    }
    gset(x-2,7,z+18*dir,B.CRATE);
    for(const h of [7,y]){
      for(const u of [-2,2])for(const v of [-2,2]){
        for(let l=0;l<4;l++)gset(x+u,h+l,z+v,B.LOG);
        gset(x+u,h+3,z+v,B.LAMP);
      }
      for(let u=-2;u<=2;u++)for(let v=-2;v<=2;v++){
        if(Math.abs(u)<2&&Math.abs(v)<2)gset(x+u,h-1,z+v,B.METAL);
        if(h===y)gset(x+u,h+4,z+v,Math.abs(u)===2||Math.abs(v)===2?B.METAL:B.GLASS);
      }
      gset(x,h-1,z,B.LIFT_BASE);gset(x,h,z-dir,B.METAL);gset(x,h+1,z-dir,B.LIFT);
    }
    for(let h=11;h<y-1;h++)for(const u of [-1,1])gset(x+u,h,z-dir,B.METAL);
    gset(x-3,y,z-dir,B.CRATE);gset(x+3,y,z-dir,B.ORE);
  }
}

on('gen',()=>{
  if(WX!==EXP_SIZE)return;
  const rnd=mulberry32(worldSeed^0x478c41),ids=rndShuffle(DISCOVERY_IDS.slice(),rnd);
  function place(x,y,z){
    if(!ids.length||!solid(x,y-1,z)||getB(x,y,z)||getB(x,y+1,z)||getB(x,y+2,z))return;
    const i=bIdx(x,y,z);
    FRONTIER.finds.set(i,{i,x,y,z,id:ids.pop()});gset(x,y,z,B.CACHE);
  }
  for(const m of FRONTIER.mines)place(m.x,7,m.z+m.dir*18);
  for(const site of rndShuffle(FRONTIER.sites,rnd))place(...site);
  // Auch bei ungewöhnlich steilen Seeds alle Funde anbieten.
  for(let k=0;ids.length&&k<1500;k++){
    const x=10+(rnd()*(WX-20)|0),z=10+(rnd()*(WZ-20)|0),y=groundFeet(x,z);
    if(y>SEA+2&&Math.hypot(x-WX/2,z-WZ/2)>35&&surfaceFeet(x,z)===y)place(x,y,z);
  }
});
on('draw',far=>{
  for(const {i,x,y,z,id} of FRONTIER.finds.values()){
    if(blocks[i]!==B.CACHE||camDist(x,y,z)>Math.min(70,far)||!sphereVisible(x+.5,y+1.6,z+.5,1.5))continue;
    const a=time*.82+i,c=Math.cos(a),s=Math.sin(a);
    drawGunParts(batOpaque,WEAPONS[id].model,x+.5,y+1.6+.08*Math.sin(time*2),z+.5,[s,0,c],[c,0,-s],[0,1,0],1.75,2,null,0);
  }
});
REQ.recover=(d,from)=>{
  const f=FRONTIER.finds.get(d.i),p=devWho(from);
  if(!f||blocks[f.i]!==B.CACHE||!p||p.dead||Math.hypot(f.x+.5-p.x,f.y+.5-p.y-1.5,f.z+.5-p.z)>6)return;
  emitEv('edits',{l:[f.i,B.SPENT]});emitEv('discover',{to:from,i:f.i});
};
EV.discover=d=>{
  const f=FRONTIER.finds.get(d.i);
  if(d.to!==NET.id||!f)return;
  applyWeaponLoot({id:f.id,rar:2,affix:null,lvl:0});
  switchWeapon(f.id);sfx('relicFind');toast(WEAPONS[f.id].desc);
};
function frontierTarget(){
  if(!look||look.t>4.6)return;
  const {x,y,z}=look,t=getB(x,y,z);
  if(t===B.CACHE)return FRONTIER.finds.get(bIdx(x,y,z));
  if(t===B.LIFT)return FRONTIER.mines.find(m=>m.x===x&&m.z-m.dir===z&&(y===8||y===m.y+1));
}
PROMPTS.push(input=>{
  const f=frontierTarget();
  return f?tapPrompt(input,f.id?WEAPONS[f.id].name+' bergen':look.y===8?'Zur Oberfläche':'In die Mine'):'';
});
INTERACT.push(()=>{
  const f=frontierTarget();
  if(!f)return false;
  if(f.id)request('recover',{i:f.i});
  else{
    const x=f.x,z=f.z,y=look.y===8?f.y:7;
    if(!solid(x,y-1,z)||getB(x,y,z)||getB(x,y+1,z)){toast('Lift blockiert');return true;}
    Object.assign(P,{x:x+.5,px:x+.5,y,py:y,z:z+.5,pz:z+.5,vx:0,vy:0,vz:0,dashT:0,grounded:true});
    look=null;sfx('doorOpen');toast(y===7?'Kristallstollen':'Oberfläche');
  }
  return true;
});
