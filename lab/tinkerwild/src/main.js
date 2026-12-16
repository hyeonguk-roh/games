'use strict';
// Page glue: storage, sound, input, menus and the loop.
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let isTouch = false, mode = 'title', sheet = null;

// --- storage: one JSON save per world, plus one key per edited chunk of ground ---
const store = { get(k) { try { return localStorage.getItem('tinkerwild.' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('tinkerwild.' + k, v); return true; } catch { return false; } }, wipe(p) { try { for (const k of Object.keys(localStorage)) if (k.startsWith('tinkerwild.' + p)) localStorage.removeItem(k); } catch { } } };
const slot = c => c ? 'creative' : 'adventure';
const readSave = c => { try { const s = JSON.parse(store.get(slot(c)) || 'null'); if (!s || s.v !== 1) return null; s.bp = cleanBP(s.bp);
  if (s.wv !== 2) { s.wv = 2; s.bases = []; s.x = 0; s.y = null; s.camp = 'home'; store.wipe(slot(c) + '.'); } // the world grew: old dug ground and bases no longer fit it
  return s; } catch { return null; } };
let full = false;
function save() {
  if (mode === 'title' || !S) return; game.snapshot(); let ok = store.set(slot(S.creative), JSON.stringify(S));
  for (const c of chunks.values()) if (c.unsaved) { if (store.set(`${slot(S.creative)}.${c.cx},${c.cy}`, btoa(String.fromCharCode(...new Uint8Array(c.d.buffer))))) c.unsaved = false; else { ok = false; break; } }
  if (!ok && !full) { full = true; say('Saving is not working', 'This browser is blocking storage or is out of space, so progress may be lost when you leave.'); }
}
loadChunk = (cx, cy) => { if (mode === 'title' || !S) return null; const s = store.get(`${slot(S.creative)}.${cx},${cy}`); if (!s) return null; try { const b = atob(s); return b.length === CH * CH ? Int8Array.from(b, c => c.charCodeAt(0) << 24 >> 24) : null; } catch { return null; } };

// --- sound: everything is synthesised ---
let ac = null, noiseBuf, engine; const lastPlay = {};
function wakeAudio() { if (ac) return ac.state === 'suspended' && ac.resume().catch(() => { }); try { ac = new AudioContext(); } catch { return; } noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain(); o.type = 'sawtooth'; o.frequency.value = 50; f.type = 'lowpass'; f.frequency.value = 260; g.gain.value = 0; o.connect(f).connect(g).connect(ac.destination); o.start(); engine = { o, g }; }
function tone(f0, f1, t, v, type = 'square', when = 0) { const o = ac.createOscillator(), g = ac.createGain(), n = ac.currentTime + when; o.type = type; o.frequency.setValueAtTime(f0, n); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), n + t); g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(.0001, n + t); o.connect(g).connect(ac.destination); o.start(n); o.stop(n + t); }
function hiss(f, t, v) { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(), n = ac.currentTime; s.buffer = noiseBuf; b.type = 'lowpass'; b.frequency.setValueAtTime(f, n); b.frequency.exponentialRampToValueAtTime(60, n + t); g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(.0001, n + t); s.connect(b).connect(g).connect(ac.destination); s.start(n, Math.random() * .5, t); }
let coinN = 0;
const SOUNDS = {
  boom: v => { hiss(1400, .6, .5 * v); tone(110, 30, .4, .3 * v, 'sine'); }, crack: v => hiss(2600, .12, .25 * v), thud: v => tone(90, 35, .15, .25 * v, 'sine'), tick: v => tone(700, 300, .04, .04 * v), drill: v => hiss(900, .1, .09 * v),
  gun: v => hiss(3200, .07, .12 * v), cannon: v => { hiss(900, .3, .3 * v); tone(140, 40, .2, .25 * v, 'sine'); }, missile: v => hiss(2200, .4, .14 * v), dirt: v => hiss(500, .12, .2 * v), spring: v => tone(160, 620, .18, .12 * v, 'triangle'), pop: v => tone(300, 500, .06, .1 * v, 'triangle'), hcannon: v => { hiss(600, .5, .45 * v); tone(90, 25, .35, .35 * v, 'sine'); }, coil: v => { tone(1800, 120, .35, .12 * v, 'sawtooth'); hiss(4000, .25, .25 * v); }, scatter: v => { hiss(1600, .18, .3 * v); tone(200, 60, .1, .15 * v, 'sine'); }, warp: v => { tone(200, 1600, .25, .1 * v, 'sine'); tone(1600, 300, .2, .06 * v, 'triangle', .15); },
  coin: v => { coinN = (coinN + 1) % 8; tone([523, 587, 659, 784, 880, 1047, 1175, 1319][coinN], 1400, .09, .05 * v, 'triangle'); }, place: v => { tone(240, 160, .07, .16 * v, 'triangle'); hiss(1800, .03, .1 * v); }, no: v => tone(160, 110, .16, .09 * v), open: v => { tone(330, 440, .09, .08 * v, 'triangle'); tone(440, 660, .12, .08 * v, 'triangle', .07); },
  win: v => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, .22, .1 * v, 'triangle', i * .09)), horn: v => { tone(98, 92, 1.1, .16 * v, 'sawtooth'); tone(147, 139, 1.1, .12 * v, 'sawtooth'); },
};
SND.play = (n, x, y) => { if (!ac || mode === 'title' || store.mute) return; const t = performance.now(); if (t - (lastPlay[n] || 0) < 45) return; const v = x === undefined || !G.me ? 1 : clamp(1.1 - Math.hypot(x - G.me.x, y - G.me.y) / 75, 0, 1); if (v < .03) return; lastPlay[n] = t; (SOUNDS[n] || PARTS[n] && SOUNDS[baseOf(n)])?.(v * .7); };

