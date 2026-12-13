'use strict';
/* ============================================================
   VOXEL STRIKE – LAN-Server (ohne Abhängigkeiten)
   - liefert das Spiel per HTTP aus (Spielseite, Skripte, Styles, Manifest und Grafiken)
   - leitet WebSocket-Nachrichten zwischen Host und Mitspielern weiter
   Start:  node server.js      (Port ändern: PORT=9000 node server.js)
   ============================================================ */
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto'),os=require('os');

const PORT=Number(process.env.PORT)||8080;
const ROOT=__dirname;
const MAX_MSG=16*1024*1024;          /* grösste Nachricht (Welt-Änderungen beim Beitritt) */
const MAX_BACKLOG=24*1024*1024;      /* Sendestau, ab dem ein Client getrennt wird */
const HARD_MAX_PLAYERS=16;
const WS_GUID='258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webmanifest':'application/manifest+json; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg'};
const ALLOWED=/^\/(index\.html|manifest\.webmanifest|icon\.svg|js\/[\w.-]+\.js|css\/[\w.-]+\.css|vendor\/[\w.-]+\.css|assets\/[\w.-]+\.(webp|png|jpg|svg))$/;

const clients=new Map();             /* id -> Verbindung */
/* Eine unterbrochene Verbindung darf für eine Minute ihre ID zurückholen.
   Der Schlüssel geht nur an diesen Gast und gilt ausschliesslich in diesem Raum. */
const returning=new Map();
let host=null,nextId=2,maxPlayers=6,hostHeadless=false;
const log=msg=>process.stdout.write('['+new Date().toLocaleTimeString('de-CH')+'] '+msg+'\n');
const cleanName=n=>((typeof n==='string'?n:'').replace(/[^\p{L}\p{N} _.-]/gu,'').trim().slice(0,14))||'Spieler';

function lanUrls(){
  const out=[];
  for(const list of Object.values(os.networkInterfaces()))
    for(const a of list||[])if(a.family==='IPv4'&&!a.internal)out.push('http://'+a.address+':'+PORT);
  return out;
}

/* ---------- HTTP: statische Dateien ---------- */
const server=http.createServer((req,res)=>{
  const send=(code,type,body)=>{
    res.writeHead(code,{'Content-Type':type,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});
    res.end(body);
  };
  if(req.method!=='GET'&&req.method!=='HEAD'){send(405,'text/plain; charset=utf-8','Nur GET');return;}
  let url;
  try{url=decodeURIComponent((req.url||'/').split('?')[0]);}catch(e){send(400,'text/plain; charset=utf-8','Ungültige Adresse');return;}
  if(url==='/')url='/index.html';
  if(!ALLOWED.test(url)){send(404,'text/plain; charset=utf-8','Nicht gefunden');return;}
  const file=path.join(ROOT,url);
  if(!file.startsWith(ROOT+path.sep)){send(404,'text/plain; charset=utf-8','Nicht gefunden');return;}
  fs.readFile(file,(err,data)=>{
    if(err){send(404,'text/plain; charset=utf-8','Nicht gefunden');return;}
    send(200,MIME[path.extname(file)]||'application/octet-stream',req.method==='HEAD'?'':data);
  });
});

