'use strict';
// Every table in the game. Adding a part, enemy, place or feat is usually just adding a row here.

// Rotation: 0 right, 1 down, 2 left, 3 up (y grows downward). Active parts act toward their facing.
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
// Big parts (size 2 or 3) sit at their top-left cell; the other cells of their square hold 'mount' parts that belong to them.
const foot = (x, y, s = 1) => { const r = []; for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) r.push([x + i, y + j]); return r; };
const modK = n => n ? 2 - 2 * .5 ** n : 0; // stacked modifiers: 1, 1.5, 1.75 ...
const MAX_PARTS = 1000, GRID = 30; // cells from the cockpit in each direction

// m mass (a cell of water weighs 1, so lighter than 1 floats), hp, cost, use = energy per second while running
const PARTS = {
  core:    { n: 'Cockpit', cat: 'Build', m: 1, hp: 160, cost: 0, d: 'That is you. Lose it and you start over from the last camp.' },
  wood:    { n: 'Wood', cat: 'Build', m: .4, hp: 40, cost: 2, d: 'Light and cheap. Floats.' },
  wedge:   { n: 'Wood slope', cat: 'Build', m: .25, hp: 30, cost: 2, d: 'A half block for noses, roofs and ramps.' },
  glass:   { n: 'Glass', cat: 'Build', m: .4, hp: 30, cost: 3, d: 'Fragile, but pretty.' },
  steel:   { n: 'Steel', cat: 'Build', m: 1, hp: 130, cost: 8, d: 'Tough and heavy.' },
  titan:   { n: 'Starmetal', cat: 'Build', m: .5, hp: 260, cost: 30, d: 'Light and nearly unbreakable.' },
  eye:     { n: 'Googly eye', cat: 'Build', m: .1, hp: 20, cost: 1, d: 'Does nothing. Essential.' },
  flag:    { n: 'Flag', cat: 'Build', m: .1, hp: 15, cost: 1, d: 'Claims whatever you land on.' },
  lamp:    { n: 'Lamp', cat: 'Build', m: .2, hp: 20, cost: 4, d: 'Lights up caves.' },

  wheel:   { n: 'Wheel', cat: 'Move', m: .5, hp: 70, cost: 6, use: .5, r: .5, motor: 34, d: 'Drives with A and D.' },
  bigwheel:{ n: 'Monster wheel', cat: 'Move', m: 1.2, hp: 150, cost: 20, use: 1, r: .95, motor: 75, d: 'Climbs almost anything.' },
  prop:    { n: 'Propeller', cat: 'Move', m: .5, hp: 45, cost: 12, use: 1.5, thrust: 48, d: 'Pushes toward its arrow in air or water. Useless in space.' },
  thruster:{ n: 'Rocket', cat: 'Move', m: .8, hp: 70, cost: 35, use: 6, thrust: 130, d: 'Huge push, works anywhere. Hungry.' },
  wing:    { n: 'Wing', cat: 'Move', m: .25, hp: 35, cost: 6, d: 'Lifts when air flows along it. Face it across the wind and it is a brake.' },
  balloon: { n: 'Balloon', cat: 'Move', m: .1, hp: 15, cost: 10, lift: 26, d: 'Holds its height. W climbs, S sinks.' },
  pontoon: { n: 'Pontoon', cat: 'Move', m: .2, hp: 50, cost: 5, d: 'Floats two and a half times as well as wood.' },
  hover:   { n: 'Hover pad', cat: 'Move', m: .6, hp: 50, cost: 25, use: 2, d: 'Pushes away from ground or water behind its arrow.' },
  spring:  { n: 'Spring leg', cat: 'Move', m: .5, hp: 80, cost: 15, use: 0, d: 'Kicks off the ground behind its arrow. W to jump.' },
  gyro:    { n: 'Gyro', cat: 'Move', m: .6, hp: 50, cost: 15, use: .5, torque: 260, d: 'Stronger balance and Q / E turning.' },
  grapple: { n: 'Grapple', cat: 'Move', m: .6, hp: 60, cost: 25, use: 1, d: 'Tap G to hook on at the cursor and reel in, tap G to let go.' },

  battery: { n: 'Battery', cat: 'Power', m: .7, hp: 40, cost: 8, cap: 90, d: 'Stores 90 energy.' },
  solar:   { n: 'Solar panel', cat: 'Power', m: .3, hp: 25, cost: 14, gen: 4, d: 'Makes 4 energy a second above ground.' },
  reactor: { n: 'Reactor', cat: 'Power', m: 1.5, hp: 80, cost: 90, gen: 35, cap: 60, d: 'Makes 35 a second. Explodes when broken.' },

  drill:   { n: 'Drill', cat: 'Tools', m: .8, hp: 130, cost: 10, use: 1.5, d: 'Hold Space to dig. Ore becomes scrap.' },
  magnet:  { n: 'Magnet', cat: 'Tools', m: .6, hp: 50, cost: 15, d: 'Pulls in loose scrap from far away.' },
  repair:  { n: 'Repair bot', cat: 'Tools', m: .6, hp: 50, cost: 40, use: 1, d: 'Mends damaged parts as you go.' },
  decoupler:{ n: 'Decoupler', cat: 'Tools', m: .3, hp: 60, cost: 8, d: 'Lets go of whatever is in front of it. Key 1.' },
  anchor:  { n: 'Anchor', cat: 'Tools', m: 1, hp: 200, cost: 12, d: 'A detached piece with an anchor stays put for good. Build bases.' },
  dirt:    { n: 'Dirt cannon', cat: 'Tools', m: .8, hp: 60, cost: 30, use: 3, rate: 5, speed: 34, d: 'Sprays new ground. Make bridges, towers, anything.', aim: 1 },

  gun:     { n: 'Machine gun', cat: 'Fight', m: .5, hp: 50, cost: 10, use: .8, rate: 7, dmg: 7, speed: 75, d: 'Fast and steady.', aim: 1 },
  cannon:  { n: 'Cannon', cat: 'Fight', m: 1.3, hp: 90, cost: 35, use: 1.5, rate: .9, dmg: 55, blast: 2.2, speed: 50, arc: 1, d: 'Slow, arcing, explosive.', aim: 1 },
  laser:   { n: 'Laser', cat: 'Fight', m: .8, hp: 50, cost: 60, use: 9, dmg: 60, d: 'Instant, precise, power-hungry.', aim: 1 },
  missile: { n: 'Missile rack', cat: 'Fight', m: 1, hp: 60, cost: 60, use: 2, rate: .7, dmg: 50, blast: 2.6, speed: 32, d: 'Chases the nearest enemy.', aim: 1 },
  shield:  { n: 'Shield', cat: 'Fight', m: 1, hp: 60, cost: 70, use: 2, pool: 300, regen: 30, rad: 5, d: 'Stops shots within 5 m until it has soaked up 300 damage, then drops for 5 s. Recharges 30 a second.' },
  tnt:     { n: 'TNT', cat: 'Fight', m: .6, hp: 20, cost: 10, blast: 5.5, dmg: 170, d: 'Key 2. Drop it with a decoupler and it is a bomb.' },
  lead:    { n: 'Lead', cat: 'Build', m: 3, hp: 150, cost: 6, d: 'Very heavy. Ballast that turns a boat into a submarine and keeps tall things upright.' },
  foam:    { n: 'Foam', cat: 'Build', m: .05, hp: 20, cost: 3, d: 'Almost weightless, and floats three times as well as wood.' },
  ion:     { n: 'Ion drive', cat: 'Move', m: .4, hp: 50, cost: 45, use: .8, thrust: 30, d: 'A gentle push toward its arrow that sips energy and works anywhere.' },
  warp:    { n: 'Warp drive', cat: 'Move', m: .8, hp: 60, cost: 80, jump: 30, d: 'Key 3. Jumps the whole machine 14 m toward its arrow, through rock if there is room on the far side. 30 energy a jump.' },
  saw:     { n: 'Saw', cat: 'Fight', m: .7, hp: 120, cost: 30, use: 1, dmg: 150, d: 'Spins when an enemy is near and shreds whatever touches its blade. Does not dig.' },
  scatter: { n: 'Scattergun', cat: 'Fight', m: .7, hp: 60, cost: 40, use: 1.2, rate: 1.4, dmg: 8, pellets: 7, spread: .35, speed: 60, life: .45, d: 'Seven pellets at once. Brutal up close, useless far away.', aim: 1 },
  mount:   { n: 'Mount', cat: null, m: .01, hp: 1e9, cost: 0, d: 'Part of a big weapon.' },
  barrel:  { n: 'Long barrel', cat: 'Mods', m: .4, hp: 50, cost: 25, mod: 1, d: 'Weapons it touches shoot further and straighter. Each extra one on the same weapon does half as much as the last.' },
  loader:  { n: 'Autoloader', cat: 'Mods', m: .6, hp: 50, cost: 35, mod: 1, d: 'Weapons it touches fire 40% faster but use 50% more energy. Each extra one does half as much.' },
  boom:    { n: 'Explosive rounds', cat: 'Mods', m: .5, hp: 30, cost: 40, mod: 1, d: 'Shots from weapons it touches burst on impact, for 15% less damage. Each extra one makes a bigger burst. Not for lasers or railguns.' },
  pierce:  { n: 'Piercing rounds', cat: 'Mods', m: .5, hp: 50, cost: 40, mod: 1, d: 'Shots from weapons it touches go through one more part, up to three. Explosive shots still stop at the first.' },
  hcannon: {}, // filled in by the size table below
  rail:    {},
  accel:   { n: 'Accelerator', cat: 'Mods', m: .5, hp: 50, cost: 30, mod: 1, d: 'Shots from weapons it touches fly 50% faster. Each extra one does half as much.' },
  heavy:   { n: 'Heavy rounds', cat: 'Mods', m: .7, hp: 60, cost: 45, mod: 1, d: 'Weapons it touches do 35% more damage. Each extra one does half as much.' },
  charge:  { n: 'Blast charge', cat: 'Mods', m: .5, hp: 30, cost: 40, mod: 1, d: 'Explosions from weapons it touches are 40% wider. Pairs with Explosive rounds. Each extra one does half as much.' },
  coil:    { n: 'Coilgun', cat: 'Fight', m: .9, hp: 70, cost: 45, use: 1.5, rate: .55, dmg: 26, range: 60, pierce: 2, d: 'An instant slug that punches through parts and ignores shields. Bigger ones punch through more.', aim: 1 },
};
const CATS = ['Build', 'Move', 'Power', 'Tools', 'Fight', 'Mods'];
const FACES = new Set(['wedge', 'prop', 'thruster', 'wing', 'hover', 'spring', 'decoupler', 'drill', 'flag', 'ion', 'warp', 'saw']);

