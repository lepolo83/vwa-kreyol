// Génère src/data/corpus.json : >= 1500 phrases en créole haïtien (orthographe IPN), 5 à 20 mots.
// Mélange de phrases écrites à la main et de gabarits grammaticaux sûrs. Sortie déterministe.
import { writeFileSync, mkdirSync } from 'node:fs';

// ---------- petit générateur pseudo-aléatoire déterministe ----------
let seed = 20240607;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const product = (...lists) => lists.reduce((acc, l) => acc.flatMap((a) => l.map((b) => [...a, b])), [[]]);
const pick = (n, arr) => shuffle(arr).slice(0, n);

// ======================= 1. VIE KOTIDYEN =======================
const kotidyenHand = [
  'Bonjou, kijan ou ye jodi a?',
  'Mwen byen, mèsi, e ou menm?',
  'Tanpri, ban m yon gode dlo fre.',
  'Nou pral manje diri ak pwa pou midi a.',
  'Gen anpil moun nan mache a jodi a.',
  'Ou ka ede m pote sak sa a?',
  'Mwen bliye telefòn mwen lakay mwen maten an.',
  'Timoun yo ap jwe boul nan lakou a.',
  'Lapli a ap tonbe depi yè swa.',
  'Mwen pa konprann sa ou di a, tanpri repete l.',
  'Kafe a twò cho, tann yon ti moman anvan ou bwè l.',
  'Manman m ap kwit yon bon soup pou nou jodi a.',
  'Papa m travay nan yon ti magazen toupre kay la.',
  'Nou toujou reveye bonè pou ale lekòl.',
  'Fè atansyon lè ou travèse lari a.',
  'Mwen bezwen achte kèk bagay nan magazen an.',
  'Kay la gen twa chanm ak yon ti galri devan.',
  'Fè m konnen lè ou rive lakay ou.',
  'Se yon jou cho anpil, pa bliye bwè dlo.',
  'Pitit fi m lan renmen li liv anvan l dòmi.',
  'Mwen te pase tout apremidi a ap netwaye kay la.',
  'Ou ka kite mesaj la sou tab la.',
  'Nou pral rankontre nan plas la a katrè.',
  'Sa fè lontan mwen pa wè ou.',
  'Fwi yo bon anpil nan sezon sa a.',
  'Lè nou fini manje, nou pral lave asyèt yo.',
  'Mwen bezwen yon ti repo apre travay la.',
  'Kote ou kite kle kay la?',
  'Tanpri, fèmen pòt la dousman paske ti bebe a ap dòmi.',
  'Gen yon ti van fre k ap soufle nan jaden an.',
  'Mwen renmen pran yon kafe cho nan maten.',
  'Nou pral pase lakay zanmi nou apre sèvis la.',
  'Ou pa bezwen enkyete w, tout bagay ap byen.',
  'Pwofesè a bay devwa pou nou fè lakay.',
  'Chofè a di nou li pral kite estasyon an talè.',
  'Mwen te pèdi chemen an men yon moun te montre m kote pou m pase.',
  'Lè solèy la kouche, nou tout rantre lakay.',
  'Fason ou pale a fè m sonje granmoun nan vilaj nou an.',
  'Sa ki nan panye a se pou mache a demen.',
  'Mwen toujou mande tèt mwen ki lè lapli a pral sispann.',
  'Jodi a se jou lafèt pou tout fanmi an.',
  'Pa kite pòt la louvri, moustik yo ap antre.',
  'Ti fi a ap chante yon ti chante bèl anpil.',
  'Mwen pral nan labank pou m retire yon ti lajan.',
  'Èske ou te manje deja, oswa ou poko manje?',
  'Gade ki jan syèl la bèl aswè a.',
  'Mwen pa konn kouman pou m di ou konbyen mwen kontan.',
  'Nou bezwen plis tan pou nou fini travay sa a.',
  'Se yon bon lide pou nou ale toulède.',
  'Dlo a koupe depi maten, nou pa ka lave anyen.',
  'Tout moun nan katye a konnen li, se yon gason serye.',
  'Pase pran mwen lè ou fin travay.',
  'Mwen renmen tande moun ap pale kreyòl pou tout lavi m.',
  'Se yon ti vil trankil ki gen anpil bèl pye bwa.',
  'Mande l si li ka rele nou lè li rive.',
  'Nou te mache yon bon bout wout anvan nou jwenn yon taksi.',
  'Bann zanmi yo ap tann nou devan pòt legliz la.',
  'Tanpri, pa bliye fèmen limyè a anvan ou soti.',
  'Fè yon ti chita, mwen pral ban ou yon bagay pou ou manje.',
  'Mwen pral achte yon ti bagay pou pitit mwen yo.',
  'Machin nan pa ka mache ankò nan mitan wout la.',
  'Kote yon moun ka jwenn yon bon dlo pou l bwè?',
  'Nou pa ka pale byen lè tout moun ap pale an menm tan.',
  'Li toujou di bonjou ak tout moun li kontre nan chemen.',
  'Pitit gason m nan pral antre nan klas segondè.',
  'Mwen konn leve a senk è nan maten pou m ale nan travay.',
  'Pa bliye pote parapli a paske yo di lapli ap tonbe.',
];