// --- messages ---
function say(t, d = '') { const el = document.createElement('div'); el.className = 'toast'; const b = document.createElement('b'); b.textContent = t; el.append(b, d); const box = $('toasts'); box.append(el); while (box.children.length > 3) box.firstChild.remove(); setTimeout(() => el.remove(), 3200 + d.length * 35); }
game.say = (t, d) => { if (mode !== 'title') say(t, d); };

// --- input ---
const held = {}, clearKeys = () => { for (const k in held) held[k] = false; }, mouse = { x: 0, y: 0, l: false, r: false }, stick = { x: 0, y: 0 };
const typing = e => /INPUT|SELECT|TEXTAREA/.test(e.target.tagName);
addEventListener('keydown', e => {
  wakeAudio(); if (typing(e)) { if (e.key === 'Escape') e.target.blur(); return; } if (e.metaKey || e.ctrlKey) { if (ed.on && e.code === 'KeyZ') { e.preventDefault(); e.shiftKey ? undo(ed.redo, ed.hist) : undo(); } return; }
  if (/^(Arrow|Space|Tab)/.test(e.code) && !(e.target.tagName === 'BUTTON' && (e.code === 'Space' || e.code === 'Tab') && (sheet || mode === 'title'))) e.preventDefault();
  if (mode === 'title') return; held[e.code] = true; if (e.repeat) return;
  if (sheet) { if (e.code === 'Escape' || e.code === 'KeyM') closeSheet(); return; }
  if (ed.on) { if (e.code === 'KeyB' || e.code === 'Tab' || e.code === 'Enter' && e.target.tagName !== 'BUTTON') closeBuild(); else if (e.code === 'KeyR') toolKey('rot'); else if (e.code === 'KeyX') toolKey('mir'); else if (e.code === 'BracketRight' || e.code === 'Equal') toolKey('bigger'); else if (e.code === 'BracketLeft' || e.code === 'Minus') toolKey('smaller'); else if (/^Digit[1-4]$/.test(e.code)) toolKey(Object.keys(TOOLS)[e.code[5] - 1]); else if (e.code === 'Escape') { if (ed.sel) { ed.sel = null; drawPop(); } else closeBuild(); } return; }
  if (e.code === 'KeyB' || e.code === 'Tab') openBuild(); else if (e.code === 'KeyM') openJournal(); else if (e.code === 'Escape') openMenu(); else if (e.code === 'KeyR') game.recover(); else if (e.code === 'KeyG') tapHook();
  else if (e.code === 'KeyT') { G.me.level = !G.me.level; say(G.me.level ? 'Steady on' : 'Steady off', G.me.level ? 'Your machine levels itself.' : 'It holds whatever angle you turn it to.'); }
});
addEventListener('keyup', e => { held[e.code] = false; }); addEventListener('blur', clearKeys);
const pos = e => { mouse.x = e.clientX; mouse.y = e.clientY; };
let pan = null; const fingers = new Map();
cv.addEventListener('pointerdown', e => {
  wakeAudio(); pos(e); if (e.pointerType === 'touch' && !isTouch) { isTouch = true; document.body.classList.add('touch'); } document.activeElement?.blur?.(); cv.setPointerCapture(e.pointerId);
  if (ed.on) { fingers.set(e.pointerId, 1); const [x, y] = cellAt(e.clientX, e.clientY, e.button === 2 ? 1 : placing()); if (fingers.size > 1) { if (ed.drag) undo(); ed.drag = 0; pan = [e.clientX, e.clientY, ed.x, ed.y]; } else if (e.button === 1 || e.altKey) pan = [e.clientX, e.clientY, ed.x, ed.y]; else { ed.drag = e.button === 2 ? 2 : 1; ed.last = key(x, y); ed.hover = [x, y]; act(x, y, true, e.button === 2); } return; }
  if (e.button === 2) mouse.r = true; else if (!isTouch) mouse.l = true;
});
cv.addEventListener('pointermove', e => { pos(e); if (!ed.on) return; if (pan) { ed.x = pan[2] - (e.clientX - pan[0]) / bz(); ed.y = pan[3] - (e.clientY - pan[1]) / bz(); return; } const [x, y] = cellAt(e.clientX, e.clientY, ed.drag === 2 ? 1 : placing()); ed.hover = [x, y]; if (ed.drag && key(x, y) !== ed.last && ed.tool !== 'setup') { ed.last = key(x, y); act(x, y, false, ed.drag === 2); } });
const up = e => { fingers.delete(e.pointerId); if (!fingers.size) pan = null; ed.drag = 0; if (e.button === 2) mouse.r = false; else mouse.l = false; }; addEventListener('pointerup', up); addEventListener('pointercancel', e => { up(e); mouse.r = mouse.l = false; });
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('wheel', e => { e.preventDefault(); cam.zoom = clamp(cam.zoom * Math.exp(-e.deltaY * .0012), .03, 2.2); }, { passive: false });
const st = $('stick'), nub = st.firstElementChild; const moveStick = e => { const r = st.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1, l = Math.max(1, Math.hypot(x, y)); stick.x = Math.abs(x) < .22 ? 0 : x / l; stick.y = Math.abs(y) < .3 ? 0 : y / l; nub.style.transform = `translate(${x / l * 42}px,${y / l * 42}px)`; };
st.onpointerdown = e => { wakeAudio(); st.setPointerCapture(e.pointerId); moveStick(e); }; st.onpointermove = e => { if (st.hasPointerCapture(e.pointerId)) moveStick(e); }; st.onpointerup = st.onpointercancel = () => { stick.x = stick.y = 0; nub.style.transform = ''; };
const padKey = { 1: 'Digit1', 2: 'Digit2', q: 'KeyQ', e: 'KeyE', fire: 'KeyF', drill: 'Space' };
$('pads').onpointerdown = e => { const k = e.target.dataset.k; if (!k) return; wakeAudio(); if (k === 'flip') return game.recover(); if (k === 'hook') return tapHook(); held[padKey[k]] = true; e.target.setPointerCapture(e.pointerId); }; $('pads').onpointerup = $('pads').onpointercancel = e => { const k = padKey[e.target.dataset.k]; if (k) held[k] = false; };
// G latches the grapple, so one hand can keep aiming and firing while you reel in. The right button still works as a hold.
let hookOn = false, hookGot = false, hookAt = 0;
function tapHook() {
  if (hookOn) return hookOn = false; if (!G.me.parts.some(p => p.id === 'grapple' && p.trig === 'auto')) return;
  hookOn = true; hookGot = false; hookAt = performance.now();
}
function readInput() {
  if (hookOn) { if (G.me.hook) hookGot = true; else if (hookGot) hookOn = false; else if (performance.now() - hookAt > 300) { hookOn = false; if (G.me.core) say('Nothing to grab', 'Point at ground or a machine within 45 m, then tap G.'); } }
  const c = G.me.ctrl, h = held; c.x = clamp((h.KeyD || h.ArrowRight ? 1 : 0) - (h.KeyA || h.ArrowLeft ? 1 : 0) + stick.x, -1, 1); c.y = clamp((h.KeyS || h.ArrowDown ? 1 : 0) - (h.KeyW || h.ArrowUp ? 1 : 0) + stick.y, -1, 1); c.r = (h.KeyE ? 1 : 0) - (h.KeyQ ? 1 : 0); c.fire = !!(mouse.l || h.KeyF); c.drill = !!h.Space; c.hook = mouse.r || hookOn;
  for (let i = 1; i <= 5; i++) c.keys['k' + i] = !!h['Digit' + i];
  if (isTouch) { const f = G.me.foe, d = c.x || G.me.vx < -1 ? Math.sign(c.x || -1) : 1; c.tx = f ? f.x : G.me.x + d * 20; c.ty = f ? f.y : G.me.y - (c.hook ? 18 : 2); } else { c.tx = worldX(mouse.x); c.ty = worldY(mouse.y); }
}

