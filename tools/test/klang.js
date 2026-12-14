'use strict';
/* tools/test/alle.sh klang — Offline-Rendering des echten Effektwegs in Stereo. */
window.requestAnimationFrame=()=>0;
window.addEventListener('load',()=>setTimeout(async()=>{
  const lines=[],out=document.getElementById('__out'),rate=24000;
  /* Die virtuelle Uhr des Testläufers soll auf den Renderer warten. */
  const timer=setInterval(()=>{let sum=0;for(let i=0;i<5e5;i++)sum+=Math.sqrt(i);},2);
  const ok=(c,msg)=>{if(!c)throw Error(msg);};
  async function test(name,f){
    try{await f();lines.push('OK  '+name);}
    catch(e){lines.push('ERR '+name+' '+e.message+' '+e.stack.split('\n')[1]);}
    out.textContent=lines.join('\n');
  }
  const rms=(d,start=0,stop=d.length)=>{
    let sum=0;for(let i=Math.floor(start);i<stop;i++)sum+=d[i]*d[i];
    return Math.sqrt(sum/(stop-start));
  };
  async function render(play,mono=false){
    const oc=new OfflineAudioContext(2,rate*2,rate);
    /* Gleiche Einlaufzeit für den Kompressor, auch bei nahen Quellen. */
    AC={state:'running',currentTime:.45,sampleRate:rate,destination:oc.destination};
    for(const name of ['Gain','BiquadFilter','Delay','DynamicsCompressor','Oscillator','Buffer','BufferSource','StereoPanner']){
      if(!mono||name!=='StereoPanner')AC['create'+name]=oc['create'+name].bind(oc);
    }
    audioGraph();play();
    const b=await oc.startRendering(),l=b.getChannelData(0),r=b.getChannelData(1);
    return {l:rms(l),r:rms(r),tail:rms(r,.67*rate,.91*rate)};
  }
  state='playing';worldReady=true;SET.vol=.8;SET.mus=0;
  eyeX=eyeY=eyeZ=20.5;rightV.splice(0,3,1,0,0);viewDir.splice(0,3,0,0,-1);
  blocks.fill(0);
  const wall=(id,x=23)=>{blocks[bIdx(x,20,20)]=id;};
  const loss=()=>soundBarrier(26.5,20.5,20.5,6);
  await test('Wanddicke, Glas, Laub, Quellzelle und diagonale Kanten',()=>{
    wall(B.STONE,26);ok(loss()===0,'Quellzelle dämpft');
    wall(B.LEAF);const leaf=loss();wall(B.GLASS);const glass=loss();
    wall(B.STONE);const stone=loss();wall(B.STONE,24);
    ok(leaf>0&&leaf<glass&&glass<stone&&Math.abs(loss()-2)<1e-6,'Materialstärke');
    wall(0,24);wall(B.DOOR);const wood=loss();wall(B.SDOOR);
    ok(wood<stone&&stone<loss(),'Türen');
    blocks.fill(0);blocks[bIdx(21,21,21)]=B.STONE;
    ok(Math.abs(soundBarrier(23.5,23.5,23.5,Math.sqrt(27))-Math.sqrt(3))<1e-6,'Diagonale');
    blocks.fill(0);
  });
  await test('Richtung, Distanz, Höhenverlust, diffuser Nachhall und Mono',async()=>{
    let hz=290;
    SFX.probe=v=>tone('sine',hz,hz,.19,.32*v);
    const at=(x,mono)=>render(()=>sfxAt('probe',x,20.5,20.5),mono);
    const near=await at(26.5),left=await at(14.5),far=await at(59.5),mono=await at(26.5,true);
    ok(near.r>4*near.l&&left.l>4*left.r&&mono.r>0&&mono.l===mono.r,'Panorama');
    ok(far.r>0&&far.r<near.r*.4,'Distanz '+JSON.stringify({far,near}));
    wall(B.STONE);const muffled=await at(26.5);
    ok(muffled.r<near.r&&muffled.l/muffled.r>near.l/near.r*2&&muffled.tail>near.tail+.000001,'Reflexionen '+JSON.stringify({near,muffled}));
    hz=4800;const dull=await at(26.5);wall(0);const clear=await at(26.5);
    ok(dull.r/clear.r<muffled.r/near.r*.35,'Tiefpass');
    delete SFX.probe;
  });
  await test('Zwölf Untergründe, Türen, Fund und Kreaturen',async()=>{
    const names=[B.DIRT,B.GRASS,B.STONE,B.PLANK,B.METAL,B.GLASS,B.SNOW,B.MUD,B.SAND,B.WATER,B.CAP,B.LAVA].map(stepName);
    ok(new Set(names).size===12,'Zuordnung');
    for(const name of [...names,'doorOpen','doorClose','click','relicFind','call_crawler']){
      const d=await render(()=>sfx(name));
      ok(d.r>.0001&&d.r<.1,name+' Pegel '+d.r);
      ok(soundBus.live===0,name+' offene Stimmen '+soundBus.live);
    }
  });
  await test('Gewölbe, Untertauchen und Rückkehr ins Menü',async()=>{
    vaults=[{bb:[19,19,23,23],ytop:30,fy:18,rooms:[{x0:19,x1:23,z0:19,z1:23,y1:23}]}];
    resetPlayer(20.5,19,20.5);
    await render(()=>{
      updateAudioEnv();ok(reverbOn&&!soundBus.water,'Raum');
      P.headWater=true;AC.currentTime+=.15;
      updateAudioEnv();ok(!reverbOn&&soundBus.water,'Wasser');
      resetAudioEnv();ok(!soundBus.water&&!reverbOn,'Zurücksetzen');
    });
    vaults=[];P.headWater=false;
  });
  await test('Touch-Limit mit lokaler Reserve, stumm und ausser Reichweite',async()=>{
    SET.touchMode='on';
    const d=await render(()=>{
      SET.vol=0;sfx('relicFind');SET.vol=.8;sfxAt('explode',110,20,20);
      ok(!soundBus.live,'Stumme Quellen gestartet');
      for(let i=0;i<200;i++)sfxAt('explode',26,20,20);
      ok(soundBus.live===24,'Fernquellen '+soundBus.live);
      sfx('relicFind');ok(soundBus.live===32,'Stimmen '+soundBus.live);
    });
    ok(!soundBus.live&&d.r>0,'Freigabe');
  });
  await test('Schritt anderer Spieler nur bei neuer Phase und am Boden',async()=>{
    const o=newRemote(4,'Test');o.x=24;o.y=19;o.z=20;NET.players.set(o.id,o);
    blocks[bIdx(24,18,20)]=B.METAL;
    await render(()=>{
      remoteSteps();ok(!soundBus.live,'Start');
      o.phase=4;remoteSteps();remoteSteps();ok(soundBus.live===4,'Doppelt oder falsches Material');
      o.phase=8;o.y+=.7;remoteSteps();ok(soundBus.live===4,'Luft');
    });
    NET.players.clear();
  });
  await test('Ruhiges Musikmotiv und Antwort bleiben in der Biomskala',async()=>{
    for(let i=0;i<MUS_BIOME.length;i++){
      await render(()=>{
        musGraph();mu.tens=.15;P.biome=i;mu.bar=-1;
        for(let j=0;j<2;j++){
          musBar(j*3);
          for(let k=0;k<16;k++)musChimes(k,j*3+k*mu.sd,MUS_BIOME[i]);
        }
        const b=MUS_BIOME[i];
        ok(mu.log.length===11&&mu.log.every(q=>q.tr==='chime'&&b.sc.includes((q.m-b.root)%12)),'Biom '+i);
        musStop(1.5);
      });
    }
  });
  clearInterval(timer);
  out.textContent=lines.join('\n')+'\nJS-FEHLER:\n'+__err.join('\n');
},400));
