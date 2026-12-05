"""Génère training/entrainer_ma_voix.ipynb (notebook Google Colab) à partir de cellules lisibles.
Usage : python training/build_notebook.py
Le phonémiseur créole (ht_g2p.py) est embarqué dans le notebook pour qu'il soit autonome."""
import json, pathlib

HERE = pathlib.Path(__file__).resolve().parent
G2P_SRC = (HERE / "ht_g2p.py").read_text(encoding="utf8")

cells = []
def md(src): cells.append({"cell_type": "markdown", "metadata": {}, "source": src.strip("\n").splitlines(True)})
def code(src): cells.append({"cell_type": "code", "execution_count": None, "metadata": {}, "outputs": [], "source": src.strip("\n").splitlines(True)})

md("""
# 🎙️ Vwa Kreyòl — Antrene vwa mwen · Entraîner ma voix
*Développé par Lepolo · com.lepolo.vwakreyol*

**Kreyòl:** Notebook sa a pran ZIP anrejistreman ou yo (soti nan Estidyo aplikasyon an) epi li fè yon **vwa pèsonèl** (**kreyòl** oswa **fransè**) ki mache nan aplikasyon an, **san entènèt**.
Kouri selil yo **youn apre lòt** (▶️ sou gòch). Si Colab koupe, **relanse menm selil yo** : li kontinye kote li te rete.

**Français :** ce notebook prend vos ZIP d'enregistrements (exportés depuis le Studio de l'app) et produit une **voix personnelle** (**créole** ou **française**) utilisable hors ligne dans l'app.
Exécutez les cellules **dans l'ordre** (▶️ à gauche). Si Colab se coupe, **relancez les mêmes cellules** : reprise automatique.

### Pourquoi ces choix techniques ? / Poukisa chwa sa yo ?
- **Point de départ (checkpoint)** : `fr_FR / siwis / medium` (voix française, 1 locutrice, qualité *medium* 22 050 Hz). C'est le meilleur point de départ **mono-locuteur** disponible : les checkpoints `upmc` (2 locuteurs) et `mls` (125 locuteurs) ont une couche « locuteur » différente, moins adaptée à une seule voix. Le créole haïtien partage beaucoup de sons avec le français (ʃ, ʒ, ɛ, ɔ, ɑ̃, ɛ̃, ɔ̃, ɥ…).
- **Français (`fr`)** : phonémisation **espeak-ng « fr »** (comme les voix Piper officielles), c'est le cas le plus simple.
- **Créole (`ht`)** : `espeak-ng` liste une voix `ht` mais elle est expérimentale et absente de beaucoup de versions, et ne tournerait pas dans le navigateur. Nous utilisons donc **notre propre phonémiseur par règles** (l'orthographe IPN est quasi phonétique), qui produit des symboles du jeu **français** connus du checkpoint. Le **même** algorithme est dans l'application : l'app lit le créole exactement comme à l'entraînement.
- **Fichier exporté** : nommé avec la langue et la date, par ex. `vwa-fr-2026-12-05.onnx` + `vwa-fr-2026-12-05.onnx.json`.
- **Licence** : vérifiez la licence du checkpoint de départ (dataset SIWIS, CC-BY 4.0 d'après sa fiche) avant tout usage commercial. Le modèle de base MMS de l'app est, lui, CC-BY-NC.
""")

md("## 0️⃣ Lang · Langue de la voix à entraîner")
code("""
#@title Choisis la lang / Choisissez la langue { run: "auto" }
LANG = "ht" #@param ["ht", "fr"]
import datetime
TODAY = datetime.date.today().isoformat()
print("Lang / Langue :", LANG, "·", "Kreyòl ayisyen" if LANG == "ht" else "Français", "·", TODAY)
""")

md("## 1️⃣ GPU · Verifye GPU a")
code("""
import subprocess
print(subprocess.run(['nvidia-smi','-L'],capture_output=True,text=True).stdout or '❌ Pa gen GPU ! Menu: Runtime → Change runtime type → T4 GPU. / Pas de GPU : Exécution → Modifier le type → GPU')
""")

md("## 2️⃣ Google Drive (sove pwogrè a · sauvegarde de la progression)")
code("""
from google.colab import drive
drive.mount('/content/drive')
import os
WORK_ROOT = '/content/drive/MyDrive/VwaKreyol'
WORK = f'{WORK_ROOT}/{LANG}'          # un dossier SÉPARÉ par langue : les deux voix ne se mélangent jamais
for d in ['dataset/wavs','train','export','cache']:
    os.makedirs(f'{WORK}/{d}', exist_ok=True)
os.makedirs(f'{WORK_ROOT}/zips', exist_ok=True)
print('Dosye travay / dossier de travail :', WORK)
""")

