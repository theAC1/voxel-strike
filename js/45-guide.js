'use strict';
/* Das Tastenbild erklärt die Standardbelegung. Eigene Positionen bleiben im Layout-Editor. */
const GUIDE=[
  ['joy','Stick',15,72,'Laufen und sprinten','Zieh links mit dem Daumen in die gewünschte Richtung. Zieh ganz nach vorn, um zu sprinten. Probiere es hier am Stick aus.'],
  ['look','Blick',59,48,'Umsehen','Wische rechts über eine freie Stelle. Mit dem anderen Daumen läufst du dabei weiter. In den Einstellungen kannst du die Empfindlichkeit ändern.'],
  ['jump','▲',91,45,'Sprung und Dash','Tippe in der Luft erneut auf ▲ für den Doppelsprung. Halte danach ▲ für den Gleiter, falls du einen hast. Mit Dash weichst du aus, mit ▼ rutschst du im Sprint.'],
  ['grap','Haken',74,25,'Greifhaken','Halte Haken, während du eine Wand oder einen Vorsprung ansiehst. Lass los, um mit dem Schwung weiterzufliegen.'],
  ['use','Benutzen',49,27,'Interagieren','Schau auf ein Ziel und tippe die grüne Taste an. Am Reaktor öffnet ein Tipp das Terminal, Gedrückthalten repariert. Beim Aufheben oder bei der Gerätereparatur stoppt ein zweiter Tipp die Aktion.'],
  ['fire','Feuer',83,69,'Aktion und Visier','Tippe auf Ziel, um das Visier zu öffnen oder zu schliessen. Halte die rechte Feuertaste und ziehe zum Umsehen. Mit ↻ lädst du nach.'],
  ['slots','Leiste',48,85,'Ausrüstung wählen','Halte den Stick und tippe mit dem anderen Daumen auf einen Gegenstand. Wische zum Scrollen. Mit Typ wechselst du den Wurfgegenstand. Halten zeigt die Flugbahn, Loslassen wirft.'],
  ['bld','Bau',18,39,'Bauen und abbauen','Wähle unten ein Material. Mit Form wechselst du zwischen Block, Wand, Boden und Treppe. Halte Abbau, um Material zu sammeln. Tippe wieder auf Bau zum Beenden.'],
  ['inv','INV',40,10,'Inventar und Stufen','Öffne INV, um Gegenstände zu vergleichen, Ausrüstung zu verbessern und Punkte zu verteilen. Im Einzelspiel pausiert dabei die Welt. Im LAN läuft sie weiter.'],
  ['map','Karte',89,11,'Ziele und Team','Tippe ausserhalb der Arena auf die Minikarte. Wähle einen Ort oder eine Echo-Station. Im Koop kannst du das Ziel per Team-Ping teilen. Funk öffnet die Schnellnachrichten.']
];
let guideIndex=0;
function guideStep(n){
  guideIndex=(n+GUIDE.length)%GUIDE.length;
  const item=GUIDE[guideIndex];
  UI.guideCount.textContent='Touch  /  '+String(guideIndex+1).padStart(2,'0')+'  von  '+GUIDE.length;
  UI.guideTitle.textContent=item[4];
  const mirrored=mobStickRight();
  UI.guideText.textContent=mirrored?item[5].replace(/links|rechts|rechte Feuertaste/g,
    s=>s==='links'?'rechts':s==='rechts'?'links':'linke Feuertaste'):item[5];
  UI.guideNext.textContent=guideIndex===GUIDE.length-1?'Zum Anfang':'Weiter ›';
  for(const b of UI.guidePad.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.key===item[0]));
}
function showGuide(touch){
  UI.touchGuide.classList.toggle('hidden',!touch);
  UI.keyGuide.classList.toggle('hidden',touch);
  UI.guideTouch.setAttribute('aria-pressed',String(touch));
  UI.guideKeys.setAttribute('aria-pressed',String(!touch));
  UI.guideTouch.classList.toggle('btn-primary',touch);UI.guideKeys.classList.toggle('btn-primary',!touch);
  if(touch){
    UI.guidePad.classList.toggle('mirrored',mobStickRight());
    guideStep(guideIndex);
  }
  else UI.keyGuide.scrollTop=0;
}
function guideStick(b){
  const knob=el('i');
  let id=null,x=0,y=0;
  b.replaceChildren(knob);
  b.addEventListener('pointerdown',e=>{
    if(id!==null)return;
    b.setPointerCapture(e.pointerId);id=e.pointerId;x=e.clientX;y=e.clientY;
    guideStep(0);
  });
  b.addEventListener('pointermove',e=>{
    if(e.pointerId!==id)return;
    const dx=e.clientX-x,dy=e.clientY-y,r=b.clientWidth*.35,k=r/Math.max(r,Math.hypot(dx,dy));
    knob.style.transform='translate('+dx*k+'px,'+dy*k+'px)';
    const sprint=dy*k<-.78*r;
    b.classList.toggle('sprint',sprint);
    UI.guidePadHint.textContent=sprint?'Sprint':Math.hypot(dx,dy)>4?'Laufen':'Stick ziehen';
  });
  b.addEventListener('lostpointercapture',e=>{
    if(e.pointerId!==id)return;
    id=null;knob.style.transform='';b.classList.remove('sprint');
    UI.guidePadHint.textContent='Taste antippen';
  });
}
window.addEventListener('load',()=>{
  GUIDE.forEach(([id,label,x,y,title],i)=>{
    const b=el('button','guide-action',label);
    b.type='button';b.dataset.key=id;b.setAttribute('aria-label',title);
    b.style.setProperty('--key-x',x+'%');b.style.top=y+'%';
    b.onclick=()=>{guideStep(i);sfx('ui');};
    if(id==='joy')guideStick(b);
    UI.guidePad.append(b);
  });
  UI.guideTouch.onclick=()=>showGuide(true);
  UI.guideKeys.onclick=()=>showGuide(false);
  UI.guideNext.onclick=()=>guideStep(guideIndex+1);
  UI.guidePrev.onclick=()=>guideStep(guideIndex-1);
  UI.guideEdit.onclick=openTouchEditor;
});
