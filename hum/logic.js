// Hum: a non-Euclidean sandbox of liminal spaces. No DOM, so test.js can run it in node.
//
// Space: rooms (cells, 4 m) sit on an abstract grid, grouped into 8×8-cell sectors (32 m). Crossing a sector border
// can shift you sideways by whole sectors, so loops don't close. Links are symmetric, so you can always walk back.
//
// Space is infinite up and down too: cells are 4 m storeys stacked forever, three storeys to a group, and crossing a group
// boundary can shift you sideways by whole sectors, so up-then-east and east-then-up end in different places.
//
// Broad-phase blocks are 10 cm. Render and contact voxels are 2.5 cm. A cell is 40×40 columns of one storey; each column is a sorted list of runs [y0, y1, block, ...].
// Layouts are planned per sector and group as boxes, drawn in 12.5 cm design units from reports/Backrooms level design brief.md.
const U = .1, CW = 40, C = 4, CH = 8, SU = CW * CH, SH = 40, GS = 3, F0 = 3, R = 10, RV = 1;   // SH storey height; floor surface at F0
const S = 256, M = 8, FY = 24, DU = 1.25;                                                      // design units: sector, per metre, floor
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];   // 0 east, 1 south, 2 west, 3 north (4 up, 5 down)
const D6 = [[1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0, 1, 0], [0, -1, 0]];
const fl = Math.floor;

// ---- blocks: name doubles as texture name unless tex is given ----
const BLOCKS = [null], B = {};
function def(n, o = {}) { B[n] = BLOCKS.length; BLOCKS.push({n, tex: o.tex || n, solid: o.solid ?? true, glow: o.glow || 0, emit: o.emit, water: !!o.water, clear: !!o.clear, hard: o.hard ?? 1}); }
const WARM = [1, .96, .86], SODIUM = [1, .7, .35], SUN = [1, .97, .9];
[["concrete"], ["carpet"], ["wet carpet"], ["wallpaper"], ["baseboard"], ["trim"], ["ceiling"], ["stained ceiling"], ["vent"],
 ["troffer", {glow: 1, emit: [...WARM, .9]}], ["flicker troffer", {tex: "troffer", glow: 2}], ["dead troffer"], ["outlet"],
 ["concrete wall"], ["concrete floor"], ["stained concrete"], ["puddle"], ["pipe"], ["rust"], ["crate"], ["shelf"],
 ["exit sign", {glow: 1}], ["strip light", {glow: 1, emit: [...WARM, .9]}], ["hazard"],
 ["brick"], ["dirty floor"], ["bulb", {glow: 1, emit: [...SODIUM, .6]}], ["white bulb", {glow: 1}], ["violet bulb", {glow: 1}],
 ["olive pipe"], ["red pipe"], ["debris"],
 ["tile"], ["accent tile"], ["water", {solid: false, water: true}], ["skylight", {glow: 1}],
 ["damask"], ["hotel carpet"], ["carpet border"], ["walnut"], ["brass"], ["hotel door"], ["sconce", {glow: 1}], ["hotel ceiling"], ["chandelier", {glow: 1}],
 ["office wall"], ["blue carpet"], ["grey carpet"], ["fabric"], ["desk"], ["crt"], ["screen", {glow: 1}], ["dark screen"], ["cooler"], ["bottle"],
 ["moss"], ["fern", {solid: false}], ["vine wallpaper"], ["vine", {solid: false}], ["birch"], ["leaves", {solid: false}], ["rubble"], ["sky", {glow: 1}],
 ["duct"], ["hanger"], ["stair"], ["stair paint"], ["terrazzo"], ["glass", {clear: true}], ["shutter"], ["planter"], ["palm"], ["dry fronds", {solid: false}],
 ["shop sign", {glow: 1, emit: [1, .45, .6, .5]}], ["linoleum"], ["locker"], ["chalkboard"], ["school desk"],
 ["parking line"], ["pillar band"], ["car"], ["car glass"], ["tyre"], ["sodium lamp", {tex: "bulb", glow: 1, emit: [...SODIUM, 1]}],
 ["red light", {glow: 1, emit: [1, .12, .1, .7]}], ["cyan light", {glow: 1, emit: [.15, .85, 1, .7]}], ["magenta light", {glow: 1, emit: [1, .2, .8, .7]}], ["green light", {glow: 1, emit: [.3, 1, .4, .7]}],
 ["ichor"], ["green ichor"], ["violet ichor"], ["bark"], ["sheets"],
 ["car red"], ["car blue"], ["car white"], ["car black"], ["car silver"], ["car green"], ["car yellow"], ["car teal"],
 ["chrome"], ["headlight", {glow: 1}], ["taillight", {glow: 1}], ["plate"], ["seat"], ["grille"],
 ["void skin"], ["pale skin"], ["suit"], ["flesh"], ["sclera"], ["iris"], ["pupil"], ["teeth"], ["gums"],
 ["open door", {tex: "hotel door"}],          // a hotel door swung open: E on it shuts it again
].forEach(([n, o]) => def(n, o));
// How hard things are to break: 0 anything does it, 1 a hammer (drywall, wood), 2 a pipe bomb (block, brick, tile, metal), 3 a demolition charge (slabs).
for (const [h, ns] of [[0, "sheets,red light,cyan light,magenta light,green light,ceiling,stained ceiling,vent,troffer,flicker troffer,dead troffer,outlet,fern,vine,leaves,dry fronds,moss,bottle,screen,dark screen,glass,car glass,skylight,sky,fabric,sconce,chandelier,bulb,white bulb,violet bulb,exit sign,strip light,shop sign,sodium lamp,hanger"],
  [0, "headlight,taillight"],
  [2, "car red,car blue,car white,car black,car silver,car green,car yellow,car teal,chrome,grille,bark,brick,tile,accent tile,concrete wall,stair paint,pipe,olive pipe,red pipe,rust,shelf,terrazzo,stair,duct,pillar band,car,birch,locker,planter,brass"],
  [3, "concrete,concrete floor,stained concrete,dirty floor"], [9, "water"]])
  for (const n of ns.split(",")) BLOCKS[B[n]].hard = h;
const ZONE = [null, "red light", "cyan light", "magenta light", "green light"];   // colour zones: some 8 m patches of ceiling glow another colour

