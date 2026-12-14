'use strict';
/* ============================================================
   VOXEL STRIKE – Konstanten und Datentabellen
   (Blöcke, Waffen, Gegner, Seltenheiten, Beute)
   ============================================================ */
const VERSION='0.5.0';
const CLASSIC_SIZE=256,LEGACY_EXP_SIZE=352,EXP_SIZE=416,MAX_HEIGHT=96,CH=16,GRAV=26;
let WY=64,SEA=13;
let WX=CLASSIC_SIZE,WZ=WX,NCX=WX/CH,NCZ=NCX;

const B={AIR:0,GRASS:1,DIRT:2,STONE:3,LOG:4,LEAF:5,SAND:6,BEDROCK:7,WATER:8,SNOW:9,PLANK:10,BRICK:11,
  METAL:12,GLASS:13,LAMP:14,CRATE:15,BARREL:16,ORE:17,PAD:18,MOSS:19,CACTUS:20,PINE:21,
  MUD:22,ASH:23,BASALT:24,LAVA:25,ICE:26,MYCEL:27,STEM:28,CAP:29,CRYSTAL:30,DEADWOOD:31,AUTUMN:32,SWLEAF:33,
  SHRINE:34,VENDOR:35,TURRET:36,SANDSTONE:37,
  BOARD:48,BENCH:49,NEST:50,MAST:51,MASTON:52,GEODE:53};       /* 48–55: Expedition (34-expedition.js) */

/* Reihenfolge = Layer-Index im Textur-Array. Ab 'lamp' leuchten alle Texturen selbst (Shader: uLamp = erster leuchtender Layer) */
const TILES=['grass_top','grass_side','dirt','stone','log_side','log_top','leaf','sand','bedrock','water','snow',
  'snow_side','plank','brick','metal','glass','crate_side','crate_top','barrel_side','barrel_top','ore',
  'pad_top','moss','cactus_side','cactus_top','pine',
  'mud','ash','basalt','ice','mycel_top','mycel_side','stem','cap_side','cap_top','deadwood','autumn','swleaf',
  'shrine_side','vendor_side','vendor_top','turret_side','turret_top','sandstone',
  'board_side','bench_side','bench_top','mast_side',
  'lamp','lava','crystal','cap_glow','shrine_top',
  'nest','mast_on','geode'];
function tileIndex(n){const i=TILES.indexOf(n);if(i<0)throw new Error('Unbekannte Textur: '+n);return i;}

/* hp = Spitzhacken-Schläge · soft = normale Gegner können den Block einreissen · give = [Block,Anzahl] beim Abbau
   shards = Splitter beim Abbau · fx = Wirkung beim Betreten/Berühren (siehe 10-player.js) */
