"""Test de synthèse (onnxruntime) : voix créole de base (MMS hat) + voix françaises Piper, sur plusieurs phrases.
Les ids de phonèmes viennent du MÊME code que l'application (tokens MMS ; normalisation + espeak-ng WASM + table de la voix).
Variables : VWA_FR_DIR (dossier contenant déjà les voix), VWA_FR_VOICES (liste d'ids séparés par des virgules)."""
import hashlib, json, os, pathlib, subprocess, sys, urllib.request, wave
import numpy as np
import onnxruntime as ort

root = pathlib.Path(__file__).resolve().parent.parent
out = root / "tests/out"; out.mkdir(exist_ok=True, parents=True)
fails = 0

def write_wav(path, a, sr):
    pcm = (np.clip(a, -1, 1) * 32767).astype(np.int16)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes(pcm.tobytes())

def check(label, a, sr, lo=0.6, hi=14):
    global fails
    dur = len(a) / sr; rms = float(np.sqrt(np.mean(a ** 2))); peak = float(np.max(np.abs(a)))
    ok = bool(np.isfinite(a).all()) and lo < dur < hi and rms > 0.01 and peak <= 1.5
    print(f"{'OK   ' if ok else 'ÉCHEC'} {dur:5.2f}s rms={rms:.3f} peak={peak:.2f}  {label}")
    fails += not ok
    return ok

# ---------------- 1) voix créole de base ----------------
model = root / "public/models/mms-hat.onnx"
if model.exists():
    tokens = {}
    for line in (root / "public/mms-hat-tokens.txt").read_text(encoding="utf8").split("\n"):
        if len(line) >= 3 and line.rsplit(" ", 1)[-1].isdigit():
            t, i = line.rsplit(" ", 1); tokens[t] = int(i)
    sess = ort.InferenceSession(str(model), providers=["CPUExecutionProvider"])
    names = {i.name for i in sess.get_inputs()}
    print("MMS entrées :", [(i.name, i.type) for i in sess.get_inputs()])
    assert {"x", "x_length"} <= names, names

    def synth_ht(text, speed=1.0):
        ids = [0]
        for ch in text.lower():
            if ch in tokens: ids += [tokens[ch], 0]
        feeds = {"x": np.array([ids], dtype=np.int64), "x_length": np.array([len(ids)], dtype=np.int64),
                 "noise_scale": np.array([0.667], dtype=np.float32), "length_scale": np.array([1 / speed], dtype=np.float32),
                 "noise_scale_w": np.array([0.8], dtype=np.float32)}
        return sess.run(None, {k: v for k, v in feeds.items() if k in names})[0].squeeze().astype(np.float32)

    sentences = ["Bonjou tout moun, byenvini nan Vwa Kreyòl.", "Mwen pral ale nan mache demen maten.", "Seyè, mèsi paske ou bon.",
                 "Nou gen twa pitit: de fi ak yon gason.", "Ala bèl jou sa a!", "Kisa ou vle manje jodi a?"]
    for k, s in enumerate(sentences):
        a = synth_ht(s); check("[ht/mms] " + s, a, 16000); write_wav(out / f"ht_base_{k}.wav", a, 16000)
    d1, d2 = len(synth_ht(sentences[1], 1.0)), len(synth_ht(sentences[1], 1.5))
    assert d2 < d1 * 0.85, "la vitesse doit raccourcir l'audio"
else:
    print("(voix créole de base absente : test ignoré)")

# ---------------- 2) voix françaises Piper ----------------
cat = json.loads((root / "src/data/voices-catalog.json").read_text(encoding="utf8"))
want = [x for x in os.environ.get("VWA_FR_VOICES", "fr_FR-siwis-medium,fr_FR-tom-medium,fr_FR-siwis-low").split(",") if x]
vdir = pathlib.Path(os.environ.get("VWA_FR_DIR", root / "tests/voices")); vdir.mkdir(exist_ok=True, parents=True)

def fetch(url, dst, size):
    if dst.exists() and dst.stat().st_size == size: return
    for _ in range(6):
        try:
            urllib.request.urlretrieve(url, dst)
            if dst.stat().st_size == size: return
        except Exception as e:
            print("retry", e)
    raise RuntimeError("téléchargement impossible " + url)

def sha(p):
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""): h.update(b)
    return h.hexdigest()

voices = []
for vid in want:
    v = next((x for x in cat["voices"] if x["id"] == vid), None)
    assert v, vid
    base = f"https://huggingface.co/{cat['repo']}/resolve/{cat['revision']}/{v['path']}/"
    onnx, js = vdir / v["onnx"], vdir / v["json"]
    if not (onnx.exists() and js.exists()):
        fetch(base + v["json"], js, v["json_size"]); fetch(base + v["onnx"], onnx, v["size"])
    assert sha(onnx) == v["sha256"], f"SHA-256 du modèle {vid} invalide"
    assert hashlib.sha256(js.read_bytes()).hexdigest() == v["json_sha256"], f"SHA-256 de la config {vid} invalide"
    print(f"SHA-256 OK : {vid}")
    voices.append((v, onnx, js))

if voices:
    res = subprocess.run(["node", "tests/make_fr_ids.mjs", *[str(j) for _, _, j in voices]], cwd=root, capture_output=True, text=True, encoding="utf8")
    assert res.returncode == 0, res.stderr
    ids_by = json.loads(res.stdout)
    for v, onnx, js in voices:
        cfg = json.loads(js.read_text(encoding="utf8")); sr = cfg["audio"]["sample_rate"]; inf = cfg.get("inference", {})
        s = ort.InferenceSession(str(onnx), providers=["CPUExecutionProvider"]); names = {i.name for i in s.get_inputs()}
        print(v["id"], "entrées :", sorted(names), "sr", sr)
        assert {"input", "input_lengths", "scales"} <= names
        for k, item in enumerate(ids_by[str(js)]):
            ids = np.array([item["ids"]], dtype=np.int64)
            feeds = {"input": ids, "input_lengths": np.array([ids.shape[1]], dtype=np.int64),
                     "scales": np.array([inf.get("noise_scale", 0.667), inf.get("length_scale", 1.0), inf.get("noise_w", 0.8)], dtype=np.float32)}
            if "sid" in names: feeds["sid"] = np.array([0], dtype=np.int64)
            a = s.run(None, feeds)[0].squeeze().astype(np.float32)
            check(f"[fr/{v['id']}] {item['text']}", a, sr); write_wav(out / f"{v['id']}_{k}.wav", a, sr)

assert fails == 0, f"{fails} phrase(s) en échec"
print("SYNTHÈSE OK")