md("""
## 3️⃣ Enstalasyon · Installation (≈ 5–10 min)
Si yon erè parèt isit la, **kopye mesaj la** epi voye l bay Lepolo. / En cas d'erreur, copiez le message.
""")
code("""
%%bash
set -e
apt-get -qq update && apt-get -qq install -y build-essential cmake ninja-build espeak-ng > /dev/null
cd /content
if [ ! -d piper1-gpl ]; then git clone --depth 1 https://github.com/OHF-voice/piper1-gpl.git; fi
cd piper1-gpl
python3 -m pip install -q -e '.[train]'
./build_monotonic_align.sh
echo "✅ Installation terminée"
""")

md("""
## 4️⃣ Mete ZIP yo · Déposer vos ZIP
**Opsyon A (pi fasil sou telefòn / le plus simple sur téléphone)** : mete ZIP yo nan Drive, nan dosye **`VwaKreyol/zips`** (Mon Drive → VwaKreyol → zips), anvan ou kouri selil sa a. Ou ka mete ZIP kreyòl ak fransè ansanm : notebook la pran sèlman sa ki nan lang ou chwazi a.
**Opsyon B** : kouri selil la epi klike « Choose files ».
""")
code("""
import glob, zipfile, shutil, os
zips = sorted(glob.glob(f'{WORK_ROOT}/zips/*.zip'))
if not zips:
    from google.colab import files
    up = files.upload()           # choisissez tous les ZIP (pati 1, pati 2, ...)
    for name, data in up.items():
        open(f'{WORK_ROOT}/zips/{name}', 'wb').write(data)
    zips = sorted(glob.glob(f'{WORK_ROOT}/zips/*.zip'))
print(len(zips), 'ZIP :', [os.path.basename(z) for z in zips])

# Les identifiants français commencent par « vk_f », les créoles par « vk_c » / « vk_u »
is_fr = lambda k: k.startswith('vk_f')
keep = (lambda k: is_fr(k)) if LANG == 'fr' else (lambda k: not is_fr(k))
meta = {}
for z in zips:
    with zipfile.ZipFile(z) as zf:
        for n in zf.namelist():
            base = os.path.basename(n)
            if n.startswith('wavs/') and n.endswith('.wav') and keep(base[:-4]):
                dst = f'{WORK}/dataset/wavs/' + base
                if not os.path.exists(dst):
                    with zf.open(n) as src, open(dst, 'wb') as out: shutil.copyfileobj(src, out)
            elif n.endswith('metadata.csv'):
                for line in zf.read(n).decode('utf8').splitlines():
                    if '|' in line:
                        k, t = line.split('|', 1)
                        if keep(k.strip()): meta[k.strip()] = t.strip()
print(len(meta), 'fraz', 'kreyòl' if LANG == 'ht' else 'fransè', '/ phrases', 'créoles' if LANG == 'ht' else 'françaises')
""")

md("""
## 5️⃣ Prepare done yo · Préparer les données
- verifye chak WAV (mono, 22 050 Hz) · vérifie chaque WAV
- **ht** : konvèti tèks la an **ids fonèm** ak fonemizè kreyòl la · **fr** : espeak-ng « fr » (Piper fè sa li menm)
""")
code("G2P_CODE = '''" + G2P_SRC.replace("\\", "\\\\").replace("'''", "\\'\\'\\'") + "'''\nopen('/content/ht_g2p.py','w',encoding='utf8').write(G2P_CODE)\nimport sys; sys.path.insert(0,'/content')\nfrom ht_g2p import creole_to_piper_ids, creole_to_phonemes\nprint(''.join(creole_to_phonemes('Mwen pa konprann sa ou di a.')))")
code("""
import json, wave, os, csv
from huggingface_hub import hf_hub_download

# Tab fonèm yo (idantik ak checkpoint fransè a) · table des phonèmes du checkpoint fr_FR
cfg_path = hf_hub_download('rhasspy/piper-checkpoints', 'fr/fr_FR/siwis/medium/config.json', repo_type='dataset')
base_cfg = json.load(open(cfg_path, encoding='utf8'))
ID_MAP = base_cfg['phoneme_id_map']
json.dump(ID_MAP, open(f'{WORK}/phonemes.json','w',encoding='utf8'), ensure_ascii=False)

rows, bad, total_sec = [], [], 0.0
for k, text in meta.items():
    p = f'{WORK}/dataset/wavs/{k}.wav'
    if not os.path.exists(p): bad.append((k, 'wav manquant')); continue
    with wave.open(p) as w:
        if w.getframerate() != 22050 or w.getnchannels() != 1 or w.getsampwidth() != 2:
            bad.append((k, f'format {w.getframerate()}Hz/{w.getnchannels()}ch')); continue
        total_sec += w.getnframes() / w.getframerate()
    if LANG == 'ht':
        ids = creole_to_piper_ids(text, ID_MAP)
        if len(ids) < 6: bad.append((k, 'texte trop court')); continue
        rows.append((f'{k}.wav', text, ' '.join(map(str, ids))))
    else:
        if len(text) < 3: bad.append((k, 'texte trop court')); continue
        rows.append((f'{k}.wav', text))

CSV = f'{WORK}/dataset/metadata_train.csv'
with open(CSV, 'w', encoding='utf8', newline='') as f:
    w = csv.writer(f, delimiter='|', quoting=csv.QUOTE_NONE, escapechar='\\\\')
    w.writerows(rows)
print(f'✅ {len(rows)} fraz valid · {total_sec/60:.1f} minit · {len(bad)} rejte')
for b in bad[:10]: print('  rejte:', b)
assert len(rows) >= 300, 'Twò piti : fè omwen 300 fraz / Trop peu de données : au moins 300 phrases (idéal 1500).'
""")

