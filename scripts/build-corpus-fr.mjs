// Génère src/data/corpus_fr.json : >= 1500 phrases en français, 5 à 20 mots, sans chiffres, couvrant tous les sons.
// Mélange de phrases écrites à la main et de gabarits grammaticaux sûrs (conjugaisons explicites). Sortie déterministe.
import { writeFileSync, mkdirSync } from 'node:fs';

let seed = 77123401;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const product = (...lists) => lists.reduce((acc, l) => acc.flatMap((a) => l.map((b) => [...a, b])), [[]]);
const pick = (n, arr) => shuffle(arr).slice(0, n);
const VOW = /^[aeiouyéèêàâîïôùhœ]/i;
// sujet + forme verbale avec élision de « je »
const sv = (subj, form) => (subj === 'Je' ? (VOW.test(form) ? "J'" + form : 'Je ' + form) : subj + ' ' + form);

// ---------- sujets : [texte, index de personne 0..5 (je tu il nous vous ils)] ----------
const SUBJ = [['Je', 0], ['Tu', 1], ['Il', 2], ['Elle', 2], ['Nous', 3], ['Vous', 4], ['Ils', 5], ['Elles', 5], ['Ma mère', 2], ['Mon père', 2], ['Mon frère', 2], ['Ma sœur', 2], ['Les enfants', 5], ['Notre voisin', 2], ['Le pasteur', 2], ['Ma tante', 2]];

// ---------- verbes au présent : conjugaisons + compléments ----------
const VERBS = [
  [['vais', 'vas', 'va', 'allons', 'allez', 'vont'], ['au marché', "à l'église", "à l'école", 'chez le médecin', 'à la gare', 'au bureau']],
  [['achète', 'achètes', 'achète', 'achetons', 'achetez', 'achètent'], ['du pain frais', 'des fruits au marché', 'un cadeau pour la fête', 'des légumes', "de l'eau"]],
  [['prépare', 'prépares', 'prépare', 'préparons', 'préparez', 'préparent'], ['le repas du soir', 'un gâteau pour dimanche', 'le café', 'le déjeuner']],
  [['regarde', 'regardes', 'regarde', 'regardons', 'regardez', 'regardent'], ['la télévision', 'un film', 'les nouvelles', 'le match']],
  [['lis', 'lis', 'lit', 'lisons', 'lisez', 'lisent'], ['un livre', 'le journal', 'une lettre', 'un message']],
  [['écoute', 'écoutes', 'écoute', 'écoutons', 'écoutez', 'écoutent'], ['la radio', 'de la musique', 'le sermon', 'un chant']],
  [['chante', 'chantes', 'chante', 'chantons', 'chantez', 'chantent'], ['une belle chanson', 'un cantique', 'à la chorale']],
  [['travaille', 'travailles', 'travaille', 'travaillons', 'travaillez', 'travaillent'], ['au jardin', 'à la maison', 'dans un bureau', 'dur toute la journée']],
  [['nettoie', 'nettoies', 'nettoie', 'nettoyons', 'nettoyez', 'nettoient'], ['la maison', 'la cour', 'la cuisine']],
  [['attends', 'attends', 'attend', 'attendons', 'attendez', 'attendent'], ['le bus', 'un ami devant la porte', 'la pluie', 'le médecin']],
  [['bois', 'bois', 'boit', 'buvons', 'buvez', 'boivent'], ["un verre d'eau", 'du café chaud', 'du jus de fruit']],
  [['mange', 'manges', 'mange', 'mangeons', 'mangez', 'mangent'], ['du riz avec des haricots', 'une banane', 'de la soupe', 'un morceau de pain']],
  [['ouvre', 'ouvres', 'ouvre', 'ouvrons', 'ouvrez', 'ouvrent'], ['la fenêtre', 'la porte', 'le magasin']],
  [['appelle', 'appelles', 'appelle', 'appelons', 'appelez', 'appellent'], ['un ami', 'le docteur', 'la famille']],
  [['aide', 'aides', 'aide', 'aidons', 'aidez', 'aident'], ['les voisins', 'les enfants', 'à porter les sacs']],
];
const TIMES_PRES = ['demain matin', 'ce soir', 'après le travail', 'tous les jours', 'le week-end', 'chaque dimanche', 'dans quelques minutes', 'cet après-midi'];
const tPres = product(SUBJ, VERBS.flatMap(([c, comps]) => comps.map((x) => [c, x])), TIMES_PRES)
  .map(([[s, p], [c, comp], tm]) => `${sv(s, c[p])} ${comp} ${tm}.`);