// What makes an active part run. This is the whole "programming language": any part can carry any of these.
const TRIGGERS = {
  auto: 'Default controls', always: 'Always on', k1: 'Key 1', k2: 'Key 2', k3: 'Key 3', k4: 'Key 4', k5: 'Key 5',
  near: 'Enemy within 45 m', ground: 'Ground within 8 m', fall: 'Falling fast', tiltl: 'Tilted left', tiltr: 'Tilted right',
  hurt: 'Cockpit below half', loose: 'After separating', blink: 'On and off, every second',
};
const DEF_TRIG = { decoupler: 'k1', tnt: 'k2', warp: 'k3', hover: 'always', shield: 'always', repair: 'always' };
const TRIGGERED = new Set(['prop', 'thruster', 'balloon', 'hover', 'spring', 'wheel', 'bigwheel', 'drill', 'grapple', 'repair',
  'decoupler', 'dirt', 'gun', 'cannon', 'laser', 'missile', 'shield', 'tnt', 'lamp', 'ion', 'warp', 'saw', 'scatter', 'coil']);

// Any part but the cockpit can be built bigger: s by s cells, up to MAX_SIZE. stat() gives its numbers at a size.
// Damage grows a little faster than area, so a big gun is worth slightly more per cell; thrust, power, health and cost grow with area.
const MAX_SIZE = 5, stats = new Map();
function stat(id, s = 1) {
  if (s === 1) return PARTS[id];
  let P = stats.get(id + s); if (P) return P;
  const B = PARTS[id], a = s * s, r = v => Math.round(v * 100) / 100, gun = !!(B.dmg && B.aim) || id === 'saw';
  P = { ...B, size: s, m: r(B.m * a * .9), hp: Math.round(B.hp * a * 1.2), cost: Math.round(B.cost * a * 1.1) };
  if (B.dmg) P.dmg = r(B.dmg * s ** (B.rate ? 2.4 : 2.1));
  if (B.rate) P.rate = B.rate * s ** -.3;
  for (const f of ['use', 'thrust', 'lift', 'cap', 'gen', 'motor', 'torque', 'pool', 'regen', 'jump']) if (B[f]) P[f] = r(B[f] * (gun && f === 'use' ? s ** 2.1 : a));
  for (const [f, g] of [['blast', .6], ['range', .3], ['rad', .5], ['life', .3], ['r', 1], ['speed', .12]]) if (B[f]) P[f] = r(B[f] * (1 + g * (s - 1)));
  if (B.pierce) P.pierce = B.pierce + 2 * (s - 1);
  stats.set(id + s, P); return P;
}
const ps = p => stat(p.id, p.s || 1);
// Earlier versions had a separate part for each weapon size. Their rows stay (hidden) so old blueprint codes decode; they load as the base part at that size.
const LEGACY = { hcannon: ['cannon', 2], rail: ['coil', 3], gun2: ['gun', 2], gun3: ['gun', 3], cannon3: ['cannon', 3], laser2: ['laser', 2], laser3: ['laser', 3], missile2: ['missile', 2], missile3: ['missile', 3], scatter2: ['scatter', 2], scatter3: ['scatter', 3], saw2: ['saw', 2], saw3: ['saw', 3], coil2: ['coil', 2] };
for (const [id, [b, sz]] of Object.entries(LEGACY)) PARTS[id] = Object.assign(PARTS[id] || {}, { n: PARTS[b].n, cat: null, legacy: [b, sz], m: 0, hp: 1, cost: 0, d: '' });
const norm = p => PARTS[p.id]?.legacy ? { ...p, id: PARTS[p.id].legacy[0], s: PARTS[p.id].legacy[1] } : p;
const baseOf = id => id; // kept for older call sites: every part now behaves as itself

