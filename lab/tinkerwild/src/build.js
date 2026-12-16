'use strict';
// The blueprint screen. ed.bp is the working copy; leaving the screen pays the difference and rebuilds the machine.
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const ed = { on: false, bp: [], tool: 'place', id: 'wood', size: 1, rot: 0, col: 0, mirror: false, cat: 'Build', hist: [], redo: [], hover: null, x: 0, y: 0, paid: 0, sel: null, drag: 0 };
const TOOLS = { place: ['Place', '1'], erase: ['Erase', '2'], paint: ['Paint', '3'], setup: ['Wire', '4'] };
const at = (x, y) => ed.bp.find(p => p.x === x && p.y === y);
const money = () => S.creative ? Infinity : S.scrap + ed.paid - costOf(ed.bp);
const touches = (x, y) => DIRS.some(([dx, dy]) => at(x + dx, y + dy));
const own = p => p?.id === 'mount' && ed.bp.find(q => q.s > 1 && foot(q.x, q.y, q.s).some(([x, y]) => x === p.x && y === p.y)) || p; // a mount stands for its big part
const fits = (x, y, s) => { const fp = foot(x, y, s); return fp.every(([a, b]) => Math.abs(a) <= GRID && Math.abs(b) <= GRID && !at(a, b)) && fp.some(([a, b]) => touches(a, b)); }; // a big part: whole square free, touching the machine
const placing = () => ed.tool === 'place' && ed.id !== 'core' ? ed.size : 1; // how many cells across the part under the pointer is
const group = p => p.s > 1 ? foot(p.x, p.y, p.s).map(([x, y]) => at(x, y)) : [p];

function openBuild() {
  if (ed.on || !G.me.core) return; if (!game.canBuild()) return game.say('Not now', 'You can build a few seconds after the last hit, away from a boss.');
  ed.on = true; ed.bp = S.bp.map(p => ({ ...p })); ed.paid = costOf(S.bp); ed.hist = []; ed.redo = []; ed.sel = null; ed.hover = null; [ed.x, ed.y] = [0, 0]; clearKeys(); hookOn = false;
  const ys = ed.bp.map(p => p.y); ed.y = (Math.min(...ys) + Math.max(...ys)) / 2; document.body.className = document.body.className.replace('play', 'build'); drawTools(); drawDock(); drawPlans(); hint(PARTS[ed.id].d); $('toasts').replaceChildren(); SND.play('open');
}
function closeBuild() {
  const bp = attached(ed.bp), [x, y] = toWorld(G.me, 0, 0); S.bp = bp; if (!S.creative) S.scrap += ed.paid - costOf(bp);
  ed.on = false; $('pop').hidden = true; document.body.className = document.body.className.replace('build', 'play').replace(' plansopen', ''); game.deploy(x, y); save(); SND.play('open');
}
const commit = () => { ed.hist.push(ed.bp.map(p => ({ ...p }))); if (ed.hist.length > 80) ed.hist.shift(); ed.redo = []; };
function undo(from = ed.hist, to = ed.redo) { if (!from.length) return; to.push(ed.bp); ed.bp = from.pop(); ed.sel = null; $('pop').hidden = true; refresh(); SND.play('pop'); }
const flipRot = (id, r) => id === 'wedge' ? 3 - r : r === 0 ? 2 : r === 2 ? 0 : r;

