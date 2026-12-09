// « Montre-moi comment on dit » : j'enregistre ma voix, l'app propose des réécritures phonétiques, les classe par ressemblance
// acoustique (MFCC + DTW, local) et je garde la meilleure dans le dictionnaire de la langue.
import { esc, toast, fmtMB } from '../lib/util.js';
import { getSetting, dbSet, setSetting } from '../db.js';
import { generate, downloadBaseModel } from '../engine.js';
import { listVoices, installCatalogVoice } from '../voicestore.js';
import { voiceStatus } from '../lib/voicepick.js';
import { isBlocked } from '../lib/dlcheck.js';
import { playSamples, stopPlayback } from '../audio.js';
import { prepareRecording, floatToInt16, encodeWav, decodeWav, REC_RATE } from '../lib/wav.js';
import { makeVariants } from '../lib/phonvar.js';
import { mfcc, dtw } from '../lib/mfcc.js';
import { upsertWord, myKey } from '../lib/mywords.js';
import { loadDictionary, saveDictionary } from '../dictstore.js';
import { createRecorder } from '../recorder.js';
import { t, L } from '../i18n.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function mount(root, { lang: lang0 = 'ht', word: word0 = '', onBack } = {}) {
  let lang = lang0;
  let mine = null;                 // { samples (22 050 Hz), q }
  let rows = [];                   // [{ text, samples, sr, distance, score }]
  let hasVoice = true, dling = false, refMfcc = null, chosen = -1, busy = false, alive = true;
  const rec = createRecorder({ onLevel: (v) => { const m = root.querySelector('#tmeter'); if (m) { m.firstElementChild.style.width = Math.min(100, v * 260) + '%'; m.classList.toggle('hot', v > 0.5); } } });

  root.innerHTML = `
  <section class="card">
    <div class="row sp"><h2 style="margin:0">🎤 ${L('th.title')}</h2><button class="btn small" id="tback" type="button">⬅️ ${t('th.back')}</button></div>
    <p class="muted">${t('th.intro')}</p>
    <div class="msg warn" id="tvbox" style="display:none" role="alert">
      <b>${L('th.novoice')}</b>
      <p style="margin:6px 0" id="tvtext"></p>
      <div class="row"><button class="btn primary" id="tvdl" type="button">⬇️ ${L('gen.setup.btn')}</button></div>
      <div class="bar" id="tvbar" style="margin-top:10px;display:none"><i></i></div>
      <p class="muted" id="tvstat" style="margin:6px 0 0"></p>
    </div>
    <div class="seg" role="group" id="tlang" style="margin-bottom:12px"><button data-l="ht">Kreyòl</button><button data-l="fr">Français</button></div>
    <label for="tw">${L('th.word')}</label>
    <input id="tw" type="text" autocomplete="off" value="${esc(word0)}">
    <div class="meter" id="tmeter" style="margin-top:12px"><i></i></div>
    <div id="tqa"></div>
    <div class="row" style="margin-top:12px;justify-content:center">
      <button class="btn rec big" id="trec" type="button"></button>
      <button class="btn" id="tmine" type="button" disabled>▶️ ${t('th.myvoice')}</button>
    </div>
  </section>
  <section class="card">
    <div class="row sp"><h3 style="margin:0">${L('th.variants')}</h3><button class="btn primary" id="tgen" type="button" disabled>✨ ${t('th.gen')}</button></div>
    <div class="bar" id="tbar" style="margin-top:10px;display:none"><i></i></div>
    <p class="muted" id="tstat"></p>
    <p class="muted" id="thint" style="display:none"><small>${t('th.suggest')}</small></p>
    <div class="list" id="tlist"></div>
  </section>
  <section class="card" id="tfinal" style="display:none">
    <h3>${L('th.final')}</h3>
    <label for="tchosen">${t('th.chosen')}</label>
    <div class="row"><input id="tchosen" type="text" autocomplete="off" style="flex:1"><button class="btn" id="tlisten" type="button">🔊 ${t('common.listen')}</button><button class="btn" id="tchain" type="button">🔁 ${t('th.chain')}</button></div>
    <label class="row" style="margin-top:12px;gap:8px;align-items:flex-start;text-transform:none"><input type="checkbox" id="tuse" style="width:auto;margin-top:4px"><span><b>${L('th.use')}</b></span></label>
    <p class="muted"><small>${L('th.usenote')}</small></p>
    <div class="row" style="margin-top:12px"><button class="btn primary big" id="tkeep" type="button">✅ ${L('th.keep')}</button></div>
  </section>`;
  const S = (id) => root.querySelector('#' + id);
  const word = () => S('tw').value.trim();

  const renderRec = () => { S('trec').textContent = '⏺️ ' + t(rec.recording ? 'st.recstop' : 'st.rec'); S('tmine').disabled = !mine || rec.recording; S('tgen').disabled = !mine || !word() || busy || rec.recording || !hasVoice; };
  const markLang = () => S('tlang').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.l === lang));
  const qmsg = (i) => t(i.code === 'noise' ? (i.level === 'bad' ? 'q.noisebad' : 'q.noisewarn') : 'q.' + i.code);

  async function voiceFor() {
    const p = await getSetting('genprefs', {});
    return { v: voiceStatus(await listVoices(), lang, p).voice, p };
  }
  // Encadré « aucune voix » : vérifié à l'ouverture, au changement de langue et après un téléchargement
  async function checkVoice() {
    const p = await getSetting('genprefs', {});
    const st = voiceStatus(await listVoices(), lang, p);
    if (!alive) return;
    hasVoice = !!st.voice;
    S('tvbox').style.display = hasVoice ? 'none' : '';
    if (!hasVoice) {
      S('tvtext').textContent = (lang === 'fr' ? 'Voix : Siwis (medium)' : 'Vwa debaz kreyòl (Meta MMS)') + (st.missing?.size ? ' · ' + fmtMB(st.missing.size) : '') + ' · ' + t('th.wifi');
      S('tvdl').disabled = dling;
    }
    renderRec();
  }
  S('tvdl').onclick = async () => {
    if (dling) return;
    dling = true; const l = lang; S('tvdl').disabled = true;
    const bar = S('tvbar'), st = S('tvstat'); bar.style.display = ''; bar.firstElementChild.style.width = '0'; st.textContent = '';
    const prog = (g, tot) => { bar.firstElementChild.style.width = (100 * g / tot) + '%'; st.textContent = `${fmtMB(g)} / ${fmtMB(tot)}${g >= tot ? ' · ' + t('vo.verify') : ''}`; };
    try {
      if (l === 'fr') await installCatalogVoice('fr_FR-siwis-medium', prog); else await downloadBaseModel(prog);
      toast(t('gen.ready'));
    } catch (e) {
      console.error(e);
      if (alive) { bar.style.display = 'none'; st.innerHTML = isBlocked(e) ? L('vo.blocked') : esc(t('common.error') + ' : ' + e.message); S('tvdl').textContent = '🔄 ' + t('common.retry'); }
    }
    dling = false;
    if (alive) { await checkVoice(); if (hasVoice) bar.style.display = 'none'; }
  };
  const synth = async (text) => {
    const { v, p } = await voiceFor();
    if (!v) { await checkVoice(); throw new Error(t('dict.needvoice')); }
    const r = await generate(text, { voiceId: v.id, speed: p.speed ?? 1, expressivity: p.expr ?? 0.5, pause: 0.2, speaker: p.speakers?.[v.id] || 0, dictionary: [] });
    return { samples: r.samples, sr: r.sampleRate };
  };

  // ---------- enregistrement ----------
  async function toggleRec() {
    if (!rec.recording) {
      try { await rec.start(); } catch (e) { toast(t('st.micerr') + ' ' + (e.message || ''), 'bad'); return; }
      stopPlayback(); mine = null; rows = []; chosen = -1; S('tlist').innerHTML = ''; S('tfinal').style.display = 'none'; S('thint').style.display = 'none';
      S('tqa').innerHTML = `<div class="msg warn">${t('th.recording')}</div>`;
    } else {
      const { samples, rate } = rec.stop();
      const p = prepareRecording(samples, rate, Math.max(1, word().split(/\s+/).length));
      mine = { samples: p.samples, q: p.q };
      refMfcc = mfcc(mine.samples, REC_RATE);
      const lines = p.q.issues.map((i) => `<div class="msg ${i.level}">${esc(qmsg(i))}</div>`).join('');
      S('tqa').innerHTML = (p.q.issues.length ? lines : `<div class="msg ok">${t('st.good')}</div>`) +
        `<small class="muted">${t('st.metrics', { d: p.q.duration.toFixed(1), p: p.q.peakDb.toFixed(0), n: p.q.noiseDb.toFixed(0), t: (p.trimmed.trimmedStart + p.trimmed.trimmedEnd).toFixed(1) })}</small>`;
    }
    renderRec();
  }

  // ---------- lecture ----------
  const playOnce = (samples, sr) => new Promise((res) => { playSamples(samples, sr, res).catch(res); });
  async function playChain(row) {
    if (!mine) return;
    stopPlayback(); const token = (playChain.tok = (playChain.tok || 0) + 1);
    await playOnce(mine.samples, REC_RATE);
    if (!alive || playChain.tok !== token) return;
    await sleep(350);
    if (!alive || playChain.tok !== token) return;
    await playOnce(row.samples, row.sr);
  }

  // ---------- variantes ----------
  const scoreRow = (r) => {
    r.distance = dtw(refMfcc, mfcc(r.samples, r.sr));
  };
  const rescore = () => {
    const lo = Math.min(...rows.map((r) => r.distance).filter(Number.isFinite));
    for (const r of rows) r.score = Number.isFinite(r.distance) && r.distance > 0 ? Math.round(100 * lo / r.distance) : 0;
  };
  function renderRows() {
    S('tlist').innerHTML = rows.map((r, i) => `<div class="item vrow ${i === chosen ? 'sel' : ''}" data-i="${i}" style="flex-wrap:wrap;gap:6px">
      <span class="pill ${i === 0 ? 'done' : ''}">${i === 0 ? '⭐ ' + t('th.closest') : '#' + (i + 1)} · ${r.score}%</span>
      <input class="vtxt" data-i="${i}" type="text" value="${esc(r.text)}" aria-label="${esc(t('th.edit'))}" style="flex:1;min-width:140px">
      <button class="btn small" data-a="play" data-i="${i}" title="${esc(t('common.listen'))}">🔊</button>
      <button class="btn small" data-a="chain" data-i="${i}" title="${esc(t('th.chain'))}">🔁</button>
      <button class="btn small ${i === chosen ? 'primary' : ''}" data-a="pick" data-i="${i}">${i === chosen ? '✔' : t('th.pick')}</button></div>`).join('');
  }
  async function generateVariants() {
    const w = word();
    if (!mine || !w || busy) return;
    busy = true; renderRec(); stopPlayback();
    const bar = S('tbar'); bar.style.display = ''; bar.firstElementChild.style.width = '0';
    const texts = [w, ...makeVariants(w, lang)];
    const done = [];
    try {
      for (let i = 0; i < texts.length; i++) {
        if (!alive) return;
        S('tstat').textContent = t('th.working', { i: i + 1, n: texts.length, s: texts[i] });
        bar.firstElementChild.style.width = (100 * i / texts.length) + '%';
        await sleep(0);
        const s = await synth(texts[i]);
        const r = { text: texts[i], samples: s.samples, sr: s.sr };
        scoreRow(r); done.push(r);
      }
      rows = done; rescore(); rows.sort((a, b) => a.distance - b.distance); chosen = -1;
      S('tstat').textContent = t('th.done', { n: rows.length });
      S('thint').style.display = ''; S('tfinal').style.display = '';
      S('tchosen').value = rows[0].text; chosen = 0;
      renderRows();
    } catch (e) { console.error(e); S('tstat').textContent = t('common.error') + ' : ' + e.message; }
    finally { busy = false; bar.style.display = 'none'; if (alive) renderRec(); }
  }

  S('tlist').onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const i = +b.dataset.i, r = rows[i];
    if (b.dataset.a === 'play') { stopPlayback(); await playSamples(r.samples, r.sr); }
    if (b.dataset.a === 'chain') playChain(r);
    if (b.dataset.a === 'pick') { chosen = i; S('tchosen').value = r.text; renderRows(); }
  };
  // réécriture modifiée à la main : on la re-synthétise, on la réécoute et on recalcule sa ressemblance
  S('tlist').onchange = async (e) => {
    const inp = e.target.closest('.vtxt'); if (!inp) return;
    const i = +inp.dataset.i, text = inp.value.trim(); if (!text || text === rows[i].text) return;
    try {
      S('tstat').textContent = t('dict.gen');
      const s = await synth(text); rows[i] = { text, samples: s.samples, sr: s.sr }; scoreRow(rows[i]);
      const lo = Math.min(...rows.map((r) => r.distance)); for (const r of rows) r.score = r.distance > 0 ? Math.round(100 * lo / r.distance) : 100;
      chosen = i; S('tchosen').value = text; renderRows(); S('tstat').textContent = '';
      await playSamples(s.samples, s.sr);
    } catch (err) { toast(err.message, 'bad'); }
  };
  S('tlisten').onclick = async () => { const x = S('tchosen').value.trim(); if (!x) return; try { toast(t('dict.gen')); const s = await synth(x); await playSamples(s.samples, s.sr); } catch (err) { toast(err.message, 'bad'); } };
  S('tchain').onclick = async () => { const x = S('tchosen').value.trim(); if (!x || !mine) return; try { toast(t('dict.gen')); const s = await synth(x); playChain({ samples: s.samples, sr: s.sr }); } catch (err) { toast(err.message, 'bad'); } };

  // ---------- Kenbe / Garder ----------
  S('tkeep').onclick = async () => {
    const w = word(), to = S('tchosen').value.trim();
    if (!mine || !w || !to) { toast(t('th.needall'), 'bad'); return; }
    S('tkeep').disabled = true;
    try {
      const list = await getSetting(myKey(lang), []);
      const { list: next, entry } = upsertWord(list, lang, w);
      const wav = new Blob([encodeWav(floatToInt16(mine.samples), REC_RATE)], { type: 'audio/wav' });
      await dbSet('recs', entry.id, { id: entry.id, lang, text: w, dur: mine.samples.length / REC_RATE, wav, date: Date.now(), q: mine.q.issues.map((i) => i.code) });
      await setSetting(myKey(lang), next);
      const dict = await loadDictionary(lang);
      const i = dict.findIndex((d) => d.from.toLowerCase() === w.toLowerCase());
      const e = { ...(i >= 0 ? dict[i] : {}), from: i >= 0 ? dict[i].from : w, to, clip: entry.id, useVoice: S('tuse').checked };
      if (i >= 0) dict[i] = e; else dict.unshift(e);
      await saveDictionary(lang, dict);
      toast(t('th.saved'));
      if (onBack) onBack();
    } catch (err) { console.error(err); toast(t('common.error') + ': ' + err.message, 'bad'); }
    S('tkeep').disabled = false;
  };

  // préremplissage : si le mot a déjà une entrée avec clip, on propose de réutiliser son réglage
  (async () => { const d = await loadDictionary(lang); const e = d.find((x) => x.from.toLowerCase() === word0.toLowerCase()); if (e?.useVoice && alive) S('tuse').checked = true; })();

  S('trec').onclick = toggleRec;
  S('tmine').onclick = () => { if (mine) { stopPlayback(); playSamples(mine.samples, REC_RATE); } };
  S('tgen').onclick = generateVariants;
  S('tw').oninput = renderRec;
  S('tback').onclick = () => { if (onBack) onBack(); };
  S('tlang').onclick = (e) => { const b = e.target.closest('button'); if (!b || b.dataset.l === lang || rec.recording || busy) return; lang = b.dataset.l; markLang(); rows = []; S('tlist').innerHTML = ''; S('tfinal').style.display = 'none'; S('tvstat').textContent = ''; checkVoice(); };
  markLang(); renderRec(); checkVoice();
  return () => { alive = false; playChain.tok = -1; stopPlayback(); rec.close(); };
}
