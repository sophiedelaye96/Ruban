// Génère les icônes de l'app (PWA, iPhone, favicon, aperçu de partage) à partir du logo SVG.
// Usage : node scripts/make-icons.mjs   (nécessite Playwright + Chromium)
import { writeFileSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const bow = (stroke = '#fff') => `
  <g fill="none" stroke="${stroke}" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M32 30c-5-9-17-14-19.5-7.5C10 29.5 22 33 32 30z"/>
    <path d="M32 30c5-9 17-14 19.5-7.5C54 29.5 42 33 32 30z"/>
    <path d="M30 33l-8 17M34 33l8 17"/>
  </g>
  <circle cx="32" cy="30.5" r="4.6" fill="${stroke}"/>`;

const rounded = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="18" fill="#d4473a"/>${bow()}</svg>`;
// Pleine page (iOS arrondit lui-même ; « maskable » garde le motif dans la zone sûre)
const full = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#d4473a"/>${bow()}</svg>`;
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-12 -12 88 88"><rect x="-12" y="-12" width="88" height="88" fill="#d4473a"/>${bow()}</svg>`;

mkdirSync('public/icons', { recursive: true });
writeFileSync('public/icons/favicon.svg', rounded);

const browser = await chromium.launch();
const page = await browser.newPage();
async function render(svg, size, file, transparent = false) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent"><img src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}" width="${size}" height="${size}" style="display:block"></body></html>`);
  await page.screenshot({ path: file, omitBackground: transparent });
}
await render(rounded, 192, 'public/icons/icon-192.png', true);
await render(rounded, 512, 'public/icons/icon-512.png', true);
await render(maskable, 512, 'public/icons/icon-maskable-512.png');
await render(full, 180, 'public/icons/apple-touch-icon.png');

// Image d'aperçu pour les partages de liens (1200×630)
await page.setViewportSize({ width: 1200, height: 630 });
await page.setContent(`<html><body style="margin:0;width:1200px;height:630px;display:flex;align-items:center;gap:56px;padding:0 90px;box-sizing:border-box;
  background:radial-gradient(900px 500px at 80% -10%,#fbdcd0,transparent 70%),#fbf6f0;font-family:Georgia,serif;color:#2b2130">
  <img src="data:image/svg+xml;base64,${Buffer.from(rounded).toString('base64')}" width="230" height="230">
  <div><div style="font-size:96px;font-weight:700;letter-spacing:-2px">Ruban</div>
  <div style="font-size:40px;line-height:1.25;margin-top:12px">Offrez juste.<br><i style="color:#d4473a">Gardez la surprise.</i></div></div></body></html>`);
await page.screenshot({ path: 'public/icons/og.png' });
await browser.close();
console.log('Icônes générées dans public/icons');
