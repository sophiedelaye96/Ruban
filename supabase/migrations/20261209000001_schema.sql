-- =============================================================================
-- Ruban : listes de cadeaux collaboratives
-- Schéma, règles de sécurité (Row Level Security) et fonctions serveur.
--
-- RÈGLE FONDAMENTALE : le propriétaire d'un cadeau ne peut JAMAIS connaître
-- l'état de réservation de ses propres cadeaux. Cette règle est appliquée ICI,
-- dans la base de données, et non dans l'interface :
--   * les réservations vivent dans une table séparée (public.reservations) ;
--   * la politique de lecture de cette table exclut toute ligne dont
--     gift_owner_id = l'utilisateur connecté ;
--   * aucune écriture directe n'est autorisée : réserver / acheter / annuler
--     passe par des fonctions qui vérifient d'abord que l'appelant n'est pas
--     le propriétaire, avant toute autre vérification (aucune réponse
--     différente selon l'état du cadeau) ;
--   * la table des réservations n'est PAS publiée en temps réel (Realtime),
--     pour qu'aucun événement ne puisse fuiter vers le propriétaire.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  display_name  text not null check (char_length(btrim(display_name)) between 1 and 40),
  avatar_color  text not null default 'corail'
                check (avatar_color in ('corail','sauge','prune','ocre','ciel','rose','sapin','sable')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table public.rooms (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(btrim(name)) between 1 and 60),
  emoji        text not null default '🎁' check (char_length(emoji) between 1 and 16),
  event_date   date,
  owner_id     uuid not null references public.profiles (id) on delete cascade,
  invite_code  text not null unique check (invite_code ~ '^[A-Z2-9]{8}$'),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table public.room_members (
  room_id    uuid not null references public.rooms (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  joined_at  timestamptz not null default now(),
  primary key (room_id, user_id)
);
create index room_members_user_idx on public.room_members (user_id);

create table public.gifts (
  id           uuid primary key default gen_random_uuid(),
  room_id      uuid not null,
  owner_id     uuid not null,
  title        text not null check (char_length(btrim(title)) between 1 and 140),
  description  text check (char_length(description) <= 2000),
  url          text check (char_length(url) <= 2000 and url ~* '^https?://'),
  image_path   text check (char_length(image_path) <= 300),
  price        numeric(10,2) check (price >= 0 and price < 100000000),
  category     text check (category in ('livres','mode','beaute','high-tech','maison','cuisine',
                                         'jeux','sport','experiences','enfants','musique','autre')),
  details      text check (char_length(details) <= 500),    -- taille, couleur, modèle, référence
  preferences  text check (char_length(preferences) <= 1000),
  notes        text check (char_length(notes) <= 1000),
  priority     smallint check (priority between 1 and 3), -- 1 envie, 2 grande envie, 3 rêve absolu
  position     integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  -- Quitter un salon supprime la liste de la personne dans ce salon.
  foreign key (room_id, owner_id) references public.room_members (room_id, user_id) on delete cascade,
  unique (id, room_id, owner_id)
);
create index gifts_room_owner_idx on public.gifts (room_id, owner_id, position);

create table public.reservations (
  -- Clé primaire = cadeau : un cadeau ne peut être réservé que par UNE personne,
  -- garanti par la base même en cas de clics simultanés.
  gift_id        uuid primary key,
  room_id        uuid not null,
  gift_owner_id  uuid not null,
  reserver_id    uuid not null,
  status         text not null default 'reserved' check (status in ('reserved','purchased')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (reserver_id <> gift_owner_id),
  -- Cohérence garantie : (cadeau, salon, propriétaire) doit exister tel quel.
  foreign key (gift_id, room_id, gift_owner_id) references public.gifts (id, room_id, owner_id) on delete cascade,
  -- Quitter un salon annule ses réservations dans ce salon.
  foreign key (room_id, reserver_id) references public.room_members (room_id, user_id) on delete cascade
);
create index reservations_room_idx on public.reservations (room_id);
create index reservations_reserver_idx on public.reservations (reserver_id);

-- ---------------------------------------------------------------------------
-- Déclencheurs utilitaires
-- ---------------------------------------------------------------------------

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
create trigger rooms_touch before update on public.rooms for each row execute function public.touch_updated_at();
create trigger gifts_touch before update on public.gifts for each row execute function public.touch_updated_at();
create trigger reservations_touch before update on public.reservations for each row execute function public.touch_updated_at();

-- Nouveau compte → profil (le pseudonyme vient des métadonnées d'inscription)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := btrim(coalesce(new.raw_user_meta_data ->> 'display_name', ''));
begin
  if v_name = '' then
    v_name := split_part(coalesce(new.email, 'Invité'), '@', 1);
  end if;
  insert into public.profiles (id, display_name, avatar_color)
  values (
    new.id,
    left(v_name, 40),
    (array['corail','sauge','prune','ocre','ciel','rose','sapin','sable'])[1 + floor(random() * 8)::int]
  );
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Nouveau cadeau → placé en fin de liste ; propriétaire et salon immuables
create or replace function public.gifts_before_write() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    select coalesce(max(g.position), 0) + 1 into new.position
      from public.gifts g where g.room_id = new.room_id and g.owner_id = new.owner_id;
  elsif new.room_id <> old.room_id or new.owner_id <> old.owner_id then
    raise exception 'Le salon et le propriétaire d''un cadeau ne peuvent pas changer';
  end if;
  return new;
end $$;

create trigger gifts_before_write before insert or update on public.gifts
  for each row execute function public.gifts_before_write();

-- ---------------------------------------------------------------------------
-- Fonctions d'aide aux règles de sécurité
-- (security definer : évite la récursion des politiques sur room_members)
-- ---------------------------------------------------------------------------

create or replace function public.is_room_member(p_room uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.room_members m
    where m.room_id = p_room and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.shares_room_with(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.room_members a
    join public.room_members b on b.room_id = a.room_id
    where a.user_id = (select auth.uid()) and b.user_id = p_user
  );
$$;

-- Pour le stockage : chemin « <salon>/<utilisateur>/<fichier> »
create or replace function public.can_read_gift_image(p_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  v_room uuid;
begin
  begin
    v_room := (split_part(p_name, '/', 1))::uuid;
  exception when others then
    return false;
  end;
  return public.is_room_member(v_room);
end $$;

create or replace function public.can_write_gift_image(p_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return split_part(p_name, '/', 2) = (select auth.uid())::text
     and public.can_read_gift_image(p_name);
end $$;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.profiles     enable row level security;
alter table public.rooms        enable row level security;
alter table public.room_members enable row level security;
alter table public.gifts        enable row level security;
alter table public.reservations enable row level security;

-- Aucun accès anonyme, aucun droit implicite : on repart de zéro.
revoke all on public.profiles, public.rooms, public.room_members, public.gifts, public.reservations
  from anon, authenticated, public;

-- Profils : je vois le mien et ceux des personnes avec qui je partage un salon.
grant select on public.profiles to authenticated;
grant update (display_name, avatar_color) on public.profiles to authenticated;
create policy "profils visibles" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.shares_room_with(id));
create policy "mon profil" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Salons : visibles uniquement par leurs membres ; modifiables / supprimables par le créateur.
grant select, delete on public.rooms to authenticated;
grant update (name, emoji, event_date) on public.rooms to authenticated;
create policy "membres" on public.rooms for select to authenticated
  using (public.is_room_member(id));
create policy "créateur modifie" on public.rooms for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "créateur supprime" on public.rooms for delete to authenticated
  using (owner_id = (select auth.uid()));

-- Membres : visibles par les membres du même salon (entrées / sorties via fonctions).
grant select on public.room_members to authenticated;
create policy "membres" on public.room_members for select to authenticated
  using (public.is_room_member(room_id));

-- Cadeaux : visibles par les membres du salon ; seul le propriétaire écrit.
grant select, insert, delete on public.gifts to authenticated;
grant update (title, description, url, image_path, price, category, details, preferences, notes, priority, position)
  on public.gifts to authenticated;
create policy "membres lisent" on public.gifts for select to authenticated
  using (public.is_room_member(room_id));
create policy "propriétaire ajoute" on public.gifts for insert to authenticated
  with check (owner_id = (select auth.uid()) and public.is_room_member(room_id));
create policy "propriétaire modifie" on public.gifts for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "propriétaire supprime" on public.gifts for delete to authenticated
  using (owner_id = (select auth.uid()));

-- Réservations : LE point critique.
-- Visibles par les membres du salon, SAUF par le propriétaire du cadeau.
-- Aucune écriture directe : uniquement via reserve_gift / set_reservation_status / cancel_reservation.
grant select on public.reservations to authenticated;
create policy "jamais le destinataire" on public.reservations for select to authenticated
  using (gift_owner_id <> (select auth.uid()) and public.is_room_member(room_id));

-- ---------------------------------------------------------------------------
-- Fonctions serveur (RPC)
-- ---------------------------------------------------------------------------

create or replace function public.generate_invite_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- sans 0/O/1/I
  code text;
begin
  loop
    code := '';
    for i in 1..8 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.rooms where invite_code = code);
  end loop;
  return code;
end $$;

create or replace function public.require_user() returns uuid
language plpgsql stable set search_path = '' as $$
declare
  v uuid := (select auth.uid());
begin
  if v is null then
    raise exception 'Connexion requise' using errcode = '28000';
  end if;
  return v;
end $$;

-- Créer un salon (le créateur en devient membre)
create or replace function public.create_room(p_name text, p_emoji text default '🎁', p_event_date date default null)
returns public.rooms
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := public.require_user();
  v_room public.rooms;
begin
  insert into public.rooms (name, emoji, event_date, owner_id, invite_code)
  values (btrim(p_name), coalesce(nullif(btrim(p_emoji), ''), '🎁'), p_event_date, v_user, public.generate_invite_code())
  returning * into v_room;
  insert into public.room_members (room_id, user_id) values (v_room.id, v_user);
  return v_room;
end $$;

create or replace function public.normalize_code(p_code text) returns text
language sql immutable set search_path = '' as $$
  select upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
$$;

-- Aperçu d'une invitation (avant de rejoindre) : nom du salon et nombre de membres seulement.
create or replace function public.preview_invite(p_code text)
returns table (room_id uuid, name text, emoji text, member_count bigint, owner_name text, already_member boolean)
language sql stable security definer set search_path = '' as $$
  select r.id, r.name, r.emoji,
         (select count(*) from public.room_members m where m.room_id = r.id),
         (select p.display_name from public.profiles p where p.id = r.owner_id),
         exists (select 1 from public.room_members m where m.room_id = r.id and m.user_id = (select auth.uid()))
  from public.rooms r
  where r.invite_code = public.normalize_code(p_code);
$$;

-- Rejoindre un salon avec son code
create or replace function public.join_room(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := public.require_user();
  v_room uuid;
begin
  select id into v_room from public.rooms where invite_code = public.normalize_code(p_code);
  if v_room is null then
    raise exception 'Code d''invitation invalide' using errcode = 'P0002';
  end if;
  insert into public.room_members (room_id, user_id) values (v_room, v_user)
  on conflict do nothing;
  return v_room;
end $$;

-- Nouveau code d'invitation (l'ancien cesse de fonctionner)
create or replace function public.regenerate_invite_code(p_room uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := public.require_user();
  v_code text := public.generate_invite_code();
begin
  update public.rooms set invite_code = v_code where id = p_room and owner_id = v_user;
  if not found then
    raise exception 'Seul le créateur du salon peut changer le code' using errcode = '42501';
  end if;
  return v_code;
end $$;

-- Quitter un salon. Le créateur qui part transmet le salon au membre le plus ancien ;
-- s'il était seul, le salon est supprimé.
create or replace function public.leave_room(p_room uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := public.require_user();
  v_next uuid;
begin
  if not exists (select 1 from public.room_members where room_id = p_room and user_id = v_user) then
    raise exception 'Vous n''êtes pas membre de ce salon' using errcode = '42501';
  end if;
  if exists (select 1 from public.rooms where id = p_room and owner_id = v_user) then
    select user_id into v_next from public.room_members
      where room_id = p_room and user_id <> v_user order by joined_at, user_id limit 1;
    if v_next is null then
      delete from public.rooms where id = p_room;
      return;
    end if;
    update public.rooms set owner_id = v_next where id = p_room;
  end if;
  delete from public.room_members where room_id = p_room and user_id = v_user;
end $$;

-- Retirer un membre (créateur uniquement)
create or replace function public.remove_member(p_room uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := public.require_user();
begin
  if not exists (select 1 from public.rooms where id = p_room and owner_id = v_user) then
    raise exception 'Seul le créateur du salon peut retirer un membre' using errcode = '42501';
  end if;
  if p_user = v_user then
    raise exception 'Utilisez « Quitter le salon »' using errcode = '22023';
  end if;
  delete from public.room_members where room_id = p_room and user_id = p_user;
end $$;

-- Transmettre le salon à un autre membre (créateur uniquement)
create or replace function public.transfer_room(p_room uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := public.require_user();
begin
  if not exists (select 1 from public.room_members where room_id = p_room and user_id = p_user) then
    raise exception 'Cette personne n''est pas membre du salon' using errcode = '22023';
  end if;
  update public.rooms set owner_id = p_user where id = p_room and owner_id = v_user;
  if not found then
    raise exception 'Seul le créateur du salon peut le transmettre' using errcode = '42501';
  end if;
end $$;

-- Réorganiser MA liste (tableau ordonné des identifiants de mes cadeaux)
create or replace function public.reorder_my_gifts(p_room uuid, p_ids uuid[]) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  v_user uuid := public.require_user();
begin
  update public.gifts g
     set position = o.ord
    from unnest(p_ids) with ordinality as o(id, ord)
   where g.id = o.id and g.room_id = p_room and g.owner_id = v_user;
end $$;

-- Vérifications communes aux actions de réservation.
-- L'ordre compte : on vérifie D'ABORD l'appartenance au salon puis la propriété,
-- avant de regarder l'état de réservation. Le propriétaire reçoit donc toujours
-- la même réponse, quel que soit l'état (réservé ou non) de son cadeau.
create or replace function public.gift_for_reservation(p_gift uuid, p_user uuid) returns public.gifts
language plpgsql stable security definer set search_path = '' as $$
declare
  v_gift public.gifts;
begin
  select * into v_gift from public.gifts where id = p_gift;
  if v_gift.id is null or not exists (
       select 1 from public.room_members where room_id = v_gift.room_id and user_id = p_user) then
    raise exception 'Cadeau introuvable' using errcode = 'P0002';
  end if;
  if v_gift.owner_id = p_user then
    raise exception 'Ce cadeau est dans votre propre liste : la surprise est préservée !' using errcode = '42501';
  end if;
  return v_gift;
end $$;

-- « Je prends ce cadeau ! »
create or replace function public.reserve_gift(p_gift uuid)
returns table (gift_id uuid, status text, reserver_id uuid)
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := public.require_user();
  v_gift public.gifts := public.gift_for_reservation(p_gift, v_user);
begin
  begin
    insert into public.reservations (gift_id, room_id, gift_owner_id, reserver_id, status)
    values (v_gift.id, v_gift.room_id, v_gift.owner_id, v_user, 'reserved');
  exception when unique_violation then
    raise exception 'Trop tard : quelqu''un vient de réserver ce cadeau' using errcode = '23505';
  end;
  return query select v_gift.id, 'reserved'::text, v_user;
end $$;

-- Passer ma réservation à « Acheté » (ou revenir à « Réservé »)
create or replace function public.set_reservation_status(p_gift uuid, p_status text)
returns table (gift_id uuid, status text, reserver_id uuid)
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := public.require_user();
  v_gift public.gifts := public.gift_for_reservation(p_gift, v_user);
begin
  if p_status not in ('reserved', 'purchased') then
    raise exception 'Statut inconnu' using errcode = '22023';
  end if;
  update public.reservations r set status = p_status
   where r.gift_id = v_gift.id and r.reserver_id = v_user;
  if not found then
    raise exception 'Vous n''avez pas réservé ce cadeau' using errcode = '42501';
  end if;
  return query select v_gift.id, p_status, v_user;
end $$;

-- Annuler ma réservation : le cadeau redevient disponible
create or replace function public.cancel_reservation(p_gift uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := public.require_user();
  v_gift public.gifts := public.gift_for_reservation(p_gift, v_user);
begin
  delete from public.reservations r where r.gift_id = v_gift.id and r.reserver_id = v_user;
  if not found then
    raise exception 'Vous n''avez pas réservé ce cadeau' using errcode = '42501';
  end if;
end $$;

-- Supprimer définitivement mon compte
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := public.require_user();
  v_room uuid;
begin
  for v_room in select id from public.rooms where owner_id = v_user loop
    perform public.leave_room(v_room);
  end loop;
  delete from auth.users where id = v_user;
end $$;

-- Droits d'exécution : uniquement les personnes connectées (sauf l'aperçu d'invitation).
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.is_room_member(uuid),
  public.shares_room_with(uuid),
  public.create_room(text, text, date),
  public.preview_invite(text),
  public.join_room(text),
  public.regenerate_invite_code(uuid),
  public.leave_room(uuid),
  public.remove_member(uuid, uuid),
  public.transfer_room(uuid, uuid),
  public.reorder_my_gifts(uuid, uuid[]),
  public.reserve_gift(uuid),
  public.set_reservation_status(uuid, text),
  public.cancel_reservation(uuid),
  public.delete_my_account()
to authenticated;
grant execute on function public.preview_invite(text) to anon;
-- Fonctions internes nécessaires aux politiques et déclencheurs (non sensibles)
grant execute on function public.require_user(), public.normalize_code(text), public.touch_updated_at(),
  public.gifts_before_write(), public.can_read_gift_image(text), public.can_write_gift_image(text)
to authenticated;
grant execute on function public.normalize_code(text) to anon;

alter default privileges in schema public revoke execute on functions from public, anon;

-- ---------------------------------------------------------------------------
-- Stockage des photos (privé : lecture réservée aux membres du salon)
-- Chemin : <id du salon>/<id de l'utilisateur>/<fichier>
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gift-images', 'gift-images', false, 5242880, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "photos : lecture membres" on storage.objects for select to authenticated
  using (bucket_id = 'gift-images' and public.can_read_gift_image(name));
create policy "photos : ajout propriétaire" on storage.objects for insert to authenticated
  with check (bucket_id = 'gift-images' and public.can_write_gift_image(name));
create policy "photos : remplacement propriétaire" on storage.objects for update to authenticated
  using (bucket_id = 'gift-images' and public.can_write_gift_image(name));
create policy "photos : suppression propriétaire" on storage.objects for delete to authenticated
  using (bucket_id = 'gift-images' and split_part(name, '/', 2) = (select auth.uid())::text);