// ---- noise ----
function hash(seed, x, z) {
  let h = seed ^ Math.imul(x, 374761393) ^ Math.imul(z, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// ---- biomes ----
// fog/far: haze colour and distance. amb: ambient light. lantern: light the player carries. hum: mains hum pitch (0 = none).
const BIOMES = [
  {name: "The Lobby", fog: "#393524", far: 34, amb: .17, lantern: 0, hum: 120, w: .26, plan: lobby},
  {name: "Habitable Zone", fog: "#26282a", far: 40, amb: .08, lantern: .12, hum: 100, w: .14, plan: habitable},
  {name: "Pipe Dreams", fog: "#17130f", far: 20, amb: .05, lantern: .35, hum: 75, w: .1, plan: pipes},
  {name: "Poolrooms", fog: "#dcecef", far: 55, amb: .78, lantern: 0, hum: 0, w: .12, plan: pool},
  {name: "The Hotel", fog: "#120807", far: 36, amb: .07, lantern: .1, hum: 90, w: .1, plan: hotel},
  {name: "Lights Out", fog: "#040405", far: 22, amb: .025, lantern: .9, hum: 60, w: .1, plan: office},
  {name: "Overgrowth", fog: "#cdd6cf", far: 34, amb: .3, lantern: 0, hum: 110, w: .1, plan: overgrown},
  {name: "The Stairwell", fog: "#1b1d1a", far: 26, amb: .06, lantern: .25, hum: 50, w: .07, plan: stairwell},
  {name: "Dead Mall", fog: "#8f8a80", far: 50, amb: .18, lantern: .05, hum: 0, w: .08, plan: mall},
  {name: "School Halls", fog: "#9c9a86", far: 36, amb: .16, lantern: .05, hum: 120, w: .08, plan: school},
  {name: "Parking Garage", fog: "#2a2416", far: 40, amb: .07, lantern: .15, hum: 60, w: .08, plan: garage},
  {name:"The Glasshouse",fog:"#71857c",far:42,amb:.39,lantern:0,hum:0,w:0,plan:glasshouse},
  {name:"The Stacks",fog:"#241b18",far:28,amb:.105,lantern:.14,hum:48,w:0,plan:stacks},
  {name:"Last Platform",fog:"#344956",far:46,amb:.16,lantern:.09,hum:65,w:0,plan:platform},
  {name:"The Cisterns",fog:"#193943",far:39,amb:.24,lantern:.06,hum:38,w:0,plan:cistern},
  {name:"Relay Hall",fog:"#362a20",far:34,amb:.17,lantern:.09,hum:58,w:0,plan:switchyard},
];
const LOBBY = 0, OFFICE = 5, WSUM = BIOMES.reduce((a, b) => a + b.w, 0);
// Survival seeds carry a level tag above the low 32 random bits. Worker,
// main thread and save files therefore resolve the same world independently.
const levelSeed=(base,id)=>(id+1)*4294967296+((base+Math.imul(id,0x9e3779b9))>>>0);
function fixedLevel(seed){
 const id=Math.floor(seed/4294967296)-1;
 return id>=0&&id<BIOMES.length?id:-1;
}
// The service paths tie the mission landmarks into the native floor plan.
// Coordinates are in tenths of a metre. Only the starting sector is reserved.
function itinerary(seed){
 const id=fixedLevel(seed),a=100+fl(55*hash(seed,1,66)),x=204+fl(78*hash(seed,7,8)),z=184+fl(94*hash(seed,6,4));
 const first=[20,20],middle=[a,80];
 const route=id===7?[first,[20,80],[33,80],[33,128]]:
  id%3===0?[first,[20,80],middle,[a,z-62],[x,z-62],[x,z]]:
  id%3===1?[first,[20,80],middle,[x,80],[x,z]]:
  [first,[20,80],middle,[a,z-35],[x,z-35],[x,z]];
 return {route,west:[a,24],east:[x,40],end:[x,z]};
}
function missionPlan(p){
 const id=p.biome,{route,west,east,end:[x,z]}=itinerary(p.seed);
 const floor=[B.carpet,B["concrete floor"],B["dirty floor"],B.tile,B["hotel carpet"],B["blue carpet"],B.moss,B.concrete,B.terrazzo,B.linoleum,B["concrete floor"],B.tile,B.walnut,B.terrazzo][id];
 const path=([a,b],[c,d],r=8)=>{
  const x0=Math.min(a,c)-r,x1=Math.max(a,c)+r,z0=Math.min(b,d)-r,z1=Math.max(b,d)+r;
  vb(p,x0,z0,x1,z1,0,F0,floor);
  vb(p,x0,z0,x1,z1,F0,F0+21,0);
 };
 for(let i=1;i<route.length;i++)path(route[i-1],route[i]);
 // Caches on both the outbound and the optional service branches.
 const stash=(a,b)=>p.loot.push([a,F0+1,b]);
 stash(20,61);stash(70,80);stash(west[0],66);
 path(west,[west[0],80]);
 if(id!==7){path([west[0],80],[east[0],80]);path(east,[east[0],80]);stash(east[0],59)}
 if(id===7)return;
 const fixtures=[B.wallpaper,B.hazard,B["red pipe"],B["accent tile"],B.walnut,B.crt,B.bark,B.stair,B.shutter,B.locker,B.tyre,B.glass,B.shelf,B["parking line"]];
 const trim=fixtures[id];
 for(const [a,b] of [west,east]){
  path([a,b],[a,b],13);
  vb(p,a-10,b-10,a+10,b-6,F0,F0+18,trim);
  vb(p,a-6,b-6,a+6,b-5,12,18,B["dark screen"]);
  vb(p,a-4,b-5,a+4,b-4,14,16,B["cyan light"]);
  p.lights.push([a,19,b+1,.28,.89,1,.82]);
 }
 path([x,z-13],[x,z+9],13);
 // A deep recess, recognizable from either side by its paired red lamps.
 for(const side of [-1,1]){
  const a=x+side*10;
  vb(p,a-2,z-2,a+2,z+14,3,27,trim);
  vb(p,a-1,z-3,a+1,z-2,6,23,B["red light"]);
 }
 vb(p,x-12,z-2,x+12,z+14,24,27,trim);
 vb(p,x-8,z+12,x+8,z+14,3,24,B["void skin"]);
 vb(p,x-6,z-3,x+6,z-2,24,26,B["exit sign"]);
 p.lights.push([x,21,z-6,1,.22,.12,1.4]);
 if(id===0)vb(p,x-8,z,x+8,z+1,3,24,B.wallpaper);
 if(id===3)vb(p,x-8,z-22,x+8,z+9,3,21,B.water);
 if(id===4)vb(p,x-8,z,x+8,z+1,3,24,B["hotel door"]);
 if(id===6)vb(p,x-8,z,x+8,z+2,3,24,B.vine);
 if(id===8)vb(p,x-8,z,x+8,z+1,3,24,B.shutter);
 if(id===13){
  for(const dx of [-6,6])vb(p,x+dx-1,z-28,x+dx+1,z+9,3,4,B.chrome);
  vb(p,x-7,z+10,x+7,z+11,9,21,B["cyan light"]);
 }
}

// Biomes cover 4×4-sector regions (128 m), one group (3 storeys) tall. The start region is the Lobby.
function sectorBiome(seed, sx, g, sz) {
  const pinned=fixedLevel(seed);if(pinned>=0)return pinned;
  if(g>0)return sectorBiome(seed,sx,0,sz);
  // Negative seeds reserve the open survival generator. Neighbouring
  // sectors vary within walking distance. Sandbox saves keep their layout.
  const span=seed<0?1:4;
  const rx = fl(sx / span), rz = fl(sz / span);
  if (rx === 0 && rz === 0 && g === 0) return LOBBY;
  // Sky routes have stable destinations. Keep the original region lottery
  // unchanged in the nine groups closest to the starting floor.
  if (Math.abs(g)>=5) {
    if (rx===0 && rz===0 && g>=-7 && g<=-5) return 11+(-g-5);
    const extra = hash(seed+147+g,rx,rz);
    if(extra>.88)return extra>.94?15:14;
    if (extra<.24) return 11+Math.floor(extra/.08);
  }
  if(seed<0){
    if(!g&&!sz&&Math.abs(sx)===1)return sx>0?1:4;
    if(!g&&!sx&&Math.abs(sz)===1)return sz>0?3:5;
    if(!g&&sz===1&&Math.abs(sx)===1)return sx===1?14:15;
    const addition=hash(seed+294+g,rx,rz);
    if(addition<.12)return addition<.06?14:15;
    return Math.floor(hash(seed+60+Math.imul(g,7919),rx,rz)*14);
  }
  let h = hash(seed + 60 + Math.imul(g, 7919), rx, rz) * WSUM;
  for (let i = 0; i < BIOMES.length; i++) if ((h -= BIOMES[i].w) < 0) return i;
  return LOBBY;
}
const biome = (seed, x, s, z) => sectorBiome(seed, fl(x / CH), fl(s / GS), fl(z / CH));

// ---- topology ----
function shift(seed, axis, b, g) {
  if(seed<0)return 0;
  const h = hash(seed + 70 + axis, b, g);
  if (h < .45) return 0;
  return (1 + fl(hash(seed + 72 + axis, b, g) * 12)) * (h < .72 ? 1 : -1);
}
// Leaving group g upward (or entering it from above) moves you by whole sectors.
const vshift = (seed, g) => g>=0 || seed<0 || hash(seed + 74, g, 0) < .4 ? [0, 0] : [fl(hash(seed + 75, g, 0) * 9) - 4, fl(hash(seed + 76, g, 0) * 9) - 4];
// The cell beside (x, storey s, z) in direction d (0–3 as DIRS, 4 up, 5 down).
function link(seed, x, s, z, d) {
  if (d > 3) {
    const ns = s + (d === 4 ? 1 : -1), g = fl(s / GS), ng = fl(ns / GS);
    if (g === ng) return [x, ns, z];
    const [a, b] = vshift(seed, Math.min(g, ng)), k = ng > g ? 1 : -1;
    return [x + a * CH * k, ns, z + b * CH * k];
  }
  let nx = x + DIRS[d][0], nz = z + DIRS[d][1];
  const g = fl(s / GS), cx = fl(x / CH), cz = fl(z / CH), ncx = fl(nx / CH), ncz = fl(nz / CH);
  if (ncx !== cx) nz += shift(seed, 0, Math.min(cx, ncx), g) * CH * (ncx > cx ? 1 : -1);
  if (ncz !== cz) nx += shift(seed, 1, Math.min(cz, ncz), g) * CH * (ncz > cz ? 1 : -1);
  return [nx, s, nz];
}
// The sector across border d of sector (sx, sz) in group g. Shifts are per border line, so one cell answers for the whole side.
function sectorNeighbor(seed, sx, g, sz, d) {
  const x = sx * CH + (d === 0 ? CH - 1 : 0), z = sz * CH + (d === 1 ? CH - 1 : 0), [nx, , nz] = link(seed, x, g * GS, z, d);
  return [fl(nx / CH), fl(nz / CH)];
}

// ---- runs ----
function setRun(col, y0, y1, id) {
  const out = []; let placed = false;
  for (let i = 0; i < col.length; i += 3) {
    const a = col[i], b = col[i + 1], c = col[i + 2];
    if (b <= y0) { out.push(a, b, c); continue; }
    if (!placed) { if (a < y0) out.push(a, y0, c); if (id) out.push(y0, y1, id); placed = true; }
    if (a >= y1) out.push(a, b, c); else if (b > y1) out.push(y1, b, c);
  }
  if (!placed && id) out.push(y0, y1, id);
  return out;
}
function idAt(col, y) {
  if (y < 0) return B.concrete;
  for (let i = 0; i < col.length; i += 3) { if (y < col[i]) return 0; if (y < col[i + 1]) return col[i + 2]; }
  return 0;
}

// ---- sector plans: boxes [x0,z0,x1,z1,y0,y1,id] in voxels, y within the group; later boxes win. lights [x,y,z,r,g,b,I] ----
// Plans draw in design units; bx scales them to voxels, lifts y to storey p.y0, and clips to what this pass may touch.
const vx = v => Math.round(v * DU), vy = (p, y) => p.y0 + F0 + Math.round((y - FY) * DU);
function bx(p,x0,z0,x1,z1,y0,y1,id){
  const count=p.boxes.length;
  // Keep sub-block trim and legs in the broad phase even when both
  // ends round to the same legacy coordinate.
  const a=vx(x0),b=vx(z0),h=vy(p,y0);
  if(x1<=x0||z1<=z0||y1<=y0)return;
  vb(p,a,b,Math.max(a+1,vx(x1)),Math.max(b+1,vx(z1)),h,Math.max(h+1,vy(p,y1)),id);
  if(p.boxes.length===count)return;
  const q=p.boxes[count];
  const snap=v=>Math.round(v*5)/4;
  const height=y=>p.y0+F0+snap(y-FY);
  const fine=[snap(x0),snap(z0),snap(x1),snap(z1),height(y0),height(y1),id];
  // Preserve clipped storey/cell boundaries and exact portal seams.
  for(let i=0;i<6;i++)if(q[i]%CW===0 || Math.abs(fine[i]-q[i])>1 ||
    (i>=4 && (q[i]===p.lo||q[i]===p.hi)))fine[i]=q[i];
  if(fine[0]<fine[2]&&fine[1]<fine[3]&&fine[4]<fine[5])q.fine=fine;
}
function vb(p, x0, z0, x1, z1, y0, y1, id) {                          // the same in voxels
  x0 = Math.max(0, Math.round(x0)); z0 = Math.max(0, Math.round(z0)); x1 = Math.min(CW * CH, Math.round(x1)); z1 = Math.min(CW * CH, Math.round(z1));
  y0 = Math.max(p.lo, Math.round(y0)); y1 = Math.min(p.hi, Math.round(y1));
  if (x1 > x0 && z1 > z0 && y1 > y0) p.boxes.push([x0, z0, x1, z1, y0, y1, id]);
}
// Box along a line: ax 0 runs in x (t) at z = at + w; ax 1 runs in z at x = at + w.
const line = (p, ax, at, t0, t1, w0, w1, y0, y1, id) => ax === 0 ? bx(p, t0, at + w0, t1, at + w1, y0, y1, id) : bx(p, at + w0, t0, at + w1, t1, y0, y1, id);
const lamp = (p, x, y, z, rgb, I) => p.lights.push([x * DU, vy(p, y), z * DU, rgb[0], rgb[1], rgb[2], I]);
const loot = (p, x, y, z) => p.loot.push([x * DU, vy(p, y), z * DU]);    // a pickup rests here (it drops to whatever is below)
const DOORS = [64, 192];      // every sector border crossing happens at 8 m and 24 m along the border
function slab(p, top, h, ceil) {
  bx(p, 0, 0, S, S, 0, FY - 1, B.concrete); bx(p, 0, 0, S, S, FY - 1, FY, top);
  if (!ceil) return;
  bx(p, 0, 0, S, S, FY + h, FY + h + 2, ceil);
  const r = p.r;                                                      // the plenum above: ducts on hangers
  for (let i = 1 + r() * 2 | 0; i > 0; i--) {
    const ax = r() < .5 ? 0 : 1, at = 8 + r() * 230 | 0, w = 6 + (r() * 6 | 0), y = FY + h + 3;
    line(p, ax, at, 0, S, 0, w, y, y + 3, B.duct);
    for (let t = 16; t < S; t += 32) { line(p, ax, at, t, t + 1, -1, 0, y - 1, FY + 30, B.hanger); line(p, ax, at, t, t + 1, w, w + 1, y - 1, FY + 30, B.hanger); }
  }
}
// A partition: core 1 unit thick, baseboard 3 wide and 1 high.
function partition(p, ax, at, t0, t1, h, core, base) {
  line(p, ax, at, t0, t1, 0, 1, FY + (base ? 1 : 0), FY + h, core);
  if (base) line(p, ax, at, t0, t1, -1, 2, FY, FY + 1, base);
}
function doorway(p, ax, at, t, w, h, core, trim) {                   // header and frame around a gap [t, t+w)
  line(p, ax, at, t, t + w, 0, 1, FY + 17, FY + h, core);
  if (!trim) return;
  line(p, ax, at, t - 1, t, -1, 2, FY, FY + 18, trim); line(p, ax, at, t + w, t + w + 1, -1, 2, FY, FY + 18, trim);
  line(p, ax, at, t - 1, t + w + 1, -1, 2, FY + 17, FY + 18, trim);
}
// Fluorescent troffers, 0.5 × 1 m, on a 2.5 × 3 m grid in the ceiling. Roll once for "is there a fixture", once for "does it work".
function troffers(p, r, h, x0 = 0, z0 = 0, x1 = S, z1 = S, state) {
  for (let x = x0 + 10; x + 2 <= x1; x += 20) for (let z = z0 + 12; z + 4 <= z1; z += 24) {
    if (r() > .93) continue;
    const u = r(), zone = hash(p.seed+372+p.y0,p.sx*8+fl(x/32),p.sz*4+fl(z/64));
    const s = state ? state(u) : u < (zone<.22 ? .86 : .21) ? 0 : u>.975 ? 2 : 1;
    const zh = hash(p.seed + 95 + p.y0, p.sx * 4 + (x >> 6), p.sz * 4 + (z >> 6)), zc = p.biome!==LOBBY && zh < .016 ? 1 + (zh / .004 | 0) : 0;   // hash, not r(): old saves keep their layout
    bx(p, x - 2, z - 4, x + 2, z + 4, FY + h, FY + h + 1, zc && s === 1 ? B[ZONE[zc]] : [B["dead troffer"], B.troffer, B["flicker troffer"]][s]);
    if (s) lamp(p, x, FY + h, z, zc ? BLOCKS[B[ZONE[zc]]].emit : WARM, s === 1 ? (zc ? .7 : .9) : .5);
  }
}
function ceilingTiles(p, r, h, x0 = 0, z0 = 0, x1 = S, z1 = S) {
  for (let x = x0; x < x1; x += 4) for (let z = z0; z < z1; z += 4) {
    const u = r();
    if (u < 1 / 14) bx(p, x, z, x + 4, z + 4, FY + h, FY + h + 1, B["stained ceiling"]);
    else if (u < 1 / 14 + 1 / 18) bx(p, x, z, x + 4, z + 4, FY + h, FY + h + 1, B.vent);
  }
}
function blob(p, r, cx, cz, rx, rz, step, fn) {                         // irregular patch, in step-sized squares
  for (let x = cx - rx; x < cx + rx; x += step) for (let z = cz - rz; z < cz + rz; z += step) {
    const q = ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2;
    if (q < 1 - r() * .35) fn(x, z);
  }
}
const nearDoorLine = at => DOORS.some(d => Math.abs(at - d) < 14);

// Level 0: one big remodelled floor. Gapped partitions (1.2–6 m, gaps 0.9–3 m, a quarter of the gaps framed doors),
// lights on their own grid ignoring the walls, damp carpet, stained tiles, outlets, no furniture.
function lobby(c, p) {
  const r = c.rnd, hv = r(), h = hv < .15 ? 17 : hv < .25 ? 30 : 22, v = r();
  const [keep, s0, s1] = v < .55 ? [.5, 6, 12] : v < .7 ? [.15, 15, 25] : v < .82 ? [0, 0, 0] : [.72, 4, 8];
  slab(p, B.carpet, h, B.ceiling); ceilingTiles(p, r, h);
  if (keep) for (const ax of [0, 1]) {
    for (let at = M * (1 + r() * s0 / 2) | 0; at < S - M; at += M * (s0 + r() * (s1 - s0)) | 0) {
      if (nearDoorLine(at)) at += 16;
      if (at >= S - M) break;
      let t = r() * 2 * M | 0, kept = r() < keep;
      while (t < S) {
        const end = Math.min(S, t + (M * (1.2 + r() * 4.8) | 0));
        if (kept) {
          partition(p, ax, at, t, end, h, c.wall || B.wallpaper, B.baseboard);
          for (let o = t + 12 + (r() * 16 | 0); o < end - 4; o += 24 + (r() * 16 | 0)) {
            const s = r() < .5 ? 1 : -1;
            line(p, ax, at, o, o + 2, s > 0 ? 2 : -2, s > 0 ? 3 : -1, FY + 2, FY + 4, B.outlet);
          }
        }
        const next = r() < keep, door = kept && next && r() < .25, gap = door ? 7 : M * (.9 + r() * 2.1) | 0;
        if (door && end + gap < S) doorway(p, ax, at, end, gap, h, c.wall || B.wallpaper, B.trim);
        t = end + gap; kept = next;
      }
    }
  }
  if (!keep) {                                                         // a pillar room
    const sp = M * (4 + r() * 4) | 0, w = 3 + (r() * 2 | 0);
    for (let x = sp / 2; x < S; x += sp) for (let z = sp / 2; z < S; z += sp) {
      bx(p, x, z, x + w, z + w, FY + 1, FY + h, c.wall || B.wallpaper); bx(p, x - 1, z - 1, x + w + 1, z + w + 1, FY, FY + 1, B.baseboard);
    }
  }
  for (let i = 1 + r() * 3 | 0; i > 0; i--) blob(p, r, r() * S, r() * S, M * (1 + r() * 2.5), M * (1 + r() * 2.5), 2, (x, z) => bx(p, x, z, x + 2, z + 2, FY - 1, FY, B["wet carpet"]));
  uncanny(p, r, h, c.wall || B.wallpaper);
  // Recessed bays and paired piers break up the oversized open offices.
  // Leave door axes empty, and consume no extra numbers from the save seed.
  for (const x of [40,114,168,218]) for (const z of [44,117,157,218]) {
    const roll=hash(c.seed+331+c.k,p.sx*256+x,p.sz*256+z);
    if(roll>.61) continue;
    const w=roll<.36?5:18;
    bx(p,x,z,x+w,z+5,FY,FY+h,B.wallpaper);
    bx(p,x-1,z-1,x+w+1,z+6,FY,FY+1,B.baseboard);
    if(roll>.36) partition(p,1,x,z+5,z+25,h,B.wallpaper,B.baseboard);
  }
  troffers(p, r, h);
  if (!c.sx && !c.sz && !c.g && !c.k) {
    // An L-shaped reception corridor, with a deep side room and a lit
    // threshold. Trim and fixture placement follow the actual walls.
    const top=FY+22;
    bx(p,0,0,56,58,FY,top+2,0);
    bx(p,0,0,56,58,top,top+2,B.ceiling);
    p.lights=p.lights.filter(l=>l[0]>=70 || l[2]>=73);
    for(const [x,z] of [[16,12],[17,44],[46,24]]) {
      bx(p,x-2,z-5,x+2,z+5,top,top+1,B.troffer);
      lamp(p,x,top-.5,z,[1,.96,.76],1.45);
    }
    for(const [axis,at,start,end] of [[1,5,0,54],[1,29,21,36],[1,29,46,58],[0,36,29,55],[0,54,5,12],[0,45,29,43]]) {
      partition(p,axis,at,start,end,22,B.wallpaper,B.baseboard);
      line(p,axis,at,start,end,-1,2,top-1,top,B.trim);
    }
    doorway(p,1,29,36,10,22,B.wallpaper,B.trim);
    bx(p,6,30,7,32,FY+2,FY+4,B.baseboard);
  }
  for (let i = r() * 3 | 0; i > 0; i--) loot(p, 20 + r() * 216, FY + 4, 20 + r() * 216);
  return h;
}
// Things that are slightly wrong: a corridor that runs the whole sector, doors standing alone, stairs into the ceiling,
// walls that cut across at 45 degrees.
function uncanny(p, r, h, wall) {
  const far = () => 24 + r() * 208 | 0;
  if (r() < .18) {                                                    // the long corridor, 2 m wide, leaky every 8 m
    const ax = r() < .5 ? 0 : 1, at = 96 + (r() * 64 | 0);
    for (const w of [0, 16]) for (let t = 0; t < S; t += 64) { const g = 8 + (r() * 40 | 0); partition(p, ax, at + w, t, t + g, h, wall, B.baseboard); partition(p, ax, at + w, t + g + 10, t + 64, h, wall, B.baseboard); }
    line(p, ax, at, 0, S, 1, 16, FY, FY + h, 0);
  }
  for (let i = r() < .35 ? 1 + (r() * 3 | 0) : 0; i > 0; i--) {     // a door frame on its own in the open
    const ax = r() < .5 ? 0 : 1, at = far(), t = far();
    line(p, ax, at, t - 1, t, -1, 2, FY, FY + 18, B.trim); line(p, ax, at, t + 7, t + 8, -1, 2, FY, FY + 18, B.trim); line(p, ax, at, t - 1, t + 8, -1, 2, FY + 17, FY + 18, B.trim);
  }
  if (r() < .22) {                                                    // stairs that go up toward the ceiling and stop
    const ax = r() < .5 ? 0 : 1, at = far(), t = 30 + r() * 150 | 0, n = (h - 16) >> 1;   // top step 2 m under the ceiling (none in low rooms)
    for (let i = 0; i < n; i++) line(p, ax, at, t + i * 3, t + i * 3 + 3, 0, 8, FY, FY + 2 * (i + 1), B.carpet);
  }
  for (let i = r() < .3 ? 1 + (r() * 2 | 0) : 0; i > 0; i--) {     // a diagonal wall
    const x = far(), z = far(), sx = r() < .5 ? 1 : -1, n = 24 + (r() * 60 | 0);
    for (let k = 0; k < n; k++) bx(p, x + k * sx, z + k, x + k * sx + 2, z + k + 1, FY, FY + h, wall);
  }
}
// Level 1: concrete halls held up by columns on an 8 m grid, beams, strip lights over every bay, leaking pipes, puddles, shelving pockets.
function habitable(c, p) {
  const r = c.rnd, h = 28;
  slab(p, B["concrete floor"], h, B["concrete wall"]);
  for (let i = 0; i < 4; i++) bx(p, 0, 32 + 64 * i - 2, S, 32 + 64 * i + 2, FY + h - 3, FY + h, B["concrete wall"]);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const x = 32 + 64 * i, z = 32 + 64 * j;
    bx(p, x - 2, z - 2, x + 2, z + 2, FY, FY + h, B["concrete wall"]); bx(p, x - 2, z - 2, x + 2, z + 2, FY, FY + 4, B["stained concrete"]);
  }
  for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) {
    if (r() > .8) continue;
    const x = 64 * i, z = 64 * j, u = r(), s = u < .15 ? 0 : u < .22 ? 2 : 1;
    bx(p, x - 5, z - 1, x + 5, z + 1, FY + h - 2, FY + h - 1, s ? B["strip light"] : B["dead troffer"]);
    bx(p, x - 4, z, x - 3, z + 1, FY + h - 1, FY + h, B.shelf); bx(p, x + 3, z, x + 4, z + 1, FY + h - 1, FY + h, B.shelf);
    if (s) lamp(p, x, FY + h - 2, z, WARM, s === 1 ? 1.1 : .6);
  }
  for (let i = 0; i < 4; i++) if (r() < .5) {
    const x = 64 * i + 16;
    bx(p, x - 1, 0, x + 1, S, FY + h - 6, FY + h - 4, B.pipe);
    for (let z = 8; z < S; z += 32) bx(p, x - 2, z, x + 2, z + 1, FY + h - 7, FY + h - 3, B.rust);
  }
  for (let i = 4 + r() * 5 | 0; i > 0; i--) blob(p, r, r() * S, r() * S, M * (.6 + r() * 2), M * (.6 + r() * 1.5), 1, (x, z) => bx(p, x, z, x + 1, z + 1, FY - 1, FY, B.puddle));
  for (let i = r() * 3 | 0; i > 0; i--) {                              // shelving pocket
    const x0 = 40 + (r() * 160 | 0), z0 = 40 + (r() * 160 | 0);
    for (let k = 0; k < 2 + r() * 3; k++) shelving(p, r, x0, z0 + k * 14);
  }
  return h;
}
function shelving(p, r, x0, z0) {
  for (const [dx, dz] of [[0, 0], [15, 0], [0, 4], [15, 4]]) bx(p, x0 + dx, z0 + dz, x0 + dx + 1, z0 + dz + 1, FY, FY + 16, B.shelf);
  for (const y of [FY + 1, FY + 8, FY + 15]) {
    bx(p, x0, z0, x0 + 16, z0 + 5, y, y + 1, B.shelf);
    for (let x = x0 + 1; x < x0 + 14; x += 5) if (r() < .55) bx(p, x, z0 + 1, x + 4, z0 + 5, y + 1, y + 1 + 3 + (r() * 3 | 0), B.crate);
  }
  if (r() < .3) loot(p, x0 + 8, FY + 2, z0 + 2.5);
}
// Level 2: the one tight place. 2 m concrete tunnels on a 5.3 m maze grid, pipes hugging the walls, sparse caged bulbs, one relief room.
function pipes(c, p) {
  const r = c.rnd, h = 20, N = [21, 64, 107, 149, 192, 235], Wd = 7;
  bx(p, 0, 0, S, S, 0, FY - 1, B.concrete); bx(p, 0, 0, S, S, FY - 1, FY, B["dirty floor"]); bx(p, 0, 0, S, S, FY, FY + 30, B.brick);
  const seen = new Set(["0,0"]), stack = [[0, 0]], edges = [];
  while (stack.length) {                                              // random spanning tree, then a few loops
    const [i, j] = stack[stack.length - 1], opts = DIRS.map(([a, b]) => [i + a, j + b]).filter(([a, b]) => a >= 0 && a < 6 && b >= 0 && b < 6 && !seen.has(a + "," + b));
    if (!opts.length) { stack.pop(); continue; }
    const [a, b] = opts[r() * opts.length | 0]; seen.add(a + "," + b); edges.push([i, j, a, b]); stack.push([a, b]);
  }
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { if (i < 5 && r() < .1) edges.push([i, j, i + 1, j]); if (j < 5 && r() < .1) edges.push([i, j, i, j + 1]); }
  const segs = edges.map(([i, j, a, b]) => [N[i], N[j], N[a], N[b]]);
  for (const k of [1, 4]) segs.push([N[k], 0, N[k], N[0]], [N[k], N[5], N[k], S], [0, N[k], N[0], N[k]], [N[5], N[k], S, N[k]]);
  for (const [x0, z0, x1, z1] of segs) {
    const ax = z0 === z1 ? 0 : 1, at = ax === 0 ? z0 : x0;
    const a = ax === 0 ? Math.min(x0, x1) : Math.min(z0, z1), b = ax === 0 ? Math.max(x0, x1) : Math.max(z0, z1);
    line(p, ax, at, a - Wd, b + Wd, -Wd, Wd, FY, FY + h, 0);
    // pipes: a big one overhead on one wall, a bundle low on the other, stopping short of junctions
    const pa = a + Wd + 2, pb = b - Wd - 2;
    if (pb - pa > 8) {
      const s = r() < .5 ? -1 : 1, big = [B.pipe, B["olive pipe"], B["red pipe"]][r() * 3 | 0];
      line(p, ax, at, pa, pb, s < 0 ? -Wd : Wd - 4, s < 0 ? -Wd + 4 : Wd, FY + 15, FY + 19, big);
      for (let t = pa + 8; t < pb; t += 32) line(p, ax, at, t, t + 1, s < 0 ? -Wd : Wd - 5, s < 0 ? -Wd + 5 : Wd, FY + 14, FY + 20, B.rust);
      for (let k = 0; k < 2 + (r() * 3 | 0); k++) line(p, ax, at, pa, pb, -s < 0 ? -Wd : Wd - 1, -s < 0 ? -Wd + 1 : Wd, FY + 2 + k * 2, FY + 3 + k * 2, k & 1 ? B.pipe : B.rust);
    }
    for (let t = a + (r() * 24 | 0); t < b; t += 32 + (r() * 48 | 0)) {
      const u = r(), id = u < .55 ? B.bulb : u < .85 ? B["white bulb"] : u < .9 ? B["violet bulb"] : 0;
      const [lx, lz] = ax === 0 ? [t, at] : [at, t];
      bx(p, lx, lz, lx + 1, lz + 1, FY + h - 1, FY + h, id || B.debris);
      if (id) lamp(p, lx, FY + h - 1, lz, id === B.bulb ? SODIUM : id === B["violet bulb"] ? [.55, .35, 1] : WARM, id === B["violet bulb"] ? .45 : .6);
    }
  }
  const i = r() * 6 | 0, j = r() * 6 | 0, half = M * (4 + r() * 2) | 0;   // relief room
  bx(p, N[i] - half, N[j] - half, N[i] + half, N[j] + half, FY, FY + h + 7, 0);
  bx(p, N[i] - half, N[j] - half, N[i] + half, N[j] + half, FY + h + 7, FY + 30, B.brick);
  for (let x = N[i] - half + 16; x < N[i] + half; x += 40) for (let z = N[j] - half + 16; z < N[j] + half; z += 40) if (r() < .6) {
    bx(p, x, z, x + 1, z + 1, FY + h + 6, FY + h + 7, B["white bulb"]); lamp(p, x, FY + h + 6, z, WARM, .7);
  }
  for (let k = 0; k < 30; k++) { const x = r() * S | 0, z = r() * S | 0; bx(p, x, z, x + 1 + (r() * 2 | 0), z + 1 + (r() * 2 | 0), FY, FY + 1, B.debris); }
  return h;
}
// Poolrooms: white tile everywhere, rooms of very different heights (1 in 5 a 12 m hall), mostly ankle-deep water with a dry rim,
// waist-deep basins and rare pits with steps, round pillars in the big halls, arches between rooms, daylight from skylights.
function bsp(r, rect, min, max, out = []) {
  const [x0, z0, x1, z1] = rect, w = x1 - x0, d = z1 - z0;
  out.splits = out.splits || [];
  if ((w <= max && d <= max && r() < .4) || (w < min * 2 && d < min * 2)) { out.push(rect); return out; }
  const ax = w > d ? 0 : 1, len = ax === 0 ? w : d;
  if (len < min * 2) { out.push(rect); return out; }
  const cut = Math.round(((ax === 0 ? x0 : z0) + min + r() * (len - 2 * min)) / 8) * 8;
  out.splits.push(ax === 0 ? [1, cut, z0, z1] : [0, cut, x0, x1]);    // [line axis, at, t0, t1]
  bsp(r, ax === 0 ? [x0, z0, cut, z1] : [x0, z0, x1, cut], min, max, out);
  bsp(r, ax === 0 ? [cut, z0, x1, z1] : [x0, cut, x1, z1], min, max, out);
  return out;
}
function pool(c, p) {
  const r = c.rnd, vast = r() < .25, rooms = vast ? Object.assign([[0, 0, S, S]], {splits: []}) : bsp(r, [0, 0, S, S], 32 + (r() * 40 | 0), 80 + (r() * 140 | 0));
  bx(p, 0, 0, S, S, 0, FY, B.tile);
  for (const [x0, z0, x1, z1] of rooms) {
    const w = x1 - x0, d = z1 - z0, narrow = Math.min(w, d) < 80, tall = c.k === 0 && !narrow && (vast || r() < .3), h = tall ? 92 : 28;
    if (c.k === GS - 1 && !narrow && !vast && r() < .68) deepPool(p, r, x0 + 9, z0 + 9, x1 - 9, z1 - 9);
    const ix0 = x0 + 9, iz0 = z0 + 9, ix1 = x1 - 9, iz1 = z1 - 9;          // water, inside a 1 m dry rim
    if (ix1 - ix0 > 8 && iz1 - iz0 > 8 && r() < .85) { bx(p, ix0, iz0, ix1, iz1, FY - 2, FY, 0); bx(p, ix0, iz0, ix1, iz1, FY - 2, FY - 1, B.water); }
    const room = () => {
      if (tall) bx(p, x0 + 1, z0 + 1, x1 - 1, z1 - 1, FY, FY + h, 0);   // a hall up through the two storeys above
      bx(p, x0, z0, x1, z1, FY + h, FY + h + 2, B.tile);
      if (!narrow && r() < .3) bx(p, x0, z0, x1, z1, FY + h - 1, FY + h, B["accent tile"]);
      if (Math.min(w, d) >= 96 && r() < .7) {                         // round pillars on a 6–10 m grid
        const sp = M * (6 + r() * 4) | 0, rad = 3 + (r() * 2 | 0);
        for (let x = x0 + sp / 2; x < x1 - 8; x += sp) for (let z = z0 + sp / 2; z < z1 - 8; z += sp)
          for (let a = -rad; a < rad; a++) for (let b = -rad; b < rad; b++) if ((a + .5) ** 2 + (b + .5) ** 2 < rad * rad) bx(p, x + a, z + b, x + a + 1, z + b + 1, FY - 2, FY + h, B.tile);
      }
      if (tall || r() < .35) {                                        // skylight: daylight from somewhere
        const sw = w * (.25 + r() * .25) | 0, sd = d * (.25 + r() * .25) | 0, sx0 = x0 + (w - sw) / 2 | 0, sz0 = z0 + (d - sd) / 2 | 0;
        bx(p, sx0, sz0, sx0 + sw, sz0 + sd, FY + h, FY + h + 1, B.skylight);
        for (let x = sx0 + 8; x < sx0 + sw; x += 24) for (let z = sz0 + 8; z < sz0 + sd; z += 24) {
          lamp(p, x, FY + h, z, SUN, 1.6);
          if (tall) { lamp(p, x, FY + 44, z, SUN, 1.3); lamp(p, x, FY + 14, z, SUN, 1.3); }
        }
      }
    };
    tall ? p.late.push(room) : room();
  }
  for (const [ax, at, t0, t1] of rooms.splits) {                      // tiled walls between rooms with arched openings
    const len = t1 - t0, n = 1 + (r() * 2 | 0), opens = [];
    for (let k = 0; k < n; k++) { const w = M * (2 + r() * 2) | 0, t = t0 + 8 + (r() * (len - w - 16) | 0); if (len > w + 16) opens.push([t, w]); }
    for (let t = t0; t < t1; t++) {
      const o = opens.find(([a, w]) => t >= a && t < a + w);
      if (o) {
        const k = (t + .5 - o[0] - o[1] / 2) / (o[1] / 2);
        line(p, ax, at, t, t + 1, -1, 1, FY + 16 + Math.round(Math.sqrt(Math.max(0, 1 - k * k)) * Math.min(10, o[1] / 2)), FY + 30, B.tile);
      } else { line(p, ax, at, t, t + 1, -1, 1, FY - 2, FY + 30, B.tile); line(p, ax, at, t, t + 1, -2, 2, FY + 7, FY + 8, B["accent tile"]); }
    }
  }
  return 28;
}
// A pool that goes down through both storeys below, 7 m of water, lit from inside. Drawn late, in group voxels.
function deepPool(p, r, x0, z0, x1, z1) {
  const X0 = vx(x0), Z0 = vx(z0), X1 = vx(x1), Z1 = vx(z1), top = (GS - 1) * SH + F0;
  if (X1 - X0 < 12 || Z1 - Z0 < 12) return;
  p.late.push(() => {
    vb(p, X0 - 2, Z0 - 2, X1 + 2, Z1 + 2, F0 - 1, top - 3, B.tile);
    vb(p, X0, Z0, X1, Z1, F0, top, 0); vb(p, X0, Z0, X1, Z1, F0, top - 1, B.water);
    for (let y = F0 + 8; y < top - 6; y += 20) for (let x = X0 + 6; x < X1; x += 24) for (const z of [Z0, Z1 - 1]) p.lights.push([x, y, z, .3, .85, 1, 1.1]);
  });
}
// The Hotel: double-loaded 2 m corridors in straight lines through solid mass, doors every 4 m, a sconce between each pair,
// wainscot, crown moulding, gold plaques; now and then a hub with a chandelier.
function hotel(c, p) {
  const r = c.rnd, h = 23, Wd = 8, L = DOORS;
  bx(p, 0, 0, S, S, 0, FY - 1, B.concrete); bx(p, 0, 0, S, S, FY - 1, FY, B["hotel carpet"]); bx(p, 0, 0, S, S, FY, FY + 30, B.damask);
  const hub = r() < .3 ? L[r() * 2 | 0] : -1, HB = 56;
  const cross = t => L.some(l => Math.abs(t - l) < Wd + 2);
  const inHub = (ax, at, t) => hub >= 0 && Math.abs(at - hub) < HB + 2 && Math.abs(t - hub) < HB + 2;
  for (const ax of [0, 1]) for (const at of L) {
    line(p, ax, at, 0, S, -Wd, Wd, FY, FY + h, 0);
    line(p, ax, at, 0, S, -Wd, Wd, FY + h, FY + h + 1, B["hotel ceiling"]);
  }
  for (const ax of [0, 1]) for (const at of L) for (const s of [-1, 1]) {
    const row = s < 0 ? [-Wd, -Wd + 1] : [Wd - 1, Wd], rec = s < 0 ? [-Wd - 1, -Wd] : [Wd, Wd + 1], slabw = s < 0 ? [-Wd - 2, -Wd - 1] : [Wd + 1, Wd + 2];
    for (let t = 0; t < S; t++) {
      if (cross(t) || inHub(ax, at, t)) continue;
      line(p, ax, at, t, t + 1, row[0], row[1], FY, FY + 8, B.walnut);
      line(p, ax, at, t, t + 1, row[0], row[1], FY + 8, FY + 9, B.brass);
      line(p, ax, at, t, t + 1, row[0], row[1], FY + h - 1, FY + h, B.walnut);
      line(p, ax, at, t, t + 1, s < 0 ? -Wd + 1 : Wd - 3, s < 0 ? -Wd + 3 : Wd - 1, FY - 1, FY, B["carpet border"]);
    }
    for (let t = 8 + (s < 0 ? 0 : 16); t + 10 < S; t += 32) {
      if (cross(t - 1) || cross(t + 10) || inHub(ax, at, t - 1) || inHub(ax, at, t + 10)) continue;
      line(p, ax, at, t, t + 8, row[0], row[1], FY, FY + 17, 0);        // gap in the wainscot
      line(p, ax, at, t, t + 8, rec[0], rec[1], FY, FY + 17, 0);        // recess
      line(p, ax, at, t, t + 8, slabw[0], slabw[1], FY, FY + 17, B["hotel door"]);
      line(p, ax, at, t - 1, t, row[0], row[1], FY, FY + 18, B.walnut); line(p, ax, at, t + 8, t + 9, row[0], row[1], FY, FY + 18, B.walnut);
      line(p, ax, at, t - 1, t + 9, row[0], row[1], FY + 17, FY + 18, B.walnut);
      line(p, ax, at, t + 9, t + 10, row[0], row[1], FY + 12, FY + 13, B.brass);
      if (!cross(t - 10) && !cross(t + 18) && !inHub(ax, at, t - 10) && !inHub(ax, at, t + 18) && r() < .7) hotelRoom(p, r, ax, at, s, t, Wd, h);
      const st = t + 20;
      if (st < S && !cross(st) && !inHub(ax, at, st) && r() < .92) {
        line(p, ax, at, st, st + 1, s < 0 ? -Wd + 1 : Wd - 2, s < 0 ? -Wd + 2 : Wd - 1, FY + 14, FY + 15, B.sconce);
        const w = s < 0 ? -Wd + 2 : Wd - 2; lamp(p, ax === 0 ? st : at + w, FY + 14, ax === 0 ? at + w : st, [1, .68, .38], .55);
      }
    }
  }
  if (hub >= 0) {
    bx(p, hub - HB, hub - HB, hub + HB, hub + HB, FY, FY + h + 5, 0);
    bx(p, hub - HB, hub - HB, hub + HB, hub + HB, FY + h + 5, FY + h + 6, B["hotel ceiling"]);
    bx(p, hub - HB, hub - HB, hub + HB, hub + HB, FY - 1, FY, B.walnut);
    bx(p, hub - 40, hub - 40, hub + 40, hub + 40, FY - 1, FY, B["hotel carpet"]);
    bx(p, hub - 3, hub - 3, hub + 3, hub + 3, FY + h + 2, FY + h + 3, B.brass); bx(p, hub - 2, hub - 2, hub + 2, hub + 2, FY + h, FY + h + 2, B.chandelier);
    bx(p, hub, hub, hub + 1, hub + 1, FY + h + 3, FY + h + 5, B.brass);
    lamp(p, hub, FY + h + 1, hub, [1, .82, .55], 3);
  }
  return h;
}
// Behind a door: a room 3 m wide and 2.5–6 m deep. Mostly a bedroom, lamp lit or not; sometimes empty; sometimes
// a room from somewhere else entirely.
function hotelRoom(p, r, ax, at, s, t, Wd, h) {
  const D = 20 + (r() * 28 | 0), w0 = s < 0 ? -Wd - 2 - D : Wd + 2, w1 = s < 0 ? -Wd - 2 : Wd + 2 + D, a = t - 8, b = t + 16;
  const far = s < 0 ? w0 : w1, wf = (k, n) => s < 0 ? [far + k, far + k + n] : [far - k - n, far - k];   // n units, k in from the far wall
  const u = r(), mid = (w0 + w1) / 2, P = (tt, ww) => ax === 0 ? [tt, at + ww] : [at + ww, tt];
  line(p, ax, at, a, b, w0, w1, FY, FY + h - 2, 0);
  if (u < .12) {                                                     // the wrong room
    line(p, ax, at, a, b, w0, w1, FY - 1, FY, B.tile);
    line(p, ax, at, a + 2, b - 2, ...wf(2, D - 4), FY - 1, FY, B.water);
    line(p, ax, at, a, b, w0, w1, FY + h - 2, FY + h - 1, B.skylight);
    const [lx, lz] = P(t + 4, mid);
    lamp(p, lx, FY + h - 3, lz, SUN, 1.2); loot(p, lx, FY + 2, lz);
    return;
  }
  if (u < .3) return;                                                // nothing at all
  line(p, ax, at, b - 13, b - 1, ...wf(1, 18), FY, FY + 3, B.walnut);
  line(p, ax, at, b - 12, b - 2, ...wf(1, 17), FY + 3, FY + 5, B.sheets);
  line(p, ax, at, b - 13, b - 1, ...wf(0, 1), FY, FY + 10, B.walnut);   // headboard
  line(p, ax, at, a + 1, a + 6, ...wf(1, 4), FY, FY + 5, B.walnut);      // nightstand
  const nw = (w => (w[0] + w[1]) / 2)(wf(1, 4)), [lx, lz] = P(a + 3.5, nw);
  if (r() < .6) { line(p, ax, at, a + 3, a + 4, ...wf(2, 1), FY + 5, FY + 7, B.sconce); lamp(p, lx, FY + 7, lz, [1, .68, .38], .6); }
  if (r() < .65) loot(p, lx, FY + 6, lz);
}
// Lights Out: offices joined straight to each other by doors, no corridors. Cubicles at 1.1 m (you see over them), CRTs,
// water coolers. Most rooms dark; a few fully lit.
function office(c, p) {
  const r = c.rnd, h = 22, rooms = bsp(r, [0, 0, S, S], 44 + (r() * 44 | 0), 96 + (r() * 120 | 0));
  slab(p, B["grey carpet"], h, B.ceiling);
  for (const [x0, z0, x1, z1] of rooms) {
    bx(p, x0, z0, x1, z1, FY - 1, FY, r() < .5 ? B["blue carpet"] : B["grey carpet"]);
    const lit = r() < .22;
    troffers(p, r, h, x0, z0, x1, z1, u => lit ? (u < 1 / 40 ? 2 : 1) : u < .1 ? 1 : u < .13 ? 2 : 0);
    if (r() < .75) for (let x = x0 + 14; x + 40 < x1 - 10; x += 54) for (let z = z0 + 14; z + 20 < z1 - 10; z += 34) cubicles(p, r, x, z);
    if (r() < .2) { const x = x0 + 3, z = z0 + 16 + (r() * (z1 - z0 - 32) | 0); bx(p, x, z, x + 3, z + 3, FY, FY + 8, B.cooler); bx(p, x, z, x + 3, z + 3, FY + 8, FY + 11, B.bottle); }
  }
  for (const [ax, at, t0, t1] of rooms.splits) {
    const doors = [t0 + 12 + (r() * (t1 - t0 - 32) | 0)];
    if (t1 - t0 > 120 && r() < .5) doors.push(t0 + 12 + (r() * (t1 - t0 - 32) | 0));
    let t = t0;
    for (const dt of doors.sort((a, b) => a - b)) {
      if (dt < t) continue;
      if (dt > t) partition(p, ax, at, t, dt, h, B["office wall"], B.baseboard);
      line(p, ax, at, dt - 2, dt + 9, -14, 15, FY, FY + 12, 0);         // keep the doorway clear of cubicles
      doorway(p, ax, at, dt, 7, h, B["office wall"], B.trim); t = dt + 7;
    }
    if (t < t1) partition(p, ax, at, t, t1, h, B["office wall"], B.baseboard);
  }
  return h;
}
function cubicles(p, r, x, z) {                                       // two 2.5 m cubicles side by side, open toward +z
  const ph = FY + 9;
  bx(p, x, z, x + 40, z + 1, FY, ph, B.fabric);
  for (const dx of [0, 20, 39]) bx(p, x + dx, z, x + dx + 1, z + 20, FY, ph, B.fabric);
  for (const cx of [x + 1, x + 21]) {
    bx(p, cx, z + 1, cx + 18, z + 6, FY + 5, FY + 6, B.desk); bx(p, cx, z + 1, cx + 2, z + 6, FY, FY + 5, B.desk); bx(p, cx + 16, z + 1, cx + 18, z + 6, FY, FY + 5, B.desk);
    if (r() < .85) {
      const on = r() < .12;
      bx(p,cx+5,z+1,cx+9,z+4,FY+6,FY+10,B.crt);
      bx(p,cx+5.4,z+4,cx+8.6,z+4.6,FY+7,FY+9.6,on?B.screen:B["dark screen"]);
      bx(p,cx+5,z+5,cx+9,z+6,FY+6,FY+6.4,B.crt);
      if (on) lamp(p, cx + 7, FY + 8, z + 4, [.55, .75, 1], .25);
    }
    if (r() < .06) loot(p, cx + 13, FY + 7, z + 3);
  }
}
// Overgrowth: the Lobby with its floors fallen in. Shafts open up through all three storeys to a skylight; growth follows
// the light — moss and ferns around the shafts, vines down the walls and over the edges, birches up through the bigger ones.
function overgrown(c, p) {
  const h = lobby(c, p), r = c.rnd, g = c.grnd;
  const holes = c.holes ||= Array.from({length: 1 + (g() * 3 | 0)}, () => [32 + g() * 192, 32 + g() * 192, M * (g() < .3 ? 6 + g() * 4 : 1.5 + g() * 3)]);
  const inHole = (x, z) => holes.some(([hx, hz, hr]) => Math.hypot(x + 2 - hx, z + 2 - hz) < hr * (.8 + .3 * hash(c.seed + 79, x >> 2, z >> 2)));
  const dist = (x, z) => { let d = Infinity; for (const [hx, hz, hr] of holes) d = Math.min(d, Math.hypot(x - hx, z - hz) - hr); return Math.max(0, d) / M; };
  for (const b of p.boxes) if (b[6] === B.wallpaper && b[4] >= p.lo && dist((b[0] + b[2]) / 2 / DU, (b[1] + b[3]) / 2 / DU) < 6) b[6] = B["vine wallpaper"];
  for (let x = 0; x < S; x += 4) for (let z = 0; z < S; z += 4) if (inHole(x, z)) {
    bx(p, x, z, x + 4, z + 4, c.k > 0 ? 0 : FY, FY + 31, 0);
    if (c.k === GS - 1) bx(p, x, z, x + 4, z + 4, FY + h, FY + h + 1, B.sky);
  }
  for (let x = 0; x < S; x += 2) for (let z = 0; z < S; z += 2) {
    if (c.k > 0 && inHole(x & ~3, z & ~3)) continue;
    const d = dist(x, z), cover = d <= 0 ? .9 : d < 3 ? .6 : d < 8 ? .25 : .03, hx = c.sx * S + x, hz = c.sz * S + z;
    if (hash(c.seed + 77 + c.k, hx, hz) < cover) bx(p, x, z, x + 2, z + 2, FY - 1, FY, B.moss);
    if (d < 4 && hash(c.seed + 78 + c.k, hx, hz) < cover * .06) bx(p, x, z, x + 2, z + 2, FY, FY + 2 + (r() * 3 | 0), B.fern);
  }
  for (const [hx, hz, hr] of holes) {
    lamp(p, hx, FY + h - 2, hz, SUN, 2 + hr / 16);
    if (c.k === 0) for (let k = 0; k < 6; k++) { const x = hx + (r() - .5) * hr, z = hz + (r() - .5) * hr; bx(p, x, z, x + 2 + r() * 3, z + 2 + r() * 3, FY, FY + 1 + (r() * 2 | 0), B.rubble); }
    if (c.k === 0 && hr > 40) p.late.push(() => giantTree(p, r, hx, hz, hr));
    else if (c.k === 0 && hr > 16) p.late.push(() => {
      const tx = hx | 0, tz = hz | 0;
      bx(p, tx, tz, tx + 2, tz + 2, FY, FY + 86, B.birch);
      for (let k = 0; k < 12; k++) { const lx = tx + (r() - .5) * 24, lz = tz + (r() - .5) * 24, ly = FY + 20 + r() * 64; bx(p, lx - 5, lz - 5, lx + 5, lz + 5, ly, ly + 5, B.leaves); }
    });
    for (let k = 0; k < 14; k++) {
      const a = r() * Math.PI * 2, x = hx + Math.cos(a) * (hr + 1 + r() * 10), z = hz + Math.sin(a) * (hr + 1 + r() * 10);
      bx(p, x, z, x + 1, z + 1, FY + h - 4 - (r() * 12 | 0), FY + h, B.vine);
    }
  }
  return h;
}
// A tree far too big for a building: a trunk 2–3 m across up through all three storeys, roots over the floor, limbs
// reaching into the rooms around the shaft and a canopy under the skylight.
function giantTree(p, r, hx, hz, hr) {
  const R0 = Math.min(12, hr * .22), top = FY + 92;
  for (let a = -R0 - 3; a < R0 + 3; a += 2) for (let b = -R0 - 3; b < R0 + 3; b += 2) {   // one box per column: as tall as the taper allows
    const d = Math.hypot(a + 1, b + 1) * (.92 + .16 * r()), y1 = d < R0 * .55 ? top : FY + (top - FY) * (1 - d / R0) / .45, y = d < R0 ? y1 : d < R0 + 3 ? FY + 6 : 0;
    if (y > FY) bx(p, hx + a, hz + b, hx + a + 2, hz + b + 2, FY - 1, Math.min(top, y), B.bark);
  }
  for (let k = 0; k < 7; k++) {                                       // roots
    const ang = r() * Math.PI * 2, len = R0 + hr * (.4 + r() * .4);
    for (let d = R0 - 2; d < len; d += 2) { const x = hx + Math.cos(ang) * d, z = hz + Math.sin(ang) * d, th = Math.max(1, 4 * (1 - d / len)); bx(p, x - th, z - th, x + th, z + th, FY, FY + th * 1.2, B.bark); }
  }
  for (let k = 0; k < 9; k++) {                                       // limbs, each ending in foliage
    const ang = r() * Math.PI * 2, y0 = FY + 30 + r() * 52, len = R0 + 14 + r() * (hr * .9);
    for (let d = R0 * .6; d < len; d += 2) { const x = hx + Math.cos(ang) * d, z = hz + Math.sin(ang) * d, y = y0 + d * .25; bx(p, x - 1.5, z - 1.5, x + 1.5, z + 1.5, y, y + 3, B.bark); }
    for (let j = 0; j < 4; j++) { const x = hx + Math.cos(ang) * len + (r() - .5) * 16, z = hz + Math.sin(ang) * len + (r() - .5) * 16, y = y0 + len * .25 - 4 + r() * 8; bx(p, x - 7, z - 7, x + 7, z + 7, y, y + 6, B.leaves); }
  }
  for (let j = 0; j < 14; j++) { const x = hx + (r() - .5) * hr * 1.4, z = hz + (r() - .5) * hr * 1.4, y = top - 12 + r() * 8; bx(p, x - 9, z - 9, x + 9, z + 9, y, y + 6, B.leaves); }
  loot(p, hx + R0 + 3, FY + 3, hz);
}
// The Stairwell: painted block corridors that exist only to join stairs, and one more stair core than anywhere else.
function stairwell(c, p) {
  const r = c.rnd, h = 22, Wd = 8;
  bx(p, 0, 0, S, S, 0, FY - 1, B.concrete); bx(p, 0, 0, S, S, FY - 1, FY, B["concrete floor"]); bx(p, 0, 0, S, S, FY, FY + 30, B["stair paint"]);
  for (const ax of [0, 1]) for (const at of DOORS) {
    line(p, ax, at, 0, S, -Wd, Wd, FY, FY + h, 0);
    for (let t = 12 + (r() * 20 | 0); t < S; t += 40 + (r() * 40 | 0)) if (r() < .7) {
      const [x, z] = ax === 0 ? [t, at - Wd + 1] : [at - Wd + 1, t];
      bx(p, x, z, x + 1, z + 1, FY + h - 1, FY + h, B["white bulb"]); lamp(p, x + 1, FY + h - 2, z + 1, WARM, .55);
    }
  }
  if (c.k === 0) p.cores.push([130, 120]);
  return h;
}
// Dead Mall: a three-storey atrium under a skylight, galleries of dark shops, dead palms, a dry fountain, an escalator that stopped.
function mall(c, p) {
  const r = c.rnd, h = 28, wall = B["office wall"];
  slab(p, B.terrazzo, h, B.ceiling);
  troffers(p, r, h, 0, 0, S, S, u => u < .3 ? 1 : 0);
  for (const z0 of [40, 172]) for (let x0 = 48; x0 < 208; x0 += 32) {          // shops, fronts facing the atrium
    const north = z0 < 128, front = north ? z0 + 44 : z0, back = north ? z0 : z0 + 44;
    line(p, 1, x0, z0, z0 + 45, 0, 1, FY, FY + h, wall); line(p, 1, x0 + 32, z0, z0 + 45, 0, 1, FY, FY + h, wall);
    line(p, 0, back, x0, x0 + 33, 0, 1, FY, FY + h, wall);
    line(p, 0, front, x0 + 1, x0 + 32, 0, 1, FY, FY + 18, r() < .45 ? B.shutter : B.glass);
    line(p, 0, front, x0 + 1, x0 + 32, 0, 1, FY + 18, FY + h, wall);
    if (r() < .5) line(p, 0, front, x0 + 12, x0 + 20, 0, 1, FY, FY + 18, 0);
    if (r() < .3) { const o = north ? 1 : -1; line(p, 0, front, x0 + 6, x0 + 26, o, o + 1, FY + 19, FY + 23, B["shop sign"]); lamp(p, x0 + 16, FY + 21, front + 3 * o, [1, .45, .6], .6); }
    if (r() < .4) shelving(p, r, x0 + 8, north ? z0 + 8 : z0 + 30);
    else if (r() < .2) loot(p, x0 + 16, FY + 2, z0 + 22);
  }
  if (c.k === 0) {
    for (const [x, z] of [[72, 92], [184, 92], [72, 164], [184, 164]]) {
      bx(p, x - 3, z - 3, x + 3, z + 3, FY, FY + 4, B.planter); bx(p, x - 1, z - 1, x + 1, z + 1, FY + 4, FY + 26, B.palm);
      for (const [a, b] of [[-6, 0], [6, 0], [0, -6], [0, 6]]) bx(p, x + a - 3, z + b - 3, x + a + 3, z + b + 3, FY + 24 - (a ? 2 : 0), FY + 26, B["dry fronds"]);
    }
    p.late.push(() => {                                               // the atrium, in voxels: A open overhead, V a void through the galleries
      for (let k = 0; k < GS; k++) {
        const b = k * SH;
        vb(p, 60, 105, 260, 215, b + 30, b + SH, 0);
        if (k === GS - 1) { vb(p, 60, 105, 260, 215, b + 37, b + 38, B.skylight); for (let x = 80; x < 260; x += 40) for (let z = 120; z < 215; z += 40) p.lights.push([x, b + 36, z, ...SUN, 1.3]); }
        else p.lights.push([160, b + 22, 160, ...SUN, 1.6]);
        if (k > 0) {
          vb(p, 80, 125, 240, 195, b, b + 30, 0);
          for (const [x0, z0, x1, z1] of [[79, 124, 241, 125], [79, 195, 241, 196], [79, 124, 80, 196], [240, 124, 241, 196]]) vb(p, x0, z0, x1, z1, b + F0, b + F0 + 11, B.glass);
        }
      }
      for (let x = 135; x < 185; x++) for (let z = 135; z < 185; z++) {      // fountain
        const d = Math.hypot(x + .5 - 160, z + .5 - 160);
        if (d < 25) vb(p, x, z, x + 1, z + 1, F0, F0 + (d > 22 ? 5 : 3), d > 22 ? B.tile : B.water);
      }
      for (let i = 0; i < 20; i++) vb(p, 180 + 3 * i, 150, 183 + 3 * i, 166, F0 + 2 * i, F0 + 2 * i + 2, B.stair);   // escalator, stopped
      vb(p, 240, 150, 241, 166, SH, SH + 20, 0);
    });
  }
  return h;
}
// School Halls: one long locker-lined hall per storey, classrooms off both sides, checkerboard linoleum, chalkboards, desks in rows.
function school(c, p) {
  const r = c.rnd, h = 24, wall = B["office wall"];
  slab(p, B.linoleum, h, B.ceiling); ceilingTiles(p, r, h);
  troffers(p, r, h, 0, 0, S, S, u => u < .05 ? 0 : u < .08 ? 2 : 1);
  for (const [a, b] of [[48, 79], [176, 207]]) {                    // two halls, on the 8 m and 24 m lines
    partition(p, 0, a, 0, S, h, wall, B.baseboard); line(p, 0, a, 0, S, 1, 5, FY, FY + 14, B.locker);
    partition(p, 0, b, 0, S, h, wall, B.baseboard); line(p, 0, b, 0, S, -4, 0, FY, FY + 14, B.locker);
  }
  const xs = [0, 32, 96, 160, 224, S];
  for (let i = 0; i < xs.length - 1; i++) for (const [a, b, doors] of [[0, 48, [48]], [80, 176, [79, 176]], [208, S, [207]]]) {
    const x0 = xs[i], x1 = xs[i + 1];
    if (x0) partition(p, 1, x0, a, b, h, wall, B.baseboard);
    for (const door of doors) { const dx = x0 + 8; line(p, 0, door, dx - 1, dx + 8, -4, 5, FY, FY + 17, 0); doorway(p, 0, door, dx, 7, h, wall, B.trim); }
    if (x1 - x0 < 48) continue;
    const zc = (a + b) / 2;
    bx(p, x0 + 1, zc - 16, x0 + 2, zc + 16, FY + 7, FY + 16, B.chalkboard);
    for (let x = x0 + 14; x < x1 - 8; x += 10) for (let z = a + 12; z < b - 10; z += 12) if (r() < .85) {
      // A laminate top over a steel frame. Leave the approach aisle open.
      bx(p,x,z,x+5,z+4,FY+5.4,FY+6,B["school desk"]);
      for(const dx of [0,4])for(const dz of [0,3])
        bx(p,x+dx,z+dz,x+dx+.8,z+dz+.8,FY,FY+5.4,B.chrome);
      bx(p,x,z+3,x+4.8,z+3.8,FY+4,FY+5.4,B["school desk"]);
    }
  }
  return h;
}
// Parking Garage: low decks on a column grid, painted bays, sodium light, cars nobody came back for, ramps between decks.
function garage(c, p) {
  const r = c.rnd, h = 19;
  bx(p, 0, 0, S, S, 0, FY - 1, B.concrete); bx(p, 0, 0, S, S, FY - 1, FY, B["concrete floor"]); bx(p, 0, 0, S, S, FY + h, FY + 30, B["concrete wall"]);
  for (const x of [32, 96, 160, 224]) for (const z of [32, 96, 160, 224]) { bx(p, x - 2, z - 2, x + 2, z + 2, FY, FY + h, B["concrete wall"]); bx(p, x - 2, z - 2, x + 2, z + 2, FY, FY + 8, B["pillar band"]); }
  for (let x = 16; x < S; x += 32) for (let z = 16; z < S; z += 32) {
    const on = r() < .7;
    bx(p, x - 1, z - 1, x + 1, z + 1, FY + h - 1, FY + h, on ? B["sodium lamp"] : B["dead troffer"]);
    if (on) lamp(p, x, FY + h - 1, z, SODIUM, .9);
  }
  for (const zc of [32, 96, 160, 224]) for (let x = 4; x + 20 <= S; x += 20) {
    line(p, 1, x, zc - 20, zc + 20, 0, 1, FY - 1, FY, B["parking line"]);
    if (r() < .28 && ![32, 96, 160, 224].some(cx => Math.abs(x + 10 - cx) < 12)) car(p, x + 3, zc - 20, r() < .15);
  }
  if (c.k === 0) p.late.push(() => { for (let k = 0; k < GS - 1; k++) {   // ramps up to the next two decks, in voxels
    const b = k * SH;
    vb(p, 250, 30, 278, 122, b + F0, b + SH, 0); vb(p, 250, 66, 278, 118, b + SH, b + SH + 30, 0);   // the deck above opens early enough to keep 2 m of headroom
    for (let i = 0; i < 40; i++) vb(p, 250, 40 + 2 * i, 278, 42 + 2 * i, b + F0 + i - 2, b + F0 + i + 1, B["concrete floor"]);
  } });
  return h;
}
// Cars, in voxels: six bodies, eight paints, wheels in arches, a raked windscreen, pillars, seats, lights, plate, mirrors.
// Some were left long enough to rust, or had their glass put in. Facing either way down the bay. Width 18, length ≤ 50.
const PAINTS = ["car red", "car blue", "car white", "car black", "car silver", "car green", "car yellow", "car teal"];
const CARS = {   // L length, lo/belt/roof heights, cabin from a to b (from the front), rake of the glass, wheels' radius
  sedan: {L: 46, lo: 3, belt: 9, roof: 14, a: 14, b: 34, rake: 1.6, wr: 3.5},
  hatch: {L: 40, lo: 3, belt: 9, roof: 15, a: 12, b: 38, rake: 1.4, wr: 3.5},
  suv: {L: 47, lo: 4, belt: 11, roof: 18, a: 12, b: 45, rake: 1.2, wr: 4.5},
  van: {L: 49, lo: 4, belt: 11, roof: 21, a: 7, b: 48, rake: .8, wr: 4},
  pickup: {L: 50, lo: 4, belt: 11, roof: 17, a: 13, b: 28, rake: 1.2, wr: 4.5, bed: true},
  sports: {L: 44, lo: 2, belt: 7, roof: 11, a: 17, b: 31, rake: 2.2, wr: 3.5},
};
function car(p, x, z, withLoot) {
  const X = vx(x), Z = vx(z), Y = vy(p, FY), h = hash(p.seed || 0, X + p.sx * 997, Z + p.y0 * 31 + p.sz * 7919), r = rng(h * 4e9 | 0);
  const names = Object.keys(CARS), M = CARS[names[r() * names.length | 0]], paint = B[PAINTS[r() * PAINTS.length | 0]];
  const back = r() < .5, rust = r() < .2, smashed = r() < .15, Wd = 18, {L} = M;
  // put a voxel at (i across, y up, k along from the front)
  const put = (i0, i1, y0, y1, k0, k1, id) => { const z0 = back ? Z + k0 : Z + L - k1, z1 = back ? Z + k1 : Z + L - k0; vb(p, X + i0, z0, X + i1, z1, Y + y0, Y + y1, id); };
  const skin = (i, y, k) => rust && hash(h * 1e6 | 0, i * 31 + y, k) < .18 ? B.rust : paint;
  const wheels = [7 + M.wr * .6 | 0, L - 8 - M.wr * .4 | 0], wy = M.wr;
  const arch = (y, k) => wheels.some(w => (k + .5 - w) ** 2 + (y + .5 - wy) ** 2 < (M.wr + 1.2) ** 2);
  for (let k = 0; k < L; k++) {
    const nose = k < 2 || k >= L - 2, cab = k >= M.a && k < M.b;
    for (let y = M.lo; y < M.belt; y++) for (let i = 0; i < Wd; i++) {          // the lower body: rounded corners, wheel arches
      const edge = i === 0 || i === Wd - 1;
      if (nose && edge) continue;
      if (edge && arch(y, k)) continue;
      if ((i < 4 || i >= Wd - 4) && arch(y, k) && y < wy + M.wr) continue;
      put(i, i + 1, y, y + 1, k, k + 1, skin(i, y, k));
    }
    // the cabin: glass between pillars, raked front and back, a painted roof
    for (let y = M.belt; y < M.roof; y++) {
      const t = y - M.belt, fa = M.a + t * M.rake * .6, fb = M.b - t * (M.bed ? .2 : M.rake * .45);
      if (k + .5 < fa || k + .5 > fb) continue;
      const top = y === M.roof - 1, pillar = k + .5 - fa < 1.4 || fb - (k + .5) < 1.4 || Math.abs(k - (M.a + M.b) / 2) < 1;
      for (let i = 1; i < Wd - 1; i++) {
        const side = i === 1 || i === Wd - 2;
        if (top) put(i, i + 1, y, y + 1, k, k + 1, skin(i, y, k));
        else if (side || k + .5 - fa < 1.4 || fb - (k + .5) < 1.4) put(i, i + 1, y, y + 1, k, k + 1, pillar && side ? skin(i, y, k) : smashed && hash(h * 7e5 | 0, i + y * 40, k) < .5 ? 0 : B["car glass"]);
      }
    }
  }
  for (let i = 2; i < Wd - 2; i++) for (let k = M.a + 3; k < M.b - 2; k++) put(i, i + 1, M.belt, M.belt + 1, k, k + 1, 0);   // a cabin to sit in
  for (const k of [M.a + 4, Math.min(M.b - 5, M.a + 12)]) for (const [i0, i1] of [[3, 8], [10, 15]]) {
    put(i0, i1, M.belt - 2, M.belt + 1, k, k + 4, B.seat); put(i0, i1, M.belt + 1, M.belt + 5, k + 3, k + 4, B.seat);
  }
  if (M.bed) { put(2, Wd - 2, M.lo + 3, M.belt, M.b + 1, L - 2, 0); put(1, Wd - 1, M.lo + 2, M.lo + 3, M.b + 1, L - 2, B.grille); }   // an open bed
  for (const w of wheels) for (const side of [0, Wd - 3]) for (let y = 0; y < 2 * M.wr; y++) for (let k = Math.floor(w - M.wr); k < w + M.wr; k++) {
    const d = (k + .5 - w) ** 2 + (y + .5 - wy) ** 2;
    if (d > M.wr * M.wr) continue;
    put(side, side + 3, y, y + 1, k, k + 1, B.tyre);
    if (d < (M.wr * .5) ** 2) put(side ? Wd - 1 : 0, side ? Wd : 1, y, y + 1, k, k + 1, B.chrome);   // the rim on the outside
  }
  put(0, Wd, M.lo, M.lo + 2, 0, 1, B.grille); put(0, Wd, M.lo, M.lo + 2, L - 1, L, B.grille);         // bumpers
  put(5, 13, M.lo + 2, M.belt - 1, 0, 1, B.grille);                                                   // grille
  for (const [i0, i1] of [[1, 5], [13, 17]]) { put(i0, i1, M.belt - 2, M.belt, 0, 1, B.headlight); put(i0, i1, M.belt - 2, M.belt, L - 1, L, B.taillight); }
  put(6, 12, M.lo + 2, M.lo + 4, L - 1, L, B.plate);
  for (const i of [-1, Wd]) put(i, i + 1, M.belt + 1, M.belt + 2, M.a + 2, M.a + 4, paint);        // mirrors
  if (withLoot) p.loot.push([X + 9, Y + M.roof + 1, Z + (L >> 1)]);                                 // something left on the roof
}
// A switchback stair through every storey, 4.8 × 7 m, risers 20 cm. In voxels; b is the storey's base. Each storey also draws the
// top of the flight below, which pokes up through its slab.
// Three destinations beneath the cloud deck. The space over the arrival
// square is always clear. Keep a path from the drop to the first staircase.
function arrivalBay(p, floor) {
  bx(p,6,6,29,70,FY-1,FY,floor);
  bx(p,6,6,29,70,FY,FY+25,0);
  bx(p,9,9,23,23,FY+25,FY+26,B.skylight);
  lamp(p,16,FY+24,16,SUN,p.biome===11?.42:1.05);
  loot(p,24,FY+2,22);
}
// Stacked filtration galleries. The lower windows retain a two-storey head of water.
function cistern(c,p){
  slab(p,B.tile,26,B["concrete wall"]);
  for(const z of [36,128,220]){
    bx(p,0,z,S,z+3,FY+21,FY+24,B["olive pipe"]);
    for(const x of [24,88,152,216]){
      bx(p,x,z+4,x+10,z+5,FY+24,FY+26,B["cyan light"]);
      lamp(p,x+5,FY+22,z+5,[.42,.85,1],.85);
    }
  }
  if(!c.k)p.late.push(()=>{
    for(const x of [100,196])for(const z of [46,184]){
      vb(p,x,z,x+60,z+90,2,84,B["accent tile"]);
      vb(p,x+2,z+2,x+58,z+88,4,82,B.water);
      vb(p,x+2,z+2,x+58,z+88,82,85,0);
      for(const y of [3,43]){
        for(const a of [6,25,44])vb(p,x+a,z,x+a+14,z+2,y+1,y+19,B.glass);
        for(const a of [12,70])p.lights.push([x+30,y+22,z+a,.24,.78,1,1.3]);
      }
      for(let i=0;i<5;i++)vb(p,x+3,z+3+i*4,x+18,z+7+i*4,70,83-i*2,B.tile);
    }
  });
  return 26;
}
function switchyard(c,p){
  slab(p,B["concrete floor"],26,B.ceiling);
  for(const x of [24,72,120,168,216]){
    bx(p,x,0,x+6,S,FY+22,FY+25,B.duct);
    for(const z of [16,88,160,208]){
      bx(p,x-2,z,x+8,z+24,FY,FY+18,B.duct);
      for(let a=0;a<24;a+=6){
        bx(p,x-3,z+a,x-2,z+a+5,FY+1,FY+17,B.locker);
        bx(p,x-4,z+a+2,x-3,z+a+3,FY+12,FY+13,c.rnd()<.3?B["red light"]:B["green light"]);
      }
      bx(p,x+9,z,x+10,z+24,FY-1,FY,B["parking line"]);
      bx(p,x+14,z,x+16,z+8,FY+25,FY+26,B["sodium lamp"]);
      lamp(p,x+15,FY+23,z+4,SODIUM,.92);
    }
  }
  return 26;
}
function glasshouse(c,p) {
  const r=c.rnd;
  slab(p,B.tile,26,B.skylight);
  for(let x=0;x<S;x+=32) {
    line(p,1,x,0,S,0,2,FY+24,FY+26,B.duct);
    line(p,0,x,0,S,0,2,FY+24,FY+26,B.duct);
    for(let z=0;z<S;z+=32) {
      bx(p,x,z,x+2,z+2,FY,FY+25,B["olive pipe"]);
      lamp(p,x+16,FY+23,z+16,SUN,.51);
      if (r()<.23) continue;
      bx(p,x+6,z+6,x+25,z+24,FY,FY+4,B.planter);
      bx(p,x+7,z+7,x+24,z+23,FY+4,FY+5,B.moss);
      for(let i=0;i<4;i++) {
        const a=x+8+fl(r()*14), b=z+8+fl(r()*13), h=9+fl(r()*13);
        bx(p,a,b,a+1,b+1,FY+5,FY+h,B.bark);
        bx(p,a-3,b-3,a+4,b+4,FY+h-4,FY+h,B.leaves);
        bx(p,a-1,b-1,a+2,b+2,FY+h,FY+h+2,B.fern);
      }
      if (r()<.12) loot(p,x+27,FY+2,z+16);
    }
  }
  arrivalBay(p,B.tile); return 26;
}
function stacks(c,p) {
  const r=c.rnd;
  slab(p,B["hotel carpet"],26,B["hotel ceiling"]);
  for(let x=12;x<249;x+=20) for(let z=10;z<240;z+=48) {
    if (r()<.15) continue;
    bx(p,x,z,x+5,z+34,FY,FY+21,B.walnut);
    for(let h=0;h<20;h+=4) {
      bx(p,x-1,z,x+6,z+34,FY+h,FY+h+1,B.walnut);
      for(let a=z+1;a<z+32;a+=4) {
        const id=[B.damask,B.brass,B.fabric,B["blue carpet"],B.crate][fl(r()*5)];
        bx(p,x-1,a,x+6,a+3,FY+h+1,FY+h+4,id);
      }
    }
    if(r()<.17) loot(p,x+8,FY+2,z+17);
    if(r()<.6) {
      bx(p,x+10,z+12,x+12,z+21,FY+24,FY+25,B["strip light"]);
      lamp(p,x+11,FY+23,z+16,SODIUM,.85);
    }
  }
  arrivalBay(p,B["hotel carpet"]); return 26;
}
function platform(c,p) {
  slab(p,B.terrazzo,27,B["concrete wall"]);
  for (const x of [82,146]) {
    bx(p,x,0,x+28,S,FY-2,FY,0);
    bx(p,x,0,x+28,S,FY-2,FY-1,B.water);
    for(const a of [x+7,x+20]) bx(p,a,0,a+1,S,FY-2,FY,B.chrome);
    for(const a of [x-3,x+28]) bx(p,a,0,a+3,S,FY-1,FY,B.hazard);
    for(const z of [56,184]) bx(p,x,z,x+28,z+16,FY-1,FY,B["concrete floor"]);
  }
  for(const x of [42,126,210]) for(let z=14;z<250;z+=32) {
    bx(p,x,z,x+5,z+5,FY,FY+27,B.tile);
    bx(p,x,z,x+5,z+5,FY+12,FY+15,B["accent tile"]);
    bx(p,x-9,z,x-7,z+17,FY+24,FY+25,B["strip light"]);
    lamp(p,x-8,FY+23,z+8,[.65,.87,1],1.6);
    if(c.rnd()<.55) {
      bx(p,x,z+9,x+5,z+25,FY,FY+4,B["school desk"]);
      bx(p,x,z+9,x+1,z+25,FY+4,FY+8,B.locker);
      if(c.rnd()<.4) loot(p,x+3,FY+5,z+14);
    }
  }
  arrivalBay(p,B.terrazzo); return 27;
}
function stairCore(p, b, x0, z0) {
  const flights = base => {
    for (let i = 0; i < 10; i++) {
      const tA = base + F0 + 2 * (i + 1), tB = base + F0 + 20 + 2 * (i + 1);
      vb(p, x0 + 2, z0 + 16 + 3 * i, x0 + 23, z0 + 19 + 3 * i, tA - 2, tA, B.stair);
      vb(p, x0 + 25, z0 + 43 - 3 * i, x0 + 46, z0 + 46 - 3 * i, tB - 2, tB, B.stair);
    }
    vb(p, x0 + 2, z0 + 46, x0 + 46, z0 + 68, base + F0 + 18, base + F0 + 20, B.concrete);   // half landing
  };
  vb(p, x0, z0, x0 + 48, z0 + 70, b, b + SH, B["stair paint"]);
  vb(p, x0 + 2, z0 + 2, x0 + 46, z0 + 68, b, b + SH, 0);
  vb(p, x0 + 2, z0 + 2, x0 + 46, z0 + 16, b, b + F0, B.concrete);
  vb(p, x0 + 23, z0 + 16, x0 + 25, z0 + 46, b, b + SH, B["stair paint"]);
  flights(b); flights(b - SH);
  if (p.biome !== LOBBY) vb(p, x0 + 4, 80, x0 + 22, z0 + 2, b + F0 - 2, b + F0, B.concrete);
  vb(p, x0 + 4, 80, x0 + 22, z0 + 2, b + F0, b + F0 + 21, 0);         // the door, and a way to it from the 8 m line
  vb(p, x0 + 10, z0 + 2, x0 + 16, z0 + 3, b + F0 + 22, b + F0 + 24, B["exit sign"]);
  // Continuous switchback. A painted band marks the half landing.
  vb(p,x0+2,z0+67,x0+46,z0+68,b+23,b+24,B.duct);
  for(const dx of [2,45])vb(p,x0+dx,z0+46,x0+dx+1,z0+68,b+23,b+24,B.duct);
  p.lights.push([x0+24,b+36,z0+66,...WARM,.8]);
  // A caged fluorescent fixture lights the landing and both flights.
  vb(p,x0+2,z0+51,x0+3,z0+62,b+37,b+40,B.duct);
  vb(p,x0+3,z0+52,x0+4,z0+61,b+38,b+39,B.troffer);
  for (const dz of [52,60]) vb(p,x0+3,z0+dz,x0+4,z0+dz+1,b+37,b+40,B.hanger);
  p.lights.push([x0+5,b+38,z0+56,...WARM,.63]);
}
// Where biomes meet (and between offices, always), a wall with doors at 8 m and 24 m. Level 1 lights its doors with exit signs.
function borders(c, p, h) {
  const wallId = [B.wallpaper, B["concrete wall"], B.brick, B.tile, B.damask, B["office wall"], B["vine wallpaper"], B["stair paint"], B["office wall"], B["office wall"], B["concrete wall"], B["concrete wall"], B.walnut, B.tile,B.tile,B["concrete wall"]][c.b];
  for (let d = 0; d < 4; d++) {
    if (c.nb[d] === c.b && c.b !== OFFICE) continue;
    const ax = d % 2 === 0 ? 1 : 0, at = d === 0 || d === 1 ? S - 1 : 0;
    let t = 0;
    for (const dc of DOORS) { line(p, ax, at, t, dc - 6, 0, 1, FY - 2, FY + 30, wallId); line(p, ax, at, dc - 6, dc + 6, 0, 1, FY + 18, FY + 30, wallId); t = dc + 6; }
    line(p, ax, at, t, S, 0, 1, FY - 2, FY + 30, wallId);
    for (const dc of DOORS) {
      const inward = at ? [-8, 1] : [0, 9];
      line(p, ax, at, dc - 6, dc + 6, inward[0], inward[1], FY - 2, FY, B.concrete);          // a dry threshold, even over pool water
      line(p, ax, at, dc - 6, dc + 6, inward[0], inward[1], FY, FY + 17, 0);                  // and nothing in the way
      if (c.b === 1) { const w = at ? [-1, 0] : [1, 2]; line(p, ax, at, dc - 2, dc + 2, w[0], w[1], FY + 19, FY + 21, B["exit sign"]); }
    }
  }
}
// Keep the two lobby exits on each edge connected. Stagger the middle
// of each path so a chase can turn a corner instead of exposing a 32 m runway.
// Independent hashes preserve furniture, loot and all later storeys on old seeds.
function lobbyRoutes(p, k) {
  const y = k * SH + F0;
  for (const axis of [0, 1]) for (const at of [80, 240]) {
    const offset = (axis === 1 && at === 80) ? 18 : hash(p.seed + k * 7 + axis, p.sx * 3 + at, p.sz) < .5 ? -18 : 18;
    const lane = at + offset;
    const clear = (a, b, c, d) => axis
      ? vb(p, b, a, d, c, y, y + 20, 0)
      : vb(p, a, b, c, d, y, y + 20, 0);
    clear(0, at-6, 118, at+6);
    clear(202, at-6, SU, at+6);
    clear(106, lane-6, 214, lane+6);
    for (const bend of [106,202]) clear(bend, Math.min(lane,at)-6, bend+12, Math.max(lane,at)+6);
  }
  // A short way from the entry point to the west exit and stair landing.
  vb(p, 14, 14, 26, 85, y, y+20, 0);
  vb(p, 14, 14, 83, 26, y, y+20, 0);
}
// The fourth storey is a continuous roof slab. Each shaft continues from
// the floor below, including the two treads that cross the chunk boundary.
function roofPlan(p){
  const r=p.r;
  vb(p,0,0,SU,SU,0,F0,B["concrete floor"]);
  if(sectorBiome(p.seed,p.sx,0,p.sz)===7)p.cores.push([130,120]);
  for(const [x,z] of p.cores){
    const box=(a,b,c,d,h,k,id)=>vb(p,x+a,z+b,x+c,z+d,h,k,id);
    box(0,0,48,70,3,32,B["concrete wall"]);
    box(2,2,46,68,3,32,0);
    box(2,16,46,68,0,3,0);
    box(25,16,46,19,1,3,B.stair);
    box(25,19,46,22,0,1,B.stair);
    box(23,16,25,46,0,14,B["stair paint"]);
    box(10,0,38,2,3,27,0);
    box(2,16,25,17,3,14,B.duct);
    box(-1,-1,49,71,32,34,B.duct);
    box(7,-5,41,0,27,28,B.duct);
    box(15,-1,33,0,25,26,B.troffer);

    box(19,68,33,70,5,21,B.glass);
    p.lights.push([x+24,24,z+4,...WARM,1.4]);
    p.lights.push([x+35,23,z+30,...SUN,1.25]);
  }
  // Offset mechanical equipment and service sheds leave open routes in
  // every direction. All of this is normal terrain for tools and physics.
  for(const [a,b] of [[97,42],[210,36],[97,228],[227,226]]){
    const x=a+fl(r()*22),z=b+fl(r()*24);
    if(r()<.36){
      const h=33+fl(r()*42);
      vb(p,x,z,x+49,z+38,3,h,B["concrete wall"]);
      vb(p,x+2,z+2,x+47,z+36,3,30,0);
      vb(p,x+7,z,x+20,z+3,3,25,0);
      vb(p,x-1,z-1,x+50,z+39,h,h+2,B.duct);
      vb(p,x+26,z+4,x+28,z+6,h+2,h+28,B.hanger);
      vb(p,x+25,z+3,x+29,z+7,h+28,h+30,B["red light"]);
      vb(p,x+4,z+16,x+8,z+30,3,11,B.shelf);
      vb(p,x+26,z+36,x+44,z+38,12,23,B.glass);
      vb(p,x+34,z+36,x+35,z+38,12,23,B.duct);
      vb(p,x+2,z+38,x+47,z+39,23,24,B.duct);
      vb(p,x,z+9,x+1,z+29,13,20,B.vent);
      vb(p,x+6,z-1,x+21,z,25,26,B["strip light"]);
      p.loot.push([x+28,5,z+22]);
    }else{
      for(let i=0;i<2;i++){
        const u=x+i*29;
        vb(p,u,z,u+22,z+18,3,15,B.duct);
        vb(p,u+1,z,u+21,z+1,5,14,B.vent);
        vb(p,u-1,z-1,u+23,z+19,15,16,B.trim);
        vb(p,u+3,z+3,u+19,z+15,16,17,B.grille);
        vb(p,u+4,z+18,u+6,z+27,3,9,B.pipe);
      }
    }
  }
}
const PLANS = new Map();
function sectorPlan(seed, sx, g, sz) {
  const key = seed + "|" + sx + "," + g + "," + sz;
  let p = PLANS.get(key);
  if (p) return p;
  const b = sectorBiome(seed, sx, g, sz), rnd = rng(hash(seed + 90 + g, sx, sz) * 4294967296 | 0);
  const c = {seed, sx, g, sz, b, rnd, grnd: rng(hash(seed + 91 + g, sx, sz) * 4294967296 | 0), nb: [0, 1, 2, 3].map(d => sectorBiome(seed, ...((n => [n[0], g, n[1]])(sectorNeighbor(seed, sx, g, sz, d)))))};
  p = {boxes: [], lights: [], late: [], cores: [[20, 120]], biome: b, r: rnd, seed, sx, sz, loot: []};
  if(g>0&&fixedLevel(seed)<0){
    p.lo=p.y0=0;p.hi=GS*SH;
    if(g===1)roofPlan(p);
  }else{
    for (let k = 0; k < GS; k++) {
      c.k = k; p.y0 = p.lo = k * SH; p.hi = p.lo + SH;
      borders(c, p, BIOMES[b].plan(c, p));
    }
    p.y0 = p.lo = 0; p.hi = GS * SH;
    for (const f of p.late) f();
    for (let k = 0; k < GS; k++) {
      if (b === LOBBY) lobbyRoutes(p,k);
      // Keep both sides of a threshold clear, even between identical biomes.
      // Late features and furniture used to seal one side of an otherwise open door.
      const y = k * SH + F0;
      for (const t of [80,240]) for (const a of [0,SU-12]) {
        for (const [x,z] of [[a,t-6],[t-6,a]]) {
          if (b !== LOBBY) vb(p,x,z,x+12,z+12,y-2,y,B.concrete);
          vb(p,x,z,x+12,z+12,y,y+20,0);
        }
      }
    }
    // Stair shafts replace all storeys, including any fixtures and loose loot.
    const outsideShaft = ([x,,z]) => !p.cores.some(([a,b]) => x>=a && x<a+48 && z>=b && z<b+70);
    p.lights = p.lights.filter(outsideShaft);
    p.loot = p.loot.filter(outsideShaft);
    for (let k = 0; k < GS; k++) for (const [x, z] of p.cores) stairCore(p, k * SH, x, z);
    if(seed<0){
      // Supply stops beside existing cross-sector passages.
      for(let floor=0;floor<GS;floor++){
        for(const [x,z] of [[6,80],[80,6]])p.loot.push([x,floor*SH+F0+2,z]);
      }
      if(!sx&&!g&&!sz)p.loot.push([20,F0+2,36]);
    }
    if(fixedLevel(seed)>=0 && !sx && !sz && !g)missionPlan(p);
  }
  p.byCell = Array.from({length: CH * CH * GS}, () => []);                 // index boxes by the cells they touch
  for (const q of p.boxes) for (let k = fl(q[4] / SH); k <= fl((q[5] - 1) / SH); k++)
    for (let j = fl(q[1] / CW); j <= fl((q[3] - 1) / CW); j++) for (let i = fl(q[0] / CW); i <= fl((q[2] - 1) / CW); i++) p.byCell[i + j * CH + k * CH * CH].push(q);
  PLANS.set(key, p);
  if (PLANS.size > 200) PLANS.delete(PLANS.keys().next().value);
  return p;
}