const pronomsSuj = ['Mwen', 'Ou', 'Li', 'Nou', 'Yo', 'Manman m', 'Papa m', 'Frè m', 'Sè m', 'Zanmi m lan', 'Vwazen nou an', 'Pwofesè a', 'Timoun yo', 'Tout fanmi an'];
const activitesInf = ['ale nan mache', 'al travay', 'prepare manje', 'ale lekòl', 'lave rad yo', 'netwaye kay la', 'fè kòmisyon yo', 'pran otobis la', 'rankontre doktè a', 'vizite fanmi an', 'achte pen ak ze', 'fè yon ti mache', 'ale lakay yon zanmi', 'chache yon taksi', 'rete lakay', 'fè pwomnad bò lanmè'];
const tanFiti = ['demen maten', 'aswè a', 'semèn pwochèn', 'nan apremidi a', 'dimanch pwochen', 'talè', 'nan kèk minit', 'nan fen semèn nan'];
const tFuture = product(pronomsSuj, activitesInf, tanFiti).map(([p, a, t]) => `${p} pral ${a} ${t}.`);

const passeVerbs = ['achte pen nan mache a', 'manje diri ak legim', 'bwè yon bon kafe cho', 'ale legliz ak fanmi an', 'rete lakay tout jounen an', 'rele yon vye zanmi', 'rankontre yon moun enpòtan', 'fini travay la bonè', 'pran yon ti repo', 'pale ak pwofesè a', 'li yon bèl istwa', 'wè yon bèl zwazo nan pye bwa a'];
const tanPase = ['yè swa', 'yè maten', 'semèn pase a', 'lòt jou a', 'jodi a maten', 'anvan yè', 'nan konmansman semèn nan'];
const tPasse = product(pronomsSuj.slice(0, 8), passeVerbs, tanPase).map(([p, v, t]) => `${p} te ${v} ${t}.`);

const progVerbs = ['jwe nan lakou a', 'chante yon bèl kantik', 'prepare manje a', 'li yon liv', 'tann otobis la', 'ede vwazen yo', 'travay nan jaden an', 'gade televizyon', 'koute radyo a', 'mache sou wout la', 'pale ak zanmi yo', 'fè devwa yo'];
const tProg = product(pronomsSuj, progVerbs).map(([p, v]) => `${p} ap ${v} kounye a.`);

const kotYe = ['lopital la', 'lekòl la', 'legliz la', 'labank lan', 'mache a', 'estasyon otobis la', 'famasi a', 'biwo lapòs la', 'mòn lan', 'plas la'];
const tKote = kotYe.flatMap((k) => [`Eske ou konnen ki kote ${k} ye?`, `Eske ou ka montre m chemen pou ale nan ${k.replace(/ (la|lan|a|an)$/, '')} a?`]);

