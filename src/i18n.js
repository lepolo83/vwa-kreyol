// Interface bilingue : créole haïtien (ht) / français (fr). La langue choisie est « principale », l'autre « secondaire ».
const KEY = 'vwa_ui_lang';
let cur = 'ht';
try { const v = localStorage.getItem(KEY); if (v === 'fr' || v === 'ht') cur = v; } catch { /* stockage indisponible */ }
const listeners = new Set();

export const getLang = () => cur;
export function setLang(l) {
  if (l !== 'ht' && l !== 'fr') return;
  cur = l;
  try { localStorage.setItem(KEY, l); } catch { /* ignore */ }
  if (typeof document !== 'undefined') document.documentElement.lang = l;
  listeners.forEach((f) => f(l));
}
export const onLang = (f) => { listeners.add(f); return () => listeners.delete(f); };

const fill = (s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m)) : s);
const pick = (k, lang) => { const e = D[k]; if (!e) return k; return e[lang === 'ht' ? 0 : 1] ?? e[0]; };

// Texte simple dans la langue de l'interface
export const t = (k, v) => fill(pick(k, cur), v);
// « principal / secondaire » (pour les notifications)
export const t2 = (k, v) => `${t(k, v)} / ${fill(pick(k, cur === 'ht' ? 'fr' : 'ht'), v)}`;
// HTML : principal + petit texte secondaire
export const L = (k, v) => `${fill(pick(k, cur), v)}<small class="fr">${fill(pick(k, cur === 'ht' ? 'fr' : 'ht'), v)}</small>`;
export const has = (k) => !!D[k] && D[k].length === 2 && D[k][0] && D[k][1];
export const keys = () => Object.keys(D);
export const raw = (k) => D[k];

export const LANG_NAME = { ht: 'Kreyòl ayisyen', fr: 'Français' };