function put(x, y, rot = ed.rot) {
  const z = placing(), P = stat(ed.id, z); if (Math.abs(x) > GRID || Math.abs(y) > GRID || !x && !y) return false;
  if (z > 1) { // a big part needs its whole square free
    const fp = foot(x, y, z); if (!fits(x, y, z)) return false;
    if (ed.bp.length + fp.length > MAX_PARTS) { say('That is the limit', `${MAX_PARTS} parts is as big as it gets.`); return false; }
    if (money() < P.cost) { hint(`Not enough scrap for ${P.n}. Dig ore or wreck something.`); SND.play('no'); return false; }
    fp.forEach(([a, b], i) => ed.bp.push(i ? { x: a, y: b, id: 'mount', rot: 0, col: ed.col, trig: 'auto' } : { x: a, y: b, id: ed.id, rot: FACES.has(ed.id) ? rot : 0, col: ed.col, trig: DEF_TRIG[ed.id] || 'auto', s: z })); return true;
  }
  const old = at(x, y); if (old && old.id === ed.id && old.rot === rot && old.col === ed.col || old && (old.id === 'mount' || old.s > 1)) return false;
  if (!old && !touches(x, y)) return false;
  if (ed.bp.length - !!old >= MAX_PARTS) { say('That is the limit', `${MAX_PARTS} parts is as big as it gets.`); return false; }
  if (money() + (old ? ps(old).cost : 0) < P.cost) { hint(`Not enough scrap for ${P.n}. Dig ore or wreck something.`); SND.play('no'); return false; }
  if (old) ed.bp.splice(ed.bp.indexOf(old), 1);
  ed.bp.push({ x, y, id: ed.id, rot: FACES.has(ed.id) ? rot : 0, col: ed.col, trig: DEF_TRIG[ed.id] || 'auto' }); return true;
}
function act(x, y, first, erase) { // one cell under the pointer
  const tool = erase ? 'erase' : ed.tool; let did = false; const cells = [[x, y, ed.rot]], mx = -x - (tool === 'place' ? placing() : 1) + 1; if (ed.mirror && mx !== x) cells.push([mx, y, flipRot(ed.id, ed.rot)]);
  if (first) commit();
  if (tool === 'place') { const p = at(x, y); if (first && p && p.id === ed.id && FACES.has(p.id) && p.rot === ed.rot && p.col === ed.col) { ed.rot = (ed.rot + 1) % 4; cells.forEach(c => c[2] = c[0] === x ? ed.rot : flipRot(ed.id, ed.rot)); } for (const c of cells) did = put(...c) || did; if (did) SND.play('place'); }
  else if (tool === 'erase') { for (const [a, b] of cells) { const p = own(at(a, b)); if (p && p.id !== 'core') { for (const q of group(p)) if (q) ed.bp.splice(ed.bp.indexOf(q), 1); did = true; } } if (did) SND.play('pop'); }
  else if (tool === 'paint') { for (const [a, b] of cells) { const p = own(at(a, b)); if (p && p.col !== ed.col) { p.col = ed.col; did = true; } } if (did) SND.play('place'); }
  else if (first) { ed.hist.pop(); ed.sel = own(at(x, y)) || null; drawPop(); return; }
  if (first && !did) ed.hist.pop(); if (did) refresh();
}
function refresh() { drawInfo(); document.querySelectorAll('#parts button').forEach(b => b.classList.toggle('poor', money() < stat(b.dataset.id, ed.size).cost)); $('scrap').textContent = Math.floor(S.scrap); }
const hint = t => { $('hint').textContent = t; };