// ======================= 2. KESYON =======================
const kesyonHand = [
  'Kijan ou rele?', 'Ki laj ou?', 'Ki kote ou rete kounye a?', 'Kisa ou pral fè demen?',
  'Poukisa ou pa t vini lè nou te rele ou?', 'Kilè reyinyon an pral kòmanse?', 'Konben moun ki nan sal la?',
  'Ki moun ki rele mwen a lè sa a?', 'Eske ou te pran medikaman an?', 'Kilè nou ka ale?', 'Kijan nou ka jwenn ou?',
  'Ki sa ki pase nan katye a maten an?', 'Èske ou kontan ak travay la?', 'Pou ki sa ou tris konsa?',
  'Ki sa ou pito, kafe oswa te?', 'Kote ou te ye tout jounen an?', 'Ki lè li ye kounye a?',
  'Ou konnen kijan pou n rive la?', 'Konbyen tan li pran pou n rive?', 'Kiyès ki te kite pòt la louvri?',
  'Eske ou ka pale pi dousman, tanpri?', 'Ki bagay ou pi renmen fè nan tan lib ou?', 'Eske gen yon moun ki wè lèt la?',
  'Ki jan nou ka ede moun ki nan bezwen yo?', 'Ki dat nou ye jodi a?', 'Kilè pwochen otobis la ap pase?',
  'Kisa ou panse de lide sa a?', 'Eske ou gen yon ti moman pou nou pale?', 'Ki jan fanmi ou ye?',
  'Konben tan ou pral rete isit la?', 'Eske tout bagay pare pou demen?', 'Ki sa nou ka fè pou rezoud pwoblèm sa a?',
  'Ki sa ou te di lè ou tande nouvèl la?', 'Ki mak machin sa a ye?', 'Eske ou jwenn repons ou t ap chache a?',
];
const itemsPrix = ['pen an', 'diri a', 'chemiz sa a', 'sak sa a', 'liv la', 'telefòn nan', 'sapat yo', 'kabrit la', 'bwat ze a', 'blòk dlo a'];
const tPrix = itemsPrix.flatMap((i) => [`Konben ${i} koute?`, `Eske ou ka bese pri ${i}, tanpri?`]);
const tVle = ['manje', 'bwè', 'achte', 'fè', 'di', 'wè'].flatMap((v) => ['jodi a', 'demen', 'aswè a', 'maten an'].map((t) => `Kisa ou vle ${v} ${t}?`));

const evenmanK = ['sèvis la', 'reyinyon an', 'fòmasyon an', 'konsè a', 'priyè a', 'lekòl dimanch lan', 'repetisyon an', 'konferans lan', 'batèm lan'];
const tKilè = evenmanK.flatMap((e) => [`Kilè ${e} pral kòmanse?`, `Kilè ${e} pral fini?`, `Eske tout moun konnen kote ${e} pral fèt?`]);
const tPare = ['Ou', 'Nou', 'Yo', 'Li'].flatMap((p) => evenmanK.map((e) => `Eske ${p.toLowerCase()} pare pou ${e}?`));
const tKiMoun = activitesInf.flatMap((a) => tanFiti.map((t) => `Ki moun ki pral ${a} ${t}?`));

