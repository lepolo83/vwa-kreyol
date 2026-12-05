import { esc, toast, download } from '../lib/util.js';
import { getSetting } from '../db.js';
import { generate } from '../engine.js';
import { listVoices } from '../voicestore.js';
import { playSamples, stopPlayback } from '../audio.js';
import { loadDictionary, saveDictionary, defaultsFor } from '../dictstore.js';
import { t, t2, L, getLang } from '../i18n.js';

export async function mount(root) {
  const prefs = await getSetting('genprefs', {});
  let lang = prefs.lang || getLang();
  let dict = await loadDictionary(lang);
  root.innerHTML = `
  <section class="card">
    <h2>${L('dict.title')}</h2>
    <p class="muted">${t('dict.intro')}</p>
    <div class="seg" role="group" id="lang" style="margin-bottom:12px"><button data-l="ht">Kreyòl</button><button data-l="fr">Français</button></div>
    <div class="grid2">
      <div><label for="from">${L('dict.from')}</label><input id="from" type="text" autocomplete="off"></div>
      <div><label for="to">${L('dict.to')}</label><input id="to" type="text" autocomplete="off"></div>
    </div>
    <div class="row" style="margin-top:10px">
      <button class="btn" id="try">🔊 ${t('common.listen')}</button>
      <button class="btn primary" id="add">➕ ${t('common.add')}</button>
    </div>
  </section>
  <section class="card">
    <div class="row sp"><h3 style="margin:0">${t('dict.list')} <span id="n" class="pill"></span></h3>
      <div class="row"><button class="btn small" id="exp">⬇️ ${t('dict.export')}</button><label class="btn small" style="margin:0">⬆️ ${t('dict.import')}<input id="imp" type="file" accept=".json,application/json" hidden></label><button class="btn small" id="reset">↺ ${t('dict.reset')}</button></div></div>
    <div class="list" id="list" style="margin-top:10px"></div>
  </section>`;
  const S = (id) => root.querySelector('#' + id);
  const save = () => saveDictionary(lang, dict);
  const render = () => {
    S('lang').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.l === lang));
    S('from').placeholder = lang === 'fr' ? 'ex. Caracol' : 'ex. Lepolo'; S('to').placeholder = S('from').placeholder;
    S('n').textContent = dict.length;
    S('list').innerHTML = dict.length ? dict.map((e, i) => `<div class="item"><div class="t"><b>${esc(e.from)}</b><small>→ ${esc(e.to)}</small></div>
      <button class="btn small" data-a="hear" data-i="${i}">🔊</button><button class="btn small" data-a="edit" data-i="${i}">✏️</button><button class="btn small danger" data-a="del" data-i="${i}">🗑️</button></div>`).join('')
      : `<p class="muted">${t('dict.empty')}</p>`;
  };
  S('lang').onclick = async (e) => {
    const b = e.target.closest('button'); if (!b || b.dataset.l === lang) return;
    lang = b.dataset.l; dict = await loadDictionary(lang); render();
  };
  async function hear(text) {
    const voices = await listVoices();
    const p = await getSetting('genprefs', {});
    const cand = voices.filter((v) => v.installed && v.lang === lang);
    const v = cand.find((x) => x.id === p.voices?.[lang]) || cand[0];
    if (!v) { toast(t('dict.needvoice'), 'bad'); return; }
    try {
      toast(t('dict.gen'));
      const r = await generate(text, { voiceId: v.id, speed: p.speed ?? 1, expressivity: p.expr ?? 0.5, pause: 0.2, speaker: p.speakers?.[v.id] || 0, dictionary: [] });
      await playSamples(r.samples, r.sampleRate);
    } catch (e) { toast(t('common.error') + ': ' + e.message, 'bad'); }
  }
  S('try').onclick = () => { const x = S('to').value.trim() || S('from').value.trim(); if (x) hear(x); else toast(t('dict.write'), 'bad'); };
  S('add').onclick = () => {
    const from = S('from').value.trim(), to = S('to').value.trim();
    if (!from || !to) { toast(t('dict.fill'), 'bad'); return; }
    const i = dict.findIndex((e) => e.from.toLowerCase() === from.toLowerCase());
    if (i >= 0) dict[i] = { from, to }; else dict.unshift({ from, to });
    save(); render(); S('from').value = ''; S('to').value = ''; toast(t('dict.added'));
  };
  S('list').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return; const i = +b.dataset.i;
    if (b.dataset.a === 'hear') hear(dict[i].to);
    if (b.dataset.a === 'del') { dict.splice(i, 1); save(); render(); }
    if (b.dataset.a === 'edit') { S('from').value = dict[i].from; S('to').value = dict[i].to; S('to').focus(); }
  };
  S('exp').onclick = () => download(new Blob([JSON.stringify({ app: 'vwa-kreyol', version: 2, lang, entries: dict }, null, 2)], { type: 'application/json' }), `vwa-kreyol-dictionnaire-${lang}.json`);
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
      save(); render(); toast(t('dict.imported', { n }));
    } catch { toast(t('dict.badjson'), 'bad'); }
    e.target.value = '';
  };
  S('reset').onclick = () => { if (confirm(t2('dict.confirmreset'))) { dict = defaultsFor(lang).map((e) => ({ ...e })); save(); render(); } };
  render();
  return () => stopPlayback();
}
