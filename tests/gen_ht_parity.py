"""Génère UNE FOIS tests/ht_parity.json (créole, ponctuation comprise) :
 - MMS : ids de référence du tokenizer OFFICIEL (transformers VitsTokenizer, facebook/mms-tts-hat) ;
 - phonémiseur maison : phonèmes + ids de référence de training/ht_g2p.py (l'implémentation Python de l'entraînement).
Usage : pip install transformers  puis  python tests/gen_ht_parity.py
"""
import json, subprocess, pathlib, sys, warnings
warnings.filterwarnings("ignore")
from transformers import VitsTokenizer

root = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(root / "training"))
from ht_g2p import creole_to_phonemes, creole_to_piper_ids

RAW = [
    "Kijan ou ye ? Mwen byen, mèsi !",
    "Bonjou, tout moun.",
    "Ann ale ; nou gen anpil bagay pou fè : manje, bwè, dòmi.",
    "Li di : « non » epi li ale…",
    "Kisa w ap fè la a ? Mwen ap travay.",
    "Pa kite m ! Tanpri, ede m.",
    "Poukisa ou pa vini ? Paske m malad.",
    "Se yon bèl jou — solèy la ap klere.",
    "Li achte 3 mango, 12 zoranj ak 500 gram diri.",
    "Sa koute 1 500 goud, sa vle di 12 dola.",
    "Nou nan dat 12/05/2025 e li 14è 30.",
    "Mwen renmen lekòl la, men mwen pa renmen devwa yo.",
    "Eske ou konnen ? Ayiti bèl anpil !",
    "Premye, li liv la ; dezyèm, konprann li ; twazyèm, aplike l.",
    "Ou vin ? Mwen ap tann ou depi yon lè.",
    "Wi, mèsi anpil.",
    "Non, mwen pa vle.",
    "Ki moun ki la ?",
    "Orevwa, e a talè.",
    "Youn, de, twa… ale !",
    "Granmèt, mèsi pou fidelite ou chak maten.",
    "Mòn nan bèl nan sezon otòn, pa vre ?",
    "Koute byen : reyinyon an kòmanse a 9 è egzakteman.",
    "Gen 21 elèv ; 8 gason ak 13 fi.",
    "Men enfen, kisa w ap fè la a ?",
    "Chit ! Ti bebe a ap dòmi.",
    "Li chante, li danse, yo ri.",
    "Ki laj ou ? Mwen gen karant an.",
    "Ayayay ! Li twò ta…",
    "Eske ou vle te, kafe oswa dlo ?",
    "Eskize m, mesye, ki kote estasyon an ye ?",
    "Nou genyen ! Ala yon viktwa !",
    "Lapli ap tonbe ; pran yon parapli, tanpri.",
    "L'ap vini demen, men mwen pa konnen kilè.",
    "Mwen di l : « vini isit la ! »",
    "Sa a se yon tès (vwa kreyòl) ak yon ti pòz.",
    "Dlo, dife, tè, van.",
    "Pa gen pwoblèm.",
    "Bonswa ! Kòman nou ye aswè a ?",
    "Mwen la, mwen pa pè.",
]

res = subprocess.run(["node", "tests/ht_parity_norm.mjs"], input=json.dumps(RAW), capture_output=True, text=True, cwd=root, encoding="utf8")
assert res.returncode == 0, res.stderr
items = json.loads(res.stdout)

tk = VitsTokenizer.from_pretrained("facebook/mms-tts-hat")
idmap = json.loads((root / "tests/fr_idmap.json").read_text(encoding="utf8"))
texts = []
for it in items:
    for t in it["sentences"] + it["segments"]:
        if t not in texts:
            texts.append(t)
ref = [{"text": t, "mms_ids": tk(t)["input_ids"], "g2p_ph": "".join(creole_to_phonemes(t)), "g2p_ids": creole_to_piper_ids(t, idmap)} for t in texts]
out = {"generator": "transformers VitsTokenizer facebook/mms-tts-hat + training/ht_g2p.py", "inputs": items, "reference": ref}
(root / "tests/ht_parity.json").write_text(json.dumps(out, ensure_ascii=False), encoding="utf8")
print(len(items), "textes,", len(ref), "textes uniques ->", "tests/ht_parity.json")
