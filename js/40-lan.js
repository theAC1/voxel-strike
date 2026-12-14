'use strict';
/* ---------------- Android-Hotspot-LAN, Hardware/Netz-Check, Headless-Host, Auto-Suche & QR-Code ----------------
   - Eingebetteter HTTP- + WebSocket- + UDP-Server auf Android-APK (ohne PC/Node.js)
   - Hardware- & WLAN-Airtime-Checker mit 3-Stufen-Empfehlung (8–16 PvP in 2er-Stufen, Koop max. 6)
   - Dedizierter Headless-Host-Modus für Tablet / Zweithandy (ohne 3D-Ansicht, mit Live-Dashboard und QR-Code)
   - Standardkonformer QR-Code (ISO/IEC 18004 V2-L/V3-L) für Beitritt von jedem Gerät (Android, iOS, PC) */
const LAN={scanTimer:null,serving:false,lastPort:8080,dash:null,dashT:0,dimmed:false,lastBytes:0,lastSample:0,bps:0,diag:null};

function lanHasNative(){return typeof AndroidLan!=='undefined'&&AndroidLan&&typeof AndroidLan.available==='function'&&AndroidLan.available();}
function lanStopServing(){
  if(!LAN.serving)return;
  LAN.serving=false;
  try{AndroidLan.stopServer();}catch(e){console.warn('LAN-Server konnte nicht beendet werden',e);}
}

/* Gewählte Host-Optionen aus dem Mehrspieler-Menü auslesen */
function lanHostOpts(mode){
  const hl=!!(UI.mpHeadless&&UI.mpHeadless.checked);
  const rawMax=UI.mpPvpMax?+UI.mpPvpMax.value:12;
  const maxPlayers=mode==='vs'?clamp(Math.round(rawMax/2)*2,NET_PVP_MIN,NET_PVP_MAX):NET_COOP_MAX;
  if(UI.mpHzPref)NET.hzPref=+UI.mpHzPref.value||0;
  return {headless:hl,maxPlayers};
}

/* Vor hostGame(): auf Android-APK automatisch den eingebetteten Hotspot-Server starten */
function lanPrepareHost(mode,maxPlayers,headless){
  if(!lanHasNative())return null;
  try{
    const res=JSON.parse(AndroidLan.startServer(8080));
    if(!res||!res.ok)return {err:(res&&res.error)||'Lokaler Hotspot-Server konnte nicht gestartet werden.'};
    LAN.serving=true;LAN.lastPort=res.port||8080;
    const mp=clamp(maxPlayers||(mode==='vs'?12:NET_COOP_MAX),2,NET_PVP_MAX);
    if(typeof AndroidLan.setRoomConfig==='function'){
      AndroidLan.setRoomConfig(cleanName(SET.name),mode||'waves',mp,!!headless);
    }else AndroidLan.setRoomInfo(cleanName(SET.name),mode||'waves');
    return {addr:'127.0.0.1:'+LAN.lastPort,urls:res.urls||[]};
  }catch(e){
    lanStopServing();
    return {err:'Lokaler Serverfehler: '+(e&&e.message?e.message:e)};
  }
}