// ---- cells: one storey of one 4 m room ----
const CACHE = new Map(), EMPTY_COLUMN = Object.freeze([]);
function cell(W, x, s, z) {
  const key = W.seed + "|" + x + "," + s + "," + z;
  let c = CACHE.get(key);
  if (c) return c;
  c = build(W.seed, x, s, z);
  for (const e of W.vox[x + "," + s + "," + z] || []) applyEdit(c, e);
  CACHE.set(key, c);
  if (CACHE.size > 3000) CACHE.delete(CACHE.keys().next().value);
  return c;
}
function build(seed, x, s, z) {                                 // the cell as it was made, before anyone broke anything
  const W = {seed}, sx = fl(x / CH), g = fl(s / GS), sz = fl(z / CH), p = sectorPlan(W.seed, sx, g, sz);
  const ci = x - sx * CH, cj = z - sz * CH, k = s - g * GS, ox = ci * CW, oz = cj * CW, oy = k * SH;
  // Columns are immutable. Most boxes transform the same handful of
  // input columns many times, so reuse each result as the box is painted.
  const cols = new Array(CW * CW).fill(EMPTY_COLUMN);
  for (const q of p.byCell[ci + cj * CH + k * CH * CH]) {
    const x0 = Math.max(q[0] - ox, 0), x1 = Math.min(q[2] - ox, CW), z0 = Math.max(q[1] - oz, 0), z1 = Math.min(q[3] - oz, CW), y0 = Math.max(q[4] - oy, 0), y1 = Math.min(q[5] - oy, SH);
    let prev, next;
    for (let zz = z0; zz < z1; zz++) for (let i = zz * CW + x0; i < zz * CW + x1; i++) {
      if (cols[i] !== prev) { prev = cols[i]; next = setRun(prev,y0,y1,q[6]); }
      cols[i] = next;
    }
  }
  const lights = p.lights.filter(l => l[0] >= ox && l[0] < ox + CW && l[2] >= oz && l[2] < oz + CW && l[1] >= oy && l[1] < oy + SH).map(l => [l[0] - ox, l[1] - oy, l[2] - oz, l[3], l[4], l[5], l[6]]);
  const loots = p.loot.filter(l => l[0] >= ox && l[0] < ox + CW && l[2] >= oz && l[2] < oz + CW && l[1] >= oy && l[1] < oy + SH).map(l => [l[0] - ox, l[1] - oy, l[2] - oz]);
  return {x, s, z, plan:p.byCell[ci+cj*CH+k*CH*CH],ox,oy,oz,cols, lights, loot: loots, biome: p.biome};
}
// The design grid (125 mm) is exact on a 25 mm lattice. Keep the old
// 100 mm columns as a broad phase for lighting, collapse and saved edits.
// Split horizontal spans only at box boundaries. Each span shares one
// immutable vertical run list, regardless of its width or depth.
const VOXEL = U/4;
function fineSpace(c){
  if(c.space)return c.space;
  const xs=new Set([0,CW]),zs=new Set([0,CW]),boxes=[];
  function add(q,x,z,y,id=q[6]){
    const a=Math.max(0,q[0]-x),b=Math.max(0,q[1]-z);
    const r=Math.min(CW,q[2]-x),t=Math.min(CW,q[3]-z);
    const h=Math.max(0,q[4]-y),k=Math.min(SH,q[5]-y);
    if(a>=r||b>=t||h>=k)return;
    xs.add(a);xs.add(r);zs.add(b);zs.add(t);
    boxes.push([a,b,r,t,h,k,id]);
  }
  for(const q of c.plan)add(q.fine||q,c.ox,c.oz,c.oy,q[6]);
  for(const q of c.changes||[])add(q,0,0,0);
  function axis(cuts){
    const edges=[...cuts].sort((a,b)=>a-b),index=new Uint8Array(CW*4+1);
    for(let i=0;i<edges.length;i++)index.fill(i,edges[i]*4,edges[i+1]*4||index.length);
    return {edges,index};
  }
  const x=axis(xs),z=axis(zs),width=xs.size-1;
  const runs=new Array(width*(zs.size-1)).fill(EMPTY_COLUMN);
  for(const [a,b,r,t,h,k,id] of boxes){
    let prev,next;
    for(let j=z.index[b*4];j<z.index[t*4];j++)
      for(let i=j*width+x.index[a*4];i<j*width+x.index[r*4];i++){
        if(prev!==runs[i]){prev=runs[i];next=setRun(prev,h,k,id);}
        runs[i]=next;
      }
  }
  return c.space={x,z,width,runs};
}
// Thin trim can extend past the coarse column used by the broad phase.
function damageMaterial(c,x,y,z){
  const f=fineSpace(c);
  for(let i=f.x.index[x*4];i<=f.x.index[x*4+3];i++)
    for(let j=f.z.index[z*4];j<=f.z.index[z*4+3];j++){
      const col=f.runs[i+j*f.width];
      for(let k=0;k<col.length;k+=3)
        if(col[k]<y+1&&col[k+1]>y&&BLOCKS[col[k+2]].solid)return col[k+2];
    }
  return 0;
}
function fineColumn(f,x,z){
  return f.runs[f.x.index[fl(x*4)]+f.width*f.z.index[fl(z*4)]];
}
const cellIfBuilt = (W, x, s, z) => CACHE.get(W.seed + "|" + x + "," + s + "," + z);
// The optional detail field holds [material, low32, high32] on chipped
// edges. Old saves encode eight bits and a material in a single number.
function chipMask(id,x,y,z,r){
  if(x*x+y*y+z*z < Math.max(0,r-.65)**2)return 0;
  const bits=[id,0,0];
  for(let i=0;i<64;i++){
    const a=x+(i&3)*.25-.375,b=y+((i>>2)&3)*.25-.375,c=z+(i>>4)*.25-.375;
    if(a*a+b*b+c*c>r*r)bits[1+(i>>5)]|=1<<(i&31);
  }
  return bits[1]||bits[2]?bits:0;
}
function applyEdit(c, [x0, z0, x1, z1, y0, y1, id, detail]) {
  // On an established flood grid most writes land on existing cuts.
  // Patch those runs in place instead of replaying the full edit log.
  const f=c.space;
  if(f){
    const a=f.x.index[x0*4],b=f.z.index[z0*4];
    const r=x1===CW?f.width:f.x.index[x1*4];
    const t=z1===CW?f.z.edges.length-1:f.z.index[z1*4];
    if(f.x.edges[a]!==x0||f.z.edges[b]!==z0||f.x.edges[r]!==x1||f.z.edges[t]!==z1)c.space=null;
    else for(let j=b;j<t;j++)for(let i=a;i<r;i++){
      const n=i+j*f.width;
      f.runs[n]=setRun(f.runs[n],y0,y1,id);
    }
  }
  (c.changes ||= []).push([x0,z0,x1,z1,y0,y1,id]);
  if(c.edges) for(let z=z0;z<z1;z++) for(let x=x0;x<x1;x++) for(let y=y0;y<y1;y++)
    c.edges.delete((x+CW*z)*SH+y);
  if(detail) (c.edges ||= new Map()).set((x0+CW*z0)*SH+y0,detail);
  for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) c.cols[x + z * CW] = setRun(c.cols[x + z * CW], y0, y1, id);
  c.lights = c.lights.filter(l => !(l[0] >= x0 - .5 && l[0] < x1 + .5 && l[2] >= z0 - .5 && l[2] < z1 + .5 && l[1] >= y0 - .5 && l[1] < y1 + .5));
  const e = id && BLOCKS[id].emit;
  if (e) c.lights.push([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, e[0], e[1], e[2], e[3] * Math.cbrt((x1 - x0) * (z1 - z0) * (y1 - y0) / 64)]);
}
function edit(W, x, s, z, box) { applyEdit(cell(W, x, s, z), box); (W.vox[x + "," + s + "," + z] ||= []).push(box); }
// A cell's edits are a log, and every shot adds to it. Once it's long, rewrite it as the end state of each column that
// changed, preserving the boundaries of untouched surfaces. Same result, and it stops growing with play. Returns the new list, or null if no shorter.
function compact(W, x, s, z) {
  const k = x + "," + s + "," + z, list = W.vox[k];
  if (!list) return null;
  const now=cell(W,x,s,z),out=[];
  // Preserve untouched fractional boundaries. Only coalesce ranges that
  // were explicitly edited, never repaint the whole coarse column.
  const touched=new Map();
  for(const [a,b,r,t,h,k,id] of list)
    for(let j=b;j<t;j++)for(let i=a;i<r;i++){
      const key=i+j*CW;
      touched.set(key,setRun(touched.get(key)||EMPTY_COLUMN,h,k,id||-1));
    }
  const original=build(W.seed,x,s,z),fine=fineSpace(original);
  function empty(col,h,k){
    for(let j=0;j<col.length;j+=3)if(col[j]<k&&col[j+1]>h)return false;
    return true;
  }
  function clearAlready(key,a,b,h,k){
    if(!empty(original.cols[key],h,k))return false;
    for(let v=b;v<b+1;v+=.25)for(let u=a;u<a+1;u+=.25)
      if(!empty(fineColumn(fine,u,v),h,k))return false;
    return true;
  }
  for(const [key,col] of touched){
    const a=key%CW,b=fl(key/CW);
    for(let j=0;j<col.length;j+=3){
      const id=Math.max(0,col[j+2]),prev=out[out.length-1];
      if(!id&&clearAlready(key,a,b,col[j],col[j+1]))continue;
      if(!id&&prev&&prev[0]===a&&prev[1]===b&&!prev[6]&&prev[5]===col[j])prev[5]=col[j+1];
      else out.push([a,b,a+1,b+1,col[j],col[j+1],id]);
    }
  }
  if(now.edges) for(const [index,detail] of now.edges) {
    const i=Math.floor(index/SH), x=i%CW, z=Math.floor(i/CW), y=index%SH;
    out.push([x,z,x+1,z+1,y,y+1,0,detail]);
  }
  if (out.length >= list.length) return null;
  now.changes=out.slice();
  W.vox[k] = out;
  return out;
}

