// Scraper — le Conseil exécutif (le cabinet) du Yukon, au format de DossierQuébec
// ({ name, role, roleEn, party }).
//
// Source : Wikipédia en anglais, « Executive Council of Yukon » (CC BY-SA 4.0), pas une source
// officielle : yukon.ca et yukonassembly.ca bloquent les robots (yt-commun.js).
//
// LE FRANÇAIS. La source est en anglais seulement. Les titres français viennent de la table
// PORTEFEUILLES ci-dessous, traduite par DossierYukon : ce ne sont pas les titres officiels, et le
// site le dit. Un portefeuille absent de la table arrête le scraper : on n'affiche pas d'anglais
// en douce sur la page française, et on n'invente pas de traduction à la volée.
//
// Vérifications, sinon rien n'est écrit :
//   - la première ou le premier ministre figure à la liste ;
//   - chaque membre se retrouve parmi les député·e·s ;
//   - ce sont exactement les personnes que la liste des député·e·s marque comme membres du Conseil.

import { readFileSync, writeFileSync } from 'node:fs';
import { lirePage, texte, plierNom, HOTE } from './yt-commun.js';

const PAGE = '/wiki/Executive_Council_of_Yukon';
const OUT_PATH = 'data/ministers.json';

const PORTEFEUILLES = {
  'Premier of Yukon': 'Premier ministre du Yukon',
  'Minister of the Executive Council Office': 'Ministre du Bureau du Conseil exécutif',
  'Minister of Finance': 'Ministre des Finances',
  'Minister of Community Services': 'Ministre des Services aux collectivités',
  'Minister responsible for the Yukon Lottery Commission': 'Ministre responsable de la Commission des loteries du Yukon',
  'Minister of Highways and Public Works': 'Ministre de la Voirie et des Travaux publics',
  'Minister of Health and Social Services': 'Ministre de la Santé et des Affaires sociales',
  'Minister of Economic Development': 'Ministre du Développement économique',
  'Minister of Tourism and Culture': 'Ministre du Tourisme et de la Culture',
  'Minister of the Public Service Commission': 'Ministre responsable de la Commission de la fonction publique',
  'Minister responsible for the Yukon Liquor Corporation': 'Ministre responsable de la Société des alcools du Yukon',
  'Minister of Environment': 'Ministre de l’Environnement',
  'Minister of Education': 'Ministre de l’Éducation',
  'Minister responsible for the Yukon Housing Corporation': 'Ministre responsable de la Société d’habitation du Yukon',
  'Minister of Energy, Mines and Resources': 'Ministre de l’Énergie, des Mines et des Ressources',
  'Minister responsible for the Yukon Development Corporation': 'Ministre responsable de la Société de développement du Yukon',
  'Minister responsible for the Yukon Energy Corporation': 'Ministre responsable de la Société d’énergie du Yukon',
  'Minister of Justice': 'Ministre de la Justice',
  'Minister responsible for the French Language Services Directorate': 'Ministre responsable de la Direction des services en français',
  'Minister responsible for the Women and Gender Equity Directorate': 'Ministre responsable de la Direction de la condition féminine et de l’équité des genres',
  "Minister responsible for the Worker's Safety and Compensation Board": 'Ministre responsable de la Commission de la sécurité et de l’indemnisation au travail',
};

async function main() {
  const { deputes } = JSON.parse(readFileSync('data/deputes.json', 'utf-8'));
  const parNom = new Map(deputes.map((d) => [plierNom(d.name), d]));
  const $ = await lirePage(PAGE);
  const table = $('table.wikitable').first();   // le Conseil en poste ; les anciens suivent

  const erreurs = [];
  const membres = [];
  let commissaire = null;
  table.find('tr').each((_, tr) => {
    const c = $(tr).children('td');
    if (c.length === 2) { commissaire = texte(c.eq(0).find('a').first().html()) || null; return; }
    if (c.length !== 3) return;
    const postes = texte(c.eq(0).html()).split(/\s*&\s+(?=Minister\b)/).map((x) => x.trim()).filter(Boolean);
    membres.push({ name: texte(c.eq(1).find('a').first().html() || c.eq(1).html()), postes, periode: texte(c.eq(2).html()) });
  });

  if (!membres.length) erreurs.push('aucun membre lu');
  for (const m of membres) {
    if (!m.postes.length) erreurs.push(`${m.name} : aucun portefeuille lu`);
    if (!parNom.has(plierNom(m.name))) erreurs.push(`${m.name} : introuvable parmi les député·e·s`);
    if (!/[—–-]$/.test(m.periode)) erreurs.push(`${m.name} : période fermée (« ${m.periode} »), ce n'est plus le Conseil en poste`);
    for (const p of m.postes) if (!PORTEFEUILLES[p]) erreurs.push(`portefeuille sans traduction : « ${p} » (à ajouter dans PORTEFEUILLES)`);
  }
  if (!membres.some((m) => m.postes.some((p) => /^Premier\b/i.test(p)))) erreurs.push('la première ou le premier ministre manque à la liste');
  const lus = new Set(membres.map((m) => plierNom(m.name)));
  const marques = new Set(deputes.filter((d) => d.conseil).map((d) => plierNom(d.name)));
  const ecart = [...lus].filter((n) => !marques.has(n)).concat([...marques].filter((n) => !lus.has(n)));
  if (ecart.length) erreurs.push(`les deux pages ne nomment pas le même Conseil : ${ecart.join(', ')}`);
  if (!commissaire) erreurs.push('nom du ou de la commissaire introuvable');

  if (erreurs.length) {
    console.error('ministers.js : rien n\'est écrit —');
    for (const e of erreurs) console.error(`  ✗ ${e}`);
    process.exitCode = 1;
    return;
  }

  const ministers = membres.map((m) => {
    const d = parNom.get(plierNom(m.name));
    return { name: d.name, role: m.postes.map((p) => PORTEFEUILLES[p]).join(' · '), roleEn: m.postes.join(' · ').replace("Worker's Safety", "Workers’ Safety"), party: d.party, assnatId: d.assnatId };
  });
  writeFileSync(OUT_PATH, JSON.stringify({
    source: HOTE + PAGE, licence: 'CC BY-SA 4.0', officielle: false,
    traduction: 'Titres français traduits par DossierYukon : la source est en anglais seulement.',
    scrapedAt: new Date().toISOString(), commissaire, count: ministers.length, ministers,
  }, null, 2) + '\n');
  console.log(`${ministers.length} membres du Conseil exécutif écrits dans ${OUT_PATH} — 1er : ${ministers[0].name} (${ministers[0].roleEn}) ; commissaire : ${commissaire}`);
}

main().catch((err) => {
  console.error('Échec du scraper ministers.js :', err.message);
  process.exitCode = 1;
});
