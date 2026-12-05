"""Vérifie que le phonémiseur Python (entraînement) == JavaScript (application) sur tout le corpus."""
import json, subprocess, sys, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(root / "training"))
from ht_g2p import creole_to_piper_ids, creole_to_phonemes

corpus = json.loads((root / "src/data/corpus.json").read_text(encoding="utf8"))
idmap = json.loads((root / "tests/fr_idmap.json").read_text(encoding="utf8"))
texts = [c["text"] for c in corpus] + ["Mwen pa konprann sa ou di a.", "Ann ale!", "Bonjou, kijan ou ye?"]
js = r"""
import {creoleToPiperIds,creoleToPhonemes} from './src/lib/g2p.js';
import fs from 'node:fs';
const t=JSON.parse(fs.readFileSync(0,'utf8')); const m=JSON.parse(fs.readFileSync('tests/fr_idmap.json','utf8'));
process.stdout.write(JSON.stringify(t.map(x=>[creoleToPhonemes(x).join(''),creoleToPiperIds(x,m)])));
"""
res = subprocess.run(["node", "--input-type=module", "-e", js], input=json.dumps(texts), capture_output=True, text=True, cwd=root, encoding="utf8")
assert res.returncode == 0, res.stderr
out = json.loads(res.stdout)
bad = 0
for t, (ph, ids) in zip(texts, out):
    if "".join(creole_to_phonemes(t)) != ph or creole_to_piper_ids(t, idmap) != ids:
        bad += 1
        print("DIFF", t)
assert bad == 0, f"{bad} différences"
print(f"OK: {len(texts)} phrases identiques JS/Python")