// ======================= 3. EKSKLAMASYON =======================
const eksklamHand = [
  'Ala bèl jou sa a!', 'Ala bon manje sa a!', 'Ala yon bèl pitit ou genyen!', 'Ala move tan nou genyen jodi a!',
  'Mèsi anpil, ou fè m plezi!', 'Pa janm bliye sa!', 'Bravo, ou fè yon bon travay!', 'Fè atansyon, machin nan ap vini!',
  'Sa a se vre, mwen pa t atann mwen!', 'Ala yon bèl nouvèl nou tande!', 'Ou pa kwè sa, li te vini!', 'Sekou, ede nou tanpri!',
  'Wi, nou genyen, nou kontan anpil!', 'Pa gen pwoblèm, tout bagay anfòm!', 'Ala chalè li fè jodi a!', 'Tanpri, rete kalm, tout bagay ap byen!',
  'Ala yon bèl chante sa a!', 'Mezanmi, gade sa ki rive!', 'Kisa w ap di la a, sa pa posib!', 'Bòn ane, tout moun, mwen swete nou sante!',
  'Felisitasyon, nou merite l anpil!', 'Ala moun fò ou ye!', 'Alo, ou tande m byen?', 'Gen moun ki ap vini, prepare w!',
];
const adjN = [['bèl', 'jou'], ['bon', 'manje'], ['bèl', 'pitit'], ['gwo', 'lapli'], ['bèl', 'kay'], ['bon', 'nouvèl'], ['bèl', 'lavi'], ['bon', 'kafe'], ['bèl', 'jaden'], ['gwo', 'foul'], ['bèl', 'mizik'], ['bon', 'zanmi']];
const tMesi = ['ede m', 'vini', 'rele m', 'tann mwen', 'pataje manje a', 'di m verite a', 'pran swen mwen', 'kenbe m la', 'pote sak la', 'kite m pase'].flatMap((x) => [`Mèsi anpil paske ou ${x}!`, `Mwen kontan anpil paske ou ${x}!`, `Bondye beni ou paske ou ${x}!`]);
const tAla = adjN.flatMap(([a, n]) => [`Ala ${a} ${n} sa a!`, `Ala yon ${a} ${n} nou genyen jodi a!`, `Ki ${a} ${n} mwen jwenn la a!`]);

// ======================= 4. NONB (chif ekri an lèt) =======================
const nonbPetit = ['de', 'twa', 'kat', 'senk', 'sis', 'sèt', 'uit', 'nèf', 'dis', 'onz', 'douz', 'trèz', 'kenz', 'sèz', 'disèt', 'divit', 'diznèf', 'ven', 'trant', 'karant', 'senkant', 'swasant', 'swasanndis', 'katreven', 'katrevendis', 'san', 'de san', 'twa san', 'senk san', 'mil'];
const bagayDenombre = ['mango', 'bannann', 'zoranj', 'ze', 'pen', 'chèz', 'liv', 'kòk', 'chemiz', 'kaye', 'bouji', 'mouton', 'moun', 'bonbon', 'sak diri', 'bwat lèt'];
const tNonb1 = product(['Mwen achte', 'Li bay mwen', 'Nou jwenn', 'Yo mennen', 'Manman m pran'], nonbPetit.slice(0, 20), bagayDenombre.slice(0, 12)).map(([v, n, b]) => `${v} ${n} ${b} nan mache a.`);
const prixLet = ['senk san goud', 'mil goud', 'de mil senk san goud', 'twa san senkant goud', 'san goud', 'karant goud', 'kenz dola', 'senkant dola', 'san ven dola', 'mil dola', 'dis mil goud', 'katreven goud', 'swasanndis goud', 'katrevendis dola'];
const tPri = product(['Sa a koute', 'Mwen peye', 'Li mande m', 'Yo mande nou', 'Tout bagay la fè'], prixLet).map(([v, p]) => `${v} ${p}.`);
const mwa = ['janvye', 'fevriye', 'mas', 'avril', 'me', 'jen', 'jiyè', 'out', 'septanm', 'oktòb', 'novanm', 'desanm'];
const jou = ['lendi', 'madi', 'mèkredi', 'jedi', 'vandredi', 'samdi', 'dimanch'];
const dateLet = ['premye', 'de', 'twa', 'senk', 'uit', 'dis', 'douz', 'kenz', 'disèt', 'ven', 'venteyen', 'vennsèt', 'trant'];
const tDat = mwa.flatMap((m, i) => [`Jodi a se ${jou[i % 7]} ${dateLet[i % dateLet.length]} ${m}.`, `Anivèsè m se ${dateLet[(i + 5) % dateLet.length]} ${m} chak ane.`, `Nou pral wè ou ${jou[(i + 3) % 7]} ${dateLet[(i + 2) % dateLet.length]} ${m}.`]);
const anLet = ['mil nèf san katrevendis', 'mil nèf san katreven kenz', 'de mil', 'de mil dis', 'de mil kenz', 'de mil ven', 'de mil ventwa', 'mil nèf san swasant dis', 'mil sèt san katrevenuit', 'mil uit san kat'];
const tAn = anLet.flatMap((a) => [`Li fèt nan lane ${a}.`, `Sa te pase nan lane ${a}.`, `Peyi a te chanje anpil depi lane ${a}.`]);
const tLe = ['sis', 'sèt', 'uit', 'nèf', 'dis', 'onz', 'midi', 'inè', 'de', 'twa', 'kat', 'senk'].flatMap((h) => [`Reyinyon an kòmanse a ${h} è.`, `Mwen konn leve a ${h} è nan maten.`]).map((s) => s.replace('a midi è', 'a midi').replace('a inè è', 'a inè'));
const tNonbHand = [
  'Nou te senk moun nan reyinyon an.', 'Li gen ven an, men li gen tèt di.', 'Gen trant elèv nan chak klas.',
  'Mwen konte ase pou m rive jwenn san, men m pa t kapab ale pi lwen.', 'Nou gen twa pitit: de fi ak yon gason.',
  'Chak jou, mwen bwè sis vè dlo.', 'Yo bati dis kay nan katye sa a.', 'Li pran uit èdtan pou rive Okap.',
  'Ou dwe tann kenz minit anvan ou antre.', 'Yo te ranmase mil senk san moun nan plas la.',
  'Gen de milyon moun ki rete nan vil la.', 'Mwen te peye twa mil goud pou kay la chak mwa.',
  'Li fè katreven ane, men li toujou gen anpil fòs.', 'Pi gwo mòn lan gen de mil mèt wotè.',
];