const PAINT = ['', '#e8503a', '#f7b32b', '#58b368', '#2f7de1', '#8656c9', '#f28fb5', '#f4f1e8', '#3a4058'];

// Blueprints drawn as text. One character per cell.
const LEGEND = {
  C: 'core', '#': 'wood', S: 'steel', T: 'titan', G: 'glass', '/': ['wedge', 3], '\\': ['wedge', 0], '7': ['wedge', 1], L: ['wedge', 2],
  o: 'wheel', O: 'bigwheel', ')': ['prop', 0], '(': ['prop', 2], n: ['prop', 3], u: ['prop', 1],
  '>': ['thruster', 0], '<': ['thruster', 2], '^': ['thruster', 3], v: ['thruster', 1], '=': ['wing', 0], '|': ['wing', 3],
  B: 'balloon', p: 'pontoon', h: ['hover', 3], j: ['spring', 3], y: 'gyro', b: 'battery', s: 'solar', r: 'reactor',
  D: ['drill', 0], d: ['drill', 1], m: 'magnet', '*': 'repair', k: ['decoupler', 1], a: 'anchor', i: 'dirt',
  g: 'gun', c: 'cannon', l: 'laser', M: 'missile', K: 'shield', t: 'tnt', e: 'eye', f: ['flag', 0], w: 'lamp', q: 'grapple',
};
function plan(rows, col = 0) {
  const out = []; let cx = 0, cy = 0;
  rows.forEach((r, y) => { const x = r.indexOf('C'); if (x >= 0) { cx = x; cy = y; } });
  rows.forEach((r, y) => [...r].forEach((ch, x) => {
    const l = LEGEND[ch]; if (!l) return;
    const [id, rot] = Array.isArray(l) ? l : [l, 0];
    out.push({ x: x - cx, y: y - cy, id, rot, col: ['wood', 'wedge', 'steel', 'balloon', 'wing'].includes(id) ? col : 0, trig: DEF_TRIG[id] || 'auto' });
  }));
  return out;
}
const PRESETS = {
  'Runabout': plan(['  g ', '/#C\\', 'o##o'], 1),
  'Mole': plan([' wCbD', '/#y#D', 'O##OD'], 2),
  'Tugboat': plan(['  f   ', '  g   ', ' #C#  ', '(#b#) ', 'L####7', ' pppp '], 7),
  'Skylark': plan(['\\   g  ', '##bC#\\)', ' ===== ', '  o o  '], 4),
  'Balloonist': plan([' BBB ', ' BBB ', '  #  ', '(#C#)', ' gb  '], 6),
  'Hopper': plan([' e e ', '/#C#\\', ' #y# ', ' j j '], 3),
  'Bomber': plan(['\\        ', '##bbC##\\)', ' ======= ', '   k k   ', '   t t   '], 8),
  'War wagon': plan(['  c M  ', ' SSSSS ', 'SgbCbgS', 'SSSSSSS', 'O  O  O'], 8),
  'Moonshot': plan(['  /\\  ', '  G#  ', '  C#  ', '  yb  ', '  bb  ', ' /rr\\ ', '|#^^#|'], 7),
};