// Lay cells into view slots around the player's cell, nearest first. Slot (ox,oy,oz) covers [ox*C, ox*C+C) metres, and so on.
// r: how far out; rv: how many storeys up and down; r2: storeys beyond the first above and below only reach this far out.
function layout(W, x, s, z, r = R, rv = RV, r2 = r, prior = null) {
  const first = {x, s, z, ox: 0, oy: 0, oz: 0}, slots = new Map([["0,0,0", first]]), q = [first];
  for (let i = 0; i < q.length; i++) {
    const t = q[i];
    for (let d = 0; d < 6; d++) {
      const ox = t.ox + D6[d][0], oy = t.oy + D6[d][1], oz = t.oz + D6[d][2], k = ox + "," + oy + "," + oz;
      if (Math.abs(ox) > r || Math.abs(oz) > r || Math.abs(oy) > rv || (Math.abs(oy) > 1 && Math.max(Math.abs(ox), Math.abs(oz)) > r2) || slots.has(k)) continue;
      const [nx, ns, nz] = prior?.get(k) || link(W.seed, t.x, t.s, t.z, d), n = {x: nx, s: ns, z: nz, ox, oy, oz};
      slots.set(k, n); q.push(n);
    }
  }
  return slots;
}

// ---- breaking: which voxels hang free once something is knocked out? ----
// Flood-fills solid voxels from each seed (view voxel coords; get returns a block id, 0 for air, -1 for unknown). A piece that
// reaches a floor slab, unknown space, or more than `limit` voxels is held up. Weak things (hard 0: ceiling tiles, glass,
// fixtures, plants) hang from what they touch but hold nothing up: support never passes from a strong voxel into a weak one,
// so a wall cut at its foot doesn't dangle from the drop ceiling. Returns the free pieces as arrays of [x, y, z].
const anchored = (id, y) => id < 0 || (BLOCKS[id].hard >= 3 && ((y % SH) + SH) % SH < F0);
const weak = id => id > 0 && BLOCKS[id].hard === 0;
const vkey = (x, y, z) => ((x + 4096) * 8192 + (y + 4096)) * 8192 + (z + 4096);
function loose(get, seeds, limit = 40000) {
  const seen = new Set(), out = [];
  for (const s0 of seeds) {
    const k0 = vkey(...s0), id0 = get(...s0);
    if (seen.has(k0) || !id0 || !BLOCKS[Math.max(id0, 0)]?.solid) continue;
    const piece = [s0], ids = [id0], mine = new Set([k0]);
    let held = anchored(id0, s0[1]);
    for (let i = 0; i < piece.length && !held; i++) {
      const [x, y, z] = piece[i], strong = !weak(ids[i]);
      for (const [dx, dy, dz] of D6) {
        const nx = x + dx, ny = y + dy, nz = z + dz, k = vkey(nx, ny, nz);
        if (mine.has(k)) continue;
        const id = get(nx, ny, nz);
        if (!id || (id > 0 && !BLOCKS[id].solid) || (strong && weak(id))) continue;
        if (seen.has(k) || anchored(id, ny) || piece.length >= limit) { held = true; break; }
        mine.add(k); piece.push([nx, ny, nz]); ids.push(id);
      }
    }
    for (const k of mine) seen.add(k);
    if (!held) out.push(piece);
  }
  return out;
}

