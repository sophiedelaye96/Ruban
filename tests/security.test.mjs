// Tests de bout en bout des règles de sécurité, à travers la VRAIE API Supabase
// (Auth + PostgREST + Storage), exactement comme le ferait un navigateur.
//
//   SUPABASE_URL=… SUPABASE_KEY=<clé publishable> node --test tests/
//
// Chaque exécution crée ses propres comptes de test et les supprime à la fin.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const URL = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321';
const KEY = process.env.SUPABASE_KEY;
if (!KEY) throw new Error('SUPABASE_KEY (clé publishable) est requise');
const EMAIL_DOMAIN = process.env.TEST_EMAIL_DOMAIN ?? 'example.com';
const run = randomUUID().slice(0, 8);

const users = {};
const client = () => createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });

async function signUp(name) {
  const sb = client();
  const email = `ruban-test-${run}-${name.toLowerCase()}@${EMAIL_DOMAIN}`;
  const { data, error } = await sb.auth.signUp({
    email, password: `Test-${randomUUID()}`, options: { data: { display_name: name } },
  });
  if (error) throw error;
  assert.ok(data.session, 'la confirmation par e-mail doit être désactivée');
  return { sb, id: data.user.id, name };
}

const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

let room, gifts;

before(async () => {
  for (const n of ['Anne', 'Thomas', 'Sophie', 'Marc', 'Eve']) users[n] = await signUp(n);
});

after(async () => {
  for (const u of Object.values(users)) await u.sb.rpc('delete_my_account');
});

test('Scénario 1 : Anne crée un salon, Thomas, Sophie et Marc le rejoignent', async () => {
  const { Anne, Thomas, Sophie, Marc } = users;
  room = ok(await Anne.sb.rpc('create_room', { p_name: 'Noël 2026', p_emoji: '🎄' }));
  assert.match(room.invite_code, /^[A-Z2-9]{8}$/);

  // Aperçu de l'invitation, même sans compte
  const preview = ok(await client().rpc('preview_invite', { p_code: room.invite_code.toLowerCase() }));
  assert.equal(preview[0].name, 'Noël 2026');
  assert.equal(preview[0].owner_name, 'Anne');

  for (const u of [Thomas, Sophie, Marc]) {
    // Code saisi avec espaces / tirets / minuscules : accepté
    const code = `${room.invite_code.slice(0, 4).toLowerCase()}-${room.invite_code.slice(4)} `;
    assert.equal(ok(await u.sb.rpc('join_room', { p_code: code })), room.id);
  }
  // Rejoindre deux fois ne crée pas de doublon
  ok(await Thomas.sb.rpc('join_room', { p_code: room.invite_code }));

  for (const u of [Anne, Thomas, Sophie, Marc]) {
    const members = ok(await u.sb.from('room_members').select('user_id, profiles(display_name)').eq('room_id', room.id));
    assert.equal(members.length, 4);
    assert.deepEqual(members.map((m) => m.profiles.display_name).sort(), ['Anne', 'Marc', 'Sophie', 'Thomas']);
  }
  const bad = await Thomas.sb.rpc('join_room', { p_code: 'ZZZZZZZZ' });
  assert.match(bad.error.message, /invalide/);
});

