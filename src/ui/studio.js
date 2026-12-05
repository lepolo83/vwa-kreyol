// Studio d'enregistrement : corpus (créole ou français) -> WAV mono 22 050 Hz 16 bits -> ZIP format LJSpeech.
// Enregistrements, compteurs et exports sont SÉPARÉS par langue. Les identifiants créoles restent inchangés (c0001, u0001).
import { esc, toast, download, fmtDur } from '../lib/util.js';
import { dbSet, dbDel, dbEntries, getSetting, setSetting } from '../db.js';
import { resample, trimSilence, analyzeRecording, floatToInt16, encodeWav, decodeWav } from '../lib/wav.js';
import { splitSentences, normalizeText } from '../lib/normalize.js';
import { normalizeFrench } from '../lib/normalize_fr.js';
import { makeZip } from '../lib/zip.js';
import { playSamples, stopPlayback } from '../audio.js';
import { t, t2, L, getLang } from '../i18n.js';

const SR = 22050;
const GOAL_N = 1500, GOAL_MIN = 90;
const isFr = (id) => id.startsWith('f');
const corpusFor = async (lang) => (lang === 'fr' ? (await import('../data/corpus_fr.json')).default : (await import('../data/corpus.json')).default);
const idOf = (lang, n) => (lang === 'fr' ? 'f' : 'c') + String(n).padStart(4, '0');
const CUSTOM_KEY = (lang) => (lang === 'fr' ? 'custom_sentences_fr' : 'custom_sentences');
const IDX_KEY = (lang) => (lang === 'fr' ? 'studio_idx_fr' : 'studio_idx');

