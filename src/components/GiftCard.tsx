import { Link } from 'react-router';
import type { Gift, Profile, Reservation } from '../lib/types';
import { categoryOf, PRIORITIES } from '../lib/categories';
import { formatPrice, hostOf } from '../lib/format';
import { ReservationControls } from './Reservation';
import { Icon } from './Icon';

interface Props {
  gift: Gift;
  imageUrl?: string;
  href: string;
  me: string;
  /** owner : ma liste (aucune information de réservation) ; viewer : liste d'un autre membre */
  mode: 'owner' | 'viewer';
  reservation?: Reservation;
  profiles?: Record<string, Profile>;
  ownerName?: string;
}

export function GiftVisual({ gift, imageUrl }: { gift: Gift; imageUrl?: string }) {
  if (gift.image_path && imageUrl) return <img src={imageUrl} alt="" loading="lazy" decoding="async" />;
  return <span className="gift-card__placeholder" aria-hidden="true">{categoryOf(gift.category)?.emoji ?? '🎁'}</span>;
}

export function GiftMeta({ gift }: { gift: Gift }) {
  const cat = categoryOf(gift.category);
  const prio = gift.priority ? PRIORITIES[gift.priority] : null;
  if (!cat && !prio && gift.price == null && !gift.url) return null;
  return (
    <div className="gift-card__meta">
      {gift.price != null && <span className="chip chip--price">{formatPrice(gift.price)}</span>}
      {prio && <span className="chip chip--heart" title={prio.label}>{'♥'.repeat(prio.hearts)} {prio.label}</span>}
      {cat && <span className="chip">{cat.emoji} {cat.label}</span>}
      {gift.url && <span className="chip"><Icon name="link" size={13} /> {hostOf(gift.url)}</span>}
    </div>
  );
}

export function GiftCard({ gift, imageUrl, href, me, mode, reservation, profiles, ownerName }: Props) {
  const taken = mode === 'viewer' && reservation && reservation.reserver_id !== me;
  const hasMedia = !!gift.image_path;
  return (
    <article className={`card gift-card${taken ? ' gift-card--taken' : ''}${hasMedia ? '' : ' gift-card--compact'}`} data-testid="gift-card">
      <div className="gift-card__media">
        <GiftVisual gift={gift} imageUrl={imageUrl} />
      </div>
      <div className="gift-card__body">
        <h3 className="gift-card__title">
          <Link to={href}>{gift.title}</Link>
        </h3>
        {gift.description && <p className="gift-card__desc">{gift.description}</p>}
        <GiftMeta gift={gift} />
        {mode === 'viewer' && (
          <div className="gift-card__foot">
            <ReservationControls gift={gift} reservation={reservation} me={me} profiles={profiles} ownerName={ownerName ?? ''} compact />
          </div>
        )}
      </div>
    </article>
  );
}