// --- sheets: journal and menu ---
function openSheet(html) { clearKeys(); mouse.l = mouse.r = false; $('toasts').replaceChildren(); sheet = $('sheet'); sheet.innerHTML = `<div>${html}</div>`; sheet.hidden = false; sheet.scrollTop = 0; const x = sheet.querySelector('[data-x]'); if (x) { x.onclick = closeSheet; x.focus(); } }
function closeSheet() { sheet.hidden = true; sheet = null; }
function openJournal() {
  const me = G.me, cs = { ...S.st, places: S.places, heat: heat() };
  const where = p => { const [x, y] = placePos(p), dx = x - me.x, dy = y - me.y; return [Math.abs(dx) > 20 ? `${Math.abs(dx) | 0} m ${dx > 0 ? 'east' : 'west'}` : '', Math.abs(dy) > 20 ? `${Math.abs(dy) | 0} m ${dy > 0 ? 'down' : 'up'}` : ''].filter(Boolean).join(', ') || 'Right here'; };
  openSheet(`<header><h2>Journal</h2><button data-x class="go">Back to it</button></header><canvas id="atlas" aria-label="Map of the world"></canvas>
    ${S.creative ? `<h3>Playground</h3><div class="row"><button id="pGod" class="${G.god ? 'on' : ''}">Unbreakable</button><button id="pWild" class="${G.wild ? 'on' : ''}">Wild enemies</button><select id="pFoe" aria-label="Enemy" style="width:190px">${Object.entries(FOES).map(([k, f]) => `<option value="${k}">${f.n}</option>`).join('')}</select><button id="pSpawn">Summon it</button><button id="pRival">Fight my own machine</button></div>` : ''}
    <h3>Places${heat() ? ` · Heat ${heat()}` : ''}</h3>${canHeat() ? `<div class="row"><button id="heat" class="go">Raise the heat to ${heat() + 1}</button></div>` : ''}<div class="grid">${PLACES.map(p => { const got = S.places[p.id]; return `<div class="cell"><b>${p.n}</b><small>${taken(p) ? 'Found' : p.boss && !beaten(p.id) ? `Guarded by ${FOES[p.boss].n}` : got ? 'Crate sealed again' : 'Not found yet'}. ${where(p)}</small>${got || S.creative ? `<br><button data-go="${p.id}">Travel</button>` : ''}</div>`; }).join('')}</div>
    <h3>Feats</h3><div class="grid">${FEATS.map(f => { const done = S.done.includes(f.id), v = Math.min(f.goal, f.v(cs)); return `<div class="cell${done ? ' done' : ''}"><b>${f.n}</b>${f.t}<br><small>${featPrize(f)}</small>${done ? '' : `<div class="prog"><b style="width:${v / f.goal * 100}%"></b></div>`}</div>`; }).join('')}</div>`);
  drawAtlas(); const q = id => $(id); if (q('heat')) q('heat').onclick = () => { game.heatUp(); closeSheet(); save(); }; if (S.creative) { q('pGod').onclick = e => { G.god = !G.god; e.target.classList.toggle('on', G.god); }; q('pWild').onclick = e => { G.wild = !G.wild; e.target.classList.toggle('on', G.wild); }; q('pSpawn').onclick = () => { const k = q('pFoe').value; game.spawn(k, me.x + 42, FOES[k].ai === 'fly' ? me.y - 14 : Math.min(0, surfaceY(me.x + 42)) - 4); closeSheet(); }; q('pRival').onclick = () => { game.rival(S.bp); closeSheet(); say('Rival incoming', 'It is exactly as good as you made it.'); }; }
  sheet.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { if (!game.canBuild()) return say('Not now', 'You cannot travel in the middle of a fight.'); game.travel(b.dataset.go); snapCam(); closeSheet(); save(); });
}
function drawAtlas() { // the whole world, with height squashed so the moon fits
  const c = $('atlas'), w = c.clientWidth, h = c.clientHeight; c.width = w * DPR; c.height = h * DPR; const g = c.getContext('2d'); g.scale(DPR, DPR); const X = x => (x + 2100 * WX) / (4100 * WX) * w, Y = y => h * .66 + Math.sign(y) * Math.pow(Math.abs(y) / (1900 * WY), .55) * h * (y > 0 ? .7 : .53);
  const s = g.createLinearGradient(0, 0, 0, h * .66); s.addColorStop(0, '#171236'); s.addColorStop(.55, '#3f8fd6'); s.addColorStop(1, '#cdeefb'); g.fillStyle = s; g.fillRect(0, 0, w, h); g.fillStyle = '#2f7bc4'; g.fillRect(0, Y(0), w, h);
  for (let i = 0; i < w; i += 2) { const x = i / w * 4100 * WX - 2100 * WX, y = surfaceY(x), B = BIOMES[biomeAt(x)]; g.fillStyle = B.earth; g.fillRect(i, Y(y), 2.5, h); g.fillStyle = B.top; g.fillRect(i, Y(y), 2.5, 5); } g.fillStyle = 'rgba(30,18,50,.45)'; g.fillRect(0, Y(90), w, h); g.fillStyle = '#d9d3ea'; g.beginPath(); g.arc(X(0), Y(MOON.y) - 2, 12, 0, 7); g.fill();
  g.font = '800 13px Nunito, sans-serif'; g.lineJoin = 'round'; const dot = (x, y, col, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = col; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.5; g.stroke(); };
  for (const p of PLACES) { const [x, y] = placePos(p); dot(X(x), Y(y), taken(p) ? '#fff' : '#ffd02e', 5); if (w > 640) { g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = INK; g.fillStyle = '#fff'; g.strokeText(p.n, X(x), Y(y) - 10); g.fillText(p.n, X(x), Y(y) - 10); } } dot(X(G.me.x), Y(G.me.y), '#e8503a', 7);
}
function openMenu() {
  openSheet(`<div class="card"><h2>Paused</h2><button data-x class="go">Keep going</button><button id="mMute">${store.mute ? 'Turn sound on' : 'Turn sound off'}</button><button id="mHome">Save and quit to title</button><p style="margin:0">Move with WASD or arrows, turn with Q and E, fire with the mouse or F, and hold Space to drill. Tap G to grapple and again to let go, or hold the right button. R flips you upright, T switches self-levelling, 1 to 5 run anything you wire to them, and the scroll wheel zooms.</p></div>`);
  $('mMute').onclick = e => { store.mute = !store.mute; store.set('mute', store.mute ? '1' : ''); e.target.textContent = store.mute ? 'Turn sound on' : 'Turn sound off'; }; $('mHome').onclick = () => { save(); closeSheet(); title(); };
}
$('bBuild').onclick = openBuild; $('bMap').onclick = openJournal; $('bMenu').onclick = openMenu; $('bDrive').onclick = closeBuild;