/* ---------- WebSocket (RFC 6455, nur Textnachrichten) ---------- */
function frame(text,opcode){
  const p=Buffer.from(text,'utf8'),n=p.length;
  let h;
  if(n<126)h=Buffer.from([0x80|opcode,n]);
  else if(n<65536){h=Buffer.alloc(4);h[0]=0x80|opcode;h[1]=126;h.writeUInt16BE(n,2);}
  else{h=Buffer.alloc(10);h[0]=0x80|opcode;h[1]=127;h.writeBigUInt64BE(BigInt(n),2);}
  return Buffer.concat([h,p]);
}
function send(c,msg){
  if(c.gone||c.socket.destroyed)return;
  if(c.socket.writableLength>MAX_BACKLOG){drop(c,'Sendestau');return;}
  c.socket.write(frame(typeof msg==='string'?msg:JSON.stringify(msg),1));
}
/* Erlaubt sind Seiten von diesem Server und lokal geöffnete Dateien – keine fremden Websites */
function originAllowed(req){
  const o=req.headers.origin;
  if(!o||o==='null'||o.startsWith('file://'))return true;
  try{return new URL(o).host===req.headers.host;}catch(e){return false;}
}
server.on('upgrade',(req,socket)=>{
  const key=req.headers['sec-websocket-key'];
  if(String(req.headers.upgrade||'').toLowerCase()!=='websocket'||!key||!originAllowed(req)){socket.destroy();return;}
  const accept=crypto.createHash('sha1').update(key+WS_GUID).digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+accept+'\r\n\r\n');
  socket.setNoDelay(true);
  const c={socket,id:0,role:null,name:'',buf:Buffer.alloc(0),frag:[],fragLen:0,alive:true,gone:false};
  setTimeout(()=>{if(!c.role)drop(c,'keine Anmeldung');},10000).unref();        /* stumme Verbindungen schliessen */
  socket.on('data',d=>{
    try{onData(c,d);}
    catch(e){log('Fehlerhafte Nachricht verworfen: '+e.message);drop(c,'fehlerhafte Nachricht');}
  });
  socket.on('close',()=>drop(c,'getrennt'));
  socket.on('error',()=>drop(c,'Verbindungsfehler'));
});
function onData(c,chunk){
  if(c.gone)return;
  c.buf=c.buf.length?Buffer.concat([c.buf,chunk]):chunk;
  for(;;){
    if(c.gone||c.buf.length<2)return;
    const b0=c.buf[0],b1=c.buf[1],fin=!!(b0&0x80),op=b0&0x0f;
    let len=b1&0x7f,off=2;
    if(len===126){if(c.buf.length<4)return;len=c.buf.readUInt16BE(2);off=4;}
    else if(len===127){
      if(c.buf.length<10)return;
      const big=c.buf.readBigUInt64BE(2);
      if(big>BigInt(MAX_MSG)){drop(c,'Nachricht zu gross');return;}
      len=Number(big);off=10;
    }
    if(!(b1&0x80)||len>MAX_MSG){drop(c,'ungültiger Frame');return;}          /* Browser maskieren immer */
    if(c.buf.length<off+4+len)return;
    const mask=c.buf.subarray(off,off+4),payload=Buffer.from(c.buf.subarray(off+4,off+4+len));
    for(let i=0;i<len;i++)payload[i]^=mask[i&3];
    c.buf=c.buf.subarray(off+4+len);
    if(op===8){drop(c,'getrennt');return;}
    if(op===9){c.socket.write(frame(payload.toString('utf8'),10));continue;}
    if(op===10){c.alive=true;continue;}
    if(op!==0&&op!==1){drop(c,'Binärdaten werden nicht unterstützt');return;}
    c.frag.push(payload);c.fragLen+=len;
    if(c.fragLen>MAX_MSG||c.frag.length>4096){drop(c,'Nachricht zu gross');return;}
    if(fin){
      const text=Buffer.concat(c.frag).toString('utf8');
      c.frag=[];c.fragLen=0;
      onMessage(c,text);
    }
  }
}
function sendRaw(c,buf,droppable){
  if(c.gone||c.socket.destroyed)return;
  if(droppable&&c.socket.writableLength>65536)return;                 /* 60-Hz-Fast-Ticks bei langsamem Client verwerfen */
  if(c.socket.writableLength>MAX_BACKLOG){drop(c,'Sendestau');return;}
  c.socket.write(buf);
}
function onMessage(c,text){
  if(c.role==='host'&&(text.startsWith('{"t":"u",')||text.startsWith('{"t":"s",'))){
    const buf=frame(text,1),dropOk=text.startsWith('{"t":"u",');
    for(const o of clients.values())if(o!==c)sendRaw(o,buf,dropOk);
    return;
  }
  let m;
  try{m=JSON.parse(text);}catch(e){return;}
  if(!m||typeof m!=='object'||typeof m.t!=='string')return;
  if(!c.role){register(c,m);return;}
  if(c.role==='host'){
    const buf=frame(text,1);
    if(Number.isInteger(m.to)){const t=clients.get(m.to);if(t&&t!==c)sendRaw(t,buf,false);}
    else for(const o of clients.values())if(o!==c)sendRaw(o,buf,false);
  }else if(host&&(m.t==='p'||m.t==='q')){
    m.from=c.id;delete m.to;
    send(host,m);
  }
}
function register(c,m){
  if(m.t==='host'){
    if(host){send(c,{t:'error',msg:'Auf diesem Server läuft bereits ein Spiel – tritt bei, statt zu hosten.'});return;}
    c.role='host';c.id=1;c.name=cleanName(m.name);
    maxPlayers=Math.max(2,Math.min(HARD_MAX_PLAYERS,(m.max|0)||6));
    hostHeadless=!!m.headless;
    host=c;clients.set(1,c);
    send(c,{t:'hosted',id:1,urls:lanUrls()});
    log(c.name+(hostHeadless?' startet Dedizierten Server':' hostet ein Spiel')+' (max '+maxPlayers+' Spieler)');
  }else if(m.t==='join'){
    if(!host){send(c,{t:'error',msg:'Auf diesem Server läuft noch kein Spiel. Der Host muss zuerst «Spiel hosten» wählen.'});return;}
    const key=typeof m.resume==='string'?m.resume:'';
    if(key){
      // Eine halb offene Verbindung kann beim neuen Verbindungsaufbau noch im Raum hängen.
      for(const old of clients.values())if(old.resume===key){drop(old,'neu verbunden');break;}
    }
    const seat=returning.get(key);
    if(key&&(!seat||seat.until<=Date.now()||!host)){
      returning.delete(key);
      send(c,{t:'error',expired:true,msg:'Deine Partie ist nicht mehr verfügbar.'});return;
    }
    const active=Math.max(0,clients.size-(hostHeadless?1:0));
    if(active>=maxPlayers){send(c,{t:'error',msg:'Das Spiel ist voll ('+maxPlayers+' Spieler).'});return;}
    c.role='client';c.id=seat?seat.id:nextId++;c.name=cleanName(m.name);
    c.resume=key||crypto.randomBytes(24).toString('hex');
    returning.delete(key);
    clients.set(c.id,c);
    send(c,{t:'joined',id:c.id,resume:c.resume});
    send(host,{t:'join',from:c.id,name:c.name});
    log(c.name+' ist beigetreten ('+clients.size+' Spieler)');
  }
}
function drop(c,why){
  if(c.gone)return;
  c.gone=true;
  c.socket.destroy();
  if(c.role==='host'){
    log('Host '+c.name+' hat das Spiel beendet ('+why+')');
    host=null;
    for(const o of clients.values()){
      if(o===c||o.gone)continue;
      o.gone=true;
      o.socket.end(frame(JSON.stringify({t:'hostgone'}),1));
    }
    clients.clear();returning.clear();nextId=2;
  }else if(c.role==='client'){
    clients.delete(c.id);
    returning.set(c.resume,{id:c.id,until:Date.now()+60000});
    if(returning.size>64)returning.delete(returning.keys().next().value);
    log(c.name+' hat das Spiel verlassen ('+why+')');
    if(host)send(host,{t:'leave',from:c.id});
  }
}
/* Tote Verbindungen (z. B. WLAN weg) per Ping erkennen */
setInterval(()=>{
  for(const c of [...clients.values()]){
    if(!c.alive){drop(c,'keine Antwort');continue;}
    c.alive=false;
    if(!c.socket.destroyed)c.socket.write(frame('',9));
  }
},15000).unref();

