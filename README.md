# Vwa Kreyòl 🎙️

Générateur de voix off en **créole haïtien**, 100 % **hors ligne** (PWA), pour téléphone et PC Windows (sans droits admin).
**Développé par Lepolo** · identifiant technique `com.lepolo.vwakreyol`.

- **Voix de base** : Meta MMS-TTS créole haïtien (`facebook/mms-tts-hat`, **CC-BY-NC 4.0 — usage non commercial**), au format ONNX déjà converti
  (`willwade/mms-tts-multilingual-models-onnx/hat`, format sherpa-onnx), exécuté dans le navigateur avec `onnxruntime-web` (WASM).
  Le workflow GitHub télécharge ce fichier (vérifié par SHA-256) et le **publie avec le site** : l'app ne dépend d'aucun serveur tiers au runtime.
- **Générateur** : découpage en phrases, pause/vitesse/expressivité, normalisation (nombres → lettres créoles, dates, montants goud/dola, emojis), WAV + MP3 (lamejs), historique.
- **Dictionnaire de prononciation** appliqué avant la synthèse (import/export JSON).
- **Studio** : corpus de 1 800+ phrases, enregistrement WAV mono 22 050 Hz 16 bits, contrôle qualité, export ZIP LJSpeech par lots.
- **Ma voix** : notebook Colab (`training/entrainer_ma_voix.ipynb`) → fichier `.onnx` + `.onnx.json` importable dans l'app.
- Guide pas à pas (créole + français) : [`GUIDE.md`](GUIDE.md), aussi affiché dans l'app (Plis → Èd).

## Développement

```bash
npm install
npm run dev            # http://localhost:5173
npm test               # tests unitaires
python tests/test_g2p_parity.py   # G2P Python == JavaScript
npm run build          # dist/ + service worker (précache)
```
Le modèle de base (114 Mo) n'est pas dans Git : placez-le dans `public/models/mms-hat.onnx` pour tester en local
(le workflow le télécharge automatiquement).

## Déploiement (GitHub Pages)

`.github/workflows/deploy.yml` : tests → téléchargement du modèle → test de synthèse → build → test navigateur (Playwright, **y compris hors ligne**) → déploiement.
Dans le dépôt : *Settings → Pages → Source : GitHub Actions*.

## Ma voix : choix techniques

Voir l'introduction du notebook. En bref : fine-tuning de `piper1-gpl` à partir du checkpoint `fr_FR-siwis-medium`, avec un **phonémiseur créole par règles**
(`training/ht_g2p.py`, identique à `src/lib/g2p.js`) qui produit des symboles du jeu français. L'app n'a donc pas besoin d'espeak-ng.

## Licences
Code : © Lepolo. Modèle de base : CC-BY-NC 4.0 (Meta). ONNX Runtime Web : MIT. lamejs : LGPL.