const BLOCKS=[];
function defBlock(id,name,side,top,bottom,o){
  BLOCKS[id]=Object.assign({id,name,tiles:[tileIndex(side),tileIndex(top||side),tileIndex(bottom||top||side)],
    hp:2,col:[.5,.5,.5],give:null,soft:false},o);
}
defBlock(B.GRASS,'Gras','grass_side','grass_top','dirt',{hp:1,col:[.40,.62,.28],soft:true});
defBlock(B.DIRT,'Erde','dirt',null,null,{hp:1,col:[.50,.36,.23],soft:true});
defBlock(B.STONE,'Fels','stone',null,null,{hp:3,col:[.50,.50,.53],give:[B.BRICK,1]});
defBlock(B.LOG,'Stamm','log_side','log_top','log_top',{hp:2,col:[.42,.32,.20],give:[B.PLANK,2],soft:true,burn:true});
defBlock(B.LEAF,'Laub','leaf',null,null,{hp:1,col:[.22,.48,.20],soft:true,burn:true});
defBlock(B.SAND,'Sand','sand',null,null,{hp:1,col:[.85,.80,.58],give:[B.GLASS,1],soft:true});
defBlock(B.BEDROCK,'Grundgestein','bedrock',null,null,{hp:Infinity,col:[.2,.2,.2]});
defBlock(B.WATER,'Wasser','water',null,null,{hp:Infinity,col:[.2,.45,.7]});
defBlock(B.SNOW,'Schnee','snow_side','snow','dirt',{hp:1,col:[.93,.95,.98],soft:true});
defBlock(B.PLANK,'Holz','plank',null,null,{hp:2,col:[.72,.55,.33],give:[B.PLANK,1],soft:true});
defBlock(B.BRICK,'Stein','brick',null,null,{hp:4,col:[.56,.56,.58],give:[B.BRICK,1]});
defBlock(B.METAL,'Metall','metal',null,null,{hp:6,col:[.55,.60,.66],give:[B.METAL,1]});
defBlock(B.GLASS,'Glas','glass',null,null,{hp:1,col:[.75,.90,.95],give:[B.GLASS,1],soft:true});
defBlock(B.LAMP,'Laterne','lamp',null,null,{hp:1,col:[1,.85,.5],give:[B.LAMP,1],soft:true});
defBlock(B.CRATE,'Beutekiste','crate_side','crate_top','crate_top',{hp:1,col:[.62,.45,.22],soft:true});
defBlock(B.BARREL,'Sprengfass','barrel_side','barrel_top','barrel_top',{hp:1,col:[.75,.18,.14],give:[B.BARREL,1],soft:true});
defBlock(B.ORE,'Erz','ore',null,null,{hp:4,col:[.75,.55,.30],give:[B.METAL,2],shards:1});
defBlock(B.PAD,'Sprungfeld','metal','pad_top','metal',{hp:1,col:[.3,.9,.95],give:[B.PAD,1],soft:true});
defBlock(B.MOSS,'Ruinenstein','moss',null,null,{hp:3,col:[.42,.50,.42],give:[B.BRICK,1]});
defBlock(B.CACTUS,'Kaktus','cactus_side','cactus_top','cactus_top',{hp:1,col:[.30,.55,.25],soft:true,burn:true,fx:'prick'});
defBlock(B.PINE,'Nadeln','pine',null,null,{hp:1,col:[.14,.34,.24],soft:true,burn:true});
defBlock(B.MUD,'Schlamm','mud',null,null,{hp:1,col:[.30,.25,.18],soft:true,fx:'slow'});
defBlock(B.ASH,'Asche','ash',null,null,{hp:1,col:[.27,.25,.26],soft:true});
defBlock(B.BASALT,'Basalt','basalt',null,null,{hp:4,col:[.20,.19,.23],give:[B.BRICK,1]});
defBlock(B.LAVA,'Lava','lava',null,null,{hp:Infinity,col:[1,.42,.08],fx:'burn'});
defBlock(B.ICE,'Eis','ice',null,null,{hp:2,col:[.66,.84,.96],give:[B.GLASS,1],soft:true,fx:'slip'});
defBlock(B.MYCEL,'Myzel','mycel_side','mycel_top','dirt',{hp:1,col:[.46,.34,.50],soft:true});
defBlock(B.STEM,'Pilzstamm','stem',null,null,{hp:2,col:[.86,.82,.72],give:[B.PLANK,1],soft:true});
defBlock(B.CAP,'Pilzhut','cap_side','cap_top','cap_glow',{hp:1,col:[.78,.22,.30],soft:true,fx:'bounce'});
defBlock(B.CRYSTAL,'Kristall','crystal',null,null,{hp:3,col:[.50,.85,1],shards:4});
defBlock(B.DEADWOOD,'Totholz','deadwood',null,null,{hp:2,col:[.25,.21,.19],give:[B.PLANK,1],soft:true,burn:true});
defBlock(B.AUTUMN,'Herbstlaub','autumn',null,null,{hp:1,col:[.85,.45,.14],soft:true,burn:true});
defBlock(B.SWLEAF,'Sumpflaub','swleaf',null,null,{hp:1,col:[.20,.33,.16],soft:true,burn:true});
defBlock(B.SHRINE,'Schrein','shrine_side','shrine_top','basalt',{hp:Infinity,col:[.62,.36,.90]});
defBlock(B.VENDOR,'Automat','vendor_side','vendor_top','metal',{hp:Infinity,col:[.20,.60,.56]});
defBlock(B.TURRET,'Geschütz','turret_side','turret_top','metal',{hp:5,col:[.42,.46,.52],give:[B.TURRET,1]});
defBlock(B.SANDSTONE,'Sandstein','sandstone',null,null,{hp:3,col:[.80,.70,.46],give:[B.BRICK,1]});

