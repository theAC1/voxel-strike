'use strict';
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {createRelay}=require('./relay.cjs');
const {version:v}=require('./package.json');
const sockets=[];
async function open(url,m){
  const socket=new WebSocket(url+'/relay');
  sockets.push(socket);
  const inbox=[];
  let notify;
  socket.onmessage=ev=>{inbox.push(JSON.parse(ev.data));notify?.();};
  const send=data=>socket.send(JSON.stringify(data));
  async function read(t){
    if(!inbox.length)await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Keine Antwort auf '+t)),3000);
      notify=()=>{clearTimeout(timer);notify=null;resolve();};
    });
    const value=inbox.shift();assert.equal(value.t,t,JSON.stringify(value));return value;
  }
  await once(socket,'open');send({v,...m});
  return {send,read,socket};
}
async function test(url){
  const dial=m=>open(url,m);
  const list=async()=> (await (await dial({t:'list'})).read('list')).items;
  const host=await dial({t:'host',mode:'expedition',name:'Wolf'});
  const other=await dial({t:'host',mode:'vs',visible:true,headless:true,max:12});
  const a=(await host.read('hosted')).code,b=(await other.read('hosted')).code;
  assert.match(a,/^[A-HJ-NP-Z2-9]{6}$/);assert.notEqual(a,b);
  const rooms=await list();assert.deepEqual(rooms.map(r=>r.code),[b]);
  assert.equal(rooms[0].n,0);assert.equal(rooms[0].max,12);
  console.log('OK  Zwei Räume, nur die öffentliche Arena sichtbar, dedizierter Host ohne Spielerplatz');
  for(const m of [{code:'000000'},{code:a,v:'0.4.8'}]){
    const s=await dial({t:'join',...m});assert.ok((await s.read('error')).expired);
  }
  const alice=await dial({t:'join',code:a}),bob=await dial({t:'join',code:b});
  const joined=await alice.read('joined');await bob.read('joined');
  assert.equal((await host.read('join')).from,joined.id);await other.read('join');
  alice.send({t:'q',from:999,k:'test',d:{x:4}});
  assert.equal((await host.read('q')).from,joined.id);
  host.send({t:'s',e:[1]});other.send({t:'s',e:[2]});
  assert.deepEqual((await alice.read('s')).e,[1]);assert.deepEqual((await bob.read('s')).e,[2]);
  bob.send({t:'ping',n:10});assert.equal((await bob.read('pong')).n,10);
  console.log('OK  Versionsprüfung, Absender, Ping und Raumtrennung');
  const resume=joined.resume;
  assert.ok((await (await dial({t:'join',code:b,resume})).read('error')).expired);
  const back=await dial({t:'join',code:a,resume});
  assert.deepEqual(await back.read('joined'),joined);await host.read('leave');await host.read('join');
  for(let i=0;i<4;i++){await (await dial({t:'join',code:a})).read('joined');await host.read('join');}
  const full=await dial({t:'join',code:a});assert.match((await full.read('error')).msg,/voll/);
  host.socket.close();await back.read('hostgone');
  assert.equal((await list()).length,1);
  other.send({t:'unlist'});other.send({t:'ping',n:4});await other.read('pong');assert.deepEqual(await list(),[]);
  console.log('OK  Raumgebundene Rückkehr, volle Lobby und Aufräumen');
}
(async()=>{
  const srv=createRelay();
  srv.listen(0,'127.0.0.1');await once(srv,'listening');
  try{await test('ws://127.0.0.1:'+srv.address().port);}
  finally{for(const socket of sockets)socket.close();srv.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
