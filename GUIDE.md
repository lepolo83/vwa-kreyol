# Gid pou Vwa Kreyòl · Guide Vwa Kreyòl

Gid sa a fèt pou yon moun ki travay ak **telefòn li**, san jagon teknik. Chak etap gen **kreyòl** anvan, epi **fransè** anba.
*Ce guide est pensé pour travailler depuis un téléphone, sans jargon. Chaque étape est en créole puis en français.*

---

## 1. Enstale aplikasyon an · Installer l'application

**Kreyòl.** Louvri lyen aplikasyon an nan Chrome (Android) oswa Edge/Chrome (Windows).
Sou Android: klike sou menu a (3 pwen) → **Enstale aplikasyon** (oswa **Ajoute sou ekran dakèy**).
Sou Windows: klike ikòn **Enstale** nan bò adrès la (oswa bouton **Enstale** anlè nan aplikasyon an). Pa gen dwa administratè ki nesesè.

**Français.** Ouvrez le lien de l'app dans Chrome (Android) ou Edge/Chrome (Windows). Android : menu (3 points) → *Installer l'application*. Windows : icône *Installer* dans la barre d'adresse ou bouton *Enstale* en haut de l'app. Aucun droit administrateur requis.

## 2. Premye lansman · Premier lancement

**Kreyòl.** Ale nan onglè **Jenere**. Klike **Telechaje vwa a**. Li gen ≈ 110 Mo, kidonk sèvi ak Wi-Fi. Fè sa **yon sèl fwa**. Apre sa, aplikasyon an mache **san entènèt** (mòd avyon pa gen pwoblèm).

**Français.** Onglet *Jenere* → *Telechaje vwa a* (≈ 110 Mo, une seule fois, de préférence en Wi-Fi). Ensuite tout marche hors ligne, même en mode avion.

## 3. Jenere yon vwa òf · Générer une voix off

1. Kole oswa ekri tèks ou a. *Collez ou écrivez votre texte.*
2. Chwazi vwa a, vitès la, ekspresivite a ak poz ant fraz yo. *Réglez voix, vitesse, expressivité, pause.*
3. Klike **Jenere vwa a**. Tann. *Attendez la fin.*
4. **Tande** l, epi telechaje an **WAV** (pi bon kalite) oswa **MP3** (pi lejè). *Écoutez, puis exportez en WAV ou MP3.*

Chif yo (1, 2, 3 …), dat, lajan (goud, dola) ak emoji yo trete otomatikman.
*Les nombres, dates, montants et emojis sont gérés automatiquement.*

## 4. Aprann pwononsyasyon · Dictionnaire de prononciation

**Kreyòl.** Si aplikasyon an pa di yon mo byen, ale nan **Pwononsyasyon**. Ekri mo a jan l ekri, epi jan w vle tande l. Klike **Tande** pou teste. Klike **Ajoute**. Depi lè sa a, li aplike otomatikman.

**Français.** Si un mot est mal prononcé : onglet *Pwononsyasyon* → mot écrit + façon de le dire → *Tande* pour tester → *Ajoute*. Import/export JSON possible.

## 5. Anrejistre pwòp vwa ou · Enregistrer votre voix (Estidyo)

**Kreyòl.**
1. Ale nan **Estidyo**. Chwazi yon kote trankil (pa gen van, pa gen frijidè, pa gen eko).
2. Kenbe telefòn lan ≈ 15 cm de bouch ou, **menm distans chak fwa**.
3. Li fraz la nan tèt ou, apre klike **Anrejistre**, li l klè ak vwa natirèl, epi klike **Rete**.
4. Gade mesaj kalite a. Si li di rouj, klike **Refè**. Si li bon, klike **Pwochen**.
5. Objektif: **1 500 fraz** ≈ **1 è 30**. Ou ka rete epi kontinye pita, tout bagay sove sou telefòn lan.
6. Fè sesyon kout (20–30 minit), bwè dlo, repoze w. Menm ton, menm vwa.

