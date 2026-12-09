'use strict';
/* ============================================================
   VOXEL STRIKE – Konstanten und Datentabellen
   (Blöcke, Waffen, Gegner, Seltenheiten, Beute)
   ============================================================ */
const VERSION='2.0';
const WX=256,WY=64,WZ=256,CH=16,NCX=WX/CH,NCZ=WZ/CH,SEA=13,GRAV=26;

const B={AIR:0,GRASS:1,DIRT:2,STONE:3,LOG:4,LEAF:5,SAND:6,BEDROCK:7,WATER:8,SNOW:9,PLANK:10,BRICK:11,
  METAL:12,GLASS:13,LAMP:14,CRATE:15,BARREL:16,ORE:17,PAD:18,MOSS:19,CACTUS:20,PINE:21};

/* Reihenfolge = Layer-Index im Textur-Array */
const TILES=['grass_top','grass_side','dirt','stone','log_side','log_top','leaf','sand','bedrock','water','snow',
  'snow_side','plank','brick','metal','glass','lamp','crate_side','crate_top','barrel_side','barrel_top','ore',
  'pad_top','moss','cactus_side','cactus_top','pine'];
function tileIndex(n){const i=TILES.indexOf(n);if(i<0)throw new Error('Unbekannte Textur: '+n);return i;}

/* hp = Spitzhacken-Schläge · soft = normale Gegner können den Block einreissen · give = [Block,Anzahl] beim Abbau */
const BLOCKS=[];
function defBlock(id,name,side,top,bottom,o){
  BLOCKS[id]=Object.assign({id,name,tiles:[tileIndex(side),tileIndex(top||side),tileIndex(bottom||top||side)],
    hp:2,col:[.5,.5,.5],give:null,soft:false},o);
}
defBlock(B.GRASS,'Gras','grass_side','grass_top','dirt',{hp:1,col:[.40,.62,.28],soft:true});
defBlock(B.DIRT,'Erde','dirt',null,null,{hp:1,col:[.50,.36,.23],soft:true});
defBlock(B.STONE,'Fels','stone',null,null,{hp:3,col:[.50,.50,.53],give:[B.BRICK,1]});
defBlock(B.LOG,'Stamm','log_side','log_top','log_top',{hp:2,col:[.42,.32,.20],give:[B.PLANK,2],soft:true});
defBlock(B.LEAF,'Laub','leaf',null,null,{hp:1,col:[.22,.48,.20],soft:true});
defBlock(B.SAND,'Sand','sand',null,null,{hp:1,col:[.85,.80,.58],give:[B.GLASS,1],soft:true});
defBlock(B.BEDROCK,'Grundgestein','bedrock',null,null,{hp:Infinity,col:[.2,.2,.2]});
defBlock(B.WATER,'Wasser','water',null,null,{hp:Infinity,col:[.2,.45,.7]});
defBlock(B.SNOW,'Schnee','snow_side','snow','dirt',{hp:1,col:[.93,.95,.98],soft:true});
defBlock(B.PLANK,'Holz','plank',null,null,{hp:2,col:[.72,.55,.33],give:[B.PLANK,1],soft:true});
defBlock(B.BRICK,'Stein','brick',null,null,{hp:4,col:[.56,.56,.58],give:[B.BRICK,1]});
defBlock(B.METAL,'Metall','metal',null,null,{hp:6,col:[.55,.60,.66],give:[B.METAL,1]});
defBlock(B.GLASS,'Glas','glass',null,null,{hp:1,col:[.75,.90,.95],give:[B.GLASS,1],soft:true});
defBlock(B.LAMP,'Lampe','lamp',null,null,{hp:1,col:[1,.85,.5],give:[B.LAMP,1],soft:true});
defBlock(B.CRATE,'Beutekiste','crate_side','crate_top','crate_top',{hp:1,col:[.62,.45,.22],soft:true});
defBlock(B.BARREL,'Sprengfass','barrel_side','barrel_top','barrel_top',{hp:1,col:[.75,.18,.14],give:[B.BARREL,1],soft:true});
defBlock(B.ORE,'Erz','ore',null,null,{hp:4,col:[.75,.55,.30],give:[B.METAL,2]});
defBlock(B.PAD,'Sprungfeld','metal','pad_top','metal',{hp:1,col:[.3,.9,.95],give:[B.PAD,1],soft:true});
defBlock(B.MOSS,'Ruinenstein','moss',null,null,{hp:3,col:[.42,.50,.42],give:[B.BRICK,1]});
defBlock(B.CACTUS,'Kaktus','cactus_side','cactus_top','cactus_top',{hp:1,col:[.30,.55,.25],soft:true});
defBlock(B.PINE,'Nadeln','pine',null,null,{hp:1,col:[.14,.34,.24],soft:true});

