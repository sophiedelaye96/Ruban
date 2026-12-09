// Test de bout en bout DANS UN NAVIGATEUR (Chromium, format smartphone).
// Rejoue les scénarios du cahier des charges avec quatre comptes : Anne, Thomas, Sophie, Eve,
// et inspecte TOUT le trafic réseau d'Anne pour vérifier qu'aucune réservation ne lui parvient.
//
//   BASE_URL=http://localhost:5173 node tests/e2e-ui.mjs
//   (SHOTS=dossier pour enregistrer des captures d'écran ; CLEANUP=1 supprime les comptes à la fin)
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';

const BASE = (process.env.BASE_URL ?? 'http://localhost:5173').replace(/\/$/, '');
const SHOTS = process.env.SHOTS;
const DOMAIN = process.env.TEST_EMAIL_DOMAIN ?? 'example.com';
const run = randomUUID().slice(0, 6);
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const launch = {};
if (process.env.CHROMIUM_PATH) launch.executablePath = process.env.CHROMIUM_PATH;
// Derrière un proxy HTTPS (environnement de test), le navigateur doit passer par lui
if (process.env.E2E_USE_PROXY && process.env.HTTPS_PROXY) launch.proxy = { server: process.env.HTTPS_PROXY };
const browser = await chromium.launch(launch);
const step = (msg) => console.log(`• ${msg}`);
let shotN = 0;
const shot = async (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/${String(++shotN).padStart(2, '0')}-${name}.png`, fullPage: true });

async function person(name) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, ignoreHTTPSErrors: !!process.env.E2E_USE_PROXY, isMobile: true, hasTouch: true, locale: 'fr-FR',
  });
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
  const page = await context.newPage();
  const restBodies = [];
  page.on('response', async (res) => {
    if (!res.url().includes('/rest/v1/')) return;
    try { restBodies.push({ url: res.url(), body: await res.text() }); } catch { /* corps indisponible */ }
  });
  const api = {};
  page.on('request', (req) => {
    if (req.url().includes('/rest/v1/') && req.headers().apikey) {
      api.api = new URL(req.url()).origin;
      api.key = req.headers().apikey;
    }
  });
  page.on('pageerror', (e) => console.error(`[${name}] erreur JS :`, e.message));
  return { name, page, context, restBodies, api, email: `ruban-ui-${run}-${name.toLowerCase()}@${DOMAIN}`, password: `Mdp-${randomUUID()}` };
}

async function signUp(p, from = '/inscription') {
  await p.page.goto(BASE + from);
  await p.page.getByLabel('Prénom ou pseudonyme').fill(p.name);
  await p.page.getByLabel('Adresse e-mail').fill(p.email);
  await p.page.getByLabel('Mot de passe').fill(p.password);
  await p.page.getByRole('button', { name: 'Créer mon compte' }).click();
}

const anne = await person('Anne');
const thomas = await person('Thomas');
const sophie = await person('Sophie');
const eve = await person('Eve');

try {
  // ---------------------------------------------------------------- Scénario 1
  step('Accueil visiteur');
  await anne.page.goto(BASE + '/');
  await anne.page.getByRole('heading', { name: /Offrez juste/ }).waitFor();
  await shot(anne.page, 'accueil');

  step('Anne crée son compte et le salon « Noël 2026 »');
  await signUp(anne);
  await anne.page.getByRole('heading', { name: 'Mes salons' }).waitFor();
  await shot(anne.page, 'tableau-de-bord-vide');
  await anne.page.getByRole('button', { name: 'Créer' }).click();
  await anne.page.getByLabel('Nom du salon').fill('Noël 2026');
  await anne.page.getByRole('button', { name: 'Icône 🎄' }).click();
  await shot(anne.page, 'creation-salon');
  await anne.page.getByRole('button', { name: 'Créer le salon' }).click();
  const codeBox = anne.page.getByTestId('invite-code');
  await codeBox.waitFor();
  const code = (await codeBox.textContent()).replace(/\s/g, '');
  assert.match(code, /^[A-Z2-9]{8}$/);
  const roomUrl = anne.page.url().split('?')[0];
  const roomPath = new URL(roomUrl).pathname;
  await shot(anne.page, 'invitation');
  await anne.page.getByRole('button', { name: 'Fermer' }).click();

  step('Thomas rejoint via le lien d\'invitation (sans compte au départ)');
  await thomas.page.goto(`${BASE}/rejoindre/${code}`);
  await thomas.page.getByRole('heading', { name: 'Noël 2026' }).waitFor();
  await shot(thomas.page, 'lien-invitation');
  await thomas.page.getByRole('link', { name: 'Créer un compte pour rejoindre' }).click();
  await signUp(thomas, new URL(thomas.page.url()).pathname + new URL(thomas.page.url()).search);
  await thomas.page.getByRole('button', { name: 'Rejoindre le salon' }).click();
  await thomas.page.waitForURL(`**${roomPath}`);

  step('Sophie rejoint en saisissant le code');
  await signUp(sophie);
  await sophie.page.getByRole('button', { name: 'Rejoindre' }).click();
  await sophie.page.getByLabel('Code d\'invitation').fill(code.toLowerCase().slice(0, 4) + ' ' + code.slice(4));
  await sophie.page.getByRole('button', { name: 'Rejoindre', exact: true }).last().click();
  await sophie.page.waitForURL(`**${roomPath}`);
  await sophie.page.getByText('3 membres').waitFor();
  await shot(sophie.page, 'salon');

  // ---------------------------------------------------------------- Scénario 2
  step('Anne ajoute 10 cadeaux (dont un détaillé avec photo)');
  await anne.page.goto(`${BASE}${roomPath}/ma-liste`);
  const titles = ['Parfum Dior', 'Un livre de Stephen King', 'Écharpe en laine', 'Une surprise, faites-moi plaisir !',
    'Bougie parfumée', 'Plaid tout doux', 'Carnet de voyage', 'Coffret de thés', 'Puzzle 1000 pièces'];
  // Cadeau détaillé
  await anne.page.getByTestId('add-gift').click();
  await anne.page.getByLabel('Qu\'est-ce qui vous ferait plaisir ?').fill('Casque Sony WH-1000XM6 noir');
  await anne.page.getByRole('button', { name: /Ajouter des détails/ }).click();
  const png = Buffer.from(await (await anne.page.request.get(`${BASE}/icons/icon-512.png`)).body());
  await anne.page.locator('input[type=file]').setInputFiles({ name: 'casque.png', mimeType: 'image/png', buffer: png });
  await anne.page.getByAltText('Aperçu').waitFor();
  await anne.page.getByLabel('Prix estimé').fill('379,99');
  await anne.page.getByLabel('Lien').fill('www.sony.fr/casques');
  await anne.page.getByRole('button', { name: /High-tech/ }).click();
  await anne.page.getByRole('button', { name: /Rêve absolu/ }).click();
  await anne.page.getByLabel('Taille, couleur, modèle, référence').fill('Noir, modèle 2026');
  await anne.page.getByLabel('Préférences').fill('Pas la version blanche');
  await shot(anne.page, 'formulaire-cadeau');
  await anne.page.getByRole('button', { name: 'Ajouter à ma liste' }).click();
  await anne.page.getByRole('dialog').waitFor({ state: 'detached' });
  for (const t of titles) {
    await anne.page.getByTestId('add-gift').click();
    await anne.page.getByLabel('Qu\'est-ce qui vous ferait plaisir ?').fill(t);
    await anne.page.getByLabel('Qu\'est-ce qui vous ferait plaisir ?').press('Enter');
    await anne.page.getByRole('dialog').waitFor({ state: 'detached' });
  }
  await anne.page.getByTestId('my-count').filter({ hasText: '10 cadeaux' }).waitFor();
  await shot(anne.page, 'ma-liste');

  step('Thomas réserve 2 cadeaux, Sophie 1');
  const reserve = async (p, title) => {
    const card = p.page.getByTestId('gift-card').filter({ has: p.page.getByRole('link', { name: title, exact: true }) });
    await card.getByRole('button', { name: 'Je prends ce cadeau !' }).click();
    await p.page.getByRole('button', { name: 'Oui, je m\'en occupe' }).click();
    await card.getByText('Réservé par vous').waitFor();
  };
  await thomas.page.goto(`${BASE}${roomPath}`);
  await thomas.page.getByTestId('member-card').filter({ hasText: 'Anne' }).click();
  await thomas.page.getByText('10 cadeaux · 10 disponibles').waitFor();
  await thomas.page.getByTestId('gift-card').filter({ hasText: 'Parfum Dior' }).getByRole('button', { name: 'Je prends ce cadeau !' }).click();
  await shot(thomas.page, 'confirmation-reservation');
  await thomas.page.getByRole('button', { name: 'Oui, je m\'en occupe' }).click();
  await thomas.page.getByTestId('gift-card').filter({ hasText: 'Parfum Dior' }).getByText('Réservé par vous').waitFor();
  await reserve(thomas, 'Écharpe en laine');
  const annesListPath = new URL(thomas.page.url()).pathname;

  await sophie.page.goto(BASE + annesListPath);
  await reserve(sophie, 'Casque Sony WH-1000XM6 noir');

  step('Anne recharge sa liste : 10 cadeaux, aucune indication');
  anne.restBodies.length = 0;
  await anne.page.reload();
  await anne.page.getByTestId('my-count').filter({ hasText: '10 cadeaux' }).waitFor();
  await anne.page.waitForTimeout(1500);
  const bodyText = await anne.page.locator('main').innerText();
  for (const forbidden of ['Réservé', 'Acheté', 'Disponible', 'Thomas', 'Sophie', 'disponible']) {
    assert.ok(!bodyText.includes(forbidden), `Anne ne doit pas voir « ${forbidden} »`);
  }
  assert.equal(await anne.page.getByTestId('gift-card').count(), 10);
  await shot(anne.page, 'ma-liste-apres-reservations');

  // ---------------------------------------------------------------- Scénario 3
  step('Sophie voit les 3 réservations et leurs auteurs');
  await sophie.page.reload();
  await sophie.page.getByTestId('member-stats').filter({ hasText: '10 cadeaux · 7 disponibles' }).waitFor();
  assert.equal(await sophie.page.getByText('Réservé par Thomas').count(), 2);
  assert.equal(await sophie.page.getByText('Réservé par vous').count(), 1);
  const dior = sophie.page.getByTestId('gift-card').filter({ hasText: 'Parfum Dior' });
  assert.equal(await dior.getByRole('button', { name: 'Je prends ce cadeau !' }).count(), 0, 'impossible de réserver un cadeau déjà pris');
  await shot(sophie.page, 'liste-anne-vue-par-sophie');

  // ---------------------------------------------------------------- Scénario 4
  step('Thomas annule l\'écharpe ; Sophie la réserve');
  const echarpe = thomas.page.getByTestId('gift-card').filter({ hasText: 'Écharpe en laine' });
  await echarpe.getByRole('button', { name: 'Annuler' }).click();
  await thomas.page.getByRole('button', { name: 'Annuler la réservation' }).click();
  await echarpe.getByRole('button', { name: 'Je prends ce cadeau !' }).waitFor();
  // Sophie reste sur la page : l'actualisation automatique doit suffire
  await sophie.page.getByTestId('gift-card').filter({ hasText: 'Écharpe en laine' })
    .getByRole('button', { name: 'Je prends ce cadeau !' }).waitFor({ timeout: 20_000 });
  await sophie.page.getByText(/« Écharpe en laine » \(Anne\) est de nouveau disponible/).waitFor({ timeout: 5_000 });
  await reserve(sophie, 'Écharpe en laine');

  // ---------------------------------------------------------------- Scénario 5
  step('Thomas passe le parfum en « Acheté » ; Sophie le voit, Anne non');
  await anne.page.goto(`${BASE}${roomPath}/ma-liste`);
  const diorT = thomas.page.getByTestId('gift-card').filter({ hasText: 'Parfum Dior' });
  await diorT.getByRole('button', { name: 'C\'est acheté' }).click();
  await diorT.getByText('Acheté par vous').waitFor();
  await sophie.page.getByText('Acheté par Thomas').waitFor({ timeout: 20_000 });
  await sophie.page.getByText(/Thomas a acheté « Parfum Dior »/).waitFor({ timeout: 5_000 });
  await shot(sophie.page, 'achat-vu-par-sophie');
  // Anne est restée sur sa liste pendant ce temps : aucune notification, aucun changement
  await anne.page.waitForTimeout(10_000);
  assert.equal(await anne.page.locator('.toast').count(), 0, 'Anne ne reçoit aucune notification');
  const annesText = await anne.page.locator('body').innerText();
  assert.ok(!/Réservé|Acheté|Thomas|Sophie/.test(annesText));

  // ---------------------------------------------------------------- Scénario 6
  step('Anne inspecte ses réponses réseau et force des URL');
  await anne.page.getByRole('link', { name: 'Parfum Dior', exact: true }).click();
  await anne.page.getByTestId('gift-title').waitFor();
  assert.equal(await anne.page.getByTestId('reserve-panel').count(), 0);
  assert.ok(!/Réservé|Acheté|Thomas/.test(await anne.page.locator('main').innerText()));
  await shot(anne.page, 'detail-cadeau-anne');
  // URL de sa propre liste en tant que « membre » : redirigée vers Ma liste
  await anne.page.goto(`${BASE}${roomPath}/membre/${await anne.page.evaluate(() => JSON.parse(localStorage.getItem('ruban.auth')).user.id)}`);
  await anne.page.waitForURL('**/ma-liste');
  // Requêtes forgées à la main depuis la session d'Anne, en contournant l'interface
  const forged = await anne.page.evaluate(async ({ api, key }) => {
    const s = JSON.parse(localStorage.getItem('ruban.auth'));
    const h = { apikey: key, Authorization: `Bearer ${s.access_token}`, 'Content-Type': 'application/json' };
    const get = async (q) => (await fetch(`${api}/rest/v1/${q}`, { headers: h })).text();
    const rpc = async (fn, body) => (await fetch(`${api}/rest/v1/rpc/${fn}`, { method: 'POST', headers: h, body: JSON.stringify(body) })).text();
    const gifts = JSON.parse(await get('gifts?select=id,title'));
    return {
      all: await get('reservations?select=*'),
      embedded: await get('gifts?select=id,reservations(*)'),
      byOwner: await get(`reservations?select=*&gift_owner_id=eq.${s.user.id}`),
      reserveReserved: await rpc('reserve_gift', { p_gift: gifts.find((g) => g.title === 'Parfum Dior').id }),
      reserveFree: await rpc('reserve_gift', { p_gift: gifts.find((g) => g.title === 'Plaid tout doux').id }),
    };
  }, anne.api);
  assert.equal(forged.all, '[]');
  assert.equal(forged.byOwner, '[]');
  assert.ok(!forged.embedded.includes('reserver_id'));
  assert.equal(JSON.parse(forged.reserveReserved).message, JSON.parse(forged.reserveFree).message, 'même réponse, réservé ou non');
  // Aucune réponse réseau reçue par Anne ne contient de réservation
  for (const { url, body } of anne.restBodies) {
    assert.ok(!body.includes('reserver_id'), `réservation reçue par Anne dans ${url}`);
    assert.ok(!/"status":"(reserved|purchased)"/.test(body), `statut reçu par Anne dans ${url}`);
    if (/\/reservations\?/.test(url)) assert.equal(body.trim(), '[]', `réponse non vide pour Anne : ${url}`);
  }
  step(`  ${anne.restBodies.length} réponses réseau d'Anne inspectées : aucune réservation`);

  // ---------------------------------------------------------------- Scénario 7
  step('Eve, extérieure au salon, tente d\'y accéder');
  await signUp(eve);
  await eve.page.getByRole('heading', { name: 'Mes salons' }).waitFor();
  await eve.page.goto(BASE + annesListPath);
  await eve.page.getByRole('heading', { name: 'Salon introuvable' }).waitFor();
  await eve.page.goto(`${BASE}${roomPath}/ma-liste`);
  await eve.page.getByRole('heading', { name: 'Salon introuvable' }).waitFor();
  assert.ok(!(await eve.page.locator('body').innerText()).includes('Parfum'));
  await shot(eve.page, 'acces-refuse');

  // Tableau « À offrir » de Thomas
  await thomas.page.goto(BASE + '/reservations');
  await thomas.page.getByTestId('my-reservation').first().waitFor();
  assert.equal(await thomas.page.getByTestId('my-reservation').count(), 1);
  await shot(thomas.page, 'a-offrir');

  // Réglages du salon
  await anne.page.goto(`${BASE}${roomPath}/reglages`);
  await anne.page.getByRole('heading', { name: 'Membres (3)' }).waitFor();
  await shot(anne.page, 'reglages');
  await anne.page.goto(BASE + '/');
  await anne.page.getByTestId('room-card').waitFor();
  await shot(anne.page, 'tableau-de-bord');

  // Version ordinateur
  await sophie.page.setViewportSize({ width: 1280, height: 860 });
  await sophie.page.goto(BASE + annesListPath);
  await sophie.page.getByTestId('gift-card').first().waitFor();
  await sophie.page.waitForTimeout(800);
  await shot(sophie.page, 'ordinateur-liste');

  console.log('\n✅ Parcours navigateur réussi');
} finally {
  if (process.env.CLEANUP) {
    for (const p of [anne, thomas, sophie, eve]) {
      try {
        await p.page.goto(BASE + '/profil');
        await p.page.getByRole('button', { name: 'Supprimer mon compte' }).click({ timeout: 5000 });
        await p.page.getByLabel(/Tapez/).fill('SUPPRIMER');
        await p.page.getByRole('button', { name: 'Supprimer mon compte' }).last().click();
        await p.page.getByRole('heading', { name: /Offrez juste/ }).waitFor({ timeout: 10_000 });
        console.log(`  compte de test supprimé : ${p.name}`);
      } catch (e) {
        console.error(`  suppression impossible pour ${p.name} : ${e.message}`);
      }
    }
  }
  await browser.close();
}