// Visit each distinct solid span in the footprint once, regardless of how
// many 25 mm voxels it covers. Distances here use the save format's units.
function visitFine(resolve,x0,x1,z0,z1,y0,y1,fn){
  for(let s=fl(y0/SH);s<=fl((y1-1e-6)/SH);s++)
    for(let j=fl(z0/CW);j<=fl((z1-1e-6)/CW);j++)
      for(let i=fl(x0/CW);i<=fl((x1-1e-6)/CW);i++){
        const c=resolve(i,s,j),o=s*SH;
        if(!c){fn(o,o+SH,B.concrete);continue;}
        const f=fineSpace(c);
        const a=f.x.index[Math.max(0,fl((x0-i*CW)*4))];
        const b=f.z.index[Math.max(0,fl((z0-j*CW)*4))];
        for(let v=b;v<f.z.edges.length-1&&f.z.edges[v]+j*CW<z1-1e-6;v++)
          for(let u=a;u<f.width&&f.x.edges[u]+i*CW<x1-1e-6;u++){
            const col=f.runs[u+v*f.width];
            for(let k=0;k<col.length;k+=3)
              if(col[k]+o<y1-1e-6&&col[k+1]+o>y0+1e-6&&BLOCKS[col[k+2]].solid)
                fn(col[k]+o,col[k+1]+o,col[k+2]);
          }
      }
}
function traceFine(resolve,o,d,max){
  let cx,cy,cz,f;
  const hit=raycast((x,y,z)=>{
    const i=fl(x/(CW*4)),j=fl(y/(SH*4)),k=fl(z/(CW*4));
    if(i!==cx||j!==cy||k!==cz){
      const c=resolve(i,j,k);
      if(!c)return -1;
      f=fineSpace(c);cx=i;cy=j;cz=k;
    }
    const id=idAt(fineColumn(f,x/4-i*CW,z/4-k*CW),y/4-j*SH);
    return id===B.water?0:id;
  },o.map(v=>v*4),d,max*4);
  if(!hit)return null;
  const coarse=v=>fl(v/4);
  hit.normal=hit.prev&&hit.prev.map((v,i)=>v-hit.hit[i]);
  hit.center=hit.hit.map(v=>(v+.5)/4);
  hit.hit=hit.hit.map(coarse);
  if(hit.prev)hit.prev=hit.prev.map(coarse);
  hit.t/=4;
  return hit;
}

