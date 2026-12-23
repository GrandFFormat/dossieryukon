// Ce que les scrapers du Yukon partagent.
//
// Règle n° 1 : jamais de donnée inventée, jamais de protection contournée. Le robot se présente
// pour ce qu'il est (USER_AGENT). Un 403, un 404 ou un défi anti-robot est une réponse : lire()
// lève une erreur, le scraper s'arrête sans écrire et les données de la veille restent.
//
// LA SOURCE. Constaté le 23 déc. 2026 : yukonassembly.ca, yukon.ca, laws.yukon.ca, open.yukon.ca et
// electionsyukon.ca répondent 403 à un robot, même pour leur robots.txt. On ne les lit donc PAS.
// Les député·e·s et le Conseil exécutif viennent de Wikipédia en anglais (CC BY-SA 4.0), et le site
// le dit partout. Le jour où l'Assemblée donne un accès, seuls deputes.js, ministers.js et bills.js
// changent.
//
// Le robots.txt de Wikipédia est lu avant la première page, et toute adresse qu'il interdit est
// refusée dans le code. Les lectures passent en file, cinq secondes au moins entre deux. Une seule
// reprise, et seulement pour une panne réseau passagère.

import { load } from 'cheerio';

export const USER_AGENT =
  'DossierYukon/0.1 (projet citoyen independant, usage non commercial; +https://dossieryukon.ca)';
export const HOTE = 'https://en.wikipedia.org';
const DELAI_MS = 5_000;

const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));
let derniere = 0;
let file = Promise.resolve();

// --- Le garde-fou robots.txt ----------------------------------------------------------------
const robots = new Map();   // origine → { interdits: [préfixes], delai }
async function reglesDe(origine) {
  if (robots.has(origine)) return robots.get(origine);
  const res = await fetch(`${origine}/robots.txt`, { headers: { 'User-Agent': USER_AGENT } });
  const regles = { interdits: [], delai: DELAI_MS };
  if (res.ok) {
    let pourNous = false;
    for (const brut of (await res.text()).split(/\r?\n/)) {
      const ligne = brut.replace(/#.*/, '').trim();
      const [cle, ...reste] = ligne.split(':');
      const val = reste.join(':').trim();
      if (/^user-agent$/i.test(cle)) pourNous = val === '*' || /dossier/i.test(val);
      else if (pourNous && /^disallow$/i.test(cle) && val) regles.interdits.push(val);
      else if (pourNous && /^crawl-delay$/i.test(cle) && Number(val)) regles.delai = Math.max(DELAI_MS, Number(val) * 1000);
    }
  }
  robots.set(origine, regles);
  return regles;
}

function interdit(regles, chemin) {
  return regles.interdits.some((motif) => {
    const re = new RegExp('^' + motif.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'));
    return re.test(chemin);
  });
}

/**
 * Lit une adresse de Wikipédia, en file, au rythme demandé.
 * @param {string} chemin  chemin absolu sur en.wikipedia.org, ou adresse complète
 * @param {{ binaire?: boolean }} options
 */
export function lire(chemin, options = {}) {
  const url = new URL(chemin.startsWith('http') ? chemin : HOTE + chemin);
  const tache = file.then(async () => {
    const regles = await reglesDe(url.origin);
    if (interdit(regles, url.pathname + url.search)) {
      throw new Error(`${url} : interdit par le robots.txt de ${url.host} — on ne le lit pas`);
    }
    const attente = regles.delai - (Date.now() - derniere);
    if (attente > 0) await dormir(attente);
    let res;
    for (let essai = 1; ; essai++) {
      derniere = Date.now();
      try {
        res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, redirect: 'follow' });
        break;
      } catch (e) {
        if (essai > 1) throw new Error(`${url} : ${e.message}`);
        await dormir(regles.delai);
      }
    }
    const octets = Buffer.from(await res.arrayBuffer());
    const debut = octets.subarray(0, 4000).toString('latin1');
    const defi = Boolean(res.headers.get('cf-mitigated')) || /Just a moment\.\.\.|cf-chl|challenge-platform|Attention Required/i.test(debut);
    if (!res.ok || defi) {
      throw new Error(`${url} : HTTP ${res.status}${defi ? ' (défi anti-robot — on ne le contourne pas)' : ''}`);
    }
    if (options.binaire) return octets;
    return octets.toString('utf8');
  });
  file = tache.catch(() => {});
  return tache;
}

export const lirePage = async (chemin) => load(await lire(chemin));

/** Texte lisible d'un bout de HTML : une seule espace, entités résolues. */
export function texte(html) {
  return String(html ?? '')
    .replace(/<sup>([\s\S]*?)<\/sup>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'")
    .replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d))
    .replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/\s+/g, ' ')
    .trim();
}

/** Même logique que norm() côté page : sans accents, casse ni tirets. */
export function plierNom(nom) {
  return (nom || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[-–—'’.]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** « Kate White » → « White, Kate » : l'ordre alphabétique et le parrain d'un projet de loi. */
export function nomOfficiel(nom) {
  const m = String(nom ?? '').trim().split(/\s+/);
  return m.length < 2 ? m[0] : `${m.at(-1)}, ${m.slice(0, -1).join(' ')}`;
}

/**
 * Les partis, tels que la liste de Wikipédia les nomme (« Yukon » pour le Yukon Party), et le code
 * court que la page utilise (couleurs, filtres). Un parti absent de cette table arrête deputes.js :
 * on n'étiquette personne au hasard.
 */
const YP = { code: 'YP', fr: 'Parti du Yukon', en: 'Yukon Party' };
const NPD = { code: 'NPD', fr: 'Nouveau Parti démocratique du Yukon', en: 'Yukon New Democratic Party' };
export const PARTIS = {
  'Yukon': YP,
  'Yukon Party': YP,
  'New Democratic': NPD,
  'New Democratic Party': NPD,
  'Liberal': { code: 'LIB', fr: 'Parti libéral du Yukon', en: 'Yukon Liberal Party' },
  'Independent': { code: 'IND', fr: 'Indépendant·e', en: 'Independent' },
};