/* Pflanzen: zählen nicht als Gelände (Bauplätze, Gegner-Spawns) */
const PLANT_BLOCKS=new Set([B.LEAF,B.LOG,B.PINE,B.CACTUS,B.STEM,B.CAP,B.DEADWOOD,B.AUTUMN,B.SWLEAF]);
/* Lichtquellen [r,g,b,Radius]. Lava leuchtet nur an jedem ~20. Block, sonst wären es zu viele Lichter */
const LIGHT_BLOCKS={[B.LAMP]:[1,.78,.42,12],[B.CRYSTAL]:[.45,.78,1,9],[B.LAVA]:[1,.42,.12,11],[B.SHRINE]:[.75,.4,1,8]};
const emitsLight=(t,x,z)=>!!LIGHT_BLOCKS[t]&&(t!==B.LAVA||hash2(x,z,91)<.05);
/* Blöcke, die weder Spieler noch Explosionen entfernen können */
const FIXED_BLOCKS=new Set([B.BEDROCK,B.WATER,B.LAVA,B.SHRINE,B.VENDOR]);

/* Biome. Felsgebirge und hohe Schneegipfel entstehen aus der Höhe, alle anderen sind Regionen der Karte.
   fog = Nebelfarbe (wird zu fogK eingemischt) · wx = Wetterpartikel · variant = Gegner-Variante (siehe VARIANTS) */
const BIOME={MEADOW:0,DESERT:1,SNOW:2,ROCK:3,SWAMP:4,ASH:5,SHROOM:6,AUTUMN:7};
const BIOMES=[
  {name:'Wiese',      fog:null,          fogK:0,  wx:null,    variant:0},
  {name:'Wüste',      fog:[.86,.74,.50], fogK:.30,wx:'dust',  variant:2},
  {name:'Schneeland', fog:[.84,.90,.96], fogK:.40,wx:'snow',  variant:1},
  {name:'Felsgebirge',fog:null,          fogK:0,  wx:null,    variant:5},
  {name:'Sumpf',      fog:[.30,.42,.30], fogK:.55,wx:'firefly',variant:4},
  {name:'Aschland',   fog:[.30,.17,.14], fogK:.60,wx:'ember', variant:3},
  {name:'Pilzwald',   fog:[.42,.30,.55], fogK:.45,wx:'spore', variant:4},
  {name:'Herbstwald', fog:[.80,.62,.42], fogK:.22,wx:'leaf',  variant:6}
];

/* Baumaterialien in der Reihenfolge der Bauleiste */
const BUILD_LIST=[B.PLANK,B.BRICK,B.METAL,B.GLASS,B.LAMP,B.PAD,B.BARREL,B.TURRET];
const BUILD_SHAPES=['Block','Wand','Boden','Treppe'];