// Enemy machines use the very same parts as yours.
const FOES = {
  buzzer:  { ai: 'fly', n: 'Buzzer', lv: 0, where: 'land sky', worth: 18, bp: plan([' n n ', ' #C# ', '  g  '], 2) },
  crawler: { ai: 'ground', n: 'Crawler', lv: 0, where: 'land', worth: 20, bp: plan(['  g  ', '/#C#\\', 'o###o'], 8) },
  skiff:   { ai: 'boat', n: 'Skiff', lv: 1, where: 'sea', worth: 30, bp: plan(['  g   ', ' #C#  ', 'L####7', ' pppp '], 1) },
  wasp:    { ai: 'fly', n: 'Wasp', lv: 2, where: 'land sky sea', worth: 45, bp: plan(['n   n', '##C##', 'g###g', ' / \\ '], 5) },
  tank:    { ai: 'ground', n: 'Tank', lv: 2, where: 'land', worth: 60, bp: plan(['   c  ', ' SSCS ', 'SSSSSS', 'O O  O'], 3) },
  mite:    { ai: 'fly', n: 'Cave mite', lv: 1, where: 'deep', worth: 35, bp: plan(['n n', 'e#e', '#C#', 'gdg'], 5) },
  gunship: { ai: 'fly', n: 'Gunship', lv: 3, where: 'land sky sea', worth: 110, bp: plan([' n   n ', '/SSCSS\\', 'gS M Sg', '  SSS  '], 8) },
  sentinel:{ ai: 'fly', n: 'Sentinel', lv: 3, where: 'space', worth: 130, bp: plan(['  T  ', ' TTT ', 'lTCTl', ' TTT ', ' ^T^ '], 0) },
  ironclad:{ ai: 'boat', n: 'The Ironclad', boss: 1, worth: 300, bp: plan(['      f      ', '   c SSS c   ', '  SSSSCSSSS  ', 'g SSSSSSSSS g', 'L###########7', ' ppppppppppp ', ' ppppppppppp '], 8) },
  frost:   { ai: 'fly', n: 'The Cold Front', boss: 1, worth: 400, bp: plan([' n  n  n  n ', ' SSSSSSSSSS ', 'gSSGGCSSSSSg', ' SSSSKSSSSS ', '  MSSSSSSM  ', '   g SS g   '], 4) },
  train:   { ai: 'ground', n: 'The Landtrain', boss: 1, worth: 450, bp: plan([' c   M   c ', 'SSSSSSSSSSS', 'SgSSSCSSSgS', 'SSSSSSSSSSS', 'O  O O O  O'], 1) },
  ember:   { ai: 'fly', n: 'The Ember Throne', boss: 1, worth: 600, bp: plan(['c  n   n  c', 'SSSSSSSSSSS', ' SlSSCSSlS ', '  SSSKSSS  ', '   MS*SM   ', '     S     '], 1) },
  keeper:  { ai: 'fly', n: 'The Moon Keeper', boss: 1, worth: 1500, bp: plan(['     T     ', '   TTTTT   ', '  TlTMTlT  ', ' TTTTTTTTT ', 'TMTTKCKTTMT', ' TTTTTTTTT ', '  TlT*TlT  ', '   TTTTT   ', '   ^ T ^   ']) },
};