// ======================= 5. VOKABILÈ KRETYEN =======================
const kretyenHand = [
  'Seyè, mèsi paske ou pran swen nou chak jou.', 'Nou louwe non ou, Papa nou ki nan syèl la.', 'Bondye se lanmou, li renmen tout moun.',
  'Pè Seyè, ban nou fòs pou nou kontinye mache nan chemen ou.', 'Nou priye pou lapè nan peyi nou an.',
  'Jezi se limyè mond lan, li pa janm kite nou.', 'Mwen mete tout konfyans mwen nan Seyè a.', 'Alelouya, glwa pou Bondye nan syèl la!',
  'Nou rasanble nou jodi a pou nou adore Bondye ansanm.', 'Li pran lapawòl la nan Bib la pou fòtifye kè nou.',
  'Seyè a se bèje mwen, mwen p ap manke anyen.', 'Fè nou kapab padone lòt moun jan ou te padone nou an.', 'Amèn, se konsa pou l ye.',
  'Pastè a ap preche sou lanmou ak padon.', 'Nou kantik ansanm yon bèl kantik louwanj pou Seyè a.', 'Li mete ajenou pou l priye avèk tout kè l.',
  'Mwen mande Bondye pou l ban m yon kè pwòp.', 'Lafwa se konfyans nan sa nou pa wè ankò.', 'Chak jou, nou dwe di Bondye mèsi pou grasa li.',
  'Granmesi, Seyè, pou tout benediksyon ou ban nou.', 'Kite Sentespri a gide nou nan tout sa nou fè.', 'Jezi te mouri sou kwa a pou peche nou yo.',
  'Li leve vivan nan jou twazyèm lan, glwa pou Bondye!', 'Chak maten, mwen li yon vèsè anvan m kòmanse jounen m.', 'Bondye pa janm bliye pitit li yo.',
  'Nou rele ou, Seyè, vin ede nou nan bezwen nou yo.', 'Pa pè, Bondye avèk ou nan tout sikonstans.', 'Mizèrikòd Bondye pa janm fini, li nouvo chak maten.',
  'Legliz la se fanmi Bondye, kote tout moun ka jwenn lanmou.', 'Mwen ap resevwa benediksyon ou, Seyè, ak yon kè rekonesan.',
  'Fè nou grandi nan konesans ou ak nan lanmou pou pwochen nou.', 'Se Bondye ki bay lavi, se li menm ki pran swen li.',
  'Mwen kwè nan yon sèl Bondye, Papa tou pisan an.', 'Dimanch maten, nou ale nan sèvis adorasyon an.', 'Priyè se pawòl nou ak Bondye chak jou.',
  'Pa gen anyen ki enposib pou Bondye.', 'Li ban nou fòs pou nou pa tonbe nan tantasyon.', 'Louwanj ak glwa se pou Seyè a pou tout tan.',
  'Mwen mande w padon pou tout sa mwen fè ki mal.', 'Nou rekonèt ou se wa tout wa, Seyè tout seyè.', 'Dye ki sove nou an se Dye ki gen tout pouvwa.',
  'Bib la se pawòl Bondye ki ekri pou nou.', 'Chak jou nou jwenn yon rezon pou nou remèsye Bondye.',
  'Nou pral batize nan non Papa a, Pitit la ak Sentespri a.', 'Lapè Bondye a pi wo pase tout konprann nou.',
  'Konfyans nan Bondye pote lapè nan kè nou.', 'Pa bliye pale lòt moun de bon nouvèl la.',
  'Se pou nou toujou fè sa ki dwat devan Bondye.', 'Kantik sa a fè kè m kontan chak fwa m tande l.',
];
const bondyeEkselans = ['bon', 'fidèl', 'gen mizèrikòd', 'pa janm kite nou', 'renmen nou', 'geri malad yo', 'sove nou', 'bay lapè', 'pran swen nou', 'tande priyè nou'];
const tLwanj = product(['Nou louwe Seyè a', 'Mwen remèsye Jezi', 'Nou di Bondye mèsi', 'Tout moun ap adore Bondye'], bondyeEkselans).map(([a, e]) => `${a} paske li ${e}.`);
const priyeBagay = ['pwoteksyon', 'lasante', 'fòs', 'sajès', 'lapè', 'kouraj', 'gerizon', 'konsolasyon', 'ladwa', 'padon'];
const priyeMoun = ['fanmi m', 'legliz nou an', 'peyi nou an', 'timoun yo', 'malad yo', 'pastè nou an', 'jèn yo', 'moun ki nan chagren yo'];
const tPriye = product(priyeBagay, priyeMoun).map(([b, m]) => `Pè, mwen mande ou ${b} pou ${m}.`);