const RARITY=[
  {name:'Gewöhnlich',css:'#c3ccd6',rgb:[.76,.80,.84],mul:1.00},
  {name:'Selten',    css:'#4aa8ff',rgb:[.29,.66,1.0],mul:1.22},
  {name:'Episch',    css:'#b46bff',rgb:[.70,.42,1.0],mul:1.48},
  {name:'Legendär',  css:'#ffa62b',rgb:[1.0,.65,.17],mul:1.85}
];
const AFFIX={
  vamp:{name:'Vampir',desc:'Kills heilen dich'},
  boom:{name:'Sprengsatz',desc:'Treffer explodieren'},
  fast:{name:'Schnelllader',desc:'Lädt 40 % schneller nach'},
  mag: {name:'Grossmagazin',desc:'+50 % Magazin'}
};

/* Waffenmodell: Liste von Quadern [vor, rechts, hoch, Breite, Höhe, Länge, Farbe]
   Farben: m = Metall, d = dunkel, w = Holz, a = Akzent (Seltenheitsfarbe), g = leuchtend
   ads = Zielen mit Rechtsklick: fov = Sichtfeld beim Zielen (fov2 = zweite Zoomstufe, Mausrad) ·
         style = iron (Kimme und Korn), dot (Leuchtpunkt), holo, range (Entfernungsmarken), scope (Zielfernrohr) ·
         spr = Streuung beim Zielen (Faktor) */
const WEAPONS={
  pick:{name:'Spitzhacke',short:'Hacke',slot:0,kind:'melee',dmg:40,cd:.34,range:3.4,knock:6,
    model:[[.05,0,-.02,.05,.05,.52,'w'],[.30,0,.02,.07,.34,.07,'m'],[.30,0,.21,.05,.07,.05,'a'],[.30,0,-.17,.05,.07,.05,'a']]},
  pistol:{name:'Pistole',short:'Pistole',slot:1,kind:'hit',dmg:25,cd:.14,auto:false,mag:12,res:Infinity,reload:1.0,
    spread:.003,bloom:.010,kick:.020,range:90,fall:[28,65],head:2,pellets:1,sfx:'pistol',ads:{fov:58,style:'iron',spr:.4},
    model:[[.04,0,.045,.058,.05,.27,'m'],[.03,0,0,.052,.045,.23,'d'],[-.05,0,-.09,.05,.14,.07,'d'],[.185,0,.045,.03,.03,.025,'d'],
      [.15,0,.078,.014,.018,.022,'a'],[-.07,0,.078,.04,.018,.022,'a'],[.045,0,-.04,.02,.035,.06,'d']]},
  rifle:{name:'Sturmgewehr',short:'Gewehr',slot:2,kind:'hit',dmg:21,cd:.095,auto:true,mag:30,res:240,reload:1.7,
    spread:.006,bloom:.008,kick:.011,range:120,fall:[38,85],head:1.8,pellets:1,sfx:'rifle',ads:{fov:40,style:'dot',spr:.3},
    model:[[.02,0,0,.08,.12,.42,'m'],[.32,0,.01,.045,.045,.30,'d'],[-.08,0,-.11,.06,.16,.08,'w'],[.08,0,-.12,.05,.16,.07,'d'],[-.26,0,-.02,.06,.10,.16,'w'],[.12,0,.085,.03,.05,.16,'a']]},
  shotgun:{name:'Schrotflinte',short:'Schrot',slot:3,kind:'hit',dmg:13,cd:.72,auto:false,mag:6,res:48,reload:2.0,
    spread:.070,bloom:0,kick:.060,range:42,fall:[10,30],head:1.4,pellets:9,sfx:'shotgun',ads:{fov:62,style:'iron',spr:.7},
    model:[[.08,0,.01,.09,.10,.50,'m'],[.30,0,-.05,.085,.06,.22,'w'],[-.10,0,-.10,.06,.15,.08,'w'],[-.26,0,-.04,.06,.11,.18,'w'],[.20,0,.075,.03,.03,.10,'a']]},
  sniper:{name:'Präzisionsgewehr',short:'Präzision',slot:4,kind:'hit',dmg:140,cd:1.05,auto:false,mag:5,res:30,reload:2.3,
    spread:.035,bloom:0,kick:.075,range:200,fall:[200,201],head:2.5,pellets:1,pierce:3,sfx:'sniper',ads:{fov:20,fov2:8,style:'scope',spr:0},
    model:[[.06,0,0,.07,.10,.56,'m'],[.46,0,.01,.04,.04,.36,'d'],[-.10,0,-.10,.055,.15,.07,'w'],[-.30,0,-.03,.06,.11,.20,'w'],[.08,0,.10,.05,.05,.26,'a'],[.08,0,.10,.062,.062,.04,'d']]},
  rocket:{name:'Raketenwerfer',short:'Rakete',slot:5,kind:'proj',proj:'rocket',dmg:170,radius:4.6,bp:.8,cd:.9,auto:false,
    mag:1,res:12,reload:1.7,spread:0,bloom:0,kick:.085,sfx:'rocket',ads:{fov:44,style:'range',spr:1},
    model:[[.06,0,.03,.14,.14,.62,'m'],[.38,0,.03,.17,.17,.08,'d'],[-.24,0,.03,.17,.17,.08,'d'],[-.02,0,-.10,.06,.14,.07,'d'],[.14,0,.115,.04,.03,.20,'a']]},
  plasma:{name:'Plasmawerfer',short:'Plasma',slot:6,kind:'proj',proj:'plasma',dmg:30,radius:1.8,bp:0,cd:.105,auto:true,
    mag:40,res:200,reload:2.0,spread:.012,bloom:0,kick:.008,sfx:'plasma',ads:{fov:46,style:'holo',spr:.35},
    model:[[.04,0,0,.10,.13,.40,'m'],[.30,0,.01,.07,.07,.22,'d'],[.42,0,.01,.09,.09,.05,'g'],[-.08,0,-.11,.06,.15,.08,'d'],[.02,0,.085,.05,.04,.24,'a'],[-.22,0,0,.08,.11,.12,'g']]}
};
const WEAPON_ORDER=['pick','pistol','rifle','shotgun','sniper','rocket','plasma'];

