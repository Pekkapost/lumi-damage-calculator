// Climbers tab: plays a fight of three against three, where every Lumi can faint, and looks for a team that wins.
// Loaded when the tab is opened. P holds what it needs from the page: the database, the damage formula and the skill and trait conditions.
window.CLIMBERS=P=>{
const {DB,SK,TR,SE,FH,ALLSP,SETW,SETF,WXSP,ENTRY,FLE,RESET,FIA,CROW,STREAM,eff,WX,FL,unit,starB,slug}=P;
const LEN=120,WAIT=12,lim=v=>v>5?5:v<-5?-5:v,cap=v=>v>5?5:v<0?0:v,is=(l)=>{const q=new Set(l.split(' '));return s=>q.has(s)};

// ---- what a skill does, read from its text ----
// Skills this simulation cannot play: traps, copies and random picks
const SKIP=is('broomwind dis-charged earth-spike fire-vortex flicker-assist frost-crystal magic-trick mimic poison-swamp sacrifice static-field vine-bind wheel-of-whims');
const DEB={Burn:'bu',Poisoned:'po',Paralyzed:'pa',Leeched:'le',Frostbite:'fr',Asleep:'as',Sting:'st'},N=x=>x?+x:0;
const compiled={};
const skill=id=>compiled[id]??=(()=>{
 const k=SK[id],full=k[4]||'',t=full.replace(/stack\(s\)/g,'stack').replace(/(\d+) stacks\b/g,'$1 stack').replace(/Level\(s\)/g,'Level').replace(/ - Variant/g,'');
 const c=/^(\d+) SP$/.exec(k[3]||''),h=/^(\d+)% (Max )?HP$/.exec(k[3]||''),o={id,name:k[0],ty:k[1],p:N(k[2]),c:c?+c[1]:0,hc:h?+h[1]/100:0,cur:!!h&&!h[2],on:{},me:{},fx:0};
 o.exertion=!!h;o.skip=SKIP(id)||!c&&!h;
 const say=t.split(/(?<=\.)\s+/);
 // debuffs on the enemy, with their chance. Conditional sentences are handled by name further down
 for(const q of say){
  if(/^(For (every|each)|If |When |Each stack|Every 1|Converts|During)/.test(q)&&!/^If this skill/.test(q))continue;
  const ch=/(\d+)% chance/.exec(q),pr=ch?+ch[1]/100:1;
  for(const m of q.matchAll(/(\d+) stack of (Burn|Poisoned|Paralyzed|Leeched|Frostbite|Sting)\b([^.,]*)/g)){
   const own=/^ (to User)\b/.test(m[3])||/(?:User (?:gains|gain)|Grants User)[^.]*$/.test(q.slice(0,m.index)),both=/to (it|all Lumi|target enemy Lumi|all enemy Lumi[^.]*) and (User|all your Lumi)/.test(m[3]);
   if(/remov|spread/i.test(q.slice(Math.max(0,m.index-12),m.index)))continue;
   const f=DEB[m[2]];if(!own)o.on[f]=(o.on[f]||0)+m[1]*pr;if(own||both)o.me[f]=(o.me[f]||0)+ +m[1];
   if(/all Lumi of target enemy|field \+ bench/.test(m[3]))o.wide=1}
  if(/appl(y|ying) Asleep/.test(q)||/applies Asleep/.test(q)){if(/to User/.test(q))o.me.as=1;else{o.on.as=pr;if(/all Lumi on the field/.test(q))o.me.as=1}}
  // levels
  for(const m of q.matchAll(/(reduc\w+|increas\w+) (its|target enemy Lumi's|the target's|User's|all enemy Lumi \(field\)'s|both your and ally's Lumi \(field\)'s) (Attack and Defense|Attack|Defense) Levels? by (\d)(?: and (Defense|Attack) Levels? by (\d))?/gi)){
   const s=/^inc/i.test(m[1])?1:-1,on=/User|both/i.test(m[2])?o.me:o.on,p=/on CRIT/.test(q)?.05:pr,add=(w,v)=>{if(/Att/.test(w))on.a=(on.a||0)+s*v*p;if(/Def/.test(w))on.d=(on.d||0)+s*v*p};
   add(m[3],+m[4]);if(m[5])add(m[5],+m[6])}
  let m;if(m=/reduce its Defense Level by (\d)/.exec(q)){if(!o.on.d)o.on.d=-m[1]*pr}
  if(m=/User gains (\d) Defense Level/.exec(q))o.me.d=(o.me.d||0)+ +m[1];
  // Swift and Wet
  if(m=/(?:gains|Grants|applying|applies|and) (\d) stack of Swift/.exec(q)){o.me.sw=+m[1];if(/all your/.test(q))o.all=1}
  if(m=/(?:gains|Grants User|applying|applies|and) (\d) stack of Wet/.exec(q)){if(!/switched-in|next Lumi/.test(q))o.me.wet=+m[1]}
  // healing
  if(m=/^If this skill defeats[^.]*?(\d+)% of Max HP/.exec(q))o.koh=m[1]/100;
  else if(!/Upon|once/.test(q)&&(m=/(?:restor\w+|heals?)[^.%]*?(\d+)% (?:of )?(?:User's )?Max HP/i.exec(q))){if(/all your Lumi|allied Lumi \(field \+ bench\)/.test(q))o.hall=m[1]/100;else if(/other Lumi/.test(q))o.hoth=m[1]/100;else if(!/when your Lumi|for every|each/i.test(q))o.heal=m[1]/100}
  if(m=/with (\d+)% Life Steal/.exec(q))o.ls=m[1]/100;
  if((m=/(\d+)% Pierce/.exec(q))&&!/each|when|if|based/i.test(q))o.pierce=m[1]/100}
 // text that is about a condition
 const F={ 'icing-command':o=>{o.pre=1},'icing-command-variant':o=>{o.pre=1},'sweet-smash':o=>{o.pre=1},'dragon-rage':o=>{o.pre=1;o.pierce=.2},
  'armor-break':o=>{o.strip=1},'dancing-flames':o=>{o.pierce=.3},'healing-strike':o=>{o.ls=.5},'charge-up':o=>{o.chg=1},polish:o=>{o.pol=5},'fall-asleep':o=>{o.heal=.4;o.me={as:1};o.on={}},
  'moon-chase':o=>{o.heal=.2},'sunny-day':o=>{o.heal=.2;o.on={}},'warm-up':o=>{o.me.a=2},'swan-lake':o=>{o.hall=.1},'cleansing-wind':o=>{o.reset=1},'sleepwalk':o=>{o.on={}},
  'gloves-off':o=>{o.even='d'},'gloves-off-variant':o=>{o.even='a'},'tidal-surge':o=>{o.wetn=5},deluge:o=>{o.wetn=3},wave:o=>{o.wetn=2;o.me={}},'focus-blast':o=>{o.me.a=-1},'mud-charge':o=>{o.me.d=-1},
  'baton-pass':o=>{o.pass=1},'call-for-help':o=>{o.me={};o.nxt={a:1}},'earth-retreat':o=>{o.me={};o.nxt={d:1}},'water-retreat':o=>{o.me={};o.nxt={wet:1}},'shadow-bite':o=>{o.me={};o.nxt={wet:1,sw:1}},
  'twinkling-star':o=>{o.heal=.1},'passion-crush':o=>{o.on={};o.me={bu:1}},'fire-of-wrath':o=>{o.me={bu:2};o.on={}},'double-edge':o=>{o.recoil=.2},'student-punch':o=>{o.steal=1},'fluttering-colors-variant':o=>{o.me.a=.5;o.me.d=.5},
  'nine-toothed-rake':o=>{o.heal=0;o.rake=1},'dream-eater':o=>{o.dream=1},'one-empire':o=>{o.pierce=.2},'snowfall-exclusive':o=>{o.on.fr=1},'burning-ambition':o=>{o.me={sw:1}},'dark-star-ray':o=>{o.on.as=1;o.me.as=1},nightdome:o=>{o.on.as=1;o.me.as=1},
  hypnotize:o=>{o.on.as=1},'leaf-storm':o=>{o.leafs=1},'spiral-scale':o=>{o.me.a=.5;o.on.a=.5},'sock-swing':o=>{o.me={a:1,d:1}},'light-blade-assault':o=>{o.me={d:1};o.once=1},'shadowblade-assault':o=>{o.me={a:1};o.once=1},
  'gingerbread-charge':o=>{o.on={a:-.5,d:-.5}},'always-deliver':o=>{o.on={rnd:1}},'moyu-mayhem':o=>{o.on={rnd:1}},'blind-charge':o=>{o.me={a:1,d:1};o.on={rnd:1}},'synergy-strike':o=>{o.me={a:1,d:1,sw:1}},
  'healing-light':o=>{o.hall=.15},devotion:o=>{o.hall=.15},'fluffy-pounce':o=>{o.on={a:-1}},'ice-shard':o=>{o.on={fr:1}},scorch:o=>{o.on={bu:2};o.me={bu:1}},'spider-web':o=>{o.on={po:.75,pa:.75}},'wind-bullet':o=>{o.me={}},'flying-leaf':o=>{o.me={a:.3}},'petal-vortex':o=>{o.vort=1},'petal-vortex-variant':o=>{o.vort=.5},'petal-cyclone':o=>{o.on={le:1,d:-1}},'born-from-fire':o=>{o.on={le:1,bu:1,d:-1}}};
 F[id]?.(o);
 o.out=!/Glimmerlight|Prismatic|Glowfire|Cat Treat|Wishing|will not leave/.test(full)&&/(User leaves|and leaves|then leaves|User enters Ambush state and leaves)/.test(full)&&!/randomly triggers/.test(full);
 o.die=/turns defeated/.test(full);o.push=/forcing (it|target enemy Lumi) to leave/.test(full);o.low=/^Available when User's HP is below 50%/.test(full);
 o.w=SETW[id]||'';o.f=SETF[id]||'';o.se=SE[id];o.cnt=o.se?count(o.se,id):null;o.spend=ALLSP[id]?.[0]||0;o.res=/^element-resonance/.test(id)&&/of that type/.test(full);o.flip=/^frost-(claw|spike)/.test(id);
 o.glow={'flowing-glimmers':.075,'fluttering-colors':.1,'twinkling-glow':.05}[id]||0;
 // rough worth of the effects, for choosing when to use the skill
 o.fx=Object.keys(o.on).length+Object.keys(o.me).length;return o})();

// ---- counts that a condition of a skill or trait asks for. u: the user, v: the enemy in front of it, z: its team, g: the fight ----
const kinds=v=>(v.bu>0)+(v.po>0)+(v.pa>0)+(v.le>0)+(v.fr>0)+(v.as>0)+(v.st>0);
const share=x=>Math.max(0,Math.min(1,x.hp/x.H)),down=z=>z.m.reduce((q,x)=>q+(x.hp<=0),0);
const LAB={'Kinds of debuff on the boss':(u,v)=>Math.min(5,kinds(v)),'SP saved':(u,v,z,g,k)=>Math.max(0,k.c-u.paid),'Leeched on the boss':(u,v)=>v.le,'Swift on the Lumi':u=>u.sw,'Poisoned on the boss':(u,v)=>v.po,'Burn and Poisoned on the boss':(u,v)=>v.bu+v.po,
 'Uses since it entered':(u,v,z,g,k)=>u.n1[k.id]||0,'Uses before this one':(u,v,z,g,k)=>u.n2[k.id]||0,'Skills of its type used by your team':(u,v,z,g,k)=>z.typ[k.ty]||0,'Fated Fire stacks':u=>u.fate,'First skill to hit the boss':(u,v)=>+!v.hs,
 'Boss is Asleep':(u,v)=>+(v.as>=.5),'Asleep effects used up':(u,v)=>(u.as>=.5)+(v.as>=.5),'Flicker Skills used by your team':(u,v,z)=>z.fu,'Your team used 2 Flicker Skills':(u,v,z)=>+(z.fu>1),Enhanced:u=>u.enh,'Paralyzed on the boss':(u,v)=>v.pa,'First skill since it entered':u=>+!u.ns,
 'Defeated teammates':(u,v,z)=>down(z),'Basic attacks since it entered':u=>u.nb,'Wet on the Lumi':u=>u.wet,'Times it entered':u=>Math.min(5,u.ent)-1,'HP left':u=>Math.round(share(u)*10),'Its HP':u=>+(share(u)<.3),
 'HP of Little Red Peach on your team':(u,v,z)=>{const q=z.m.find(x=>x.s==='little-red-peach');return q?Math.round(share(q)*10):0},'Used twice already in this duel':(u,v,z,g,k)=>+((u.n2[k.id]||0)>1),'Asleep, with levels above 7':()=>0,
 'FRiENDS in Action Lumis on your team':(u,v,z)=>Math.max(0,z.m.filter(x=>x.fia).length-1),'Hits':(u,v,z,g,k)=>k.id==='spinning-iceblade'?1.5:(u.n2[k.id]||0)%2?2.5:0,'Its type now':(u,v,z,g,k)=>(u.n2[k.id]||0)%2,
 'The verdict':()=>.5,'SP bonus':(u,v,z)=>z.sp/10,'Defeated Purr-fect Date teammates':(u,v,z)=>z.m.filter(x=>x!==u&&x.hp<=0&&x.date).length,'Defeated Slimes':()=>0,Baubles:()=>0,'Bud stacks':u=>Math.min(20,Math.floor(u.tb/5)),'Cat Treats':u=>u.cat,
 'Skills already used':u=>u.nt,'Basic attacks since a skill hit it':u=>u.nbs,'Burn stacks gained':u=>u.bu,'Skill hits taken':u=>u.hs,'Times it switched skills':u=>u.alt,'Strong skills used':u=>u.str,'Swift stacks gained':u=>u.sw,'Times it gained Wet':u=>u.wg,'Wet gained on the field':u=>u.wg,
 'Boss has a debuff':(u,v)=>+(kinds(v)>0),'Ice Blades':(u,v,z)=>cap(Math.floor((z.typ.Ice||0)/2)),'Skill use':u=>u.nt%2,'Training stacks':(u,v,z)=>Math.min(3,z.train),'First skill hit since it entered':u=>+!u.hs,'Types on your team':(u,v,z)=>z.types-1,
 'Carries Cat Treats':u=>+(u.cat>0),'Otters alive on your team':(u,v,z)=>Math.max(0,z.m.filter(x=>x.otter&&x.hp>0).length-1),Asleep:u=>+(u.as>=.5),'Fell below 50% HP':u=>u.low,'Sting on the boss':(u,v)=>v.st,'In Stealth':u=>+!u.hs,'No Shadow Mark on the boss yet':(u,v)=>+!v.once};
const count=(o,id)=>{if(o.o==null)return ()=>0;const top=Array.isArray(o.o)?o.o.length-1:o.o,f=LAB[o.l];
 if(/^SP (spent|when used)$/.test(o.l)){const c=SK[id][3].match(/\d+/)[0];return (u,v,z)=>Math.max(0,Math.min(top,Math.floor(o.l==='SP spent'?u.paid:z.sp)-c))}
 if(o.l==='SP paid')return u=>Math.max(0,Math.min(top,7-u.paid));
 return f?(u,v,z,g,k)=>Math.max(0,Math.min(top,f(u,v,z,g,k))):()=>typeof o.d==='number'?o.d:0};
const trait={};
const TRC=s=>trait[s]??=(()=>{const o=TR[s];if(!o||s==='pterolux'||s==='netherfang-variant')return null;
 const grp=s==='leafkat'?'Grass':s==='rainkat'?'Water':'';let c=count(o,s);
 if(/^(cupony|tubsteed|tubtrotter)$/.test(s))c=u=>+(share(u)<.5);if(s==='barcrow'||CROW.has(s))c=(u,v,z)=>Math.min(3,z.train);
 if(grp)c=(u,v,z)=>(grp==='Grass'?v.le:u.wet)>0?Math.min(3,z.m.filter(x=>x.ty.includes(grp)).length):0;
 return {f:o.f,c}})();

// ---- a Lumi as it enters the fight ----
const SK0=s=>{const I=DB[s][7];return I.k&&SK[I.k]?skill(I.k):null};
const learnable=s=>(DB[s][7].l||[]).map(slug).filter(i=>SK[i]&&!skill(i).skip);
const BLANK={a:0,d:0,bu:0,po:0,pa:0,le:0,fr:0,as:0,st:0,wet:0,sw:0,sh:0,tl:0,shd:0,ins:0,ex:0,enh:0,chg:0,pol:0,ns:0,nt:0,nb:0,nbs:0,nx:5,hs:0,tb:0,ent:0,fate:0,rev:1,low:0,alt:0,str:0,wg:0,cat:0,once:0,paid:0,last:'',glow:0,glown:0};
// o: {s, lv, stars, up, dn, k: learned skill, mine, cab, b: base stats, a: basic attack, ex: exclusive skill}. The enemy has no Cabinet and no nature
const none={a:0,d:0,h:0,sa:0,sd:0,sh:0,dm:0,rd:0};
// weak: enemies on normal stages have stats lower by this factor, and damage lower by its square (seen)
// what a Season Lumi deals and takes in Season, compared with any other. Given by a player, not checked in a fight yet
const SEASON=[1.2,.8];
// keep: the part of damage based on Max HP that is left after Steadfast
const make=o=>{const x=DB[o.s],I=x[7],lv=Math.max(1,o.lv),b=(o.b||x[2]).map(q=>q/(o.weak||1)),u=unit({lv,asc:lv===10,up:o.up||'',dn:o.dn||'',b,cab:o.mine?o.cab:none}),a=o.a||[x[3][0],x[3][1],I.i,I.e];
 // the page's formula, before it is divided by the target's Defense
 const f={s:o.s,name:x[0],ty:x[1],b,H:u.H,D:u.D,pow:8/3*u.g*u.ga*u.rd*u.rh/(o.weak||1),star:starB(o.s,o.stars)/100,dm:o.mine?1+o.cab.dm/100:1,rd:o.mine?1-o.cab.rd/100:1,ap:a[0],at:a[1],iv:a[2],rg:a[3],k:[o.ex||SK0(o.s),o.k?skill(o.k):null].filter(k=>k&&!k.skip),lk:o.k||'',
  t:lv>=10?TRC(o.s):null,q:lv>=10?o.s:'',fia:FIA.has(o.s),otter:o.s.startsWith('otter'),date:/^(super-peach|big-bad-goma|little-red-peach)$/.test(o.s),mine:!!o.mine,keep:1-(o.stead||0),bare:!!o.bare};
 if(o.season){f.dm*=SEASON[0];f.rd*=SEASON[1]}
 f.st={};for(const t of P.T)f.st[t]=f.ty.includes(t)?1.25:1;return f};
const fresh=f=>({...BLANK,f,s:f.s,q:f.q,ty:f.ty,H:f.H,hp:f.H,fia:f.fia,otter:f.otter,date:f.date,n1:{},n2:{}});
const side=(L,mine,fk)=>{const m=L.map(fresh);return {m,at:0,sp:3,next:0,sw:0,mine,typ:{},train:0,types:new Set(L.flatMap(x=>x.ty)).size,fu:0,fc:1,ring:0,fk:mine?fk:'',turn:0,up:1}};
// TAP: seconds between your switch and your next tap. A skill stops the clock, so it costs nothing. LAG: seconds you need to see that a new enemy has come in, or that your own Lumi is gone or a Shield is up, and to tap
let LAG=0;const lagged=(x,f)=>{const was=LAG;LAG=x;try{return f()}finally{LAG=was}},TAP=.5,ready=g=>Math.max(g.since+LAG,g.busy);
const start=(A,B,fk)=>{const g={t:0,since:-99,busy:0,W:'',F:'',z:[side(A,true,fk),side(B,false)],log:null,over:0};enter(g,0,0,1);enter(g,1,0,1);g.z[0].next=A[0].iv;g.z[1].next=B[0].iv;return g};
const copy=g=>({...g,log:null,pick:null,go:null,z:g.z.map(z=>({...z,typ:{...z.typ},m:z.m.map(u=>({...u,n1:{...u.n1},n2:{...u.n2}}))}))});

const wx=(g,t)=>(g.W&&WX[g.W].includes(t)?1.2:1)*(g.F&&FL[g.F].includes(t)?1.2:1);
const lvl=k=>k>=0?1+.2*k:1/(1-.2*k);
const effs={},ef=(t,v)=>effs[t+v.s]??=eff(t,v.ty);
// one hit. k: the skill, or null for a basic attack. Crits are counted as their average
const NO={};
const dmg=(g,i,u,v,k,bench)=>{const z=g.z[i],y=g.z[1-i],T=u.f.t,V=v.f.t,ctx={auto:!k,w:g.W,bal:v.a,al:u.a,dl:u.d,div:v.ty.includes('Divine'),ex:!!k&&k===u.f.k[0],id:k?k.id:''};
 const X=T?T.f(T.c(u,v,z,g,k),ctx):NO,R=V?V.f(V.c(v,u,y,g,null),{auto:!k,w:g.W,bal:u.a,al:v.a,dl:v.d,div:false,id:''}):NO;
 let A=lim(X.set??u.a+(X.al||0)),D=lim(v.d+(R.dl||0)),ty=k?k.ty:u.f.at,Y=NO,crit=.05+(X.crit||0),pw;
 if(k){if(!k.p)return 0;
  if(k.se)Y=k.se.f(k.cnt(u,v,z,g,k),{A,D:lim(u.d+(X.dl||0)),bal:v.a,w:g.W,ds:v.ty,fk:u.enh?'inspire':'',sip:0,types:z.types});
  if(Y.ty)ty=Y.ty;if(k.id==='milky-way'&&g.W==='night')ty='Dark';A=lim(A+(Y.al||0));crit+=Y.crit||0;
  // Frostbite adds its power to every hit, after the skill's own bonus and Inspire
  const n=Y.n??1;pw=X.pw===0?0:n*((k.p)*(Y.pm??1)+(Y.p||0)+40*u.chg)*((Y.m??1)+.8*u.ins+(X.pw??1)-1)+10*Math.min(5,v.fr+(Y.fb||0))*(Y.fh??n*(FH[k.id]||1));
  if(k.strip)D=Math.min(0,D)}
 else{pw=u.f.ap*(u.pol>0?2:1)*(X.pw??1);if(k===null&&/^(lynx)/.test(u.s))ty=(u.n2[u.f.k[0]?.id]||0)%2?'Dark':'Ice'}
 let q=pw*(X.st||u.f.st[ty]||1)*ef(ty,v)*wx(g,ty);for(const L of [X.ex,Y.ex])if(L)for(const [p,t] of L)q+=p*(u.f.st[t]||1)*ef(t,v)*wx(g,t);
 crit=Math.min(1,crit);
 let r=u.f.pow/v.f.D*q*lvl(A)/lvl(D)*Math.max(0,1+u.f.star-v.f.star)*u.f.dm*v.f.rd*(X.m||1)*(1+((X.cx||1.5)-1)*crit)*(R.tk||1)*(k?R.tks||1:1)*z.up;
 if(g.W==='sun'&&!SUN(v.q)&&y.m.some(x=>x.hp>0&&SUN(x.q)))r*=.85;if(u.le>0&&y.m.some(x=>x.hp>0&&x.q==='lilirius')&&u.q!=='lilirius')r*=1-.1*cap(u.le);
 // Snowfall: all of the target's Max HP on top at 5 Frostbite
 if(k&&k.id==='snowfall-exclusive'&&v.fr>=5)r+=v.H*v.f.keep;
 return bench?r*bench:r};
const SUN=is('sunbelle sundoll sunymph'),GEL={blazelym:'bu',pyrolime:'bu',buzzlym:'pa',electlime:'pa',cryolime:'fr',crystalym:'fr',graslime:'le',mycelym:'le',noclime:'po',umbralym:'po'},FORT=is('hexdeer nimbuselk rainbowdeer trideer'),
 ZAP=is('zaphound zaphound-variant zappup'),FLOR=is('floragon floragon-variant'),IRON={clawrret:.15,clawtinel:.15,clawtower:.15,'clawrret-variant':.1},OUTH={jellibae:.2,jellibow:.2,jellistel:.2,wizpiggy:.25,'wizpiggy-variant':.15},BAT=is('batrix nibbat sythbat sythbat-variant'),
 LYC=is('lycanite lycanite-variant lycub'),TOM=is('lil-tomato old-tomato teen-tomato'),FATE={ennefox:[9,2,.9],hexfox:[6,1,.6],trifox:[3,1,.3],'storm-ennefox':[9,2,.9]},SHELL=is('rochelon rocktle'),FLUF={flufferfly:[.5,.5],flufferpillar:[.5,.5],fluffocoon:[.5,.5],'flufferfly-variant':[.6,.3]},IMM=is('otterknight headless-knight');
const heal=(u,h)=>{if(u.hp>0)u.hp=Math.min(u.H,u.hp+h*u.H)};
const DN={bu:'Burn',po:'Poisoned',pa:'Paralyzed',le:'Leeched',fr:'Frostbite',st:'Sting'};
// a debuff on v from u, with what the traits of the user add
const put=(g,i,v,f,n,u)=>{if(!n||v.hp<=0||IMM(v.q))return;const q=u?.q;if(f==='rnd'){for(const w of ['bu','po','pa','le','fr'])v[w]=cap(v[w]+n/5);return}
 if(q){if(f==='bu'&&(q==='charlet'||q==='charwyn'))n++;if(f==='fr'&&(q==='coldrake'||q==='frostdrake'))n++;if(f==='le'&&(q==='florlet'||q==='florwyn'))n++;if(f==='bu'&&q==='infernadra')v.d=lim(v.d-1);if(f==='bu'&&/^(flamblades|flameow|flaricat)$/.test(q))u.sw=cap(u.sw+1);if(f==='le'&&q==='fruflare')v.bu=cap(v.bu+1);if(f==='po'&&/^(muskit|muskyx|mustinja)$/.test(q))for(const w of ['bu','pa','le','fr'])v[w]=cap(v[w]+n/4)}
 if(f==='as'){if(v.q!=='moonbaa')v.as=Math.min(1,v.as+n);return}v[f]=cap(v[f]+n);
 if(v.bu+v.po+v.pa+v.le+v.fr>=2&&v.rev&&/^(boxeroo|puncheroo)(-variant)?$/.test(v.q)){v.rev=0;v.bu=v.po=v.pa=v.le=v.fr=v.as=0;v.a=Math.max(0,v.a);v.d=Math.max(0,v.d)}};
const lev=(u,w,n)=>{if(u.hp>0)u[w]=lim(u[w]+n)};
const wetten=(u,n)=>{if(!n)return;u.wet=cap(u.wet+n+(u.q==='shrielet'||u.q==='shriewyn'?1:0));u.wg++;if(u.q==='torpedark')u.sw=cap(u.sw+1)};
const flick=(g,z,n)=>{const full=z.mine?30:FOE.charge;z.ring+=n;while(z.ring>=full){z.ring-=full;z.fc++}};

const say=(g,i,kind,u,x)=>{if(g.log)g.log.push({t:g.t,i,kind,s:u.s,...x})};
const front=(g,i)=>g.z[i].m[g.z[i].at];
// v comes in for side i
const enter=(g,i,j,first,why='')=>{const z=g.z[i],y=g.z[1-i];z.at=j;const u=z.m[j],v=y.m[y.at];u.ent++;u.tin=g.t;if(!first&&(i||why==='sent off'||why==='faint'))g.since=g.t;Object.assign(u,{ns:0,nb:0,nbs:0,hs:0,wg:0,alt:0,str:0,once:0,sh:0,ins:0,ex:0,chg:0,pol:0,n1:{}});z.next=g.t+u.f.iv/2;
 if(z.nxt){for(const k in z.nxt)u[k]=k==='a'||k==='d'?lim(u[k]+z.nxt[k]):cap(u[k]+z.nxt[k]);z.nxt=null}
 say(g,i,first?'start':'enter',u,{why});const q=u.q;if(ENTRY[q]){g.W=ENTRY[q][0]||g.W;g.F=ENTRY[q][1]||g.F}
 if(/^(gray|orange|koi)-sharkitty$/.test(q))u.cat=4;if(q==='lunalarc'){z.sp=Math.min(10,z.sp+1);y.sp=Math.max(0,y.sp-1)}if(q==='socklette')u.sw=cap(u.sw+.5),wetten(u,.5);
 if(v&&v.hp>0){if(q==='charigon')lev(v,'d',-2);if(FORT(q))lev(v,'a',-2);if(ZAP(q))put(g,1-i,v,'pa',1,u);if(/^meteofly/.test(q)){hurt(g,1-i,v,dmg(g,i,u,v,WISH),u);u.as=1}
  if(v.q==='bluesaur-goma')lev(u,'d',-1);if(v.q==='pinkasaur-peach')lev(u,'a',-1);if(FLOR(v.q))put(g,i,u,'le',1);if(IRON[v.q])heal(v,IRON[v.q])}
 settle(g)};
const WISH={id:'star-wish',ty:'Psychic',p:35,on:{},me:{}};
// the Lumi in front of side i leaves the field alive
const leave=(g,i)=>{const u=front(g,i),z=g.z[i];if(OUTH[u.q])heal(u,OUTH[u.q]);if(u.q==='stealbat'){z.sp=Math.min(10,z.sp+1);g.z[1-i].sp=Math.max(0,g.z[1-i].sp-1)}if(u.q==='latteccino'&&u.rev){u.rev=0;heal(u,.2);z.sp=Math.min(10,z.sp+2)}
 if(/^sandlord/.test(u.q))z.nxt={...z.nxt,a:u.a,d:u.d};z.up=u.q==='dancyduck-variant'?1.15:1;const v=front(g,1-i);if(/^(hoverhound|levipup|netherfang)$/.test(v.q)&&(u.bu||u.po))z.nxt={...z.nxt,bu:u.bu,po:u.po};u.a=u.d=u.tl=0;u.as=0};
const alive=(g,i)=>g.z[i].m.map((u,j)=>j).filter(j=>g.z[i].m[j].hp>0&&j!==g.z[i].at);
const turnIn=(g,i,w,why)=>{const L=alive(g,i);if(!L.length)return false;leave(g,i);if(!i&&g.t>0)g.ans=g.t+SLOW;enter(g,i,w!=null&&L.includes(w)?w:i?nextFoe(g,L):bestIn(g,L),0,why);return true};
const nextFoe=(g,L)=>{const a=g.z[1].at;return L.find(j=>j>a)??L[0]};
// which of your Lumis is best placed against the enemy in front: more HP left, better matchup
const fit=(g,j)=>{const u=g.z[0].m[j],v=front(g,1);return share(u)*(ef(u.f.k[0]?.ty||u.f.at,v)/Math.max(.4,ef(v.f.k[0]?.ty||v.f.at,u)))};
const bestIn=(g,L)=>L.reduce((a,b)=>fit(g,b)>fit(g,a)+1e-9?b:a);
const hurt=(g,i,v,d,by)=>{if(!(d>0)||v.hp<=0)return;const was=share(v);v.hp-=d;const now=share(v),q=v.q;
 if(v.hp>0){if(i&&!v.shd&&now<=FOE.shieldAt&&v===front(g,1)&&!v.f.bare&&!(g.ans&&g.t>=g.z[1].sw&&FOE.answer(g)>=0)){v.shd=1;if(g.z[1].fc>0&&!FOE.noShield(q)){g.z[1].fc--;v.sh=1;g.since=g.t;blessed(v);say(g,1,'flick',v,{id:'Shield'})}}if(FLUF[q]&&now<FLUF[q][0]&&v.rev>0){v.rev=q==='flufferfly-variant'&&v.rev===1?.5:0;heal(v,FLUF[q][1]);v.as=1}if(q==='snoozpider'&&now<.5&&!v.low)v.low=1;if(LYC(q)&&now<.5&&!v.low){v.low=1;v.sw=cap(v.sw+1)}
  if(q==='sandy-sujen')for(const l of [.85,.7,.55,.4,.25])if(was>=l&&now<l)flick(g,g.z[i],8);const p=now<.5&&g.z[i].m.find(x=>x.q==='psykat'&&x.rev);if(p){p.rev=0;heal(v,.3);if(by)put(g,1-i,by,'as',1)}}
 else{const F=FATE[q];if(F&&v.fate>=F[0]){v.fate=0;v.hp=F[2]*v.H;say(g,i,'back',v)}else if(q==='zhu-que'&&v.rev){v.rev=0;v.hp=Math.min(1,.4+.04*g.z[i].m.reduce((s,x)=>s+x.bu,0))*v.H;say(g,i,'back',v)}else if(q==='puncheroo-variant'&&v.rev){v.rev=0;v.hp=.1*v.H;say(g,i,'back',v)}}};
// takes fainted Lumis off the field and brings in the next ones
const settle=g=>{for(let guard=0;guard<8;guard++){let hit=false;for(const i of [0,1]){const z=g.z[i],u=z.m[z.at];if(u.hp>0||g.over)continue;hit=true;u.hp=0;say(g,i,'faint',u);const v=front(g,1-i),q=u.q,y=g.z[1-i];
   for(const w of [...z.m,...y.m])if(w.hp>0&&FATE[w.q]){const F=FATE[w.q];w.fate=Math.min(F[0],w.fate+F[1]+(w.q==='storm-ennefox'?+(g.F==='elec'):+(u.bu>0)))}
   if(v.hp>0){if(GEL[q])put(g,1-i,v,GEL[q],2);if(q==='lucelym'||q==='luxlime')lev(v,'a',-2);if(q==='roclym'||q==='terralime')lev(v,'d',-2);if(q==='melolime'||q==='pumplime'){put(g,1-i,v,'as',1);z.sp=Math.min(10,z.sp+1)}if(/^(cupony|tubsteed|tubtrotter)$/.test(q)){heal(v,.2);y.sp=Math.min(10,y.sp+2)}
    if(TOM(v.q)){heal(v,.15);y.sp=Math.min(10,y.sp+1)}if(v.q==='mega-tomato')y.sp=Math.min(10,y.sp+1);if(v.q==='komodeon')heal(v,.15);if(/^(hoverhound|levipup|netherfang)$/.test(v.q)&&(u.bu||u.po))z.nxt={...z.nxt,bu:u.bu,po:u.po}}
   if(q==='aqualime'||q==='finlym')for(const w of z.m)if(w.hp>0)wetten(w,1);
   const L=alive(g,i);if(!L.length){g.over=i?1:-1;return}
   enter(g,i,i?nextFoe(g,L):g.pick?g.pick(g,L):bestIn(g,L),0,i?'':'faint');g.ans=i?g.t+SLOW:0;if(i)g.rush=1;
   // the next Lumi is picked while the fight clock stands still
   if(g.over)return}
  if(!hit)return}};

// SP a skill costs right now
const cost=(g,i,u,k)=>{if(k.hc)return 0;const z=g.z[i],v=front(g,1-i),y=g.z[1-i],w=WXSP[k.id];let c=k.c;
 switch(k.id){case 'end-of-all':c-=Math.max(0,Math.min(5,u.a-v.d));break;case 'nimbus-grace':c-=kinds(u)+(u.a<0?-u.a:0)+(u.d<0?-u.d:0);break;case 'blazing-inferno':c-=u.bu;break;case 'entrenched':c-=Math.min(5,kinds(v)+(v.a<0)+(v.d<0));break;case 'dying-fire':c-=v.bu;break;case 'focus-blast':c-=Math.max(0,u.a);break;
  case 'milky-way':case 'rainbow-convergence':c=Math.max(2,c-z.fu);break;case 'frostspike':c-=z.m.filter(x=>x.ty.includes('Ice')).length;break;case 'dark-star-ray':c-=z.m.filter(x=>x.ty.includes('Dark')).length;break;case 'lily-bloom':c-=v.le;break;case 'twinkling-star':c+=u.n1[k.id]||0;break;case 'nine-tailed-thunder':c-=Math.floor(u.fate/3);break;case 'snowfall-exclusive':c-=u.enh?2:0}
 if(w&&(w[0]===g.W||w[0]===g.F))c-=w[1];if(g.W==='rain'&&/^shriegon/.test(u.q))c-=2;if(/^(gambir|gambir-variant|pokerfowl)$/.test(u.q)&&!u.ns)c-=u.ent>6?4:u.ent>3?3:u.ent>1?2:1;if(u.q==='pigsy-lipu')c+=u.nt%2?1:-1;
 if(v.hp>0){if(/^cry(sion|spaw|swolf)$/.test(v.q))c+=u.fr>=5?3:u.fr>=3?2:u.fr>=1?1:0;if(v.q==='skollfang')c+=Math.floor(u.fr);if(v.q==='lilirius'&&!u.ty.includes('Divine'))c++}
 return Math.max(k.id==='end-of-all'?3:1,Math.min(10,Math.ceil(c-u.wet-1e-6)))};
const can=(g,i,u,k,free)=>{if(k.low&&share(u)>=.5)return false;if(k.id==='fall-asleep'&&u.as>=.5)return false;if(free)return u.nx>=5&&u.hp>.08*k.c*u.H*1.001;
 if(k.hc)return (!k.exertion||u.nx>=5)&&u.hp>k.hc*(k.cur?u.hp:u.H)*1.001+1;return g.z[i].sp+1e-6>=cost(g,i,u,k)};
// Pterolux's trait, for its whole team. It keeps working after Pterolux has fainted (seen)
const terror=(g,i,u)=>{const z=g.z[i];if(!z.m.some(x=>x.q==='pterolux'))return;const v=front(g,1-i);if(!v.ty.includes('Divine'))v.a=v.d=Math.min(v.a,v.d);if(u.q==='pterolux')u.a=u.d=Math.max(u.a,u.d)};
const thorn=(u,v)=>{if(u.q==='thornbloom'||/^bloom(-variant)?$/.test(u.q))u.sw=v.le;if(u.q==='thornbloom'||u.q==='bloomveil'){const w=u.q==='thornbloom'?'a':'d',x=Math.floor(v.le);u[w]=lim(u[w]-u.tl+x);u.tl=x}if(BAT(u.q)){const h=share(u);u.sw=h>.95?5:h>.9?4:h>.5?3:h>.3?2:h>.1?1:0}};
// uses a skill. free: paid with HP through Exert
const cast=(g,i,k,free)=>{const z=g.z[i],y=g.z[1-i],u=front(g,i),v=front(g,1-i);terror(g,i,u);thorn(u,v);let c=k.hc||free?0:cost(g,i,u,k);if(k.spend&&!free)c=Math.max(c,Math.min(k.spend,Math.floor(z.sp)));u.paid=free?k.c:c;
 if(k.hc)u.hp-=k.hc*(k.cur?u.hp:u.H);if(free)u.hp-=.08*k.c*u.H;if(k.hc&&k.exertion||free)u.nx=0;z.sp-=c;
 if(k.pre){for(const w of ['a','d'])if(k.on[w])lev(v,w,k.on[w])}
 const seen=v.hp;let d=dmg(g,i,u,v,k);const strong=k.p&&ef(k.ty,v)>1,sh=v.sh;if(sh){d=0;v.sh=0}
 say(g,i,'skill',u,{id:k.id,d:Math.min(d,Math.max(0,seen)),free,ins:u.ins,sh,sp:c,to:v.s});
 // benched enemies
 let pc=k.pierce||0;if(k.id==='end-of-all')pc=.1*Math.max(0,Math.min(5,u.a-v.d));else if(k.id==='arc-impact')pc=.1*v.pa;else if(k.id==='dragon-rage')pc=.2*Math.max(0,-v.d);if(CROW.has(u.s)||z.train>1)pc+=z.train>1?.1:0;
 if(pc>0&&k.p&&!sh)for(const w of y.m)if(w!==v&&w.hp>0)hurt(g,1-i,w,dmg(g,i,u,w,k,pc),null);
 hurt(g,1-i,v,d,u);const real=Math.min(d,Math.max(0,seen));
 let ls=k.ls||0;if(k.id==='gale-slash')ls=.1*kinds(v);if(k.dream&&v.as>=.5)ls=1;if(u.q==='super-peach')ls+=.15*(z.m.filter(x=>x.date).length-1);if(z.train>0)ls+=.1;if(ls)heal(u,ls*real/u.H);if(k.recoil)u.hp-=k.recoil*real;
 if(k.heal)heal(u,k.heal);if(k.hall)for(const w of z.m)heal(w,k.hall);if(k.hoth)for(const w of z.m)if(w!==u)heal(w,k.hoth);if(k.rake&&!((u.n2[k.id]||0)%2))heal(u,.3);if(k.leafs)heal(u,.05*v.le);if(k.id==='lily-bloom')heal(u,.05*v.le);
 if(z.glown>0){z.glown--;heal(u,z.glow)}if(k.glow){z.glow=k.glow;z.glown=5}
 // counts
 const first=!u.ns;u.ns++;u.nt++;u.n1[k.id]=(u.n1[k.id]||0)+1;u.n2[k.id]=(u.n2[k.id]||0)+1;z.typ[k.ty]=(z.typ[k.ty]||0)+(k.ty==='Ice'&&g.W==='snow'?2:1);if(u.last&&u.last!==k.id){u.alt++;if(/^squi(fu|tails)$/.test(u.q))flick(g,z,8);}u.last=k.id;
 const enh=u.enh;u.ins=0;u.enh=0;if(k.p)u.chg=0;const wet=u.wet;u.wet=0;if(strong){u.str++;if(z.m.some(x=>CROW.has(x.s)))z.train=Math.min(3,z.train+1);if(u.q==='loongster'||u.q==='shlump')wetten(u,2)}
 flick(g,z,(c)*(k.id==='chase-light'?2:1)+(FLE[k.id]||0)+(/^(merridoo|unicorn|noxcorn)$/.test(u.q)?6:0)+(u.q==='noxcorn'?2*kinds(v):0)+(z.m.some(x=>x.q==='glacirin'&&x.hp>0)?4*v.fr:0));
 // the enemy it hit
 if(v.hp>0){if(!sh){const n=u.q&&first&&/^(blundird|dumbird)$/.test(u.q)?2:0;if(n)put(g,1-i,v,'bu',n);
   const once=k.once&&v.once;for(const w in k.on){const q=k.on[w];if(w==='a'||w==='d'){if(!k.pre){lev(v,w,q);if(w==='d'&&q<0&&/^frutafyre/.test(u.q))put(g,1-i,v,u.q==='frutafyre'?'le':'pa',1,u)}}else for(const x of k.wide?y.m:[v])put(g,1-i,x,w,w==='fr'&&k.id==='ice-shard'&&g.W==='snow'?3:q,u)}if(k.once)v.once=1;
   if(k.id==='pure-water'||k.id==='wave-rush')put(g,1-i,v,'le',wet,u);if(k.id==='converge-water'||k.id==='pure-water-variant')put(g,1-i,v,'le',Math.floor(wet/2),u);if(k.id==='waterlog')put(g,1-i,v,'bu',wet,u);if(/^beatweet/.test(u.q)&&k.p)put(g,1-i,v,'pa',.5,u);
   if(/^(blooming-flowers|thorns-cage|lily-bloom)$/.test(k.id))v.le=0;if(k.id==='dying-fire')v.bu=v.po=0;if(k.id==='bad-dreams')v.as=0;if(k.id==='tornado'){v.a=Math.min(0,v.a);v.d=Math.min(0,v.d);v.sw=0}if(k.strip)v.d=Math.min(0,v.d);if(k.steal)y.sp=Math.max(0,y.sp-k.steal);if(k.id==='hellfire-variant')put(g,1-i,v,'po',2,u);
   if(k.p){v.hs++;v.nbs=0;const q=v.q;if(/^screamhog/.test(q))lev(u,'a',-1);if(/^(rimedeer|tinkdeer)$/.test(q))put(g,i,u,'fr',1,v);if(q==='rimedeer-variant')put(g,i,u,'fr',g.W==='snow'?2:1,v);if(/^infer(aze|ny)$/.test(q))put(g,i,u,'bu',v.bu,v);if(/^shark(at|itten)$/.test(q))y.sp=Math.min(10,y.sp+1);if(q==='little-red-peach')for(const w of y.m)heal(w,.05);if(q==='tearwick')put(g,i,u,'po',1,v);if(q==='fistune')flick(g,y,8);if(/^(cyclodoge|muscledog)$/.test(q))heal(v,.02*Math.min(5,v.hs));}}}
 else{if(k.koh)heal(u,k.koh);if(k.id==='thorns-cage')z.sp=Math.min(10,z.sp+1);if(k.id==='crowstorm')z.sp=Math.min(10,z.sp+2)}
 // the user and its team
 if(!(k.once&&v.once>1))for(const w in k.me){const q=k.me[w],L=k.all?z.m:[u];for(const x of L){if(w==='a'||w==='d')lev(x,w,q);else if(w==='wet')wetten(x,q);else if(w==='sw')x.sw=cap(x.sw+q);else put(g,i,x,w,q)}}if(k.once&&v.once===1)v.once=2;
 if(k.id==='hydroblast'||k.id==='jump-step')for(const x of z.m)if(x!==u&&x.hp>0)wetten(x,1);if(k.wetn&&!wet)wetten(u,k.wetn);if(k.even)lev(u,u.a===u.d?k.even:u.a<u.d?'a':'d',2);if(k.vort&&!sh){const n=Math.floor(v.le);lev(v,'d',-n);lev(u,'a',n*k.vort)}
 if(k.spend&&ALLSP[k.id][2])lev(u,'a',ALLSP[k.id][2](c));if(k.chg)u.chg=1;if(k.pol)u.pol=5;if(k.reset)u.a=u.d=v.a=v.d=0;if(k.id==='weight-drop')u.d=Math.min(0,u.d);if(k.id==='starchaser'&&u.as>=.5){u.as=0;lev(u,'a',2);lev(u,'d',2);heal(u,.2)}
 if(k.id==='nimbus-grace')for(const w of z.m){w.bu=w.po=w.pa=w.le=w.fr=w.as=0;w.a=Math.max(0,w.a);w.d=Math.max(0,w.d)}if(/^(purifying-judgment|sixfold-radiance)$/.test(k.id)){u.bu=u.po=u.pa=u.le=u.fr=u.as=0;if(k.id[0]==='p'){u.a=Math.max(0,u.a);u.d=Math.max(0,u.d)}}
 if(k.id==='thunderclap')z.sp=Math.min(10,z.sp+Math.floor(v.pa));if(u.q==='bowlguin-variant')z.sp=Math.min(10,z.sp+.55);if(u.q==='pan-pan'&&k.ty==='Grass')heal(u,.1);if(k.id==='tail-spin'&&enh)lev(u,'d',1);if(k.id==='tail-kick'&&enh)lev(u,'d',2);
 for(const w of z.m)if(w!==u&&w.hp>0&&STREAM.has(w.s)&&w.q)wetten(w,1);if(k.w)g.W=k.w;if(k.f)g.F=k.f;
 if(RESET[k.id]&&RESET[k.id](ef(k.ty,v)))z.sw=g.t;if(/^(imp-strike|whistle)$/.test(k.id))y.sw=Math.max(y.sw,g.t)+(k.id==='whistle'?3:6);
 // your own next basic attack comes half an interval later. Your skill makes the enemy start its attack again
 z.next=g.t+gap(u)/2;if(i===0&&v.hp>0)y.next=g.t+gap(v);
 if(k.die)u.hp=0;settle(g);if(g.over)return;
 if(k.push&&!sh&&v.hp>0&&front(g,1-i)===v)turnIn(g,1-i,null,'sent off');
 // a Shield stops the whole skill, so its user stays (seen with Round Trip)
 if(k.out&&!sh&&u.hp>0&&front(g,i)===u&&(k.id!=='star-wand'||(u.n2[k.id]||0)<3)){if(k.pass)z.nxt={...z.nxt,a:u.a,d:u.d};if(k.nxt)z.nxt={...z.nxt,...k.nxt};if(k.id==='relay'){z.nxt={...z.nxt,sw:u.sw};u.sw=0}if(i&&FOE.returns(u.s)&&g.t-u.tin<.5){leave(g,1);enter(g,1,z.at,0,'left')}else turnIn(g,i,g.go,'left');if(i)z.sw=g.t+FOE.wait;g.go=null}settle(g);rush(g)};
const gap=u=>u.f.iv/Math.max(.5,1+.1*(u.sw-u.pa));
const basic=(g,i)=>{const z=g.z[i],y=g.z[1-i],u=front(g,i),v=front(g,1-i);terror(g,i,u);thorn(u,v);const d=dmg(g,i,u,v,null),q=u.q;say(g,i,'basic',u);hurt(g,1-i,v,d,u);
 // Burn hurts when hit by a basic attack, Leeched heals the attacker, Poisoned hurts when attacking
 if(v.bu&&!/^(inferaze|inferny|inferallion)$/.test(v.q)&&!y.m.some(x=>x.hp>0&&x.q==='zhu-que'))hurt(g,1-i,v,.015*v.bu*v.H*v.f.keep);if(v.le)heal(u,.01*v.le);if(u.po&&q!=='inferallion')hurt(g,i,u,.015*u.po*u.H*u.f.keep);
 if(BAT(q))u.hp-=Math.min(u.hp-1,.02*u.H);if(LYC(q)&&share(u)<.5)heal(u,d/u.H);if(z.train>0)heal(u,.1*d/u.H);if(q==='super-peach')heal(u,.15*(z.m.filter(x=>x.date).length-1)*d/u.H);
 if(q==='chubee'||q==='princibee')put(g,1-i,v,'pa',.15,u);if(q==='glasnake'){put(g,1-i,v,'bu',.075,u);put(g,1-i,v,'po',.075,u)}if(q==='glasnake-variant'){put(g,1-i,v,'pa',.075,u);put(g,1-i,v,'le',.075,u)}
 if(SHELL(v.q))heal(v,.02+(ef(u.f.at,v)>1?.01:0));if(v.q==='zhu-que')heal(v,.01*v.bu);u.nb++;u.nbs++;u.nx++;v.tb++;if(u.cat&&/^(gray|orange|koi)-/.test(q))u.cat--;if(u.pol>0)u.pol--;
 z.sp=Math.min(10,z.sp+u.f.rg+(v.pa>0&&z.m.some(x=>x.q==='jolkat'&&x.hp>0)?.1:0));z.next=g.t+gap(u);settle(g);rush(g)};

// ---- choices ----
// how much an effect is worth, as a share of the HP of the Lumi in front of it. It only decides which skill is used first
const worth=(g,u,v,k,w)=>{let x=0;const o=k.on,m=k.me,far=Math.min(1,g.z[1].m.reduce((s,q)=>s+share(q),0)/1.5);
 if(o.a<0)x+=.09*Math.min(-o.a,v.a+5);if(o.d<0)x+=.09*Math.min(-o.d,v.d+5);if(m.a>0&&u.q!=='thornbloom')x+=.09*Math.min(m.a,5-u.a);if(m.d>0)x+=.06*Math.min(m.d,5-u.d);
 for(const f of ['bu','po','pa','le','fr'])if(o[f])x+=.05*Math.min(o[f],5-v[f]);if(o.le&&u.q==='thornbloom')x+=.09*Math.min(o.le,5-v.le);if(o.rnd)x+=.04;if(m.bu)x-=.03*m.bu;if(m.sw)x+=.04*Math.min(m.sw,5-u.sw);if(k.pol)x+=.1;if(k.chg)x+=.05;
 x*=w*far;const need=1-share(u);x+=.5*Math.min(need,k.heal||0);if(k.hall)for(const q of g.z[0].m)if(q.hp>0)x+=.35*Math.min(1-share(q),k.hall);if(k.w&&k.w!==g.W&&u.f.st[WX[k.w][0]]+u.f.st[WX[k.w][1]]>2)x+=.06;return x};
// the plain way of playing: the skill that does most for its SP, waiting for it if needed. o: how it plays
const wish=(g,o)=>{const u=front(g,0),v=front(g,1);let best=null,b=-1;for(const k of u.f.k){if(k.low&&share(u)>=.5||k.die&&share(u)>.35&&alive(g,0).length===0||k.exertion&&u.nx<5||k.hc&&share(u)<=k.hc+.12)continue;const c=k.hc?3:cost(g,0,u,k);u.paid=k.spend?Math.max(c,Math.min(k.spend,10)):c;const d=dmg(g,0,u,v,k)/v.H,left=share(v);
   const x=(Math.min(d,left*1.15)+worth(g,u,v,k,o.w))/(k.spend?u.paid:c);if(x>b){b=x;best=k}}return best};
const flickNow=(g,k)=>{const z=g.z[0],u=front(g,0);if(z.fc<1||!z.fk)return '';switch(z.fk){case 'Shield':{if(u.sh)return '';const y=g.z[1],e=front(g,1),n=foeNext(g);return n&&n.p>20&&y.sp+e.f.rg*1.5>=cost(g,1,e,n)?'Shield':''}
  case 'Healing':return share(u)<.55?'Healing':'';case 'Inspire':return k&&k.p&&!u.ins&&can(g,0,u,k)&&(k.p>=50||z.fc>1)?'Inspire':'';case 'Exert':{const x=u.f.k[0];return x&&x.c&&!x.spend&&x.p&&!x.out&&!x.die&&u.nx>=5&&share(u)>.08*x.c+.25?'Exert':''}}return ''};
// Flicker Blessing, in Season: 1 Attack or 1 Defense Level at random for the Lumi in front, on both sides. dice: a function that rolls it, or null for the average. It also picks between equally good enemies that could come in
let bless=false,dice=null;const seeded=s=>()=>{s=s*16807%2147483647;return s/2147483647};
const blessed=u=>{if(!bless)return;if(dice)lev(u,dice()<.5?'a':'d',1);else{lev(u,'a',.5);lev(u,'d',.5)}};
const useFlick=(g,w)=>{const z=g.z[0],u=front(g,0);blessed(u);z.fc--;z.fu++;u.enh=1;say(g,0,'flick',u,{id:w});if(z.m.some(x=>x.q==='geniphant'&&x.hp>0))z.sp=Math.min(10,z.sp+1);if(/^(babyshell|girlshell)$/.test(u.q))wetten(u,2);
 if(w==='Shield')u.sh=1;else if(w==='Healing')heal(u,.3);else if(w==='Inspire')u.ins=1;else if(w==='Exert')cast(g,0,u.f.k[0],true)};
const policy=(g,o)=>{for(let n=0;n<5&&!g.over&&ready(g)<=g.t+1e-6;n++){const z=g.z[0],u=front(g,0),k=wish(g,o),f=flickNow(g,k);if(f){useFlick(g,f);continue}
  if(g.t>=z.sw&&u.as<.5&&o.low&&share(u)<o.low){const L=alive(g,0).filter(j=>share(z.m[j])>share(u)+.25);if(L.length){turnIn(g,0,bestIn(g,L));z.sw=g.t+WAIT;g.busy=g.t+TAP;continue}}
  if(o.lead&&g.t<.01&&z.sw<=0&&(FORT(u.q)||u.q==='charigon')){const L=alive(g,0);if(L.length){turnIn(g,0,bestIn(g,L));z.sw=g.t+WAIT;g.busy=g.t+TAP;continue}}
  if(!k)return;const quick=u.f.k.find(x=>x!==k&&x.p&&can(g,0,u,x)&&(u.paid=cost(g,0,u,x),dmg(g,0,u,front(g,1),x)>=front(g,1).hp)&&cost(g,0,u,x)<=cost(g,0,u,k));
  if(quick){cast(g,0,quick);continue}if(!can(g,0,u,k)||k.spend&&g.z[0].sp<Math.min(k.spend,9.5)-.01&&k.id!=='ketchup')return;cast(g,0,k)}};
// ---- how the enemy plays, as read from fights. Each rule is its own entry, so new ones and exceptions are easy to add ----
const FOE={
 // seen: it uses the cheapest skill it can pay for, at once, and never saves
 pick(g){const u=front(g,1),v=front(g,0);let best=null,b=1e9;for(const k of u.f.k){if(k.low&&share(u)>=.5||k.id==='fall-asleep'&&share(u)>.6||!k.p&&k.heal&&share(u)>.8||k.hc&&share(u)<=k.hc+.1||!can(g,1,u,k))continue;const c=cost(g,1,u,k)-dmg(g,1,u,v,k)*1e-9;if(c<b){b=c;best=k}}return best},
 // estimate that fits 20 of 21 switches: a moment after you switch, or after it came in for a fainted one, it leaves if a benched one is this many steps better.
 // One step is one 1.6x: how much harder its type hits yours, plus how much less it takes from your basic attack type.
 // The benched one whose attacks (basic attack and exclusive skill, not its own types) hit yours hardest comes in. Equally strong ones seem to be chance:
 // team order in the plan, random in the fights that decide the odds. HP does not matter
 steps:2,
 answer(g){const v=front(g,0),u=front(g,1),z=g.z[1],step=x=>Math.log(vs(x,v)/ef(v.f.at,x))/Math.log(1.6),now=step(u);const L=alive(g,1);if(!L.some(k=>step(z.m[k])-now>=FOE.steps-1e-6))return -1;const hit=k=>Math.max(ef(z.m[k].f.at,v),z.m[k].f.k[0]?.p?ef(z.m[k].f.k[0].ty,v):0),top=Math.max(...L.map(hit)),T=L.filter(k=>hit(k)>top-1e-9);return T[dice&&T.length>1?Math.floor(dice()*T.length):0]},
 // seen 9 times: a Lumi in front puts up Shield once it is below this share of its HP. One charge at the start. Guess: one more for so many SP spent
 shieldAt:.7,charge:30,
 // exceptions, by Lumi. These never used Shield
 noShield:is('inferaze searbird shadowbun'),
 // comes back itself when it uses Round Trip right after coming in
 returns:is('searbird'),
 // guess: leaves by itself below half its HP when it has no Shield up
 shy:is('ennefox'),
 // guess: hands over to the next one right after its own skill
 hands:is('radibun shadowbun'),
 // seconds between two swaps of its own
 wait:9.5,
 flees(g){const u=front(g,1),z=g.z[1],v=front(g,0);if(!FOE.shy(u.s)||u.sh||share(u)>=.5||g.t<z.sw)return -1;const L=alive(g,1),m=z.m;return L.length?L.reduce((a,b)=>{const x=vs(m[b],v)-vs(m[a],v);return x>1e-9||x>-1e-9&&share(m[b])>share(m[a])+1e-9?b:a}):-1}};
const vs=(u,v)=>Math.max(...u.ty.map(t=>ef(t,v))),SLOW=1.5;
// the skill it can use soonest, for timing your Shield
const foeNext=g=>{const u=front(g,1);let best=null,b=1e9;for(const k of u.f.k){if(k.low&&share(u)>=.5||!k.p)continue;const c=cost(g,1,u,k);if(c<b){b=c;best=k}}return best};
// seen twice: an enemy that comes in after a faint uses its skill at once if it can pay for it, before you can do anything
const rush=g=>{if(!g.rush)return;g.rush=0;if(!g.over)foeAct(g)};
const foeAct=g=>{for(let n=0;n<3&&!g.over;n++){const k=FOE.pick(g);if(!k)return;const u=front(g,1);cast(g,1,k);if(!g.over&&FOE.hands(u.s)&&u.hp>0&&front(g,1)===u&&g.t>=g.z[1].sw&&alive(g,1).length){turnIn(g,1,null,'fled');g.z[1].sw=g.t+FOE.wait}}};
// plays on to the end. act: what you do whenever something has happened
const play=(g,now)=>{const act=x=>{x.idle=ready(x)<=x.t+1e-6;if(x.idle)now(x)};act(g);if(!g.over)foeAct(g);for(let n=0;n<2000&&!g.over;n++){
 // the moment you are ready again, when that is before the next attack
 if(!g.idle){const r=ready(g);if(r<Math.min(g.z[0].next,g.z[1].next,g.ans||1e9)&&r<LEN){g.t=Math.max(g.t,r);act(g);if(!g.over)foeAct(g);continue}}
 if(g.ans){const t=Math.min(g.z[0].next,g.z[1].next);if(g.ans<=t){g.t=Math.max(g.t,g.ans);g.ans=0;const j=g.t>=g.z[1].sw&&front(g,1).as<.5?FOE.answer(g):-1;if(j>=0){turnIn(g,1,j,'answer');g.z[1].sw=g.t+FOE.wait;if(!g.over)foeAct(g);if(!g.over)act(g)}continue}}
 const i=g.z[0].next<=g.z[1].next?0:1,t=g.z[i].next;if(t>LEN){g.t=LEN;break}g.t=Math.max(g.t,t);basic(g,i);if(g.over)break;if(i)foeAct(g);if(g.over)break;{const j=FOE.flees(g);if(j>=0){turnIn(g,1,j,'fled');g.z[1].sw=g.t+FOE.wait;foeAct(g);if(g.over)break}}act(g);if(!i&&!g.over)foeAct(g)}return g};
// a win counts most, then HP left and time. A loss counts by the enemy HP taken off
const value=g=>{const A=g.z[0].m.reduce((s,u)=>s+share(u),0),B=g.z[1].m.reduce((s,u)=>s+share(u),0);return g.over===1?1000+100*A/g.z[0].m.length+(LEN-g.t)*.5:300*(1-B/g.z[1].m.length)+20*A/3+(g.over?-10+g.t/12:0)};
const STY=[{w:1,low:.3},{w:0,low:.3},{w:2,low:0},{w:1,low:0,lead:1}];
const quick=(A,B,fk,styles=STY)=>{let b=-1e9,o=null;for(const y of styles){const v=value(play(start(A,B,fk),g=>policy(g,y)));if(v>b){b=v;o=y}}return {v:b,o}};
// looks ahead at every decision: tries each skill, each switch and waiting, and plays the rest the plain way
const plan=(A,B,fk,o,log=true)=>{const g0=start(A,B,fk);if(log)g0.log=[];if(g0.log){g0.log.push({t:0,i:0,kind:'start',s:A[0].s},{t:0,i:1,kind:'start',s:B[0].s})}
 const tail=g=>value(play(g,x=>policy(x,o)));
 const act=g=>{for(let n=0;n<5&&!g.over&&ready(g)<=g.t+1e-6;n++){const z=g.z[0],u=front(g,0);
   const go=[['wait',()=>{}]];
   for(const k of u.f.k)if(can(g,0,u,k)){if(k.out)for(const j of alive(g,0))go.push(['cast',h=>{h.go=j;cast(h,0,k)}]);if(!k.out||!alive(g,0).length)go.push(['cast',h=>cast(h,0,k)]);if(z.fc>0&&z.fk==='Inspire'&&!u.ins&&k.p)go.push(['cast',h=>{useFlick(h,'Inspire');cast(h,0,k)}])}
   if(z.fc>0&&z.fk==='Shield'&&!u.sh||z.fc>0&&z.fk==='Healing'&&share(u)<.75)go.push(['cast',h=>useFlick(h,z.fk)]);if(z.fc>0&&z.fk==='Exert'&&u.f.k[0]?.c&&!u.f.k[0].spend&&can(g,0,u,u.f.k[0],1))go.push(['cast',h=>useFlick(h,'Exert')]);
   if(g.t>=z.sw&&u.as<.5)for(const j of alive(g,0))go.push(['cast',h=>{turnIn(h,0,j);h.z[0].sw=h.t+WAIT;h.busy=h.t+TAP}]);
   if(go.length===1)return;let bv=-1e9,b=null;
   for(const q of go){const h=copy(g);q[1](h);let v;if(q[0]==='wait'){// one more event without doing anything, then the plain way
      let held=0;v=value(play(h,x=>{if(held++)policy(x,o)}))}else v=h.over?value(h):tail(h);if(v>bv+(q[0]==='wait'?0:1e-6)){bv=v;b=q}}
   if(b[0]==='wait')return;b[1](g)}};
 g0.pick=(g,L)=>{if(L.length<2)return L[0];let bv=-1e9,b=L[0];for(const j of L){const h=copy(g);h.pick=()=>{h.pick=null;return j};settle(h);const v=h.over?value(h):value(play(h,x=>policy(x,o)));if(v>bv){bv=v;b=j}}return b};
 return play(g0,act)};

// ---- the search ----
const FLK=['Shield','Inspire','Healing','Exert'];
// o: {foes: [make options], mine: s => {lv, stars, up, dn}, cab, pool: allowed Lumis, must: Lumis that have to be in, fk: Flicker Skill or '', tick: (share, text) => false to stop}
const search=async o=>{LAG=o.lag||0;bless=!!o.bless;const sea=s=>!!o.season?.(s),B=o.foes.map(q=>make({...q,season:sea(q.s)})),memo={},M=(s,k)=>memo[s+'|'+k]??=make({s,k,mine:true,cab:o.cab,season:sea(s),...o.mine(s)}),same=(a,b)=>a.replace(/-variant$/,'')===b.replace(/-variant$/,'');
 let last=performance.now();const rest=async(p,x)=>{if(performance.now()-last>40){const go=o.tick(p,x);await new Promise(r=>setTimeout(r));last=performance.now();if(go===false)throw 0}};
 const usable=s=>DB[s][2].every(q=>q>1)&&DB[s][7].i&&DB[s][7].e&&SK0(s),must=o.must.filter(usable),pool=o.pool.filter(s=>usable(s)&&!must.includes(s)),all=[...new Set([...must,...pool])],fk0=o.fk||'Shield',S1=[STY[0],STY[1]];
 // alone first: which learnable skills suit each Lumi, and how far it gets
 const solo={};let n=0;for(const s of all){const L=learnable(s).filter(k=>skill(k).id!==DB[s][7].k),R=(L.length?L:['']).map(k=>{const u=M(s,k);let v=quick([u],B,fk0,S1).v;return [v,k]}).sort((a,b)=>b[0]-a[0]);
  // the best attack, plus the best one that helps in another way
  const help=R.find(r=>r[1]&&r[1]!==R[0][1]&&(skill(r[1]).fx||skill(r[1]).hall||skill(r[1]).out));solo[s]={v:R[0][0],k:[...new Set([R[0][1],R[1]?.[1],help?.[1]])].filter(k=>k!==undefined).slice(0,3)};n++;await rest(.25*n/all.length,'Trying every Lumi alone')}
 const best=new Map,seen=new Map,key=t=>t.map(q=>q.join('|')).join(),val=(t,fk)=>{const K=key(t)+fk;let r=seen.get(K);if(r===undefined){const q=quick(t.map(q=>M(...q)),B,fk,S1);r=q;seen.set(K,r)}return r};
 const keep=(t,fk,r)=>{const K=t.map(q=>q[0]).sort().join(),w=best.get(K);if(!w||r.v>w.v)best.set(K,{v:r.v,o:r.o,t,fk})};
 const strong=pool.slice().sort((a,b)=>solo[b].v-solo[a].v),need=Math.min(3,all.length);
 const valid=t=>t.every((q,i)=>t.every((w,j)=>i===j||!same(q[0],w[0])));
 // start teams: the strongest alone, with the Lumis that have to be in
 const starts=must.length>=3?1:5,ban=new Set,seed=i=>{const L=strong.filter(s=>!ban.has(s)),t=must.slice(0,3).map(s=>[s,solo[s].k[0]]);for(let j=0;t.length<need&&j<L.length;j++){const s=L[(i<2?i*2+j:j)%L.length],q=[s,solo[s].k[0]];if(valid([...t,q]))t.push(q)}return t};
 // a varied list: teams share at most so many Lumis, apart from the ones that have to be in
 const vary=(L,size,most)=>{const out=[];for(const e of L){if(out.length>=size)break;const S=e.t.map(q=>q[0]).filter(s=>!must.includes(s));if(out.every(x=>x.t.filter(q=>S.includes(q[0])).length<=(S.length<3?Math.max(0,S.length-1):most)))out.push(e)}return out};
 let done=0;const slots=starts;
 for(let i=0;i<starts;i++){
  // from the third start on, the strongest Lumi of every team so far is left out, so there is something else to pick from
  let t=seed(i);if(!t.length)break;let r=val(t,fk0);const wide=strong.filter(s=>!ban.has(s));keep(t,fk0,r);
  for(let round=0;round<3;round++){const was=r.v;
   // each place in turn: every Lumi with its skills
   for(let i=0;i<t.length;i++){if(must.includes(t[i][0])){for(const k of learnable(t[i][0])){const w=t.map((q,j)=>j===i?[q[0],k]:q),v=val(w,fk0);keep(w,fk0,v);if(v.v>r.v){r=v;t=w}}await rest(.25+.45*(done+(round+i/3)/3)/slots,'Building teams');continue}
    const from=t,L=wide.slice(0,round?90:wide.length);for(const s of L){for(const k of solo[s].k.slice(0,round?3:2)){const w=from.map((q,j)=>j===i?[s,k]:q);if(!valid(w))continue;const v=val(w,fk0);if(v.v>r.v-60)keep(w,fk0,v);if(v.v>r.v){r=v;t=w}}await rest(.25+.45*(done+(round+i/3)/3)/slots,'Building teams')}}
   // order
   for(const p of perms(t)){const v=val(p,fk0);keep(p,fk0,v);if(v.v>r.v){r=v;t=p}}
   if(r.v<=was+.5)break}
  done++;if(i){const free=t.map(q=>q[0]).filter(s=>!must.includes(s)).sort((a,b)=>solo[b].v-solo[a].v);if(free.length)ban.add(free[0])}}
 // the best ones again: every order, Flicker Skill and way of playing
 const found=[...best.values()].sort((a,b)=>b.v-a.v);let top=[...new Set([...found.slice(0,10),...vary(found,10,1)])];n=0;
 for(const e of top){for(const fk of o.fk?[o.fk]:FLK)for(const p of perms(e.t)){const r=quick(p.map(q=>M(...q)),B,fk);if(r.v>e.v||e.fk!==fk&&r.v>e.v)Object.assign(e,{v:r.v,o:r.o,t:p,fk})}n++;await rest(.7+.12*n/top.length,'Trying orders and Flicker Skills')}
 top=vary(top.sort((a,b)=>b.v-a.v),8,1);n=0;
 // enemies with more HP and Attack than expected
 const tests=[[1,1],[1,1.25],[1.2,1],[1.2,1.25]].map(([h,p])=>B.map(f=>({...f,H:f.H*h,pow:f.pow*p})));
 for(const e of top){const A=e.t.map(q=>M(...q));let g=null,gv=-1e9;for(const y of STY.slice(0,3)){const h=plan(A,B,e.fk,y),v=value(h);if(v>gv){g=h;gv=v}await rest(.82+.17*n/top.length,'Planning the moves')}
  e.g=g;e.v=gv;e.win=g.over===1;// how often it still wins when it is played plainly, without looking ahead, also against stronger enemies
  const ROLLS=bless||B.length>2?4:1;e.safe=0;for(let i=1;i<=ROLLS;i++){if(ROLLS>1)dice=seeded(i*7919);try{for(const Q of tests)for(const y of STY)e.safe+=quick(A,Q,e.fk,[y]).v>500}finally{dice=null}}e.safe/=ROLLS*tests.length*STY.length;
  // the slowest reaction, in seconds, that still wins when it is played plainly. -1: it needs the exact plan
  e.lag=-1;while(e.lag<8&&lagged(e.lag+1,()=>quick(A,B,e.fk).v>500))e.lag++;n++;await rest(.82+.17*n/top.length,'Planning the moves')}
 return top.sort((a,b)=>b.win-a.win||b.safe-a.safe||b.v-a.v).slice(0,5)};
const perms=t=>t.length<2?[t]:t.flatMap((q,i)=>perms(t.filter((_,j)=>j!==i)).map(r=>[q,...r]));
return {lagged,setBless:x=>{bless=x},skill,make,dmg,start,plan,play,policy,quick,value,search,learnable,share,STY,LAB}};
