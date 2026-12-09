"""Test d'écoute automatisé : WAV AVANT / APRÈS correction + mesures objectives de prosodie.

Pour chaque voix (siwis, tom, upmc medium) et chacun des deux modes :
  avant : comportement d'avant la correction (« ; » -> « , », une phrase = un segment, pas de PAD après BOS, ×1,00)
  apres : code actuel de l'app (ponctuation conservée, pauses de ponctuation, PAD officiel, ×0,90 par défaut)
Les WAV sont écrits dans tests/out/prosody/ (publiés en artefact du workflow).

Mesures (échec = code retour 1) sur le mode « apres » :
  - les QUESTIONS finissent plus haut (F0 en demi-tons par rapport à la médiane de la phrase) que les AFFIRMATIONS ;
  - les VIRGULES produisent un silence ;
  - le DÉBIT à ×1,00 est entre 10 et 16 phonèmes par seconde (hors silences) ;
  - la durée écrite dans chaque WAV = nombre d'échantillons / taux d'échantillonnage de la voix.
"""
import json, os, re, subprocess, sys, tempfile, wave, pathlib
import numpy as np
import onnxruntime as ort

ROOT = pathlib.Path(__file__).resolve().parent.parent
VDIR = pathlib.Path(os.environ.get("VWA_FR_DIR", ROOT / "tests/voices"))
OUT = ROOT / "tests/out/prosody"; OUT.mkdir(parents=True, exist_ok=True)
VOICES = [v for v in os.environ.get("VWA_REPORT_VOICES", "fr_FR-siwis-medium,fr_FR-tom-medium,fr_FR-upmc-medium").split(",") if v]

TEXT = ("Bonjour à tous, et bienvenue dans cette présentation. Comment allez-vous aujourd'hui ? Très bien, merci !\n"
        "Alors, commençons : premièrement, la voix ; deuxièmement, le rythme… Vous êtes prêts ? Allons-y !\n"
        "Deuxième paragraphe, avec une pause plus longue. Pourquoi pas ? C'est une bonne idée.")
QUESTIONS = ["Comment allez-vous aujourd'hui ?", "Vous êtes prêts ?", "Pourquoi pas ?", "Est-ce que tu viens demain ?", "Où est la gare ?", "Tu as compris ?",
             "Quelle heure est-il ?", "Avez-vous bien dormi ?", "Que voulez-vous manger ce soir ?", "Il est déjà parti ?"]
STATEMENTS = ["Je vais très bien aujourd'hui.", "Nous sommes prêts.", "C'est une bonne idée.", "Il viendra demain matin.", "La gare est à droite.", "J'ai bien compris.",
              "Il est huit heures.", "Nous avons bien dormi.", "Je veux manger du riz ce soir.", "Il est déjà parti."]
COMMAS = ["Bonjour, mon ami, comment vas-tu aujourd'hui.", "Elle chante, il danse, ils rient tous ensemble.", "D'abord, il faut lire, ensuite, il faut écrire."]
RATE_TEXT = "Bonjour à tous et bienvenue dans cette présentation. Nous allons parler de la voix et du rythme. La montagne est belle en automne."


def plan(text, config, mode, speed=None):
    res = subprocess.run(["node", "tests/plan_ids.mjs"], input=json.dumps({"text": text, "config": config, "mode": mode, "speed": speed}),
                         capture_output=True, text=True, cwd=ROOT, encoding="utf8")
    assert res.returncode == 0, res.stderr
    return json.loads(res.stdout)


def rise(audio, sr):
    with tempfile.TemporaryDirectory() as d:
        i, o = pathlib.Path(d) / "i.f32", pathlib.Path(d) / "o.f32"
        i.write_bytes(audio.astype("<f4").tobytes())
        res = subprocess.run(["node", "tests/rise.mjs", str(i), str(sr), str(o)], capture_output=True, text=True, cwd=ROOT, encoding="utf8")
        assert res.returncode == 0, res.stderr
        return np.frombuffer(o.read_bytes(), dtype="<f4").copy()