/* ---------- Hardware- & Netzwerk-Checker (Empfehlung in 3 Stufen / 2er-Schritten: 8..16 PvP, 6 Koop) ---------- */
function lanDiagnose(headless){
  const cores=navigator.hardwareConcurrency||4;
  const mem=navigator.deviceMemory||0;
  const mobile=isTouchDevice()||lanHasNative();
  const conn=navigator.connection||navigator.mozConnection||navigator.webkitConnection||null;
  const netType=(conn&&(conn.type||conn.effectiveType))||'';
  let urls=[];
  if(lanHasNative()){try{urls=JSON.parse(AndroidLan.getUrls());}catch(e){}}
  /* Typische Android-Hotspot-Subnets erkennen (192.168.43.x, 192.168.137.x, 192.168.x.1) */
  const likelyHotspot=lanHasNative()&&urls.some(u=>/192\.168\.(43|137)\.|192\.168\.\d+\.1:/.test(u));

  /* Punktewertung für CPU + Speicher + Modus + Netz */
  let score=0;
  if(cores>=8)score+=3;else if(cores>=6)score+=2;else if(cores>=4)score+=1;
  if(mem>=8)score+=2;else if(mem>=4)score+=1;
  if(!mobile)score+=3;
  if(headless)score+=3;
  if(likelyHotspot)score-=2;                                         /* Android-Hotspot-Chip limitiert oft bei 8–10 Clients */

  let tier=1,recPvp=8,recHz='60 Hz',tierName='Stufe 1 · Mobil / Hotspot',note='';
  if(score>=7){
    tier=3;recPvp=16;recHz='45–120 Hz';tierName='Stufe 3 · Router / Dedizierter Host';
    note=headless
      ?'Headless-Host spart 3D-GPU – bis 16 PvP-Spieler über WLAN-Router möglich.'
      :'Starke Hardware – über WLAN-Router sind bis 16 PvP-Spieler möglich.';
  }else if(score>=4){
    tier=2;recPvp=12;recHz='60–90 Hz';tierName='Stufe 2 · Starkes Gerät im WLAN';
    note=likelyHotspot
      ?'Hinweis: Android-Hotspots begrenzen oft auf 8–10 verbundene Geräte; für 12+ besser gemeinsamen WLAN-Router nutzen.'
      :'Gute Balance für WLAN-Airtime und flüssige 60–90 Hz.';
  }else{
    tier=1;recPvp=8;recHz='60 Hz';tierName='Stufe 1 · Kompakt / Hotspot';
    note=likelyHotspot
      ?'Optimal für Handy-Hotspot (WLAN-Airtime & Hotspot-Gerätelimit). Tipp: Tablet als Headless-Host erhöht auf Stufe 2–3.'
      :'Empfohlen für stabile 60 Hz auf diesem Gerät (Koop immer max. 6).';
  }
  const hwLabel=cores+' Kerne'+(mem?' · '+mem+' GB RAM':'')+(likelyHotspot?' · Hotspot':(netType?' · '+netType.toUpperCase():(mobile?' · Mobil':' · PC')));
  return {tier,tierName,recPvp,recHz,hwLabel,note,likelyHotspot};
}
function lanRenderCheck(applyRec){
  const box=UI.lanCheck;
  if(!box)return;
  const hl=!!(UI.mpHeadless&&UI.mpHeadless.checked);
  const d=lanDiagnose(hl);
  LAN.diag=d;
  if(applyRec&&UI.mpPvpMax&&!LAN.manualLimit)UI.mpPvpMax.value=String(d.recPvp);
  lanSummary();
  box.replaceChildren();
  const top=el('div','lan-check-top');
  top.append(el('span','lan-badge t'+d.tier,d.tierName),el('span','muted',d.hwLabel));
  const rec=el('div','lan-check-rec','Empfehlung: bis '+d.recPvp+' PvP-Spieler · '+d.recHz+' · Koop max. '+NET_COOP_MAX);
  const note=el('div','muted',d.note);
  box.append(top,rec,note);
}