// --- title and starting ---
function title() {
  mode = 'title'; setClass('title'); const s = newSave(true); s.seed = 11; s.x = 24; game.start(s); G.god = true; cam.zoom = 1; $('toasts').replaceChildren();
  for (const [n, x, y] of [['Skylark', 22, -24], ['Balloonist', 30, -18]]) { const b = makeBody(PRESETS[n], x, y); b.show = [x - 24, y]; G.bodies.push(b); } const a = !!readSave(false), b = !!readSave(true);
  const btn = (c, has, n, d) => `<div class="two"><button class="big ${c ? '' : 'go'}" data-s="${c}">${has ? `Continue ${n.toLowerCase()}` : n}<small>${d}</small></button>${has ? `<button data-new="${c}">New</button>` : ''}</div>`;
  $('starts').innerHTML = btn(0, a, 'Adventure', 'Start with a buggy. Earn parts, beat bosses, reach the Moon.') + btn(1, b, 'Creative', 'Every part, no costs, no rules.');
  $('starts').onclick = e => { const t = e.target.closest('button'); if (!t) return; wakeAudio(); if (t.dataset.s) return play(readSave(+t.dataset.s) || newSave(!!+t.dataset.s)); if (t.dataset.sure) { const c = !!+t.dataset.new; store.wipe(slot(c)); play(newSave(c)); } else { t.dataset.sure = 1; t.textContent = 'Erase old?'; } }; snapCam();
}
const setClass = m => { document.body.className = m + (isTouch ? ' touch' : ''); };
function play(s) {
  mode = 'play'; game.start(s); setClass('play'); cam.zoom = 1; snapCam(); goalT = 0; if (S.st.far < 30 && !S.creative) say('Welcome to the wild', 'Hold D to drive. Press B to build on your machine at any time.'); else if (S.creative && S.st.parts < 12) say('Anything goes', 'Press B and start building, or load a starter idea.');
}
function snapCam() { cam.x = G.me.x; cam.y = G.me.y - 3; cam.z = cam.want; }

