// Les projets de loi de l'Assemblée législative du Yukon, depuis une SAISIE À LA MAIN.
//
// POURQUOI PAS UN ROBOT. yukonassembly.ca et laws.yukon.ca répondent 403 à un robot, même pour leur
// robots.txt (constaté le 23 déc. 2026). Un 403 est une réponse : on ne la contourne pas. Et on
// n'écrit pas d'analyseur pour des pages qu'on n'a jamais pu lire. Quand l'Assemblée donnera un accès
// (robot permis, fichier ou liste), ce fichier lira cette source ; le format de sortie, lui, est
// déjà celui que tout le site attend.
//
// COMMENT SAISIR. data/saisie/projets-de-loi.csv, une ligne par projet, lue par une personne sur le
// site de l'Assemblée. Colonnes :
//   num, session                      le numéro du projet et la session où il a été déposé (1, 2…)
//   type                              gouvernement | privé | (vide)
//   titre_en, titre_fr                les titres officiels ; titre_fr vide s'il n'est pas publié
//   parrain                           « Prénom Nom », comme dans data/deputes.json
//   premiere … sanction               la date de chaque étape franchie, AAAA-MM-JJ, sinon vide
//   issue, date_issue                 defait | retire | mort, seulement si le projet s'est arrêté
//   adresse_officielle                la page ou le PDF du projet
//   lu_le                             le jour où la ligne a été vérifiée, AAAA-MM-JJ
//
// Une ligne incomplète ou incohérente arrête tout : rien n'est écrit.
//
// Usage : node scrapers/bills.js

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { parse } from 'csv-parse/sync';
import { nomOfficiel, plierNom } from './yt-commun.js';

const IN_PATH = 'data/saisie/projets-de-loi.csv';
const OUT_PATH = 'data/bills.json';
const LEGISLATURE = 36;
const ETAPES = [['premiere', 1], ['deuxieme', 2], ['comite', 3], ['troisieme', 5], ['sanction', 5]];
const TYPES = { gouvernement: ['Projet de loi du gouvernement', 'Government Bill'], 'privé': ['Projet de loi d’un·e député·e', 'Private Member’s Bill'], '': [null, null] };
const ISSUES = { defait: ['Rejeté', 'Defeated'], retire: ['Retiré', 'Withdrawn'], mort: ['Mort au Feuilleton', 'Died on the Order Paper'] };
const estDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);

function statutEtNote(l, dates) {
  if (dates.sanction) return ['sanctionne', `Sanctionné le ${dates.sanction}`, `Received assent on ${dates.sanction}`];
  if (l.issue) { const [fr, en] = ISSUES[l.issue]; return ['laisse_de_cote', `${fr} le ${l.date_issue}`, `${en} on ${l.date_issue}`]; }
  if (dates.troisieme) return ['encours', `Adopté en troisième lecture le ${dates.troisieme}, en attente de la sanction`, `Passed third reading on ${dates.troisieme}, awaiting assent`];
  if (dates.comite) return ['encours', `Étude en comité terminée le ${dates.comite}`, `Committee stage completed on ${dates.comite}`];
  if (dates.deuxieme) return ['encours', `Adopté en deuxième lecture le ${dates.deuxieme}`, `Passed second reading on ${dates.deuxieme}`];
  return ['encours', `Déposé le ${dates.premiere}`, `Introduced on ${dates.premiere}`];
}

