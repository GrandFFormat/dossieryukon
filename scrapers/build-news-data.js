// Génère « Quoi de neuf » à partir des données déjà scrapées, et l'injecte dans
// index.html entre les marqueurs NEWS_DATA_START / NEWS_DATA_END.
//
// Avant, ce bloc était écrit À LA MAIN : il est resté figé au 12 juin 2026
// pendant trois mois, donnant l'impression d'un site à l'abandon alors qu'il ne
// s'était simplement rien passé (Assemblée ajournée puis dissoute).
//
// DossierYukon : la seule matière est data/evenements.json, écrit à la main, chaque entrée datée et
// sourcée. Le jour où l'Assemblée donnera un accès aux motions, elles s'ajouteront ici.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const HTML_PATH = 'gabarit.html';   // le MODÈLE, jamais servi : les pages en sont tirées
// Le XML vit sous api/ et NON à la racine : Vercel sert le système de fichiers
// avant les réécritures, donc un /feed.xml statique court-circuiterait la
// fonction api/feed.js qui compte les lectures. api/ n'est pas servi tel quel.
const FEED_PATH = 'api/feed-data.xml';
const SITE = 'https://dossieryukon.ca';
const START_MARKER = '/* NEWS_DATA_START';
const END_MARKER = '/* NEWS_DATA_END */';
const MAX_ITEMS = 80; // le front paginera par fenêtres de 7 jours

const MOIS_FR = ['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
const MOIS_EN = ['January','February','March','April','May','June','July','August','September','October','November','December'];

function labels(iso) {
  const [a, m, j] = iso.split('-').map(Number);
  return { fr: `${j} ${MOIS_FR[m - 1]} ${a}`, en: `${MOIS_EN[m - 1]} ${j}, ${a}` };
}

function court(s, max = 105) {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max - 1).trimEnd() + '…' : t;
}

function lire(path, cle) {
  try { return JSON.parse(readFileSync(path, 'utf-8'))[cle] || []; }
  catch { return []; }
}

function main() {
  const items = [];
  // Les grands événements de l'Assemblée (dissolution, élection, conseil des ministres…), écrits
  //    à la main dans data/evenements.json, chacun daté et sourcé (23 oct. 2026).
  try {
    for (const e of JSON.parse(readFileSync('data/evenements.json', 'utf-8')).evenements ?? []) {
      items.push({ date: e.date, text: e.text, textEn: e.textEn, link: e.link || `${SITE}/`, guid: `evenement-${e.date}-${e.text.length}` });
    }
  } catch {}

  // Aucun événement : le fil est vide, pas une erreur. La page le dit.

  items.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const retenus = items.slice(0, MAX_ITEMS).map((it) => {
    const l = labels(it.date);
    return { date: it.date, label: l.fr, labelEn: l.en, text: it.text, textEn: it.textEn, link: it.link, guid: it.guid };
  });

  const html = readFileSync(HTML_PATH, 'utf-8');
  const startIdx = html.indexOf(START_MARKER);
  const endIdx = html.indexOf(END_MARKER);
  if (startIdx === -1 || endIdx === -1) {
    throw new Error(`Marqueurs NEWS_DATA_START/END introuvables dans ${HTML_PATH}`);
  }

  // Martin (3 déc. 2026) : la page ne montre que les 14 derniers jours (2 semaines). Le flux RSS garde tout l'historique.
  const depuis = new Date(Date.now() - 14 * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Whitehorse' });
  const semaine = retenus.filter((it) => it.date >= depuis);

  const block =
    `${START_MARKER} — généré par scrapers/build-news-data.js à partir de\n` +
    `   data/evenements.json. Ne pas éditer à la main : relancer le build.\n` +
    `   Généré le ${new Date().toISOString()} */\n` +
    `const newsItems = ${JSON.stringify(semaine, null, 2)};\n`;

  writeFileSync(HTML_PATH, html.slice(0, startIdx) + block + html.slice(endIdx));
  console.log(semaine.length ? `${semaine.length} événement(s) des 14 derniers jours (sur ${retenus.length}) injecté(s) dans « Quoi de neuf ».` : 'Aucun événement récent : « Quoi de neuf » est vide.');

  // Flux RSS : les MÊMES événements, une seule source de vérité. Généré ici et
  // non dans un script à part, pour qu'il ne puisse jamais diverger du bloc
  // affiché. Le guid est stable (type + numéro + date) : un agrégateur ne
  // republiera pas un événement déjà vu quand le fichier est régénéré.
  writeFileSync(FEED_PATH, rss(retenus));
  console.log(`✓ ${FEED_PATH} : ${retenus.length} item(s).`);
}

// Le strict nécessaire de RSS 2.0, sans dépendance. Dates au format RFC 822
// exigé par le standard, à midi à Whitehorse pour ne pas glisser d'un jour
// en UTC. Tout texte passe par xml() : un « & » dans un titre de loi (fréquent)
// suffirait sinon à rendre le flux illisible.
function xml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function rfc822(iso) {
  return new Date(`${iso}T12:00:00-07:00`).toUTCString();
}
function rss(items) {
  const entries = items.map((it) => `    <item>
      <title>${xml(it.text)}</title>
      <link>${xml(it.link || SITE)}</link>
      <guid isPermaLink="false">${xml(it.guid || `${it.date}-${it.text}`)}</guid>
      <pubDate>${rfc822(it.date)}</pubDate>
      <description>${xml(it.text)}</description>
    </item>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>DossierYukon — Quoi de neuf</title>
    <link>${SITE}/</link>
    <atom:link href="${SITE}/${FEED_PATH}" rel="self" type="application/rss+xml"/>
    <description>Ce qui change à l'Assemblée législative du Yukon. Site citoyen indépendant, non officiel.</description>
    <language>fr-CA</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${entries}
  </channel>
</rss>
`;
}

main();