function drawTools() {
  $('tools').innerHTML = Object.entries(TOOLS).map(([k, [n]]) => `<button data-t="${k}" class="${ed.tool === k ? 'on' : ''}">${n}</button>`).join('') + `<button data-t="rot">Rotate <kbd>R</kbd></button><button data-t="mir" class="${ed.mirror ? 'on' : ''}">Mirror <kbd>X</kbd></button><div class="row" style="flex-wrap:nowrap;gap:6px;align-items:center"><button data-t="smaller" aria-label="Smaller">− <kbd>[</kbd></button><b style="flex:1;text-align:center">Size ${ed.size}</b><button data-t="bigger" aria-label="Bigger">+ <kbd>]</kbd></button></div><div class="row" style="flex-wrap:nowrap;gap:6px"><button data-t="undo" style="flex:1">Undo</button><button data-t="redo" style="flex:1">Redo</button></div><button data-t="clear">Clear</button><button data-t="plans" class="narrow">Plans</button><div class="sw">${PAINT.map((c, i) => `<button data-c="${i}" aria-label="Paint ${i}" class="${ed.col === i ? 'on' : ''}" style="background:${c || 'repeating-linear-gradient(45deg,#fff 0 5px,#c8cfdf 5px 10px)'}"></button>`).join('')}</div>`;
}
$('tools').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.c) { ed.col = +b.dataset.c; if (ed.tool !== 'place') ed.tool = 'paint'; drawDock(); return drawTools(); } toolKey(b.dataset.t); };
function toolKey(t) {
  if (TOOLS[t]) { ed.tool = t; $('pop').hidden = true; ed.sel = null; hint({ place: PARTS[ed.id].d, erase: 'Click parts to remove them for a full refund. Right click always erases.', paint: 'Pick a colour and drag over parts.', setup: 'Click a part to choose what makes it run.' }[t]); }
  else if (t === 'bigger' || t === 'smaller') { const n = clamp(ed.size + (t === 'bigger' ? 1 : -1), 1, MAX_SIZE); if (n > maxSize()) { SND.play('no'); hint(`Size ${n} is locked. ${(f => `${f.n}: ${f.t}`)(FEATS.find(f => f.size === n))}.`); } else { ed.size = n; SND.play('pop'); hint(n > 1 ? `${n} by ${n}: everything you place now is this big. Costs and strength grow with it.` : PARTS[ed.id].d); refresh(); } }
  else if (t === 'rot') { ed.rot = (ed.rot + 1) % 4; SND.play('pop'); } else if (t === 'mir') ed.mirror = !ed.mirror; else if (t === 'undo') undo(); else if (t === 'redo') undo(ed.redo, ed.hist);
  else if (t === 'clear') { commit(); ed.bp = ed.bp.filter(p => p.id === 'core'); refresh(); } else if (t === 'plans') document.body.classList.toggle('plansopen'); drawTools();
}
function icon(p, size = 92) { const c = mk(size, size), g = c.getContext('2d'), n = p.s || 1; g.translate(size / 2, size / 2); const s = size / (PARTS[p.id].r > .6 ? 2.2 : 1.5) / n; g.scale(s, s); g.translate((1 - n) / 2, (1 - n) / 2); drawPart(g, { aim: 0, ...p }, null); return c; }
function drawDock() {
  $('cats').innerHTML = CATS.map(c => `<button data-c="${c}" class="${ed.cat === c ? 'on' : ''}">${c}</button>`).join(''); const el = $('parts'); el.innerHTML = '';
  for (const [id, P] of Object.entries(PARTS)) {
    if (P.cat !== ed.cat || id === 'core') continue; const b = document.createElement('button'), open = unlocked(id); b.dataset.id = id; b.className = open ? ed.id === id ? 'on' : '' : 'lock'; b.append(icon({ id, rot: ['wedge'].includes(id) ? 0 : id === 'thruster' || id === 'hover' || id === 'spring' ? 3 : 0, col: ed.col })); const n = document.createElement('span'); n.textContent = P.n; const s = document.createElement('small'); s.textContent = open ? S.creative ? 'Free' : `${P.cost} scrap` : 'Locked'; b.append(n, s);
    b.onclick = () => { if (!open) { const f = FEATS.find(f => f.gives?.includes(id)); SND.play('no'); return hint(`${P.n} is locked. ${f.n}: ${f.t}.`); } ed.id = id; ed.tool = 'place'; if (!FACES.has(id)) ed.rot = 0; else if (['thruster', 'hover', 'spring'].includes(id)) ed.rot = 3; hint(P.d); drawDock(); drawTools(); };
    b.onpointerenter = () => hint(open ? `${P.n}: ${P.d} Weighs ${P.m}${P.use ? `, uses ${P.use} energy a second` : ''}.` : `${P.n} is locked. ${(f => `${f.n}: ${f.t}`)(FEATS.find(f => f.gives?.includes(id)))}.`); el.append(b);
  }
  refresh();
}
$('cats').onclick = e => { if (e.target.dataset.c) { ed.cat = e.target.dataset.c; drawDock(); } };