function main() {
  const lignes = parse(readFileSync(IN_PATH, 'utf-8'), { columns: true, skip_empty_lines: true, trim: true, bom: true });
  const { deputes } = JSON.parse(readFileSync('data/deputes.json', 'utf-8'));
  const parNom = new Map(deputes.map((d) => [plierNom(d.name), d]));
  const resumes = existsSync('data/resumes.json') ? (JSON.parse(readFileSync('data/resumes.json', 'utf-8')).resumes || {}) : {};
  const puces = (r) => (r?.puces?.length ? r.puces.map((p) => `- ${p}`).join('\n') : null);

  const erreurs = [];
  const vus = new Set();
  const bills = lignes.map((l, i) => {
    const ou = `ligne ${i + 2} (projet ${l.num || '?'})`;
    const num = Number(l.num), ses = Number(l.session);
    if (!Number.isInteger(num) || num < 1 || num > 999) erreurs.push(`${ou} : numéro invalide`);
    if (!Number.isInteger(ses) || ses < 1 || ses > 9) erreurs.push(`${ou} : session invalide`);
    if (vus.has(`${ses}-${num}`)) erreurs.push(`${ou} : en double`);
    vus.add(`${ses}-${num}`);
    if (!l.titre_en) erreurs.push(`${ou} : titre anglais manquant`);
    if (!/^https:\/\/([a-z]+\.)?(yukonassembly|yukon)\.ca\//.test(l.adresse_officielle)) erreurs.push(`${ou} : adresse_officielle doit mener à yukonassembly.ca ou yukon.ca`);
    if (!estDate(l.lu_le)) erreurs.push(`${ou} : lu_le manquant ou invalide`);
    if (!(l.type in TYPES)) erreurs.push(`${ou} : type inconnu « ${l.type} »`);
    if (l.issue && !(l.issue in ISSUES)) erreurs.push(`${ou} : issue inconnue « ${l.issue} »`);
    if (l.issue && !estDate(l.date_issue)) erreurs.push(`${ou} : date_issue manquante`);
    if (l.issue && l.sanction) erreurs.push(`${ou} : sanctionné ET arrêté`);
    const dates = {};
    for (const [cle] of ETAPES) if (l[cle]) { if (estDate(l[cle])) dates[cle] = l[cle]; else erreurs.push(`${ou} : date « ${cle} » invalide`); }
    if (!dates.premiere) erreurs.push(`${ou} : première lecture manquante`);
    const suite = Object.values(dates);
    if (suite.some((d, k) => k && d < suite[k - 1])) erreurs.push(`${ou} : les dates des étapes reculent`);
    const depute = l.parrain ? parNom.get(plierNom(l.parrain)) : null;
    if (l.parrain && !depute) erreurs.push(`${ou} : parrain « ${l.parrain} » hors de la liste des député·e·s`);
    if (erreurs.length) return null;
    const [status, note, noteEn] = statutEtNote(l, dates);
    const [type, typeEn] = TYPES[l.type];
    const rFr = resumes[`${LEGISLATURE}-${ses}-${num}-fr`], rEn = resumes[`${LEGISLATURE}-${ses}-${num}-en`];
    return {
      id: LEGISLATURE * 100000 + ses * 1000 + num,
      num, legislature: LEGISLATURE, introSession: ses, type, typeEn,
      title: l.titre_fr || l.titre_en, titleEn: l.titre_en, titleFrOfficiel: Boolean(l.titre_fr),
      status, step: Math.max(...ETAPES.filter(([c]) => dates[c]).map(([, n]) => n)), note, noteEn,
      presentedOn: dates.premiere, lastActivity: [...suite, l.date_issue].filter(Boolean).sort().pop(), dates,
      url: l.adresse_officielle, urlEn: l.adresse_officielle,
      sponsor: depute ? depute.officiel : null, sponsorId: depute ? depute.assnatId : null,
      ...(puces(rFr) ? { summary: puces(rFr), summaryAiGenerated: true } : {}), ...(puces(rEn) ? { summaryEn: puces(rEn) } : {}),
      luLe: l.lu_le,
    };
  });

  if (erreurs.length) {
    console.error('bills.js : rien n\'est écrit —');
    for (const e of erreurs) console.error(`  ✗ ${e}`);
    process.exitCode = 1;
    return;
  }
  bills.sort((a, b) => b.lastActivity.localeCompare(a.lastActivity) || b.id - a.id);
  writeFileSync(OUT_PATH, JSON.stringify({
    source: null, saisie: IN_PATH, legislature: LEGISLATURE,
    scrapedAt: lignes.map((l) => l.lu_le).sort().pop() ?? null,
    avis: 'Saisi à la main depuis le site de l’Assemblée législative du Yukon, qui bloque les robots.',
    count: bills.length, bills,
  }, null, 2) + '\n');
  console.log(`${bills.length} projets de loi écrits dans ${OUT_PATH}${bills.length ? '' : ' (la saisie est vide)'}`);
}

main();