// ======================= 6. ANONS =======================
const anonsHand = [
  'Atansyon tout moun, tanpri koute byen anons sa a.', 'Nou swete nou byenvini nan sèvis jodi a.',
  'Tanpri, fèmen telefòn nou pandan sèvis la.', 'Lekòl dimanch lan kòmanse a nèf è nan maten.',
  'Yo pral pran kolèk la kounye a, Bondye beni nou.', 'Nou envite tout moun nan manje ansanm apre sèvis la.',
  'Reyinyon konsèy la pral fèt jedi swa a sis è.', 'Gen yon ti chanjman nan pwogram nan jodi a.',
  'Si ou gen yon timoun pèdi, tanpri vin wè nou nan biwo a.', 'Fòmasyon an pral kòmanse lendi pwochen nan sal prensipal la.',
  'Nou remèsye tout moun ki te vin ede nou nan prepare evènman an.', 'Tanpri, pa kouri nan koulwa yo pou sekirite tout moun.',
  'Lapòt la pral louvri a uit è epi li pral fèmen a senk è.', 'Pou plis enfòmasyon, tanpri kontakte biwo administrasyon an.',
  'Prochen konsè a pral fèt nan mwa desanm nan.', 'Yo pral bay manje pou tout moun ki vini bonè.',
  'Mèsi paske nou te la avèk nou jodi a, nou swete w yon bon semèn.', 'Tanpri, rete chita jiskaske sèvis la fini.',
  'Pwogram nan pral kòmanse nan kèk minit, tanpri pran plas nou.', 'Pa bliye enskri nan fòmasyon an anvan vandredi.',
  'Gen yon reyinyon espesyal pou jèn yo apre sèvis la.', 'Nou ap rele tout moun ki gen non yo sou lis la.',
  'Bonswa tout moun, byenvini nan emisyon nou an.', 'Nou pral fè yon ti poz epi nou retounen.',
  'Nou rete avèk nou pou kèk minit, pa chanje estasyon an.', 'Sa se fen emisyon jodi a, di nou ankò pou tan nou ban nou an.',
];
const evenman = ['sèvis la', 'reyinyon an', 'fòmasyon an', 'konsè a', 'priyè a', 'lekòl dimanch lan', 'repetisyon an', 'konferans lan', 'batèm lan'];
const lèAnons = ['sis è', 'sèt è edmi', 'uit è', 'nèf è', 'dis è', 'midi', 'twa è', 'senk è'];
const tAnons1 = product(evenman, lèAnons).map(([e, l]) => `Atansyon, ${e} pral kòmanse a ${l} presi.`);
const tAnons2 = product(evenman, jou).map(([e, j]) => `Nou envite nou vin nan ${e} ${j} sa a, antre lib.`);