/* Waffen-Verbesserung mit Splittern: Stufe 1..5, je Stufe +10 % Schaden und +6 % Magazin */
const UPGRADE_COST=[20,40,70,110,160];
const SCRAP_VALUE=[10,25,60,140];          /* Splitter beim Zerlegen je Seltenheit */

/* Wurfgegenstände (Taste G, Wechsel mit V) */
const THROW={
  frag:   {name:'Splittergranate', short:'Granate',proj:'grenade',max:6,css:'#8fd16a'},
  molotov:{name:'Molotow-Cocktail',short:'Molotow',proj:'molotov',max:4,css:'#ff9a3d'},
  frost:  {name:'Frostgranate',    short:'Frost',  proj:'frost',  max:4,css:'#8fdcff'}
};
const THROW_ORDER=['frag','molotov','frost'];

/* Projektile (Spieler und Gegner) */
const PROJ={
  rocket: {speed:36,grav:0, size:.16,life:5,  col:[1,.6,.2], trail:'smoke'},
  plasma: {speed:52,grav:0, size:.13,life:2.2,col:[.3,.95,1],trail:'spark'},
  grenade:{speed:19,grav:20,size:.13,life:2.2,col:[.3,.9,.3],bounce:true,fuse:true,r:5,dmg:150,bp:.75},
  molotov:{speed:18,grav:20,size:.13,life:6,  col:[1,.55,.12],r:3.4,dmg:25,bp:0,trail:'spark'},
  frost:  {speed:19,grav:20,size:.13,life:2.0,col:[.55,.88,1],bounce:true,fuse:true,r:6,dmg:35,bp:0},
  spit:   {speed:17,grav:13,size:.18,life:5,  col:[.6,1,.2], r:2.2,dmg:16,bp:0,trail:'spark'},
  bolt:   {speed:24,grav:0, size:.12,life:4,  col:[1,.25,.35],r:1.4,dmg:11,bp:0,trail:'spark'},
  ember:  {speed:16,grav:14,size:.20,life:5,  col:[1,.45,.1], r:2.2,dmg:12,bp:0,trail:'spark'},
  rock:   {speed:22,grav:15,size:.45,life:6,  col:[.5,.5,.52],r:3.6,dmg:30,bp:.7},
  supply: {speed:0, grav:5, size:.5, life:40, col:[1,.8,.3]}
};
const FIRE={dps:26,tick:.4,max:24};          /* Feuerflächen: Schaden pro Sekunde an Gegnern, Takt, Höchstzahl */