/* ---------- Kompakter, standardkonformer QR-Code (Version 2-L / 3-L, Byte-Modus, Maske 0) ---------- */
function qrMakeMatrix(text){
  const bytes=[];
  for(let i=0;i<text.length;i++){const c=text.charCodeAt(i);bytes.push(c<128?c:63);}
  const ver=bytes.length<=32?2:(bytes.length<=53?3:0);
  if(!ver)return null;
  const N=ver===2?25:29,dataCW=ver===2?34:55,ecCW=ver===2?10:15,align=ver===2?18:22;

  const bits=[];
  const push=(v,len)=>{for(let i=len-1;i>=0;i--)bits.push((v>>i)&1);};
  push(4,4);push(bytes.length,8);
  for(const b of bytes)push(b,8);
  for(let i=0;i<4&&bits.length<dataCW*8;i++)bits.push(0);
  while(bits.length%8)bits.push(0);
  const cw=[];
  for(let i=0;i<bits.length;i+=8){let v=0;for(let j=0;j<8;j++)v=(v<<1)|bits[i+j];cw.push(v);}
  let pad=0;while(cw.length<dataCW){cw.push(pad++%2?0x11:0xec);}

  const exp=new Uint8Array(512),log=new Uint8Array(256);
  let x=1;
  for(let i=0;i<255;i++){exp[i]=x;log[x]=i;x<<=1;if(x&256)x^=0x11d;}
  for(let i=255;i<512;i++)exp[i]=exp[i-255];
  const mul=(a,b)=>a&&b?exp[log[a]+log[b]]:0;
  let gen=[1];
  for(let i=0;i<ecCW;i++){
    const next=new Array(gen.length+1).fill(0);
    for(let j=0;j<gen.length;j++){next[j]^=gen[j];next[j+1]^=mul(gen[j],exp[i]);}
    gen=next;
  }
  const rem=cw.concat(new Array(ecCW).fill(0));
  for(let i=0;i<dataCW;i++){
    const coef=rem[i];
    if(!coef)continue;
    for(let j=0;j<gen.length;j++)rem[i+j]^=mul(gen[j],coef);
  }
  const full=cw.concat(rem.slice(dataCW));
  const stream=[];
  for(const b of full)for(let i=7;i>=0;i--)stream.push((b>>i)&1);
  for(let i=0;i<7;i++)stream.push(0);

  const m=Array.from({length:N},()=>new Int8Array(N));
  const set=(r,c,dark)=>{if(r>=0&&r<N&&c>=0&&c<N)m[r][c]=dark?2:1;};
  const finder=(r0,c0)=>{
    for(let r=-1;r<=7;r++)for(let c=-1;c<=7;c++){
      if(r0+r<0||r0+r>=N||c0+c<0||c0+c>=N)continue;
      const on=(r>=0&&r<=6&&c>=0&&c<=6)&&(r===0||r===6||c===0||c===6||(r>=2&&r<=4&&c>=2&&c<=4));
      set(r0+r,c0+c,on);
    }
  };
  finder(0,0);finder(0,N-7);finder(N-7,0);
  for(let r=-2;r<=2;r++)for(let c=-2;c<=2;c++)set(align+r,align+c,Math.max(Math.abs(r),Math.abs(c))!==1);
  for(let i=8;i<N-8;i++){set(6,i,i%2===0);set(i,6,i%2===0);}
  set(4*ver+9,8,true);
  for(let i=0;i<9;i++){if(m[8][i]===0)m[8][i]=1;if(m[i][8]===0)m[i][8]=1;}
  for(let i=0;i<8;i++){if(m[8][N-1-i]===0)m[8][N-1-i]=1;if(m[N-1-i][8]===0)m[N-1-i][8]=1;}

  let bi=0,up=true;
  for(let col=N-1;col>0;col-=2){
    if(col===6)col--;
    for(let k=0;k<N;k++){
      const r=up?N-1-k:k;
      for(let d=0;d<2;d++){
        const c=col-d;
        if(m[r][c]!==0)continue;
        const bit=bi<stream.length?stream[bi++]:0;
        m[r][c]=(bit^(((r+c)&1)===0?1:0))?2:1;
      }
    }
    up=!up;
  }
  const fmt=0x77c4;
  const fbit=i=>(fmt>>(14-i))&1;
  const p1=[[8,0],[8,1],[8,2],[8,3],[8,4],[8,5],[8,7],[8,8],[7,8],[5,8],[4,8],[3,8],[2,8],[1,8],[0,8]];
  const p2=[[N-1,8],[N-2,8],[N-3,8],[N-4,8],[N-5,8],[N-6,8],[N-7,8],[8,N-8],[8,N-7],[8,N-6],[8,N-5],[8,N-4],[8,N-3],[8,N-2],[8,N-1]];
  for(let i=0;i<15;i++){const d=fbit(i)===1;set(p1[i][0],p1[i][1],d);set(p2[i][0],p2[i][1],d);}
  return m;
}
function qrCanvas(text,px){
  const m=qrMakeMatrix(text);
  if(!m)return null;
  const N=m.length,q=4,scale=Math.max(2,Math.floor((px||148)/(N+q*2))),sz=(N+q*2)*scale;
  const cv=document.createElement('canvas');
  cv.width=cv.height=sz;cv.className='lan-qr';
  const ctx=cv.getContext('2d');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,sz,sz);
  ctx.fillStyle='#0b1019';
  for(let r=0;r<N;r++)for(let c=0;c<N;c++)if(m[r][c]===2)ctx.fillRect((c+q)*scale,(r+q)*scale,scale,scale);
  return cv;
}