// passé composé (verbes avec « avoir »)
const AUX = ['ai', 'as', 'a', 'avons', 'avez', 'ont'];
const PP = ['acheté du pain frais', 'mangé du riz avec des haricots', 'préparé le repas', 'regardé un film', 'lu un livre', 'écouté la radio', 'chanté un cantique', 'travaillé au jardin', 'nettoyé la maison', 'attendu le bus', "bu un verre d'eau", 'ouvert la fenêtre', 'appelé le docteur', 'fini le travail', 'visité un vieil ami', 'trouvé un joli cadeau'];
const TIMES_PAST = ['hier soir', 'ce matin', 'la semaine dernière', 'samedi dernier', 'hier après-midi', 'il y a deux jours'];
const tPast = product(SUBJ, PP, TIMES_PAST).map(([[s, p], pp, tm]) => {
  const form = AUX[p];
  return `${s === 'Je' ? "J'" + form : s + ' ' + form} ${pp} ${tm}.`;
});

// futur proche
const INF = ['acheter du pain', 'préparer le repas', 'visiter la famille', 'écouter le sermon', 'nettoyer la maison', 'lire un bon livre', 'chanter à la chorale', 'attendre le bus', 'appeler le médecin', 'travailler au jardin', 'finir ce travail', 'aider les voisins'];
const GO = ['vais', 'vas', 'va', 'allons', 'allez', 'vont'];
const tFutur = product(SUBJ, INF, ['demain', 'ce soir', 'la semaine prochaine', 'dans une heure']).map(([[s, p], i, tm]) => `${sv(s, GO[p])} ${i} ${tm}.`);

const PLACES = ['la gare', 'le marché', 'la pharmacie', "l'hôpital", "l'église", 'le bureau de poste', 'la banque', "l'école", 'la station de bus', 'le centre-ville', 'la bibliothèque'];
const PLACES_A = ['à la gare', 'au marché', 'à la pharmacie', "à l'hôpital", "à l'église", 'au bureau de poste', 'à la banque', "à l'école", 'à la station de bus', 'au centre-ville', 'à la bibliothèque'];
const tLieux = [
  ...PLACES.flatMap((p) => [`Où est ${p}, s'il vous plaît ?`, `Où se trouve ${p} dans ce quartier ?`, `Est-ce que ${p} est encore loin d'ici ?`]),
  ...PLACES_A.flatMap((p) => [`Pouvez-vous m'indiquer le chemin pour aller ${p} ?`, `Je dois me rendre ${p} avant midi.`, `Nous marchons ensemble jusqu'${p}.`]),
];

// ======================= QUESTIONS =======================
const questionsHand = [
  'Comment vous appelez-vous ?', 'Quel âge as-tu ?', 'Où habitez-vous maintenant ?', "Qu'est-ce que tu vas faire demain ?",
  "Pourquoi n'es-tu pas venu quand nous t'avons appelé ?", "À quelle heure commence la réunion ?", 'Combien de personnes sont dans la salle ?',
  "Qui a téléphoné à la maison ce matin ?", 'As-tu pris ton médicament avant le repas ?', 'Quand pouvons-nous partir ensemble ?',
  'Comment peut-on vous joindre facilement ?', "Qu'est-il arrivé dans le quartier ce matin ?", 'Es-tu content de ton travail ?',
  'Pourquoi es-tu si triste aujourd\'hui ?', 'Préfères-tu le café ou le thé ?', 'Où étais-tu pendant toute la journée ?',
  'Quelle heure est-il maintenant ?', 'Sais-tu comment nous allons arriver là-bas ?', 'Combien de temps faut-il pour y arriver ?',
  "Qui a laissé la porte ouverte cette nuit ?", 'Peux-tu parler un peu plus lentement, s\'il te plaît ?', 'Quel est ton plat préféré ?',
  "Qu'en penses-tu vraiment ?", 'As-tu un moment pour discuter avec moi ?', 'Comment pouvons-nous aider ceux qui ont besoin de nous ?',
  'Quelle est la date de la fête ?', 'Quand le prochain bus va-t-il passer ?', 'Est-ce que tout est prêt pour demain ?',
  "Que faisons-nous pour résoudre ce problème ?", "Qu'as-tu dit en entendant la nouvelle ?", 'De quelle marque est cette voiture ?',
  'As-tu trouvé la réponse que tu cherchais ?', 'Pourquoi la lumière est-elle encore allumée ?', 'Où as-tu rangé les clés de la maison ?',
  'Connaissez-vous quelqu\'un qui parle anglais ?', 'Est-ce que le médecin est arrivé ?', 'Combien de frères et de sœurs as-tu ?',
  'Veux-tu que je te raccompagne à la maison ?', 'Comment se passe la vie dans ton village ?', 'Pouvez-vous répéter la dernière phrase ?',
  'Pourquoi cette route est-elle fermée ?', 'Avez-vous bien dormi cette nuit ?', 'Que voulez-vous manger ce midi ?',
  'Quel chemin faut-il prendre pour sortir de la ville ?', 'Est-ce que tu as faim ou seulement soif ?', 'Qui veut un peu plus de riz ?',
  'Comment dit-on cela dans votre langue ?', 'Quand reviendras-tu nous rendre visite ?', "Qu'est-ce qui te rend si heureux ?",
];
const itemsPrix = ['ce pain', 'cette robe', 'ce livre', 'ce sac de riz', 'cette chemise', 'ce téléphone', 'ces chaussures', 'cette lampe', 'ce cahier', 'ces bananes'];
const tPrix = itemsPrix.flatMap((i) => [`Combien coûte${i.startsWith('ces') ? 'nt' : ''} ${i}, s'il vous plaît ?`, `Pouvez-vous me faire un meilleur prix pour ${i} ?`]);
const evenements = ['le culte', 'la réunion', 'le concert', 'la formation', 'le repas', 'la répétition', 'la conférence', 'le baptême'];
const tEvent = evenements.flatMap((e) => [`Quand est-ce que ${e} va commencer ?`, `Savez-vous où ${e} aura lieu ?`, `Est-ce que tout le monde est au courant pour ${e} ?`]);
const tVeux = ['venir avec nous', 'goûter ce gâteau', 'écouter cette chanson', 'visiter la ville', 'rester dîner avec nous', 'apprendre à chanter', 'faire une petite promenade', 'regarder ce film'].flatMap((v) => [`Est-ce que tu veux ${v} ?`, `Voulez-vous ${v} avec nous ?`]);

