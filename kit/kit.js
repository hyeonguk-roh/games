// Small helpers shared by the newer games.
const K = {
  // Day 1 = 2026-12-05 local date, same as Tally.
  day(d = new Date()) { return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2026, 11, 5)) / 864e5) + 1; },
  rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; },
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  // Records a score; returns true if it beat the stored best. lower=true for times.
  best(k, v, lower = false) { const b = K.get(k, null); if (b === null || (lower ? v < b : v > b)) { K.set(k, v); return true; } return false; },
  toast(msg) { const t = document.createElement("div"); t.className = "toast"; t.textContent = msg; document.body.append(t); setTimeout(() => t.remove(), 1800); },
  async share(text) {
    if (navigator.share && matchMedia("(pointer:coarse)").matches) { try { await navigator.share({text}); return; } catch {} }
    try { await navigator.clipboard.writeText(text); K.toast("Copied. Paste it anywhere."); } catch { K.toast("Couldn't copy"); }
  },
  time(s) { s = Math.floor(s); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); },
  shuffle(a, r = Math.random) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; },
};
if (typeof module !== "undefined") module.exports = K;