// World scale. The tables below are written in small units and stretched at the end of this file:
// WX widens the land, WY raises hills, sea depths, sky and space, WD deepens the underground. Machines and caves keep their size.
const WX = 3, WY = 3, WD = 2;

// The land from west to east: [x, ground height, roughness, biome]. Beyond the ends the last row repeats.
const LAND = [
  [-2400, 25, 18, 'ash'], [-1900, 60, 14, 'ash'], [-1760, 150, 8, 'ash'], [-1740, 120, 3, 'ash'], [-1720, 150, 8, 'ash'], [-1580, 50, 14, 'ash'],
  [-1350, 45, 30, 'frost'], [-1050, 130, 40, 'frost'], [-800, 50, 26, 'frost'],
  [-640, 20, 14, 'forest'], [-260, 14, 9, 'forest'], [-160, 8, 4, 'meadow'], [-30, 6, 1, 'meadow'], [30, 6, 1, 'meadow'], [190, 8, 5, 'meadow'], [270, 3, 1, 'meadow'],
  [330, -14, 3, 'sea'], [500, -42, 10, 'sea'], [625, -8, 2, 'sea'], [645, 5, 1, 'meadow'], [675, 5, 1, 'meadow'], [700, -10, 2, 'sea'], [880, -62, 10, 'sea'], [1040, -14, 4, 'sea'],
  [1100, 4, 1, 'desert'], [1250, 18, 12, 'desert'], [1400, 22, 6, 'desert'], [1420, 62, 3, 'desert'], [1490, 62, 3, 'desert'], [1510, 22, 6, 'desert'], [1800, 24, 18, 'desert'],
  [2000, 30, 22, 'ash'],
];
const BIOMES = {
  meadow: { n: 'Green Hills', top: '#7cc644', earth: '#a8693f', deep: '#51344a', sky: ['#4aa8e8', '#cdeefb'], far: '#8fcf9a' },
  forest: { n: 'Mossdeep', top: '#3f9b4c', earth: '#7d5a3c', deep: '#3d3350', sky: ['#3f93c4', '#d5efd9'], far: '#5fae85' },
  frost:  { n: 'Frostpeaks', top: '#f2f8ff', earth: '#7388a8', deep: '#34406b', sky: ['#6c9be0', '#e9f3ff'], far: '#b3cbe9' },
  sea:    { n: 'The Wide Blue', top: '#ecd596', earth: '#c69c62', deep: '#4b4a6b', sky: ['#3597e0', '#c9f1f5'], far: '#7cc6dd' },
  desert: { n: 'Redsand', top: '#f5bd5c', earth: '#cf6f3d', deep: '#5f2f48', sky: ['#57a5d8', '#fde3b4'], far: '#eaa96f' },
  ash:    { n: 'The Cinder Wastes', top: '#5c5568', earth: '#463c50', deep: '#2b1f36', sky: ['#7d5a86', '#f7b08a'], far: '#97708c' },
};
const ORES = [ // [min depth, scrap per lump, colour, name]
  [0, 3, '#f08a4b', 'Copper'], [35, 5, '#c8d6e5', 'Iron'], [90, 12, '#ffd23f', 'Gold'], [180, 24, '#5fe3e0', 'Crystal'], [300, 50, '#9cf04d', 'Uranium'],
  [1e9, 40, '#e9c6ff', 'Starmetal'], // only in space
];