// ======================= EXCLAMATIONS =======================
const exclHand = [
  'Quelle belle journée !', 'Merci beaucoup, vous me faites vraiment plaisir !', "N'oublie jamais cela !", 'Bravo, tu as très bien travaillé !',
  'Attention, la voiture arrive !', "C'est vrai, je ne m'y attendais pas du tout !", 'Quelle excellente nouvelle nous avons reçue !',
  "Oui, nous avons gagné, nous sommes si contents !", "Ne t'inquiète pas, tout va bien !", 'Quelle chaleur il fait aujourd\'hui !',
  'Au secours, aidez-nous, s\'il vous plaît !', 'Joyeux anniversaire à toi, que Dieu te bénisse !', 'Félicitations, vous le méritez vraiment !',
  "Comme ce village est joli au lever du soleil !", 'Quel courage tu as montré !', 'Regardez comme les enfants sont heureux !',
  "Que c'est bon de se retrouver tous ensemble !", "Fais vite, nous allons être en retard !", 'Bonne année à tous, que Dieu vous garde !',
  'Ce que cette musique est belle !', 'Comme le temps passe vite !', "Ça alors, je n'en crois pas mes yeux !", 'Ah, quelle belle surprise tu nous fais !',
  'Courage, nous y sommes presque !', 'Vive la joie et vive la paix !',
];
const exclF = [['belle', 'journée'], ['bonne', 'surprise'], ['grande', 'nouvelle'], ['merveilleuse', 'soirée'], ['douce', 'musique'], ['jolie', 'maison'], ['belle', 'histoire'], ['longue', 'route'], ['grosse', 'tempête'], ['bonne', 'idée']];
const exclM = [['beau', 'jardin'], ['bon', 'repas'], ['grand', 'bonheur'], ['merveilleux', 'cadeau'], ['joli', 'village'], ['beau', 'temps'], ['long', 'voyage'], ['gros', 'orage'], ['bon', 'conseil'], ['grand', 'jour']];
const tExcl = [
  ...exclF.flatMap(([a, n]) => [`Quelle ${a} ${n} nous avons aujourd'hui !`, `Quelle ${a} ${n} tu nous racontes là !`, `Ah, quelle ${a} ${n} pour toute la famille !`]),
  ...exclM.flatMap(([a, n]) => [`Quel ${a} ${n} nous avons aujourd'hui !`, `Quel ${a} ${n} tu nous racontes là !`, `Ah, quel ${a} ${n} pour toute la famille !`]),
  ...['bon', 'beau', 'agréable', 'merveilleux', 'formidable', 'doux'].flatMap((a) => [`Que c'est ${a} de te revoir aujourd'hui !`, `Comme c'est ${a}, ce que tu as préparé !`]),
];
const tMerci = ["m'aider", 'venir', "m'appeler", "m'attendre", 'partager ce repas', 'me dire la vérité', 'prendre soin de moi', 'porter ce sac', 'ouvrir la porte', 'prier pour nous'].flatMap((x) => [`Merci beaucoup d'avoir voulu ${x} !`, `Je suis heureux que tu aies eu la bonté de ${x} !`]);