export async function mount(root) {
  let lang = await getSetting('studio_lang', getLang());
  let corpus = await corpusFor(lang);
  let custom = await getSetting(CUSTOM_KEY(lang), []);
  let allRecs = new Map(await dbEntries('recs'));
  const recsOf = () => new Map([...allRecs].filter(([k]) => (lang === 'fr') === isFr(k)));
  let recs = recsOf();
  let idx = await getSetting(IDX_KEY(lang), 0);
  let filter = await getSetting('studio_filter', 'all');
  let stream = null, audioCtx = null, node = null, src = null, chunks = [], recording = false, pending = null, micRate = 48000;

  const items = () => {
    const base = corpus.map((c) => ({ id: idOf(lang, c.id), text: c.text, cat: c.cat }));
    const mine = custom.map((c) => ({ id: c.id, text: c.text, cat: lang === 'fr' ? 'Mes textes' : 'Mwen' }));
    return filter === 'mine' ? mine : filter === 'todo' ? [...base, ...mine].filter((x) => !recs.has(x.id)) : [...base, ...mine];
  };

  root.innerHTML = `
  <section class="card">
    <div class="row sp"><h2 style="margin:0">${L('st.title')}</h2><span id="spill" class="pill"></span></div>
    <div style="margin:10px 0"><small class="muted">${t('st.lang')}</small><br>
      <div class="seg" role="group" id="lang"><button data-l="ht">Kreyòl</button><button data-l="fr">Français</button></div></div>
    <div class="grid2" style="margin-top:10px">
      <div><small>${t('st.phrases')} <b id="pn"></b> / ${GOAL_N}</small><div class="bar" id="b1"><i></i></div></div>
      <div><small>${t('st.minutes')} <b id="pm"></b> / ${GOAL_MIN}</small><div class="bar" id="b2"><i></i></div></div>
    </div>
    <details style="margin-top:12px"><summary>${t('st.tips')}</summary>
      <ul class="tip"><li>${L('st.tip1')}</li><li>${L('st.tip2')}</li><li>${L('st.tip3')}</li><li>${L('st.tip4')}</li><li>${L('st.tip5')}</li></ul></details>
  </section>

  <section class="card" id="rc">
    <div class="row sp"><span class="pill" id="cat"></span><small class="muted" id="pos"></small></div>
    <div class="big-text" id="sent" aria-live="polite"></div>
    <div class="meter" id="meter"><i></i></div>
    <div id="qa"></div>
    <div class="row" style="margin-top:12px;justify-content:center">
      <button class="btn rec big" id="rec"></button>
      <button class="btn" id="hear" disabled>▶️ ${t('st.hear')}</button>
      <button class="btn" id="redo" disabled>↺ ${t('st.redo')}</button>
      <button class="btn primary" id="keep" disabled></button>
    </div>
    <div class="row" style="margin-top:10px;justify-content:center">
      <button class="btn small" id="prev">⬅️ ${t('st.prev')}</button>
      <button class="btn small" id="nextTodo">⏭️ ${t('st.nexttodo')}</button>
      <select id="flt" style="width:auto"><option value="all">${t('st.f.all')}</option><option value="todo">${t('st.f.todo')}</option><option value="mine">${t('st.f.mine')}</option></select>
    </div>
    <p class="muted" style="text-align:center;margin:8px 0 0"><small>${t('st.keys')}</small></p>
  </section>

  <section class="card">
    <h3>${L('st.own')}</h3>
    <textarea id="ctxt" style="min-height:90px" placeholder="${esc(t('st.ownph'))}"></textarea>
    <div class="row" style="margin-top:8px"><button class="btn" id="cadd">➕ ${t('st.owngo')}</button><small id="cinfo" class="muted"></small></div>
  </section>

  <section class="card">
    <h3>${L('st.export')}</h3>
    <p class="muted">${t('st.exportinfo')}</p>
    <div class="row"><label for="bsize" style="margin:0">${t('st.perpart')}</label>
      <select id="bsize" style="width:auto"><option>100</option><option selected>250</option><option>500</option><option value="100000">${t('st.all')}</option></select>
      <button class="btn primary" id="expzip">⬇️ ${t('st.prep')}</button></div>
    <div class="list" id="parts" style="margin-top:10px"></div>
    <details><summary>${t('st.danger')}</summary><button class="btn danger" id="wipe">${t('st.wipe')}</button></details>
  </section>`;
  const S = (id) => root.querySelector('#' + id);
  S('flt').value = filter;

  // ---------- progression ----------
  function progress() {
    let n = 0, secs = 0;
    for (const v of recs.values()) { n++; secs += v.dur || 0; }
    S('lang').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.l === lang));
    S('pn').textContent = n; S('pm').textContent = (secs / 60).toFixed(1);
    S('b1').firstElementChild.style.width = Math.min(100, 100 * n / GOAL_N) + '%';
    S('b2').firstElementChild.style.width = Math.min(100, 100 * secs / 60 / GOAL_MIN) + '%';
    S('b1').classList.toggle('ok', n >= GOAL_N); S('b2').classList.toggle('ok', secs / 60 >= GOAL_MIN);
    S('spill').textContent = n >= GOAL_N && secs / 60 >= GOAL_MIN ? t('st.goal') : t('st.left', { n: Math.max(0, GOAL_N - n) });
  }

  // ---------- affichage de la phrase ----------
  function showItem() {
    const list = items();
    S('rec').textContent = '⏺️ ' + t(recording ? 'st.recstop' : 'st.rec');
    if (!list.length) { S('sent').textContent = filter === 'todo' ? t('st.alldone') : t('st.none'); S('pos').textContent = ''; S('cat').textContent = ''; setBtns(); return; }
    idx = Math.max(0, Math.min(idx, list.length - 1));
    const it = list[idx];
    S('sent').textContent = it.text;
    S('cat').textContent = it.cat + (recs.has(it.id) ? ' · ✅ ' + t('st.done') : '');
    S('cat').classList.toggle('done', recs.has(it.id));
    S('pos').textContent = `${idx + 1} / ${list.length}`;
    pending = null; S('qa').innerHTML = '';
    setBtns();
    setSetting(IDX_KEY(lang), idx);
  }
  function setBtns() {
    const it = items()[idx];
    S('rec').disabled = !it;
    S('rec').textContent = '⏺️ ' + t(recording ? 'st.recstop' : 'st.rec');
    const has = pending || (it && recs.has(it.id));
    S('hear').disabled = !has || recording; S('redo').disabled = !has || recording;
    S('keep').disabled = !pending && !(it && recs.has(it.id));
    S('keep').textContent = (pending && !pending.q.ok ? t('st.keepanyway') : t('st.next')) + ' ➜';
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
    try { node?.disconnect(); src?.disconnect(); stream?.getTracks().forEach((tr) => tr.stop()); audioCtx?.close(); } catch { /* ignore */ }
    stream = audioCtx = node = src = null;
  }

  async function toggleRec() {
    if (!recording) {
      try { await openMic(); } catch (e) { toast(t('st.micerr') + ' ' + (e.message || ''), 'bad'); return; }
      if (audioCtx.state === 'suspended') await audioCtx.resume();
      stopPlayback(); chunks = []; recording = true; pending = null; S('qa').innerHTML = `<div class="msg warn">${t('st.recording')}</div>`;
      setBtns();
    } else {
      recording = false; setBtns();
      const n = chunks.reduce((a, c) => a + c.length, 0);
      const all = new Float32Array(n); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
      chunks = [];
      process(all);
    }
  }

  function qmsg(i) { return t(i.code === 'noise' ? (i.level === 'bad' ? 'q.noisebad' : 'q.noisewarn') : 'q.' + i.code); }
  function process(raw) {
    const it = items()[idx];
    const words = it.text.split(/\s+/).length;
    let f = resample(raw, micRate, SR);
    let mean = 0; for (let i = 0; i < f.length; i++) mean += f[i]; mean /= Math.max(1, f.length);
    if (Math.abs(mean) > 1e-4) for (let i = 0; i < f.length; i++) f[i] -= mean;
    const q0 = analyzeRecording(f, SR, words);
    const tr = trimSilence(f, SR);
    const q = analyzeRecording(tr.samples, SR, words);
    q.issues = [...new Map([...q0.issues, ...q.issues].map((i) => [i.code, i])).values()];
    q.ok = !q.issues.some((i) => i.level === 'bad');
    pending = { samples: tr.samples, q, trimmed: tr };
    const lines = q.issues.map((i) => `<div class="msg ${i.level}">${esc(qmsg(i))}</div>`).join('');
    S('qa').innerHTML = (q.issues.length ? lines : `<div class="msg ok">${t('st.good')}</div>`) +
      `<small class="muted">${t('st.metrics', { d: q.duration.toFixed(1), p: q.peakDb.toFixed(0), n: q.noiseDb.toFixed(0), t: (tr.trimmedStart + tr.trimmedEnd).toFixed(1) })}</small>`;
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
      const rec = { id: it.id, lang, text: it.text, dur: pending.samples.length / SR, wav: new Blob([wavBytes], { type: 'audio/wav' }), date: Date.now(), q: pending.q.issues.map((i) => i.code) };
      await dbSet('recs', it.id, rec); recs.set(it.id, rec); allRecs.set(it.id, rec); progress();
    }
    const wasTodo = filter === 'todo';
    pending = null;
    if (!wasTodo) idx++;
    showItem();
  }

  S('rec').onclick = toggleRec;
  S('hear').onclick = hear;
  S('redo').onclick = async () => {
    const it = items()[idx];
    if (!pending && it && recs.has(it.id)) { await dbDel('recs', it.id); recs.delete(it.id); allRecs.delete(it.id); progress(); }
    pending = null; S('qa').innerHTML = ''; showItem(); toggleRec();
  };
  S('keep').onclick = keep;
  S('prev').onclick = () => { idx = Math.max(0, idx - 1); showItem(); };
  S('nextTodo').onclick = () => {
    filter = 'all'; S('flt').value = 'all'; setSetting('studio_filter', 'all');
    const list = items(); const j = list.findIndex((x, i) => i > idx && !recs.has(x.id));
    const k = j >= 0 ? j : list.findIndex((x) => !recs.has(x.id));
    if (k < 0) { toast(t('st.alldone')); return; } idx = k; showItem();
  };
  S('flt').onchange = () => { filter = S('flt').value; setSetting('studio_filter', filter); idx = 0; showItem(); };

  // changement de langue de session : charge le corpus, les textes perso, la position et les enregistrements de cette langue
  S('lang').onclick = async (e) => {
    const b = e.target.closest('button'); if (!b || b.dataset.l === lang || recording) return;
    lang = b.dataset.l; await setSetting('studio_lang', lang);
    corpus = await corpusFor(lang); custom = await getSetting(CUSTOM_KEY(lang), []); recs = recsOf();
    idx = await getSetting(IDX_KEY(lang), 0); S('parts').innerHTML = ''; progress(); showItem();
  };

  const onKey = (e) => {
    if (['TEXTAREA', 'INPUT', 'SELECT'].includes(document.activeElement?.tagName)) return;
    if (e.code === 'Space') { e.preventDefault(); if (!S('rec').disabled) toggleRec(); }
    if (e.code === 'Enter' && !S('keep').disabled) { e.preventDefault(); keep(); }
  };
  document.addEventListener('keydown', onKey);

  // ---------- textes personnels ----------
  S('cadd').onclick = async () => {
    const txt = (lang === 'fr' ? normalizeFrench : normalizeText)(S('ctxt').value);
    const sents = splitSentences(txt).filter((s) => s.split(/\s+/).length >= 3);
    if (!sents.length) { toast(t('st.nosent'), 'bad'); return; }
    const pre = lang === 'fr' ? 'fu' : 'u';
    let next = custom.reduce((m, c) => Math.max(m, +c.id.replace(/\D/g, '') || 0), 0);
    for (const s of sents) custom.push({ id: pre + String(++next).padStart(4, '0'), text: s });
    await setSetting(CUSTOM_KEY(lang), custom);
    S('cinfo').textContent = t('st.ownadded', { n: sents.length }); S('ctxt').value = '';
    toast(t('st.ownadded', { n: sents.length }));
  };

  // ---------- export ZIP LJSpeech (une langue à la fois) ----------
  S('expzip').onclick = async () => {
    const order = [...corpus.map((c) => idOf(lang, c.id)), ...custom.map((c) => c.id)];
    const done = order.map((id) => recs.get(id)).filter(Boolean);
    if (!done.length) { toast(t('st.norec'), 'bad'); return; }
    const size = +S('bsize').value, parts = [];
    for (let i = 0; i < done.length; i += size) parts.push(done.slice(i, i + size));
    S('parts').innerHTML = parts.map((p, i) => `<div class="item"><div class="t"><b>${t('st.part', { i: i + 1, n: parts.length })}</b><small>${t('st.partinfo', { n: p.length, d: fmtDur(p.reduce((a, r) => a + r.dur, 0)) })}</small></div><button class="btn small primary" data-p="${i}">⬇️</button></div>`).join('');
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
      download(makeZip(files), `vwa-kreyol-ljspeech-${lang}-pati${i + 1}sou${parts.length}.zip`);
    } catch (err) { toast(t('st.zip.err') + ': ' + err.message, 'bad'); }
    b.disabled = false; b.textContent = '⬇️';
  };
  S('wipe').onclick = async () => {
    if (!confirm(t2('st.confirmwipe'))) return;
    for (const k of [...recs.keys()]) { await dbDel('recs', k); allRecs.delete(k); }
    recs.clear(); progress(); showItem(); toast(t('st.wiped'));
  };

  progress(); showItem();
  return () => { document.removeEventListener('keydown', onKey); stopPlayback(); closeMic(); };
}
