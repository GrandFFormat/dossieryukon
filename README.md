# DossierYukon

Site citoyen **non officiel** sur l'Assemblée législative du Yukon (dossieryukon.ca). Pas encore en ligne.

## D'où viennent les données

| Quoi | Source | Comment |
|---|---|---|
| Député·e·s, ministres, présidence, commissaire | Wikipédia en anglais, CC BY-SA 4.0 (non officielle) | `scrapers/deputes.js`, `scrapers/ministers.js` |
| Projets de loi | saisie à la main, `data/saisie/projets-de-loi.csv` | `scrapers/bills.js` (mode d'emploi en tête du fichier) |
| Nouvelles lois | saisie à la main, `data/nouvelles-lois.json` | `scripts/build-nouvelles-lois.js` |
| Votes, courriels, calendrier, motions | aucune source lisible | rien |

Le 23 décembre 2026, yukonassembly.ca, laws.yukon.ca, open.yukon.ca, yukon.ca, electionsyukon.ca et
gazette.gov.yk.ca répondent 403 à un robot qui se nomme, même pour leur robots.txt. Un 403 est une
réponse : on ne contourne pas.

## Pages vides

Une page sans données (projets de loi, votes, Loi +, archives) dit pourquoi elle est vide, sort de
Google (noindex, hors sitemap) et n'a pas d'onglet, sauf « Projets de loi ». Tout revient de soi-même
quand les données arrivent : dans `gabarit.html`, `<!--SI:bills-->` et `<!--SANS:bills-->`
(voir `scripts/build-section-pages.js`).

## Commandes

- `npm run refresh` : tout relire et tout reconstruire
- `npm run build:pages` : reconstruire les pages
- `npm run test:abonnement` : les essais de l'infolettre

## Éteint, à rallumer à la mise en ligne

- l'horaire du robot (`.github/workflows/refresh.yml`) ;
- le cron d'envoi de l'infolettre (`vercel.json`) et sa fabrication (workflow).

SQL à exécuter avant l'ouverture des comptes : `scripts/supabase-yukon.sql`, puis
`scripts/supabase-yt-vues-projets.sql`.
