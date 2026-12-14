'use strict';
/* Bestiarium in der Sammlung. Die Vorschau benutzt dieselben Modelle wie die Welt.
   Weder zum Blättern noch zum Drehen wird ein Gegner in der Simulation angelegt. */
const BOOK={type:'walker',variant:0,wounded:false};
const BOOK_INFO={
  walker:'Folgt dir zu Fuss. Schon eine einfache Mauer verschafft dir Zeit.',
  runner:'Springt aus mehreren Metern Entfernung. Ein seitlicher Dash bringt dich aus seiner Bahn.',
  spitter:'Bleibt auf Abstand und spuckt Säure. Verliert er dich aus dem Blick, rückt er näher.',
  bomber:'Sein Kern blinkt kurz vor der Explosion. Auch nach einer Niederlage explodiert er.',
  drone:'Kreist über dir und feuert kurze Energieblitze. Bleib unter einem Dach in Deckung.',
  brute:'Reisst selbst massive Mauern ein. Ein Treffer schleudert dich weit zurück.',
  crawler:'Jagt im Rudel, bleibt dicht am Boden und springt überraschend weit.',
  shield:'Sein Schild schützt ihn von vorne. Von der Seite ist er verwundbar.',
  phantom:'Überspringt Distanzen mit einem Lichtblitz. Solange es verlangsamt ist, kann es nicht springen.',
  shaman:'Heilt alle vier Sekunden andere Gegner im Umkreis von zehn Metern, auch Bosse.',
  boss:'Schleudert Felsbrocken und ruft Verstärkung. Sein schwerer Schlag wirft dich zurück.',
  queen:'Spuckt drei Säurekugeln und brütet Kriecher aus. Auch nach ihrem Fall bleibt ein letztes Rudel.',
  warden:'Fliegt hoch über dem Boden. Zwischen seinen Salven ruft er Schwärmer und lässt Glut regnen.'
};
const BOOK_RULES=[
  'Ohne Biom-Effekt. Mit jeder Welle steigt die Stärke der Gegner.',
  'Frost verlangsamt dich. Diese Gegner widerstehen Kälte.',
  'Die Dünenform hat 40 % mehr Leben und bewegt sich langsamer.',
  'Glut ist feuerfest und hinterlässt nach dem Tod eine Feuerstelle.',
  'Die grünen Pusteln verraten Gift. Treffer können dich vergiften.',
  'Der Panzer dämpft Treffer um 25 %, solange mehr als die Hälfte des Lebens bleibt.',
  'Bei halbem Leben richten sich die Blätter auf. Das Tempo steigt um 25 %.'
];
const bookFound=v=>!!(COS.stats.variants&(1<<(v-1)));
function initBook(){
  UI.bookCall.append(uiIcon('M3 9H7L12 5V19L7 15H3ZM16 8Q20 12 16 16M19 5Q26 12 19 19'));
  UI.bookCall.onclick=()=>{initAudio();sfx('call_'+BOOK.type);};
  for(const type of BOOK_TYPES)UI.bookType.add(new Option(ENEMY[type].name,type));
  UI.skinCreatures.addEventListener('click',()=>{sfx('ui');studioSelect(false,true);});
  const pick=t=>{BOOK.type=t;sfx('ui');bookRender();};
  UI.bookType.addEventListener('change',()=>pick(UI.bookType.value));
  for(const [button,step] of [[UI.bookPrev,-1],[UI.bookNext,1]])
    button.addEventListener('click',()=>pick(BOOK_TYPES[(BOOK_TYPES.indexOf(BOOK.type)+step+BOOK_TYPES.length)%BOOK_TYPES.length]));
  VARIANTS.forEach((v,i)=>{
    const b=el('button','',i?v.name:'Basis');b.type='button';
    const icon=el('span','book-emblem');
    icon.append(pixelIcon(VARIANT_ICONS[i]));b.prepend(icon);
    b.addEventListener('click',()=>{BOOK.variant=i;BOOK.wounded=false;sfx('ui');bookRender();});
    UI.bookVariants.append(b);
  });
  UI.bookVariants.addEventListener('keydown',e=>{
    const n=VARIANTS.length;
    const i={ArrowLeft:(BOOK.variant+n-1)%n,ArrowRight:(BOOK.variant+1)%n,Home:0,End:n-1}[e.key];
    if(i===undefined)return;
    e.preventDefault();
    const b=UI.bookVariants.children[i];b.click();b.focus();
  });
  UI.bookPhase.addEventListener('click',()=>{BOOK.wounded=!BOOK.wounded;sfx('ui');bookRender();});
}
function bookRender(){
  const type=BOOK.type,D=ENEMY[type],v=BOOK.variant;
  const found=VARIANTS.slice(1).filter((_,i)=>bookFound(i+1)).length;
  const wave=D.boss?5*(1+BOSS_ORDER.indexOf(type)):D.from;
  const count=COS.book[type]||0;
  UI.bookType.value=type;
  UI.bookPage.textContent=String(BOOK_TYPES.indexOf(type)+1).padStart(2,'0')+' / '+BOOK_TYPES.length;
  UI.skinShop.style.setProperty('--stage',v?'rgb('+VARIANTS[v].tint.map(k=>Math.round(k*255)).join(',')+')':'#4bcad4');
  UI.bookLabel.textContent=(D.boss?'Boss · Welle ':'Ab Welle ')+wave+'  /  '+fmt(count)+' besiegt';
  const range=WILD[type];
  UI.bookInfo.textContent=BOOK_INFO[type]+(range?'  '+(range[0]?range[0]+' m tags · '+range[1]+' m nachts':'Nur nachts · '+range[1]+' m'):'');
  UI.bookRule.textContent=BOOK_RULES[v];
  UI.skinTitle.textContent=enemyLabel(type,v,false);
  UI.skinHint.textContent=v?BIOMES.filter(b=>b.variant===v).map(b=>b.name).join(' · '):'Grundform · '+fmt(D.hp)+' Basisleben';
  UI.bookPhase.classList.toggle('hidden',v!==5&&v!==6);
  UI.bookPhase.setAttribute('aria-pressed',String(BOOK.wounded));
  UI.bookPhase.textContent=BOOK.wounded?'Volles Leben':'50 % Leben';
  UI.skinStats.replaceChildren(
    el('span','',Object.keys(COS.book).length+' / '+BOOK_TYPES.length+' Arten'),
    el('span','',found+' / '+(VARIANTS.length-1)+' Varianten besiegt'),
    pixelIcon('crown'),el('span','',found===VARIANTS.length-1?'Waldkrone freigeschaltet':'Besiege alle Varianten für die Waldkrone')
  );
  [...UI.bookVariants.children].forEach((b,i)=>{
    const done=i>0&&bookFound(i);
    b.setAttribute('aria-pressed',String(i===v));b.classList.toggle('recorded',done);
    b.setAttribute('aria-label',b.textContent+(done?' · besiegt':''));
  });
  STUDIO.dirty=true;
}
function bookModel(asp){
  drawEnemy({type:BOOK.type,v:BOOK.variant,id:3,x:0,y:0,z:0,yaw:0,sz:1,phase:.29,hp:BOOK.wounded?50:100,maxHp:100,atk:0,fuse:0},1);
  /* Vom Kriecher bis zum fliegenden Boss alle Quader einschliesslich der seitlichen
     Ausleger um den Modellmittelpunkt drehen. Die Grenzen folgen aus den Halbachsen. */
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity],a=batOpaque.a;
  for(let i=0;i<batOpaque.n;i+=BOX_STRIDE)for(let j=0;j<3;j++){
    const k=i+j,r=Math.abs(a[k+3])+Math.abs(a[k+6])+Math.abs(a[k+9]);
    lo[j]=Math.min(lo[j],a[k]-r);hi[j]=Math.max(hi[j],a[k]+r);
  }
  const centre=lo.map((n,j)=>(n+hi[j])*.5);
  let radius=0;
  for(let i=0;i<batOpaque.n;i+=BOX_STRIDE){
    let r2=0;
    for(let j=0;j<3;j++){
      const k=i+j;
      r2+=(Math.abs(a[k]-centre[j])+Math.abs(a[k+3])+Math.abs(a[k+6])+Math.abs(a[k+9]))**2;
    }
    radius=Math.max(radius,r2);
  }
  const s=Math.min(.46,asp*.41)/Math.sqrt(radius||1);
  for(const b of [batOpaque,batGlow])for(let i=0;i<b.n;i+=BOX_STRIDE){
    for(let j=0;j<3;j++)b.a[i+j]-=centre[j];
    for(let j=0;j<12;j++)b.a[i+j]*=s;
  }
}