// ======================= 7. NARASYON =======================
const narasyonHand = [
  'Te gen yon fwa yon ti gason ki te rele Jan, li t ap viv nan yon ti vilaj bò lanmè.',
  'Chak maten, li leve bonè pou l ede papa l pare filè pèch yo.', 'Yon jou, yon gwo van te leve epi vag yo te vin pi wo.',
  'Jan te kouri lakay li pou l avèti tout moun.', 'Moun yo te kòmanse mete bèt yo ak machandiz yo an sekirite.',
  'Apre tanpèt la, solèy la leve ankò sou yon vilaj ki chanje.', 'Moun yo te pran men youn lòt pou yo rebati sa ki kraze.',
  'Se konsa Jan te aprann ke lamitye pi fò pase nenpòt van.', 'Nan tan lontan, bèt yo te konn pale tankou nou.',
  'Yon vye granmoun te konn rakonte istwa bò dife lannwit.', 'Timoun yo te chita nan yon sèk, zòrèy yo louvri byen laj.',
  'Li te mache pandan plizyè èdtan sou yon chemen pòtre ak wòch.', 'Lè li rive nan tèt mòn lan, li te wè tout vale a anba pye l.',
  'Solèy la t ap kouche dousman dèyè lanmè a, ak yon bèl koulè òranj.', 'Yon ti zwazo te chita sou yon branch epi li te kòmanse chante.',
  'Madanm nan te louvri fenèt la pou l kite van fre a antre.', 'Li te pran yon gwo souf, epi li te kòmanse pale ak kouraj.',
  'Anpil ane pita, li te retounen nan vilaj kote li te grandi a.', 'Tout bagay te chanje, men sant tè a te rete menm jan an.',
  'Pwofesè a te louvri liv la epi li te kòmanse li yon bèl istwa.', 'Mache a te plen ak moun, fwi, legim ak anpil koulè.',
  'Yon ti fi ki te rele Mari te pase chak jou ap vann pen nan lari a.', 'Li pa t janm bliye lè manman l te di l travay di pa janm dechèl.',
  'Nan lannwit lan, zetwal yo te klere tankou ti lanp nan syèl la.', 'Rivyè a t ap koule dousman anba pon an, san fè bri.',
  'Gason an te pran chapo l, li di tout moun orevwa, epi li pati.', 'Pandan tout jounen an, yo te travay nan jaden an anba solèy cho a.',
  'Sa se istwa yon fanmi ki te kite tout bagay pou yo swiv yon rèv.', 'Yo te rive anvan solèy la leve, men tout moun te deja reveye.',
  'Chemen an te long, men yo pa t janm bay legen.', 'Lè granmoun nan fini pale, tout moun te rete an silans pou yon ti moman.',
  'Se konsa istwa a fini, e depi lè sa a, vilaj la viv nan lapè.', 'Yon vwazen te konn kite yon plat manje devan pòt nou chak dimanch.',
  'Li te gen yon bèl vwa, e tout moun te vle tande l chante.', 'Lè lapli a sispann, yon bèl lakansyèl te parèt anwo mòn yo.',
  'Mwen toujou sonje jou ki te premye fwa m wè lanmè a.', 'Chak vandredi swa, tout fanmi an te rasanble pou manje ansanm.',
  'Yon ti chen blan t ap swiv li toupatou kote li pase.', 'Yo te bati yon ti kay ak men yo, wòch sou wòch.',
  'Nan fen jounen an, li te chita sou galri a ap gade solèy la kouche.', 'Li te santi yon gwo lajwa lè li jwenn lèt la nan bwat lapòs la.',
];
const lye = ['bò lanmè', 'nan mòn yo', 'nan yon ti vilaj', 'sou yon bèl pwopriyete', 'toupre yon rivyè', 'nan kapital la'];
const moun = ['yon ti gason ki rele Pyè', 'yon ti fi ki rele Mari', 'yon vye granmoun ki rele Dodo', 'yon pwofesè ki rele Lukas', 'yon fanm ki rele Rozlin', 'de zanmi ki rele Jozèf ak Dyeni'];
const aksyon = ['te viv', 'te travay di', 'te renmen chante', 'te pase tan l ap li', 'te reve yon lavi pi bon', 'te toujou ede lòt moun'];
const tNara = product(moun, aksyon, lye).map(([m, a, l]) => `Nan tan lontan, te gen ${m}, ki ${a} ${l}.`);

