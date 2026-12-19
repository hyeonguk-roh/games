// Hum's mesher: turns one cell (a 4 m storey of one room) into vertex buffers, light and shadows baked in.
// Runs in worker threads (see the bottom) so the game never stalls building rooms; the page also loads it for falling debris.
if (typeof window === "undefined" && typeof importScripts === "function") importScripts("logic.js");

let BL = [];                                                   // per block: {layer}, sent by the page
const OPQ = Uint8Array.from(BLOCKS, b => b && !b.water && !b.clear ? 1 : 0), opaque = id => id > 0 && OPQ[id] === 1;
const hides = (id, nid) => nid === id || opaque(nid);
function nbhd(W, x, s, z) {                                    // the 27 cells around, through the links. index dx + dz*3 + dy*9 (each +1)
  const g = [];
  for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    let c = [x, s, z];
    if (dy) c = link(W.seed, ...c, dy > 0 ? 4 : 5);
    if (dx) c = link(W.seed, ...c, dx > 0 ? 0 : 2);
    if (dz) c = link(W.seed, ...c, dz > 0 ? 1 : 3);
    g.push(cell(W, ...c));
  }
  return g;
}
// Every column of the 3×3×3 block, laid out flat, so a lookup is an index and a short run scan.
const CN = 3 * CW;
// One synchronous mesh per worker. Avoid allocating 43,200 slots per cell.
const columnScratch = new Array(CN * CN * 3);
function columns(g) {
  const t = columnScratch;
  for (let gy = 0; gy < 3; gy++) for (let gz = 0; gz < 3; gz++) for (let gx = 0; gx < 3; gx++) {
    const cols = g[gx + gz * 3 + gy * 9].cols;
    for (let z = 0; z < CW; z++) for (let x = 0; x < CW; x++) t[(gy * CN + gz * CW + z) * CN + gx * CW + x] = cols[x + z * CW];
  }
  return t;
}
function at(g, lx, ly, lz) {                                  // block at voxel (lx,ly,lz) of the middle cell, reaching into neighbours
  const gy = ly < 0 ? 0 : ly >= SH ? 2 : 1, col = g.t[(gy * CN + lz + CW) * CN + lx + CW], y = ly - (gy - 1) * SH;
  for (let i = 0; i < col.length; i += 3) { if (y < col[i]) return 0; if (y < col[i + 1]) return col[i + 2]; }
  return 0;
}
const SIDE = [[1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1]];
function faceCorners(x, y, z, d, size=1) {
  const [dx, dy, dz] = D6[d], a = dx ? 0 : dy ? 1 : 2, b = (a + 1) % 3, e = (a + 2) % 3, s = dx + dy + dz > 0 ? 1 : 0;
  return [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => { const r = [x, y, z]; r[a] += s*size; r[b] += u*size; r[e] += v*size; return r; });
}
function buffers() { return {pos: [], nrm: [], layer: [], lit: [], flags: [], ind: []}; }
// Compact vertices, 11 bytes per terrain vertex: position in 2.5 cm voxels, normal as bytes, light halved into a byte.
function pack(o,terrain=false) {
  if (!o.ind.length) return null;
  const n = o.pos.length / 3, lit = new Uint8Array(o.lit.length);
  for (let i = 0; i < lit.length; i++) lit[i] = Math.min(255, o.lit[i] * 127.5 + .5);
  return {pos: terrain && !o.negative ? new Uint8Array(o.pos) : new Int16Array(o.pos), nrm: new Int8Array(o.nrm), lit, layer: new Uint8Array(o.layer), flags: new Uint8Array(o.flags),
    ind: n > 65535 ? new Uint32Array(o.ind) : new Uint16Array(o.ind)};
}
// One quad. cs: 4 corners in voxels, any winding; litAt(corner, X, Y, Z metres, n) gives [r, g, b, flags].
// Consume a bit grid in strips, extending each one down while it still fits.
function rectangles(rows,size,emit){
  for(let v=0;v<size;v++)while(rows[v]){
    const bit=rows[v]&-rows[v],u=31-Math.clz32(bit);
    let mask=bit,w=u+1,h=v+1;
    while(rows[v]&(1<<w))mask|=1<<w++;
    while(h<size&&(rows[h]&mask)===mask)h++;
    for(let y=v;y<h;y++)rows[y]&=~mask;
    emit(u,v,w,h);
  }
}
function quad(o, cs, n, id, litAt) {
  const [a, b, c] = cs, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  if ((u[1] * w[2] - u[2] * w[1]) * n[0] + (u[2] * w[0] - u[0] * w[2]) * n[1] + (u[0] * w[1] - u[1] * w[0]) * n[2] < 0) cs = [cs[0], cs[3], cs[2], cs[1]];
  const blk = BLOCKS[id], base = o.pos.length / 3, layer = BL[id].layer;
  for (const q of cs) {
    if(q[0]<0||q[1]<0||q[2]<0)o.negative=true;
    o.pos.push(4*q[0], 4*q[1], 4*q[2]); o.nrm.push(n[0], n[1], n[2]); o.layer.push(layer);
    if (blk.glow) { o.lit.push(1, 1, 1); o.flags.push(blk.glow); }
    else { const L = litAt(q, q[0] * U, q[1] * U, q[2] * U, n); o.lit.push(L[0], L[1], L[2]); o.flags.push(L[3] || 0); }
  }
  o.ind.push(base, base + 1, base + 2, base, base + 2, base + 3);
}
// quality 1: shadows from every light. quality 0 (far away, in the haze): lights without shadows, much cheaper.
function meshCell(W, x, s, z, quality = 1, exposed = 0) {
  const g = nbhd(W, x, s, z); g.t = columns(g);
  const me = g[13], bio = BIOMES[me.biome], pool = bio.name === "Poolrooms";
  let lights = [];                                             // the 18 nearest lights within 8 m, in this cell's metres
  g.forEach((c, i) => {
    const ox = (i % 3 - 1) * CW, oz = ((i / 3 | 0) % 3 - 1) * CW, oy = ((i / 9 | 0) - 1) * SH;
    for (const l of c.lights) {
      const L = [(l[0] + ox + .5) * U, (l[1] + oy + .5) * U, (l[2] + oz + .5) * U, l[3], l[4], l[5], l[6]], d = Math.hypot(L[0] - 2, L[1] - 2, L[2] - 2);
      if (d < 8) lights.push([d, L]);
    }
  });
  lights = lights.sort((a, b) => a[0] - b[0]).slice(0, 18).map(l => l[1]);
  // Shadows: from points on a 1 m grid through the cell, can each light be seen? March through the voxels to find out.
  const NL = lights.length, vis = new Uint8Array(125 * NL).fill(quality ? 0 : 1), valid = new Uint8Array(125);
  for (let k = 0; k < 5; k++) for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) {
    const pi = i + j * 5 + k * 25, px = i * 10 + .01, py = k * 10 + .01, pz = j * 10 + .01;
    if (opaque(at(g, Math.floor(px), Math.floor(py), Math.floor(pz)))) continue;
    valid[pi] = 1;
    if (quality) for (let li = 0; li < NL; li++) {
      const L = lights[li], dx = L[0] / U - px, dy = L[1] / U - py, dz = L[2] / U - pz, n = Math.ceil(Math.hypot(dx, dy, dz));
      let seen = 1;
      for (let t = 1; t < n - 2; t++) if (opaque(at(g, Math.floor(px + dx * t / n), Math.floor(py + dy * t / n), Math.floor(pz + dz * t / n)))) { seen = 0; break; }
      vis[pi * NL + li] = seen;
    }
  }
  const occ = (x, y, z) => opaque(at(g, Math.floor(x), Math.floor(y), Math.floor(z)));
  function litAt(q, X, Y, Z, n) {
    let s = 0;                                                  // ambient occlusion from what sits just outside this corner
    const t1 = n[1] ? [1, 0, 0] : [0, 1, 0], t2 = n[0] ? [0, 0, 1] : n[2] ? [1, 0, 0] : [0, 0, 1];
    for (const r of [.5, 2.5]) for (const [p1, p2] of [[-r, -r], [-r, r], [r, -r], [r, r]])
      s += occ(q[0] + n[0] * .5 + t1[0] * p1 + t2[0] * p2, q[1] + n[1] * .5 + t1[1] * p1 + t2[1] * p2, q[2] + n[2] * .5 + t1[2] * p1 + t2[2] * p2) ? (r < 1 ? .6 : .4) : 0;
    const k = (1 - .61 * s / 4) * (n[1] > 0 ? 1 : n[1] < 0 ? .86 : n[0] ? .9 : .82);
    const sx = Math.min(4, Math.max(0, X + n[0] * .3)), sy = Math.min(4, Math.max(0, Y + n[1] * .3)), sz = Math.min(4, Math.max(0, Z + n[2] * .3));
    const i0 = Math.min(3, sx | 0), k0 = Math.min(3, sy | 0), j0 = Math.min(3, sz | 0), fx = sx - i0, fy = sy - k0, fz = sz - j0, ci = [], cw = [];
    let ws = 0;
    for (let c = 0; c < 8; c++) {
      const a = c & 1, b = c >> 1 & 1, d = c >> 2, pi = i0 + a + (j0 + b) * 5 + (k0 + d) * 25;
      if (!valid[pi]) continue;
      const w = (a ? fx : 1 - fx) * (b ? fz : 1 - fz) * (d ? fy : 1 - fy) + 1e-3; ci.push(pi); cw.push(w); ws += w;
    }
    let lr = bio.amb, lg = bio.amb, lb = bio.amb;
    for (let li = 0; li < NL; li++) {
      let v = 0; for (let c = 0; c < ci.length; c++) v += vis[ci[c] * NL + li] * cw[c];
      if (!ws || (v /= ws) < .02) continue;
      const L = lights[li], dx = L[0] - X, dy = L[1] - Y, dz = L[2] - Z, d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2) || 1e-3;
      const f = v * L[6] * (.12 + .88 * Math.max(0, (dx * n[0] + dy * n[1] + dz * n[2]) / d)) / (1 + d2 / 4.5);
      lr += L[3] * f; lg += L[4] * f; lb += L[5] * f;
    }
    return [Math.min(lr, 1.7) * k, Math.min(lg, 1.7) * k, Math.min(lb, 1.7) * k, pool && Y < 2.4 ? 4 : 0];
  }
  const spaces=g.map((c,i)=>[4,10,12,13,14,16,22].includes(i)?fineSpace(c):null);
  const space=spaces[13], sides=new Map(), horizontal=new Map();
  const out=[buffers(),buffers()],rows=new Uint8Array(8);
  const pick=id=>out[BLOCKS[id].water||BLOCKS[id].clear?1:0];
  // Include matching cuts on adjoining cell faces to avoid cracks at seams.
  function cuts(axis,neighbors){
    const set=new Set([0,8,16,24,32,40]);
    for(const i of neighbors)for(const v of spaces[i][axis].edges)set.add(v);
    return [...set].sort((a,b)=>a-b);
  }
  const xs=cuts("x",[4,10,13,16,22]),zs=cuts("z",[4,12,13,14,22]);
  const width=xs.length-1,height=zs.length-1;
  function flat(id,y,dir,i,j){
    const key=(y*4*128+id)*2+dir;
    let mask=horizontal.get(key);
    if(!mask)horizontal.set(key,mask=new Uint8Array(width*height));
    mask[j*width+i]=1;
  }
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const x=xs[i],z=zs[j],r=xs[i+1],t=zs[j+1],col=fineColumn(space,x,z);
    for(let k=0;k<col.length;k+=3){
      const a=col[k],b=col[k+1],id=col[k+2];
      if((b===SH&&(exposed&16))||!hides(id,b<SH?idAt(col,b):idAt(fineColumn(spaces[22],x,z),0)))flat(id,b,0,i,j);
      if((a===0&&(exposed&32))||!hides(id,a>0?idAt(col,a-.25):idAt(fineColumn(spaces[4],x,z),SH-.25)))flat(id,a,1,i,j);
      for(let d=0;d<4;d++){
        const plane=d===0?r:d===1?t:d===2?x:z;
        const edge=plane===(d<2?CW:0);
        const u=d%2?x:z,v=d%2?r:t;
        const p=edge?(d<2?0:CW-.25):plane-(d>=2?.25:0);
        const other=edge?spaces[[14,16,12,10][d]]:space;
        const nc=fineColumn(other,d%2?x:p,d%2?p:z);
        if(nc===col&&!edge)continue;
        function emit(low,high){
          while(low<high){
            const top=Math.min(high,(fl(low/8)+1)*8);
            const key=((((d*161+plane*4)*161+low*4)*161+top*4)*128+id)*8+fl(u/8);
            const ts=sides.get(key);
            if(!ts)sides.set(key,[u,v]);
            else if(ts[ts.length-1]===u)ts[ts.length-1]=v;
            else ts.push(u,v);
            low=top;
          }
        }
        if(edge&&(exposed&(1<<d))){emit(a,b);continue;}
        let y=a;
        for(let h=0;h<nc.length&&y<b;h+=3){
          if(nc[h+1]<=y||!hides(id,nc[h+2]))continue;
          if(nc[h]>=b)break;
          if(nc[h]>y)emit(y,nc[h]);
          y=Math.max(y,nc[h+1]);
        }
        if(y<b)emit(y,b);
      }
    }
  }
  for(const [key,mask] of horizontal){
    const y=fl(key/256)/4,id=fl(key/2)%128,n=key%2?[0,-1,0]:[0,1,0];
    for(let j=0;j<height;j++)for(let i=0;i<width;i++){
      if(!mask[j*width+i])continue;
      let r=i+1,t=j+1;
      while(r<width&&xs[r]%8&&mask[j*width+r])r++;
      extend:while(t<height&&zs[t]%8){
        for(let q=i;q<r;q++)if(!mask[t*width+q])break extend;
        t++;
      }
      for(let q=j;q<t;q++)mask.fill(0,q*width+i,q*width+r);
      quad(pick(id),[[xs[i],y,zs[j]],[xs[r],y,zs[j]],[xs[r],y,zs[t]],[xs[i],y,zs[t]]],n,id,litAt);
    }
  }
  // Quarter-cell strips reuse their parent face's light samples.
  function relief(id,d,plane,t0,t1,low,high) {
    const o=pick(id), n=SIDE[d], sign=d<2?1:-1;
    const first=o.lit.length-12;
    const rgb=[0,1,2].map(i=>(o.lit[first+i]+o.lit[first+3+i]+o.lit[first+6+i]+o.lit[first+9+i])*.25);
    const dark=rgb.map(x=>x*.52);
    const point=(t,y,h)=>d%2?[t,y,plane+sign*h]:[plane+sign*h,y,t];
    const face=(a,b,c,e,normal,shade)=>quad(o,[a,b,c,e],normal,id,()=>shade);
    const a=point(t0,low,.25), b=point(t1,low,.25), c=point(t1,high,.25), e=point(t0,high,.25);
    const f=point(t0,low,0), h=point(t1,low,0), j=point(t1,high,0), k=point(t0,high,0);
    face(a,b,c,e,n,rgb);
    face(k,j,c,e,[0,1,0],rgb);
    face(f,h,b,a,[0,-1,0],dark);
    face(f,a,e,k,d%2?[-1,0,0]:[0,0,-1],dark);
    face(h,b,c,j,d%2?[1,0,0]:[0,0,1],dark);
  }
  for (const [k, ts] of sides) {
    let r = Math.floor(k / 8);
    const id = r % 128; r = Math.floor(r / 128);
    const y1=(r%161)/4;r=fl(r/161);
    const y0=(r%161)/4;r=fl(r/161);
    const plane=(r%161)/4,d=fl(r/161),n=SIDE[d];
    for(let i=0;i<ts.length;i+=2){
      const t0=ts[i],t1=ts[i+1];
      quad(pick(id), d % 2 ? [[t0, y0, plane], [t1, y0, plane], [t1, y1, plane], [t0, y1, plane]] : [[plane, y0, t0], [plane, y0, t1], [plane, y1, t1], [plane, y1, t0]], n, id, litAt);
      if(quality) {
        if(id===B.stair || id===B.baseboard || (id===B.trim && y1-y0<=1))
          relief(id,d,plane,t0,t1,y1-.25,y1);
        else if(id===B.trim && t1-t0<=3) relief(id,d,plane,t0,t0+.25,y0,y1);
        else if(id===B["hotel door"] || id===B.shutter || id===B.vent) {
          for(let y=y0;y<y1;y++) if(id!==B["hotel door"] || y%8===4)
            relief(id,d,plane,t0,t1,y,y+.25);
        } else if(id===B.duct && t0%8===0) relief(id,d,plane,t0,t0+.25,y0,y1);
      }
    }
  }
  // Only fractured cells store a fine occupancy mask. Legacy saves use
  // 2x2x2 instead of 4x4x4. Cull internal faces before merging each slice.
  if(quality && me.edges) for(const [index,detail] of me.edges){
    const col=Math.floor(index/SH),x=col%CW,z=Math.floor(col/CW),y=index%SH;
    const fine=Array.isArray(detail),size=fine?4:2,id=fine?detail[0]:detail>>8;
    const masks=fine?[detail[1],detail[2]]:[detail&255];
    const base=[x,y,z],strides=[1,size,size*size],o=pick(id);
    const light=litAt(base,(x+.5)*U,(y+.5)*U,(z+.5)*U,[0,1,0]);
    const lit=()=>light;
    const filled=i=>masks[i>>5]&(1<<(i&31));
    if(!D6.some(([a,b,c])=>opaque(at(g,x+a,y+b,z+c))))continue;
    for(const n of D6){
      const axis=n[0]?0:n[1]?1:2,u=(axis+1)%3,v=(axis+2)%3,sign=n[axis];
      const solid=opaque(at(g,x+n[0],y+n[1],z+n[2]));
      for(let k=0;k<size;k++){
        const boundary=k+sign<0||k+sign>=size;
        if(boundary&&solid)continue;
        rows.fill(0);
        for(let b=0;b<size;b++)for(let a=0;a<size;a++){
          const i=k*strides[axis]+a*strides[u]+b*strides[v];
          if(filled(i)&&(boundary||!filled(i+sign*strides[axis])))rows[b]|=1<<a;
        }
        const point=(a,b)=>{
          const q=base.slice();q[axis]+=(k+(sign>0?1:0))/size;
          q[u]+=a/size;q[v]+=b/size;return q;
        };
        rectangles(rows,size,(a,b,c,d)=>quad(o,[point(a,b),point(c,b),point(c,d),point(a,d)],n,id,lit));
      }
    }
  }
  return out.map(o=>pack(o,true));
}

