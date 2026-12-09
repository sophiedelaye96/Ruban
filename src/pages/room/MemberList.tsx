import { useMemo, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { useRoomGifts, useRoomReservations } from '../../lib/api';
import { useImageUrls } from '../../lib/images';
import { CATEGORIES } from '../../lib/categories';
import { plural } from '../../lib/format';
import { Avatar } from '../../components/Avatar';
import { GiftCard } from '../../components/GiftCard';
import { Empty, Spinner, TopBar, useDocumentTitle } from '../../components/ui';
import { useRoomCtx } from './RoomLayout';

/** ESPACE B — la liste d'un autre membre, avec la disponibilité de chaque cadeau. */
export function MemberList() {
  const { userId = '' } = useParams();
  const { room, me, profiles } = useRoomCtx();
  const member = room.members.find((m) => m.user_id === userId);
  useDocumentTitle(member ? `Liste de ${member.profile.display_name}` : room.name);
  const { data: all, isLoading } = useRoomGifts(room.id);
  const { data: res } = useRoomReservations(room.id);
  const [filter, setFilter] = useState<'all' | 'free' | string>('all');

  const list = useMemo(() => (all ?? []).filter((g) => g.owner_id === userId).sort((a, b) => a.position - b.position), [all, userId]);
  const { data: urls } = useImageUrls(list.map((g) => g.image_path));

  if (userId === me) return <Navigate to={`/salon/${room.id}/ma-liste`} replace />;
  if (!member) {
    return (
      <>
        <TopBar back={`/salon/${room.id}`} title={room.name} />
        <main className="container page">
          <Empty icon="🙈" title="Membre introuvable">
            <p className="muted">Cette personne ne fait plus partie du salon.</p>
            <Link to={`/salon/${room.id}`} className="btn btn--primary">Retour au salon</Link>
          </Empty>
        </main>
      </>
    );
  }

  const name = member.profile.display_name;
  const free = list.filter((g) => !res?.[g.id]).length;
  const usedCats = CATEGORIES.filter((c) => list.some((g) => g.category === c.id));
  const shown = list.filter((g) => (filter === 'all' ? true : filter === 'free' ? !res?.[g.id] : g.category === filter));

  return (
    <>
      <TopBar back={`/salon/${room.id}`} title={room.name} />
      <main className="container container--wide page">
        <div className="row" style={{ gap: 14 }}>
          <Avatar profile={member.profile} size="lg" />
          <div className="stack grow" style={{ gap: 4 }}>
            <span className="eyebrow">Liste de</span>
            <h1>{name}</h1>
            <span className="small muted" data-testid="member-stats">
              {plural(list.length, 'cadeau', 'cadeaux')} · {plural(free, 'disponible', 'disponibles')}
            </span>
          </div>
        </div>

        {list.length > 0 && (
          <div className="chips-scroll" role="toolbar" aria-label="Filtrer">
            <button className="filter-chip" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>Tout</button>
            <button className="filter-chip" aria-pressed={filter === 'free'} onClick={() => setFilter('free')}>Disponibles</button>
            {usedCats.map((c) => (
              <button key={c.id} className="filter-chip" aria-pressed={filter === c.id} onClick={() => setFilter(filter === c.id ? 'all' : c.id)}>{c.emoji} {c.label}</button>
            ))}
          </div>
        )}

        {isLoading ? <Spinner /> : !list.length ? (
          <Empty icon="🕊️" title={`${name} n'a encore rien ajouté`}>
            <p className="muted">Revenez un peu plus tard : sa liste se mettra à jour automatiquement.</p>
          </Empty>
        ) : !shown.length ? (
          <p className="muted center">Aucun cadeau ne correspond à ce filtre.</p>
        ) : (
          <div className="grid grid--3">
            {shown.map((g) => (
              <GiftCard key={g.id} gift={g} imageUrl={g.image_path ? urls?.[g.image_path] : undefined}
                href={`/salon/${room.id}/cadeau/${g.id}`} me={me} mode="viewer" reservation={res?.[g.id]} profiles={profiles} ownerName={name} />
            ))}
          </div>
        )}
      </main>
    </>
  );
}
