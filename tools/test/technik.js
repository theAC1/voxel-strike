/* Simulation, Sichtfeld, Instanzpuffer und WebGL-Renderpfade. Keine Echtzeit-FPS-Messung. */
window.addEventListener('load',()=>setTimeout(()=>{
  const out=[],check=(v,why)=>{if(!v)throw Error(why);};
  const T=(name,fn)=>{
    try{fn();out.push('OK  '+name);}
    catch(e){out.push('ERR '+name+' · '+e.message+' · '+e.stack.split('\n')[1]);}
  };
  const saved={requestAnimationFrame,tick,updateHUD,render,updateDRS};
  const old={...SET};
  let steps=0,draws=0,huds=0,seconds=0;
  const run=(hz,cap,mode='playing')=>{
    state=mode;steps=draws=huds=seconds=simAcc=hudElapsed=0;
    lastT=renderT=512;
    SET.fpsCap=cap;
    for(let i=1;i<=2*hz;i++)frame(512+2000*i/(2*hz));
  };
  try{
    window.requestAnimationFrame=()=>0;
    window.tick=dt=>{steps++;seconds+=dt;};
    window.render=a=>{check(a>=0&&a<=1,'Interpolation '+a);draws++;};
    window.updateHUD=()=>huds++;
    window.updateDRS=()=>{};
    for(const hz of [30,60,66,75,90,120,144,165])T('Simulation bei '+hz+' Hz',()=>{
      run(hz,60);
      check(steps===120&&Math.abs(seconds-2)<1e-7,steps+' Schritte in '+seconds+' s');
      check(draws===Math.min(60,hz)*2&&huds===draws,draws+' Bilder');
      run(hz,30);check(draws===60,'30er-Limit '+draws);
      run(hz,0);check(draws===hz*2,'unbegrenzt '+draws);
    });
    T('Im Hauptmenü keine unnötigen 3D-Bilder',()=>{
      showScreen('main');run(120,0,'menu');
      check(draws===0&&huds===0,'Verdeckte Bilder '+draws);
    });
    T('Solopause hält das Bild fest, neue Grösse und LAN werden weiter gezeichnet',()=>{
      const mode=NET.mode;
      try{
        NET.mode='solo';pausedFrame=false;
        run(60,60,'paused');
        check(draws===1&&huds===1,'Standbild '+draws);
        run(60,60,'paused');check(draws===0,'Wiederholt gezeichnet');
        onResize();run(60,60,'paused');check(draws===1,'Fehlendes Bild nach Drehen');
        NET.mode='host';run(60,60,'paused');check(draws===120,'LAN steht still');
      }finally{pausedFrame=false;NET.mode=mode;}
    });
  }finally{
    Object.assign(window,saved);Object.assign(SET,old);
    lastT=performance.now();renderT=hudElapsed=simAcc=0;state='menu';
  }
  T('Chunk-Grenzen, Priorität und Fortschritt ohne Restbudget',()=>{
    const pending=[...dirtyChunks],near=chunks[1+NCX];
    try{
      dirtyChunks.clear();
      markDirty(CH,CH);markDirty(CH-1,CH-1);
      const expected=[0,1,NCX,NCX+1].map(i=>chunks[i]);
      check(dirtyChunks.size===4&&expected.every(c=>dirtyChunks.has(c)&&c.dirty),'Vier Nachbarn, ohne Duplikate');
      check(meshSome(0,CH*1.5,CH*1.5)===3&&!near.dirty&&!dirtyChunks.has(near),'Nächster Chunk zuerst');
      markDirty(0,0);check(dirtyChunks.size===3,'Weltkante');
      markAllDirty();markAllDirty();
      check(dirtyChunks.size===chunks.length&&chunks.every(c=>c.dirty),'Kompletter Neuaufbau');
    }finally{
      dirtyChunks.clear();
      for(const c of chunks)c.dirty=false;
      for(const c of pending){c.dirty=true;dirtyChunks.add(c);}
    }
  });
  T('Weltshader beleuchtet alle sechs Blockseiten in der richtigen Farbe',()=>{
    // Pro Fläche ein Streifen mit derselben Grastextur. Nur der zur Lichtquelle
    // zeigende Streifen darf hellgrün werden. Auch die Ausgabe der GPU prüfen.
    const vertices=[];
    FACE.forEach((face,i)=>{
      for(const [x,y] of [[0,0],[1,0],[1,1],[0,1]])vertices.push(i+x,y,0,i,0,0,tileIndex('grass_top'),19);
    });
    const target=makeTarget(6,1),px=new Uint8Array(24),vbo=gl.createBuffer(),vao=makeChunkVAO(vbo);
    const u=progWorld.u;
    try{
      gl.bindFramebuffer(gl.FRAMEBUFFER,target.fb);
      gl.viewport(0,0,6,1);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);gl.disable(gl.DEPTH_TEST);
      gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
      gl.bufferData(gl.ARRAY_BUFFER,new Uint8Array(vertices),gl.STATIC_DRAW);
      setCommon(progWorld,{lightDir:[0,1,0],lightCol:[1,1,1],amb:[0,0,0],fog:[0,0,0],fogNear:10,fogFar:20},
        new Float32Array([1/3,0,0,0, 0,2,0,0, 0,0,1,0, -1,-1,0,1]));
      gl.uniform3f(u.uOrg,0,0,0);gl.uniform3f(u.uCam,0,0,0);
      gl.uniform1i(u.uLightN,0);gl.uniform4f(u.uFlash,0,0,0,0);
      gl.uniform1f(u.uWater,0);gl.uniform1f(u.uLamp,tileIndex('lamp'));
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D_ARRAY,texArray);gl.uniform1i(u.uTex,0);
      FACE.forEach(({n},i)=>{
        gl.uniform3fv(u.uSunDir,n);
        gl.drawElements(gl.TRIANGLES,36,gl.UNSIGNED_INT,0);
        gl.readPixels(0,0,6,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
        for(let j=0;j<6;j++){
          const [r,g,b]=px.subarray(j*4,j*4+3);
          check(i===j?g>120&&g>r&&r>b&&b>30:r+g+b<5,'Licht '+i+' · Fläche '+j+' · '+[r,g,b]);
        }
      });
      check(gl.getError()===gl.NO_ERROR,'WebGL-Fehler im Farbtest');
    }finally{
      gl.bindVertexArray(null);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.enable(gl.DEPTH_TEST);
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.deleteVertexArray(vao);gl.deleteBuffer(vbo);gl.deleteFramebuffer(target.fb);gl.deleteTexture(target.tex);
    }
  });
  T('Sichtvolumen mit acht Ecken pro Chunk gegengeprüft',()=>{
    const prev=chunks;let comparisons=0,inside=0;
    const rand=mulberry32(13481);
    try{
      chunks=prev.map(c=>({cx:c.cx,cz:c.cz,count:1,wcount:0}));
      SET.dist=200;
      for(let i=0;i<72;i++){
        eyeX=8+rand()*(WX-16);eyeY=rand()*WY;eyeZ=8+rand()*(WZ-16);
        const view=m4_mul(m4_rotZ(rand()-.5),m4_mul(m4_rotX(3*rand()-1.5),m4_mul(m4_rotY(rand()*2*Math.PI),m4_translate(-eyeX,-eyeY,-eyeZ))));
        const m=m4_mul(m4_perspective((26+rand()*86)*Math.PI/180,1.15+rand()*1.4,.06,460),view);
        collectVisChunks(m);
        check(_visChunks.every((c,i,l)=>!i||c._d2>=l[i-1]._d2),'Sortierung');
        const vis=new Set(_visChunks);
        for(const c of chunks){
          const cx=c.cx*CH,cz=c.cz*CH;
          if(Math.hypot(cx+CH/2-eyeX,cz+CH/2-eyeZ)>SET.dist+CH*1.5)continue;
          let outside=63;
          for(const x of [cx,cx+CH])for(const y of [-.2,WY])for(const z of [cz,cz+CH]){
            const clip=j=>m[j]*x+m[j+4]*y+m[j+8]*z+m[j+12];
            const w=clip(3)+.001;
            let code=0;
            for(let j=0;j<3;j++){
              if(clip(j)<-w)code|=1<<(2*j);
              if(clip(j)>w)code|=2<<(2*j);
            }
            outside&=code;
          }
          comparisons++;if(!outside)inside++;
          check(vis.has(c)===(outside===0),'Winkel '+i+' · Chunk '+cx+','+cz);
        }
      }
      check(comparisons>10000&&inside>1000&&inside<comparisons*.8,'Unvollständiger Vergleich');
    }finally{chunks=prev;_visChunks.length=0;SET.dist=old.dist;}
  });
  T('Dynamischer Puffer für 3700 Quader und ein Instanzaufruf',()=>{
    const b=batOpaque;b.n=0;
    for(let i=0;i<3700;i++)boxAA(b,i,2,-1,.5,.6,.7,[.4,.5,.7],1);
    check(b.n*4===236800&&b.a[b.n-BOX_STRIDE]===3699,'Instanzformat oder Pufferwachstum');
    const original=gl.drawElementsInstanced;
    let n=0,count=0;
    gl.drawElementsInstanced=function(...args){n++;count=args[4];return original.apply(this,args);};
    try{
      render(1);
      b.n=0;
      for(let i=0;i<3700;i++)boxAA(b,i,2,-1,.5,.6,.7,[.4,.5,.7],1);
      n=0;gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      setCommon(progEnt,computeEnv(),lastMVP);
      gl.uniform1f(progEnt.u.uMode,0);drawBatch(b);
      check(b.cap>=b.n&&n===1&&count===3700,'Aufrufe '+n+', Instanzen '+count);
      check(gl.getError()===gl.NO_ERROR,'WebGL nach Instanzdaten');
    }finally{gl.drawElementsInstanced=original;gl.bindVertexArray(null);b.n=0;}
  });
  T('Animierte Gegner und Leuchteffekte bleiben innerhalb ihrer Sichtgrenze',()=>{
    for(const type of Object.keys(ENEMY)){
      const e=makeEnemy(type,0,0,0,true,0),r=enemyRadius(e);
      for(let v=0;v<VARIANTS.length;v++)for(let i=0;i<8;i++){
        batOpaque.n=batGlow.n=0;
        Object.assign(e,{v,yaw:i*.77,phase:i*.8,atk:i%2,fuse:i*.1});drawEnemy(e,1);
        for(const b of [batOpaque,batGlow]){
          const a=b.a;
          for(let k=0;k<b.n;k+=BOX_STRIDE){
            let d=0;
            for(let j=0;j<3;j++){
              const p=k+j;
              d+=(Math.abs(a[p]-(j===1?e.hh*.5:0))+Math.abs(a[p+3])+Math.abs(a[p+6])+Math.abs(a[p+9]))**2;
            }
            check(d<=r*r,type+' · Variante '+v+' ausserhalb');
          }
        }
      }
    }
  });
  T('Gleiche Bildpixel mit und ohne Sichtprüfung beweglicher Modelle',()=>{
    const oldVisible=sphereVisible,w=256,h=132,ref=new Uint8Array(w*h*4),img=new Uint8Array(ref.length);
    const oldWorld={enemies,loot,particles,yaw,pitch,fovCur};
    const rnd=mulberry32(4302),types=Object.keys(ENEMY);
    try{
      SET.bloom=false;SET.steady=true;SET.dist=80;canvas.width=w;canvas.height=h;
      enemies=[];loot=[];particles=[];
      for(let i=0;i<64;i++){
        const a=i*Math.PI/32,r=5+rnd()*22,x=P.x+Math.cos(a)*r,y=P.y+rnd()*4-2,z=P.z+Math.sin(a)*r;
        const e=makeEnemy(types[i%types.length],x,y,z,!!(i%2),i%VARIANTS.length);
        e.yaw=a;e.phase=a;enemies.push(e);
        loot.push({id:i,x:x+1,y:y-2,z:z-3,k:'weapon',w:{id:'rifle',rar:i%4},age:2});
        addParticle(x-1,y,z,0,0,0,2,.5,[.8,.9,.2]);
      }
      const renderTo=buffer=>{
        render(1);
        gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,buffer);
        return batOpaque.n+batGlow.n+batShadow.n;
      };
      for(let i=0;i<6;i++){
        yaw=i*Math.PI/3;pitch=i*.12-.3;fovCur=30+i*12;
        window.sphereVisible=()=>true;
        const full=renderTo(ref);
        window.sphereVisible=oldVisible;
        const reduced=renderTo(img);
        check(full>0&&reduced<full*.72,'Keine Reduktion bei '+i);
        check(ref.every((x,j)=>img[j]===x),'Abweichendes Bild bei '+i);
      }
      check(gl.getError()===gl.NO_ERROR,'WebGL-Fehler beim Bildvergleich');
    }finally{
      window.sphereVisible=oldVisible;
      ({enemies,loot,particles,yaw,pitch,fovCur}=oldWorld);
      Object.assign(SET,old);onResize();
    }
  });
  T('Auflösungswechsel, Bloom, Tag und Nacht',()=>{
    try{
      for(const bloom of [true,false])for(const scale of [.5,.75,1]){
        SET.bloom=bloom;SET.scale=scale;G.dayT=scale>.5?.7:.15;onResize();render(.5);
        check(gl.getError()===gl.NO_ERROR,'GL-Fehler bei '+scale+' / '+bloom);
        check(!bloom?!post.ok:!post.ok||(post.w===canvas.width&&post.h===canvas.height),'veraltetes Ziel');
      }
    }finally{Object.assign(SET,old);onResize();}
  });
  $('__out').textContent=out.join('\n')+'\nJS-FEHLER:\n'+__err.join('\n');
},500));
