'use strict';
// Nur die Serveradresse wird gespeichert. Einladungen und Rückkehrschlüssel gehören zur laufenden Partie.
const ONLINE={on:false,listing:null,timer:null};
const ONLINE_DEFAULT='';
const validRoomCode=s=>typeof s==='string'&&/^[A-HJ-NP-Z2-9]{6}$/.test(s);
const normalizeCode=s=>s.toUpperCase().replace(/[\s-]/g,'');
function relayUrl(raw){
  const input=raw.trim();
  if(!input)return '';
  try{
    const u=new URL(input.includes('://')?input:'https://'+input);
    const secure=u.protocol==='https:'||u.protocol==='wss:';
    const local=['localhost','127.0.0.1','[::1]'].includes(u.hostname);
    if(!secure&&!(local&&['http:','ws:'].includes(u.protocol)))return '';
    if(u.username||u.password||u.search||u.hash||!['/','/relay'].includes(u.pathname))return '';
    return (secure?'wss://':'ws://')+u.host+'/relay';
  }catch{return '';}
}
function onlineInvitation(){
  return NET.online.url.replace(/^ws/,'http').replace(/\/relay$/,'/')+'#join='+NET.online.code;
}
function onlineCode(){
  const code=el('strong','invite-code',NET.online.code);
  code.title='Einladungscode';return code;
}
function readRelay(){
  const url=relayUrl(UI.relayAddress.value);
  if(!url){
    setMpStatus('Trage die HTTPS-Adresse eures gemeinsamen Online-Servers ein.',true);
    UI.relayAddress.focus();return '';
  }
  try{localStorage.setItem('voxelstrike.relay',UI.relayAddress.value.trim());}catch{}
  return url;
}
function onlineSession(mode){
  if(!ONLINE.on)return null;
  const url=readRelay(),code=normalizeCode(UI.mpCode.value);
  if(!url)return null;
  if(!mode&&!validRoomCode(code)){
    setMpStatus('Gib den sechsstelligen Code aus dem Pausenmenü des Hosts ein.',true);
    UI.mpCode.focus();return null;
  }
  return {url,mode,visible:!!mode&&UI.mpPublic.checked,code:mode?'':code};
}
function stopRoomList(){
  clearTimeout(ONLINE.timer);
  const ws=ONLINE.listing;ONLINE.listing=null;
  if(ws)ws.close();
}
function renderPublicRooms(items){
  UI.onlineRooms.replaceChildren();
  for(const r of items){
    if(!r||!validRoomCode(r.code)||!has(MODES,r.mode))continue;
    const row=el('button','public-room'),title=el('span'),full=r.n>=r.max;
    row.type='button';row.disabled=full;
    title.append(el('b','',MODES[r.mode].name),el('small','',cleanName(r.name)+(r.headless?' · Nur Server':'')));
    row.append(pixelIcon(r.mode==='vs'?'atk':'helm'),title,el('span','', (r.n|0)+' / '+(r.max|0)),el('b','',full?'Voll':'Beitreten ›'));
    row.onclick=()=>{
      UI.mpCode.value=r.code;
      if(r.mode==='vs')joinGame();else openClassScreen('join',r.mode);
    };
    UI.onlineRooms.append(row);
  }
  if(!UI.onlineRooms.childElementCount)UI.onlineRooms.textContent='Keine öffentlichen Partien. Eröffne die erste oder nutze einen privaten Code.';
}
function listRooms(){
  stopRoomList();setMpStatus('');
  const url=readRelay();
  if(!url)return;
  UI.onlineRooms.textContent='Suche laufende Partien …';
  let ws;
  try{ws=ONLINE.listing=new WebSocket(url);}
  catch{UI.onlineRooms.textContent='Verbindung blockiert.';return;}
  const fail=()=>{
    if(ws!==ONLINE.listing)return;
    stopRoomList();UI.onlineRooms.textContent='Server nicht erreichbar. Prüfe die Adresse und versuche es erneut.';
  };
  ONLINE.timer=setTimeout(fail,7000);
  ws.onopen=()=>ws.send(JSON.stringify({t:'list',v:VERSION}));
  ws.onclose=ws.onerror=fail;
  ws.onmessage=e=>{
    if(ws!==ONLINE.listing)return;
    let m;
    try{m=JSON.parse(e.data);}catch{return fail();}
    stopRoomList();
    if(m?.t==='list'&&Array.isArray(m.items))renderPublicRooms(m.items);
    else UI.onlineRooms.textContent=String(m?.msg||'Unbekannte Antwort des Servers.');
  };
}
function selectNetwork(on){
  if(NET.mode!=='solo')return;
  if(NET.ws){netClose();lanStopServing();NET.headless=false;}
  stopRoomList();lanStopScan();setMpStatus('');
  ONLINE.on=on;
  UI.mpLocal.setAttribute('aria-pressed',String(!on));
  UI.mpOnline.setAttribute('aria-pressed',String(on));
  for(const e of [UI.mpHostHint,UI.localRow,UI.lanRooms,UI.lanCheck])e.classList.toggle('hidden',on);
  for(const e of [UI.crossBadge,UI.visibilityRow,UI.onlineHint,UI.codeRow,UI.relayBar,UI.publicPanel])e.classList.toggle('hidden',!on);
  if(on&&UI.relayAddress.value.trim())listRooms();
  if(!on)lanStartScan();
}
function onlineVisibility(){
  UI.onlineHint.textContent=UI.mpPublic.checked?'Dein Spielname und die Partie erscheinen in der Raumliste.':'Privat · Den Code zum Teilen findest du im Pausenmenü.';
}
window.addEventListener('load',()=>{
  UI.mpOnline.prepend(pixelIcon('gamepad'));UI.mpLocal.prepend(pixelIcon('wifi'));
  UI.mpOnline.onclick=()=>selectNetwork(true);
  UI.mpLocal.onclick=()=>selectNetwork(false);
  UI.mpPublic.checked=false;UI.mpPublic.onchange=onlineVisibility;onlineVisibility();
  UI.relayRefresh.onclick=listRooms;
  // Ein Link aus dem Chat kann auf dem Handy direkt in die App übernommen werden.
  for(const input of [UI.mpCode,UI.relayAddress])input.addEventListener('paste',e=>{
    let link;
    try{link=new URL(e.clipboardData.getData('text').trim());}catch{return;}
    const code=new URLSearchParams(link.hash.slice(1)).get('join');
    if(!validRoomCode(code)||!relayUrl(link.origin))return;
    e.preventDefault();stopRoomList();
    UI.relayAddress.value=link.origin;UI.mpCode.value=code;
    UI.onlineRooms.textContent='Einladung übernommen. Wähle «Beitreten», um mitzuspielen.';
    setMpStatus('');
  });
  UI.relayAddress.oninput=()=>{
    stopRoomList();setMpStatus('');
    UI.onlineRooms.textContent='Mit «Räume suchen» den Server abfragen.';
  };
  UI.relayAddress.onkeydown=e=>{if(e.key==='Enter')listRooms();};
  UI.mpCode.oninput=()=>{UI.mpCode.value=normalizeCode(UI.mpCode.value);};
  UI.mpCode.onkeydown=e=>{if(e.key==='Enter')UI.btnJoin.click();};
  UI.onlineRooms.textContent='PC und Android verbinden sich über dieselbe Serveradresse.';
  let saved='';
  try{saved=localStorage.getItem('voxelstrike.relay')||'';}catch{}
  const code=new URLSearchParams(location.hash.slice(1)).get('join');
  const hosted=location.protocol==='https:'||validRoomCode(code)&&location.protocol==='http:';
  UI.relayAddress.value=hosted?location.origin:saved||ONLINE_DEFAULT;
  if(hosted&&validRoomCode(code)&&worldReady){
    UI.mpCode.value=code;showScreen('multi');selectNetwork(true);
    history.replaceState(null,'',location.pathname);
  }else if(hosted){
    ONLINE.on=true;
    UI.mpOnline.setAttribute('aria-pressed','true');
    UI.mpLocal.setAttribute('aria-pressed','false');
  }
});
on('start',()=>{
  if(!NET.online)return;
  UI.mpPublic.checked=false;onlineVisibility();UI.mpCode.value='';
});
on('over',()=>{if(NET.online&&NET.mode==='host')netSend({t:'unlist'});});
