import { $, esc, toast, download, fmtDur, fmtMB } from '../lib/util.js';
import { getSetting, setSetting, dbSet, dbDel, dbEntries, dbGet } from '../db.js';
import { isBaseModelInstalled, downloadBaseModel, generate, listCustomVoices, BASE_MODEL } from '../engine.js';
import { playSamples, stopPlayback, toWavBlob, toMp3Blob } from '../audio.js';
import { decodeWav } from '../lib/wav.js';
import { DEFAULT_ENTRIES } from '../lib/pronounce.js';

export async function loadDictionary() {
  let d = await getSetting('dict', null);
  if (!d) { d = DEFAULT_ENTRIES; await setSetting('dict', d); }
  return d;
}

export async function mount(root) {
  const installed = await isBaseModelInstalled();
  const voices = await listCustomVoices();
  const draft = await getSetting('draft', '');
  const prefs = await getSetting('genprefs', { voice: 'base', speed: 1, expr: 0.5, pause: 0.4 });

  root.innerHTML = `
  <section class="card ${installed ? 'hidden' : ''}" id="setup">
    <h2>Premye lansman <small class="fr">Premier lancement</small></h2>
    <p>Pou fè vwa a mache san entènèt, telechaje modèl vwa a yon sèl fwa (${fmtMB(BASE_MODEL.size)}). Apre sa, l ap mache <strong>san entènèt</strong>.
      <small class="fr">Téléchargez le modèle de voix une seule fois. Ensuite tout fonctionne hors ligne. Utilisez le Wi-Fi si possible.</small></p>
    <div class="row"><button class="btn primary big" id="dl">⬇️ Telechaje vwa a</button></div>
    <div class="bar" id="dlbar" style="margin-top:12px;display:none"><i></i></div>
    <p class="muted" id="dltxt"></p>
  </section>

  <section class="card">
    <label for="txt">Tèks pou li <span class="fr">Texte à lire</span></label>
    <textarea id="txt" placeholder="Tape oswa kole tèks ou a la a… / Tapez ou collez votre texte ici…">${esc(draft)}</textarea>
    <div class="row sp" style="margin-top:6px"><small id="count" class="muted"></small><button class="btn small" id="clr" type="button">Efase / Effacer</button></div>
  </section>

  <section class="card">
    <div class="grid2">
      <div><label for="voice">Vwa <span class="fr">Voix</span></label>
        <select id="voice"><option value="base">Vwa debaz (MMS kreyòl)</option>${voices.map((v) => `<option value="${v.id}">${esc(v.name)} (vwa mwen)</option>`).join('')}</select></div>
      <div><label for="speed">Vitès <span class="fr">Vitesse</span> : <output id="o-speed"></output></label>
        <input type="range" id="speed" min="0.6" max="1.6" step="0.05"></div>
      <div><label for="expr">Ekspresivite <span class="fr">Expressivité</span> : <output id="o-expr"></output></label>
        <input type="range" id="expr" min="0" max="1" step="0.05"></div>
      <div><label for="pause">Poz ant fraz <span class="fr">Pause entre phrases</span> : <output id="o-pause"></output></label>
        <input type="range" id="pause" min="0" max="2" step="0.1"></div>
    </div>
  </section>

  <section class="card">
    <div class="row">
      <button class="btn primary big grow" id="go">🎙️ Jenere vwa a <small class="fr" style="color:inherit">Générer</small></button>
      <button class="btn danger hidden" id="cancel">Anile</button>
    </div>
    <div class="bar" id="genbar" style="margin-top:12px;display:none"><i></i></div>
    <p class="muted" id="genstat"></p>
    <div id="result" class="hidden">
      <div class="row">
        <button class="btn" id="play">▶️ Tande</button>
        <button class="btn" id="wav">⬇️ WAV</button>
        <button class="btn" id="mp3">⬇️ MP3</button>
        <span class="muted" id="rinfo"></span>
      </div>
    </div>
  </section>

  <section class="card">
    <h2>Istwa <small class="fr">Historique</small></h2>
    <div class="list" id="hist"></div>
  </section>`;

  const S = (id) => root.querySelector('#' + id);
  const txt = S('txt');
  const upCount = () => { const n = txt.value.trim() ? txt.value.trim().split(/\s+/).length : 0; S('count').textContent = `${n} mo · ${txt.value.length} karaktè`; };
  let saveT; txt.addEventListener('input', () => { upCount(); clearTimeout(saveT); saveT = setTimeout(() => setSetting('draft', txt.value), 500); });
  upCount();
  S('clr').onclick = () => { txt.value = ''; upCount(); setSetting('draft', ''); };

  // réglages
  const sp = S('speed'), ex = S('expr'), pa = S('pause'), vo = S('voice');
  sp.value = prefs.speed; ex.value = prefs.expr; pa.value = prefs.pause;
  if ([...vo.options].some((o) => o.value === prefs.voice)) vo.value = prefs.voice;
  const upOut = () => { S('o-speed').textContent = '×' + (+sp.value).toFixed(2); S('o-expr').textContent = Math.round(ex.value * 100) + ' %'; S('o-pause').textContent = (+pa.value).toFixed(1) + ' s'; setSetting('genprefs', { voice: vo.value, speed: +sp.value, expr: +ex.value, pause: +pa.value }); };
  [sp, ex, pa, vo].forEach((e) => e.addEventListener('input', upOut)); upOut();

  // téléchargement du modèle
  S('dl').onclick = async () => {
    const bar = S('dlbar'); bar.style.display = ''; S('dl').disabled = true;
    try {
      await downloadBaseModel((g, t) => { bar.firstElementChild.style.width = (100 * g / t) + '%'; S('dltxt').textContent = `${fmtMB(g)} / ${fmtMB(t)}`; });
      S('setup').classList.add('hidden'); toast('Vwa a pare! / Voix prête.');
    } catch (e) { S('dl').disabled = false; S('dltxt').textContent = 'Erè: ' + e.message + ' — eseye ankò / réessayez.'; toast('Telechajman echwe', 'bad'); }
  };

  // génération
  let last = null, ctl = null, playing = false;
  S('go').onclick = async () => {
    if (!(await isBaseModelInstalled())) { toast('Telechaje vwa a anvan / Téléchargez d\'abord la voix', 'bad'); S('setup').classList.remove('hidden'); return; }
    if (!txt.value.trim()) { toast('Ekri yon tèks anvan / Écrivez un texte', 'bad'); return; }
    stopPlayback(); S('go').disabled = true; S('cancel').classList.remove('hidden'); S('result').classList.add('hidden');
    const bar = S('genbar'); bar.style.display = ''; bar.firstElementChild.style.width = '0';
    ctl = new AbortController();
    try {
      const dictionary = await loadDictionary();
      S('genstat').textContent = 'Chajman modèl la… / Chargement du modèle…';
      const t0 = performance.now();
      const r = await generate(txt.value, {
        voiceId: vo.value, speed: +sp.value, expressivity: +ex.value, pause: +pa.value, dictionary, signal: ctl.signal,
        onProgress: (i, n, s) => { bar.firstElementChild.style.width = (100 * i / n) + '%'; S('genstat').textContent = i < n ? `Fraz ${i + 1}/${n} : ${s.slice(0, 60)}` : 'Fini / Terminé'; },
      });
      last = { samples: r.samples, sr: r.sampleRate, text: txt.value, voice: vo.options[vo.selectedIndex].text };
      const dur = r.samples.length / r.sampleRate;
      S('rinfo').textContent = `${fmtDur(dur)} · ${r.sentences.length} fraz · ${((performance.now() - t0) / 1000).toFixed(1)} s`;
      S('result').classList.remove('hidden');
      await saveHistory(last);
      renderHistory();
      play();
    } catch (e) {
      if (e.name === 'AbortError') S('genstat').textContent = 'Anile / Annulé.';
      else if (e.message === 'MODEL_MISSING') { S('setup').classList.remove('hidden'); S('genstat').textContent = 'Modèl la pa telechaje. / Modèle non téléchargé.'; }
      else { console.error(e); S('genstat').textContent = 'Erè: ' + e.message; toast('Erè nan jenerasyon an', 'bad'); }
    } finally { S('go').disabled = false; S('cancel').classList.add('hidden'); setTimeout(() => (bar.style.display = 'none'), 800); }
  };
  S('cancel').onclick = () => ctl?.abort();

  const play = async () => {
    if (!last) return;
    if (playing) { stopPlayback(); playing = false; S('play').textContent = '▶️ Tande'; return; }
    playing = true; S('play').textContent = '⏹️ Rete';
    await playSamples(last.samples, last.sr, () => { playing = false; S('play').textContent = '▶️ Tande'; });
  };
  S('play').onclick = play;
  const stamp = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  S('wav').onclick = () => last && download(toWavBlob(last.samples, last.sr), `vwa-kreyol-${stamp()}.wav`);
  S('mp3').onclick = async () => {
    if (!last) return; S('mp3').disabled = true; S('mp3').textContent = 'MP3…';
    try { download(await toMp3Blob(last.samples, last.sr), `vwa-kreyol-${stamp()}.mp3`); }
    catch (e) { toast('MP3: ' + e.message, 'bad'); }
    finally { S('mp3').disabled = false; S('mp3').textContent = '⬇️ MP3'; }
  };

  // historique
  async function saveHistory(l) {
    const id = String(Date.now());
    await dbSet('history', id, { id, text: l.text.slice(0, 4000), voice: l.voice, date: Date.now(), dur: l.samples.length / l.sr, wav: toWavBlob(l.samples, l.sr) });
    const all = (await dbEntries('history')).sort((a, b) => b[0] - a[0]);
    for (const [k] of all.slice(30)) await dbDel('history', k);
  }
  async function renderHistory() {
    const all = (await dbEntries('history')).sort((a, b) => b[0] - a[0]);
    const box = S('hist');
    if (!all.length) { box.innerHTML = '<p class="muted">Poko gen anyen. / Rien pour l\'instant.</p>'; return; }
    box.innerHTML = all.map(([k, h]) => `<div class="item" data-k="${k}"><div class="t"><b>${esc(h.text.slice(0, 70))}${h.text.length > 70 ? '…' : ''}</b><small>${new Date(h.date).toLocaleString()} · ${fmtDur(h.dur)} · ${esc(h.voice)}</small></div>
      <button class="btn small" data-a="play">▶️</button><button class="btn small" data-a="wav">⬇️</button><button class="btn small danger" data-a="del">🗑️</button></div>`).join('');
  }
  S('hist').addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const k = b.closest('.item').dataset.k; const h = await dbGet('history', k); if (!h) return;
    if (b.dataset.a === 'del') { await dbDel('history', k); renderHistory(); return; }
    if (b.dataset.a === 'wav') { download(h.wav, `vwa-kreyol-${k}.wav`); return; }
    const d = decodeWav(new Uint8Array(await h.wav.arrayBuffer()));
    last = { samples: d.samples, sr: d.sampleRate, text: h.text, voice: h.voice };
    S('result').classList.remove('hidden'); S('rinfo').textContent = fmtDur(h.dur);
    playing = false; play();
  });
  renderHistory();

  return () => { stopPlayback(); ctl?.abort(); };
}