md("## 6️⃣ Telechaje checkpoint la · Télécharger le point de départ (≈ 850 Mo)")
code("""
CKPT = hf_hub_download('rhasspy/piper-checkpoints', 'fr/fr_FR/siwis/medium/epoch=815-step=671824.ckpt', repo_type='dataset', local_dir='/content/base_ckpt')
print(CKPT)
""")

md("""
## 7️⃣ Antrènman · Entraînement 🏋️
- Li **sove otomatikman** nan Drive (`VwaKreyol/<lang>/train`). Si Colab koupe → relanse **selil 0, 2, 4, 5, 6 ak sa a**; li repran. · Sauvegarde auto sur Drive ; en cas de coupure, relancez les cellules 0, 2, 4, 5, 6 puis celle-ci : reprise.
- Ou ka **rete l** (⏹️) nenpòt lè epi ale nan etap 8 pou jwenn yon vwa. Plis l antrene, pi bon li ye (ranje **300–1000 epòk**). · Vous pouvez l'arrêter à tout moment et exporter (étape 8).
- Gardez l'onglet ouvert.
""")
code("""
import glob, os, subprocess
MAX_EPOCHS = 1000     # ⬅️ chanje si ou vle · modifiable
BATCH = 32            # ⬅️ si "out of memory" mete 16 · si "out of memory" mettre 16

def latest_ckpt():
    c = glob.glob(f'{WORK}/train/**/*.ckpt', recursive=True)
    return max(c, key=os.path.getmtime) if c else None

resume = latest_ckpt()
cmd = ['python3','-m','piper_tts.train','fit',
  '--data.voice_name', f'vwa-{LANG}',
  '--data.csv_path', CSV,
  '--data.audio_dir', f'{WORK}/dataset/wavs',
  '--data.num_symbols','256',
  '--data.phoneme_type','espeak',
  '--data.espeak_voice','fr',
  '--data.cache_dir', f'{WORK}/cache',
  '--data.config_path', f'{WORK}/train/config.json',
  '--data.batch_size', str(BATCH),
  '--model.sample_rate','22050',
  '--trainer.max_epochs', str(MAX_EPOCHS),
  '--trainer.default_root_dir', f'{WORK}/train',
]
if LANG == 'ht':   # créole : ids de phonèmes déjà calculés par notre phonémiseur
    cmd += ['--data.dataset_type','phoneme_ids','--data.phonemes_path', f'{WORK}/phonemes.json']
# français : dataset_type « text » (défaut) -> espeak-ng « fr » calcule les phonèmes
if resume:
    print('♻️  Repriz nan / reprise depuis', resume); cmd += ['--ckpt_path', resume]
else:
    print('🆕 Nouvo antrènman / nouvel entraînement (départ checkpoint fr_FR siwis)'); cmd += ['--model.warmstart_ckpt', CKPT]
print(' '.join(cmd))
subprocess.run(cmd, cwd='/content/piper1-gpl', check=False)
""")

