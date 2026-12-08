import { esc, toast, fmtMB, download } from '../lib/util.js';
import { downloadBaseModel, importCustomVoice, generate } from '../engine.js';
import { listVoices, installCatalogVoice, removeVoice, exportVoices, importVoices, sampleUrl } from '../voicestore.js';
import { playSamples, stopPlayback } from '../audio.js';
import { t, t2, L } from '../i18n.js';
import { isBlocked } from '../lib/dlcheck.js';

export async function mount(root) {
  let audioEl = null;
  const stopAll = () => { stopPlayback(); try { audioEl?.pause(); } catch { /* ignore */ } audioEl = null; };

  const render = async () => {
    const voices = await listVoices();
    const card = (v) => {
      const lic = v.license;
      const gender = v.gender ? (v.gender === 'F' ? t('vo.female') : v.gender === 'M' ? t('vo.male') : v.gender === 'multi' ? t('vo.multi') : `${t('vo.female')} + ${t('vo.male')}`) : '';
      return `<div class="vcard ${v.installed ? 'on' : ''}" data-id="${esc(v.id)}">
        <div class="row sp"><b>${esc(v.name)}</b>${v.kind === 'custom' ? `<span class="pill done">Vwa mwen · Ma voix</span>` : ''}<span class="pill ${v.installed ? 'done' : ''}">${v.installed ? t('vo.installed') : t('vo.notinstalled')}</span></div>
        <div class="meta">${gender ? gender + ' · ' : ''}${v.speakers > 1 ? t('vo.speakers', { n: v.speakers }) + ' · ' : ''}${t('vo.size')} : ${v.size ? fmtMB(v.size) : '—'} · ${v.sampleRate} Hz</div>
        <div class="meta">${t('vo.license')} : ${lic.url ? `<a href="${esc(lic.url)}" target="_blank" rel="noopener">${esc(lic.name)}</a>` : esc(lic.name)}${v.installed && v.kind !== 'custom' ? ' · 🔒' : ''}</div>
        <div class="row">
          <button class="btn small" data-a="listen">🔊 ${t('vo.listen')}</button>
          ${v.installed ? `<button class="btn small danger" data-a="del">🗑️ ${t('vo.del')}</button>` :`<button class="btn small primary" data-a="dl">⬇️ ${t('vo.dl')} (${fmtMB(v.size)})</button>`}
        </div>
        <div class="bar hidden"><i></i></div><small class="muted st"></small>
      </div>`;
    };
    const sec = (lang, key) => `<section class="card"><h2>${L(key)}</h2><div class="list">${voices.filter((v) => v.lang === lang).map(card).join('') || ''}</div></section>`;
    root.innerHTML = `
      <section class="card"><h2>${L('vo.title')}</h2><p class="muted">🔒 ${t('vo.intro')}</p></section>
      ${sec('ht', 'vo.sec.ht')}${sec('fr', 'vo.sec.fr')}
      <section class="card">
        <h3>${L('vo.import.title')}</h3>
        <p class="muted">${t('vo.import.text')}</p>
        <div class="grid2">
          <div><label for="vname">${t('vo.import.name')}</label><input id="vname" type="text" value="Vwa mwen"></div>
          <div><label for="vlang">${t('vo.import.lang')}</label><select id="vlang"><option value="">Auto</option><option value="ht">Kreyòl</option><option value="fr">Français</option></select></div>
        </div>
        <div class="row" style="margin-top:10px"><label class="btn primary" style="margin:0">📂 ${t('vo.import.btn')}<input id="files" type="file" accept=".onnx,.json" multiple hidden></label></div>
        <p class="muted" id="st"></p>
      </section>
      <section class="card">
        <h3>${L('vo.export.title')}</h3><p class="muted">${t('vo.export.text')}</p>
        <div class="row"><button class="btn" id="exp">⬆️ ${t('vo.export.btn')}</button><label class="btn" style="margin:0">⬇️ ${t('vo.importall.btn')}<input id="impall" type="file" accept=".zip,application/zip" hidden></label></div>
        <p class="muted" id="st2"></p>
      </section>`;
    wire();
  };

  const wire = () => {
    root.querySelectorAll('.vcard').forEach((c) => c.addEventListener('click', async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const id = c.dataset.id; const bar = c.querySelector('.bar'); const st = c.querySelector('.st');
      const voices = await listVoices(); const v = voices.find((x) => x.id === id);
      if (b.dataset.a === 'del') { if (confirm(t2('vo.confirmdel'))) { await removeVoice(id); render(); } return; }
      if (b.dataset.a === 'dl') {
        b.disabled = true; bar.classList.remove('hidden');
        const prog = (g, tot) => { bar.firstElementChild.style.width = (100 * g / tot) + '%'; st.textContent = `${fmtMB(g)} / ${fmtMB(tot)}${g >= tot ? ' · ' + t('vo.verify') : ''}`; };
        try { if (id === 'base') await downloadBaseModel(prog); else await installCatalogVoice(v.cat.id, prog); toast(t('gen.ready')); render(); }
        catch (err) {
          console.error(err); bar.classList.add('hidden');
          if (isBlocked(err)) { st.innerHTML = L('vo.blocked'); b.textContent = '🔄 ' + t('common.retry'); }
          else st.textContent = t('common.error') + ' : ' + err.message;
          toast(t('vo.fail'), 'bad'); b.disabled = false;
        }
        return;
      }
      if (b.dataset.a === 'listen') {
        stopAll();
        try {
          if (v.installed) {
            b.disabled = true; toast(t('dict.gen'));
            const r = await generate(t(v.lang === 'fr' ? 'vo.example.fr' : 'vo.example.ht'), { voiceId: id, pause: 0.2, dictionary: [] });
            b.disabled = false; await playSamples(r.samples, r.sampleRate);
          } else if (v.cat && navigator.onLine) { audioEl = new Audio(sampleUrl(v.cat)); await audioEl.play(); }
          else toast(t('vo.sampleoff'), 'bad');
        } catch (err) { b.disabled = false; toast(t('common.error') + ': ' + err.message, 'bad'); }
      }
    }));

    const st = root.querySelector('#st');
    let pending = { onnx: null, json: null };
    root.querySelector('#files').addEventListener('change', async (e) => {
      for (const f of e.target.files) { if (/\.onnx$/i.test(f.name)) pending.onnx = f; else if (/\.json$/i.test(f.name)) pending.json = f; }
      if (!pending.onnx || !pending.json) { st.textContent = t('vo.import.missing'); e.target.value = ''; return; }
      st.textContent = t('vo.working');
      try {
        await importCustomVoice(root.querySelector('#vname').value.trim() || 'Vwa mwen', pending.onnx, pending.json, root.querySelector('#vlang').value || undefined);
        pending = { onnx: null, json: null }; toast(t('vo.import.ok')); render();
      } catch (err) { console.error(err); st.textContent = t('common.error') + ' : ' + err.message; }
      e.target.value = '';
    });

    const st2 = root.querySelector('#st2');
    root.querySelector('#exp').onclick = async (ev) => {
      ev.target.disabled = true; st2.textContent = t('vo.working');
      try { const blob = await exportVoices(); download(blob, `vwa-kreyol-voix-${new Date().toISOString().slice(0, 10)}.zip`); st2.textContent = t('vo.export.done') + ' (' + fmtMB(blob.size) + ')'; }
      catch (err) { st2.textContent = t('common.error') + ' : ' + err.message; }
      ev.target.disabled = false;
    };
    root.querySelector('#impall').addEventListener('change', async (e) => {
      const f = e.target.files[0]; if (!f) return; st2.textContent = t('vo.working');
      try { const r = await importVoices(f, (id) => { st2.textContent = t('vo.working') + ' ' + id; }); toast(t('vo.importall.done', { a: r.added.length, s: r.skipped.length })); render(); }
      catch (err) { console.error(err); st2.textContent = t('common.error') + ' : ' + err.message; }
      e.target.value = '';
    });
  };

  await render();
  return stopAll;
}
