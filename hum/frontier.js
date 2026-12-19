// Survival progress belongs to a single world, including after transmission.
const Frontier=(()=>{
 const target=5,duration=60;
 // Each letter is one ingredient. Capitals are stacks of two.
 const material={s:"scrap",c:"cloth",w:"wire",m:"meat"};
 const plans=[
  ["block","4 building blocks","s",4],
  ["ration","Prepare ration","m"],
  ["bandage","Bandage","cc"],
  ["drink","Condense water","scs"],
  ["camp","Bedroll","ccs"],
  ["ammo","6 pistol rounds","sss"],
  ["shotgun","Shotgun + 6 shells","sss/ssw/s.w"],
  ["rifle","Rifle + 20 rounds","SSS/SwW/sws"],
  ["shells","5 shells","ssw/ss."],
  ["rounds","15 rifle rounds","sss/sws"],
  ["bomb","Pipe bomb",".c./sss/s.s"],
  ["charge","Demolition charge","sws/sss/.sw"],
  ["knife","Hunting knife","s/s"],
  ["radio","Rescue transmitter","sws/wsw/sss"],
  ["filter","Water filter","s.s/.c./.w.",6],
  ["vest","Scrap armor","scs/c.c/sss",60],
  ["tank","Air tank","sws/scs/sss"]
 ];
 const patterns=plans.map(([, ,pattern])=>{
   const grid=Array(9).fill(null);
   pattern.split("/").forEach((row,y)=>[...row].forEach((code,x)=>{
     if(code!==".")grid[y*3+x]={item:material[code.toLowerCase()],qty:code===code.toUpperCase()?2:1};
   }));
   return grid;
 });
 function totals(grid){
   const cost={};
   for(const q of grid)if(q)cost[q.item]=(cost[q.item]||0)+q.qty;
   return cost;
 }
 const recipes=plans.map(([k,title,,n],i)=>[k,title,totals(patterns[i]),n]);
 function signature(grid,mirror=false){
   const points=[];
   for(let i=0;i<9;i++)if(grid[i])points.push([mirror?2-i%3:i%3,Math.floor(i/3),grid[i]]);
   const left=Math.min(...points.map(p=>p[0])),top=Math.min(...points.map(p=>p[1]));
   return points.map(([x,y,q])=>[x-left+3*(y-top),q.item,q.qty].join(":")).sort().join("|");
 }
 const lookup=new Map();
 patterns.forEach((grid,i)=>{for(const mirror of [false,true])lookup.set(signature(grid,mirror),i)});
 function match(grid){return lookup.get(signature(grid))??-1}
 function assemble(r,grid,res){
   const i=match(grid);
   return i>=0&&craft(r,i,res);
 }
 function init(r){
   r.stamina??=100;r.air??=14;r.winded??=false;
   for(const k of ["vest","tank","filter"])r.pack[k]??=0;
 }
 function maxAir(r){return r.pack.tank?36:14}
 function exert(r,dt,running,under,resting){
   const sprint=running&&!r.winded;
   r.stamina=Math.max(0,Math.min(100,r.stamina+dt*(sprint?-12:resting?32:r.food<20||r.water<20?5:14)));
   if(!r.stamina)r.winded=true;
   if(r.stamina>=30)r.winded=false;
   r.air=Math.max(0,Math.min(maxAir(r),r.air+dt*(under?-1:8)));
   return under&&r.air<=0?dt*8:0;
 }
 function absorb(r,n){
   const blocked=Math.min(r.pack.vest,Math.ceil(n*.45));
   r.pack.vest-=blocked;return Math.max(0,n-blocked);
 }
 function filter(r){
   if(!r.pack.filter)return false;
   r.pack.filter--;r.pack.drink++;return true;
 }
 const ammo={ammo:["pistol",6],shells:["shotgun",5],rounds:["rifle",15],bomb:["pipe bomb",1],charge:["demolition charge",1]};
 function fresh(){
  return {stamina:100,air:14,winded:false,elapsed:0,food:100,water:100,deaths:0,signals:[],pack:{vest:0,tank:0,filter:0,meat:0,ration:1,scrap:0,wire:0,cloth:1,drink:1,bandage:0,block:0,camp:0,radio:0,knife:0,shotgun:0,rifle:0},progress:0};
 }
 function record(r,id){
  if(r.signals.includes(id))return false;
  r.signals.push(id);return true;
 }
 function available(r,k){
  if(k==="radio")return !r.station&&!r.sent&&!r.pack.radio&&r.signals.length>=target;
  if(["filter","vest","tank"].includes(k))return !r.pack[k];
  if(k==="knife"||k==="rifle"||k==="shotgun")return !r.pack[k];
  if(k==="rounds"||k==="shells")return !!r.pack[ammo[k][0]];
  return true;
 }
 function craft(r,i,res){
  const [k,,cost,count=1]=recipes[i];
  if(!available(r,k)||!Object.entries(cost).every(([item,n])=>r.pack[item]>=n))return false;
  for(const [item,n] of Object.entries(cost))r.pack[item]-=n;
  if(ammo[k])res[ammo[k][0]]+=ammo[k][1];
  else r.pack[k]+=count;
  return true;
 }
 function loot(r,kind,res,id){
  const k=r.pack;
  r.caches=(r.caches||0)+1;
  const water=r.caches%3===1||[3,11].includes(id);
  const cloth=kind==="med"||[4,6,9].includes(id);
  k.scrap+=2;k.wire++;res.pistol+=3;
  if(cloth)k.cloth+=2;
  if(r.caches%6===0)k.ration++;
  if(water)k.drink++;
  return "+2 scrap · wire · 3 rounds"+(cloth?" · 2 cloth":"")+(water?" · water":"")+(r.caches%6===0?" · ration":"");
 }
 function tick(r,dt,running,hot){
  r.elapsed+=dt;
  r.water=Math.max(0,r.water-dt*(running?.37:.21)*(hot?1.4:1));
  r.food=Math.max(0,r.food-dt*(running?.21:.115));
  return dt*((r.water===0?1.5:0)+(r.food===0?.65:0));
 }
 function transmit(r,dt,inRange){
  if(!r.station||r.sent||!inRange)return false;
  r.progress=Math.min(duration,r.progress+dt);
  if(r.progress<duration)return false;
  r.sent=r.elapsed;r.pack.radio=0;return true;
 }
 function objective(r,id){
  if(r.sent)return "Signal received · "+r.signals.length+"/16 biomes mapped";
  if(r.station)return "Protect the transmitter · "+Math.ceil(duration-r.progress)+"s";
  if(r.pack.radio)return "Equip the transmitter and place it on a floor";
  if(r.signals.length>=target)return "E · craft the rescue transmitter";
  return (r.signals.includes(id)?"Explore an unscanned biome":"Q · record this biome")+" · "+r.signals.length+"/"+target;
 }
 return {target,duration,recipes,patterns,totals,match,assemble,init,maxAir,exert,absorb,filter,record,fresh,available,craft,loot,tick,transmit,objective};
})();
if(typeof module!=="undefined")module.exports=Frontier;