md("""
## 8️⃣ Ekspòte vwa a + teste · Exporter et tester 🎧
Kouri sa **lè ou vle** (menm pandan antrènman an poko fini) pou jwenn `.onnx` + `.onnx.json`. · Exportez quand vous voulez.
Non fichye a gen lang lan ak dat la · le nom contient la langue et la date : `vwa-<lang>-<date>.onnx`.
""")
code("""
import json, shutil, subprocess, os, glob
ck = latest_ckpt(); assert ck, 'Pa gen checkpoint ankò · pas encore de checkpoint'
NAME = f'vwa-{LANG}-{TODAY}'
out_onnx = f'{WORK}/export/{NAME}.onnx'
subprocess.run(['python3','-m','piper_tts.train.export_onnx','--checkpoint',ck,'--output-file',out_onnx], cwd='/content/piper1-gpl', check=True)
cfg = json.load(open(f'{WORK}/train/config.json', encoding='utf8'))
cfg['phoneme_id_map'] = cfg.get('phoneme_id_map') or ID_MAP
cfg.setdefault('audio', {})['sample_rate'] = 22050
cfg['vwa_kreyol'] = {'lang': LANG, 'g2p': 'ht-v1' if LANG == 'ht' else 'espeak-fr', 'date': TODAY, 'base_checkpoint': 'fr_FR-siwis-medium', 'by': 'Lepolo'}
json.dump(cfg, open(out_onnx + '.json', 'w', encoding='utf8'), ensure_ascii=False, indent=1)
print('✅', out_onnx, os.path.getsize(out_onnx)//1048576, 'Mo')
""")
code("""
# Tès : li kèk fraz ak modèl ekspòte a · test d'écoute avec le modèle exporté
import numpy as np, onnxruntime as ort, IPython.display as ipd, subprocess
sess = ort.InferenceSession(out_onnx, providers=['CPUExecutionProvider'])
ID = cfg['phoneme_id_map']
def ids_fr(text):
    ipa = subprocess.run(['espeak-ng','-v','fr','-q','--ipa=3',text],capture_output=True,text=True).stdout.replace('\\n',' ').replace('_','').strip()
    ph = [c for c in ipa if c in ID]
    from ht_g2p import phonemes_to_ids
    return phonemes_to_ids(ph, ID)
def say(text):
    ids = np.array([creole_to_piper_ids(text, ID) if LANG == 'ht' else ids_fr(text)], dtype=np.int64)
    feeds = {'input': ids, 'input_lengths': np.array([ids.shape[1]], dtype=np.int64),
             'scales': np.array([0.667, 1.0, 0.8], dtype=np.float32)}
    if any(i.name == 'sid' for i in sess.get_inputs()): feeds['sid'] = np.array([0], dtype=np.int64)
    return sess.run(None, feeds)[0].squeeze()
tests = ['Bonjou tout moun, byenvini nan Vwa Kreyòl.', 'Mwen kontan anpil pou m wè ou jodi a.', 'Seyè, mèsi paske ou bon.'] if LANG == 'ht' else \\
        ['Bonjour tout le monde, bienvenue dans Vwa Kreyòl.', 'Je suis très content de te voir aujourd\\'hui.', 'Seigneur, merci parce que tu es bon.']
for t in tests:
    a = say(t); print(t); ipd.display(ipd.Audio(a, rate=22050))
""")
code("""
# Telechaje sou telefòn lan (oswa pran yo nan Drive: VwaKreyol/<lang>/export) · Télécharger (ou récupérer dans Drive)
from google.colab import files
files.download(out_onnx); files.download(out_onnx + '.json')
""")
md("""
## ✅ Fini! / Terminé !
Nan aplikasyon an : **Vwa yo → Enpòte vwa mwen** → chwazi fichye `.onnx` ak `.onnx.json` → chwazi lang lan.
Dans l'app : *Voix → Importer ma voix* → sélectionnez les deux fichiers → choisissez la langue.

Si vwa a pa bon (son metalik, mo ki pa klè) : kite antrènman an kontinye plis epòk, epi re-ekspòte. · Si la voix est métallique : laissez l'entraînement continuer et ré-exportez.
Pou antrene lòt lang lan : retounen nan selil 0 epi chanje **LANG**. · Pour l'autre langue : retournez à la cellule 0 et changez **LANG**.
""")

nb = {
    "cells": cells,
    "metadata": {
        "colab": {"provenance": [], "gpuType": "T4", "name": "entrainer_ma_voix.ipynb"},
        "kernelspec": {"display_name": "Python 3", "name": "python3"},
        "language_info": {"name": "python"},
        "accelerator": "GPU",
    },
    "nbformat": 4, "nbformat_minor": 0,
}
out = HERE / "entrainer_ma_voix.ipynb"
out.write_text(json.dumps(nb, ensure_ascii=False, indent=1), encoding="utf8")
print("écrit", out, len(cells), "cellules")