/* ---------- Einladungs-Anzeige (Pausenmenü + QR-Code) ---------- */
function lanGetUrls(){
  if(NET.online)return [onlineInvitation()];
  let urls=NET.invite.slice();
  if(lanHasNative()){
    try{const fresh=JSON.parse(AndroidLan.getUrls());if(Array.isArray(fresh)&&fresh.length)urls=fresh;}catch(e){}
  }
  return urls;
}
function lanRenderInvite(box){
  if(!box||NET.mode!=='host')return;
  const urls=lanGetUrls(),primary=urls[0]||'';
  const active=(NET.headless?0:1)+NET.players.size;
  box.replaceChildren();
  const wrap=el('div','lan-inv');
  const info=el('div','lan-inv-info');
  info.append(el('b','','Mitspieler einladen'));
  if(NET.online){
    info.append(onlineCode(),el('div','muted',NET.online.visible?'Öffentlicher Raum':'Privat · Wer den Code kennt, kann beitreten.'));
    const copy=el('button','btn btn-sm','Link kopieren');
    copy.onclick=async()=>{
      try{await navigator.clipboard.writeText(primary);copy.textContent='Kopiert';}
      catch{copy.replaceWith(el('code','',primary));}
    };
    info.append(copy);
  }else if(primary){
    info.append(el('div','muted','QR-Code scannen oder Adresse im Browser oder in der App öffnen.'));
    for(const u of urls)info.append(el('code','',u));
  }else{
    info.append(el('div','muted','Aktiviere deinen WLAN-Hotspot oder verbinde dich mit einem WLAN – die Adresse erscheint dann hier.'));
  }
  info.append(el('div','muted',active+' / '+NET.maxPlayers+' Spieler · '+(MODES[G.mode]?MODES[G.mode].name:G.mode)+' · '+NET.hzNow+' Hz'));
  wrap.append(info);
  if(primary){const cv=qrCanvas(primary,136);if(cv)wrap.append(cv);}
  box.append(wrap);
}

