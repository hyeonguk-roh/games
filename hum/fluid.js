// Transfer vertical runs, conserving water and lowering gravitational energy.
// The queue stores world coordinates. A still basin has no running cost.
class WaterFlow {
  constructor(water,read){
    this.water=water;this.read=read;this.active=new Map();this.turn=0;
    this.currents=[];this.elapsed=0;
    this.cache=new Map();
  }
  // Terrain edits invalidate affected columns. Movement inside the solver
  // updates this cache directly. Drop it when the loaded area changes.
  invalidate(x,z){this.cache.delete(x+','+z)}
  clearCache(){
    this.cache.clear();
  }
  wake(x,y,z){
    const key=x+','+y+','+z;
    if(!this.active.has(key))this.active.set(key,[x,y,z]);
  }
  // Retain fractional ticks across frames. Bound catch-up after a pause.
  advance(dt,apply){
    if(!this.active.size){this.elapsed=0;return}
    this.elapsed=Math.min(2,this.elapsed+30*dt);
    while(this.elapsed>=1-1e-9){
      this.elapsed=Math.max(0,this.elapsed-1);
      apply(this.step());
      if(!this.active.size){this.elapsed=0;break}
    }
  }
  step(budget=640){
    const w=this.water,changes=new Map(),columns=this.cache;
    const tick=this.tick=(this.tick||0)+1;
    const sides=[[1,0],[0,1],[-1,0],[0,-1]];
    this.currents.length=0;
    const column=(x,z)=>{
      const key=x+','+z;
      let c=columns.get(key);
      if(!c){c={x,z,values:new Map(),original:new Map()};columns.set(key,c)}
      if(c.tick!==tick){c.tick=tick;c.awake=undefined;c.low=c.high=undefined}
      return c;
    };
    const get=(c,y)=>{
      let a=c.values.get(y);
      if(a===undefined){a=this.read(c.x,y,c.z);c.values.set(y,a)}
      return a;
    };
    const put=(c,y,id)=>{
      if(!c.original.has(y))c.original.set(y,get(c,y));
      c.values.set(y,id);c.low=c.high=undefined;
      changes.set(c,c.original);
    };
    // Queue one representative per continuous run. Distinct pools stacked
    // over the same floor coordinate must remain independent.
    const wake=(c,y)=>{
      if(get(c,y)!==w)return;
      if(c.awake!==undefined&&get(c,c.awake)===w&&y===c.awake)return;
      const floor=bottom(c,y);
      c.awake=floor;this.wake(c.x,floor,c.z);
    };
    const bottom=(c,y)=>{
      if(c.low<=y&&y<=c.high)return c.low;
      let lo=y;
      while(lo>y-192&&get(c,lo-1)===w)lo--;
      return lo;
    };
    const iterator=this.active.entries();
    // Near rest, check connected runs around bends and through low pipes.
    // Share a small search allowance across all sources in this tick.
    let pressureBudget=this.active.size<=96?256:0;
    const balance=(start,lo,hi)=>{
      const runs=[[start,lo,hi]],seen=new Set([start]);
      let high=runs[0],low=null;
      for(let i=0;i<runs.length&&pressureBudget>0;i++){
        const [c,floor,top]=runs[i];
        pressureBudget--;
        if(top>high[2])high=runs[i];
        if(get(c,top+1)===0&&(!low||top<low[2]))low=runs[i];
        for(const [dx,dz] of sides){
          const next=column(c.x+dx,c.z+dz);
          if(seen.has(next))continue;
          let y=floor;
          while(y<=top&&get(next,y)!==w){
            // A just-opened gap may be far from either free surface.
            // Fill it first. Never conduct pressure across empty space.
            if(get(next,y)===0&&(!low||y-1<low[2]))low=[next,y,y-1];
            y++;
          }
          if(y>top)continue;
          seen.add(next);
          const b=bottom(next,y);
          while(y<b+192&&get(next,y+1)===w)y++;
          runs.push([next,b,y]);
        }
      }
      if(low&&high[2]>low[2]+1)return [high,low];
    };
    let probes=0;
    const limit=Math.min(5400,2300+this.active.size);
    for(let i=Math.min(this.active.size,700);i>0&&budget>0&&probes<limit;i--){
      const [key,[x,y,z]]=iterator.next().value;
      this.active.delete(key);
      let src=column(x,z);
      if(get(src,y)!==w)continue;
      // One pressure solve per connected vertical run, not one per voxel.
      if(y>=src.low&&y<=src.high)continue;
      let lo=bottom(src,y),hi=y;
      while(hi<y+192&&get(src,hi+1)===w)hi++;
      src.low=lo;src.high=hi;
      let dst=src,base=lo,head=0;
      if(get(src,lo-1)===0){
        while(base>lo-12&&get(src,base-1)===0)base--;
        head=hi-base+1;
      }else{
        // Follow a connected band of water to a lower surface. Pressure
        // crosses a full doorway even after the first cells fill up.
        for(let j=0;j<4;j++){
          const [dx,dz]=sides[(this.turn+j)%4];
          let level=lo;
          for(let d=1;d<=(hi===lo?1:8);d++){
            const next=column(x+d*dx,z+d*dz);
            probes++;
            if(get(next,level)!==0&&get(next,level)!==w){
              if(d>1)break;
              while(level<hi&&get(next,level)!==0&&get(next,level)!==w)level++;
              if(get(next,level)!==0&&get(next,level)!==w)break;
            }
            let h=level;
            while(h<hi&&get(next,h)===w)h++;
            // A submerged passage can be completely full, with solid
            // ceiling above. Continue at the connected depth, not the top.
            if(get(next,h)!==0){
              if(get(next,level)===w)continue;
              break;
            }
            while(h>level-12&&get(next,h-1)===0)h--;
            if(hi-h>head){
              head=hi-h;dst=next;base=h;
            }
            // An empty gap must fill before it can conduct pressure.
            if(get(next,level)!==w)break;
          }
        }
      }
      if(!head){
        const pair=pressureBudget&&balance(src,lo,hi);
        if(!pair)continue;
        [src,lo,hi]=pair[0];
        dst=pair[1][0];base=pair[1][2]+1;
        head=hi-base;
      }
      const fall=src===dst;
      let n=Math.min(budget,hi-lo+1,fall?lo-base:Math.min(16,Math.ceil(head/2)));
      for(let j=0;j<n;j++)if(get(dst,base+j)!==0){n=j;break}
      if(!n)continue;
      this.turn++;budget-=n;
      for(let j=0;j<n;j++){put(src,hi-j,0);put(dst,base+j,w)}
      wake(dst,base);wake(src,lo);wake(src,hi+1);
      for(const [a,b] of sides){
        const near=column(src.x+a,src.z+b);
        // Only a higher neighbour can refill the newly exposed surface.
        if(get(near,hi-n+1)===w)wake(near,hi-n+1);
        else if(get(near,hi)===w)wake(near,hi);
      }
      if(this.currents.length<32)this.currents.push([dst.x,base+n,dst.z,dst.x-src.x,dst.z-src.z,head]);
    }
    const out=[];
    for(const [c,old] of changes){
      for(const [y,value] of old){
        const id=c.values.get(y);
        if(value!==id)out.push([c.x,y,c.z,id]);
      }
      old.clear();
    }
    if(columns.size>24000){
      const keys=columns.keys();
      for(let i=0;i<2048;i++)columns.delete(keys.next().value);
    }
    return out;
  }
}
if(typeof module!=='undefined')module.exports=WaterFlow;