/* Baumaterialien in der Reihenfolge der Bauleiste */
const BUILD_LIST=[B.PLANK,B.BRICK,B.METAL,B.GLASS,B.LAMP,B.PAD,B.BARREL];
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
   Farben: m = Metall, d = dunkel, w = Holz, a = Akzent (Seltenheitsfarbe), g = leuchtend */
const WEAPONS={
  pick:{name:'Spitzhacke',short:'Hacke',slot:0,kind:'melee',dmg:40,cd:.34,range:3.4,knock:6,
    model:[[.05,0,-.02,.05,.05,.52,'w'],[.30,0,.02,.07,.34,.07,'m'],[.30,0,.21,.05,.07,.05,'a'],[.30,0,-.17,.05,.07,.05,'a']]},
  pistol:{name:'Pistole',short:'Pistole',slot:1,kind:'hit',dmg:25,cd:.14,auto:false,mag:12,res:Infinity,reload:1.0,
    spread:.003,bloom:.010,kick:.020,range:90,fall:[28,65],head:2,pellets:1,sfx:'pistol',
    model:[[.04,0,.045,.058,.05,.27,'m'],[.03,0,0,.052,.045,.23,'d'],[-.05,0,-.09,.05,.14,.07,'d'],[.185,0,.045,.03,.03,.025,'d'],
      [.15,0,.078,.014,.018,.022,'a'],[-.07,0,.078,.04,.018,.022,'a'],[.045,0,-.04,.02,.035,.06,'d']]},
  rifle:{name:'Sturmgewehr',short:'Gewehr',slot:2,kind:'hit',dmg:21,cd:.095,auto:true,mag:30,res:240,reload:1.7,
    spread:.006,bloom:.008,kick:.011,range:120,fall:[38,85],head:1.8,pellets:1,sfx:'rifle',
    model:[[.02,0,0,.08,.12,.42,'m'],[.32,0,.01,.045,.045,.30,'d'],[-.08,0,-.11,.06,.16,.08,'w'],[.08,0,-.12,.05,.16,.07,'d'],[-.26,0,-.02,.06,.10,.16,'w'],[.12,0,.085,.03,.05,.16,'a']]},
  shotgun:{name:'Schrotflinte',short:'Schrot',slot:3,kind:'hit',dmg:13,cd:.72,auto:false,mag:6,res:48,reload:2.0,
    spread:.070,bloom:0,kick:.060,range:42,fall:[10,30],head:1.4,pellets:9,sfx:'shotgun',
    model:[[.08,0,.01,.09,.10,.50,'m'],[.30,0,-.05,.085,.06,.22,'w'],[-.10,0,-.10,.06,.15,.08,'w'],[-.26,0,-.04,.06,.11,.18,'w'],[.20,0,.075,.03,.03,.10,'a']]},
  sniper:{name:'Präzisionsgewehr',short:'Präzision',slot:4,kind:'hit',dmg:140,cd:1.05,auto:false,mag:5,res:30,reload:2.3,
    spread:.035,bloom:0,kick:.075,range:200,fall:[200,201],head:2.5,pellets:1,pierce:3,zoom:20,sfx:'sniper',
    model:[[.06,0,0,.07,.10,.56,'m'],[.46,0,.01,.04,.04,.36,'d'],[-.10,0,-.10,.055,.15,.07,'w'],[-.30,0,-.03,.06,.11,.20,'w'],[.08,0,.10,.05,.05,.26,'a'],[.08,0,.10,.062,.062,.04,'d']]},
  rocket:{name:'Raketenwerfer',short:'Rakete',slot:5,kind:'proj',proj:'rocket',dmg:170,radius:4.6,bp:.8,cd:.9,auto:false,
    mag:1,res:12,reload:1.7,spread:0,bloom:0,kick:.085,sfx:'rocket',
    model:[[.06,0,.03,.14,.14,.62,'m'],[.38,0,.03,.17,.17,.08,'d'],[-.24,0,.03,.17,.17,.08,'d'],[-.02,0,-.10,.06,.14,.07,'d'],[.14,0,.115,.04,.03,.20,'a']]},
  plasma:{name:'Plasmawerfer',short:'Plasma',slot:6,kind:'proj',proj:'plasma',dmg:30,radius:1.8,bp:0,cd:.105,auto:true,
    mag:40,res:200,reload:2.0,spread:.012,bloom:0,kick:.008,sfx:'plasma',
    model:[[.04,0,0,.10,.13,.40,'m'],[.30,0,.01,.07,.07,.22,'d'],[.42,0,.01,.09,.09,.05,'g'],[-.08,0,-.11,.06,.15,.08,'d'],[.02,0,.085,.05,.04,.24,'a'],[-.22,0,0,.08,.11,.12,'g']]}
};
const WEAPON_ORDER=['pick','pistol','rifle','shotgun','sniper','rocket','plasma'];