// ======================= asanble =======================
const categories = {
  'Vi chak jou': [...kotidyenHand, ...pick(300, tFuture), ...pick(170, tPasse), ...tProg, ...tKote],
  'Kesyon': [...kesyonHand, ...tPrix, ...pick(24, tVle), ...tKilè, ...tPare, ...pick(50, tKiMoun)],
  'Eksklamasyon': [...eksklamHand, ...tAla, ...tMesi],
  'Nonb an lèt': [...tNonbHand, ...pick(200, tNonb1), ...tPri, ...tDat, ...tAn, ...tLe],
  'Kretyen': [...kretyenHand, ...tLwanj, ...pick(80, tPriye)],
  'Anons': [...anonsHand, ...tAnons1, ...pick(45, tAnons2)],
  'Narasyon': [...narasyonHand, ...pick(150, tNara)],
};

const wc = (s) => s.trim().split(/\s+/).length;
const seen = new Set();
const perCat = {};
for (const [cat, list] of Object.entries(categories)) {
  perCat[cat] = [];
  for (let s of list) {
    s = s.replace(/\s+/g, ' ').trim();
    s = cap(s);
    const w = wc(s);
    if (w < 5 || w > 20) continue;
    const key = s.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    perCat[cat].push(s);
  }
  perCat[cat] = shuffle(perCat[cat]);
}

// intercaler les catégories (pondérées) pour que chaque séance soit variée
const out = [];
const queues = Object.entries(perCat).map(([cat, l]) => ({ cat, l, i: 0, step: l.length }));
const total = queues.reduce((a, q) => a + q.l.length, 0);
let id = 1;
for (let n = 0; n < total; n++) {
  // choisir la file la moins avancée proportionnellement
  let best = null, bestP = 2;
  for (const q of queues) { if (q.i >= q.l.length) continue; const p = q.i / q.l.length; if (p < bestP) { bestP = p; best = q; } }
  out.push({ id: id++, cat: best.cat, text: best.l[best.i++] });
}

mkdirSync('src/data', { recursive: true });
writeFileSync('src/data/corpus.json', JSON.stringify(out));
console.log('Total:', out.length);
for (const [c, l] of Object.entries(perCat)) console.log(' ', c, l.length);
const words = out.reduce((a, s) => a + wc(s.text), 0);
console.log('Mots:', words, '≈ minutes de lecture (2,3 mots/s):', Math.round(words / 2.3 / 60));