test('Scénario 2 : Anne ajoute 10 cadeaux, Thomas en réserve 2, Sophie 1 ; Anne ne voit rien', async () => {
  const { Anne, Thomas, Sophie } = users;
  const titles = ['Parfum Dior', 'Un livre de Stephen King', 'Écharpe en laine', 'Casque Sony WH-1000XM6 noir',
    'Une surprise, faites-moi plaisir !', 'Bougie parfumée', 'Plaid', 'Carnet', 'Thé', 'Puzzle 1000 pièces'];
  gifts = ok(await Anne.sb.from('gifts').insert(titles.map((title) => ({ room_id: room.id, owner_id: Anne.id, title })))
    .select('*').order('position'));
  assert.equal(gifts.length, 10);
  assert.deepEqual(gifts.map((g) => g.position), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  // Cadeau détaillé
  ok(await Anne.sb.from('gifts').update({
    description: 'Réduction de bruit', url: 'https://www.sony.fr', price: 379.99, category: 'high-tech',
    details: 'Noir', preferences: 'Pas la version blanche', priority: 3,
  }).eq('id', gifts[3].id));

  ok(await Thomas.sb.rpc('reserve_gift', { p_gift: gifts[0].id }));
  ok(await Thomas.sb.rpc('reserve_gift', { p_gift: gifts[1].id }));
  ok(await Sophie.sb.rpc('reserve_gift', { p_gift: gifts[2].id }));

  const mine = ok(await Anne.sb.from('gifts').select('*').eq('room_id', room.id));
  assert.equal(mine.length, 10);
  for (const g of mine) {
    assert.deepEqual(Object.keys(g).filter((k) => /reserv|status|purchas|buyer/i.test(k)), []);
  }
  assert.equal(ok(await Anne.sb.from('reservations').select('*').eq('room_id', room.id)).length, 0);
});

test('Scénario 3 : Thomas et Sophie voient les 3 réservations et leurs auteurs, sans doublon possible', async () => {
  const { Anne, Thomas, Sophie, Marc } = users;
  for (const u of [Thomas, Sophie, Marc]) {
    const rows = ok(await u.sb.from('reservations').select('gift_id, reserver_id, status, gift_owner_id').eq('room_id', room.id));
    assert.equal(rows.length, 3);
    const by = Object.fromEntries(rows.map((r) => [r.gift_id, r.reserver_id]));
    assert.equal(by[gifts[0].id], Thomas.id);
    assert.equal(by[gifts[1].id], Thomas.id);
    assert.equal(by[gifts[2].id], Sophie.id);
    assert.ok(rows.every((r) => r.gift_owner_id === Anne.id && r.status === 'reserved'));
  }
  const dup = await Sophie.sb.rpc('reserve_gift', { p_gift: gifts[0].id });
  assert.match(dup.error.message, /Trop tard/);
  const dup2 = await Marc.sb.rpc('reserve_gift', { p_gift: gifts[2].id });
  assert.match(dup2.error.message, /Trop tard/);
  // Personne ne peut modifier ou annuler la réservation d'un autre
  assert.ok((await Sophie.sb.rpc('cancel_reservation', { p_gift: gifts[0].id })).error);
  assert.ok((await Sophie.sb.rpc('set_reservation_status', { p_gift: gifts[0].id, p_status: 'purchased' })).error);
  const still = ok(await Marc.sb.from('reservations').select('reserver_id, status').eq('gift_id', gifts[0].id).single());
  assert.deepEqual(still, { reserver_id: Thomas.id, status: 'reserved' });
});

test('Scénario 4 : Thomas annule, le cadeau redevient disponible pour Sophie', async () => {
  const { Thomas, Sophie } = users;
  ok(await Thomas.sb.rpc('cancel_reservation', { p_gift: gifts[1].id }));
  const left = ok(await Sophie.sb.from('reservations').select('gift_id').eq('gift_id', gifts[1].id));
  assert.equal(left.length, 0);
  ok(await Sophie.sb.rpc('reserve_gift', { p_gift: gifts[1].id }));
  const now = ok(await Thomas.sb.from('reservations').select('reserver_id').eq('gift_id', gifts[1].id).single());
  assert.equal(now.reserver_id, Sophie.id);
});

test('Scénario 5 : Thomas passe un cadeau en « Acheté » ; les autres le voient, Anne non', async () => {
  const { Anne, Thomas, Sophie, Marc } = users;
  ok(await Thomas.sb.rpc('set_reservation_status', { p_gift: gifts[0].id, p_status: 'purchased' }));
  for (const u of [Sophie, Marc]) {
    const r = ok(await u.sb.from('reservations').select('status, reserver_id').eq('gift_id', gifts[0].id).single());
    assert.deepEqual(r, { status: 'purchased', reserver_id: Thomas.id });
  }
  assert.equal(ok(await Anne.sb.from('reservations').select('*')).length, 0);
  const g = ok(await Anne.sb.from('gifts').select('*').eq('id', gifts[0].id).single());
  assert.equal(g.title, 'Parfum Dior');
});

test('Scénario 6 : Anne tente par tous les moyens de découvrir les réservations de sa liste', async () => {
  const { Anne } = users;
  const reserved = gifts[0].id;   // acheté par Thomas
  const free = gifts[5].id;       // disponible

  // Lecture directe, filtres, comptage, jointures
  assert.equal(ok(await Anne.sb.from('reservations').select('*')).length, 0);
  assert.equal(ok(await Anne.sb.from('reservations').select('*').eq('gift_id', reserved)).length, 0);
  assert.equal(ok(await Anne.sb.from('reservations').select('*').eq('gift_owner_id', Anne.id)).length, 0);
  assert.equal(ok(await Anne.sb.from('reservations').select('*').or(`gift_owner_id.eq.${Anne.id},reserver_id.neq.${Anne.id}`)).length, 0);
  const head = await Anne.sb.from('reservations').select('*', { count: 'exact', head: true });
  assert.equal(head.count, 0);
  const embedded = ok(await Anne.sb.from('gifts').select('id, reservations(*)').eq('room_id', room.id));
  assert.ok(embedded.every((g) => g.reservations === null || (Array.isArray(g.reservations) && g.reservations.length === 0)));

  // Actions sur ses propres cadeaux : MÊME réponse qu'ils soient réservés ou non
  for (const [fn, args] of [
    ['reserve_gift', (id) => ({ p_gift: id })],
    ['cancel_reservation', (id) => ({ p_gift: id })],
    ['set_reservation_status', (id) => ({ p_gift: id, p_status: 'reserved' })],
  ]) {
    const a = await Anne.sb.rpc(fn, args(reserved));
    const b = await Anne.sb.rpc(fn, args(free));
    assert.ok(a.error && b.error, `${fn} doit échouer`);
    assert.equal(a.error.message, b.error.message, `${fn} ne doit pas révéler l'état`);
    assert.equal(a.error.code, b.error.code);
    assert.match(a.error.message, /propre liste/);
  }

  // Écritures directes dans la table des réservations : interdites
  assert.ok((await Anne.sb.from('reservations').insert({ gift_id: free, room_id: room.id, gift_owner_id: Anne.id, reserver_id: Anne.id })).error);
  const upd = await Anne.sb.from('reservations').update({ status: 'reserved' }).eq('gift_id', reserved).select();
  assert.ok(upd.error || upd.data.length === 0);
  const del = await Anne.sb.from('reservations').delete().eq('gift_id', reserved).select();
  assert.ok(del.error || del.data.length === 0);
  assert.equal(ok(await users.Marc.sb.from('reservations').select('*').eq('room_id', room.id)).length, 3, 'rien n\'a bougé');

  // Fonctions internes non exposées
  assert.ok((await Anne.sb.rpc('gift_for_reservation', { p_gift: reserved, p_user: users.Thomas.id })).error);

  // Détourner un cadeau vers un autre propriétaire : interdit
  const steal = await Anne.sb.from('gifts').update({ owner_id: users.Marc.id }).eq('id', free).select();
  assert.ok(steal.error);

  // Les cadeaux des AUTRES restent normalement réservables par Anne
  const tg = ok(await users.Thomas.sb.from('gifts').insert({ room_id: room.id, owner_id: users.Thomas.id, title: 'Montre' }).select().single());
  ok(await Anne.sb.rpc('reserve_gift', { p_gift: tg.id }));
  assert.equal(ok(await Anne.sb.from('reservations').select('*').eq('gift_id', tg.id)).length, 1);
  assert.equal(ok(await users.Thomas.sb.from('reservations').select('*').eq('gift_id', tg.id)).length, 0, 'Thomas ne voit pas qu\'Anne a pris sa montre');
});

test('Scénario 7 : une personne extérieure ne peut rien voir ni faire', async () => {
  const { Eve, Anne } = users;
  assert.equal(ok(await Eve.sb.from('rooms').select('*').eq('id', room.id)).length, 0);
  assert.equal(ok(await Eve.sb.from('room_members').select('*').eq('room_id', room.id)).length, 0);
  assert.equal(ok(await Eve.sb.from('gifts').select('*').eq('room_id', room.id)).length, 0);
  assert.equal(ok(await Eve.sb.from('gifts').select('*')).length, 0);
  assert.equal(ok(await Eve.sb.from('reservations').select('*')).length, 0);
  assert.equal(ok(await Eve.sb.from('profiles').select('*').eq('id', Anne.id)).length, 0);
  assert.equal(ok(await Eve.sb.from('profiles').select('*')).length, 1, 'uniquement son propre profil');
  const r = await Eve.sb.rpc('reserve_gift', { p_gift: gifts[6].id });
  assert.match(r.error.message, /introuvable/);
  assert.ok((await Eve.sb.from('gifts').insert({ room_id: room.id, owner_id: Eve.id, title: 'Intrus' })).error);
  assert.ok((await Eve.sb.from('gifts').insert({ room_id: room.id, owner_id: Anne.id, title: 'Intrus' })).error);
  const upd = await Eve.sb.from('gifts').update({ title: 'Piraté' }).eq('id', gifts[6].id).select();
  assert.equal(upd.data?.length ?? 0, 0);
  const del = await Eve.sb.from('rooms').delete().eq('id', room.id).select();
  assert.equal(del.data?.length ?? 0, 0);
  assert.ok((await Eve.sb.rpc('regenerate_invite_code', { p_room: room.id })).error);
  assert.ok((await Eve.sb.rpc('remove_member', { p_room: room.id, p_user: Anne.id })).error);

  // Visiteur non connecté
  const anon = client();
  assert.equal((await anon.from('gifts').select('*')).data?.length ?? 0, 0);
  assert.ok((await anon.rpc('join_room', { p_code: room.invite_code })).error);
  assert.equal(ok(await Anne.sb.from('gifts').select('title').eq('id', gifts[6].id).single()).title, 'Plaid');
});

test('Scénario 8 : réservations simultanées du même cadeau → une seule acceptée', async () => {
  const { Thomas, Sophie, Marc } = users;
  for (const target of gifts.slice(6, 10)) {
    const attempts = await Promise.all([Thomas, Sophie, Marc, Thomas, Sophie, Marc]
      .map((u) => u.sb.rpc('reserve_gift', { p_gift: target.id }).then((r) => ({ u: u.name, ...r }))));
    const wins = attempts.filter((a) => !a.error);
    assert.equal(wins.length, 1, `exactement une réservation pour ${target.title}`);
    for (const a of attempts.filter((x) => x.error)) assert.match(a.error.message, /Trop tard/);
    const rows = ok(await Marc.sb.from('reservations').select('reserver_id').eq('gift_id', target.id));
    assert.equal(rows.length, 1);
    assert.equal(rows[0].reserver_id, users[wins[0].u].id);
  }
});

test('Photos : visibles par les membres du salon uniquement', async () => {
  const { Anne, Thomas, Eve } = users;
  // PNG 1×1
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const path = `${room.id}/${Anne.id}/${randomUUID()}.png`;
  ok(await Anne.sb.storage.from('gift-images').upload(path, png, { contentType: 'image/png' }));
  const t = await Thomas.sb.storage.from('gift-images').download(path);
  assert.ok(!t.error && t.data.size > 0, 'un membre voit la photo');
  const e = await Eve.sb.storage.from('gift-images').download(path);
  assert.ok(e.error, 'une personne extérieure ne voit pas la photo');
  const signed = await Eve.sb.storage.from('gift-images').createSignedUrl(path, 60);
  assert.ok(signed.error, 'ni par lien signé');
  // Écrire dans le dossier d'un autre : interdit
  const w = await Thomas.sb.storage.from('gift-images').upload(`${room.id}/${Anne.id}/${randomUUID()}.png`, png, { contentType: 'image/png' });
  assert.ok(w.error);
  const w2 = await Eve.sb.storage.from('gift-images').upload(`${room.id}/${Eve.id}/${randomUUID()}.png`, png, { contentType: 'image/png' });
  assert.ok(w2.error);
  ok(await Anne.sb.storage.from('gift-images').remove([path]));
});

test('Gestion du salon : nouveau code, retrait, départ, transmission, réorganisation', async () => {
  const { Anne, Thomas, Sophie, Marc, Eve } = users;
  // Réorganiser sa liste
  const ids = gifts.map((g) => g.id).reverse();
  ok(await Anne.sb.rpc('reorder_my_gifts', { p_room: room.id, p_ids: ids }));
  const ordered = ok(await Anne.sb.from('gifts').select('id').eq('owner_id', Anne.id).eq('room_id', room.id).order('position'));
  assert.deepEqual(ordered.map((g) => g.id), ids);
  // Un autre ne peut pas réorganiser la liste d'Anne
  ok(await Thomas.sb.rpc('reorder_my_gifts', { p_room: room.id, p_ids: gifts.map((g) => g.id) }));
  const same = ok(await Anne.sb.from('gifts').select('id').eq('owner_id', Anne.id).eq('room_id', room.id).order('position'));
  assert.deepEqual(same.map((g) => g.id), ids);

  // Nouveau code : l'ancien ne fonctionne plus
  assert.ok((await Thomas.sb.rpc('regenerate_invite_code', { p_room: room.id })).error);
  const old = room.invite_code;
  const code = ok(await Anne.sb.rpc('regenerate_invite_code', { p_room: room.id }));
  assert.notEqual(code, old);
  assert.ok((await Eve.sb.rpc('join_room', { p_code: old })).error);

  // Marc quitte : ses réservations sont libérées
  const marcRes = ok(await Thomas.sb.from('reservations').select('gift_id').eq('reserver_id', Marc.id));
  ok(await Marc.sb.rpc('leave_room', { p_room: room.id }));
  assert.equal(ok(await Marc.sb.from('gifts').select('*').eq('room_id', room.id)).length, 0);
  for (const r of marcRes) {
    assert.equal(ok(await Thomas.sb.from('reservations').select('*').eq('gift_id', r.gift_id)).length, 0);
  }

  // Eve rejoint puis est retirée par la créatrice ; sa liste disparaît
  ok(await Eve.sb.rpc('join_room', { p_code: code }));
  ok(await Eve.sb.from('gifts').insert({ room_id: room.id, owner_id: Eve.id, title: 'Livre' }));
  assert.ok((await Thomas.sb.rpc('remove_member', { p_room: room.id, p_user: Eve.id })).error);
  ok(await Anne.sb.rpc('remove_member', { p_room: room.id, p_user: Eve.id }));
  assert.equal(ok(await Anne.sb.from('gifts').select('*').eq('owner_id', Eve.id)).length, 0);

  // Transmission puis départ de l'ancienne créatrice
  ok(await Anne.sb.rpc('transfer_room', { p_room: room.id, p_user: Thomas.id }));
  assert.equal(ok(await Sophie.sb.from('rooms').select('owner_id').eq('id', room.id).single()).owner_id, Thomas.id);
  assert.ok((await Anne.sb.from('rooms').delete().eq('id', room.id).select()).data?.length === 0);
  // Suppression définitive par le nouveau créateur
  const d = ok(await Thomas.sb.from('rooms').delete().eq('id', room.id).select());
  assert.equal(d.length, 1);
  assert.equal(ok(await Sophie.sb.from('gifts').select('*').eq('room_id', room.id)).length, 0);
});

test('Le créateur seul qui quitte son salon le supprime ; sinon le salon est transmis', async () => {
  const { Sophie, Thomas } = users;
  const solo = ok(await Sophie.sb.rpc('create_room', { p_name: 'Solo' }));
  ok(await Sophie.sb.rpc('leave_room', { p_room: solo.id }));
  assert.equal(ok(await Sophie.sb.from('rooms').select('*').eq('id', solo.id)).length, 0);

  const duo = ok(await Sophie.sb.rpc('create_room', { p_name: 'Duo' }));
  ok(await Thomas.sb.rpc('join_room', { p_code: duo.invite_code }));
  ok(await Sophie.sb.rpc('leave_room', { p_room: duo.id }));
  assert.equal(ok(await Thomas.sb.from('rooms').select('owner_id').eq('id', duo.id).single()).owner_id, Thomas.id);
  ok(await Thomas.sb.from('rooms').delete().eq('id', duo.id));
});