/* Gegner: cost = Wellenbudget · from = ab welcher Welle · smash = reisst auch harte Blöcke ein ·
   boss = Bosswelle · nohead = kein Kopftreffer · shield = Schild nach vorn · pack = erscheint im Rudel */
const ENEMY={
  walker: {name:'Schlurfer',   hp:75,  speed:2.7,dmg:10,hw:.30,hh:1.90,pts:50,  cost:1,  from:1,reach:1.5},
  runner: {name:'Hetzer',      hp:42,  speed:5.6,dmg:7, hw:.26,hh:1.55,pts:70,  cost:1.4,from:2,reach:1.4},
  spitter:{name:'Spucker',     hp:65,  speed:2.5,dmg:8, hw:.32,hh:1.70,pts:110, cost:2.4,from:3,reach:1.4},
  bomber: {name:'Sprengling',  hp:48,  speed:4.4,dmg:48,hw:.36,hh:1.20,pts:90,  cost:2,  from:4,reach:2.3,nohead:true},
  drone:  {name:'Schwärmer',   hp:38,  speed:5.2,dmg:11,hw:.35,hh:.60, pts:100, cost:2.4,from:5,reach:0,fly:true,nohead:true},
  brute:  {name:'Brocken',     hp:460, speed:2.0,dmg:28,hw:.55,hh:2.70,pts:260, cost:6,  from:6,reach:2.2,smash:true},
  boss:   {name:'Koloss',      hp:2800,speed:2.3,dmg:38,hw:.90,hh:4.20,pts:2000,cost:0,  from:99,reach:3.4,smash:true,boss:true},
  crawler:{name:'Kriecher',    hp:22,  speed:6.2,dmg:5, hw:.30,hh:.55, pts:35,  cost:.55,from:3,reach:1.2,nohead:true,pack:3},
  shield: {name:'Schildträger',hp:150, speed:2.4,dmg:14,hw:.36,hh:1.95,pts:160, cost:3,  from:5,reach:1.6,shield:true},
  phantom:{name:'Phantom',     hp:58,  speed:3.4,dmg:16,hw:.30,hh:1.80,pts:150, cost:2.6,from:6,reach:1.6},
  shaman: {name:'Schamane',    hp:95,  speed:2.6,dmg:7, hw:.30,hh:1.90,pts:200, cost:3.5,from:7,reach:1.4},
  queen:  {name:'Brutmutter',  hp:2500,speed:1.9,dmg:24,hw:1.00,hh:2.60,pts:2200,cost:0,  from:99,reach:3.0,smash:true,boss:true},
  warden: {name:'Sturmvogt',   hp:2000,speed:5.0,dmg:13,hw:.90,hh:1.30,pts:2400,cost:0,  from:99,reach:0,fly:true,boss:true,nohead:true}
};
const ENEMY_TYPES=Object.keys(ENEMY);
const BOSS_ORDER=['boss','queen','warden'];           /* Welle 5, 10, 15, dann von vorn */
/* Biom-Varianten: tint = Einfärbung · st = Zustand, den ein Nahkampftreffer überträgt · immune = unempfindlich gegen */
const VARIANTS=[
  null,
  {name:'Frost', tint:[.55,.82,1.0],hp:1.15,speed:.95,dmg:1,   st:'slow',  immune:'frost'},
  {name:'Dünen', tint:[.92,.80,.50],hp:1.40,speed:.90,dmg:1.15},
  {name:'Glut',  tint:[1.0,.40,.16],hp:1.00,speed:1.10,dmg:1,  st:'burn',  immune:'fire',deathFire:true},
  {name:'Gift',  tint:[.52,.88,.30],hp:.90, speed:1.05,dmg:1,  st:'poison'},
  {name:'Kristall',tint:[.63,.44,.97],hp:1,   speed:.96, dmg:1,   armour:.25},
  {name:'Goldlaub',tint:[.87,.36,.10],hp:.96, speed:1,   dmg:.95, rush:1.25}
];
const enemyLabel=(ty,v,el)=>(el?'Elite-':'')+(VARIANTS[v]?VARIANTS[v].name+'-':'')+ENEMY[ty].name;