// [créole, français]
const D = {
  // navigation / cadre
  'app.sub': ['Vwa òf an kreyòl ayisyen · voix off', 'Voix off en créole haïtien et en français'],
  'nav.gen': ['Jenere', 'Générer'], 'nav.dict': ['Pwononsyasyon', 'Prononciation'], 'nav.studio': ['Estidyo', 'Studio'],
  'nav.voices': ['Vwa yo', 'Voix'], 'nav.more': ['Plis', 'Aide · À propos'],
  'net.on': ['An liy', 'En ligne'], 'net.off': ['Òf liy', 'Hors ligne'], 'install': ['Enstale', 'Installer'],
  'ui.lang': ['Lang entèfas', 'Langue de l\'interface'], 'foot': ['Developpé pa', 'Développé par'],
  'common.cancel': ['Anile', 'Annuler'], 'common.delete': ['Efase', 'Supprimer'], 'common.download': ['Telechaje', 'Télécharger'],
  'common.listen': ['Tande', 'Écouter'], 'common.stop': ['Rete', 'Arrêter'], 'common.add': ['Ajoute', 'Ajouter'],
  'common.lang': ['Lang', 'Langue'], 'common.error': ['Erè', 'Erreur'], 'common.retry': ['Eseye ankò', 'Réessayer'],
  'vo.blocked': ['Sèvè vwa a bloke telechajman an. Eseye ankò pita, oswa louvri aplikasyon an nan Chrome.', 'Le serveur des voix a bloqué le téléchargement. Réessayez plus tard ou ouvrez l’app dans Chrome.'], 'common.done': ['Fini', 'Terminé'],

  // générateur
  'gen.text': ['Tèks pou li', 'Texte à lire'], 'gen.ph': ['Tape oswa kole tèks ou a la a…', 'Tapez ou collez votre texte ici…'],
  'gen.clear': ['Efase', 'Effacer'], 'gen.lang': ['Lang vwa a', 'Langue de la voix'], 'gen.voice': ['Vwa', 'Voix'], 'gen.speaker': ['Moun k ap pale a', 'Locuteur'],
  'gen.speed': ['Vitès', 'Vitesse'], 'gen.expr': ['Ekspresivite', 'Expressivité'], 'gen.pause': ['Poz ant fraz', 'Pause entre phrases'],
  'gen.punct': ['Poz ponktiyasyon', 'Pauses de ponctuation'], 'gen.p.comma': ['Vigil ( , )', 'Virgule ( , )'], 'gen.p.semi': ['Pwen-vigil ( ; ) ak de pwen ( : )', 'Point-virgule ( ; ) et deux-points ( : )'],
  'gen.p.ellipsis': ['Twa pwen ( … )', 'Points de suspension ( … )'], 'gen.p.para': ['Chanjman paragraf', 'Changement de paragraphe'], 'gen.p.reset': ['Valè default yo', 'Valeurs par défaut'], 'gen.rise': ['Ton k monte nan kesyon', 'Montée de la voix en fin de question'],
  'gen.go': ['Jenere vwa a', 'Générer la voix'], 'gen.play': ['Tande', 'Écouter'], 'gen.stopb': ['Rete', 'Arrêter'], 'gen.history': ['Istwa', 'Historique'],
  'gen.empty': ['Poko gen anyen.', 'Rien pour l\'instant.'], 'gen.words': ['{n} mo · {c} karaktè', '{n} mots · {c} caractères'],
  'gen.setup.title.ht': ['Premye lansman', 'Premier lancement'], 'gen.setup.title.fr': ['Pa gen vwa fransè', 'Aucune voix française installée'],
  'gen.setup.text.ht': ['Telechaje vwa debaz kreyòl la yon sèl fwa ({size}). Apre sa, tout bagay mache san entènèt.', 'Téléchargez la voix créole de base une seule fois ({size}). Ensuite tout marche hors ligne. Préférez le Wi-Fi.'],
  'gen.setup.text.fr': ['Telechaje yon vwa fransè yon sèl fwa (rekòmande: {name}, {size}). Ou ka chwazi lòt nan « Vwa yo ».', 'Téléchargez une voix française une seule fois (recommandée : {name}, {size}). D\'autres choix dans « Voix ».'],
  'gen.setup.btn': ['Telechaje vwa a', 'Télécharger la voix'], 'gen.setup.more': ['Wè tout vwa yo', 'Voir toutes les voix'],
  'gen.err.novoice': ['Pa gen vwa pou lang sa a. Telechaje youn.', 'Aucune voix pour cette langue. Téléchargez-en une.'],
  'gen.err.notext': ['Ekri yon tèks anvan', 'Écrivez d\'abord un texte'], 'gen.loading': ['Chajman modèl la…', 'Chargement du modèle…'],
  'gen.sentence': ['Fraz {i}/{n} : {s}', 'Phrase {i}/{n} : {s}'], 'gen.cancelled': ['Anile.', 'Annulé.'],
  'gen.stat': ['{d} · {n} fraz · {s} s', '{d} · {n} phrases · {s} s'], 'gen.dlfail': ['Telechajman echwe', 'Téléchargement échoué'], 'gen.ready': ['Vwa a pare!', 'Voix prête !'],
  'gen.frozen': ['🔒 Vwa a fiks: li p ap janm chanje.', '🔒 Voix figée : elle ne changera jamais.'],
  'gen.nolang': ['(pa gen vwa enstale)', '(aucune voix installée)'],

  // dictionnaire
  'dict.title': ['Aprann pwononsyasyon', 'Dictionnaire de prononciation'],
  'dict.intro': ['Ekri mo a jan l ekri, epi jan w vle l pwononse. Sa aplike otomatikman anvan sentèz la. Chak lang gen pwòp dikisyonè li.', 'Écrivez le mot tel qu\'il s\'écrit, puis comment vous voulez l\'entendre. Appliqué automatiquement avant la synthèse. Chaque langue a son propre dictionnaire.'],
  'dict.from': ['Mo jan l ekri', 'Mot écrit'], 'dict.to': ['Jan pou l di l', 'Façon de le dire'], 'dict.list': ['Lis mo yo', 'Liste des mots'],
  'dict.export': ['Ekspòte JSON', 'Exporter JSON'], 'dict.import': ['Enpòte JSON', 'Importer JSON'], 'dict.reset': ['Default', 'Par défaut'],
  'dict.empty': ['Poko gen mo.', 'Aucune entrée.'], 'dict.fill': ['Ranpli de chan yo', 'Remplissez les deux champs'],
  'dict.added': ['Ajoute', 'Ajouté'], 'dict.imported': ['{n} antre enpòte', '{n} entrées importées'], 'dict.badjson': ['Fichye JSON pa bon', 'Fichier JSON invalide'],
  'dict.confirmreset': ['Retounen nan lis default la ?', 'Revenir à la liste par défaut ?'], 'dict.needvoice': ['Telechaje yon vwa pou lang sa a anvan.', 'Installez d\'abord une voix pour cette langue.'],
  // « Montre-moi comment on dit »
  'th.title': ['Montre m kijan pou di l', 'Montre-moi comment on dit'], 'th.back': ['Retounen', 'Retour'],
  'th.intro': ['Ekri mo a oswa fraz la, epi anrejistre w ap di l. Aplikasyon an pwopoze plizyè fason pou ekri l, epi li klase yo selon sa ki sanble ak vwa w. Tout bagay rete sou telefòn ou, san entènèt.', 'Écrivez le mot ou l\'expression, puis enregistrez-vous en train de le dire. L\'application propose plusieurs façons de l\'écrire et les classe selon leur ressemblance avec votre voix. Tout reste sur votre téléphone, sans internet.'],
  'th.word': ['Mo oswa fraz la', 'Mot ou expression'], 'th.myvoice': ['Vwa mwen', 'Ma voix'], 'th.variants': ['Konpare ak vwa sentèz la', 'Comparer avec la voix de synthèse'],
  'th.gen': ['Jenere varyant yo', 'Générer les variantes'], 'th.recording': ['🔴 Ap anrejistre… di mo a, epi klike « Rete ».', '🔴 Enregistrement… dites le mot, puis « Arrêter ».'],
  'th.suggest': ['Sa se yon sijesyon sèlman : tande chak varyant, epi chwazi sa ki pi bon selon zòrèy ou.', 'Ce n\'est qu\'une suggestion : écoutez chaque variante et choisissez la meilleure à l\'oreille.'],
  'th.closest': ['Pi pre', 'Plus proche'], 'th.edit': ['Modifye ekriti a', 'Modifier l\'écriture'], 'th.pick': ['Chwazi', 'Choisir'],
  'th.chain': ['Vwa mwen → varyant', 'Ma voix → variante'], 'th.final': ['Chwa final', 'Choix final'], 'th.chosen': ['Jan pou l di l (ou ka modifye l)', 'Façon de le dire (modifiable)'],
  'th.use': ['Itilize vwa mwen pou mo sa a', 'Utiliser mon enregistrement pour ce mot'],
  'th.usenote': ['Vwa ou ak vwa sentèz la ka sonnen diferan ; se pi bon ak pwòp vwa ou antrene.', 'Ta voix et la voix de synthèse peuvent sonner différemment ; c\'est idéal avec ta propre voix entraînée.'],
  'th.keep': ['Kenbe', 'Garder'], 'th.working': ['Ap jenere {i}/{n} : {s}', 'Génération {i}/{n} : {s}'], 'th.done': ['{n} varyant prè, klase soti nan pi pre a.', '{n} variantes prêtes, classées de la plus proche à la plus éloignée.'],
  'th.needall': ['Ekri mo a, anrejistre w, epi chwazi yon varyant.', 'Écrivez le mot, enregistrez-vous et choisissez une variante.'], 'th.saved': ['Kenbe nan dikisyonè a ✅ (ak nan Estidyo : « Mo mwen yo »)', 'Gardé dans le dictionnaire ✅ (et au Studio : « Mes mots »)'],
  'th.novoice': ['Ou poko gen vwa pou lang sa a', 'Aucune voix installée pour cette langue'], 'th.wifi': ['sèvi ak Wi-Fi', 'préférez le Wi-Fi'],
  'gen.clips': ['{n} klip vwa pa w', '{n} clip(s) de votre voix'],
  'dict.gen': ['Ap jenere…', 'Génération…'], 'dict.write': ['Ekri yon bagay', 'Écrivez quelque chose'],

  // studio
  'st.title': ['Estidyo anrejistreman', 'Studio d\'enregistrement'], 'st.lang': ['Lang sesyon an', 'Langue de la session'],
  'st.phrases': ['Fraz', 'Phrases'], 'st.minutes': ['Minit', 'Minutes'], 'st.left': ['{n} fraz rete', '{n} phrases restantes'], 'st.goal': ['🎉 Objektif atenn!', '🎉 Objectif atteint !'],
  'st.tips': ['💡 Konsèy', '💡 Conseils'],
  'st.tip1': ['Chwazi yon kote trankil, pa gen van, pa gen frijidè k ap bourike.', 'Pièce calme, sans ventilateur ni écho.'],
  'st.tip2': ['Kenbe mikwo a menm distans (≈ 15 cm) tout tan.', 'Gardez le micro à la même distance (≈ 15 cm).'],
  'st.tip3': ['Pale ak menm ton, vwa natirèl, tankou w ap pale ak yon zanmi.', 'Même ton, voix naturelle, comme à un ami.'],
  'st.tip4': ['Li fraz la nan tèt ou anvan, epi li l byen klè, san prese.', 'Lisez d\'abord en silence, puis clairement, sans vous presser.'],
  'st.tip5': ['Si w fè yon erè, klike Refè. Pa gen pwoblèm.', 'En cas d\'erreur, refaites : aucun problème.'],
  'st.rec': ['Anrejistre', 'Enregistrer'], 'st.recstop': ['Rete', 'Arrêter'], 'st.hear': ['Tande', 'Écouter'], 'st.redo': ['Refè', 'Refaire'],
  'st.next': ['Pwochen', 'Suivant'], 'st.keepanyway': ['Kenbe kanmenm', 'Garder quand même'], 'st.prev': ['Anvan', 'Précédent'], 'st.nexttodo': ['Pwochen ki poko fèt', 'Prochaine non faite'],
  'st.f.all': ['Tout fraz', 'Toutes'], 'st.f.todo': ['Sa ki rete', 'Restantes'], 'st.f.mine': ['Tèks mwen yo', 'Mes textes'],
  'st.keys': ['PC : espace = anrejistre/rete · Entrée = pwochen', 'PC : espace = enregistrer/arrêter · Entrée = suivant'],
  'st.done': ['fèt', 'fait'], 'st.alldone': ['🎉 Tout fraz yo fèt!', '🎉 Tout est enregistré !'], 'st.none': ['Pa gen tèks.', 'Aucun texte.'],
  'st.recording': ['🔴 Ap anrejistre… li fraz la.', '🔴 Enregistrement… lisez la phrase.'], 'st.good': ['✅ Bon kalite!', '✅ Bonne qualité.'],
  'st.metrics': ['Dire: {d} s · pik {p} dB · bri {n} dB · silans koupe: {t} s', 'Durée : {d} s · pic {p} dB · bruit {n} dB · silence coupé : {t} s'],
  'st.micerr': ['Mikwo pa disponib. Otorize mikwo a.', 'Micro indisponible. Autorisez le micro.'],
  'st.own': ['Ajoute pwòp tèks mwen', 'Ajouter mes propres textes'], 'st.ownph': ['Kole yon tèks la a. Li pral dekoupe an fraz.', 'Collez un texte : il sera découpé en phrases.'],
  'st.owngo': ['Dekoupe & ajoute', 'Découper et ajouter'], 'st.ownadded': ['{n} fraz ajoute (chwazi « Tèks mwen yo »)', '{n} phrases ajoutées (filtre « Mes textes »)'], 'st.nosent': ['Pa gen fraz', 'Aucune phrase'],
  'st.export': ['Ekspòte pou antrènman', 'Export pour l\'entraînement (LJSpeech)'],
  'st.exportinfo': ['Dosye wavs/ + metadata.csv (id|tèks). Divize an pati pou telefòn lan pa sifoke.', 'Dossier wavs/ + metadata.csv (id|texte), en plusieurs parties pour ne pas saturer le téléphone.'],
  'st.perpart': ['Fraz pa pati', 'Phrases par partie'], 'st.all': ['Tout', 'Tout'], 'st.prep': ['Prepare pati yo', 'Préparer les parties'],
  'st.part': ['Pati {i} / {n}', 'Partie {i} / {n}'], 'st.partinfo': ['{n} fraz · {d}', '{n} phrases · {d}'], 'st.norec': ['Pa gen anrejistreman', 'Aucun enregistrement'],
  'st.danger': ['⚠️ Zòn danje', '⚠️ Zone dangereuse'], 'st.wipe': ['Efase tout anrejistreman lang sa a', 'Effacer tous les enregistrements de cette langue'],
  'st.confirmwipe': ['Efase TOUT anrejistreman lang sa a ? Sa pa ka defèt.', 'Effacer TOUS les enregistrements de cette langue ? Irréversible.'],
  'st.wiped': ['Efase', 'Effacé'], 'st.zip.err': ['Erè ZIP', 'Erreur ZIP'],
  'q.silence': ['Pa gen son — mikwo a pa tande w.', 'Aucun son détecté.'], 'q.clip': ['Son an satire (twò fò). Pale pi lwen mikwo a.', 'Saturation : éloignez-vous du micro.'],
  'q.low': ['Vwa a twò fèb. Pwoche mikwo a yon ti kras.', 'Voix trop faible : rapprochez le micro.'], 'q.noisebad': ['Twòp bri nan chanm nan. Chèche yon kote ki trankil.', 'Trop de bruit de fond.'],
  'q.noisewarn': ['Gen yon ti bri an aryè.', 'Un peu de bruit de fond.'], 'q.short': ['Anrejistreman an twò kout. Eske w li tout fraz la?', 'Enregistrement trop court : avez-vous lu toute la phrase ?'],
  'q.long': ['Anrejistreman an twò long. Refè l san poz long.', 'Enregistrement trop long : refaites sans longues pauses.'],

  // voix
  'vo.title': ['Vwa yo', 'Voix'], 'vo.intro': ['Chak vwa telechaje yon sèl fwa epi li rete fiks sou aparèy ou a. Okenn mizajou otomatik.', 'Chaque voix se télécharge une seule fois et reste figée sur votre appareil. Aucune mise à jour automatique.'],
  'vo.sec.ht': ['Kreyòl ayisyen', 'Créole haïtien'], 'vo.sec.fr': ['Français', 'Français'], 'vo.sec.mine': ['Vwa mwen · Ma voix', 'Vwa mwen · Ma voix'],
  'vo.installed': ['✅ Enstale', '✅ Installée'], 'vo.notinstalled': ['Pa enstale', 'Non installée'], 'vo.size': ['Gwosè', 'Taille'], 'vo.license': ['Lisans', 'Licence'],
  'vo.listen': ['Tande yon egzanp', 'Écouter un exemple'], 'vo.dl': ['Telechaje', 'Télécharger'], 'vo.del': ['Efase', 'Supprimer'],
  'vo.confirmdel': ['Efase vwa sa a ? Pou w jwenn li ankò w ap dwe telechaje l.', 'Supprimer cette voix ? Il faudra la retélécharger.'],
  'vo.verify': ['Verifye anprent SHA-256…', 'Vérification de l\'empreinte SHA-256…'], 'vo.fail': ['Telechajman echwe', 'Téléchargement échoué'],
  'vo.female': ['fi', 'femme'], 'vo.male': ['gason', 'homme'], 'vo.multi': ['plizyè moun', 'plusieurs locuteurs'], 'vo.speakers': ['{n} moun k ap pale', '{n} locuteurs'],
  'vo.sampleoff': ['Egzanp la mande entènèt (oswa enstale vwa a).', 'L\'exemple demande internet (ou installez la voix).'],
  'vo.example.ht': ['Bonjou tout moun, mwen se vwa kreyòl la.', 'Bonjour tout le monde, je suis la voix créole.'],
  'vo.example.fr': ['Bonjour à tous, je suis la voix française de Vwa Kreyòl.', 'Bonjour à tous, je suis la voix française de Vwa Kreyòl.'],
  'vo.import.title': ['Enpòte vwa mwen', 'Importer ma voix (modèle entraîné)'],
  'vo.import.text': ['Chwazi de fichye ki soti nan Colab: .onnx ak .onnx.json (ansanm).', 'Choisissez les deux fichiers produits par le notebook Colab : .onnx et .onnx.json (ensemble).'],
  'vo.import.name': ['Non vwa a', 'Nom de la voix'], 'vo.import.lang': ['Lang vwa a', 'Langue de la voix'], 'vo.import.btn': ['Enpòte vwa mwen', 'Importer ma voix'],
  'vo.import.ok': ['Vwa a enpòte!', 'Voix importée !'], 'vo.import.missing': ['Gen yon sèl fichye — chwazi lòt la tou.', 'Il manque un fichier — choisissez aussi l\'autre.'],
  'vo.export.title': ['Transfè vwa yo (san entènèt)', 'Transférer les voix (sans internet)'],
  'vo.export.text': ['Mete tout vwa enstale yo nan yon sèl fichye pou pase yo ant telefòn ak PC.', 'Regroupe toutes les voix installées dans un seul fichier pour les passer du téléphone au PC.'],
  'vo.export.btn': ['Ekspòte tout vwa yo', 'Exporter toutes les voix'], 'vo.importall.btn': ['Enpòte yon fichye vwa', 'Importer un fichier de voix'],
  'vo.export.done': ['Fichye vwa pare', 'Fichier de voix prêt'], 'vo.importall.done': ['{a} vwa ajoute, {s} te deja la (pa chanje)', '{a} voix ajoutée(s), {s} déjà présente(s) (inchangée(s))'],
  'vo.working': ['Ap travay…', 'En cours…'],

  // plus
  'more.help': ['Èd', 'Aide'], 'more.about': ['A pwopo', 'À propos'],
  'about.desc': ['Jeneratè vwa òf an kreyòl ayisyen ak an fransè, ki mache san entènèt.', 'Générateur de voix off en créole haïtien et en français, 100 % hors ligne.'],
  'about.by': ['Developpé pa Lepolo', 'Développé par Lepolo'], 'about.id': ['Idantifyan teknik', 'Identifiant technique'], 'about.version': ['Vèsyon', 'Version'],
  'about.lic.title': ['⚠️ Lisans vwa yo', '⚠️ Licences des voix'],
  'about.lic.ht': ['Vwa debaz kreyòl la se facebook/mms-tts-hat (Meta MMS), lisans CC-BY-NC 4.0 : itilizasyon NON komèsyal sèlman.', 'La voix créole de base est facebook/mms-tts-hat (Meta MMS), licence CC-BY-NC 4.0 : usage NON commercial uniquement.'],
  'about.lic.fr': ['Vwa fransè yo (Piper) gen chak lisans pa yo (CC-BY, CC-BY-SA, CC0, AGPLv3…), ki afiche nan « Vwa yo ». Tcheke l anvan w itilize l nan yon pwojè komèsyal.', 'Les voix françaises (Piper) ont chacune leur licence (CC-BY, CC-BY-SA, CC0, AGPLv3…), affichée dans « Voix ». Vérifiez-la avant tout usage commercial.'],
  'about.credits': ['Kredi', 'Crédits'], 'about.privacy': ['Done prive', 'Vie privée'],
  'about.privacy.text': ['Tout rete sou aparèy ou a. Pa gen sèvè, pa gen kont. Vwa yo ak anrejistreman yo sove nan navigatè a.', 'Tout reste sur votre appareil. Pas de serveur, pas de compte. Voix et enregistrements sont stockés dans le navigateur.'],
  'about.frozen.title': ['🔒 Vwa fiks', '🔒 Voix figées'],
  'about.frozen.text': ['Yon vwa ou enstale pa janm chanje: pa gen mizajou otomatik, e mizajou aplikasyon an pa touche vwa yo ni anrejistreman yo.', 'Une voix installée ne change jamais : aucune mise à jour automatique, et les mises à jour de l\'app ne touchent ni aux voix ni aux enregistrements.'],
  'about.reset': ['Efase tout done yo', 'Effacer toutes les données'], 'about.confirmreset': ['Sa pral efase TOUT (anrejistreman, vwa, dikisyonè). Kontinye ?', 'Tout effacer (enregistrements, voix, dictionnaires). Continuer ?'],
  'about.reseted': ['Efase. Rechaje paj la.', 'Effacé, rechargez la page.'],
};
