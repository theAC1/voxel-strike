/* Fundstücke: eigene Voxel-Modelle und dazu erzeugte Icon-Silhouetten.
   Teile wie in WEAPONS[id].model: [vor, rechts, hoch, breite, höhe, länge, farbe].
   Farben: w Griff, d dunkel, m Metall, a Seltenheit, g leuchtend (Plasma, emissiv). */
const DISCOVERY_ART=(()=>{
  const B=(x,y,z,w,h,d,k)=>[x,y,z,w,h,d,k];
  const ring=(cx,cz,r,n,s,k,from=0,to=Math.PI*2,y=0)=>{const o=[];
    for(let i=0;i<n;i++){const a=from+(to-from)*i/(n-(to-from>=6.28?0:1));o.push(B(cx+Math.cos(a)*r,y,cz+Math.sin(a)*r,s,s,s,k));}return o;};
  const grip=(x=-.06,k='w')=>[B(x,0,-.10,.05,.15,.07,k),B(x+.01,0,-.185,.055,.025,.08,'d')];
  const models={
    /* Splitterchor: dunkler Resonanzkörper, gefächerte Kristallnadeln, drei Stimmringe */
    thorn:[B(.02,0,.01,.07,.08,.30,'d'),B(-.16,0,.0,.06,.10,.10,'m'),...grip(-.07),
      B(.30,0,.05,.02,.02,.34,'g'),B(.25,0,.09,.018,.018,.26,'g'),B(.25,0,.01,.018,.018,.26,'g'),
      B(.21,.03,.07,.016,.016,.20,'g'),B(.21,-.03,.07,.016,.016,.20,'g'),B(.47,0,.05,.012,.012,.06,'a'),
      B(.12,0,.05,.10,.10,.02,'a'),B(.18,0,.05,.085,.085,.018,'a'),B(.24,0,.05,.07,.07,.016,'a')],
    /* Irrlicht: offene Laterne mit drei schwebenden Leuchtkugeln */
    swarm:[B(0,0,0,.08,.07,.26,'m'),B(.15,0,.02,.05,.13,.03,'d'),B(.15,0,.02,.13,.05,.03,'d'),...grip(-.05),
      B(.30,0,.10,.055,.055,.055,'g'),B(.36,.06,-.01,.045,.045,.045,'g'),B(.26,-.06,-.03,.04,.04,.04,'g'),
      ...ring(.29,.02,.10,8,.018,'a'),B(-.13,0,.03,.05,.05,.05,'a')],
    /* Orbitalbogen: Halbmondbogen über dem Lauf, Leuchtsehne quer */
    arc:[B(0,0,0,.06,.06,.34,'d'),...grip(-.06),...ring(.12,.02,.17,11,.035,'a',-Math.PI*.42,Math.PI*.42),
      B(.12,0,.02,.012,.30,.012,'g'),B(.27,0,.02,.04,.04,.04,'g'),B(-.17,0,.0,.05,.08,.06,'m')],
    /* Erzstrom: wuchtiger Block, Erzschacht oben, glühende Kühlrippen */
    heavy:[B(.04,0,0,.13,.15,.46,'d'),B(.36,0,.01,.09,.09,.20,'m'),B(.48,0,.01,.06,.06,.04,'g'),
      B(-.02,0,.13,.11,.10,.16,'w'),B(-.02,0,.19,.08,.03,.12,'a'),...grip(-.10),B(.10,0,-.11,.05,.10,.06,'d'),
      B(.10,.07,.02,.006,.10,.03,'g'),B(.17,.07,.02,.006,.10,.03,'g'),B(.24,.07,.02,.006,.10,.03,'g'),
      B(.10,-.07,.02,.006,.10,.03,'g'),B(.17,-.07,.02,.006,.10,.03,'g'),B(.24,-.07,.02,.006,.10,.03,'g'),B(-.26,0,.0,.08,.12,.10,'m')],
    /* Glutkern: kurze Pistole mit freiliegender Glutkugel im Käfig */
    spark:[B(.06,0,.04,.055,.05,.22,'m'),B(.20,0,.04,.04,.04,.06,'a'),...grip(-.03),
      B(-.02,0,.05,.075,.075,.075,'g'),B(-.02,0,.10,.09,.012,.012,'d'),B(-.02,0,.0,.09,.012,.012,'d'),
      B(-.02,.045,.05,.012,.09,.012,'d'),B(-.02,-.045,.05,.012,.09,.012,'d'),B(.235,0,.04,.02,.02,.02,'g')],
    /* Sonnenfächer: Halbrad aus Strahlenklingen vor dem Griff */
    caster:[B(0,0,0,.07,.07,.24,'m'),...grip(-.05),B(.13,0,.02,.06,.06,.06,'g'),
      ...[-.9,-.45,0,.45,.9].flatMap((a,i)=>{const c=Math.cos(a),s=Math.sin(a);
        return [B(.13+c*.11,0,.02+s*.11,.02,.02+Math.abs(s)*.03,.06+c*.04,i%2?'a':'d'),B(.13+c*.19,0,.02+s*.19,.025,.025,.025,'g')];}),
      B(-.15,0,.02,.04,.10,.04,'a')],
    /* Klettstern: kompakte Kugel mit Haftstacheln in alle Richtungen */
    spike:[B(0,0,0,.14,.14,.14,'d'),B(0,0,0,.16,.10,.10,'m'),B(0,0,0,.10,.16,.10,'m'),B(0,0,0,.10,.10,.16,'m'),
      B(0,0,0,.06,.17,.06,'g'),
      ...[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1],[.7,.7,0],[-.7,.7,0],[.7,-.7,0],[-.7,-.7,0],[.7,0,.7],[-.7,0,-.7],[0,.7,.7],[0,-.7,-.7]]
        .flatMap(([x,y,z])=>[B(x*.12,y*.12,z*.12,.03,.03,.03,'a'),B(x*.16,y*.16,z*.16,.018,.018,.018,'g')])],
    /* Gezeitenhammer: langer Schaft, Wellenkopf mit Leuchtband */
    maul:[B(-.04,0,-.02,.04,.04,.56,'w'),B(-.30,0,-.02,.055,.055,.05,'a'),B(.30,0,.0,.17,.24,.14,'d'),
      B(.30,0,.0,.18,.05,.15,'g'),B(.39,0,.07,.13,.06,.05,'m'),B(.39,0,-.07,.13,.06,.05,'m'),
      B(.43,0,.0,.11,.04,.03,'g'),B(.20,0,.0,.07,.20,.04,'a'),B(.14,0,-.02,.05,.05,.06,'m')],
    /* Dreiklang: drei gestapelte Kurzläufe, jeder mit Leuchtspitze */
    burst:[B(.02,0,.0,.07,.16,.12,'d'),...grip(-.05),
      ...[.06,0,-.06].flatMap((z,i)=>[B(.16,0,z+.03,.04,.035,.18-i*.02,'m'),B(.26-i*.01,0,z+.03,.03,.03,.02,'g')]),
      B(-.08,0,.03,.03,.14,.03,'a')],
    /* Störfunke: Stimmgabel mit zuckendem Funken zwischen den Zinken */
    disrupt:[B(0,0,0,.06,.06,.22,'m'),...grip(-.05),B(.13,0,.02,.06,.14,.04,'d'),
      B(.26,0,.075,.03,.03,.24,'a'),B(.26,0,-.035,.03,.03,.24,'a'),
      B(.30,0,.02,.02,.08,.02,'g'),B(.36,0,.035,.016,.03,.016,'g'),B(.24,0,.0,.016,.03,.016,'g'),B(-.14,0,.02,.04,.04,.06,'g')],
    /* Prismenecho: Treppenprisma, nach vorne verjüngt, Lichtflächen dazwischen */
    prism:[B(-.02,0,.0,.10,.12,.14,'d'),...grip(-.07),
      B(.12,0,.02,.09,.10,.06,'a'),B(.17,0,.02,.07,.11,.02,'g'),B(.22,0,.02,.07,.08,.06,'m'),
      B(.27,0,.02,.05,.09,.02,'g'),B(.31,0,.02,.04,.05,.06,'a'),B(.355,0,.02,.025,.025,.03,'g'),
      B(-.02,0,.07,.04,.04,.10,'g')]
  };
  /* Icon-Farben je Fund, damit jede Silhouette auch ohne Form erkennbar ist. */
  const tints={
    thorn:{w:'#3a2f4f',d:'#221a33',m:'#5a4d73',a:'#c9a4ff',g:'#e9d6ff'},
    swarm:{w:'#2d4436',d:'#1a2a22',m:'#4f6e5c',a:'#9fffc7',g:'#d6ffe6'},
    arc:{w:'#3c3a2a',d:'#24231a',m:'#6a6650',a:'#ffd86b',g:'#fff4c2'},
    heavy:{w:'#7a4a24',d:'#2a2420',m:'#5b524a',a:'#ff9a3c',g:'#ffcf8a'},
    spark:{w:'#4a2a22',d:'#2a1a16',m:'#7a5a4e',a:'#ff6a3d',g:'#ffb38a'},
    caster:{w:'#4d3a1a',d:'#2e2412',m:'#8a7240',a:'#ffc23d',g:'#fff0a8'},
    spike:{w:'#2a3a24',d:'#1c2618',m:'#526b48',a:'#b8ff4a',g:'#eaffb0'},
    maul:{w:'#2a3a4a',d:'#16222e',m:'#4a6a86',a:'#4ad8ff',g:'#bff4ff'},
    burst:{w:'#3a2440',d:'#22152a',m:'#6a4a76',a:'#ff5ad8',g:'#ffc2f2'},
    disrupt:{w:'#24304a',d:'#151c2e',m:'#4a5a86',a:'#6a8cff',g:'#c8d6ff'},
    prism:{w:'#33333d',d:'#1e1e26',m:'#6a6a7a',a:'#7affea',g:'#ffffff'}
  };
  return {models,tints};
})();

