export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export function el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function fmtDur(sec) { sec = Math.round(sec); const m = Math.floor(sec / 60), s = sec % 60; return `${m}:${String(s).padStart(2, '0')}`; }
export function fmtMB(b) { return (b / 1048576).toFixed(1) + ' Mo'; }
export function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}
// Place le toast juste au-dessus de la barre d'onglets (mesurée), sans jamais la recouvrir.
export function placeToast(t) {
  const tabs = document.querySelector('.tabs');
  const top = tabs ? tabs.getBoundingClientRect().top : window.innerHeight;
  t.style.bottom = Math.max(8, Math.round(window.innerHeight - top + 10)) + 'px';
}
let toastT;
export function toast(msg, kind = 'ok') {
  let t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.className = 'show ' + kind; t.textContent = msg;
  placeToast(t);
  clearTimeout(toastT); toastT = setTimeout(() => (t.className = ''), 3800);
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const baseUrl = (p) => new URL(p, document.baseURI).href;