const MOON = { x: 0, y: -1750, r: 170 };
// Places to find. y null = on the surface. A boss must fall before its crate opens.
const PLACES = [
  { id: 'home', n: 'Home', x: 0, y: null, prize: 0 },
  { id: 'quarry', n: 'Old Quarry', x: -150, y: 34, hollow: 9, prize: 60 },
  { id: 'isle', n: 'Castaway Isle', x: 660, y: null, boss: 'ironclad', prize: 250 },
  { id: 'garden', n: 'Sky Garden', x: -360, y: -172, prize: 200 },
  { id: 'trench', n: 'Sunken Trench', x: 880, y: null, prize: 250 },
  { id: 'spire', n: 'Frost Spire', x: -1050, y: null, boss: 'frost', prize: 400 },
  { id: 'mesa', n: 'Red Mesa', x: 1455, y: null, boss: 'train', prize: 400 },
  { id: 'deep', n: 'Crystal Deep', x: 130, y: 260, hollow: 16, prize: 500 },
  { id: 'crater', n: 'Ember Crater', x: -1740, y: null, boss: 'ember', prize: 700 },
  { id: 'moon', n: 'The Moon', x: 0, y: MOON.y - MOON.r - 1, boss: 'keeper', prize: 3000 },
];

const START_PARTS = ['mount', 'core', 'wood', 'wedge', 'wheel', 'gun', 'eye', 'flag', 'battery'];
// Feats unlock parts. v(s) reads a save's statistics.
const FEATS = [
  { id: 'roll', n: 'Roll out', t: 'Travel 240 m from home', goal: 240, v: s => s.far, gives: ['drill', 'lamp'] },
  { id: 'kill1', n: 'First blood', t: 'Wreck an enemy machine', goal: 1, v: s => s.kills, gives: ['steel', 'magnet'] },
  { id: 'dig', n: 'Prospector', t: 'Dig up 60 scrap of ore', goal: 60, v: s => s.mined, gives: ['prop', 'pontoon'] },
  { id: 'quarry', n: 'Below the hill', t: 'Find the Old Quarry', goal: 1, v: s => +!!s.places.quarry, gives: ['bigwheel', 'grapple'] },
  { id: 'fast', n: 'Need for speed', t: 'Reach 25 m/s', goal: 25, v: s => s.speed, gives: ['wing', 'gyro'] },
  { id: 'swim', n: 'Seaworthy', t: 'Cross 450 m of water', goal: 450, v: s => s.sailed, gives: ['balloon', 'glass'] },
  { id: 'air', n: 'Is it a bird?', t: 'Stay airborne for 12 s', goal: 12, v: s => s.air, gives: ['spring', 'hover'] },
  { id: 'kill10', n: 'Scrapper', t: 'Wreck 10 enemy machines', goal: 10, v: s => s.kills, gives: ['cannon', 'decoupler'] },
  { id: 'high', n: 'Cloudbreaker', t: 'Climb to 450 m', goal: 450, v: s => s.high, gives: ['solar', 'tnt'] },
  { id: 'garden', n: 'Head in the clouds', t: 'Find the Sky Garden', goal: 1, v: s => +!!s.places.garden, gives: ['thruster', 'dirt'] },
  { id: 'deep100', n: 'Going down', t: 'Dig to 200 m deep', goal: 200, v: s => s.deep, gives: ['repair', 'anchor'] },
  { id: 'isle', n: 'Castaway', t: 'Take Castaway Isle', goal: 1, v: s => +!!s.places.isle, gives: ['missile'] },
  { id: 'spire', n: 'Thaw', t: 'Take the Frost Spire', goal: 1, v: s => +!!s.places.spire, gives: ['shield'] },
  { id: 'mesa', n: 'Derailed', t: 'Take the Red Mesa', goal: 1, v: s => +!!s.places.mesa, gives: ['laser'] },
  { id: 'crystal', n: 'Heart of the world', t: 'Find the Crystal Deep', goal: 1, v: s => +!!s.places.deep, gives: ['reactor'] },
  { id: 'space', n: 'No air up here', t: 'Climb to 2,700 m', goal: 2700, v: s => s.high, gives: ['titan'] },
  { id: 'big', n: 'Megaproject', t: 'Build something with 80 parts', goal: 80, v: s => s.parts, scrap: 300 },
  { id: 'trench', n: 'Under pressure', t: 'Find the Sunken Trench', goal: 1, v: s => +!!s.places.trench, scrap: 300 },
  { id: 'crater', n: 'Dethroned', t: 'Take the Ember Crater', goal: 1, v: s => +!!s.places.crater, scrap: 800 },
  { id: 'moon', n: 'One giant leap', t: 'Take the Moon', goal: 1, v: s => +!!s.places.moon, scrap: 5000 },
  { id: 'mega', n: 'Megastructure', t: 'Build something with 300 parts', goal: 300, v: s => s.parts, gives: ['lead', 'foam'] },
  { id: 'heat1', n: 'Feel the heat', t: 'Raise the heat to 1', goal: 1, v: s => s.heat, gives: ['scatter', 'ion'] },
  { id: 'kill50', n: 'Veteran', t: 'Wreck 50 enemy machines', goal: 50, v: s => s.kills, gives: ['barrel', 'loader', 'accel'] },
  { id: 'kill100', n: 'Heavy hitter', t: 'Wreck 100 enemy machines', goal: 100, v: s => s.kills, gives: ['coil'], size: 2 },
  { id: 'kill150', n: 'Ace', t: 'Wreck 150 enemy machines', goal: 150, v: s => s.kills, gives: ['boom', 'pierce', 'heavy', 'charge'] },
  { id: 'heat3', n: 'Boiling point', t: 'Raise the heat to 3', goal: 3, v: s => s.heat, size: 3 },
  { id: 'heat4', n: 'Meltdown', t: 'Raise the heat to 4', goal: 4, v: s => s.heat, size: 4 },
  { id: 'heat5', n: 'Supernova', t: 'Raise the heat to 5', goal: 5, v: s => s.heat, size: 5 },
  { id: 'heat2', n: 'Melting point', t: 'Raise the heat to 2', goal: 2, v: s => s.heat, gives: ['saw', 'warp'] },
];

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// Stretch the world to its real size (see WX, WY, WD above).
for (const r of LAND) { r[0] *= WX; r[1] = r[1] > 0 ? r[1] * WY * (1 + .6 * smooth((r[1] - 40) / 80)) : r[1] * WY; r[2] *= 2; } // the big mountains get extra height
for (const o of ORES) o[0] *= WD;
MOON.y *= WY; MOON.r *= 1.5;
for (const p of PLACES) { p.x *= WX; if (p.y !== null) p.y *= p.y > 0 ? WD : WY; if (p.id === 'moon') p.y = MOON.y - MOON.r - 1; }