// --- loop ---
let goalT = 0, saveT = 12, lastT = 0, acc = 0;
let radarT = 0;
function radar(dt) { // underground only: the rock around you, 2 m a pixel, so tunnels read through the dark
  const me = G.me, c = $('radar'), under = me.y > surfaceY(me.x) + 3; c.hidden = !under; if (!under || (radarT -= dt) > 0) return; radarT = .2;
  const w = c.width, h = c.height, k = 2, g = c.getContext('2d'), img = g.createImageData(w, h), px = new Uint32Array(img.data.buffer);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px[j * w + i] = density(me.x + (i - w / 2) * k, me.y + (j - h / 2) * k) > 0 ? 0xff47283b : 0xffe8dccf; // ABGR
  g.putImageData(img, 0, 0);
  const dot = (x, y, col, r, pin) => { let sx = w / 2 + (x - me.x) / k, sy = h / 2 + (y - me.y) / k; if (pin) { sx = clamp(sx, r, w - r); sy = clamp(sy, r, h - r); } else if (sx < 0 || sy < 0 || sx > w || sy > h) return; g.beginPath(); g.arc(sx, sy, r, 0, 7); g.fillStyle = col; g.fill(); };
  for (const b of G.bodies) if (b.team === 1 && b.core && !b.gone) dot(b.x, b.y, '#e8503a', 1.6);
  for (const p of PLACES) if (!taken(p) || p.hollow) { const [x, y] = placePos(p); dot(x, y, '#ffd02e', 2.2, !taken(p)); }
  dot(me.x, me.y, '#2f7de1', 2.2);
}
function hud(dt) {
  radar(dt);
  const me = G.me; $('scrap').textContent = S.creative ? 'Creative' : Math.floor(S.scrap); $('gain').textContent = game.gain && !S.creative ? `+${game.gain}` : ''; $('hp').style.width = clamp(me.core ? me.core.hp / PARTS.core.hp * 100 : 0, 0, 100) + '%'; $('en').style.width = me.e / me.cap * 100 + '%';
  const alt = me.y < surfaceY(me.x) + 3 ? `${Math.max(0, -me.y) | 0} m high` : `${me.y - surfaceY(me.x) | 0} m deep`; $('read').textContent = `${Math.hypot(me.vx, me.vy) | 0} m/s, ${alt}`;
  if ((goalT -= dt) > 0) return; goalT = .5; const cs = { ...S.st, places: S.places, heat: heat(), air: game.airT || 0 };
  $('goals').innerHTML = S.creative ? '' : [...FEATS.filter(f => !S.done.includes(f.id)).map(f => `<li>${f.t}<small>${featPrize(f, '', ' and ')}</small><div class="prog"><b style="width:${Math.min(100, f.v(cs) / f.goal * 100)}%"></b></div></li>`),
    ...PLACES.filter(p => S.won && !taken(p)).map(p => `<li>Take ${p.n}<small>${p.prize * (1 + heat())} scrap</small></li>`), ...canHeat() ? ['<li>Raise the heat<small>Journal (M)</small></li>'] : []].slice(0, 3).join('');
  const has = id => me.parts.some(p => p.id === id), k = [['A D', 'drive']]; if (me.parts.some(p => PARTS[p.id].thrust || p.id === 'balloon')) k.push(['W S', 'up and down']); k.push(['Q E', 'tilt']); if (me.parts.some(p => PARTS[p.id].aim)) k.push(['Click or F', 'fire']); if (has('drill')) k.push(['Space', 'drill']); if (has('grapple')) k.push(['G', me.hook ? 'let go' : 'grapple']); for (let i = 1; i <= 5; i++) { const q = me.parts.find(p => p.trig === 'k' + i); if (q) k.push([i, PARTS[q.id].n.toLowerCase()]); } k.push(['R', 'flip upright'], ['T', me.level ? 'steady on' : 'steady off']); $('keys').innerHTML = k.map(([a, b]) => `<b>${a}</b> ${b}`).join(' &nbsp; ');
}
function frame(t) {
  requestAnimationFrame(frame); const dt = Math.min(.05, (t - lastT) / 1000 || 0); lastT = t;
  if (ed.on) { const v = dt * 14; ed.x += ((held.KeyD || held.ArrowRight ? 1 : 0) - (held.KeyA || held.ArrowLeft ? 1 : 0)) * v; ed.y += ((held.KeyS || held.ArrowDown ? 1 : 0) - (held.KeyW || held.ArrowUp ? 1 : 0)) * v; }
  if (!ed.on && !sheet) {
    if (mode === 'play') readInput(); acc += dt; let n = 0; while (acc >= 1 / 60 && n++ < 3) { if (mode === 'title') demo(); game.update(1 / 60); acc -= 1 / 60; } if (acc > .1) acc = 0;
    const me = G.me, sp = Math.hypot(me.vx, me.vy), wide = mode === 'title' ? 38 : 44 + me.r * 2.4 + Math.min(34, sp * .7); cam.want = clamp(Math.max(W, H * 1.2) / wide * cam.zoom, .5, 60); const k = 1 - Math.exp(-dt * 1.6); cam.z += (cam.want - cam.z) * k; const f = 1 - Math.exp(-dt * 6), ox = mode === 'title' ? (W > 820 ? -9 : 0) : clamp(me.vx * .35, -12, 12), oy = mode === 'title' ? (W > 820 ? -7 : -10) : clamp(me.vy * .25, -9, 9) - 2; cam.x += (me.x + ox - cam.x) * f; cam.y += (me.y + oy - cam.y) * f; cam.x += me.vx * dt * (1 - f); cam.y += me.vy * dt * (1 - f);
    if (mode === 'play') { hud(dt); if ((saveT -= dt) < 0) { saveT = 12; save(); } } if (engine) { const on = mode === 'play' && !store.mute ? me.parts.some(p => PARTS[p.id].thrust && p.on) ? .07 : me.wheels.length && me.ctrl.x ? .045 : .012 : 0; engine.g.gain.setTargetAtTime(on, ac.currentTime, .1); engine.o.frequency.setTargetAtTime(42 + sp * 2.2, ac.currentTime, .1); }
  } else if (engine) engine.g.gain.setTargetAtTime(0, ac.currentTime, .05);
  if (sheet) return; if (!ed.on) drawWorld(dt, false, mode === 'title'); else { drawWorld(dt, true); drawBuild(); }
}
function demo() { // the title screen: a parade that never ends
  const c = G.me.ctrl; c.x = G.me.x > 150 ? 0 : .3; if (G.me.x > 150) { game.deploy(24, surfaceY(24) - 3); snapCam(); }
  for (const b of G.bodies) if (b.show) { b.vx += (G.me.x + b.show[0] - b.x - (b.vx - G.me.vx) * 2) * .03; b.vy += (surfaceY(b.x) + b.show[1] + 7 + Math.sin(G.t + b.show[0]) * 1.5 - b.y - b.vy * 2) * .05; b.ctrl.x = 1; }
}
addEventListener('resize', () => { resize(); if (ed.on) drawPop(); }); addEventListener('pagehide', save); document.addEventListener('visibilitychange', () => { if (document.hidden) { clearKeys(); save(); } });
resize(); store.mute = store.get('mute') === '1';
window.claude?.hot?.snapshot?.(() => mode === 'play' && S ? { save: JSON.parse(JSON.stringify(game.snapshot())) } : {});
const boot = d => { title(); if (d?.save) play(d.save); requestAnimationFrame(frame); };
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data);
document.fonts?.load('900 20px "Lilita One"').then(() => sprites.clear()).catch(() => { });
