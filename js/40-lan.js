'use strict';
/* ---------------- Android-Hotspot-LAN, Auto-Suche & QR-Code-Einladung ----------------
   Auf Android (APK) stellt window.AndroidLan einen eingebetteten HTTP- + WebSocket-Server
   sowie UDP-LAN-Erkennung bereit – komplett ohne PC, Node.js oder Internet.
   Alle Geräte im selben WLAN/Hotspot (Android-APK, Android-Browser, iPhone, Laptop)
   können über den QR-Code oder die 1-Tipp-LAN-Suche direkt beitreten. */
const LAN={scanTimer:null,lastPort:8080};

function lanHasNative(){return typeof AndroidLan!=='undefined'&&AndroidLan&&typeof AndroidLan.available==='function'&&AndroidLan.available();}

/* Vor hostGame(): auf Android-APK automatisch den eingebetteten Hotspot-Server starten */
function lanPrepareHost(mode){
  if(!lanHasNative())return null;
  try{
    const res=JSON.parse(AndroidLan.startServer(8080));
    if(!res||!res.ok)return {err:(res&&res.error)||'Lokaler Hotspot-Server konnte nicht gestartet werden.'};
    LAN.lastPort=res.port||8080;
    AndroidLan.setRoomInfo(cleanName(SET.name),mode||'waves');
    return {addr:'127.0.0.1:'+LAN.lastPort,urls:res.urls||[]};
  }catch(e){
    return {err:'Lokaler Serverfehler: '+(e&&e.message?e.message:e)};
  }
}

/* ---------- Kompakter, standardkonformer QR-Code (Version 2-L / 3-L, Byte-Modus, Maske 0) ---------- */
function qrMakeMatrix(text){
  const bytes=[];
  for(let i=0;i<text.length;i++){const c=text.charCodeAt(i);bytes.push(c<128?c:63);}
  const ver=bytes.length<=32?2:(bytes.length<=53?3:0);
  if(!ver)return null;
  const N=ver===2?25:29,dataCW=ver===2?34:55,ecCW=ver===2?10:15,align=ver===2?18:22;

  /* Bitstrom: Mode 0100 (Byte), Länge (8 Bit), Daten, Terminator, Padding 0xEC/0x11 */
  const bits=[];
  const push=(v,len)=>{for(let i=len-1;i>=0;i--)bits.push((v>>i)&1);};
  push(4,4);push(bytes.length,8);
  for(const b of bytes)push(b,8);
  for(let i=0;i<4&&bits.length<dataCW*8;i++)bits.push(0);
  while(bits.length%8)bits.push(0);
  const cw=[];
  for(let i=0;i<bits.length;i+=8){let v=0;for(let j=0;j<8;j++)v=(v<<1)|bits[i+j];cw.push(v);}
  let pad=0;while(cw.length<dataCW){cw.push(pad++%2?0x11:0xec);}

  /* GF(256) Reed-Solomon Fehlerkorrektur (Polynom 0x11d) */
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
  for(let i=0;i<7;i++)stream.push(0);                                /* Remainder-Bits für V2/V3 */

  const m=Array.from({length:N},()=>new Int8Array(N));               /* 0=frei, 1=weiss, 2=schwarz */
  const set=(r,c,dark)=>{if(r>=0&&r<N&&c>=0&&c<N)m[r][c]=dark?2:1;};
  const finder=(r0,c0)=>{
    for(let r=-1;r<=7;r++)for(let c=-1;c<=7;c++){
      if(r0+r<0||r0+r>=N||c0+c<0||c0+c>=N)continue;
      const on=(r>=0&&r<=6&&c>=0&&c<=6)&&(r===0||r===6||c===0||c===6||(r>=2&&r<=4&&c>=2&&c<=4));
      set(r0+r,c0+c,on);
    }
  };
  finder(0,0);finder(0,N-7);finder(N-7,0);
  /* Alignment-Muster */
  for(let r=-2;r<=2;r++)for(let c=-2;c<=2;c++){
    set(align+r,align+c,Math.max(Math.abs(r),Math.abs(c))!==1);
  }
  /* Timing-Linien */
  for(let i=8;i<N-8;i++){set(6,i,i%2===0);set(i,6,i%2===0);}
  set(4*ver+9,8,true);                                               /* Dark Module */
  /* Format-Plätze reservieren */
  for(let i=0;i<9;i++){if(m[8][i]===0)m[8][i]=1;if(m[i][8]===0)m[i][8]=1;}
  for(let i=0;i<8;i++){if(m[8][N-1-i]===0)m[8][N-1-i]=1;if(m[N-1-i][8]===0)m[N-1-i][8]=1;}

  /* Daten im Zickzack schreiben + Maske 0 ((r+c)%2===0) */
  let bi=0,up=true;
  for(let col=N-1;col>0;col-=2){
    if(col===6)col--;
    for(let k=0;k<N;k++){
      const r=up?N-1-k:k;
      for(let d=0;d<2;d++){
        const c=col-d;
        if(m[r][c]!==0)continue;
        const bit=bi<stream.length?stream[bi++]:0;
        const dark=bit^(((r+c)&1)===0?1:0);
        m[r][c]=dark?2:1;
      }
    }
    up=!up;
  }
  /* Format-Bits (EC Level L = 01, Maske 0 = 000 -> 0x77C4) */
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
  const N=m.length,q=2,scale=Math.max(2,Math.floor((px||148)/(N+q*2))),sz=(N+q*2)*scale;
  const cv=document.createElement('canvas');
  cv.width=cv.height=sz;cv.className='lan-qr';
  const ctx=cv.getContext('2d');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,sz,sz);
  ctx.fillStyle='#0b1019';
  for(let r=0;r<N;r++)for(let c=0;c<N;c++)if(m[r][c]===2)ctx.fillRect((c+q)*scale,(r+q)*scale,scale,scale);
  return cv;
}

