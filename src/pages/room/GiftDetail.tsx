import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useDeleteGift, useRoomGifts, useRoomReservations } from '../../lib/api';
import { useImageUrls } from '../../lib/images';
import { categoryOf, PRIORITIES } from '../../lib/categories';
import { formatPrice, hostOf } from '../../lib/format';
import { appUrl, shareOrCopy } from '../../lib/share';
import { errorMessage } from '../../lib/errors';
import { useToast } from '../../lib/toast';
import { GiftVisual } from '../../components/GiftCard';
import { GiftForm } from '../../components/GiftForm';
import { ReservationControls } from '../../components/Reservation';
import { Confirm } from '../../components/Sheet';
import { Icon } from '../../components/Icon';
import { Avatar } from '../../components/Avatar';
import { Empty, SecretNote, Spinner, TopBar, useDocumentTitle } from '../../components/ui';
import { useRoomCtx } from './RoomLayout';

export function GiftDetail() {
  const { giftId = '' } = useParams();
  const { room, me, profiles } = useRoomCtx();
  const navigate = useNavigate();
  const toast = useToast();
  const { data: gifts, isLoading } = useRoomGifts(room.id);
  const { data: res } = useRoomReservations(room.id);
  const del = useDeleteGift(room.id);
  const gift = gifts?.find((g) => g.id === giftId);
  const { data: urls } = useImageUrls([gift?.image_path]);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  useDocumentTitle(gift?.title);

  if (isLoading) return <Spinner />;
  if (!gift) {
    return (
      <>
        <TopBar back={`/salon/${room.id}`} title={room.name} />
        <main className="container page">
          <Empty icon="🎈" title="Ce cadeau n'existe plus">
            <p className="muted">Il a peut-être été retiré de la liste.</p>
            <Link to={`/salon/${room.id}`} className="btn btn--primary">Retour au salon</Link>
          </Empty>
        </main>
      </>
    );
  }

  const mine = gift.owner_id === me;
  const owner = profiles[gift.owner_id];
  const backTo = mine ? `/salon/${room.id}/ma-liste` : `/salon/${room.id}/membre/${gift.owner_id}`;
  const cat = categoryOf(gift.category);
  const prio = gift.priority ? PRIORITIES[gift.priority] : null;
  const imageUrl = gift.image_path ? urls?.[gift.image_path] : undefined;

  const share = async () => {
    const r = await shareOrCopy({ title: gift.title, url: appUrl(`/salon/${room.id}/cadeau/${gift.id}`) });
    if (r === 'copied') toast('Lien du cadeau copié (visible uniquement par les membres du salon)', 'success');
    if (r === 'failed') toast('Copie impossible', 'error');
  };

  const rows: [string, string | null][] = [
    ['Description', gift.description],
    ['Taille, couleur, modèle', gift.details],
    ['Préférences', gift.preferences],
    ['Commentaire', gift.notes],
  ];

  return (
    <>
      <TopBar back={backTo} title={mine ? 'Ma liste' : `Liste de ${owner?.display_name ?? ''}`} right={
        <button className="icon-btn" onClick={share} aria-label="Copier le lien du cadeau"><Icon name="link" /></button>
      } />
      <main className="container page" style={{ maxWidth: 640 }}>
        <div className="gift-detail__media">
          <GiftVisual gift={gift} imageUrl={imageUrl} />
        </div>

        <div className="stack" style={{ gap: 10 }}>
          <div className="row small muted">
            <Avatar profile={owner} size="sm" />
            <span>{mine ? 'Dans votre liste' : `Dans la liste de ${owner?.display_name ?? ''}`}</span>
          </div>
          <h1 data-testid="gift-title">{gift.title}</h1>
          <div className="gift-card__meta">
            {gift.price != null && <span className="chip chip--price">{formatPrice(gift.price)}</span>}
            {prio && <span className="chip chip--heart">{'♥'.repeat(prio.hearts)} {prio.label}</span>}
            {cat && <span className="chip">{cat.emoji} {cat.label}</span>}
          </div>
        </div>

        {!mine && (
          <div className="card reserve-panel" data-testid="reserve-panel">
            <ReservationControls gift={gift} reservation={res?.[gift.id]} me={me} profiles={profiles} ownerName={owner?.display_name ?? ''} />
          </div>
        )}

        {gift.url && (
          <a className="btn btn--ghost btn--block" href={gift.url} target="_blank" rel="noopener noreferrer nofollow">
            <Icon name="external" size={18} /> Voir sur {hostOf(gift.url) || 'le site'}
          </a>
        )}

        {rows.some(([, v]) => v) && (
          <dl className="card card--pad info-list" style={{ margin: 0 }}>
            {rows.filter(([, v]) => v).map(([k, v]) => (
              <div key={k} className="info-row">
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        )}

        {mine && (
          <>
            <SecretNote>Personne ne vous dira si ce cadeau a été réservé. Vous pouvez le modifier ou le retirer à tout moment.</SecretNote>
            <div className="two-cols">
              <button className="btn btn--dark" onClick={() => setEditing(true)}><Icon name="edit" size={18} /> Modifier</button>
              <button className="btn btn--danger" onClick={() => setDeleting(true)}><Icon name="trash" size={18} /> Supprimer</button>
            </div>
          </>
        )}
        <p className="tiny muted center">Ajouté le {new Date(gift.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
      </main>

      {editing && <GiftForm roomId={room.id} me={me} gift={gift} imageUrl={imageUrl} onClose={() => setEditing(false)} />}
      {deleting && (
        <Confirm
          title="Supprimer ce cadeau ?"
          message={<p>« {gift.title} » sera retiré de votre liste. Cette action est définitive.</p>}
          confirmLabel="Supprimer"
          tone="danger"
          onClose={() => setDeleting(false)}
          onConfirm={async () => {
            try {
              await del.mutateAsync(gift);
              toast('Cadeau supprimé', 'success');
              navigate(`/salon/${room.id}/ma-liste`, { replace: true });
            } catch (e) {
              toast(errorMessage(e), 'error');
              setDeleting(false);
            }
          }}
        />
      )}
    </>
  );
}
