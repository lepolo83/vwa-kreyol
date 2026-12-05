import { esc, toast, fmtMB } from '../lib/util.js';
import { isBaseModelInstalled, removeBaseModel, listCustomVoices, importCustomVoice, removeCustomVoice, BASE_MODEL } from '../engine.js';

export async function mount(root) {
  const render = async () => {
    const base = await isBaseModelInstalled();
    const custom = await listCustomVoices();
    root.innerHTML = `
    <section class="card">
      <h2>Vwa mwen yo <small class="fr">Mes voix</small></h2>
      <div class="list">
        <div class="item"><div class="t"><b>Vwa debaz — Meta MMS kreyòl</b><small>${base ? '✅ Enstale · ' + fmtMB(BASE_MODEL.size) + ' · fonksyone san entènèt' : '⬇️ Pa telechaje (ale nan Jenere)'} · lisans CC-BY-NC</small></div>
          ${base ? '<button class="btn small danger" id="rmbase">🗑️</button>' : ''}</div>
        ${custom.map((v) => `<div class="item"><div class="t"><b>${esc(v.name)}</b><small>Vwa pèsonèl · ${v.sampleRate} Hz · ${fmtMB(v.size)}</small></div><button class="btn small danger" data-rm="${v.id}">🗑️</button></div>`).join('')}
      </div>
    </section>
    <section class="card">
      <h3>Enpòte vwa mwen <small class="fr">Importer ma voix (modèle entraîné)</small></h3>
      <p class="muted">Chwazi de fichye ki soti nan Colab la : <code>.onnx</code> ak <code>.onnx.json</code> (ou chwazi yo ansanm). <span class="fr">Choisissez les deux fichiers produits par le notebook Colab (vous pouvez les sélectionner ensemble).</span></p>
      <div class="grid2"><div><label for="vname">Non vwa a <span class="fr">Nom de la voix</span></label><input id="vname" type="text" placeholder="Vwa mwen" value="Vwa mwen"></div></div>
      <div class="row" style="margin-top:10px"><label class="btn primary" style="margin:0">📂 Enpòte vwa mwen<input id="files" type="file" accept=".onnx,.json" multiple hidden></label></div>
      <p class="muted" id="st"></p>
    </section>`;
    root.querySelector('#rmbase')?.addEventListener('click', async () => { if (confirm('Efase vwa debaz la ? Ou pral dwe telechaje l ankò. / Supprimer ?')) { await removeBaseModel(); render(); } });
    root.querySelectorAll('[data-rm]').forEach((b) => b.addEventListener('click', async () => { if (confirm('Efase vwa sa a ? / Supprimer cette voix ?')) { await removeCustomVoice(b.dataset.rm); render(); } }));
    const pendingKey = '__pending';
    root.querySelector('#files').addEventListener('change', async (e) => {
      const st = root.querySelector('#st');
      const fs = [...e.target.files];
      const onnx = fs.find((f) => /\.onnx$/i.test(f.name)) || window[pendingKey]?.onnx;
      const json = fs.find((f) => /\.json$/i.test(f.name)) || window[pendingKey]?.json;
      if (!onnx || !json) {
        window[pendingKey] = { onnx, json };
        st.textContent = `Gen ${onnx ? '.onnx' : ''}${json ? '.json' : ''} — chwazi lòt fichye a tou. / Il manque le ${onnx ? '.onnx.json' : '.onnx'}.`; return;
      }
      window[pendingKey] = null; st.textContent = 'Ap enpòte… / Import en cours…';
      try {
        await importCustomVoice(root.querySelector('#vname').value.trim() || 'Vwa mwen', onnx, json);
        toast('Vwa a enpòte! Chwazi l nan Jenere. / Voix importée !'); render();
      } catch (err) { console.error(err); st.textContent = 'Erè: ' + err.message; toast('Enpòtasyon echwe', 'bad'); }
    });
  };
  await render();
}
