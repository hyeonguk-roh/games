// Biome numbers follow BIOMES in logic.js. Omitted habitat means a generalist.
const Ecology=(()=>{
 const species={
  rat:{food:1,alarm:3.2},
  hare:{food:2,alarm:5,habitat:[6,11]},
  duck:{food:2,alarm:3.5,habitat:[3,11,14]},
  hollow:{sight:8,notice:1.6,stamina:6},
  faceless:{sight:5,notice:2,stamina:4,habitat:[0,4,5,8,9,12,13]},
  mass:{sight:5,notice:1.2,stamina:7,habitat:[1,2,6,10,11,15]},
  bender:{sight:9,notice:.95,stamina:5,habitat:[2,3,6,7,10,11,13]}
 };
 const allowed=(kind,id)=>!species[kind].habitat||species[kind].habitat.includes(id);
 function choose(id,passive,random=Math.random){
  const pool=Object.keys(species).filter(k=>!!species[k].food===passive&&allowed(k,id));
  if(pool.length>1&&random()<.72)pool.shift();
  return pool[Math.floor(random()*pool.length)];
 }
 function init(e){
  Object.assign(e,{home:[...e.p],state:"roam",timer:2,alert:0,cool:0,energy:0,meal:0,
   memory:null,threat:null,prey:null,think:0,hunting:false});
 }
 function change(e,state,seconds){
  e.state=state;e.timer=seconds;e.hunting=state==="chase";
  if(!e.hunting){e.wake=0;e.lunge=0}
 }
 function hear(e,source,hit=false){
  if(e.dead)return;
  if(species[e.kind].food){
   e.threat=[...source];change(e,"flee",2.8);return;
  }
  if(e.hunting||(!hit&&(e.cool>0||e.state==="feed")))return;
  e.memory=[...source];e.alert=hit?2:.35;
  if(hit)e.cool=0;
  change(e,"inspect",3.5);
 }
 function step(e,dt,{dist,visible,facing,watched,running,defense,homeDistance,danger}){
  const s=species[e.kind];
  e.timer-=dt;e.cool=Math.max(0,e.cool-dt);e.meal=Math.max(0,e.meal-dt);
  if(s.food){
   if(danger){e.threat=[...danger];change(e,"flee",2.3)}
   else if(e.state==="flee"&&e.timer<=0)change(e,"hide",2.5);
  }else{
   if(defense){
    if(!e.hunting)change(e,"chase",3);
    e.energy=s.stamina;e.timer=3;e.alert=1;return;
   }
   if(e.state==="feed"&&e.timer>0)return;
   if(e.hunting){
    e.energy-=dt;
    if(visible)e.timer=2.3;
    if(e.energy<=0||homeDistance>13||dist>15){
     e.alert=0;e.cool=9;change(e,"return",7);
    }else if(!visible)change(e,"search",3.5);
    return;
   }
   const noticed=visible&&dist<s.sight+(running?2:0)&&
    (facing||dist<2.6||running||e.state==="search"||e.kind==="faceless"&&watched);
   if(!e.cool&&noticed){
    e.alert+=dt*(dist<2?3:running?1.6:1);
    if(e.alert>=s.notice){
     e.energy=e.state==="search"?e.energy:s.stamina;
     change(e,"chase",2.3);return;
    }
   }else e.alert=Math.max(0,e.alert-dt*.8);
   if(e.state==="search"&&e.timer<=0){e.cool=5;e.alert=0;change(e,"return",6)}
   if(e.prey&&!e.prey.dead&&e.meal<=0&&homeDistance<11&&!e.cool){
    change(e,"hunt",1);return;
   }
  }
  if(e.state==="return"&&homeDistance<1)change(e,"rest",2);
  if(e.timer<=0){
   if(homeDistance>7&&e.state!=="return")change(e,"return",5);
   else if(e.state==="roam")change(e,s.food?"forage":"rest",1.3+Math.random()*3);
   else {e.wd+=1+Math.random()*4;change(e,"roam",2+Math.random()*4)}
  }
 }
 return {species,allowed,choose,init,hear,step,change};
})();
if(typeof module!=="undefined")module.exports=Ecology;
