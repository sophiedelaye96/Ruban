import { Link } from 'react-router';
import { useMe } from '../lib/auth';
import { useMyReservations, useMyRooms, useProfiles } from '../lib/api';
import { useImageUrls } from '../lib/images';
import { categoryOf } from '../lib/categories';
import { formatPrice, plural } from '../lib/format';
import { ReservationControls } from '../components/Reservation';
import { Empty, Spinner, TopBar, useDocumentTitle } from '../components/ui';

/** Les cadeaux que JE me suis engagé·e à offrir, tous salons confondus. */
export function MyReservations() {
  useDocumentTitle('À offrir');
  const me = useMe();
  const { data: res, isLoading } = useMyReservations(me);
  const { data: rooms } = useMyRooms();
  const { data: profiles } = useProfiles();
  const { data: urls } = useImageUrls(res?.map((r) => r.gift.image_path) ?? []);

  const toBuy = res?.filter((r) => r.status === 'reserved') ?? [];
  const bought = res?.filter((r) => r.status === 'purchased') ?? [];
  const budget = (res ?? []).reduce((s, r) => s + (r.gift.price ?? 0), 0);

  const roomOf = (id: string) => rooms?.find((r) => r.id === id);

  const Item = ({ r }: { r: NonNullable<typeof res>[number] }) => {
    const room = roomOf(r.room_id);
    const owner = profiles?.[r.gift_owner_id]?.display_name ?? '';
    return (
      <article className="card card--pad stack" style={{ gap: 12 }} data-testid="my-reservation">
        <Link to={`/salon/${r.room_id}/cadeau/${r.gift_id}`} className="row" style={{ textDecoration: 'none', gap: 14 }}>
          <span className="result-item__thumb" style={{ width: 56, height: 56 }}>
            {r.gift.image_path && urls?.[r.gift.image_path] ? <img src={urls[r.gift.image_path]} alt="" /> : categoryOf(r.gift.category)?.emoji ?? '🎁'}
          </span>
          <span className="grow stack" style={{ gap: 2 }}>
            <strong style={{ fontFamily: 'var(--font-display)', fontSize: '1.08rem' }}>{r.gift.title}</strong>
            <span className="small muted">Pour {owner}{room ? ` · ${room.emoji} ${room.name}` : ''}</span>
          </span>
          {r.gift.price != null && <span className="chip chip--price">{formatPrice(r.gift.price)}</span>}
        </Link>
        <ReservationControls gift={r.gift} reservation={r} me={me} profiles={profiles} ownerName={owner} />
      </article>
    );
  };

  return (
    <>
      <TopBar title="À offrir" />
      <main className="container page">
        <div className="page-head">
          <span className="eyebrow">Mes engagements</span>
          <h1>Cadeaux à offrir</h1>
          {!!res?.length && (
            <p className="muted">
              {plural(toBuy.length, 'à acheter', 'à acheter')} · {plural(bought.length, 'acheté', 'achetés')}
              {budget > 0 ? ` · budget estimé ${formatPrice(budget)}` : ''}
            </p>
          )}
        </div>
        {isLoading ? <Spinner /> : !res?.length ? (
          <Empty icon="🛍️" title="Aucun cadeau réservé">
            <p className="muted">Parcourez les listes de vos proches et choisissez « Je prends ce cadeau ! ». Vos réservations apparaîtront ici.</p>
            <Link to="/" className="btn btn--primary">Voir mes salons</Link>
          </Empty>
        ) : (
          <>
            {toBuy.length > 0 && (
              <section className="stack">
                <div className="section-title"><h2>À acheter</h2></div>
                <div className="grid grid--2">{toBuy.map((r) => <Item key={r.gift_id} r={r} />)}</div>
              </section>
            )}
            {bought.length > 0 && (
              <section className="stack">
                <div className="section-title"><h2>Déjà achetés</h2></div>
                <div className="grid grid--2">{bought.map((r) => <Item key={r.gift_id} r={r} />)}</div>
              </section>
            )}
          </>
        )}
      </main>
    </>
  );
}