/* Projektile (Spieler und Gegner) */
const PROJ={
  rocket: {speed:36,grav:0, size:.16,life:5,  col:[1,.6,.2], trail:'smoke'},
  plasma: {speed:52,grav:0, size:.13,life:2.2,col:[.3,.95,1],trail:'spark'},
  grenade:{speed:19,grav:20,size:.13,life:2.2,col:[.3,.9,.3],bounce:true,fuse:true,r:5,dmg:150,bp:.75},
  spit:   {speed:17,grav:13,size:.18,life:5,  col:[.6,1,.2], r:2.2,dmg:16,bp:0,trail:'spark'},
  bolt:   {speed:24,grav:0, size:.12,life:4,  col:[1,.25,.35],r:1.4,dmg:11,bp:0,trail:'spark'},
  rock:   {speed:22,grav:15,size:.45,life:6,  col:[.5,.5,.52],r:3.6,dmg:30,bp:.7},
  supply: {speed:0, grav:5, size:.5, life:40, col:[1,.8,.3]}
};

/* Gegner: cost = Wellenbudget · from = ab welcher Welle · smash = reisst auch harte Blöcke ein */
const ENEMY={
  walker: {name:'Schlurfer', hp:75,  speed:2.7,dmg:10,hw:.30,hh:1.90,pts:50,  cost:1,  from:1,reach:1.5},
  runner: {name:'Hetzer',    hp:42,  speed:5.6,dmg:7, hw:.26,hh:1.55,pts:70,  cost:1.4,from:2,reach:1.4},
  spitter:{name:'Spucker',   hp:65,  speed:2.5,dmg:8, hw:.32,hh:1.70,pts:110, cost:2.4,from:3,reach:1.4},
  bomber: {name:'Sprengling',hp:48,  speed:4.4,dmg:48,hw:.36,hh:1.20,pts:90,  cost:2,  from:4,reach:2.3},
  drone:  {name:'Schwärmer', hp:38,  speed:5.2,dmg:11,hw:.35,hh:.60, pts:100, cost:2.4,from:5,reach:0,fly:true},
  brute:  {name:'Brocken',   hp:460, speed:2.0,dmg:28,hw:.55,hh:2.70,pts:260, cost:6,  from:6,reach:2.2,smash:true},
  boss:   {name:'Koloss',    hp:2800,speed:2.3,dmg:38,hw:.90,hh:4.20,pts:2000,cost:0,  from:99,reach:3.4,smash:true}
};
const ENEMY_TYPES=Object.keys(ENEMY);

/* Gewichte für Seltenheit je Beutequelle [gewöhnlich, selten, episch, legendär] */
const LOOT_RARITY={enemy:[70,24,5,1],elite:[0,58,33,9],crate:[42,38,16,4],supply:[22,45,26,7],boss:[0,0,58,42]};
const LOOT_WEAPONS=[['rifle',5],['shotgun',4],['sniper',3],['rocket',2],['plasma',1.6],['pistol',1.2]];
const LOOT_LIFE=120;

const MAT_NAMES={[B.PLANK]:'Holz',[B.BRICK]:'Stein',[B.METAL]:'Metall',[B.GLASS]:'Glas',[B.LAMP]:'Lampe',[B.PAD]:'Sprungfeld',[B.BARREL]:'Sprengfass'};
const DAY_LENGTH=420;              /* Sekunden für einen ganzen Tag */
const SAVE_SLOTS=3;