server.on('error',err=>{
  process.stderr.write(err.code==='EADDRINUSE'
    ?'Port '+PORT+' ist bereits belegt. Läuft der Server schon? Anderer Port: PORT=9000 node server.js\n'
    :'Serverfehler: '+err.message+'\n');
  process.exit(1);
});
server.listen(PORT,process.env.VOXEL_BIND||'0.0.0.0',()=>{
  const urls=lanUrls();
  process.stdout.write('\n  VOXEL STRIKE – LAN-Server läuft\n\n  Host (dieser PC):   http://localhost:'+PORT+'\n');
  process.stdout.write(urls.length?'  Mitspieler im Netz: '+urls.join('\n                      ')+'\n':'  Keine Netzwerkadresse gefunden – ist der PC mit dem LAN/WLAN verbunden?\n');
  process.stdout.write('\n  Im Spiel: Mehrspieler -> «Koop hosten» oder «Arena hosten». Mitspieler öffnen die Adresse und wählen «Beitreten».\n  Fragt die Windows-Firewall nach, den Zugriff für private Netzwerke erlauben.\n  Beenden mit Strg+C.\n\n');
  if(process.env.VS_OPEN==='1'&&process.platform==='win32'){
    require('child_process').exec('start "" http://localhost:'+PORT,err=>{if(err)log('Browser konnte nicht geöffnet werden');});
  }
});
