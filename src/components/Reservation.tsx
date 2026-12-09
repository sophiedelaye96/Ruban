import { useState } from 'react';
import type { Gift, Profile, Reservation } from '../lib/types';
import { useReservationAction } from '../lib/api';
import { useToast } from '../lib/toast';
import { errorMessage } from '../lib/errors';
import { Confirm } from './Sheet';
import { Icon } from './Icon';

interface Props {
  gift: Gift;
  reservation: Reservation | undefined;
  me: string;
  profiles: Record<string, Profile> | undefined;
  ownerName: string;
  compact?: boolean;
}

/** Statut + actions de réservation. Jamais affiché pour mes propres cadeaux. */
export function ReservationControls({ gift, reservation, me, profiles, ownerName, compact }: Props) {
  const action = useReservationAction(gift.room_id, me);
  const toast = useToast();
  const [confirm, setConfirm] = useState<null | 'reserve' | 'cancel'>(null);

  if (gift.owner_id === me) return null;

  const run = async (a: 'reserve' | 'purchase' | 'unpurchase' | 'cancel') => {
    try {
      await action.mutateAsync({ giftId: gift.id, action: a });
      const msg = {
        reserve: `C'est noté ! Vous vous occupez de « ${gift.title} ».`,
        purchase: 'Marqué comme acheté. Bravo !',
        unpurchase: 'Repassé en « Réservé ».',
        cancel: 'Réservation annulée : le cadeau est de nouveau disponible.',
      }[a];
      toast(msg, 'success');
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setConfirm(null);
    }
  };

  const mine = reservation?.reserver_id === me;
  const byName = reservation ? (mine ? 'vous' : profiles?.[reservation.reserver_id]?.display_name ?? 'un membre') : '';
  const busy = action.isPending;

  return (
    <>
      {!reservation && (
        <>
          {!compact && <span className="status status--free">Disponible</span>}
          <button type="button" className={`btn btn--block ${compact ? 'btn--take' : 'btn--primary'}`} onClick={() => setConfirm('reserve')} disabled={busy}>
            <Icon name="gift" size={19} /> Je prends ce cadeau !
          </button>
        </>
      )}

      {reservation && !mine && (
        <span className={`status status--${reservation.status}`}>
          {reservation.status === 'purchased' ? 'Acheté' : 'Réservé'} par {byName}
        </span>
      )}

      {reservation && mine && (
        <>
          <span className="status status--mine">
            {reservation.status === 'purchased' ? 'Acheté par vous' : 'Réservé par vous'}
          </span>
          <div className="gift-card__actions">
            {reservation.status === 'reserved' ? (
              <button type="button" className="btn btn--sauge btn--sm" onClick={() => run('purchase')} disabled={busy}>
                <Icon name="check" size={17} /> C'est acheté
              </button>
            ) : (
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => run('unpurchase')} disabled={busy}>
                Pas encore acheté
              </button>
            )}
            <button type="button" className="btn btn--quiet btn--sm" onClick={() => setConfirm('cancel')} disabled={busy}>
              Annuler
            </button>
          </div>
        </>
      )}

      {confirm === 'reserve' && (
        <Confirm
          title="Je prends ce cadeau !"
          message={
            <div className="stack">
              <p>
                Vous vous engagez à offrir <strong>« {gift.title} »</strong> à {ownerName}. Les autres membres verront que vous vous en
                occupez et ne pourront plus le réserver.
              </p>
              <p>🤫 {ownerName} n'en saura rien.</p>
            </div>
          }
          confirmLabel="Oui, je m'en occupe"
          onConfirm={() => run('reserve')}
          onClose={() => setConfirm(null)}
        />
      )}
      {confirm === 'cancel' && (
        <Confirm
          title="Annuler votre réservation ?"
          message={<p>« {gift.title} » redeviendra disponible pour les autres membres du salon.</p>}
          confirmLabel="Annuler la réservation"
          tone="danger"
          onConfirm={() => run('cancel')}
          onClose={() => setConfirm(null)}
        />
      )}
    </>
  );
}