function drawInfo() { // what the machine will be like, before you find out the hard way
  const bp = attached(ed.bp), loose = ed.bp.length - bp.length, b = makeBody(bp, 0, 0); let lift = 0, up = 0, side = 0, use = 0, gen = b.gen;
  for (const p of bp) { const P = ps(p); lift += p.id === 'pontoon' ? 2.5 : p.id === 'balloon' ? 2 : P.m > .8 && p.id !== 'core' ? .8 : 1; if (P.thrust) { if (p.rot === 3) up += P.thrust; else if (p.rot !== 1) side = Math.max(side, P.thrust); } if (p.id === 'balloon') up += P.lift; if (P.thrust || P.r) use += P.use; if (p.id === 'solar') gen += 4; }
  lift += b.hull.length; const w = b.m * 10, notes = []; if (up > w) notes.push('Can lift off'); notes.push(lift > b.m * 1.1 ? 'Floats' : '<span class="bad">Sinks</span>'); if (use > gen) notes.push(`<span class="bad">Engines need ${Math.round(use)} energy, it makes ${Math.round(gen)}</span>`); if (loose) notes.push(`<span class="bad">${loose} loose part${loose > 1 ? 's' : ''} will be refunded</span>`);
  $('info').innerHTML = `<b>${S.creative ? 'Creative' : `${Math.floor(money())} scrap`}</b>${bp.length} parts, weight ${Math.round(b.m * 10) / 10}<br>${notes.join('<br>')}`; ed.com = [b.cx, b.cy]; ed.ok = new Set(bp);
}
function drawPop() {
  const p = ed.sel, el = $('pop'); el.hidden = !p; if (!p) return; const P = ps(p), can = TRIGGERED.has(p.id), [sx, sy] = cellScreen(p.x, p.y); el.style.left = clamp(sx + 30, 10, W - 250) + 'px'; el.style.top = clamp(sy - 40, 50, H - 400) + 'px';
  const mods = {}, fed = new Set(); if (P.aim && P.dmg) for (const [x, y] of foot(p.x, p.y, p.s || 1)) for (const [dx, dy] of DIRS) { const q = own(at(x + dx, y + dy)); if (q && PARTS[q.id].mod && !fed.has(q)) { fed.add(q); mods[q.id] = (mods[q.id] || 0) + (q.s || 1) ** 2; } }
  const modLine = Object.keys(mods).length ? `<p><b>Modified by</b> ${Object.entries(mods).map(([k, n]) => PARTS[k].n + (n > 1 ? ` ×${n}` : '')).join(', ')}</p>` : P.aim && P.dmg ? '<p>Put modifiers from the Mods tab next to it.</p>' : '';
  el.innerHTML = `<h3>${P.n}${p.s > 1 ? ` <small>${p.s} by ${p.s}</small>` : ''}</h3><p>${P.d}</p>${modLine}${can ? `<label for="trig">Runs on</label><select id="trig">${Object.entries(TRIGGERS).map(([k, n]) => `<option value="${k}"${k === p.trig ? ' selected' : ''}>${n}</option>`).join('')}</select>` : ''}<div class="row">${FACES.has(p.id) ? '<button id="popR">Rotate</button>' : ''}<button id="popX">Done</button></div>`;
  if (can) $('trig').onchange = e => { commit(); const q = at(p.x, p.y); q.trig = e.target.value; ed.sel = q; }; if ($('popR')) $('popR').onclick = () => { commit(); const q = at(p.x, p.y); q.rot = (q.rot + 1) % 4; ed.sel = q; refresh(); }; $('popX').onclick = () => { ed.sel = null; drawPop(); };
}

