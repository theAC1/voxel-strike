'use strict';

/* Nur die Einzeldatei und die App aktualisieren sich. LAN-Gäste spielen die Version ihres Hosts. */
const gameUpdates=(()=>{
  const repo='theAC1/voxel-strike',api='https://api.github.com/repos/'+repo+'/releases?per_page=30';
  const apk=location.href==='file:///android_asset/www/index.html'&&typeof window.AndroidLan?.downloadUpdate==='function';
  const standalone=location.protocol==='file:'&&document.currentScript?.dataset.source==='js/47-updates.js';
  const enabled=apk||standalone,file=apk?'voxel-strike.apk':'voxel-strike.html';
  const pref='voxelstrike.autoUpdate',key='voxelstrike.release.'+file,interval=6*3600000;
  const arrow='M12 2V15M5 9L12 16 19 9M3 16V21H21V16';
  let back='main',latest=null,checked=false,busy=false,phase='',note='',nextCheck=0,preview=false;

  function newer(a,b){
    const x=a.split('.').map(Number),y=b.split('.').map(Number);
    return (x[0]-y[0]||x[1]-y[1]||x[2]-y[2])>0;
  }
  function valid(v){return typeof v==='string'&&/^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/.test(v);}
  function usable(r){
    return valid(r?.version)&&(!apk||/^[a-f0-9]{64}$/.test(r.sha));
  }
  function select(rows){
    // GitHub /latest lässt die als Vorabversion veröffentlichten Betas aus.
    let best=null;
    for(const row of rows){
      if(row?.draft||typeof row?.tag_name!=='string'||!row.tag_name.startsWith('v')||!Array.isArray(row.assets))continue;
      const asset=row.assets.find(a=>a?.name===file&&a.state==='uploaded'&&a.size>0);
      if(!asset)continue;
      const r={version:row.tag_name.slice(1),sha:/^sha256:[a-f0-9]{64}$/.test(asset.digest)?asset.digest.slice(7):''};
      if(usable(r)&&(!best||newer(r.version,best.version)))best=r;
    }
    if(!best)throw Error('release');
    return best;
  }
  function footer(){
    if(!enabled)return;
    const link=el('button','update-link');
    link.title='Spielupdates';
    link.setAttribute('aria-label',latest?'Update '+latest.version+' verfügbar':'Spielupdates prüfen');
    if(latest){
      link.classList.add('available');
      link.append(uiIcon(arrow),'Update '+latest.version);
    }else link.append(uiIcon('M20 4V10H14M4 20V14H10M20 10A8 8 0 0 0 5 7M4 14A8 8 0 0 0 19 17'),
      (apk?'Android':'PC')+' · '+VERSION+' · Updates');
    link.onclick=open;
    UI.mainFoot.replaceChildren(link);
  }
  function render(){
    footer();
    const downloading=phase==='loading',ready=phase==='ready';
    UI.updateStatus.textContent=downloading?'APK wird geladen und geprüft …':busy?'Suche nach Updates …':
      latest?'Version '+latest.version+' verfügbar':note||(checked?'Du spielst die aktuelle Version':'Noch nicht geprüft');
    let hint=apk?'Android fragt vor der Installation nach deiner Bestätigung.':
      'Sichere deine Spielstände über „Spielstände“. Ersetze die bisherige HTML-Datei am selben Ort unter demselben Namen und öffne sie neu.';
    if(preview)hint='Die Vorschau hat eigene Spielstände. Die offizielle App wird separat installiert oder aktualisiert.';
    if(menuRoot!=='main')hint='Kehre zum Hauptmenü zurück, um das Update zu laden.';
    UI.updateHint.textContent=latest?(note||hint):'Die Prüfung berücksichtigt auch veröffentlichte Betas. Du kannst jederzeit offline spielen.';
    UI.updateCheck.disabled=busy||downloading;
    UI.updateGet.classList.toggle('hidden',!latest||menuRoot!=='main');
    UI.updateGet.disabled=busy||downloading;
    UI.updateGet.replaceChildren(uiIcon(arrow),apk?(ready?'Installieren':'APK laden'):'HTML laden');
    UI.updateSaves.classList.toggle('hidden',apk||!latest||menuRoot!=='main'||!latestSave());
    UI.updateSettings.replaceChildren(pixelIcon(latest?'star':'wifi'),latest?'Update '+latest.version:'Spielupdates');
  }
  async function check(manual=false){
    if(busy||phase==='loading'||(!manual&&(!UI.updateAuto.checked||Date.now()<nextCheck||phase==='ready')))return;
    if(!navigator.onLine){note='Offline · Prüfung später wiederholen';render();return;}
    busy=true;note='';render();
    const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),8000);
    try{
      const response=await fetch(api,{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',signal:abort.signal});
      if(!response.ok)throw Error('github');
      const r=select(await response.json());
      if(r.version!==latest?.version||r.sha!==latest?.sha)phase='';
      checked=true;latest=newer(r.version,VERSION)?r:null;
      nextCheck=Date.now()+interval;
      lsSet(key,{at:Date.now(),release:r});
    }catch{
      nextCheck=Date.now()+60000;
      note=latest?'Prüfung fehlgeschlagen. Angezeigt wird der letzte bekannte Stand.':'Prüfung fehlgeschlagen · später erneut versuchen';
    }finally{clearTimeout(timer);busy=false;render();}
  }
  function open(){
    back=currentScreen;
    showScreen('updates');UI.updateHint.parentElement.scrollTop=0;
    render();check();
  }
  function get(){
    if(!latest||busy||phase==='loading'||currentScreen!=='updates'||menuRoot!=='main')return;
    if(!apk){
      // Nur die geprüfte Versionsnummer übernehmen, niemals einen fremden Link aus den Metadaten.
      const a=el('a');
      a.href='https://github.com/'+repo+'/releases/download/v'+latest.version+'/'+file;
      a.target='_blank';a.rel='noopener noreferrer';a.click();
      return;
    }
    try{
      if(phase==='ready')AndroidLan.installUpdate();
      else{
        phase='loading';note='';render();
        AndroidLan.downloadUpdate(latest.version,latest.sha);
      }
    }catch{nativeStatus('error');}
  }
  function nativeStatus(status){
    const messages={
      ready:'Datei und Signatur geprüft. Android übernimmt die Installation.',
      permission:'Erlaube die Installation für diese App in Android und tippe danach erneut auf „Installieren“.',
      error:'Download oder Prüfung fehlgeschlagen. Die installierte Version bleibt erhalten.',
      invalid:'Diese APK passt nicht zur Version oder Signatur. Bitte erneut nach Updates suchen.'
    };
    phase=status==='ready'||status==='permission'?'ready':'';
    note=messages[status]||messages.error;
    render();
  }
  function init(){
    if(!enabled||!worldReady)return;
    preview=apk&&AndroidLan.isPreview();
    UI.updateSettings.classList.remove('hidden');
    UI.updateSettings.onclick=open;
    UI.updateSaves.onclick=()=>showScreen('saves');
    UI.updateEdition.textContent=(apk?(preview?'Android Preview':'Android'):'PC · HTML')+'  /  Beta '+VERSION;
    UI.updateGet.onclick=get;UI.updateCheck.onclick=()=>check(true);
    UI.updateAuto.checked=lsGet(pref)!==false;
    UI.updateAuto.onchange=()=>{lsSet(pref,UI.updateAuto.checked);check();};
    const cached=lsGet(key);
    if(usable(cached?.release)&&Number.isFinite(cached.at)&&cached.at<=Date.now()&&cached.at>Date.now()-interval){
      checked=true;latest=newer(cached.release.version,VERSION)?cached.release:null;
      nextCheck=cached.at+interval;
    }
    render();
    const auto=()=>{if(!document.hidden&&state==='menu')check();};
    window.addEventListener('online',auto);
    document.addEventListener('visibilitychange',auto);
    auto();
  }
  window.addEventListener('load',init);
  return {footer,nativeStatus,get back(){return back;}};
})();
