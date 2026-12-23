// /llms.txt — le site expliqué aux assistants (ChatGPT, Claude, Perplexity…), au format proposé par
// llmstxt.org : un titre, un résumé, puis des listes de liens. Martin, 6 oct. 2026 : « il nous
// faut des llms.txt sur tous les dossiers ».
//
// Ce n'est pas une norme et rien ne garantit qu'un assistant le lise. Son intérêt : quand il est
// lu, le site est décrit avec NOS mots (non officiel, sources nommées, rien d'inventé, le texte
// officiel fait foi) plutôt que deviné. Le contenu reprend la page /regles ; si une règle change
// là-bas, elle change ici.
//
// Fabriqué à chaque build (scripts/build-section-pages.js, à la fin), pour que les nombres suivent
// les données. Aucune date dedans : le fichier ne change que si le site change.
//
// Yukon : pas de volet de ville ni de promesses. Abonnement éteint pour l'instant (Martin,
// 7 nov. 2026).

import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const SITE = 'https://dossieryukon.ca';
const lire = (chemin, defaut) => (existsSync(chemin) ? JSON.parse(readFileSync(chemin, 'utf8')) : defaut);

export function construireLlms() {
  const bills = lire('data/bills.json', { bills: [] }).bills;
  const votes = lire('data/votes.json', { votes: [] }).votes;
  const ministres = lire('data/ministers.json', { ministers: [] }).ministers;
  const deputes = lire('data/deputes.json', { deputes: [] }).deputes;
  const legislature = 36;
  const exemple = bills.find((b) => b.legislature && b.introSession);
  const adresseExemple = exemple ? `${SITE}/projets-de-loi/${exemple.num}-${exemple.legislature}-${exemple.introSession}` : null;

  const lignes = [
    '# DossierYukon',
    '',
    `> Site citoyen indépendant et NON OFFICIEL qui rend lisibles, en langage clair, l'Assemblée législative du Yukon (${bills.length ? 'projets de loi et leurs étapes, ' : ''}${votes.length ? 'votes nominatifs, ' : ''}Conseil exécutif, député·e·s et vocabulaire parlementaire). Tout le contenu est gratuit. Site en français, avec une version anglaise sous https://dossieryukon.ca/en/ (même chemin, précédé de /en).`,
    '',
    'À savoir avant de citer ce site :',
    '',
    "- Le site n'est pas une source officielle. Les noms, les partis, les circonscriptions et les fonctions viennent de Wikipédia (en anglais, CC BY-SA 4.0), une source non officielle : vérifiez-les sur yukonassembly.ca avant de les citer. Les titres français des ministres sont traduits par DossierYukon.",
    "- Aucune donnée n'est inventée : une information manquante reste vide, ou le site dit qu'elle manque.",
    "- Rien n'est tiré directement des médias.",
    ...(bills.length && votes.length ? [] : ["- Projets de loi, votes et courriels des député·e·s : le site de l'Assemblée refuse la lecture automatique et ce site ne contourne pas ce refus. Leur absence ici ne veut pas dire qu'il n'y en a pas."]),
    `- Les règles complètes : ${SITE}/regles`,
    '',
    "## Assemblée législative du Yukon",
    '',
    ...(bills.length ? [`- [Projets de loi](${SITE}/projets-de-loi): les ${bills.length} projets de loi de la ${legislature}e législature, avec leur étape réelle, la date de chaque lecture et le lien vers le texte officiel.`] : []),
    ...(votes.length ? [`- [Votes nominatifs](${SITE}/votes): ${votes.length} votes par appel nominal, député·e par député·e, sans interprétation.`] : []),
    `- [Ministres et député·e·s](${SITE}/ministres): les ${ministres.length} membres du Conseil exécutif, les ${deputes.length} député·e·s, leur parti et leur circonscription.`,
    `- [Lexique](${SITE}/lexique): le vocabulaire de l'Assemblée législative expliqué simplement.`,
    `- [Les règles du site](${SITE}/regles): d'où viennent les données et ce que le site s'interdit.`,
    `- [Mises à jour du site](${SITE}/sources): ce qui a changé sur le site, du plus récent au plus ancien, et qui est derrière.`,
    '',
    ...(exemple ? ['## Une page par projet de loi', '', "Chaque projet de loi a sa propre adresse : `/projets-de-loi/NUMÉRO-LÉGISLATURE-SESSION`. Le numéro seul ne suffit pas : peut revenir d'une session à l'autre.", ''] : ['## Plan', '']),
    ...(adresseExemple ? [`- [Exemple : projet de loi n° ${exemple.num}](${adresseExemple}): ${exemple.title}`] : []),
    `- [Plan du site](${SITE}/sitemap.xml): la liste de toutes les pages.`,
    '',
    '## Optional',
    '',
    '- [Code source](https://github.com/GrandFFormat/dossieryukon): le dépôt public du site.',
    '- [DossierQuébec](https://dossierquebec.ca): le site sœur, pour l\'Assemblée nationale du Québec.',
    '',
    '## In English',
    '',
    "DossierYukon is an independent, UNOFFICIAL citizen website that explains Yukon's Legislative Assembly (Executive Council, MLAs and parliamentary vocabulary) in plain language. Names, parties, ridings and roles come from Wikipedia (CC BY-SA 4.0), an unofficial source: check them against yukonassembly.ca before citing. Where bills, votes or email addresses are missing, it is because the Assembly's website refuses automated reading, not because there are none. Nothing is invented and nothing is taken directly from news media. All content is free. The English version lives under https://dossieryukon.ca/en/ (same path, prefixed with /en).",
    '',
  ];
  const contenu = lignes.join('\n');
  if (!existsSync('llms.txt') || readFileSync('llms.txt', 'utf8') !== contenu) writeFileSync('llms.txt', contenu, 'utf8');
  console.log(`✓ llms.txt : ${lignes.filter((l) => l.startsWith('- [')).length} liens, ${Buffer.byteLength(contenu)} octets.`);
}