function thumb(bp) { const c = mk(104, 76), g = c.getContext('2d'), xs = bp.map(p => p.x), ys = bp.map(p => p.y), x0 = Math.min(...xs) - .7, x1 = Math.max(...xs) + .7, y0 = Math.min(...ys) - .7, y1 = Math.max(...ys) + .7, s = Math.min(104 / (x1 - x0), 76 / (y1 - y0)); g.translate(52, 38); g.scale(s, s); g.translate(-(x0 + x1) / 2, -(y0 + y1) / 2); const has = (x, y) => bp.some(p => p.x === x && p.y === y); for (const p of bp) { g.save(); g.translate(p.x, p.y); drawPart(g, { aim: 0, ...p }, null, has); g.restore(); } return c; }
function loadPlan(bp, name) {
  const locked = [...new Set(bp.filter(p => !unlocked(p.id)).map(p => PARTS[p.id].n)), ...bp.some(p => p.s > maxSize()) ? [`size ${Math.max(...bp.map(p => p.s || 1))} parts`] : []]; if (locked.length) { SND.play('no'); return say(`${name} needs more parts`, `Still locked: ${locked.join(', ')}.`); }
  const c = costOf(bp); if (!S.creative && S.scrap + ed.paid < c) { SND.play('no'); return say(`${name} costs ${c} scrap`, `You have ${Math.floor(S.scrap + ed.paid)}, counting your current machine.`); }
  commit(); ed.bp = bp.map(p => ({ ...p })); ed.sel = null; $('pop').hidden = true; refresh(); SND.play('place'); document.body.classList.remove('plansopen');
}
function drawPlans() {
  const el = $('plans'); el.innerHTML = ''; const h = t => { const x = document.createElement('h3'); x.textContent = t; el.append(x); };
  const btn = (t, f, cls = '') => { const b = document.createElement('button'); b.textContent = t; b.className = cls; b.onclick = f; return b; };
  const card = (name, bp) => { const b = document.createElement('button'); b.className = 'plan'; const n = document.createElement('span'), s = document.createElement('small'); n.textContent = name; s.textContent = bp.every(p => unlocked(p.id)) ? S.creative ? '' : costOf(bp) : 'Locked'; b.append(thumb(bp), n, s); b.onclick = () => loadPlan(bp, name); return b; };
  h('Your blueprints'); for (const [n, bp] of Object.entries(S.slots)) { const r = document.createElement('div'); r.className = 'sl'; const x = btn('✕', () => { delete S.slots[n]; save(); drawPlans(); }); x.setAttribute('aria-label', `Delete ${n}`); r.append(card(n, bp), x); el.append(r); }
  const nm = document.createElement('input'); nm.id = 'planName'; nm.placeholder = 'Name this machine'; nm.maxLength = 24; nm.style.marginBottom = '8px'; el.append(nm, btn('Save', () => { const n = nm.value.trim() || `Machine ${Object.keys(S.slots).length + 1}`; S.slots[n] = attached(ed.bp).map(p => ({ ...p })); save(); drawPlans(); say('Saved', n); }));
  h('Share as a code'); const code = document.createElement('input'); code.id = 'planCode'; code.placeholder = 'Paste a code here'; code.style.marginBottom = '8px'; const r = document.createElement('div'); r.className = 'row';
  r.append(btn('Copy mine', async () => { code.value = encodeBP(attached(ed.bp)); code.select(); try { await navigator.clipboard.writeText(code.value); say('Copied', 'Send the code to a friend.'); } catch { say('Code ready', 'Copy it from the box.'); } }), btn('Load', () => { try { loadPlan(decodeBP(code.value), 'That machine'); } catch (e) { SND.play('no'); say('Could not load it', e.message); } })); el.append(code, r);
  h('Starter ideas'); for (const [n, bp] of Object.entries(PRESETS)) el.append(card(n, bp));
}

