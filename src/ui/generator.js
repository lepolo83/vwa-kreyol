import { esc, toast, download, fmtDur, fmtMB } from '../lib/util.js';
import { getSetting, setSetting, dbSet, dbDel, dbEntries, dbGet } from '../db.js';
import { downloadBaseModel, generate, BASE_MODEL } from '../engine.js';
import { listVoices, installCatalogVoice, CATALOG } from '../voicestore.js';
import { loadDictionary } from '../dictstore.js';
import { playSamples, stopPlayback, toWavBlob, toMp3Blob } from '../audio.js';
import { decodeWav } from '../lib/wav.js';
import { t, t2, L, getLang } from '../i18n.js';
import { isBlocked } from '../lib/dlcheck.js';
import { PUNCT_DEFAULT, SENTENCE_PAUSE_DEFAULT } from '../lib/plan.js';
import { defaultSpeed, EXPR_DEFAULT } from '../lib/scales.js';

const RECOMMENDED_FR = 'fr_FR-siwis-medium';

export async function mount(root) {
  const draft = await getSetting('draft', '');
  const prefs = await getSetting('genprefs', {});
  const P = { lang: prefs.lang || getLang(), voices: prefs.voices || {}, speakers: prefs.speakers || {}, speeds: prefs.speeds || {}, expr: prefs.expr ?? EXPR_DEFAULT, pause: prefs.pause ?? SENTENCE_PAUSE_DEFAULT, punct: { ...PUNCT_DEFAULT, ...(prefs.punct || {}) }, rise: prefs.rise || {} };
  let voices = await listVoices();
  let showSpeedFn = () => {};   // affecte le curseur Vitesse de la voix choisie (défini plus bas)

  root.innerHTML = `
  <section class="card hidden" id="setup">
    <h2 id="s-title"></h2><p id="s-text"></p>
    <div class="row"><button class="btn primary big" id="dl"></button><button class="btn" id="seeall"></button></div>
    <div class="bar" id="dlbar" style="margin-top:12px;display:none"><i></i></div>
    <p class="muted" id="dltxt"></p>
  </section>

  <section class="card">
    <label for="txt">${L('gen.text')}</label>
    <textarea id="txt" placeholder="${esc(t('gen.ph'))}">${esc(draft)}</textarea>
    <div class="row sp" style="margin-top:6px"><small id="count" class="muted"></small><button class="btn small" id="clr" type="button">${t('gen.clear')}</button></div>
  </section>

  <section class="card">
    <div class="grid2">
      <div><label>${L('gen.lang')}</label>
        <div class="seg" role="group" id="lang"><button data-l="ht">Kreyòl</button><button data-l="fr">Français</button></div></div>
      <div><label for="voice">${L('gen.voice')}</label><select id="voice"></select>
        <div id="spk" class="hidden" style="margin-top:8px"><label for="speaker">${L('gen.speaker')}</label><select id="speaker"></select></div></div>
      <div><label for="speed">${L('gen.speed')} : <output id="o-speed"></output></label><input type="range" id="speed" min="0.6" max="1.6" step="0.05"></div>
      <div><label for="expr">${L('gen.expr')} : <output id="o-expr"></output></label><input type="range" id="expr" min="0" max="1" step="0.05"></div>
      <div><label for="pause">${L('gen.pause')} : <output id="o-pause"></output></label><input type="range" id="pause" min="0" max="2" step="0.1"></div>
    </div>
    <details id="punct" style="margin-top:10px"><summary>${L('gen.punct')}</summary>
      <div class="grid2" style="margin-top:8px">
        <div><label for="p-comma">${L('gen.p.comma')} : <output id="o-p-comma"></output></label><input type="range" id="p-comma" min="0" max="1" step="0.05"></div>
        <div><label for="p-semi">${L('gen.p.semi')} : <output id="o-p-semi"></output></label><input type="range" id="p-semi" min="0" max="1" step="0.05"></div>
        <div><label for="p-ellipsis">${L('gen.p.ellipsis')} : <output id="o-p-ellipsis"></output></label><input type="range" id="p-ellipsis" min="0" max="2" step="0.05"></div>
        <div><label for="p-para">${L('gen.p.para')} : <output id="o-p-para"></output></label><input type="range" id="p-para" min="0" max="3" step="0.1"></div>
      </div>
      <label style="display:flex;gap:8px;align-items:center;margin-top:10px"><input type="checkbox" id="p-rise"> <span>${L('gen.rise')}</span></label>
      <button class="btn small" id="p-reset" type="button" style="margin-top:8px">${t('gen.p.reset')}</button>
    </details>
    <p class="muted" id="frozen" style="margin:10px 0 0"><small></small></p>
  </section>

  <section class="card">
    <div class="row">
      <button class="btn primary big grow" id="go">🎙️ ${L('gen.go')}</button>
      <button class="btn danger hidden" id="cancel">${t('common.cancel')}</button>
    </div>
    <div class="bar" id="genbar" style="margin-top:12px;display:none"><i></i></div>
    <p class="muted" id="genstat"></p>
    <div id="result" class="hidden">
      <div class="row">
        <button class="btn" id="play">▶️ ${t('gen.play')}</button>
        <button class="btn" id="wav">⬇️ WAV</button><button class="btn" id="mp3">⬇️ MP3</button>
        <span class="muted" id="rinfo"></span>
      </div>
    </div>
  </section>

  <section class="card"><h2>${L('gen.history')}</h2><div class="list" id="hist"></div></section>`;

  const S = (id) => root.querySelector('#' + id);
  const txt = S('txt');
  const savePrefs = () => setSetting('genprefs', P);
  const upCount = () => { const n = txt.value.trim() ? txt.value.trim().split(/\s+/).length : 0; S('count').textContent = t('gen.words', { n, c: txt.value.length }); };
  let saveT; txt.addEventListener('input', () => { upCount(); clearTimeout(saveT); saveT = setTimeout(() => setSetting('draft', txt.value), 500); });
  upCount();
  S('clr').onclick = () => { txt.value = ''; upCount(); setSetting('draft', ''); };

  // ----- langue / voix -----
  const installedFor = (lang) => voices.filter((v) => v.installed && v.lang === lang);
  function renderVoices() {
    S('lang').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.l === P.lang));
    const list = installedFor(P.lang);
    const sel = S('voice');
    sel.innerHTML = list.length ? list.map((v) => `<option value="${esc(v.id)}">${esc(v.name)}${v.kind === 'custom' ? ' · ' + t('vo.sec.mine').split(' · ')[0] : ''}</option>`).join('') : `<option value="">${t('gen.nolang')}</option>`;
    if (list.some((v) => v.id === P.voices[P.lang])) sel.value = P.voices[P.lang]; else if (list.length) { sel.value = list[0].id; P.voices[P.lang] = list[0].id; }
    renderSpeaker();
    // carte d'installation si aucune voix pour cette langue
    const setup = S('setup');
    if (list.length) setup.classList.add('hidden');
    else {
      setup.classList.remove('hidden');
      const fr = P.lang === 'fr';
      const rec = CATALOG.voices.find((x) => x.id === RECOMMENDED_FR);
      S('s-title').innerHTML = L(fr ? 'gen.setup.title.fr' : 'gen.setup.title.ht');
      S('s-text').innerHTML = L(fr ? 'gen.setup.text.fr' : 'gen.setup.text.ht', { size: fmtMB(fr ? rec.size : BASE_MODEL.size), name: 'Siwis (medium)' });
      S('dl').textContent = '⬇️ ' + t('gen.setup.btn'); S('seeall').textContent = t('gen.setup.more');
    }
    S('frozen').firstElementChild.textContent = t('gen.frozen');
    showSpeedFn();
    if (S('p-rise')) S('p-rise').checked = (P.rise[P.lang] ?? (P.lang === 'fr'));
  }
  function renderSpeaker() {
    const v = voices.find((x) => x.id === S('voice').value);
    const box = S('spk');
    if (v && v.speakers > 1) {
      const names = v.cat?.speakers?.length ? v.cat.speakers : Array.from({ length: v.speakers }, (_, i) => String(i));
      S('speaker').innerHTML = names.map((n, i) => `<option value="${i}">${esc(n)}</option>`).join('');
      S('speaker').value = String(P.speakers[v.id] ?? 0);
      box.classList.remove('hidden');
    } else box.classList.add('hidden');
  }
  S('lang').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; P.lang = b.dataset.l; savePrefs(); renderVoices(); });
  S('voice').addEventListener('change', () => { P.voices[P.lang] = S('voice').value; savePrefs(); renderSpeaker(); showSpeed(); });
  S('speaker').addEventListener('change', () => { P.speakers[S('voice').value] = +S('speaker').value; savePrefs(); });
  S('seeall').onclick = () => window.vwaShow('voices');

  const sp = S('speed'), ex = S('expr'), pa = S('pause');
  // Vitesse mémorisée PAR VOIX ; par défaut ×0,90 pour le français (voix off posée), ×1,00 pour le créole. ×1,00 = vitesse d'origine de la voix.
  const curVoice = () => voices.find((x) => x.id === S('voice').value);
  const speedFor = () => { const v = curVoice(); return v ? (P.speeds[v.id] ?? defaultSpeed(v.lang)) : 1; };
  const showSpeed = () => { sp.value = speedFor(); S('o-speed').textContent = '×' + (+sp.value).toFixed(2); };
  ex.value = P.expr; pa.value = P.pause;
  const PK = ['comma', 'semi', 'ellipsis', 'para'];
  const showPunct = () => PK.forEach((k) => { S('p-' + k).value = P.punct[k]; S('o-p-' + k).textContent = (+P.punct[k]).toFixed(2) + ' s'; });
  PK.forEach((k) => S('p-' + k).addEventListener('input', () => { P.punct[k] = +S('p-' + k).value; showPunct(); savePrefs(); }));
  S('p-reset').onclick = () => { P.punct = { ...PUNCT_DEFAULT }; showPunct(); savePrefs(); };
  const riseOn = () => P.rise[P.lang] ?? (P.lang === 'fr');   // par défaut : français oui, créole non
  S('p-rise').checked = riseOn();
  S('p-rise').addEventListener('change', () => { P.rise[P.lang] = S('p-rise').checked; savePrefs(); });
  showPunct();
  const upOut = () => { const v = curVoice(); if (v) P.speeds[v.id] = +sp.value; P.expr = +ex.value; P.pause = +pa.value; S('o-speed').textContent = '×' + (+sp.value).toFixed(2); S('o-expr').textContent = Math.round(P.expr * 100) + ' %'; S('o-pause').textContent = P.pause.toFixed(1) + ' s'; savePrefs(); };
  [sp, ex, pa].forEach((e) => e.addEventListener('input', upOut)); showSpeedFn = showSpeed; showSpeed(); upOut();

  // ----- installation rapide de la voix recommandée -----
  S('dl').onclick = async () => {
    const bar = S('dlbar'); bar.style.display = ''; S('dl').disabled = true;
    const prog = (g, tot) => { bar.firstElementChild.style.width = (100 * g / tot) + '%'; S('dltxt').textContent = `${fmtMB(g)} / ${fmtMB(tot)}`; };
    try {
      if (P.lang === 'fr') { await installCatalogVoice(RECOMMENDED_FR, prog); P.voices.fr = 'cat:' + RECOMMENDED_FR; }
      else { await downloadBaseModel(prog); P.voices.ht = 'base'; }
      voices = await listVoices(); savePrefs(); renderVoices(); toast(t('gen.ready'));
    } catch (e) {
      console.error(e);
      if (isBlocked(e)) { S('dltxt').innerHTML = L('vo.blocked'); S('dl').textContent = '🔄 ' + t('common.retry'); }
      else S('dltxt').textContent = t('common.error') + ' : ' + e.message;
      toast(t('gen.dlfail'), 'bad');
    }
    if (S('dl')) S('dl').disabled = false;
  };

  // ----- génération -----
  let last = null, ctl = null, playing = false;
  S('go').onclick = async () => {
    const voiceId = S('voice').value;
    if (!voiceId) { toast(t('gen.err.novoice'), 'bad'); return; }
    if (!txt.value.trim()) { toast(t('gen.err.notext'), 'bad'); return; }
    stopPlayback(); S('go').disabled = true; S('cancel').classList.remove('hidden'); S('result').classList.add('hidden');
    const bar = S('genbar'); bar.style.display = ''; bar.firstElementChild.style.width = '0';
    ctl = new AbortController();
    try {
      const v = voices.find((x) => x.id === voiceId);
      const dictionary = await loadDictionary(v.lang);
      S('genstat').textContent = t('gen.loading');
      const t0 = performance.now();
      const r = await generate(txt.value, {
        voiceId, speed: +sp.value, expressivity: P.expr, pause: P.pause, punct: P.punct, rise: riseOn(), speaker: P.speakers[voiceId] || 0, dictionary, signal: ctl.signal,
        onProgress: (i, n, s) => { bar.firstElementChild.style.width = (100 * i / n) + '%'; S('genstat').textContent = i < n ? t('gen.sentence', { i: i + 1, n, s: s.slice(0, 60) }) : t('common.done'); },
      });
      last = { samples: r.samples, sr: r.sampleRate, text: txt.value, voice: v.name, lang: v.lang };
      S('rinfo').textContent = t('gen.stat', { d: fmtDur(r.samples.length / r.sampleRate), n: r.sentences.length, s: ((performance.now() - t0) / 1000).toFixed(1) }) + (r.clipsUsed ? ' · 🎤 ' + t('gen.clips', { n: r.clipsUsed }) : '');
      S('result').classList.remove('hidden');
      await saveHistory(last); renderHistory(); play();
    } catch (e) {
      if (e.name === 'AbortError') S('genstat').textContent = t('gen.cancelled');
      else if (e.message === 'MODEL_MISSING') { voices = await listVoices(); renderVoices(); }
      else { console.error(e); S('genstat').textContent = t('common.error') + ' : ' + e.message; toast(t('common.error'), 'bad'); }
    } finally { S('go').disabled = false; S('cancel').classList.add('hidden'); setTimeout(() => (bar.style.display = 'none'), 800); }
  };
  S('cancel').onclick = () => ctl?.abort();

  const play = async () => {
    if (!last) return;
    if (playing) { stopPlayback(); playing = false; S('play').textContent = '▶️ ' + t('gen.play'); return; }
    playing = true; S('play').textContent = '⏹️ ' + t('gen.stopb');
    await playSamples(last.samples, last.sr, () => { playing = false; const b = S('play'); if (b) b.textContent = '▶️ ' + t('gen.play'); });
  };
  S('play').onclick = play;
  const stamp = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  S('wav').onclick = () => last && download(toWavBlob(last.samples, last.sr), `vwa-kreyol-${last.lang || 'ht'}-${stamp()}.wav`);
  S('mp3').onclick = async () => {
    if (!last) return; S('mp3').disabled = true; S('mp3').textContent = 'MP3…';
    try { download(await toMp3Blob(last.samples, last.sr), `vwa-kreyol-${last.lang || 'ht'}-${stamp()}.mp3`); }
    catch (e) { toast('MP3: ' + e.message, 'bad'); }
    finally { S('mp3').disabled = false; S('mp3').textContent = '⬇️ MP3'; }
  };

  // ----- historique -----
  async function saveHistory(l) {
    const id = String(Date.now());
    await dbSet('history', id, { id, text: l.text.slice(0, 4000), voice: l.voice, lang: l.lang, date: Date.now(), dur: l.samples.length / l.sr, wav: toWavBlob(l.samples, l.sr) });
    const all = (await dbEntries('history')).sort((a, b) => b[0] - a[0]);
    for (const [k] of all.slice(30)) await dbDel('history', k);
  }
  async function renderHistory() {
    const all = (await dbEntries('history')).sort((a, b) => b[0] - a[0]);
    const box = S('hist');
    if (!all.length) { box.innerHTML = `<p class="muted">${t('gen.empty')}</p>`; return; }
    box.innerHTML = all.map(([k, h]) => `<div class="item" data-k="${k}"><div class="t"><b>${esc(h.text.slice(0, 70))}${h.text.length > 70 ? '…' : ''}</b><small>${new Date(h.date).toLocaleString()} · ${fmtDur(h.dur)} · ${(h.lang || 'ht').toUpperCase()} · ${esc(h.voice)}</small></div>
      <button class="btn small" data-a="play">▶️</button><button class="btn small" data-a="wav">⬇️</button><button class="btn small danger" data-a="del">🗑️</button></div>`).join('');
  }
  S('hist').addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const k = b.closest('.item').dataset.k; const h = await dbGet('history', k); if (!h) return;
    if (b.dataset.a === 'del') { await dbDel('history', k); renderHistory(); return; }
    if (b.dataset.a === 'wav') { download(h.wav, `vwa-kreyol-${k}.wav`); return; }
    const d = decodeWav(new Uint8Array(await h.wav.arrayBuffer()));
    last = { samples: d.samples, sr: d.sampleRate, text: h.text, voice: h.voice, lang: h.lang };
    S('result').classList.remove('hidden'); S('rinfo').textContent = fmtDur(h.dur);
    playing = false; play();
  });
  renderVoices(); renderHistory();
  return () => { stopPlayback(); ctl?.abort(); };
}
