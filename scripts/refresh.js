// Rafraîchissement TOLÉRANT des données (local ET CI).
//
// Avant, un seul scraper en échec (source bloquée, 403, panne réseau) arrêtait
// TOUT le rafraîchissement — donc aucune donnée n'était publiée, même celles des
// sources qui fonctionnaient (cf. l'échec transitoire du 2026-08-12). Désormais :
// chaque scraper est lancé à tour de rôle ; s'il échoue, on le NOTE et on
// CONTINUE. Le scraper en échec garde simplement ses données de la veille (son
// data/*.json n'est pas réécrit) et le build assemble le site avec ce qui est
// disponible.
//
// Politique de sortie :
//   - Un scraper qui échoue N'ARRÊTE PAS la chaîne (données partielles = publiables).
//   - Le garde-fou anti-corruption OU un build qui échoue EST fatal : on ne publie
//     pas un site cassé (exit 1 → le workflow saute le commit).
//   - En CI, on écrit `builds_ok` et `failed` dans $GITHUB_OUTPUT : le workflow
//     committe les données fraîches si builds_ok, PUIS marque le run en échec si
//     « failed » n'est pas vide (alerte visuelle sans perdre les données).
//
// L'étape des résumés IA (bill-summaries) reste « best effort » : traitée comme
// un scraper tolérant, un échec (clé absente, API en panne) ne bloque rien.
//
// La clé API vient de api.env en local (chargé si le fichier existe) ou des
// variables d'environnement en CI (secret GitHub) — jamais codée en dur.

import { spawnSync, execFileSync } from 'node:child_process';
import { existsSync, readFileSync, appendFileSync } from 'node:fs';

// Lance un script node. Lève une erreur si le code de sortie n'est pas 0.
function runOrThrow(label, nodeArgs) {
  console.log(`\n=== ${label} ===`);
  const res = spawnSync(process.execPath, nodeArgs, { stdio: 'inherit' });
  if (res.status !== 0) throw new Error(`code ${res.status}`);
}


// 1) Scrapers (source -> data/*.json) — TOLÉRANT. L'ordre compte : les ministres et les projets de loi
// se rattachent à la liste des député·e·s.
// Sources lisibles par un robot au 23 déc. 2026 : Wikipédia seulement. Le site de l'Assemblée et ceux
// du gouvernement du Yukon répondent 403. Les projets de loi viennent d'une saisie à la main
// (data/saisie/projets-de-loi.csv) et les votes attendent une source.
const SCRAPERS = [
  ['Scrape : député·e·s (Wikipédia)', ['scrapers/deputes.js']],
  ['Scrape : Conseil exécutif (Wikipédia)', ['scrapers/ministers.js']],
  // Avant les résumés, qui ne travaillent que sur les projets saisis.
  ['Projets de loi (saisie à la main)', ['scrapers/bills.js']],
  // Résumés en langage clair : seulement les projets dont le texte officiel a été déposé dans
  // data/textes/ et qui n'ont pas de résumé. Doux : une panne de l'API ne bloque pas le reste.
  ['Résumés IA des projets qui n’en ont pas', ['scrapers/yt-resumes.js'], { soft: true }],
  // « En bref » (19 déc. 2026) : la phrase claire qui remplace le titre officiel sur la carte.
  // Après les résumés, puisqu’elle en est le récap, et en doux : une panne du modèle ne doit pas
  // empêcher la publication du reste. Un projet qui a déjà sa phrase n’est pas refait, alors un
  // passage quotidien ne coûte que les nouveaux projets.
  ['« En bref » des projets qui n’en ont pas', ['scrapers/yt-enbref.js'], { soft: true }],
  // Un second passage verse les résumés et les phrases du jour dans les projets.
  ['Projets de loi, avec leurs résumés', ['scrapers/bills.js']],
];

const failed = [];      // sources critiques → déclenchent l'alerte (run rouge)
const softFailed = [];  // sources « douces » (résumés IA) → juste un log, run vert
for (const [label, args, opts = {}] of SCRAPERS) {
  try {
    runOrThrow(label, args);
  } catch (e) {
    (opts.soft ? softFailed : failed).push(label);
    console.error(`⚠ « ${label} » a échoué (${e.message}) — on garde ses données précédentes et on continue.`);
  }
}