/* Gewichte für Seltenheit je Beutequelle [gewöhnlich, selten, episch, legendär] */
const LOOT_RARITY={enemy:[70,24,5,1],elite:[0,58,33,9],crate:[42,38,16,4],supply:[22,45,26,7],boss:[0,0,58,42],shop:[0,62,30,8]};
const LOOT_WEAPONS=[['rifle',5],['shotgun',4],['sniper',3],['rocket',2],['plasma',1.6],['pistol',1.2]];
const LOOT_LIFE=120;

const MAT_NAMES={[B.PLANK]:'Holz',[B.BRICK]:'Stein',[B.METAL]:'Metall',[B.GLASS]:'Glas',[B.LAMP]:'Laterne',[B.PAD]:'Sprungfeld',
  [B.BARREL]:'Sprengfass',[B.TURRET]:'Geschütz'};
const TURRET={range:17,cd:.3,dmg:9};

/* ---------- Stufen, Fähigkeiten, Segen, Automat ---------- */
const MAX_LEVEL=40;
const xpNeed=l=>Math.round(70+l*45+l*l*5);            /* Erfahrung von Stufe l auf l+1 */
const PERKS={
  vital:{name:'Vitalität',    desc:'+15 maximales Leben',max:5},
  armor:{name:'Panzerung',    desc:'+20 maximaler Schild',max:4},
  regen:{name:'Regeneration', desc:'Leben erholt sich früher, schneller und um 10 weiter',max:4},
  power:{name:'Waffenmeister',desc:'+6 % Waffenschaden',max:5},
  crit: {name:'Scharfschütze',desc:'+12 % Kopfschuss-Schaden',max:4},
  hands:{name:'Schnelle Hände',desc:'−10 % Nachladezeit, schnellerer Waffenwechsel',max:4},
  boom: {name:'Sprengmeister',desc:'+12 % Explosions- und Feuerschaden, +1 Wurfgegenstand je Sorte',max:4},
  speed:{name:'Läufer',       desc:'+4 % Lauftempo, Dash lädt 10 % schneller',max:4},
  loot: {name:'Plünderer',    desc:'+15 % Splitter und Munition aus Beute',max:4}
};
const BUFF_TIME=45;
const BUFFS={
  dmg:  {name:'Raserei',      desc:'+50 % Schaden',css:'#ff6a3d'},
  haste:{name:'Windlauf',     desc:'+25 % Tempo, Dash lädt doppelt so schnell',css:'#4fe3ff'},
  regen:{name:'Lebensquell',  desc:'heilt 6 Leben pro Sekunde',css:'#7dff8a'},
  ammo: {name:'Endlosmagazin',desc:'Schüsse kosten keine Munition',css:'#ffd23f'},
  guard:{name:'Steinhaut',    desc:'−40 % erlittener Schaden',css:'#b46bff'}
};
const SHRINE_CD=100;                         /* Sekunden, bis ein Schrein wieder Kraft hat */
const SHOP=[
  {k:'ammo',   name:'Munition',        desc:'füllt alle Waffen kräftig auf',cost:12},
  {k:'med',    name:'Medikit',         get desc(){return isTouchActive()?'heilt 50 Leben · + Med':'heilt 50 Leben (Taste H)';},cost:15},
  {k:'cell',   name:'Schildzelle',     get desc(){return isTouchActive()?'+50 Schild · Zelle':'+50 Schild (Taste J)';},cost:15},
  {k:'frag',   name:'Splittergranate', desc:'grosse Explosion, reisst Blöcke weg',cost:14},
  {k:'molotov',name:'Molotow-Cocktail',desc:'Feuerfläche für 7 Sekunden',cost:16},
  {k:'frost',  name:'Frostgranate',    desc:'verlangsamt Gegner stark',cost:16},
  {k:'mats',   name:'Baupaket',        desc:'20 Holz, 10 Stein, 4 Metall',cost:10},
  {k:'turret', name:'Geschütz',        desc:'Bauteil: schiesst selbst auf Gegner',cost:60},
  {k:'weapon', name:'Waffenkiste',     desc:'zufällige Waffe, mindestens selten',cost:90}
];
const MAX_MED=3,MAX_CELL=3;