// ---- physics, in view-space units: colAt(vx, storey, vz) -> runs of that storey ----
const HW = .2, PH = 1.7, STEP = .3;
// Solid runs in the player's footprint that overlap heights [y, y+PH) (metres); calls fn(bottom, top) in voxels.
function each(colAt, x, y, z, fn) {
  const y0 = y / U, y1 = (y + PH) / U;
  if(colAt.visit)return colAt.visit((x-HW)/U,(x+HW)/U,(z-HW)/U,(z+HW)/U,y0,y1,fn);
  for (let vz = fl((z - HW) / U); vz <= fl((z + HW - 1e-6) / U); vz++) for (let vx = fl((x - HW) / U); vx <= fl((x + HW - 1e-6) / U); vx++)
    for (let s = fl(y0 / SH); s <= fl((y1 - 1e-6) / SH); s++) {
      const col = colAt(vx, s, vz), o = s * SH;
      for (let i = 0; i < col.length; i += 3) if (col[i] + o < y1 - 1e-6 && col[i + 1] + o > y0 + 1e-6 && BLOCKS[col[i + 2]].solid) fn(col[i] + o, col[i + 1] + o, col[i+2]);
    }
}
const blocked = (colAt, x, y, z) => { let b = false; each(colAt, x, y, z, () => b = true); return b; };
function move(colAt, p, v, dt, onGround, contact) {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(v[0]), Math.abs(v[1]), Math.abs(v[2])) * dt / (U * .8))), h = dt / n;
  let ground = false;
  for (let s = 0; s < n; s++) {
    p[1] += v[1] * h;
    let top = -Infinity, bottom = Infinity;
    each(colAt, p[0], p[1], p[2], (a, b, id) => { if(contact) contact(id,1); top = Math.max(top, b); bottom = Math.min(bottom, a); });
    if (top > -Infinity) {
      if (v[1] > 0) p[1] = bottom * U - PH - 1e-4; else { p[1] = top * U; ground = true; }
      v[1] = 0;
    }
    for (const a of [0, 2]) {
      const old = p[a]; p[a] += v[a] * h;
      let t = -Infinity; each(colAt, p[0], p[1], p[2], (_, b, id) => { if(contact) contact(id,a); t = Math.max(t, b); });
      if (t === -Infinity) continue;
      if ((onGround || ground) && t * U - p[1] <= STEP + 1e-6 && !blocked(colAt, p[0], t * U, p[2])) p[1] = t * U;
      else p[a] = old;
    }
  }
  // Follow a single descending tread instead of launching off each edge.
  // Jumping and real drops remain ballistic.
  if (ground && onGround && v[1] === 0 && (v[0] || v[2])) {
    let floor = -Infinity;
    each(colAt,p[0],p[1]-STEP-.0001,p[2],(_,b) => { floor = Math.max(floor,b*U); });
    if (floor <= p[1]+1e-6 && floor >= p[1]-STEP-1e-6) p[1] = floor;
    else ground = false;
  }
  return ground;
}

