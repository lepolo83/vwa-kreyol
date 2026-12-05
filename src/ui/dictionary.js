import { esc, toast, download } from '../lib/util.js';
import { getSetting, setSetting } from '../db.js';
import { isBaseModelInstalled, generate } from '../engine.js';
import { playSamples, stopPlayback } from '../audio.js';
import { loadDictionary } from './generator.js';
import { DEFAULT_ENTRIES } from '../lib/pronounce.js';

export async function mount(root) {
  let dict = await loadDictionary();
  root.innerHTML = `
  <section class="card">
    <h2>Aprann pwononsyasyon <small class="fr">Dictionnaire de prononciation</small></h2>
    <p class="muted">Ekri mo a jan l ekri, epi jan w vle l pwononse. Sa a aplike otomatikman anvan sentèz la.
      <span class="fr">Écrivez le mot tel qu'il s'écrit, puis comment vous voulez l'entendre (réécriture phonétique). Appliqué automatiquement avant la synthèse.</span></p>
    <div class="grid2">
      <div><label for="from">Mo jan l ekri <span class="fr">Mot écrit</span></label><input id="from" type="text" autocomplete="off" placeholder="ex. Lepolo"></div>
      <div><label for="to">Jan pou l di l <span class="fr">Façon de le dire</span></label><input id="to" type="text" autocomplete="off" placeholder="ex. Lepolo"></div>
    </div>
    <div class="row" style="margin-top:10px">
      <button class="btn" id="try">🔊 Tande</button>
      <button class="btn primary" id="add">➕ Ajoute</button>
    </div>
  </section>
  <section class="card">
    <div class="row sp"><h3 style="margin:0">Lis mo yo <span id="n" class="pill"></span></h3>
      <div class="row"><button class="btn small" id="exp">⬇️ Ekspòte JSON</button><label class="btn small" style="margin:0">⬆️ Enpòte JSON<input id="imp" type="file" accept=".json,application/json" hidden></label><button class="btn small" id="reset">↺ Default</button></div></div>
    <div class="list" id="list" style="margin-top:10px"></div>
  </section>`;
  const S = (id) => root.querySelector('#' + id);
  const save = () => setSetting('dict', dict);
  const render = () => {
    S('n').textContent = dict.length;
    S('list').innerHTML = dict.length ? dict.map((e, i) => `<div class="item"><div class="t"><b>${esc(e.from)}</b><small>→ ${esc(e.to)}</small></div>
      <button class="btn small" data-a="hear" data-i="${i}">🔊</button><button class="btn small" data-a="edit" data-i="${i}">✏️</button><button class="btn small danger" data-a="del" data-i="${i}">🗑️</button></div>`).join('')
      : '<p class="muted">Poko gen mo. / Aucune entrée.</p>';
  };
  async function hear(text) {
    if (!(await isBaseModelInstalled())) { toast('Telechaje vwa a nan Jenere anvan. / Téléchargez d\'abord la voix (onglet Jenere).', 'bad'); return; }
    const prefs = await getSetting('genprefs', { voice: 'base', speed: 1, expr: 0.5, pause: 0.3 });
    try {
      toast('Ap jenere… / Génération…');
      const r = await generate(text, { voiceId: prefs.voice, speed: prefs.speed, expressivity: prefs.expr, pause: 0.2, dictionary: [] });
      await playSamples(r.samples, r.sampleRate);
    } catch (e) { toast('Erè: ' + e.message, 'bad'); }
  }
  S('try').onclick = () => { const t = S('to').value.trim() || S('from').value.trim(); if (t) hear(t); else toast('Ekri yon bagay / Écrivez quelque chose', 'bad'); };
  S('add').onclick = () => {
    const from = S('from').value.trim(), to = S('to').value.trim();
    if (!from || !to) { toast('Ranpli de chan yo / Remplissez les deux champs', 'bad'); return; }
    const i = dict.findIndex((e) => e.from.toLowerCase() === from.toLowerCase());
    if (i >= 0) dict[i] = { from, to }; else dict.unshift({ from, to });
    save(); render(); S('from').value = ''; S('to').value = ''; toast('Ajoute / Ajouté');
  };
  S('list').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return; const i = +b.dataset.i;
    if (b.dataset.a === 'hear') hear(dict[i].to);
    if (b.dataset.a === 'del') { dict.splice(i, 1); save(); render(); }
    if (b.dataset.a === 'edit') { S('from').value = dict[i].from; S('to').value = dict[i].to; S('to').focus(); }
  };
  S('exp').onclick = () => download(new Blob([JSON.stringify({ app: 'vwa-kreyol', version: 1, entries: dict }, null, 2)], { type: 'application/json' }), 'vwa-kreyol-dictionnaire.json');
  S('imp').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const j = JSON.parse(await f.text());
      const arr = Array.isArray(j) ? j : j.entries;
      if (!Array.isArray(arr)) throw new Error('format');
      let n = 0;
      for (const x of arr) if (x && typeof x.from === 'string' && typeof x.to === 'string') {
        const i = dict.findIndex((d) => d.from.toLowerCase() === x.from.toLowerCase());
        if (i >= 0) dict[i] = { from: x.from, to: x.to }; else dict.push({ from: x.from, to: x.to }); n++;
      }
      save(); render(); toast(`${n} antre enpòte / importées`);
    } catch { toast('Fichye JSON pa bon / Fichier JSON invalide', 'bad'); }
    e.target.value = '';
  };
  S('reset').onclick = () => { if (confirm('Retounen nan lis default la ? / Revenir à la liste par défaut ?')) { dict = [...DEFAULT_ENTRIES]; save(); render(); } };
  render();
  return () => stopPlayback();
}