/* ---------- Spielmodi ----------
   Der Code fragt Regeln ab (rule('respawn')), nie den Modusnamen. Fehlt eine Regel, gilt der Wert von «waves».
   waves = Wellen laufen automatisch · respawn = 'solo-end' | 'always' | 'never' · saves = 'free' | 'suspend'
   firstT/interT/bossT = Pause vor der ersten Welle / zwischen Wellen / vor Boss-Wellen (0 = wie interT)
   core = Reaktor im Lager (33-core.js) · devices = Fallen, Türme und Energie (32-devices.js)
   soon = Modus ist noch nicht spielbar (Karte im Menü gesperrt) */
const GEN_VERSION=3;               /* Version des Weltgenerators: weicht sie im Spielstand ab, entsteht die Welt neu */
const MODES={
  waves:{name:'Überleben',desc:'Sammle Beute, baue Deckung und überlebe die nächste Welle.',
    waves:true,core:false,missions:false,relics:false,supply:true,respawn:'solo-end',saves:'free',
    firstT:14,interT:15,bossT:0,budgetMul:1,wavePressure:null,eliteFrom:4,variantFrom:4,regenBase:60,priceMul:1,scoreMul:1},
  core:{name:'Kernverteidigung',desc:'Schütze den Reaktor mit Mauern, Fallen und Geschützen.',
    core:true,devices:true,respawn:'always',firstT:75,interT:45,bossT:60,budgetMul:1.15},
  expedition:{name:'Expedition',desc:'Erkunde die Insel, erfülle Aufträge und fertige Ausrüstung.',
    waves:false,missions:true,supply:false,respawn:'always',variantFrom:99},
  hardcore:{name:'Hardcore',desc:'Wähle nach jeder Welle ein Relikt. Beim Tod endet der Lauf.',
    relics:true,respawn:'never',saves:'suspend',budgetMul:1.5,
    wavePressure:{hp:1.12,dmg:1.15,interval:.85,extra:2},eliteFrom:2,variantFrom:2,regenBase:30,priceMul:1.5,scoreMul:1.5},
  vs:{name:'Klassisch VS',desc:'Wähle Arena, Teams und Bots für ein Duell im LAN.',
    waves:false,core:false,missions:false,relics:false,supply:false,pvp:true,respawn:'always',saves:'none',regenBase:100,priceMul:1,scoreMul:1}
};
const MODE_ORDER=['waves','core','expedition','hardcore'];
const rule=k=>{const m=MODES[G.mode]||MODES.waves;return mod('rule',Object.prototype.hasOwnProperty.call(m,k)?m[k]:MODES.waves[k],k);};
const DAY_LENGTH=1200;              /* Sekunden für einen ganzen Tag */
const SAVE_SLOTS=3;
