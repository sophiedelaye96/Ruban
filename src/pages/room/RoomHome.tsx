import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useRoomGifts, useRoomReservations } from '../../lib/api';
import { useImageUrls } from '../../lib/images';
import { categoryOf } from '../../lib/categories';
import { formatEventDate, normalize, plural } from '../../lib/format';
import { Avatar } from '../../components/Avatar';
import { Icon } from '../../components/Icon';
import { InviteSheet } from '../../components/RoomSheets';
import { Empty, SearchInput, TopBar, useDocumentTitle } from '../../components/ui';
import { useRoomCtx } from './RoomLayout';

export function RoomHome() {
  const { room, me, profiles } = useRoomCtx();
  useDocumentTitle(room.name);
  const [params, setParams] = useSearchParams();
  const [inviteOpen, setInviteOpen] = useState(params.get('inviter') === '1');
  const [q, setQ] = useState('');
  const { data: gifts } = useRoomGifts(room.id);
  const { data: res } = useRoomReservations(room.id);

  const others = room.members.filter((m) => m.user_id !== me);
  const myCount = gifts?.filter((g) => g.owner_id === me).length ?? 0;
  const stats = (uid: string) => {
    const list = gifts?.filter((g) => g.owner_id === uid) ?? [];
    return { total: list.length, free: list.filter((g) => !res?.[g.id]).length };
  };

  const query = normalize(q.trim());
  const results = useMemo(() => {
    if (!query) return null;
    const members = room.members.filter((m) => normalize(m.profile.display_name).includes(query));
    const items = (gifts ?? []).filter((g) =>
      normalize([g.title, g.description, g.details, g.preferences, categoryOf(g.category)?.label].filter(Boolean).join(' ')).includes(query),
    );
    return { members, items };
  }, [query, gifts, room.members]);
  const { data: urls } = useImageUrls(results?.items.map((g) => g.image_path) ?? []);

  const closeInvite = () => {
    setInviteOpen(false);
    if (params.has('inviter')) setParams({}, { replace: true });
  };

  return (
    <>
      <TopBar back="/" title={room.name} right={
        <Link to={`/salon/${room.id}/reglages`} className="icon-btn" aria-label="Réglages du salon"><Icon name="settings" /></Link>
      } />
      <main className="container page">
        <section className="room-hero stack" style={{ gap: 14 }}>
          <div className="row" style={{ gap: 14, alignItems: 'flex-start' }}>
            <span className="room-hero__emoji" aria-hidden="true">{room.emoji}</span>
            <div className="grow stack" style={{ gap: 4 }}>
              <h1>{room.name}</h1>
              <span className="muted small">
                {plural(room.members.length, 'membre', 'membres')}
                {room.event_date ? ` · ${formatEventDate(room.event_date)}` : ''}
              </span>
            </div>
          </div>
          <div className="row">
            <button className="btn btn--glass btn--sm" onClick={() => setInviteOpen(true)}><Icon name="users" size={17} /> Inviter</button>
            <Link className="btn btn--glass btn--sm" to={`/salon/${room.id}/reglages`}><Icon name="settings" size={17} /> Gérer</Link>
          </div>
        </section>

        <SearchInput value={q} onChange={setQ} placeholder="Rechercher un membre ou un cadeau" />

        {results ? (
          <section className="search-results" aria-live="polite">
            {!results.members.length && !results.items.length && <p className="muted center">Aucun résultat pour « {q} ».</p>}
            {results.members.map((m) => (
              <Link key={m.user_id} className="card card--link result-item"
                to={m.user_id === me ? `/salon/${room.id}/ma-liste` : `/salon/${room.id}/membre/${m.user_id}`}>
                <Avatar profile={m.profile} />
                <strong className="grow">{m.user_id === me ? 'Ma liste' : m.profile.display_name}</strong>
              </Link>
            ))}
            {results.items.map((g) => (
              <Link key={g.id} className="card card--link result-item" to={`/salon/${room.id}/cadeau/${g.id}`}>
                <span className="result-item__thumb">
                  {g.image_path && urls?.[g.image_path] ? <img src={urls[g.image_path]} alt="" /> : categoryOf(g.category)?.emoji ?? '🎁'}
                </span>
                <span className="grow">
                  <strong>{g.title}</strong>
                  <span className="small muted" style={{ display: 'block' }}>
                    {g.owner_id === me ? 'Ma liste' : `Liste de ${profiles[g.owner_id]?.display_name ?? ''}`}
                  </span>
                </span>
              </Link>
            ))}
          </section>
        ) : (
          <>
            <Link to={`/salon/${room.id}/ma-liste`} className="card card--link mylist-card" data-testid="my-list-link">
              <span className="mylist-card__icon"><Icon name="gift" size={26} /></span>
              <span className="grow stack" style={{ gap: 2 }}>
                <strong style={{ fontFamily: 'var(--font-display)', fontSize: '1.2rem' }}>Ma liste</strong>
                <span className="small muted">{myCount ? plural(myCount, 'envie', 'envies') : 'Ajoutez vos premières envies'}</span>
              </span>
              <Icon name="back" size={20} className="flip" />
            </Link>

            <section className="stack">
              <div className="section-title">
                <h2>Les listes des autres</h2>
                <span className="small muted">{others.length}</span>
              </div>
              {!others.length ? (
                <Empty icon="💌" title="Vous êtes seul·e ici pour l'instant">
                  <p className="muted">Invitez vos proches avec le code du salon pour découvrir leurs envies.</p>
                  <button className="btn btn--primary" onClick={() => setInviteOpen(true)}>Inviter</button>
                </Empty>
              ) : (
                <div className="grid grid--2">
                  {others.map((m) => {
                    const s = stats(m.user_id);
                    return (
                      <Link key={m.user_id} to={`/salon/${room.id}/membre/${m.user_id}`} className="card card--link member-card" data-testid="member-card">
                        <Avatar profile={m.profile} />
                        <span className="grow stack" style={{ gap: 1 }}>
                          <span className="member-card__name">
                            {m.profile.display_name}
                            {m.user_id === room.owner_id && <span title="Créateur du salon" style={{ color: 'var(--or)', marginLeft: 6 }}><Icon name="crown" size={14} /></span>}
                          </span>
                          <span className="small muted">
                            {s.total ? `${plural(s.total, 'idée', 'idées')} · ${plural(s.free, 'disponible', 'disponibles')}` : 'Liste vide pour le moment'}
                          </span>
                        </span>
                        <Icon name="back" size={18} className="flip" />
                      </Link>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </main>
      {inviteOpen && <InviteSheet room={room} onClose={closeInvite} />}
    </>
  );
}