/* ---------- Dedizierter Headless-Server: Live-Dashboard (Tablet / Zweithandy) ---------- */
function lanBuildHeadlessDash(){
  if(LAN.dash)return LAN.dash;
  const d=el('div','hl-dash hidden');d.id='headlessDash';
  const top=el('header','hl-top');
  const title=el('div','hl-title');
  title.append(el('h1','','VOXEL STRIKE'),el('span','hl-pill','Server aktiv'));
  const acts=el('div','row');
  const bDim=el('button','btn btn-sm','Abdunkeln');bDim.type='button';
  const bStop=el('button','btn btn-sm btn-outline btn-error','Server beenden');bStop.type='button';
  acts.append(bDim,bStop);
  top.append(title,acts);

  const body=el('div','hl-grid');
  const left=el('div','hl-card hl-qr-card');
  const qrBox=el('div','hl-qr-box');qrBox.id='hlQrBox';
  const urlBox=el('div','hl-urls');urlBox.id='hlUrls';
  left.append(el('h3','','Beitreten'),qrBox,urlBox,
    el('p','muted'));

  const right=el('div','hl-card hl-main');
  const stats=el('div','hl-stats');stats.id='hlStats';
  const ctrl=el('div','row hl-ctrl');
  const hzSel=el('select','select select-sm');hzSel.id='hlHzSel';
  for(const [v,lbl] of [['0','Takt: Dynamisch (30–120 Hz)'],['30','Takt: Fest 30 Hz'],['60','Takt: Fest 60 Hz'],['90','Takt: Fest 90 Hz'],['120','Takt: Fest 120 Hz']]){
    const op=document.createElement('option');op.value=v;op.textContent=lbl;hzSel.append(op);
  }
  hzSel.addEventListener('change',()=>{
    NET.hzPref=+hzSel.value||0;
    if(NET.hzPref>0)NET.hzNow=clamp(NET.hzPref,NET_MIN_HZ,NET_MAX_HZ);
    sfx('ui');lanRefreshHeadlessDash();
  });
  const bAct=el('button','btn btn-sm btn-primary','Neue Runde');bAct.type='button';bAct.id='hlActBtn';
  bAct.addEventListener('click',()=>{
    sfx('ui');
    if(isVs())request('vsReset',{});
    else if(G.waveState==='inter')G.interT=.2;
  });
  ctrl.append(hzSel,bAct);
  const plist=el('div','hl-plist');plist.id='hlPlayers';
  const notice=el('div','hl-notice');notice.id='hlNotice';notice.setAttribute('role','status');
  right.append(el('h3','','Spieler & Verbindung'),stats,ctrl,plist,notice);

  body.append(left,right);
  const dimCurtain=el('div','hl-dim hidden');
  dimCurtain.append(el('div','','Server läuft weiter · Tippen zum Aufhellen'));
  dimCurtain.addEventListener('click',()=>{LAN.dimmed=false;dimCurtain.classList.add('hidden');});
  bDim.addEventListener('click',()=>{LAN.dimmed=true;dimCurtain.classList.remove('hidden');});
  bStop.addEventListener('click',quitRun);
  d.append(top,body,dimCurtain);
  document.body.append(d);
  LAN.dash=d;
  return d;
}
function lanShowHeadlessDash(show){
  const d=lanBuildHeadlessDash();
  d.classList.toggle('hidden',!show);
  LAN.dimmed=false;d.querySelector('.hl-dim').classList.add('hidden');
  $('hlNotice').textContent='';
  if(show){
    const sel=$('hlHzSel');if(sel)sel.value=String(NET.hzPref||0);
    LAN.dashT=0;LAN.lastSample=0;LAN.lastBytes=0;LAN.bps=0;
    lanRefreshHeadlessDash();
  }
}
function lanHeadlessBack(){
  if(LAN.dimmed)LAN.dash.querySelector('.hl-dim').click();
  else quitRun();
}
function lanHeadlessNotice(text){
  const note=$('hlNotice');
  if(!note||LAN.dash.classList.contains('hidden'))return false;
  note.textContent=text;
  clearTimeout(LAN.noticeT);
  LAN.noticeT=setTimeout(()=>note.textContent='',4200);
  return true;
}
on('over',()=>{if(NET.headless)lanShowHeadlessDash(false);});
function lanUpdateHeadlessDash(dt){
  LAN.dashT-=dt;
  if(LAN.dashT>0)return;
  LAN.dashT=.6;
  lanRefreshHeadlessDash();
}
function lanRefreshHeadlessDash(){
  if(!LAN.dash||LAN.dash.classList.contains('hidden'))return;
  const urls=lanGetUrls(),primary=urls[0]||'';
  const qrBox=$('hlQrBox'),urlBox=$('hlUrls');
  urlBox.nextElementSibling.textContent=NET.online?'Code unter Mehrspieler → Online eingeben.':'Im selben WLAN den Code scannen oder die Adresse öffnen.';
  if(qrBox&&qrBox._url!==primary){
    qrBox._url=primary;qrBox.replaceChildren();
    if(primary){const cv=qrCanvas(primary,184);if(cv)qrBox.append(cv);}
    else qrBox.append(el('div','muted','WLAN / Hotspot aktivieren …'));
  }
  if(urlBox){
    const sig=urls.join('|');
    if(urlBox._sig!==sig){
      urlBox._sig=sig;urlBox.replaceChildren();
      if(NET.online)urlBox.append(onlineCode());
      for(const u of urls)urlBox.append(el('code','',u));
      if(!urls.length)urlBox.append(el('span','muted','Keine Netzwerk-IP gefunden'));
    }
  }
  let dropped=null;
  if(lanHasNative()&&typeof AndroidLan.getStats==='function'){
    try{
      const st=JSON.parse(AndroidLan.getStats());
      dropped=st.dropped|0;
      const b=st.bytes||0,now=performance.now(),dt=now-LAN.lastSample;
      if(LAN.lastSample&&dt>=120&&b>=LAN.lastBytes)LAN.bps=Math.round((b-LAN.lastBytes)*1000/dt);
      if(!LAN.lastSample||dt>=120){LAN.lastBytes=b;LAN.lastSample=now;}
    }catch(e){}
  }
  const stBox=$('hlStats');
  if(stBox){
    const mkStat=(lbl,val)=>{const s=el('div','hl-stat');s.append(el('small','',lbl),el('b','',val));return s;};
    const modeName=MODES[G.mode]?MODES[G.mode].name:G.mode;
    stBox.replaceChildren(
      mkStat('Spieler',NET.players.size+' / '+NET.maxPlayers),
      mkStat('Modus',modeName+(rule('waves')?' · W'+G.wave:'')),
      mkStat('Taktrate',(NET.hz||NET.hzNow)+' Hz'+(NET.hzPref===0?' (Auto)':'')),
      dropped===null?mkStat('Sendepuffer',Math.ceil((NET.ws?.bufferedAmount||0)/1024)+' KiB'):
        mkStat('Gesendet',Math.round(LAN.bps/1024)+' KiB/s'+(dropped?' · '+dropped+' verworfen':''))
    );
  }
  const bAct=$('hlActBtn');
  if(bAct){
    bAct.classList.toggle('hidden',!isVs()&&!(rule('waves')&&G.waveState==='inter'));
    bAct.textContent=isVs()?'Neue Runde':'Welle starten';
  }
  const pl=$('hlPlayers');
  if(pl){
    if(!NET.players.size){
      pl.replaceChildren(el('p','muted','Warte auf Mitspieler …'));
    }else{
      const rows=[...NET.players.values()].map(o=>isVs()
        ?[o.name,VS.kills[o.id]|0,VS.deaths[o.id]|0,(o.fl&2)?'Respawn':Math.ceil(o.hp)+' %']
        :[o.name,o.score|0,o.kills|0,(o.fl&2)?'Am Boden':Math.ceil(o.hp)+' %']);
      rows.sort((a,b)=>b[1]-a[1]);
      pl.replaceChildren(makeTable(isVs()?['Spieler','Kills','Tode','Status']:['Spieler','Punkte','Kills','Status'],rows));
    }
  }
}

