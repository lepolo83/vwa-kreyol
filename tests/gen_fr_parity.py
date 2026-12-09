"""Génère UNE FOIS tests/fr_parity.json : phonèmes et ids de référence produits par l'outil OFFICIEL Piper
(piper-tts / piper1-gpl : espeak-ng « fr » + piper/phoneme_ids.py) pour 40 phrases françaises ponctuées.
Le fixture est ensuite FIGÉ dans le dépôt ; tests/fr.test.mjs échoue si l'app produit d'autres ids.

Usage (une seule fois, ou si la normalisation change volontairement) :
    pip install piper-tts
    python tests/gen_fr_parity.py            # nécessite tests/voices/fr_FR-siwis-medium.onnx(.json) et fr_FR-tom-medium.onnx(.json)
"""
import json, subprocess, pathlib, warnings
warnings.filterwarnings("ignore")
from piper import PiperVoice

root = pathlib.Path(__file__).resolve().parent.parent
RAW = [
    "Bonjour, comment allez-vous aujourd'hui ?",
    "Quelle belle journée !",
    "Vraiment ? Oui, vraiment.",
    "Il arrive demain ; nous verrons bien : pas de souci.",
    "Attendez… je réfléchis, puis je réponds.",
    "Il a dit : « Quoi ? » et elle a ri.",
    "« Non », répondit-elle, sans rire.",
    "Le chat — un petit chat noir — dort sur le canapé.",
    "Mon frère, qui habite à Paris, viendra samedi.",
    "Premièrement, il faut lire ; deuxièmement, il faut comprendre ; enfin, il faut agir.",
    "Pourquoi pas ? Parce que c'est trop cher !",
    "Elle a acheté 3 pommes, 12 poires et 1 500 grammes de raisin.",
    "Nous sommes le 12/05/2025 et il est 14h30.",
    "Cela coûte 1 500 gourdes, soit 12 dollars.",
    "M. Dupont et Mme Joseph arrivent à 21 heures.",
    "Quoi ?! Tu plaisantes ?",
    "Oh là là, quelle histoire !",
    "Voici la liste : pain, lait, beurre, œufs.",
    "C'est l'été ; il fait chaud, très chaud.",
    "Tu viens ? Je t'attends depuis une heure.",
    "Bien sûr que oui !",
    "Non, merci.",
    "Qui est là ?",
    "Au revoir, et à bientôt.",
    "Un, deux, trois… partez !",
    "Seigneur, merci pour ta fidélité chaque matin.",
    "La montagne est belle en automne, n'est-ce pas ?",
    "Écoutez bien : la réunion commence à 9 heures précises.",
    "Il y a 21 élèves ; 8 garçons et 13 filles.",
    "Mais enfin, que faites-vous là ?",
    "Chut ! Le bébé dort.",
    "Elle chante, il danse, ils rient.",
    "Quel âge as-tu ? J'ai quarante ans.",
    "Hélas ! Il est trop tard…",
    "C'est un rêve — ou peut-être pas.",
    "Voulez-vous du thé, du café ou de l'eau ?",
    "Le prix est de 25,50 euros, taxes comprises.",
    "Pardon, monsieur, où est la gare ?",
    "Nous avons gagné ! Quelle victoire !",
    "Il pleut ; prenez un parapluie, s'il vous plaît.",
]
assert len(RAW) == 40

res = subprocess.run(["node", "tests/fr_parity_norm.mjs"], input=json.dumps(RAW), capture_output=True, text=True, cwd=root, encoding="utf8")
assert res.returncode == 0, res.stderr
items = json.loads(res.stdout)

voices = {vid: PiperVoice.load(str(root / f"tests/voices/{vid}.onnx")) for vid in ("fr_FR-siwis-medium", "fr_FR-tom-medium")}
texts = []
for it in items:
    for t in it["sentences"] + it["segments"]:
        if t not in texts:
            texts.append(t)

ref = []
for t in texts:
    entry = {"text": t, "voices": {}}
    for vid, v in voices.items():
        sents = v.phonemize(t)                        # liste de phrases (listes de phonèmes), comme Piper officiel
        entry["voices"][vid] = [{"ph": "".join(s), "phonemes": s, "ids": v.phonemes_to_ids(s)} for s in sents]
    ref.append(entry)

cfgs = {}
for vid in voices:
    c = json.loads((root / f"tests/voices/{vid}.onnx.json").read_text(encoding="utf8"))
    cfgs[vid] = {"phoneme_id_map": c["phoneme_id_map"], "vowel_clusters": c.get("vowel_clusters", [])}

out = {"configs": cfgs, "generator": "piper-tts (piper1-gpl) PiperVoice.phonemize + phonemes_to_ids", "inputs": items, "reference": ref}
(root / "tests/fr_parity.json").write_text(json.dumps(out, ensure_ascii=False), encoding="utf8")
print(len(items), "textes,", len(ref), "textes uniques à phonémiser ->", "tests/fr_parity.json")
