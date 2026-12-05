"""Test de synthèse de la voix de base (MMS hat ONNX) sur plusieurs phrases, avec la MÊME tokenisation que l'app."""
import json, pathlib, sys, wave
import numpy as np
import onnxruntime as ort

root = pathlib.Path(__file__).resolve().parent.parent
model = root / "public/models/mms-hat.onnx"
tokens = {}
for line in (root / "public/mms-hat-tokens.txt").read_text(encoding="utf8").split("\n"):
    if len(line) >= 3 and line.rsplit(" ", 1)[-1].isdigit():
        t, i = line.rsplit(" ", 1)
        tokens[t] = int(i)

sess = ort.InferenceSession(str(model), providers=["CPUExecutionProvider"])
print("entrées :", [(i.name, i.type, i.shape) for i in sess.get_inputs()])
print("sorties :", [(o.name, o.type, o.shape) for o in sess.get_outputs()])
names = {i.name for i in sess.get_inputs()}
assert {"x", "x_length"} <= names, names

def ids_for(text):
    ids = [0]
    for ch in text.lower():
        if ch in tokens:
            ids += [tokens[ch], 0]
    return ids

def synth(text, speed=1.0, noise=0.667, noise_w=0.8):
    ids = ids_for(text)
    feeds = {"x": np.array([ids], dtype=np.int64), "x_length": np.array([len(ids)], dtype=np.int64),
             "noise_scale": np.array([noise], dtype=np.float32), "length_scale": np.array([1 / speed], dtype=np.float32),
             "noise_scale_w": np.array([noise_w], dtype=np.float32)}
    feeds = {k: v for k, v in feeds.items() if k in names}
    return sess.run(None, feeds)[0].squeeze().astype(np.float32)

sentences = [
    "Bonjou tout moun, byenvini nan Vwa Kreyòl.",
    "Mwen pral ale nan mache demen maten.",
    "Seyè, mèsi paske ou bon.",
    "Nou gen twa pitit: de fi ak yon gason.",
    "Ala bèl jou sa a!",
    "Kisa ou vle manje jodi a?",
]
out = root / "tests/out"; out.mkdir(exist_ok=True, parents=True)
fails = 0
for k, s in enumerate(sentences):
    a = synth(s)
    dur = len(a) / 16000
    rms = float(np.sqrt(np.mean(a ** 2)))
    peak = float(np.max(np.abs(a)))
    ok = np.isfinite(a).all() and 0.6 < dur < 12 and rms > 0.01 and peak <= 1.5
    print(f"{'OK ' if ok else 'ÉCHEC'} {dur:5.2f}s rms={rms:.3f} peak={peak:.2f}  {s}")
    fails += not ok
    pcm = (np.clip(a, -1, 1) * 32767).astype(np.int16)
    with wave.open(str(out / f"base_{k}.wav"), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000); w.writeframes(pcm.tobytes())
# la vitesse doit changer la durée
d1, d2 = len(synth(sentences[1], 1.0)), len(synth(sentences[1], 1.5))
print("durée ×1.0 =", d1, " ×1.5 =", d2); assert d2 < d1 * 0.85
assert fails == 0, f"{fails} phrase(s) en échec"
print("SYNTHÈSE OK")