class Voice:
    def __init__(self, vid):
        self.id = vid
        self.config = json.loads((VDIR / f"{vid}.onnx.json").read_text(encoding="utf8"))
        self.sess = ort.InferenceSession(str(VDIR / f"{vid}.onnx"), providers=["CPUExecutionProvider"])
        self.sr = self.config["audio"]["sample_rate"]
        self.has_sid = "sid" in [i.name for i in self.sess.get_inputs()]

    def run(self, ids, scales):
        feeds = {"input": np.array([ids], dtype=np.int64), "input_lengths": np.array([len(ids)], dtype=np.int64), "scales": np.array(scales, dtype=np.float32)}
        if self.has_sid: feeds["sid"] = np.array([0], dtype=np.int64)
        a = self.sess.run(None, feeds)[0]
        return np.clip(np.squeeze(a).astype(np.float32), -1, 1)

    def synth(self, text, mode, speed=None):
        p = plan(text, self.config, mode, speed)
        assert p["sr"] == self.sr
        parts, nph = [], 0
        for i, seg in enumerate(p["segments"]):
            audio = np.concatenate([self.run(ids, p["scales"]) for ids in seg["ids"]]) if seg["ids"] else np.zeros(0, np.float32)
            if mode == "apres" and re.search(r"\?[\s\"')\]»”’]*$", seg["text"]) and len(audio):
                audio = rise(audio, self.sr)         # montée de fin de question (même code JS que l'app)
            parts.append(audio)
            nph += seg["phonemes"]
            if seg["pauseAfter"] > 0 and i < len(p["segments"]) - 1:
                parts.append(np.zeros(round(seg["pauseAfter"] * self.sr), dtype=np.float32))
        a = np.concatenate(parts) if parts else np.zeros(0, np.float32)
        pk = float(np.max(np.abs(a))) if len(a) else 0
        if pk > 0: a = a * (0.9 / pk)            # même normalisation de crête que l'app
        return a, nph


def write_wav(path, a, sr):
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes((np.clip(a, -1, 1) * 32767).astype("<i2").tobytes())
    with wave.open(str(path), "rb") as r:
        return r.getnframes() / r.getframerate(), r.getframerate()


def frames(a, sr, win=0.04, hop=0.01):
    n, h = int(win * sr), int(hop * sr)
    return [a[i:i + n] for i in range(0, max(0, len(a) - n), h)], hop


def f0_track(a, sr, fmin=60, fmax=450):
    fr, hop = frames(a, sr)
    if not fr: return [], hop
    rms = np.array([np.sqrt(np.mean(f ** 2) + 1e-12) for f in fr]); thr = 0.15 * np.max(rms)
    out = []
    lo, hi = int(sr / fmax), int(sr / fmin)
    for f, e in zip(fr, rms):
        if e < thr: out.append(0.0); continue
        f = f - np.mean(f)
        ac = np.correlate(f, f, "full")[len(f) - 1:]
        if ac[0] <= 0 or hi >= len(ac): out.append(0.0); continue
        k = lo + int(np.argmax(ac[lo:hi])); r = ac[k] / ac[0]
        out.append(sr / k if r > 0.45 else 0.0)
    return out, hop


def end_rise_semitones(a, sr):
    """Hauteur de la fin de phrase (médiane des 6 dernières trames voisées) par rapport à la médiane de la phrase, en demi-tons."""
    f0, _ = f0_track(a, sr)
    v = [x for x in f0 if x > 0]
    if len(v) < 12: return None
    return 12 * np.log2(np.median(v[-6:]) / np.median(v))


def silences(a, sr, min_len=0.10, thr_db=-42):
    """Silences INTERNES (hors début/fin) de durée >= min_len, en secondes."""
    hop = int(0.01 * sr); n = len(a) // hop
    if n < 5: return []
    e = np.array([np.sqrt(np.mean(a[i * hop:(i + 1) * hop] ** 2) + 1e-12) for i in range(n)])
    db = 20 * np.log10(e / (np.max(e) + 1e-12)); quiet = db < thr_db
    idx = np.where(~quiet)[0]
    if len(idx) == 0: return []
    first, last = idx[0], idx[-1]; out = []; run = 0
    for i in range(first, last + 1):
        if quiet[i]: run += 1
        else:
            if run * 0.01 >= min_len: out.append(run * 0.01)
            run = 0
    return out