/* ---------- Einladungs-Anzeige (Pausenmenü + QR-Code) ---------- */
function lanRenderInvite(box){
  if(!box||NET.mode!=='host')return;
  let urls=NET.invite.slice();
  if(lanHasNative()){
    try{
      const fresh=JSON.parse(AndroidLan.getUrls());
      if(Array.isArray(fresh)&&fresh.length)urls=fresh;
    }catch(e){}
  }
  const primary=urls[0]||'';
  box.replaceChildren();
  const wrap=el('div','lan-inv');
  const info=el('div','lan-inv-info');
  info.append(el('b','','Mitspieler einladen (Hotspot / WLAN)'));
  if(primary){
    info.append(el('div','muted','QR-Code mit jedem Handy (Android/iPhone) scannen oder Adresse im Browser bzw. in der App öffnen:'));
    for(const u of urls)info.append(el('code','',u));
  }else{
    info.append(el('div','muted','Aktiviere deinen WLAN-Hotspot oder verbinde dich mit einem WLAN – die Adresse erscheint dann hier.'));
  }
  info.append(el('div','muted',(1+NET.players.size)+' Spieler verbunden · Modus: '+(MODES[G.mode]?MODES[G.mode].name:G.mode)));
  wrap.append(info);
  if(primary){
    const cv=qrCanvas(primary,136);
    if(cv)wrap.append(cv);
  }
  box.append(wrap);
}

/* ---------- Automatische LAN-Suche auf Android-APK ---------- */
function lanRenderRooms(list){
  const box=UI.lanRooms;
  if(!box)return;
  if(!list||!list.length){
    box.replaceChildren(el('div','muted',lanHasNative()
      ?'Suche nach Spielen im WLAN / Hotspot … (oder Adresse direkt eingeben)'
      :'Tipp: Öffnest du das Spiel über die Adresse eines Hotspot-Hosts im Browser, ist die Adresse unten schon ausgefüllt.'));
    return;
  }
  box.replaceChildren();
  for(const r of list){
    const row=el('div','lan-room'),meta=el('div');
    const mn=has(MODES,r.mode)?MODES[r.mode].name:r.mode;
    meta.append(el('b','',cleanName(r.name)+' · '+mn),el('span','muted',r.addr+' · '+(r.players|0)+' Spieler'));
    const btn=el('button','btn btn-primary btn-xs','Beitreten');
    btn.type='button';
    btn.addEventListener('click',()=>{
      sfx('ui');
      if(UI.mpAddr)UI.mpAddr.value=r.addr;
      joinGame();
    });
    row.append(meta,btn);
    box.append(row);
  }
}
function lanStartScan(){
  lanRenderRooms([]);
  if(!lanHasNative())return;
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

/* Mehrspieler-Text auf Android anpassen (kein PC / keine start-multiplayer.bat nötig!) */
function lanEnhanceUI(){
  if(lanHasNative()&&UI.mpHostHint){
    UI.mpHostHint.innerHTML='<b>Ohne PC &amp; ohne Server:</b> Schalte einfach deinen <b>WLAN-Hotspot</b> ein (oder verbindet euch ins gleiche WLAN) und tippe unten auf Hosten. Andere Android-Handys finden das Spiel automatisch – iPhones, Laptops &amp; Geräte ohne App scannen einfach den QR-Code im Spielmenü!';
  }
  /* Wenn das Spiel im Browser direkt von einem Hotspot-Host geladen wurde: Hinweis zum schnellen Beitreten */
  if(!lanHasNative()&&location.protocol==='http:'&&location.hostname!=='localhost'&&location.hostname!=='127.0.0.1'&&UI.mpHostHint){
    UI.mpHostHint.innerHTML='Du bist direkt mit einem lokalen Host (<b>'+location.host+'</b>) verbunden. Tippe rechts auf <b>Beitreten</b>, um sofort mitzuspielen!';
  }
}

on('start',()=>{
  lanStopScan();
  if(NET.mode==='host'&&lanHasNative()){
    try{AndroidLan.setRoomInfo(cleanName(SET.name),G.mode);}catch(e){}
  }
});

window.addEventListener('load',()=>{
  lanEnhanceUI();
  /* Bei Wechsel auf den Mehrspieler-Bildschirm automatisch suchen */
  const origShow=window.showScreen;
  if(typeof origShow==='function'){
    window.showScreen=function(name){
      origShow(name);
      if(name==='multi')lanStartScan();
      else lanStopScan();
    };
  }
  const origPause=window.refreshPause;
  if(typeof origPause==='function'){
    window.refreshPause=function(){
      origPause();
      if(NET.mode==='host')lanRenderInvite(UI.inviteBox);
    };
  }
});
