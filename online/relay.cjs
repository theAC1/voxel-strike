'use strict';
// Separate Instanz für Online-Partien. Spielzustand und Welt bleiben beim Host.
const {WebSocketServer,WebSocket}=require('ws');
const http=require('node:http'),crypto=require('node:crypto'),fs=require('node:fs');
const {version}=require('./package.json');
const modes=new Set(['waves','core','expedition','hardcore','vs']);
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const count=r=>r.members.size-(r.headless?1:0);
const name=s=>(typeof s==='string'?s.replace(/[^\p{L}\p{N} _.-]/gu,'').trim().slice(0,14):'')||'Spieler';
function send(ws,m){
  if(ws.readyState!==WebSocket.OPEN)return;
  if(ws.bufferedAmount>8*1024*1024){ws.terminate();return;}
  if(m.t==='u'&&ws.bufferedAmount>65536)return;
  ws.send(JSON.stringify(m));
}
function reject(ws,msg,expired=false){
  send(ws,{t:'error',msg,expired});ws.close(1008);
}
function createRelay({game,proxy=false}={}){
  const rooms=new Map(),attempts=new Map();
  const server=http.createServer((req,res)=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Frame-Options','DENY');
    if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);return res.end();}
    if(req.url==='/health'){res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify({version}));}
    if(game&&req.url.split('?')[0]==='/'){
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(game);
    }
    res.writeHead(404);res.end();
  });
  const wss=new WebSocketServer({noServer:true,maxPayload:8*1024*1024,perMessageDeflate:false});
  server.on('upgrade',(req,socket,head)=>{
    const origin=req.headers.origin;
    // Reverse Proxy überschreibt X-Real-IP. Im direkten Betrieb zählt ausschliesslich die TCP-Adresse.
    const ip=proxy?req.headers['x-real-ip']:socket.remoteAddress;
    let originOk=!origin||origin==='null'||origin==='file://';
    try{originOk ||= new URL(origin).host===req.headers.host;}catch{}
    if(!ip||!originOk||req.url!=='/relay'||wss.clients.size>=512)return socket.destroy();
    const now=Date.now();
    let rate=attempts.get(ip);
    if(!rate||now>=rate.until){
      if(attempts.size>=8192)return socket.destroy();
      rate={n:0,until:now+60000};attempts.set(ip,rate);
    }
    if(++rate.n>90)return socket.destroy();
    wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws));
  });
  function leave(ws){
    const r=ws.room;
    if(!r||r.members.get(ws.id)!==ws)return;
    r.members.delete(ws.id);
    if(ws===r.host){
      rooms.delete(r.code);
      for(const guest of r.members.values()){send(guest,{t:'hostgone'});guest.close();}
      r.members.clear();r.seats.clear();
    }else{
      r.seats.set(ws.key,{id:ws.id,until:Date.now()+60000});
      if(r.seats.size>64)r.seats.delete(r.seats.keys().next().value);
      send(r.host,{t:'leave',from:ws.id});
    }
  }
  function register(ws,m){
    if(m.v!==version)return reject(ws,'Andere Spielversion. Beide Geräte brauchen '+version+'.',true);
    if(m.t==='list'){
      const items=[];
      for(const r of rooms.values())if(r.visible)items.push({code:r.code,name:r.name,mode:r.mode,n:count(r),max:r.max,headless:r.headless});
      send(ws,{t:'list',items});return ws.close();
    }
    if(m.t==='host'){
      if(rooms.size>=128)return reject(ws,'Alle Online-Räume sind belegt.');
      if(!modes.has(m.mode))return reject(ws,'Unbekannter Spielmodus.');
      let code;
      do{code=Array.from({length:6},()=>alphabet[crypto.randomInt(alphabet.length)]).join('');}while(rooms.has(code));
      ws.id=1;
      const r=ws.room={code,host:ws,name:name(m.name),mode:m.mode,visible:m.visible===true,
        max:m.mode==='vs'?Math.min(16,Math.max(8,m.max|0)):6,headless:!!m.headless,
        members:new Map([[1,ws]]),seats:new Map(),next:2};
      rooms.set(code,r);send(ws,{t:'hosted',code,id:1});return;
    }
    const r=rooms.get(m.code);
    if(m.t!=='join'||!r||r.host.readyState!==WebSocket.OPEN)return reject(ws,'Raum nicht gefunden. Prüfe Code und Server.',true);
    const key=typeof m.resume==='string'?m.resume:'';
    if(key){
      for(const old of r.members.values())if(old.key===key){leave(old);old.terminate();break;}
    }
    const seat=r.seats.get(key);
    if(key&&(!seat||seat.until<=Date.now()))return reject(ws,'Dein Rückkehrplatz ist abgelaufen.',true);
    if(count(r)>=r.max)return reject(ws,'Dieser Raum ist voll.');
    ws.room=r;ws.id=seat?seat.id:r.next++;ws.key=key||crypto.randomBytes(24).toString('hex');
    r.seats.delete(key);r.members.set(ws.id,ws);
    send(ws,{t:'joined',id:ws.id,resume:ws.key,code:r.code});
    send(r.host,{t:'join',from:ws.id,name:name(m.name)});
  }
  function route(ws,m){
    const r=ws.room;
    if(!r)return register(ws,m);
    if(r.members.get(ws.id)!==ws)return;
    if(m.t==='ping'&&Number.isFinite(m.n))return send(ws,{t:'pong',n:m.n});
    if(ws===r.host){
      if(m.t==='unlist'){r.visible=false;return;}
      if(!['s','u','e','init','roster'].includes(m.t))return;
      if(m.t==='init'&&!Number.isInteger(m.to))return;
      if(m.to!==undefined){
        const dst=r.members.get(m.to);
        if(dst&&dst!==ws)send(dst,m);
      }else for(const guest of r.members.values())if(guest!==ws)send(guest,m);
    }else if((m.t==='p'&&Array.isArray(m.d))||(m.t==='q'&&typeof m.k==='string'&&m.k.length<48&&m.d&&typeof m.d==='object')){
      send(r.host,{t:m.t,from:ws.id,k:m.t==='q'?m.k:undefined,d:m.d});
    }
  }
  wss.on('connection',ws=>{
    ws.alive=true;
    const auth=setTimeout(()=>{if(!ws.room)ws.terminate();},10000);
    ws.on('error',()=>ws.terminate());
    ws.on('close',()=>{clearTimeout(auth);leave(ws);});
    ws.on('pong',()=>{ws.alive=true;});
    let frameStart=0,bytes=0,n=0;
    ws.on('message',(data,binary)=>{
      if(ws.readyState!==WebSocket.OPEN)return;
      const now=Date.now(),host=ws.room?.host===ws;
      if(now-frameStart>=1000){frameStart=now;bytes=n=0;}
      bytes+=data.length;
      if(binary||++n>(host?1500:360)||bytes>(host?16*1024*1024:512*1024)||
        data.length>(host?8*1024*1024:ws.room?65536:1024))return ws.close(1008);
      try{
        const m=JSON.parse(data);
        if(!m||typeof m.t!=='string')return ws.close(1008);
        route(ws,m);
      }catch{ws.close(1007);}
    });
  });
  const timer=setInterval(()=>{
    for(const [ip,rate] of attempts)if(Date.now()>=rate.until)attempts.delete(ip);
    for(const ws of wss.clients){
      if(!ws.alive){ws.terminate();continue;}
      ws.alive=false;ws.ping();
    }
  },15000);
  timer.unref();
  server.on('close',()=>{clearInterval(timer);wss.close();});
  return server;
}
module.exports={createRelay};
if(require.main===module){
  const game=process.env.GAME_FILE?fs.readFileSync(process.env.GAME_FILE):null;
  const server=createRelay({game,proxy:process.env.TRUST_CADDY==='1'});
  server.listen(Number(process.env.PORT)||8787,process.env.BIND||'127.0.0.1',()=>{
    console.log('Voxel Strike Online '+version+' · Port '+server.address().port);
  });
}
