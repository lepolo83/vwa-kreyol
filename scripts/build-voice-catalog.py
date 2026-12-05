"""Construit src/data/voices-catalog.json : voix Piper fr_FR officielles, ÉPINGLÉES sur une révision précise du dépôt
rhasspy/piper-voices (les fichiers ne changent donc jamais), avec taille et SHA-256 pour vérification."""
import json, hashlib, urllib.request, sys
REPO = "rhasspy/piper-voices"
def get(url, binary=False):
    last = None
    for _ in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "vwa-kreyol-build"}), timeout=90) as r:
                d = r.read()
                return d if binary else d.decode("utf8")
        except Exception as e:
            last = e
    raise last
rev = json.loads(get(f"https://huggingface.co/api/models/{REPO}"))["sha"]
VOICES = [  # (dossier, qualité, étiquette courte)
    ("siwis", "medium"), ("tom", "medium"), ("upmc", "medium"), ("mls", "medium"), ("gilles", "low"), ("siwis", "low"),
]
out = {"revision": rev, "repo": REPO, "voices": []}
for name, q in VOICES:
    base = f"fr/fr_FR/{name}/{q}"
    tree = json.loads(get(f"https://huggingface.co/api/models/{REPO}/tree/{rev}/{base}"))
    files = {x["path"].split("/")[-1]: x for x in tree}
    onnx = next(v for k, v in files.items() if k.endswith(".onnx"))
    jname = onnx["path"].split("/")[-1] + ".json"
    jbytes = get(f"https://huggingface.co/{REPO}/resolve/{rev}/{base}/{jname}", binary=True)
    cfg = json.loads(jbytes)
    card = get(f"https://huggingface.co/{REPO}/resolve/{rev}/{base}/MODEL_CARD")
    out["voices"].append({
        "id": f"fr_FR-{name}-{q}", "lang": "fr", "name": name, "quality": q,
        "path": base, "onnx": onnx["path"].split("/")[-1], "json": jname,
        "size": onnx["size"], "sha256": onnx["lfs"]["oid"],
        "json_sha256": hashlib.sha256(jbytes).hexdigest(), "json_size": len(jbytes),
        "sample_rate": cfg["audio"]["sample_rate"], "num_speakers": cfg.get("num_speakers", 1),
        "espeak": cfg["espeak"]["voice"], "speakers": list(cfg.get("speaker_id_map", {}).keys())[:200],
        "card": card.strip(),
    })
    print(name, q, onnx["size"], onnx["lfs"]["oid"][:10], cfg.get("num_speakers"), repr(card[:140]))
json.dump(out, open("src/data/voices-catalog.json", "w", encoding="utf8"), ensure_ascii=False, indent=1)