**Français.**
1. Onglet *Estidyo*, pièce calme (ni ventilateur ni écho).
2. Micro à ≈ 15 cm, toujours à la même distance.
3. Lisez la phrase en silence, appuyez sur *Anrejistre*, lisez clairement, *Rete*.
4. Lisez le contrôle qualité : rouge = refaire (bruit, saturation, trop court/long) ; vert = *Pwochen*.
5. Objectif : 1 500 phrases ≈ 1 h 30. Vous pouvez arrêter et reprendre (tout est sauvegardé dans l'app).
6. Séances de 20–30 minutes, même ton, voix naturelle. Les silences au début et à la fin sont coupés automatiquement.

Ou ka tou ajoute pwòp tèks ou (kole yon tèks, li dekoupe l an fraz).
*Vous pouvez aussi ajouter vos propres textes (collés puis découpés en phrases).*

## 6. Ekspòte anrejistreman yo · Exporter les enregistrements

**Kreyòl.** Anba **Estidyo**: chwazi konbyen fraz pa pati (250 se bon), klike **Prepare pati yo**, epi telechaje chak ZIP. Sove yo nan Google Drive oswa kenbe yo sou telefòn lan.

**Français.** En bas du Studio : choisir le nombre de phrases par partie (250 recommandé) → *Prepare pati yo* → télécharger chaque ZIP (format LJSpeech : `wavs/` + `metadata.csv`).

## 7. Antrene vwa ou (yon sèl fwa, sou Colab) · Entraîner votre voix (une seule fois, sur Colab)

Ou bezwen yon kont Google (gratis).
*Il faut un compte Google (gratuit).*

1. Louvri notebook la: [**Open in Colab**](https://colab.research.google.com/github/lepolo83/vwa-kreyol/blob/main/training/entrainer_ma_voix.ipynb).
2. Nan meni a: **Runtime → Change runtime type → T4 GPU** (oswa GPU ki disponib la). *Menu Exécution → Modifier le type d'exécution → GPU.*
3. Kouri selil yo **youn apre lòt** (bouton ▶️ sou gòch chak selil), nan lòd.
4. Lè notebook mande, **otorize Google Drive** (sa a sove pwogrè a si Colab koupe). *Autorisez Drive : la progression est sauvegardée.*
5. Lè li mande, **telechaje ZIP yo** ou te ekspòte nan Estidyo. *Téléversez vos ZIP.*
6. Tann antrènman an (kèk èdtan; li sove pa tèt li). Si Colab koupe, **relanse menm selil yo** : li kontinye kote li te rete. *Si Colab se coupe, relancez les mêmes cellules : reprise automatique.*
7. Nan fen, notebook la ba w de fichye: **`.onnx`** ak **`.onnx.json`** (nan Drive ou, dosye `VwaKreyol/export`).

## 8. Enpòte vwa ou nan aplikasyon an · Importer votre voix

**Kreyòl.** Telechaje de fichye yo sou telefòn lan. Nan aplikasyon an: **Vwa mwen → Enpòte vwa mwen**, chwazi `.onnx` ak `.onnx.json` (ansanm). Apre sa, nan **Jenere**, chwazi vwa ou nan lis **Vwa**. L ap mache **san entènèt**.

**Français.** Téléchargez les deux fichiers depuis Drive. *Vwa mwen → Enpòte vwa mwen* → sélectionnez `.onnx` et `.onnx.json`. Choisissez ensuite votre voix dans *Jenere*. Fonctionne hors ligne.

---

## Pwoblèm komen · Problèmes courants

- **Mikwo pa mache / Micro refusé** : otorize mikwo a nan paramèt navigatè a (kadna bò adrès la). *Autorisez le micro (cadenas près de l'adresse).*
- **Telechajman vwa a koupe** : kenbe Wi-Fi a, eseye ankò. *Réessayez en Wi-Fi.*
- **Jenerasyon lan dousman sou telefòn** : tèks long = pi long. Dekoupe an plizyè pati. *Un long texte prend du temps ; découpez-le.*
- **Mo ki mal pwononse** : sèvi ak onglè **Pwononsyasyon**. *Utilisez le dictionnaire.*
- **Efase tout** : **Plis → A pwopo → Efase tout done yo**. *Effacer toutes les données.*

## Lisans · Licence

Vwa debaz la (Meta MMS) se **CC-BY-NC 4.0** : **pa pou itilizasyon komèsyal**. *Le modèle de base est sous CC-BY-NC 4.0 : usage non commercial uniquement.*

Developpé par **Lepolo**.
