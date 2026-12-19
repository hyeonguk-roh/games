// Bake one rigid joint at a time. Temporary occupancy disappears after meshing.
// A 25 mm cell has five subdivisions for close-up tools and sights.
function voxelJoint(group,skip=[],finish=null) {
  const unit=finish ? .025 : .005;
  const bounds=new THREE.Box3(), parts=[], palette=[null], point=new THREE.Vector3();
  for(const m of [...group.children]){
    if(!m.isMesh || skip.includes(m))continue;
    m.updateMatrix();
    const size=new THREE.Vector3();
    m.geometry.computeBoundingBox();
    m.geometry.boundingBox.getSize(size);
    const transform=m.matrix.clone().scale(size);
    const box=new THREE.Box3(new THREE.Vector3(-.5,-.5,-.5),new THREE.Vector3(.5,.5,.5)).applyMatrix4(transform);
    bounds.union(box);
    const key=finish ? m.userData.tint : m.material;
    let id=palette.indexOf(key);
    if(id<0)id=palette.push(key)-1;
    parts.push({box,id,inverse:transform.invert(),extent:size.multiply(m.scale)});
    group.remove(m);
  }
  if(!parts.length)return;
  const base=bounds.min.toArray().map(v=>Math.floor(v/unit)-1);
  const dims=bounds.max.toArray().map((v,i)=>Math.ceil(v/unit)-base[i]+1);
  const [X,Y,Z]=dims, stride=[1,X,X*Y], grid=new Uint16Array(X*Y*Z);
  for(const {box,id,inverse,extent} of parts){
    const lo=box.min.toArray().map((v,i)=>Math.floor(v/unit)-base[i]);
    const hi=box.max.toArray().map((v,i)=>Math.ceil(v/unit)-base[i]);
    const [a,b,c]=extent.toArray().map(v=>Math.max(.5,unit*.501/v));
    for(let z=lo[2];z<hi[2];z++)for(let y=lo[1];y<hi[1];y++)for(let x=lo[0];x<hi[0];x++){
      point.set((x+base[0]+.5)*unit,(y+base[1]+.5)*unit,(z+base[2]+.5)*unit).applyMatrix4(inverse);
      if(Math.abs(point.x)<=a && Math.abs(point.y)<=b && Math.abs(point.z)<=c)
        grid[x+X*(y+Y*z)]=id;
    }
  }
  const batches=new Map();
  for(let axis=0;axis<3;axis++){
    const u=(axis+1)%3,v=(axis+2)%3,W=dims[u],H=dims[v],mask=new Uint16Array(W*H);
    for(const sign of [-1,1])for(let k=1;k<dims[axis]-1;k++){
      let any=false;
      for(let j=0;j<H;j++)for(let i=0;i<W;i++){
        const p=k*stride[axis]+i*stride[u]+j*stride[v];
        if(grid[p]&&!grid[p+sign*stride[axis]]){mask[j*W+i]=grid[p];any=true;}
      }
      if(!any)continue;
      for(let j=0;j<H;j++)for(let i=0;i<W;i++){
        const id=mask[j*W+i];
        if(!id)continue;
        let r=i+1,t=j+1;
        while(r<W&&mask[j*W+r]===id)r++;
        extend:while(t<H){
          for(let x=i;x<r;x++)if(mask[t*W+x]!==id)break extend;
          t++;
        }
        for(let y=j;y<t;y++)mask.fill(0,y*W+i,y*W+r);
        const mat=finish||palette[id];
        if(!batches.has(mat))batches.set(mat,{position:[],normal:[],uv:[],color:[],index:[]});
        const data=batches.get(mat),start=data.position.length/3;
        const n=[0,0,0],q=[0,0,0];n[axis]=sign;
        q[axis]=(base[axis]+k+(sign>0?1:0))*unit;
        for(const [a,b] of [[i,j],[r,j],[r,t],[i,t]]){
          q[u]=(base[u]+a)*unit;q[v]=(base[v]+b)*unit;
          data.position.push(...q);data.normal.push(...n);
          if(finish)data.color.push(...palette[id]);
          else data.uv.push(a/W,b/H);
        }
        for(const offset of sign>0?[0,1,2,0,2,3]:[0,2,1,0,3,2])data.index.push(start+offset);
      }
    }
  }
  for(const [material,{index,...attrs}] of batches){
    const geo=new THREE.BufferGeometry();
    geo.setIndex(index);
    for(const [name,values] of Object.entries(attrs))if(values.length)
      geo.setAttribute(name,new THREE.Float32BufferAttribute(values,name==="uv"?2:3));
    group.add(new THREE.Mesh(geo,material));
  }
}