// Exact critically damped response to a height change. Offsets are relative
// to the feet so changing the local origin at a storey boundary is seamless.
function smoothStepEye(state, rise, dt) {
  const omega = 22;
  const offset = Math.max(-.38, Math.min(.32, state.offset - rise));
  const b = state.speed + omega * offset, decay = Math.exp(-omega * dt);
  state.offset = (offset + b * dt) * decay;
  state.speed = (state.speed - omega * b * dt) * decay;
  return state.offset;
}
function raycast(get, o, d, max) {
  let x = fl(o[0]), y = fl(o[1]), z = fl(o[2]), prev = null;
  const s = d.map(Math.sign), cv = [x, y, z], tD = d.map(v => Math.abs(1 / v));
  const tM = d.map((v, a) => v > 0 ? (cv[a] + 1 - o[a]) / v : v < 0 ? (cv[a] - o[a]) / v : Infinity);
  for (let t = 0; t <= max;) {
    if (get(x, y, z)) return {hit: [x, y, z], prev, t};
    prev = [x, y, z];
    const a = tM[0] < tM[1] ? (tM[0] < tM[2] ? 0 : 2) : (tM[1] < tM[2] ? 1 : 2);
    t = tM[a]; tM[a] += tD[a];
    if (a === 0) x += s[0]; else if (a === 1) y += s[1]; else z += s[2];
  }
  return null;
}