def speech_seconds(a, sr, min_len=0.10, thr_db=-42):
    """Durée parlée = durée totale - début/fin silencieux - silences internes >= min_len."""
    hop = int(0.01 * sr); n = len(a) // hop
    e = np.array([np.sqrt(np.mean(a[i * hop:(i + 1) * hop] ** 2) + 1e-12) for i in range(n)])
    db = 20 * np.log10(e / (np.max(e) + 1e-12)); idx = np.where(db >= thr_db)[0]
    total = (idx[-1] - idx[0] + 1) * 0.01
    return total - sum(silences(a, sr, min_len, thr_db))


def main():
    rep, fails = {}, []
    for vid in VOICES:
        v = Voice(vid); r = rep[vid] = {"sr": v.sr}
        # --- WAV avant / après : même texte ---
        for mode in ("avant", "apres"):
            a, _ = v.synth(TEXT, mode)
            dur, sr = write_wav(OUT / f"{vid}_{mode}.wav", a, v.sr)
            r[f"duree_{mode}"] = round(dur, 2)
            if abs(dur - len(a) / v.sr) > 1e-3 or sr != v.sr: fails.append(f"{vid} {mode}: durée WAV {dur} != {len(a) / v.sr}")
        # --- questions plus hautes que les affirmations (mode apres) ---
        for mode in ("avant", "apres"):
            q = [end_rise_semitones(v.synth(t, mode)[0], v.sr) for t in QUESTIONS]
            s = [end_rise_semitones(v.synth(t, mode)[0], v.sr) for t in STATEMENTS]
            q = [x for x in q if x is not None]; s = [x for x in s if x is not None]
            r[f"fin_questions_{mode}_st"] = round(float(np.mean(q)), 2); r[f"fin_affirmations_{mode}_st"] = round(float(np.mean(s)), 2)
        if not r["fin_questions_apres_st"] > r["fin_affirmations_apres_st"] + 0.5:
            fails.append(f"{vid}: les questions ne finissent pas plus haut ({r['fin_questions_apres_st']} <= {r['fin_affirmations_apres_st']} demi-tons)")
        # --- virgules -> silences ---
        for mode in ("avant", "apres"):
            tot = sum(len(silences(v.synth(t, mode)[0], v.sr)) for t in COMMAS)
            r[f"silences_virgules_{mode}"] = tot
        nb_commas = sum(t.count(",") for t in COMMAS)
        r["virgules"] = nb_commas
        if r["silences_virgules_apres"] < nb_commas: fails.append(f"{vid}: {r['silences_virgules_apres']} silences pour {nb_commas} virgules")
        # --- débit à ×1,00 (phonèmes/s hors silences) ---
        a, nph = v.synth(RATE_TEXT, "apres", speed=1.0)
        r["debit_x1_phon_par_s"] = round(nph / speech_seconds(a, v.sr), 1)
        if not 10 <= r["debit_x1_phon_par_s"] <= 16: fails.append(f"{vid}: débit {r['debit_x1_phon_par_s']} phonèmes/s hors de 10-16")
        a09, _ = v.synth(RATE_TEXT, "apres")       # vitesse par défaut ×0,90
        r["debit_defaut_x090_phon_par_s"] = round(nph / speech_seconds(a09, v.sr), 1)
        if not r["debit_defaut_x090_phon_par_s"] < r["debit_x1_phon_par_s"]: fails.append(f"{vid}: ×0,90 pas plus lent que ×1,00")
    (OUT / "rapport.json").write_text(json.dumps(rep, indent=1, ensure_ascii=False), encoding="utf8")
    print(json.dumps(rep, indent=1, ensure_ascii=False))
    if fails:
        print("\nÉCHECS :\n - " + "\n - ".join(fails)); sys.exit(1)
    print("\nProsodie OK")


if __name__ == "__main__":
    main()
