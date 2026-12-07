// Tiny synth sound effects (no audio files). SFX.play("coin") etc. Muted state is saved.
const SFX = (() => {
  let ctx = null, master = null, muted = localStorage.getItem("sfx-muted") === "1";
  const init = () => { if (ctx) return; const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ctx = new C(); master = ctx.createGain(); master.gain.value = .35; master.connect(ctx.destination); };
  addEventListener("pointerdown", init, {once: true}); addEventListener("keydown", init, {once: true});
  function tone(f0, f1, dur, type = "square", vol = .3, delay = 0) {
    if (muted || !ctx) return; if (ctx.state === "suspended") ctx.resume();
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g).connect(master); o.start(t); o.stop(t + dur + .02);
  }
  function noise(dur, vol = .3, hp = 800) {
    if (muted || !ctx) return; const n = ctx.sampleRate * dur, buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = "highpass"; f.frequency.value = hp; g.gain.value = vol;
    s.buffer = buf; s.connect(f).connect(g).connect(master); s.start();
  }
  const lib = {
    click: () => tone(520 + Math.random() * 80, 300, .06, "triangle", .25),
    coin: () => { tone(988, 988, .05, "square", .12); tone(1319, 1319, .12, "square", .12, .05); },
    buy: () => { tone(440, 880, .09, "triangle", .25); tone(660, 1320, .12, "triangle", .2, .06); },
    up: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, .12, "triangle", .2, i * .07)),
    jump: () => tone(300, 620, .12, "square", .12),
    land: () => noise(.06, .15, 400),
    stomp: () => { tone(200, 60, .12, "square", .25); noise(.08, .2); },
    hurt: () => { tone(300, 80, .25, "sawtooth", .25); noise(.15, .2, 300); },
    spring: () => tone(200, 900, .2, "sine", .3),
    win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f, .16, "square", .12, i * .08)),
    pop: () => tone(900, 200, .08, "sine", .3),
    capture: () => { tone(330, 660, .18, "triangle", .25); tone(495, 990, .22, "triangle", .18, .05); },
    die: () => { tone(400, 50, .5, "sawtooth", .25); noise(.3, .2, 200); },
    tick: () => tone(1200, 1200, .02, "square", .05),
  };
  // Adds a small Sound on/off button next to the "All games" link (kit pages with a .top bar).
  function mount() {
    const top = document.querySelector(".top"); if (!top || top.querySelector(".sfx-btn")) return;
    const b = document.createElement("button"); b.className = "sfx-btn"; b.type = "button";
    const paint = () => { b.textContent = muted ? "Sound off" : "Sound on"; b.setAttribute("aria-pressed", String(!muted)); };
    b.style.cssText = "font:500 .8rem Rubik,sans-serif;background:none;border:1px solid var(--line,#ccc);color:var(--dim,#666);border-radius:99px;padding:.2rem .7rem;cursor:pointer;margin-left:auto";
    b.onclick = () => { muted = !muted; try { localStorage.setItem("sfx-muted", muted ? "1" : "0"); } catch {} paint(); };
    paint(); top.insertBefore(b, top.lastElementChild);
  }
  return {mount, play(n) { try { lib[n]?.(); } catch {} }, get muted() { return muted; }, toggle() { muted = !muted; localStorage.setItem("sfx-muted", muted ? "1" : "0"); return muted; }};
})();