/* ---------- Automatische LAN-Suche auf Android-APK ---------- */
function lanRenderRooms(list){
  const box=UI.lanRooms;
  if(!box)return;
  if(!list||!list.length){
    box.replaceChildren(el('div','muted',lanHasNative()
      ?'Suche nach Partien im WLAN und Hotspot …'
      :location.protocol.startsWith('http')?'Die aktuelle Serveradresse ist eingetragen.':'Die Adresse steht beim Host im Pausenmenü.'));
    return;
  }
  box.replaceChildren();
  for(const r of list){
    const row=el('div','lan-room'),meta=el('div');
    const mn=has(MODES,r.mode)?MODES[r.mode].name:r.mode;
    const lim=r.max?' / '+r.max:'';
    const tag=r.headless?' · Server':'';
    meta.append(el('b','',cleanName(r.name)+' · '+mn+tag),el('span','muted',r.addr+' · '+(r.players|0)+lim+' Spieler'));
    const btn=el('button','btn btn-primary btn-xs','Beitreten');
    btn.type='button';
    btn.addEventListener('click',()=>{
      sfx('ui');
      UI.mpAddr.value=r.addr;
      if(r.mode==='vs')joinGame();else openClassScreen('join',r.mode);
    });
    row.append(meta,btn);
    box.append(row);
  }
}
function lanStartScan(){
  UI.btnHostLoad.disabled=!latestSave(true);
  UI.btnHostLoad.title=UI.btnHostLoad.disabled?'Noch kein LAN-Spielstand verfügbar':'Letzte gespeicherte Welt hosten';
  lanRenderRooms([]);
  lanRenderCheck(true);
  if(ONLINE.on||!lanHasNative())return;
  try{AndroidLan.startScan();}catch(e){}
  if(LAN.scanTimer)clearInterval(LAN.scanTimer);
  LAN.scanTimer=setInterval(()=>{
    try{lanRenderRooms(JSON.parse(AndroidLan.getDiscovered()));}catch(e){}
  },1200);
}
function lanStopScan(){
  if(LAN.scanTimer){clearInterval(LAN.scanTimer);LAN.scanTimer=null;}
  if(lanHasNative()){try{AndroidLan.stopScan();}catch(e){}}
}