// ======================= NOMBRES EN LETTRES =======================
const nombres = ['deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'quinze', 'vingt', 'vingt et un', 'trente', 'quarante-cinq', 'cinquante', 'soixante', 'soixante-dix', 'soixante et onze', 'quatre-vingts', 'quatre-vingt-dix', 'cent', 'deux cents', 'mille'];
const choses = ['mangues', 'bananes', 'oranges', 'œufs', 'chaises', 'livres', 'cahiers', 'bougies', 'chemises', 'sacs de riz'];
const tNb1 = product(["J'ai acheté", 'Elle a pris', 'Nous avons trouvé', 'Ils ont apporté', 'Ma mère a vendu'], nombres.slice(0, 18), choses.slice(0, 8)).map(([v, n, c]) => `${v} ${n} ${c} au marché.`);
const montants = ['cinq cents gourdes', 'mille gourdes', 'deux mille cinq cents gourdes', 'cent vingt dollars', 'mille deux cents euros', 'cinquante dollars', 'quatre-vingts gourdes', 'trois cents gourdes', 'dix mille gourdes', 'quinze euros', 'soixante-quinze dollars', 'vingt et un euros'];
const tPrixL = product(['Cela coûte', 'Le total est de', 'Je paie', 'Il me demande', 'Elle a payé', 'Nous avons dépensé'], montants).map(([f, m]) => `${f} ${m}.`);
const jours = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const mois = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const jmots = ['premier', 'deux', 'trois', 'cinq', 'huit', 'dix', 'douze', 'quinze', 'dix-sept', 'vingt', 'vingt et un', 'vingt-cinq', 'vingt-huit', 'trente'];
const tDates = mois.flatMap((m, i) => [`Aujourd'hui, c'est ${jours[i % 7]}, le ${jmots[i % jmots.length]} ${m}.`, `Mon anniversaire tombe le ${jmots[(i + 5) % jmots.length]} ${m} chaque année.`, `Nous nous reverrons ${jours[(i + 3) % 7]} ${jmots[(i + 2) % jmots.length]} ${m}, à la même heure.`]);
const annees = ['mille neuf cent quatre-vingt-dix', 'deux mille cinq', 'deux mille vingt-quatre', 'mille neuf cent soixante-dix', 'mille huit cent quatre', 'deux mille dix', 'mille neuf cent quarante-trois', 'deux mille vingt'];
const tAnnees = annees.flatMap((a) => [`Elle est née en ${a}, dans un petit village.`, `Cette église a été construite en ${a}.`, `Nous nous sommes rencontrés en ${a}, pendant l'été.`]);
const heures = ['huit heures', 'neuf heures et demie', 'midi et quart', 'quatorze heures trente', 'sept heures quinze', 'dix-huit heures', 'dix heures moins le quart', 'seize heures quarante-cinq', 'minuit', 'six heures du matin'];
const tHeures = heures.flatMap((h) => [`La réunion commence à ${h}, ne soyez pas en retard.`, `Rendez-vous devant la porte à ${h}.`, `Le bus part à ${h} précises.`]);
const ages = ['sept', 'douze', 'dix-huit', 'vingt et un', 'trente-cinq', 'quarante-deux', 'cinquante-sept', 'soixante-dix', 'quatre-vingt-trois', 'quatre-vingt-dix'];
const tAges = product(['Mon père', 'Ma grand-mère', 'Notre voisin', 'Le pasteur', 'Ma petite sœur'], ages).map(([s, a]) => `${s} a ${a} ans aujourd'hui.`);
const nombresHand = [
  'Nous étions cinq personnes dans la voiture ce matin.', "Il y a trente élèves dans chaque classe de l'école.",
  "J'ai compté jusqu'à cent avant de t'appeler.", 'Chaque jour, je bois six verres d\'eau.', 'Ils ont construit dix maisons dans ce quartier.',
  'Le voyage dure huit heures de route environ.', 'Il faut attendre quinze minutes avant de pouvoir entrer.', 'Plus de mille personnes se sont rassemblées sur la place.',
  'Deux millions de personnes vivent dans cette grande ville.', 'Je paie trois mille gourdes de loyer chaque mois.', 'Quatre-vingt-dix enfants ont chanté ensemble dimanche dernier.',
  'La montagne mesure deux mille mètres de hauteur.',
];

// ======================= VOCABULAIRE CHRÉTIEN =======================
const chretienHand = [
  'Seigneur, merci de prendre soin de nous chaque jour.', 'Nous louons ton nom, Père qui es aux cieux.', 'Dieu est amour, il aime chaque personne.',
  'Père, donne-nous la force de marcher sur ton chemin.', 'Nous prions pour la paix dans notre pays.', 'Jésus est la lumière du monde.',
  'Je mets toute ma confiance dans le Seigneur.', 'Alléluia, gloire à Dieu au plus haut des cieux !', 'Nous nous rassemblons aujourd\'hui pour adorer Dieu ensemble.',
  'Le pasteur lit un passage de la Bible pour fortifier notre cœur.', "Le Seigneur est mon berger, je ne manquerai de rien.", 'Pardonne-nous comme nous pardonnons aux autres.',
  'Amen, qu\'il en soit ainsi.', 'Le pasteur prêche sur l\'amour et le pardon.', 'Nous chantons ensemble un beau cantique de louange.',
  "Elle s'est mise à genoux pour prier de tout son cœur.", 'Je demande à Dieu de me donner un cœur pur.', 'La foi est la confiance en ce que nous ne voyons pas encore.',
  'Chaque jour, nous avons une raison de remercier le Seigneur.', "Merci, Seigneur, pour toutes les bénédictions que tu nous donnes.",
  "Que l'Esprit Saint nous guide dans tout ce que nous faisons.", 'Jésus est mort sur la croix pour nos péchés.',
  'Il est ressuscité le troisième jour, gloire à Dieu !', 'Chaque matin, je lis un verset avant de commencer ma journée.', 'Dieu n\'oublie jamais ses enfants.',
  'Nous t\'appelons, Seigneur, viens nous aider dans nos besoins.', 'N\'aie pas peur, Dieu est avec toi dans toutes les situations.',
  "La miséricorde de Dieu ne finit jamais, elle est nouvelle chaque matin.", "L'église est la famille de Dieu, où chacun trouve de l'amour.",
  'Je reçois ta bénédiction, Seigneur, le cœur plein de reconnaissance.', 'Fais-nous grandir dans ta connaissance et dans l\'amour du prochain.',
  "Rien n'est impossible à Dieu.", 'Il nous donne la force de ne pas tomber dans la tentation.', 'Louange et gloire au Seigneur pour toujours.',
  'Je te demande pardon pour tout le mal que j\'ai fait.', 'Nous te reconnaissons comme le roi des rois et le Seigneur des seigneurs.',
  'La paix de Dieu surpasse toute intelligence.', 'La confiance en Dieu apporte la paix dans nos cœurs.', 'N\'oublie pas de parler aux autres de la bonne nouvelle.',
  'Il faut toujours faire ce qui est juste devant Dieu.', 'Ce cantique me réjouit le cœur chaque fois que je l\'entends.', 'Dimanche matin, nous allons au culte d\'adoration.',
  'Prions ensemble pour tous les malades et ceux qui souffrent.', 'Que Dieu bénisse nos familles et protège nos enfants.', 'Le Seigneur est ma force et mon refuge.',
  "Je crois en un seul Dieu, le Père tout-puissant.", "L'amour du prochain est le plus grand commandement.", 'Remets tes soucis au Seigneur et il prendra soin de toi.',
  'La grâce de Dieu nous suffit dans toutes les épreuves.', "Approchons-nous de Dieu avec un cœur sincère et plein de foi.",
];
const merciPour = ['ta fidélité', 'ta bonté', 'ta grâce', 'cette belle journée', 'notre famille', 'ta paix', 'ta protection', 'ton amour', 'ta patience', 'ta présence'];
const tMerciDieu = merciPour.flatMap((m) => [`Seigneur, merci pour ${m}.`, `Père céleste, nous te remercions pour ${m}.`, `Je remercie Dieu du fond du cœur pour ${m}.`]);
const prionsPour = ['la paix dans notre pays', 'les malades', 'les enfants', 'nos familles', 'notre église', 'les pasteurs', 'les jeunes', 'ceux qui souffrent', 'les personnes seules', 'les dirigeants du pays'];
const tPrions = prionsPour.flatMap((p) => [`Père, nous te prions pour ${p}.`, `Ce soir, nous prions ensemble pour ${p}.`, `Seigneur, j'intercède auprès de toi pour ${p}.`]);
const dieuEst = ['fidèle', 'bon', 'juste', 'miséricordieux', 'patient', 'saint', 'puissant', 'proche'];
const tDieu = dieuEst.flatMap((a) => [`Nous savons que Dieu est ${a} envers nous tous.`, `Dieu est ${a} et son amour dure pour toujours.`]);
const louons = ['est bon', 'nous aime', 'nous protège', 'guérit les malades', 'pardonne nos fautes', 'donne la paix', "ne nous abandonne jamais", 'écoute nos prières', 'veille sur nos enfants', 'console ceux qui pleurent'];
const tLouons = louons.flatMap((l) => [`Louons le Seigneur, car il ${l}.`, `Chantons à Dieu, parce qu'il ${l}.`]);

// ======================= ANNONCES =======================
const annoncesHand = [
  'Chers frères et sœurs, soyez les bienvenus au culte de ce matin.', "Mesdames et messieurs, votre attention, s'il vous plaît.",
  'Nous vous prions de bien vouloir éteindre vos téléphones pendant le culte.', "L'école du dimanche commence à neuf heures précises.",
  "Nous allons maintenant recevoir l'offrande, que Dieu vous bénisse.", 'Tous les frères sont invités à partager le repas après la réunion.',
  'La réunion du conseil aura lieu jeudi soir à dix-huit heures.', 'Il y a un léger changement dans le programme de ce matin.',
  "Si un enfant s'est égaré, veuillez vous présenter au bureau d'accueil.", 'La formation commencera lundi prochain dans la grande salle.',
  'Merci à tous ceux qui nous ont aidés à préparer cet événement.', 'Merci de ne pas courir dans les couloirs, pour la sécurité de tous.',
  "La porte ouvrira à huit heures et fermera à dix-sept heures.", 'Pour plus de renseignements, veuillez vous adresser au secrétariat.',
  'Le prochain concert aura lieu au mois de décembre.', 'Le repas sera servi à ceux qui sont arrivés tôt.', 'Merci de votre présence, nous vous souhaitons une excellente semaine.',
  'Il y aura une réunion spéciale pour les jeunes après le culte.', 'Nous appelons maintenant les personnes dont les noms figurent sur la liste.',
  'Bonsoir à tous et bienvenue dans notre émission.', 'Nous faisons une petite pause et nous revenons tout de suite.',
  'Restez avec nous quelques minutes, ne changez surtout pas de station.', 'Voilà qui termine notre émission, merci de nous avoir écoutés.',
  'Attention, le prochain train partira de la voie numéro trois.', 'Nous vous rappelons que le stationnement est interdit devant la porte principale.',
];
const evenAnn = ['Le culte', 'La réunion de prière', 'Le concert de louange', 'La formation des jeunes', 'Le repas fraternel', 'La répétition de la chorale', 'La conférence', 'Le baptême'];
const quand = ['ce dimanche', 'samedi prochain', 'mardi soir', 'vendredi à midi', 'jeudi après-midi', 'demain matin', 'lundi prochain'];
const heuresA = ['six heures', 'sept heures et demie', 'huit heures', 'neuf heures', 'dix heures', 'midi', 'quinze heures', 'dix-sept heures'];
const tAnn1 = product(evenAnn, quand, heuresA).map(([e, q, h]) => `${e} aura lieu ${q} à ${h}, soyez à l'heure.`);

// ======================= NARRATION =======================
const narrationHand = [
  'Il était une fois un petit garçon qui vivait près de la mer.', 'Chaque matin, il se levait tôt pour aider son père à préparer les filets.',
  'Un jour, un grand vent se leva et les vagues devinrent plus hautes.', 'Le garçon courut à la maison pour prévenir tout le monde.',
  'Les gens mirent leurs bêtes et leurs affaires à l\'abri.', 'Après la tempête, le soleil se leva sur un village transformé.',
  'Les voisins se prirent par la main pour reconstruire ce qui était détruit.', "C'est ainsi que l'enfant apprit que l'amitié est plus forte que le vent.",
  'Autrefois, les animaux parlaient comme les hommes.', 'Un vieux sage racontait des histoires près du feu, le soir.',
  'Les enfants étaient assis en cercle, les oreilles grandes ouvertes.', 'Elle marcha pendant des heures sur un chemin plein de cailloux.',
  'Arrivée au sommet de la colline, elle vit toute la vallée à ses pieds.', 'Le soleil se couchait doucement derrière la mer, dans une lumière orangée.',
  'Un petit oiseau se posa sur une branche et se mit à chanter.', 'La femme ouvrit la fenêtre pour laisser entrer un peu d\'air frais.',
  'Il prit une grande respiration et commença à parler avec courage.', "Bien des années plus tard, il revint dans le village où il avait grandi.",
  "Tout avait changé, mais l'odeur de la terre était restée la même.", 'Le professeur ouvrit le livre et commença à lire une belle histoire.',
  'Le marché était plein de monde, de fruits, de légumes et de couleurs.', "Une petite fille nommée Marie vendait du pain dans la rue chaque jour.",
  "Elle n'oublia jamais ce que sa mère lui avait dit : le travail est la clé du succès.", 'Dans la nuit, les étoiles brillaient comme de petites lampes dans le ciel.',
  'La rivière coulait doucement sous le pont, sans faire de bruit.', "L'homme prit son chapeau, dit au revoir à tout le monde et s'en alla.",
  'Pendant toute la journée, ils travaillèrent dans le champ sous un soleil brûlant.', 'Voilà le récit d\'une famille qui avait tout quitté pour suivre un rêve.',
  'Ils arrivèrent avant le lever du jour, mais tout le monde était déjà debout.', 'Le chemin était long, mais personne ne voulut abandonner.',
  "Quand le vieux sage eut fini de parler, tout le monde resta silencieux un moment.", 'Et c\'est ainsi que l\'histoire se termine, et depuis ce jour, le village vit en paix.',
  'Un voisin laissait chaque dimanche un plat de nourriture devant notre porte.', "Elle avait une très belle voix, et tout le monde voulait l'entendre chanter.",
  'Quand la pluie cessa, un bel arc-en-ciel apparut au-dessus des montagnes.', 'Je me souviendrai toujours du jour où j\'ai vu la mer pour la première fois.',
  'Chaque vendredi soir, la famille se réunissait pour manger ensemble.', 'Un petit chien blanc le suivait partout où il passait.',
  "Ils construisirent une petite maison de leurs propres mains, pierre après pierre.", 'À la fin de la journée, il s\'assit sur la galerie pour regarder le soleil se coucher.',
  "Il ressentit une grande joie en trouvant la lettre dans la boîte aux lettres.", 'La vieille horloge sonna douze coups et toute la maison s\'endormit.',
  'Elle ferma les yeux et laissa le vent caresser son visage.', 'Le chant des oiseaux réveilla le village au lever du jour.',
];
const personnes = ['un petit garçon nommé Pierre', 'une jeune fille nommée Marie', 'un vieil homme nommé Joseph', 'un professeur nommé Lucas', 'une femme courageuse nommée Rose', 'deux amis nommés Jean et Daniel'];
const actions = ['vivait', 'travaillait dur', 'rêvait d\'une vie meilleure', 'aimait chanter', 'priait chaque soir', 'aidait toujours les autres'];
const lieux = ['au bord de la mer', 'dans les montagnes', 'dans un petit village', 'près d\'une rivière', 'dans une grande ville', 'au milieu des champs'];
const tNarr = product(personnes, actions, lieux).map(([p, a, l]) => (p.startsWith('deux') ? `Il y avait autrefois ${p}, qui ${a.replace(/^(\w+)ait/, '$1aient')} ${l}.` : `Il était une fois ${p}, qui ${a} ${l}.`));

// ======================= SONS DU FRANÇAIS (couverture phonétique) =======================
const sons = [
  // ɲ
  'La montagne est belle en automne, avec toute la campagne autour.', 'Il gagne sa vie en cultivant des champignons dans la campagne.', 'Cette ligne de bus dessert chaque village de la montagne.',
  "Le signe de l'espoir brille sur tout le peuple.", 'Le soigneur a soigné les agneaux avec beaucoup de dignité.', 'Ma compagne me regarde et sourit avec tendresse.',
  'Mes vignes poussent bien dans cette belle campagne ensoleillée.', 'Elle soigne ses oignons avec beaucoup de patience et de dignité.', 'Nous gagnons un peu plus chaque jour grâce à notre travail.',
  'La Bretagne et la Champagne sont deux régions de France.', 'Le campagnard soigne les agneaux et ramasse les châtaignes.', 'Mon voisin se baigne dans la rivière chaque matin.',
  'Il peigne ses cheveux devant le miroir avec soin.', 'Nous faisons du camping près du lac pendant le week-end.', 'Le parking est plein, nous cherchons une place pour la voiture.',
  'Elle fait du shopping et du jogging chaque semaine.', 'Le magnifique signal de la montagne gagne tous les regards.',
  // ɥ
  'Cette nuit, huit fruits sont tombés dans le puits.', 'Je suis sûr que lui aussi a cuit huit biscuits.', "Aujourd'hui, la pluie ruisselle depuis minuit sur la ville.",
  'Il a conduit la voiture huit fois depuis lundi.', 'Nous suivons le bruit de la nuit avec de petites lueurs.', 'Le huitième jour, il est parti vers le sud.',
  // œ̃ / ɛ̃ / ɑ̃ / ɔ̃
  'Lundi, un brun parfum de pain chaud flottait dans le salon.', "Quelqu'un a emprunté un parapluie brun chez le voisin.", "Chacun doit apporter un peu d'aide à son prochain.",
  'Le matin, un enfant lent mange son pain avec du vin blanc.', 'Combien de bons garçons vont chanter ensemble dimanche ?', 'Le temps change dans ce grand pays montagneux.',
  'Mon oncle plante des manguiers dans le champ de son vendeur.', 'Cet homme sage tient fermement son plan pendant longtemps.', 'Les enfants attendent patiemment un instant dans la maison blanche.',
  'Un bon vin, du pain frais et un peu de fromage font un excellent repas.', 'Il fait très chaud ce mois-ci, surtout dans la région du sud.',
  // ø / œ
  'Deux bleus se sont fait peur devant le feu au milieu du lieu.', "J'ai peur de mon seul voisin heureux, il pleure d'ailleurs un peu.", 'Ma sœur et mon cœur se parlent sans aucune rancœur.',
  'Les fleurs, les couleurs et les odeurs me rendent joyeux chaque heure.', "L'ouvrier veut un peu d'eau, il a chaud, il est nerveux.", 'Le chœur chante en heure juste pour le bonheur de tous.',
  // y / u / ə
  'Il a bu du jus sur la rue, voilà une aventure absurde.', 'Tu as vu le mur sur lequel la plume est tombée ?', 'Nous avons joué sous la pluie, tout le monde est fou de joie.',
  'Le petit chemin de la colline mène devant le grand fleuve.', 'Je te demande de me rendre le livre que je te prête.', 'Nous lui devons beaucoup, et nous le lui disons.',
  // w / j
  'Moi, je crois que oui, mais toi, pourquoi ne veux-tu pas croire ?', "Le soir, la fille de la voisine travaille au bord de la rivière.", 'Il a oublié son pied, sa bouteille et ses bagages à la gare.',
  "Le soleil brille sur les feuilles, mon cœur veille et s'émerveille.", 'Il paye la voiture, puis voyage trois jours en bateau.', 'Elle essuie le miroir derrière la fenêtre avec un chiffon mouillé.',
  // ʃ / ʒ / z / ʁ
  'Charles cherche ses chaussures dans la chambre et chante en marchant.', 'Jeanne mange du gigot et jamais de chou-fleur au jardin.', 'Zoé et Louise ont choisi des roses dans la maison blanche.',
  'Le roi regarde les rouges rivières rouler sous la rue rose.', "Les chevaux jaunes gagnent la grande course aujourd'hui, génial !", "Voici un journal rédigé hier soir par un jeune journaliste.",
  // b/p/t/d/k/g + liaisons
  'Mon bébé boit son biberon, puis il dort bien dans son petit lit.', 'Papa prend un petit train à destination de Paris tôt ce matin.', 'Gaston garde le gâteau dans le grand garage, sans en parler à personne.',
  'Les amis arrivent ensemble, ils ont des idées pour un nouveau projet.', 'Ils sont allés en ville avec leurs amis et leurs enfants.', "Un grand arbre abrite les oiseaux, et ils s'y sentent en sécurité.",
  'Quatre chats gris cherchent quelque chose sous la table de cuisine.', "Il y a deux ans, nous avons quitté notre vieille maison à l'aube.",
  'Vous avez raison, la vraie vie vaut mieux que la fiction.', 'Fanny fait des frites fraîches pour toute la famille, filles et fils.',
  'La lune brille sur le lac, tout est calme et lent.', 'Nous sommes mardi, mais nous mangeons des macaronis comme un lundi.', 'Ne pleure pas, ne crie pas, nous allons trouver une solution.',
];

// ======================= ASSEMBLAGE =======================
const categories = {
  'Vie quotidienne': [...pick(260, tPres), ...pick(150, tPast), ...pick(90, tFutur), ...tLieux],
  'Questions': [...questionsHand, ...tPrix, ...tEvent, ...tVeux],
  'Exclamations': [...exclHand, ...tExcl, ...tMerci],
  'Nombres en lettres': [...nombresHand, ...pick(150, tNb1), ...tPrixL, ...tDates, ...tAnnees, ...tHeures, ...tAges],
  'Chrétien': [...chretienHand, ...tMerciDieu, ...tPrions, ...tDieu, ...tLouons],
  'Annonces': [...annoncesHand, ...pick(110, tAnn1)],
  'Narration': [...narrationHand, ...pick(150, tNarr)],
  'Sons du français': sons,
};
const wc = (s) => s.trim().split(/\s+/).length;
const seen = new Set(); const perCat = {};
for (const [cat, list] of Object.entries(categories)) {
  perCat[cat] = [];
  for (let s of list) {
    s = cap(s.replace(/\s+/g, ' ').trim());
    const w = wc(s);
    if (w < 5 || w > 20 || /\d/.test(s)) continue;
    const key = s.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key); perCat[cat].push(s);
  }
  perCat[cat] = shuffle(perCat[cat]);
}
const out = [];
const queues = Object.entries(perCat).map(([cat, l]) => ({ cat, l, i: 0 }));
const total = queues.reduce((a, q) => a + q.l.length, 0);
let id = 1;
for (let n = 0; n < total; n++) {
  let best = null, bestP = 2;
  for (const q of queues) { if (q.i >= q.l.length) continue; const p = q.i / q.l.length; if (p < bestP) { bestP = p; best = q; } }
  out.push({ id: id++, cat: best.cat, text: best.l[best.i++] });
}
mkdirSync('src/data', { recursive: true });
writeFileSync('src/data/corpus_fr.json', JSON.stringify(out));
console.log('Total:', out.length);
for (const [c, l] of Object.entries(perCat)) console.log(' ', c, l.length);
const words = out.reduce((a, s) => a + wc(s.text), 0);
console.log('Mots:', words, '≈ minutes de lecture (2,3 mots/s):', Math.round(words / 2.3 / 60));