// 1.5) Garde-fou anti-corruption : refuse de publier si les données fraîches
// semblent catastrophiquement cassées (une source qui change de format et vide
// un champ pour tout le monde — déjà vu : régions des députés passées à 0).
// Seuils très bas : on n'attrape que les effondrements évidents. Un scraper qui
// a ÉCHOUÉ garde ses données de la veille → il passe ce garde-fou (normal).
function sanityCheck() {
  const arr = (path, key) => {
    try { return JSON.parse(readFileSync(path, 'utf-8'))[key] || []; }
    catch { return []; }
  };
  const deputes = arr('data/deputes.json', 'deputes');
  // Projets de loi : la saisie part de zéro et grandit. Elle ne doit pas fondre d'un coup : le plancher
  // est la moitié de la veille (git HEAD).
  const bills = arr('data/bills.json', 'bills');
  let plancherBills = 0;
  try {
    const veille = JSON.parse(execFileSync('git', ['show', 'HEAD:data/bills.json'], { encoding: 'utf-8', maxBuffer: 64 * 1024 * 1024 })).bills || [];
    plancherBills = Math.floor(veille.length / 2);
  } catch { /* pas de veille lisible : aucun plancher */ }
  const checks = [
    ['projets de loi', bills.length, plancherBills],
    // 21 sièges, dont un ou deux peuvent être vacants.
    ['député·e·s', deputes.length, 19],
    ['député·e·s avec parti', deputes.filter((d) => d.party).length, 19],
    ['ministres', arr('data/ministers.json', 'ministers').length, 7],
  ];
  const failures = checks.filter(([, n, min]) => n < min);
  if (failures.length) {
    console.error('\n✖ Garde-fou : données suspectes — AUCUNE injection, aucun commit.');
    for (const [label, n, min] of failures) console.error(`   - ${label} : ${n} (minimum attendu : ${min})`);
    throw new Error('garde-fou anti-corruption déclenché');
  }
  console.log('\n✓ Garde-fou OK : ' + checks.map(([l, n]) => `${l}=${n}`).join(', '));
}

// 2) Builds (data/*.json -> gabarit.html) — FATAL : on ne publie pas un site cassé.
let publishOk = true;
try {
  sanityCheck();
  const BUILDS = [
    ['Build : projets de loi -> gabarit.html', ['scrapers/build-frontend-data.js']],
    ['Build : députés -> gabarit.html', ['scrapers/build-deputes-data.js']],
    ['Build : courriels -> gabarit.html', ['scrapers/build-depute-emails-data.js']],
    ['Build : votes -> gabarit.html', ['scrapers/build-votes-data.js']],
    ['Build : ministres -> gabarit.html', ['scrapers/build-ministers-data.js']],
    // « Quoi de neuf » dérivé des projets de loi et des votes déjà scrapés —
    // APRÈS eux, donc, pour refléter les données du jour.
    ['Build : quoi de neuf -> gabarit.html', ['scrapers/build-news-data.js']],
    // Pages de section pré-rendues (SEO) : APRÈS toutes les injections ci-dessus.
    ['Build : toutes les pages, depuis gabarit.html', ['scripts/build-section-pages.js']],
  ];
  for (const [label, args] of BUILDS) runOrThrow(label, args);
} catch (e) {
  publishOk = false;
  console.error(`\n✖ Étape critique échouée (${e.message}) — rien ne sera publié.`);
}

console.log('\n──────── Résumé du rafraîchissement ────────');
console.log(`  scrapers critiques en échec : ${failed.length ? failed.join(' | ') : 'aucun'}`);
console.log(`  sources douces en échec     : ${softFailed.length ? softFailed.join(' | ') : 'aucune'} (garde les données de la veille, pas d'alerte)`);
console.log(`  garde-fou + build           : ${publishOk ? 'OK' : 'ÉCHEC'}`);

// Sorties pour GitHub Actions (ignorées en local, où $GITHUB_OUTPUT n'existe pas).
if (process.env.GITHUB_OUTPUT) {
  appendFileSync(process.env.GITHUB_OUTPUT, `builds_ok=${publishOk}\n`);
  appendFileSync(process.env.GITHUB_OUTPUT, `failed=${failed.join(' | ')}\n`);
}

// Fatal UNIQUEMENT si le garde-fou/build a cassé. Un scraper raté ne fait pas
// échouer ce process (sinon l'étape de commit serait sautée et on ne publierait
// pas les données fraîches des autres) : c'est le workflow qui transforme
// « failed » en échec de run APRÈS le commit, pour l'alerte.
process.exit(publishOk ? 0 : 1);
