# DossierYukon — état du chantier

Futur site citoyen **non officiel** sur l'Assemblée législative du Yukon (dossieryukon.ca).

## 23 décembre 2026 : la copie

Copie de DossierNBrunswick (décision de Martin). **Le contenu est encore celui du
Nouveau-Brunswick** : textes, données, couleurs, icônes, scrapers. Ne pas mettre en ligne.

Pas copiés : le volet Fredericton, la clé IndexNow du N.-B., le cache `data/textes/`, `api.env`.

Éteints exprès, à rallumer seulement quand le Yukon a ses propres données :
- l'horaire du robot (`.github/workflows/refresh.yml`) ;
- `scripts/refresh.js`, qui refuse de tourner (`SCRAPERS_PRETS = false`) ;
- le cron d'envoi de l'infolettre (`vercel.json`), qui lit la base commune aux sites Dossier.

## Les sources

Le 23 décembre 2026, cinq domaines répondent 403 (contrôle Cloudflare) à un robot qui se nomme :
yukonassembly.ca, laws.yukon.ca, open.yukon.ca, yukon.ca et electionsyukon.ca. Même leur
robots.txt est refusé.
Un 403 est une réponse : on ne contourne pas. Aucun scraper n'est écrit.