// Which of the cell's six sides (D6 order) you could see through: some voxel on that boundary layer is air, glass, water or
// leaves. The page draws only rooms it can reach from yours through sides open on both cells, so rooms behind solid walls,
// floors and ceilings cost nothing. One bit per side.
function faces(W, x, s, z) {
  const c = cell(W, x, s, z).cols, see = (col, y) => { const id = idAt(col, y); return !id || !BLOCKS[id].solid || BLOCKS[id].clear; };
  let bits = 0;
  const side = (d, at) => { for (let t = 0; t < CW && !(bits >> d & 1); t++) { const col = c[at(t)]; for (let y = 0; y < SH; y++) if (see(col, y)) { bits |= 1 << d; break; } } };
  side(0, t => CW - 1 + t * CW); side(1, t => t + (CW - 1) * CW); side(2, t => t * CW); side(3, t => t);
  for (let i = 0; i < CW * CW && (~bits & 48); i++) { if (see(c[i], SH - 1)) bits |= 16; if (see(c[i], 0)) bits |= 32; }
  return bits;
}

// ---- as a worker: keep a copy of the world (seed + every edit) and mesh cells on request ----
if (typeof window === "undefined" && typeof importScripts === "function") {
  let W;
  onmessage = ({data: m}) => {
    if (m.t === "init") { W = {seed: m.seed, vox: m.vox}; BL = m.BL; }
    else if(m.t==="batch"){
      for(const change of m.changes){
        if(change.length===2){
          const [key,list]=change;
          W.vox[key]=list;
          const cached=cellIfBuilt(W,...key.split(",").map(Number));
          if(cached)cached.changes=list.slice();
        }
        else edit(W,...change);
      }
    }
    else if (m.t === "edit") edit(W, m.x, m.s, m.z, m.box);
    else if (m.t === "vox") W.vox[m.k] = m.list;               // the page compacted a cell's edits: same cell, shorter list
    else if (m.t === "mesh") {
      const out = meshCell(W, m.x, m.s, m.z, m.q, m.exposed), bufs = [];
      for (const o of out) if (o) for (const a of Object.values(o)) bufs.push(a.buffer);
      postMessage({k: m.k, v: m.v, out, open: faces(W, m.x, m.s, m.z)}, bufs);
    }
  };
}
function setBL(b) { BL = b; }                                  // the page hands over block → texture layer
if (typeof module !== "undefined") module.exports = {meshCell, faces, setBL, quad, buffers, pack, nbhd};
