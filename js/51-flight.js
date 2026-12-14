'use strict';
/* Lichtimpulse in Voxel-Einheiten. Nach dem direkten Nahbereich bestimmt der
   Weganteil den Bogen. Dadurch bleibt die Kurve auch bei wechselnder Bildrate gleich.
   span = Flugdauer des restlichen Weges, arc = Absenkung am Reichweitenende. */
const FLIGHT={
  pistol: {span:.66,arc:2.8,col:[1,.65,.22],width:.036,tail:3},
  rifle:  {span:.61,arc:2.2,col:[.45,1,.74],width:.033,tail:4},
  shotgun:{span:.37,arc:2.4,col:[1,.42,.15],width:.022,tail:1.8},
  sniper: {span:.72,arc:1.6,col:[.36,.8,1],width:.053,tail:6}
};
const FLIGHT_NEAR=6,flights=[];
for(const event of ['reset','rejoin','start','vsMatchEnd'])on(event,()=>{flights.length=0;});
function flightFall(d,distance){
  return lerp(1,.5,clamp((distance-d.fall[0])/(d.fall[1]-d.fall[0]),0,1));
}
function flightPoint(p,s){
  const u=Math.max(0,s-FLIGHT_NEAR)/(p.d.range-FLIGHT_NEAR);
  return [p.x+p.dir[0]*s,p.y+p.dir[1]*s-p.style.arc*u*u,p.z+p.dir[2]*s];
}
/* Das kurze Startsegment bleibt unmittelbar spürbar, auch bei einem einzelnen
   Touch-Tipp. Ein Netzpaket je Salve, keine Nachrichten pro Simulationsschritt. */
function hitscan(dir,inst,d,st,segs,salvo={exploded:false,best:0}){
  const p={x:eyeX,y:eyeY,z:eyeZ,dir:dir.slice(),d,inst,st,salvo,style:FLIGHT[inst.id],s:0,seen:[]};
  // Ein wenig mehr Präzision als für Positionen, damit die Spur in der Ferne nicht abdriftet.
  const end=flightPoint(p,FLIGHT_NEAR);
  for(const n of [p.x,p.y,p.z,...end])segs.push(Math.round(n*1000)/1000);
  if(advanceFlight(p,FLIGHT_NEAR))flights.push(p);
  return salvo.best;
}
function flightMarker(salvo,result){
  if(result<=salvo.best)return;
  if(!salvo.best)G.stats.hits++;
  salvo.best=result;
  if(result===2&&typeof mobVibe==='function')mobVibe(12);
  // Ein synchroner Kill hat bereits das stärkste Signal ausgelöst.
  if(!UI.hitmarker.classList.contains('kill'))showHitmarker(result===2);
}
function flightEnemy(p,e,dir,x,y,z,distance){
  const {inst,d,st,salvo}=p,D=ENEMY[e.type];
  const head=!D.nohead&&y>e.y+e.hh*.8;
  const blocked=!!D.shield&&!head&&dir[0]*Math.sin(e.yaw)+dir[2]*Math.cos(e.yaw)<-.3;
  const dmg=st.dmg*flightFall(d,distance)*(head?mod('headMul',d.head*(1+.12*perk('crit')),inst):1);
  hitEnemy(e,dmg*(blocked?.15:1),head,dir,x,y,z,inst,blocked,salvo);
  flightMarker(salvo,head?2:1);
}
/* Vier Lichtsplitter breiten sich entlang der getroffenen Voxel-Fläche aus.
   Die kurzen Salven bekommen nur einen Leuchtpunkt je Impuls. */
function flightFlare(wall,style,x,y,z){
  if(camDist(x,y,z)>95)return;
  const {nx,ny,nz}=wall;
  x+=nx*.045;y+=ny*.045;z+=nz*.045;
  if(style===FLIGHT.shotgun){
    addParticle(x,y,z,0,0,0,.11,.09,style.col,{em:1,grav:0});
    return;
  }
  for(const a of [-1,1])for(const b of [-1,1]){
    addParticle(x,y,z,nx?0:a*1.7,ny?0:(nx?a:b)*1.7,nz?0:b*1.7,.17,.08,style.col,{em:1,grav:0});
  }
}
/* Das ganze Teilstück gegen die aktuelle Welt prüfen. Bei Gleichstand
   gewinnt die Wand. Durchgehende Impulse berühren jede Gegner-ID nur einmal. */
