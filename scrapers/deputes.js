// Scraper — les 21 député·e·s de l'Assemblée législative du Yukon, au format de DossierQuébec
// (name, riding, region, party, partyFull, assnatId).
//
// Source : Wikipédia en anglais, « 36th Legislature of Yukon », tableau « List of members »
// (CC BY-SA 4.0). Ce n'est PAS une source officielle : l'Assemblée bloque les robots (yt-commun.js).
// Les pages du site le disent.
//
// Ne pas prendre la page française « Assemblée législative du Yukon » : le 23 déc. 2026, elle
// inversait Porter Creek Nord et Porter Creek Sud. La page de l'élection de 2025 et celle de la
// circonscription donnent raison à la page anglaise.
//
// Dans le tableau : le gras marque un·e chef·fe de parti, l'italique un·e membre du Conseil exécutif.
//
// L'identifiant (assnatId) : Wikipédia n'en donne pas. Chaque personne garde celui qu'elle a déjà
// dans data/deputes.json ; une nouvelle personne prend le suivant. Il ne se réutilise jamais.
//
// Vérifications, sinon rien n'est écrit (les données d'avant restent) :
//   - 21 sièges, sans dépasser, et 19 au moins (deux sièges vacants à la fois, c'est le maximum toléré) ;
//   - chaque parti est connu, aucun nom ni circonscription en double ;
//   - la présidence, lue dans l'encadré de la page, se retrouve dans la liste.
//
// Écrit aussi data/mandats.json (colonne « No. of terms ») et data/wikipedia.json (l'article de chacun).

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { lirePage, texte, nomOfficiel, plierNom, PARTIS, HOTE } from './yt-commun.js';

export const LEGISLATURE = 36;
const PAGE = '/wiki/36th_Legislature_of_Yukon';
const PRESIDENCE = '/wiki/Yukon_Legislative_Assembly';
const OUT_PATH = 'data/deputes.json';
const SIEGES = 21;

async function main() {
  const $ = await lirePage(PAGE);
  const $p = await lirePage(PRESIDENCE);
  const erreurs = [];

  const table = $('table.wikitable').filter((_, t) => /Name.*Party.*Riding/.test(texte($(t).find('tr').first().html()))).first();
  const lignes = table.find('tr').map((_, tr) => {
    const c = $(tr).children('td');
    if (c.length < 6) return null;
    const lien = c.eq(1).find('a').first();
    const href = lien.attr('href') || '';
    return {
      name: texte(lien.html() || c.eq(1).html()),
      chef: c.eq(1).find('b').length > 0,
      conseil: c.eq(1).find('i').length > 0,
      parti: texte(c.eq(2).html()),
      riding: texte(c.eq(3).html()),
      mandats: Number((texte(c.eq(5).html()).match(/^(\d+)/) || [])[1]) || null,
      wiki: /\/wiki\/[^:?]+$/.test(href) && !/redlink/.test(href) ? new URL(href, HOTE + '/wiki/').href : null,
    };
  }).get().filter(Boolean);

  if (lignes.length > SIEGES || lignes.length < SIEGES - 2) erreurs.push(`${lignes.length} lignes lues, ${SIEGES} sièges attendus`);
  for (const cle of ['name', 'riding']) {
    if (lignes.some((l) => !l[cle])) erreurs.push(`une ligne sans « ${cle} »`);
    if (new Set(lignes.map((l) => l[cle])).size !== lignes.length) erreurs.push(`« ${cle} » en double`);
  }
  const inconnus = [...new Set(lignes.map((l) => l.parti).filter((p) => !PARTIS[p]))];
  if (inconnus.length) erreurs.push(`parti inconnu : ${inconnus.join(', ')} (à ajouter dans yt-commun.js)`);

  // La présidence : la rangée « Speaker » de l'encadré de la page de l'Assemblée.
  const rang = $p('table.infobox tr').filter((_, tr) => /^\s*Speaker\s*$/.test($p(tr).find('th').first().text())).first();
  const nomPresidence = texte(rang.find('td a').first().html());
  const presidence = lignes.find((l) => plierNom(l.name) === plierNom(nomPresidence));
  if (!presidence) erreurs.push(`présidence introuvable dans la liste (« ${nomPresidence || 'aucun nom lu'} »)`);

  if (erreurs.length) {
    console.error('deputes.js : rien n\'est écrit —');
    for (const e of erreurs) console.error(`  ✗ ${e}`);
    process.exitCode = 1;
    return;
  }

  const avant = existsSync(OUT_PATH) ? JSON.parse(readFileSync(OUT_PATH, 'utf-8')) : {};
  const ids = avant.identifiants || {};
  let prochain = Math.max(0, ...Object.values(ids)) + 1;
  const deputes = lignes
    .map((l) => ({ ...l, officiel: nomOfficiel(l.name) }))
    .sort((a, b) => a.officiel.localeCompare(b.officiel, 'fr'))
    .map((l) => {
      const p = PARTIS[l.parti];
      const cle = plierNom(l.name);
      ids[cle] ??= prochain++;
      return {
        name: l.name,
        officiel: l.officiel,
        riding: l.riding,
        region: null,
        party: p.code,
        partyFull: p.fr,
        partyFullEn: p.en,
        assnatId: ids[cle],
        ...(l === presidence || l.name === presidence.name ? { role: 'speaker' } : {}),
        chef: l.chef,
        conseil: l.conseil,
        fiche: l.wiki,
      };
    });

  const lu = new Date().toISOString();
  const source = HOTE + PAGE;
  writeFileSync(OUT_PATH, JSON.stringify({
    source, licence: 'CC BY-SA 4.0', officielle: false, scrapedAt: lu,
    legislature: LEGISLATURE, sieges: SIEGES, count: deputes.length, deputes, identifiants: ids,
  }, null, 2) + '\n');
  const parNom = new Map(lignes.map((l) => [l.name, l]));
  const table2 = (f) => Object.fromEntries(deputes.map((d) => [d.assnatId, f(parNom.get(d.name))]).filter(([, v]) => v));
  writeFileSync('data/mandats.json', JSON.stringify({ source, lu, mandats: table2((l) => l.mandats) }, null, 1) + '\n');
  writeFileSync('data/wikipedia.json', JSON.stringify({ source, lu, liens: table2((l) => l.wiki) }, null, 1) + '\n');

  const compte = {};
  for (const d of deputes) compte[d.party] = (compte[d.party] || 0) + 1;
  console.log(`${deputes.length} député·e·s écrit·e·s dans ${OUT_PATH} — ${Object.entries(compte).map(([p, n]) => `${n} ${p}`).join(', ')}`);
  console.log(`  présidence : ${presidence.name} (${presidence.riding})`);
}

main().catch((err) => {
  console.error('Échec du scraper deputes.js :', err.message);
  process.exitCode = 1;
});