function lanSummary(){
  if(UI.lanSummary)UI.lanSummary.textContent='Koop '+NET_COOP_MAX+'  ·  Arena '+UI.mpPvpMax.value+
    (UI.mpHeadless.checked?'  ·  Nur Server':'');
}
function lanEnhanceUI(){
  if(lanHasNative()){
    UI.mpHostHint.textContent='Aktiviere deinen Hotspot oder nutze ein gemeinsames WLAN. Den QR-Code findest du im Pausenmenü.';
  }else if(location.protocol.startsWith('http')){
    UI.mpHostHint.textContent='Im selben WLAN können andere über die Adresse oder den QR-Code im Pausenmenü beitreten.';
  }
  UI.mpHeadless.addEventListener('change',()=>lanRenderCheck(true));
  UI.mpPvpMax.addEventListener('change',()=>{LAN.manualLimit=true;lanSummary();});
  UI.mpHzPref.addEventListener('change',()=>{NET.hzPref=+UI.mpHzPref.value||0;});
  UI.lanExtra.addEventListener('toggle',()=>{
    const box=UI.lanExtra.parentElement;
    if(UI.lanExtra.open)box.scrollTop=box.scrollHeight;
    else box.scrollTop=0;
  });
  UI.mpAddr.addEventListener('keydown',e=>{
    if(e.key==='Enter'&&!e.isComposing){e.preventDefault();UI.btnJoin.click();}
  });
}

on('start',()=>{
  lanStopScan();
  if(NET.mode==='host'&&!NET.online&&lanHasNative()){
    try{
      if(typeof AndroidLan.setRoomConfig==='function')AndroidLan.setRoomConfig(cleanName(SET.name),G.mode,NET.maxPlayers,NET.headless);
      else AndroidLan.setRoomInfo(cleanName(SET.name),G.mode);
    }catch(e){}
  }
});

window.addEventListener('load',()=>{
  lanEnhanceUI();
  const origShow=window.showScreen;
  if(typeof origShow==='function'){
    window.showScreen=function(name){
      origShow(name);
      if(name==='multi'){
        lanStartScan();
        if(ONLINE.on)selectNetwork(true);
      }
      else{lanStopScan();stopRoomList();}
    };
  }
});