function advanceFlight(p,next){
  const {d,inst,st,style}=p;
  const [ox,oy,oz]=flightPoint(p,p.s),[ex,ey,ez]=flightPoint(p,next);
  const len=Math.hypot(ex-ox,ey-oy,ez-oz);
  const dir=[(ex-ox)/len,(ey-oy)/len,(ez-oz)/len];
  const wall=rayVoxel(ox,oy,oz,...dir,len);
  let stop=wall?wall.t:len,blocked=!!wall;
  if(inst){
    const hits=[];
    for(const e of enemies){
      if(e.dead||p.seen.includes(e.id))continue;
      const t=rayEnemy(e,ox,oy,oz,...dir,.05);
      if(t>=0&&t<stop)hits.push({e,t});
    }
    hits.sort((a,b)=>a.t-b.t);
    const info={ox,oy,oz,dir,inst,d,st,distance:p.s,wallT:hits.length?hits[0].t:stop};
    const vs=mod('hitscanPvp',0,info);
    if(vs){
      flightMarker(p.salvo,vs);
      stop=info.stop;blocked=true;
    }else{
      for(const {e,t} of hits){
        if(e.dead)continue;
        p.seen.push(e.id);
        flightEnemy(p,e,dir,ox+dir[0]*t,oy+dir[1]*t,oz+dir[2]*t,p.s+(next-p.s)*t/len);
        if(p.seen.length>=(d.pierce||1)){stop=t;blocked=true;break;}
      }
    }
  }
  const x=ox+dir[0]*stop,y=oy+dir[1]*stop,z=oz+dir[2]*stop;
  if(wall&&stop===wall.t){
    flightFlare(wall,style,x,y,z);
    if(inst)bulletHitBlock(wall,x,y,z,inst,p.salvo);
  }
  const done=blocked||next>=d.range;
  if(done&&inst)fire('flightEnd',inst,{x,y,z,blocked},st);
  if(!p.s||done){
    let start=[ox,oy,oz];
    if(!p.s&&inst&&stop>=.75){
      const m=W.muzzle;
      if(W.zoom<.85&&Math.hypot(m[0]-ox,m[1]-oy,m[2]-oz)<1.6&&lineOfSight(ox,oy,oz,...m))start=m;
      else start=[ox+dir[0]*.45-upV[0]*.08,oy+dir[1]*.45-upV[1]*.08,oz+dir[2]*.45-upV[2]*.08];
    }
    addTracer(...start,x,y,z,style.col,style.width,.085);
  }
  p.s=next;
  return !done;
}
function updateFlights(dt){
  if(!(dt>0))return;
  let keep=0;
  for(const p of flights){
    const next=Math.min(p.d.range,p.s+dt*(p.d.range-FLIGHT_NEAR)/p.style.span);
    // Auch bei einem langen Frame folgt die Kollisionsprüfung dem Bogen.
    let alive=true;
    while(alive&&p.s<next)alive=advanceFlight(p,Math.min(next,p.s+6));
    if(!flights.length)return; // synchrones Rundenende aus dem Treffer-Hook
    if(alive)flights[keep++]=p;
  }
  flights.length=keep;
}
/* Fremde Impulse sind rein optisch. Sie prüfen nur die Voxel und können weder
   Treffer melden noch Blöcke verändern. Ältere shot-Pakete bleiben statische Spuren. */
function replayFlight({l,f}){
  if(NET.headless||l.length<6||l.length>72||l.length%6||!l.every(Number.isFinite))return;
  const d=WEAPONS[f];
  for(let i=0;i<l.length&&flights.length<128;i+=6){
    const x=l[i],y=l[i+1],z=l[i+2],dx=l[i+3]-x,dy=l[i+4]-y,dz=l[i+5]-z;
    const len=Math.hypot(dx,dy,dz);
    if(Math.abs(len-FLIGHT_NEAR)>.025){
      // Direkte Verbindungen zwischen Effektpunkten tragen ebenfalls eine Spurfarbe.
      if(len>0&&len<=d.range)addTracer(x,y,z,l[i+3],l[i+4],l[i+5],FLIGHT[f].col,FLIGHT[f].width,.15);
      continue;
    }
    const p={x,y,z,dir:[dx/len,dy/len,dz/len],d,style:FLIGHT[f],s:0};
    if(advanceFlight(p,FLIGHT_NEAR))flights.push(p);
    if(!i)sfxAt(d.sfx,x,y,z,.7);
  }
}
on('draw',()=>{
  for(const p of flights){
    const tip=flightPoint(p,p.s),{tail,width,col}=p.style;
    if(!sphereVisible(...tip,tail))continue;
    const mid=flightPoint(p,p.s-tail*.36);
    segBox(batGlow,...flightPoint(p,p.s-tail),...mid,width*.55,col,1);
    segBox(batGlow,...mid,...tip,width,col,1);
    const size=width*2.1;
    boxAA(batGlow,...tip,size,size,size,[1,1,.94],1);
  }
});
