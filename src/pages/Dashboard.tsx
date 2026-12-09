import { useState } from 'react';
import { Link } from 'react-router';
import { useMe } from '../lib/auth';
import { useMyGiftCounts, useMyReservations, useMyRooms, useProfile } from '../lib/api';
import { formatEventDate, formatPrice, plural } from '../lib/format';
import { AvatarStack } from '../components/Avatar';
import { Logo } from '../components/Logo';
import { Icon } from '../components/Icon';
import { Empty, useDocumentTitle } from '../components/ui';
import { CreateRoomSheet, JoinRoomSheet } from '../components/RoomSheets';

function greeting() {
  const h = new Date().getHours();
  return h < 5 || h >= 18 ? 'Bonsoir' : 'Bonjour';
}

export function Dashboard() {
  useDocumentTitle('Mes salons');
  const me = useMe();
  const { data: profile } = useProfile(me);
  const { data: rooms, isLoading } = useMyRooms();
  const { data: counts } = useMyGiftCounts(me);
  const { data: res } = useMyReservations(me);
  const [sheet, setSheet] = useState<null | 'create' | 'join'>(null);

  const toBuy = res?.filter((r) => r.status === 'reserved') ?? [];
  const bought = res?.filter((r) => r.status === 'purchased') ?? [];
  const budget = (res ?? []).reduce((s, r) => s + (r.gift.price ?? 0), 0);

  return (
    <>
      <header className="container row row--between" style={{ paddingTop: 'max(14px, env(safe-area-inset-top))' }}>
        <Logo />
        <Link to="/profil" className="icon-btn" aria-label="Profil"><Icon name="settings" /></Link>
      </header>
      <main className="container page">
        <div className="page-head">
          <span className="eyebrow">{greeting()}{profile ? ` ${profile.display_name}` : ''}</span>
          <h1>Mes salons</h1>
        </div>

        <div className="two-cols">
          <button className="btn btn--primary" onClick={() => setSheet('create')}><Icon name="plus" size={19} /> Créer</button>
          <button className="btn btn--ghost" onClick={() => setSheet('join')}><Icon name="key" size={19} /> Rejoindre</button>
        </div>

        {isLoading ? (
          <div className="stack">{[0, 1].map((i) => <div key={i} className="skeleton" style={{ height: 92 }} />)}</div>
        ) : !rooms?.length ? (
          <Empty icon="🎁" title="Aucun salon pour l'instant">
            <p className="muted">Créez un salon pour votre famille ou vos amis, ou rejoignez-en un avec un code d'invitation.</p>
          </Empty>
        ) : (
          <div className="grid grid--2">
            {rooms.map((r) => (
              <Link key={r.id} to={`/salon/${r.id}`} className="card card--link room-card" data-testid="room-card">
                <span className="room-card__emoji" aria-hidden="true">{r.emoji}</span>
                <div className="grow stack" style={{ gap: 4 }}>
                  <span className="room-card__name">{r.name}</span>
                  <span className="small muted">
                    {plural(r.member_count, 'membre', 'membres')} · {plural(counts?.[r.id] ?? 0, 'envie', 'envies')} dans ma liste
                  </span>
                  {r.event_date && <span className="tiny" style={{ color: 'var(--ruban-dark)', fontWeight: 700 }}>{formatEventDate(r.event_date)}</span>}
                </div>
                <AvatarStack profiles={r.members} max={3} />
              </Link>
            ))}
          </div>
        )}

        {!!rooms?.length && (
          <section className="stack">
            <div className="section-title"><h2>Raccourcis</h2></div>
            <div className="card">
              {rooms.map((r) => (
                <Link key={r.id} to={`/salon/${r.id}/ma-liste`} className="menu-item">
                  <span aria-hidden="true">{r.emoji}</span>
                  <span className="grow">Ma liste · {r.name}</span>
                  <span className="chip">{counts?.[r.id] ?? 0}</span>
                </Link>
              ))}
              <Link to="/reservations" className="menu-item">
                <span aria-hidden="true">🛍️</span>
                <span className="grow">
                  Mes cadeaux à offrir
                  {!!res?.length && <span className="small muted"> · {toBuy.length} à acheter, {bought.length} acheté{bought.length > 1 ? 's' : ''}{budget > 0 ? ` · ${formatPrice(budget)}` : ''}</span>}
                </span>
                <Icon name="back" size={18} className="flip" />
              </Link>
            </div>
          </section>
        )}
      </main>
      {sheet === 'create' && <CreateRoomSheet onClose={() => setSheet(null)} />}
      {sheet === 'join' && <JoinRoomSheet onClose={() => setSheet(null)} />}
    </>
  );
}