// ---- hunting: entities path to the player over a grid of free/blocked squares ----
// Breadth-first distance from square `start` over free squares (n×n, 4-connected); -1 where unreachable.
function flow(free, n, start) {
  const d = new Int16Array(n * n).fill(-1), q = new Int32Array(n * n);
  if (!free[start]) return d;
  let h = 0, t = 0; d[start] = 0; q[t++] = start;
  while (h < t) {
    const i = q[h++], x = i % n, z = (i / n) | 0;
    for (const [a, b] of DIRS) { const xx = x + a, zz = z + b, j = xx + zz * n; if (xx >= 0 && xx < n && zz >= 0 && zz < n && free[j] && d[j] < 0) { d[j] = d[i] + 1; q[t++] = j; } }
  }
  return d;
}
// Distance along ray o + t·d to where it enters box [lo, hi], or -1.
function rayBox(o, d, lo, hi) {
  let t0 = 0, t1 = Infinity;
  for (let a = 0; a < 3; a++) {
    if (Math.abs(d[a]) < 1e-9) { if (o[a] < lo[a] || o[a] > hi[a]) return -1; continue; }
    let u = (lo[a] - o[a]) / d[a], v = (hi[a] - o[a]) / d[a];
    if (u > v) [u, v] = [v, u];
    t0 = Math.max(t0, u); t1 = Math.min(t1, v);
    if (t0 > t1) return -1;
  }
  return t0;
}

if (typeof module !== "undefined") module.exports = {damageMaterial,visitFine,traceFine,fineSpace,fineColumn,VOXEL,chipMask,levelSeed,fixedLevel,itinerary,U, CW, C, CH, SU, SH, GS, F0, FY, R, RV, M, DIRS, D6, BLOCKS, B, flow, rayBox, BIOMES, hash, sectorBiome, biome, link, sectorNeighbor, setRun, idAt, sectorPlan, cell, edit, compact, layout, loose, blocked, move, smoothStepEye, raycast, HW, PH, STEP};