// --- the blueprint canvas ---
const bz = () => clamp(Math.min(W / 24, H / 20) * cam.zoom, 3, 60), midY = () => H / 2 - 50;
const cellScreen = (x, y) => [(x - ed.x) * bz() + W / 2, (y - ed.y) * bz() + midY()];
const cellAt = (sx, sy, s = 1) => [Math.round((sx - W / 2) / bz() + ed.x - (s - 1) / 2), Math.round((sy - midY()) / bz() + ed.y - (s - 1) / 2)]; // s > 1: the top-left cell of a square centred on the pointer
function drawBuild() {
  const c = cx2, z = bz(); c.setTransform(DPR, 0, 0, DPR, 0, 0); c.fillStyle = 'rgba(30,78,210,.9)'; c.fillRect(0, 0, W, H);
  const [x0, y0] = cellScreen(-GRID - .5, -GRID - .5), [x1, y1] = cellScreen(GRID + .5, GRID + .5);
  for (const [every, a] of [[1, .13], [5, .3]]) { c.beginPath(); for (let i = -GRID; i <= GRID + 1; i++) { if (i % every) continue; const [x, y] = cellScreen(i - .5, i - .5); c.moveTo(x, y0); c.lineTo(x, y1); c.moveTo(x0, y); c.lineTo(x1, y); } c.strokeStyle = `rgba(255,255,255,${a})`; c.lineWidth = 1; c.stroke(); }
  if (ed.mirror) { const [x] = cellScreen(0, 0); c.setLineDash([8, 8]); c.strokeStyle = '#ffd02e'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y0); c.lineTo(x, y1); c.stroke(); c.setLineDash([]); }
  const one = (p, a = 1) => { const [x, y] = cellScreen(p.x, p.y); c.save(); c.globalAlpha = a; c.translate(x, y); c.scale(z, z); drawPart(c, { aim: 0, ...p, on: false }, null, at); c.restore(); };
  for (const pass of [0, 1]) for (const p of ed.bp) if (!!(PARTS[p.id].r || BARREL[p.id]) === !!pass) one(p, ed.ok.has(p) || !ed.ok ? 1 : .35);
  for (const p of ed.bp) { const [x, y] = cellScreen(p.x, p.y); // wiring badges
    if (p.trig !== 'auto' && TRIGGERED.has(p.id)) { const t = /^k/.test(p.trig) ? p.trig[1] : { always: '∞', near: '!', ground: '▂', fall: '↓', tiltl: '↺', tiltr: '↻', hurt: '+', loose: '⇣', blink: '◐' }[p.trig]; c.beginPath(); c.arc(x + z * .34, y - z * .34, Math.max(7, z * .24), 0, 7); c.fillStyle = '#ffd02e'; c.fill(); c.strokeStyle = INK; c.lineWidth = 2; c.stroke(); c.fillStyle = INK; c.font = `900 ${Math.max(10, z * .34)}px Nunito, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x + z * .34, y - z * .33); c.textBaseline = 'alphabetic'; }
    if (ed.sel && p.x === ed.sel.x && p.y === ed.sel.y) { c.strokeStyle = '#fff'; c.lineWidth = 3; c.strokeRect(x - z / 2, y - z / 2, z, z); } }
  if (ed.com) { const [x, y] = cellScreen(...ed.com); c.strokeStyle = '#ffd02e'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 7, 0, 7); c.moveTo(x - 12, y); c.lineTo(x + 12, y); c.moveTo(x, y - 12); c.lineTo(x, y + 12); c.stroke(); }
  if (ed.hover && !isTouch) { const [x, y] = ed.hover, n = placing(), near = n > 1 ? fits(x, y, n) : touches(x, y) || at(x, y); if (ed.tool === 'place' && near) { one({ x, y, id: ed.id, rot: ed.rot, col: ed.col, s: n }, .55); const mx = -x - n + 1; if (ed.mirror && mx !== x) one({ x: mx, y, id: ed.id, rot: flipRot(ed.id, ed.rot), col: ed.col, s: n }, .55); }
    const [sx, sy] = cellScreen(x, y); c.strokeStyle = ed.tool === 'erase' || n > 1 && !near ? '#ff8a7a' : '#fff'; c.lineWidth = 2; c.strokeRect(sx - z / 2, sy - z / 2, z * n, z * n); }
}
