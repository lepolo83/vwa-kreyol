# Vwa Kreyòl 🎙️

Générateur de voix off en **créole haïtien** et en **français**, 100 % **hors ligne** (PWA), pour téléphone et PC Windows (sans droits admin).
**Développé par Lepolo** · identifiant technique `com.lepolo.vwakreyol` · interface en créole ou en français.

## Fonctions
- **Voix créole de base** : Meta MMS-TTS (`facebook/mms-tts-hat`, **CC-BY-NC 4.0 — usage non commercial**), ONNX déjà converti
  (`willwade/mms-tts-multilingual-models-onnx/hat`, format sherpa-onnx). Le workflow le télécharge (SHA-256 vérifié) et le publie avec le site.
- **Voix françaises Piper officielles** (`rhasspy/piper-voices`, fr_FR) : siwis, tom, upmc, mls (medium) + gilles, siwis (low), phonémisées par **espeak-ng « fr » en WASM**
  (`@diffusionstudio/piper-wasm`, MIT). Chaque voix affiche sa licence.
- **Gestionnaire de voix** : télécharger une fois (barre de progression, vérification SHA-256), écouter un exemple, supprimer,
  **exporter / importer toutes les voix** dans un fichier (transfert téléphone ↔ PC sans internet). Voix importées marquées « Vwa mwen / Ma voix ».
- **Générateur** : langue → voix (→ locuteur), découpage en phrases, pause / vitesse / expressivité, WAV + MP3, historique.
  Normalisation **créole** (nombres, dates, goud/dola, emojis) et **française** (nombres 70/80/90, « et un », dates, heures, euros/dollars/gourdes, M., Mme, Dr, ordinaux…).
- **Dictionnaire de prononciation** séparé par langue (français pré-rempli : Lepolo, Caracol, CODEVI, villes haïtiennes), import/export JSON.
- **Studio** : corpus de 1 800+ phrases créoles et 1 690+ phrases françaises (tous les sons du français), enregistrement WAV mono 22 050 Hz 16 bits, contrôle qualité,
  export ZIP LJSpeech par lots — **enregistrements, compteurs et exports séparés par langue**.
- **Ma voix** : notebook Colab (`training/entrainer_ma_voix.ipynb`, choix `ht` / `fr`) → `vwa-<langue>-<date>.onnx` + `.onnx.json` importable dans l'app.
- Guide pas à pas créole + français : [`GUIDE.md`](GUIDE.md) (affiché aussi dans l'app : Plis → Èd).

## 🎚️ Ponctuation, pauses, vitesse
- La ponctuation (`, ; : . ? ! …`) traverse toute la chaîne (normalisation → phrases → phonémisation espeak-ng → ids) et les ids sont **identiques à ceux de Piper officiel** (test de parité figé : `tests/fr_parity.json`, `tests/gen_fr_parity.py`).
  Le créole MMS (vocabulaire sans ponctuation) est vérifié contre le tokenizer officiel (`tests/ht_parity.json`).
- **Pauses réglables** : virgule 0,15 s, `;` et `:` 0,25 s, `…` 0,4 s, paragraphe 0,8 s (générateur → « Pauses de ponctuation »), en plus de la pause entre phrases.
- **Vitesse** mémorisée par voix, **×0,90 par défaut en français** (×1,00 = vitesse d'origine de la voix, `length_scale` du `.onnx.json`) ; l'**expressivité** part des valeurs `noise_scale` / `noise_w` de la voix.
- **Montée des questions** (case à cocher, activée en français) : les voix Piper ne montent pas toutes en fin de question.
- `tests/prosody_report.py` (CI) génère les WAV avant/après et mesure : questions plus hautes que les affirmations, virgules = silence, débit 10–16 phonèmes/s.

## 🔒 Voix stables : une voix installée ne change jamais
- Le catalogue est **épinglé** sur une révision précise de `rhasspy/piper-voices` (`src/data/voices-catalog.json`) avec **taille + SHA-256** : un fichier non conforme est refusé.
- **Aucune vérification de mise à jour** de voix n'existe dans l'app ; installer une voix déjà présente est refusé ; l'import d'archive **n'écrase jamais** une voix existante.
- Stockage séparé de l'application : voix (IndexedDB `voices`, cache `vwa-models-v1`) et enregistrements (IndexedDB `recs`) ne sont jamais touchés par une mise à jour.
  Le service worker ne remplace/supprime que ses propres caches `vwa-app-<version>` ; les gros runtimes (ONNX, espeak-ng) ne sont retéléchargés que si leur empreinte change.
  La base IndexedDB n'a que des migrations **additives** (aucune suppression de magasin). `tests/e2e.mjs` vérifie ces garanties (SHA-256 des voix, des enregistrements avant/après une mise à jour simulée).

## Développement
```bash
npm install
npm run dev                         # http://localhost:5173
npm test                            # tests unitaires (HT + FR + espeak-ng + i18n + ZIP)
python tests/test_g2p_parity.py     # G2P Python == JavaScript
npm run build                       # dist/ + service worker
```
Le modèle créole (114 Mo) n'est pas dans Git : placez-le dans `public/models/mms-hat.onnx` pour tester en local (le workflow le télécharge).

## Déploiement (GitHub Pages)
`.github/workflows/deploy.yml` : tests unitaires → modèle créole (SHA-256) → test de synthèse onnxruntime (créole + 3 voix françaises, SHA-256 des voix)
→ build → test navigateur Playwright (**PWA, 2 voix FR + créole, studio par langue, export/import des voix, mode hors ligne, mise à jour de l'app**) → déploiement.
Dans le dépôt : *Settings → Pages → Source : GitHub Actions*.

## Licences
Code : © Lepolo. Voix créole de base : CC-BY-NC 4.0 (Meta). Voix françaises : licences par voix (CC-BY 4.0, CC-BY-SA 4.0, CC0, AGPLv3…) affichées dans l'app.
ONNX Runtime Web : MIT · piper-wasm (espeak-ng, piper-phonemize) : MIT/GPL · lamejs : LGPL.
