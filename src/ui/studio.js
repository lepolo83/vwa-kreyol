// Studio d'enregistrement : corpus de phrases -> WAV mono 22 050 Hz 16 bits -> ZIP format LJSpeech.
import corpus from '../data/corpus.json';
import { $, esc, toast, download, fmtDur } from '../lib/util.js';
import { dbGet, dbSet, dbDel, dbEntries, getSetting, setSetting } from '../db.js';
import { resample, trimSilence, analyzeRecording, floatToInt16, encodeWav, decodeWav } from '../lib/wav.js';
import { splitSentences, normalizeText } from '../lib/normalize.js';
import { makeZip } from '../lib/zip.js';
import { playSamples, stopPlayback } from '../audio.js';

const SR = 22050;
const GOAL_N = 1500, GOAL_MIN = 90;

export async function mount(root) {
  let custom = await getSetting('custom_sentences', []);
  let recs = new Map((await dbEntries('recs')).map(([k, v]) => [k, v]));
  let idx = await getSetting('studio_idx', 0);
  let filter = await getSetting('studio_filter', 'all');
  let stream = null, audioCtx = null, node = null, src = null, chunks = [], recording = false, pending = null, micRate = 48000;

  const items = () => {
    const base = corpus.map((c) => ({ id: 'c' + String(c.id).padStart(4, '0'), text: c.text, cat: c.cat }));
    const mine = custom.map((c) => ({ id: c.id, text: c.text, cat: 'Mwen' }));
    return filter === 'mine' ? mine : filter === 'todo' ? [...base, ...mine].filter((x) => !recs.has(x.id)) : [...base, ...mine];
  };

  root.innerHTML = `
  <section class="card">
    <div class="row sp"><h2 style="margin:0">Estidyo anrejistreman <small class="fr">Studio d'enregistrement</small></h2><span id="spill" class="pill"></span></div>
    <div class="grid2" style="margin-top:10px">
      <div><small>Fraz · phrases <b id="pn"></b> / ${GOAL_N}</small><div class="bar" id="b1"><i></i></div></div>
      <div><small>Minit · minutes <b id="pm"></b> / ${GOAL_MIN}</small><div class="bar" id="b2"><i></i></div></div>
    </div>
    <details style="margin-top:12px"><summary>💡 Konsèy / Conseils</summary>
      <ul class="tip"><li>Chwazi yon kote trankil, pa gen van, pa gen frijidè k ap bourike. <span class="fr">Pièce calme, sans ventilateur ni écho.</span></li>
        <li>Kenbe mikwo a menm distans (≈ 15 cm) tout tan. <span class="fr">Même distance du micro (≈ 15 cm).</span></li>
        <li>Pale ak menm ton, vwa natirèl, tankou w ap pale ak yon zanmi. <span class="fr">Même ton, voix naturelle.</span></li>
        <li>Li fraz la nan tèt ou anvan, epi li l byen klè, san prese. <span class="fr">Lisez d'abord en silence, puis clairement.</span></li>
        <li>Si w fè yon erè, klike Refè. Pa gen pwoblèm. <span class="fr">En cas d'erreur, refaites.</span></li></ul></details>
  </section>

  <section class="card" id="rc">
    <div class="row sp"><span class="pill" id="cat"></span><small class="muted" id="pos"></small></div>
    <div class="big-text" id="sent" aria-live="polite"></div>
    <div class="meter" id="meter"><i></i></div>
    <div id="qa"></div>
    <div class="row" style="margin-top:12px;justify-content:center">
      <button class="btn rec big" id="rec">⏺️ Anrejistre</button>
      <button class="btn" id="hear" disabled>▶️ Tande</button>
      <button class="btn" id="redo" disabled>↺ Refè</button>
      <button class="btn primary" id="keep" disabled>Pwochen ➜</button>
    </div>
    <div class="row" style="margin-top:10px;justify-content:center">
      <button class="btn small" id="prev">⬅️ Anvan</button>
      <button class="btn small" id="nextTodo">⏭️ Pwochen ki poko fèt</button>
      <select id="flt" style="width:auto"><option value="all">Tout fraz</option><option value="todo">Sa ki rete</option><option value="mine">Tèks mwen yo</option></select>
    </div>
    <p class="muted" style="text-align:center;margin:8px 0 0"><small>PC : barre d'espace = anrejistre/rete · Entrée = pwochen</small></p>
  </section>

  <section class="card">
    <h3>Ajoute pwòp tèks mwen <small class="fr">Ajouter mes propres textes</small></h3>
    <textarea id="ctxt" style="min-height:90px" placeholder="Kole yon tèks la a. Li pral dekoupe an fraz. / Collez un texte : il sera découpé en phrases."></textarea>
    <div class="row" style="margin-top:8px"><button class="btn" id="cadd">➕ Dekoupe & ajoute</button><small id="cinfo" class="muted"></small></div>
  </section>

  <section class="card">
    <h3>Ekspòte pou antrènman <small class="fr">Export ZIP (format LJSpeech)</small></h3>
    <p class="muted">Dosye <code>wavs/</code> + <code>metadata.csv</code> (<code>id|tèks</code>). Divize an plizyè pati pou telefòn lan pa sifoke. <span class="fr">Découpé en parties pour ne pas saturer le téléphone.</span></p>
    <div class="row"><label for="bsize" style="margin:0">Fraz pa pati</label>
      <select id="bsize" style="width:auto"><option>100</option><option selected>250</option><option>500</option><option value="100000">Tout</option></select>
      <button class="btn primary" id="expzip">⬇️ Prepare pati yo</button></div>
    <div class="list" id="parts" style="margin-top:10px"></div>
    <details><summary>⚠️ Danje · Zone dangereuse</summary><button class="btn danger" id="wipe">Efase tout anrejistreman yo / Tout effacer</button></details>
  </section>`;
  const S = (id) => root.querySelector('#' + id);
  S('flt').value = filter;

  // ---------- progression ----------
  function progress() {
    let n = 0, secs = 0;
    for (const v of recs.values()) { n++; secs += v.dur || 0; }
    S('pn').textContent = n; S('pm').textContent = (secs / 60).toFixed(1);
    S('b1').firstElementChild.style.width = Math.min(100, 100 * n / GOAL_N) + '%';
    S('b2').firstElementChild.style.width = Math.min(100, 100 * secs / 60 / GOAL_MIN) + '%';
    S('b1').classList.toggle('ok', n >= GOAL_N); S('b2').classList.toggle('ok', secs / 60 >= GOAL_MIN);
    S('spill').textContent = n >= GOAL_N && secs / 60 >= GOAL_MIN ? '🎉 Objektif atenn!' : `${Math.max(0, GOAL_N - n)} fraz rete`;
  }

  // ---------- affichage de la phrase ----------
  function showItem() {
    const list = items();
    if (!list.length) { S('sent').textContent = filter === 'todo' ? '🎉 Tout fraz yo fèt! / Tout est enregistré !' : 'Pa gen tèks. / Aucun texte.'; S('pos').textContent = ''; S('cat').textContent = ''; setBtns(); return; }
    idx = Math.max(0, Math.min(idx, list.length - 1));
    const it = list[idx];
    S('sent').textContent = it.text;
    S('cat').textContent = it.cat + (recs.has(it.id) ? ' · ✅ fèt' : '');
    S('cat').classList.toggle('done', recs.has(it.id));
    S('pos').textContent = `${idx + 1} / ${list.length}`;
    pending = null; S('qa').innerHTML = '';
    setBtns();
    setSetting('studio_idx', idx);
  }
  function setBtns() {
    const it = items()[idx];
    S('rec').disabled = !it;
    S('rec').textContent = recording ? '⏹️ Rete' : '⏺️ Anrejistre';
    const has = pending || (it && recs.has(it.id));
    S('hear').disabled = !has || recording; S('redo').disabled = !has || recording;
    S('keep').disabled = !pending && !(it && recs.has(it.id));
    S('keep').textContent = pending && !pending.q.ok ? 'Kenbe kanmenm ➜' : 'Pwochen ➜';
  }

  // ---------- micro ----------
  async function openMic() {
    if (stream) return;
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    micRate = audioCtx.sampleRate;
    src = audioCtx.createMediaStreamSource(stream);
    node = audioCtx.createScriptProcessor(4096, 1, 1);
    const mute = audioCtx.createGain(); mute.gain.value = 0;
    node.onaudioprocess = (e) => {
      const d = e.inputBuffer.getChannelData(0);
      let s = 0; for (let i = 0; i < d.length; i++) s += d[i] * d[i];
      const level = Math.sqrt(s / d.length);
      const m = S('meter'); if (m) { m.firstElementChild.style.width = Math.min(100, level * 260) + '%'; m.classList.toggle('hot', level > 0.5); }
      if (recording) chunks.push(new Float32Array(d));
    };
    src.connect(node); node.connect(mute); mute.connect(audioCtx.destination);
  }
  function closeMic() {
    try { node?.disconnect(); src?.disconnect(); stream?.getTracks().forEach((t) => t.stop()); audioCtx?.close(); } catch { /* ignore */ }
    stream = audioCtx = node = src = null;
  }

  async function toggleRec() {
    if (!recording) {
      try { await openMic(); } catch (e) { toast('Mikwo pa disponib: ' + (e.message || e) + ' — otorize mikwo a. / Micro refusé.', 'bad'); return; }
      if (audioCtx.state === 'suspended') await audioCtx.resume();
      stopPlayback(); chunks = []; recording = true; pending = null; S('qa').innerHTML = '<div class="msg warn">🔴 Ap anrejistre… li fraz la. / Enregistrement…</div>';
      setBtns();
    } else {
      recording = false; setBtns();
      const n = chunks.reduce((a, c) => a + c.length, 0);
      const all = new Float32Array(n); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
      chunks = [];
      process(all);
    }
  }

  function process(raw) {
    const it = items()[idx];
    const words = it.text.split(/\s+/).length;
    let f = resample(raw, micRate, SR);
    // retirer le léger DC éventuel
    let mean = 0; for (let i = 0; i < f.length; i++) mean += f[i]; mean /= Math.max(1, f.length);
    if (Math.abs(mean) > 1e-4) for (let i = 0; i < f.length; i++) f[i] -= mean;
    const q0 = analyzeRecording(f, SR, words);   // qualité avant coupe (saturation/bruit)
    const tr = trimSilence(f, SR);
    const q = analyzeRecording(tr.samples, SR, words);
    q.issues = [...new Map([...q0.issues, ...q.issues].map((i) => [i.code, i])).values()];
    q.ok = !q.issues.some((i) => i.level === 'bad');
    pending = { samples: tr.samples, q, trimmed: tr };
    const lines = q.issues.map((i) => `<div class="msg ${i.level}">${esc(i.msg)}</div>`).join('');
    S('qa').innerHTML = (q.issues.length ? lines : '<div class="msg ok">✅ Bon kalite! / Bonne qualité.</div>') +
      `<small class="muted">Dire: ${q.duration.toFixed(1)} s · pik ${q.peakDb.toFixed(0)} dB · bri ${q.noiseDb.toFixed(0)} dB · silans koupe: ${(tr.trimmedStart + tr.trimmedEnd).toFixed(1)} s</small>`;
    setBtns();
  }

  async function hear() {
    const it = items()[idx];
    if (pending) return playSamples(pending.samples, SR);
    const r = recs.get(it.id); if (!r) return;
    const d = decodeWav(new Uint8Array(await r.wav.arrayBuffer()));
    playSamples(d.samples, d.sampleRate);
  }

  async function keep() {
    const it = items()[idx];
    if (pending) {
      const wavBytes = encodeWav(floatToInt16(pending.samples), SR);
      const rec = { id: it.id, text: it.text, dur: pending.samples.length / SR, wav: new Blob([wavBytes], { type: 'audio/wav' }), date: Date.now(), q: pending.q.issues.map((i) => i.code) };
      await dbSet('recs', it.id, rec); recs.set(it.id, rec); progress();
    }
    const wasTodo = filter === 'todo';
    pending = null;
    if (!wasTodo) idx++;   // en mode « sa ki rete », la liste se raccourcit d'elle-même
    showItem();
  }

  S('rec').onclick = toggleRec;
  S('hear').onclick = hear;
  S('redo').onclick = async () => {
    const it = items()[idx];
    if (!pending && it && recs.has(it.id)) { await dbDel('recs', it.id); recs.delete(it.id); progress(); }
    pending = null; S('qa').innerHTML = ''; showItem(); toggleRec();
  };
  S('keep').onclick = keep;
  S('prev').onclick = () => { idx = Math.max(0, idx - 1); showItem(); };
  S('nextTodo').onclick = () => {
    filter = 'all'; S('flt').value = 'all'; setSetting('studio_filter', 'all');
    const list = items(); const j = list.findIndex((x, i) => i > idx && !recs.has(x.id));
    const k = j >= 0 ? j : list.findIndex((x) => !recs.has(x.id));
    if (k < 0) { toast('🎉 Tout fèt!'); return; } idx = k; showItem();
  };
  S('flt').onchange = () => { filter = S('flt').value; setSetting('studio_filter', filter); idx = 0; showItem(); };

  const onKey = (e) => {
    if (['TEXTAREA', 'INPUT', 'SELECT'].includes(document.activeElement?.tagName)) return;
    if (e.code === 'Space') { e.preventDefault(); if (!S('rec').disabled) toggleRec(); }
    if (e.code === 'Enter' && !S('keep').disabled) { e.preventDefault(); keep(); }
  };
  document.addEventListener('keydown', onKey);

  // ---------- textes personnels ----------
  S('cadd').onclick = async () => {
    const t = normalizeText(S('ctxt').value);
    const sents = splitSentences(t).filter((s) => s.split(/\s+/).length >= 3);
    if (!sents.length) { toast('Pa gen fraz / Aucune phrase', 'bad'); return; }
    let next = custom.reduce((m, c) => Math.max(m, +c.id.slice(1) || 0), 0);
    for (const s of sents) custom.push({ id: 'u' + String(++next).padStart(4, '0'), text: s });
    await setSetting('custom_sentences', custom);
    S('cinfo').textContent = `${sents.length} fraz ajoute (chwazi « Tèks mwen yo »)`; S('ctxt').value = '';
    toast(`${sents.length} fraz ajoute`);
  };

  // ---------- export ZIP LJSpeech ----------
  S('expzip').onclick = async () => {
    const all = [...corpus.map((c) => 'c' + String(c.id).padStart(4, '0')), ...custom.map((c) => c.id)];
    const done = all.map((id) => recs.get(id)).filter(Boolean);
    if (!done.length) { toast('Pa gen anrejistreman / Aucun enregistrement', 'bad'); return; }
    const size = +S('bsize').value, parts = [];
    for (let i = 0; i < done.length; i += size) parts.push(done.slice(i, i + size));
    S('parts').innerHTML = parts.map((p, i) => `<div class="item"><div class="t"><b>Pati ${i + 1} / ${parts.length}</b><small>${p.length} fraz · ${fmtDur(p.reduce((a, r) => a + r.dur, 0))}</small></div><button class="btn small primary" data-p="${i}">⬇️ Telechaje</button></div>`).join('');
    S('parts')._parts = parts;
  };
  S('parts').onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const parts = S('parts')._parts, i = +b.dataset.p, p = parts[i];
    b.disabled = true; b.textContent = '…';
    try {
      const files = [], csv = [];
      for (const r of p) {
        const name = `vk_${r.id}`;
        files.push({ name: `wavs/${name}.wav`, data: new Uint8Array(await r.wav.arrayBuffer()) });
        csv.push(`${name}|${r.text.replace(/[|\r\n]+/g, ' ')}`);
      }
      files.push({ name: 'metadata.csv', data: new TextEncoder().encode(csv.join('\n') + '\n') });
      download(makeZip(files), `vwa-kreyol-ljspeech-pati${i + 1}sou${parts.length}.zip`);
    } catch (err) { toast('Erè ZIP: ' + err.message, 'bad'); }
    b.disabled = false; b.textContent = '⬇️ Telechaje';
  };
  S('wipe').onclick = async () => {
    if (!confirm('Efase TOUT anrejistreman yo ? Sa pa ka defèt. / Tout effacer ? Irréversible.')) return;
    for (const k of [...recs.keys()]) await dbDel('recs', k);
    recs.clear(); progress(); showItem(); toast('Efase / Effacé');
  };

  progress(); showItem();
  return () => { document.removeEventListener('keydown', onKey); stopPlayback(); closeMic(); };
}
