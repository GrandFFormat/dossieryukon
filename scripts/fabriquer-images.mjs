// Fabrique l'icône et l'image de partage de DossierYukon, avec Chromium (Playwright).
//
//   commun/yt.svg                        l'icône vectorielle (onglet du navigateur)
//   commun/yt-48.png, yt-180.png, yt-512.png
//   favicon.ico                          un .ico qui contient le PNG de 48 px
//   dossieryukon-partage.png        l'image de partage, 1200 × 630 (format exact de Facebook, Reddit, X)
//
// Même mise en page que l'image de partage de DossierQuébec ; la ligne de montagnes
// remplace la feuille d'érable, comme sur l'affiche de l'accueil (commun/yt.css).
//
// Usage : node scripts/fabriquer-images.mjs

import { writeFileSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const VERT = '#00693e', BLEU = '#1d4f9e', JAUNE = '#ffd100', ENCRE = '#131313', PAPIER = '#f2f0ea';
const MONTAGNES = '0,100 0,72 17,46 27,60 52,8 70,48 79,36 100,74 100,100';

// L'icône : les lettres YT en blanc sur la tuile verte, coins carrés comme le monogramme de DQ. Les
// lettres sont des tracés : aucune police à charger dans un onglet de navigateur.
const ICONE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="DossierYukon">
  <rect width="64" height="64" fill="${VERT}"/>
  <path fill="#fff" d="M5 12h9l6 14 6-14h9L24 34v14h-8V34zM36 12h23v8h-7.5v28h-8V20H36z"/>
  <rect y="55" width="64" height="9" fill="${JAUNE}"/>
</svg>
`;

const police = (fichier) => pathToFileURL(`commun/polices/${fichier}`).href;
const COUVERTURE = `<!doctype html><html><head><meta charset="utf-8"><style>
  @font-face{font-family:'Barlow';font-weight:600;src:url(${police('barlow-600.woff2')})}
  @font-face{font-family:'Barlow';font-weight:700;src:url(${police('barlow-700.woff2')})}
  @font-face{font-family:'Barlow Condensed';font-weight:700;src:url(${police('barlow-condensed-700.woff2')})}
  *{box-sizing:border-box;margin:0}
  body{width:1200px;height:630px;background:${ENCRE};padding:16px;font-family:Barlow,sans-serif}
  .carte{position:relative;width:100%;height:100%;background:${PAPIER};padding:58px 60px}
  h1{font-family:'Barlow Condensed',sans-serif;font-weight:700;font-size:124px;line-height:.9;letter-spacing:-.01em;color:${ENCRE};display:flex;align-items:center;gap:22px}
  h1 b{color:${VERT};font-weight:700}
  .monts{position:absolute;right:0;bottom:0;width:560px;height:250px}
  .filet{width:360px;height:7px;background:${ENCRE};margin:32px 0 30px}
  h2{font-weight:700;font-size:52px;letter-spacing:-.01em;color:${ENCRE};text-transform:uppercase}
  h2 span{color:transparent;-webkit-text-stroke:2px ${ENCRE}}
  .bas{position:absolute;left:60px;bottom:54px;max-width:470px;line-height:1.35;font-weight:600;font-size:22px;letter-spacing:.06em;color:#555;text-transform:uppercase}
  .adresse{position:absolute;right:60px;bottom:48px;background:${JAUNE};border:4px solid ${ENCRE};box-shadow:10px 10px 0 ${ENCRE};padding:12px 24px;font-weight:700;font-size:30px;letter-spacing:.06em;color:${ENCRE}}
  .drapeau{position:absolute;left:0;right:0;top:0;height:10px;background:linear-gradient(90deg,${VERT} 0 40%,${JAUNE} 40% 60%,${BLEU} 60%)}
</style></head><body><div class="carte">
  <div class="drapeau"></div>
  <svg class="monts" viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points="${MONTAGNES}" fill="${VERT}" opacity=".16"/></svg>
  <h1><span>DOSSIER<b>YUKON</b></span></h1>
  <div class="filet"></div>
  <h2>Qui siège, <span>qui légifère,</span> qui vote quoi.</h2>
  <p class="bas">Site citoyen indépendant<br>Non officiel</p>
  <p class="adresse">DOSSIERYUKON.CA</p>
</div></body></html>`;

// Un .ico n'est qu'un petit en-tête devant une image PNG.
function ico(png, taille) {
  const tete = Buffer.alloc(22);
  tete.writeUInt16LE(0, 0); tete.writeUInt16LE(1, 2); tete.writeUInt16LE(1, 4);
  tete.writeUInt8(taille, 6); tete.writeUInt8(taille, 7); tete.writeUInt8(0, 8); tete.writeUInt8(0, 9);
  tete.writeUInt16LE(1, 10); tete.writeUInt16LE(32, 12);
  tete.writeUInt32LE(png.length, 14); tete.writeUInt32LE(22, 18);
  return Buffer.concat([tete, png]);
}

const navigateur = await chromium.launch();
try {
  writeFileSync('commun/yt.svg', ICONE);
  const page = await navigateur.newPage();
  for (const taille of [48, 180, 512]) {
    await page.setViewportSize({ width: taille, height: taille });
    await page.setContent(`<html><body style="margin:0">${ICONE.replace('<svg ', `<svg width="${taille}" height="${taille}" `)}</body></html>`);
    await page.screenshot({ path: `commun/yt-${taille}.png` });
  }
  writeFileSync('favicon.ico', ico(readFileSync('commun/yt-48.png'), 48));

  await page.setViewportSize({ width: 1200, height: 630 });
  await page.goto(pathToFileURL('scripts/').href);   // les polices locales se chargent depuis file://
  await page.setContent(COUVERTURE, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: 'dossieryukon-partage.png' });
  console.log('images faites : commun/yt.svg, yt-48/180/512.png, favicon.ico, dossieryukon-partage.png');
} finally {
  await navigateur.close();
}
