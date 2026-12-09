"""Parité EXACTE des phonèmes (ponctuation comprise) entre le phonémiseur de l'app (piper_phonemize WASM, espeak-ng « fr »)
et la bibliothèque officielle `piper-phonemize` (pip, celle avec laquelle les voix Piper ont été entraînées),
sur les 123 textes du fixture tests/fr_parity.json.
CI : pip install piper-phonemize (Linux, Python 3.11) ; REQUIRE_OFFICIAL=1 rend l'absence de la bibliothèque bloquante."""
import json, os, pathlib, subprocess, sys

root = pathlib.Path(__file__).resolve().parent.parent
try:
    import piper_phonemize as pp
except ImportError:
    if os.environ.get("REQUIRE_OFFICIAL") == "1":
        raise
    print("SKIP : piper-phonemize indisponible sur cette plateforme (testé en CI sous Linux)")
    sys.exit(0)

fx = json.loads((root / "tests/fr_parity.json").read_text(encoding="utf8"))
texts = [r["text"] for r in fx["reference"]]
js = r"""
import { createRequire } from 'node:module'; import fs from 'node:fs';
import { phonemizeBatch } from './src/lib/espeak.js'; import { splitPhonemeSentences } from './src/lib/g2p.js';
const require = createRequire(import.meta.url);
const dir = new URL('./node_modules/@diffusionstudio/piper-wasm/build/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const create = require(dir + 'piper_phonemize.js');
const texts = JSON.parse(fs.readFileSync(0, 'utf8'));
const ph = await phonemizeBatch(create, texts, 'fr', (f) => dir + f);
process.stdout.write(JSON.stringify(ph.map((p) => splitPhonemeSentences(p))));
"""
res = subprocess.run(["node", "--input-type=module", "-e", js], input=json.dumps(texts), capture_output=True, text=True, cwd=root, encoding="utf8")
assert res.returncode == 0, res.stderr
app = json.loads(res.stdout)
bad = 0
for t, mine in zip(texts, app):
    # piper-phonemize renvoie parfois une dernière « phrase » VIDE après un « ? » suivi d'un guillemet fermant : aucun phonème, ignorée
    official = [x for x in pp.phonemize_espeak(t, "fr") if x]
    if mine != official:
        bad += 1
        print("DIFF", repr(t), "\n  app     :", ["".join(s) for s in mine], "\n  official:", ["".join(s) for s in official])
assert bad == 0, f"{bad} textes différents de piper-phonemize"
print(f"OK : {len(texts)} textes, phonèmes identiques à piper-phonemize officiel (ponctuation comprise)")