function discoveryModel(id){
  const m=DISCOVERY_ART.models[id];
  return m?m.map(p=>p.slice()):null;
}

/* Seitenansicht des Modells als SVG: vorne nach rechts, hoch nach oben, hintere Teile zuerst. */
function discoveryIconSVG(id){
  const m=DISCOVERY_ART.models[id],t=DISCOVERY_ART.tints[id];
  if(!m)return '';
  let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;
  for(const p of m){x0=Math.min(x0,p[0]-p[5]/2);x1=Math.max(x1,p[0]+p[5]/2);z0=Math.min(z0,p[2]-p[4]/2);z1=Math.max(z1,p[2]+p[4]/2);}
  const W=192,H=104,pad=10,s=Math.min((W-2*pad)/(x1-x0),(H-2*pad)/(z1-z0));
  const ox=(W-(x1-x0)*s)/2,oz=(H-(z1-z0)*s)/2,f=v=>Math.round(v*10)/10;
  const parts=m.slice().sort((a,b)=>(a[1]-a[3]/2)-(b[1]-b[3]/2)||(a[6]==='g')-(b[6]==='g'));
  let solid='',glow='';
  for(const p of parts){
    const x=ox+(p[0]-p[5]/2-x0)*s,y=oz+(z1-(p[2]+p[4]/2))*s,w=Math.max(1.5,p[5]*s),h=Math.max(1.5,p[4]*s);
    const r=`<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(Math.min(w,h)*.18)}" fill="${t[p[6]]||t.m}"`;
    if(p[6]==='g')glow+=r+'/>';
    else solid+=r+` stroke="#00000066" stroke-width="1"/>`+(p[6]==='a'||p[6]==='m'?`<rect x="${f(x+1)}" y="${f(y+1)}" width="${f(Math.max(0,w-2))}" height="${f(Math.min(2,h/3))}" fill="#ffffff2a"/>`:'');
  }
  const fid='dg-'+id;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" height="100%">`+
    `<defs><filter id="${fid}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.2" result="b"/>`+
    `<feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`+
    `<g stroke="#000" stroke-width="5" stroke-linejoin="round" opacity=".45">${solid.replace(/ stroke="#00000066" stroke-width="1"/g,'')}</g>`+
    `<g>${solid}</g><g filter="url(#${fid})">${glow}</g></svg>`;
}

function discoveryIcon(id){
  const icon=document.createElement('i');
  icon.className='equipment-icon discovery-icon';
  icon.setAttribute('aria-hidden','true');
  icon.dataset.discovery=id;
  const t=DISCOVERY_ART.tints[id];
  Object.assign(icon.style,{background:'none',backgroundImage:'none',mixBlendMode:'normal',position:'relative',
    filter:t?`drop-shadow(0 0 4px ${t.a}66)`:'none'});
  icon.innerHTML=discoveryIconSVG(id);
  const svg=icon.firstChild;
  if(svg&&svg.style)Object.assign(svg.style,{display:'block',width:'100%',height:'100%'});
  return icon;
}
