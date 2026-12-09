import { useMemo, useState } from 'react';
import { useReorderGifts, useRoomGifts } from '../../lib/api';
import { useImageUrls } from '../../lib/images';
import { CATEGORIES } from '../../lib/categories';
import { plural } from '../../lib/format';
import { errorMessage } from '../../lib/errors';
import { useToast } from '../../lib/toast';
import { GiftCard } from '../../components/GiftCard';
import { GiftForm } from '../../components/GiftForm';
import { Icon } from '../../components/Icon';
import { Empty, SecretNote, Spinner, TopBar, useDocumentTitle } from '../../components/ui';
import { useRoomCtx } from './RoomLayout';

/**
 * ESPACE A — Ma liste.
 * Aucune information de réservation n'est demandée ni affichée ici : la base
 * ne la renverrait de toute façon jamais au propriétaire.
 */
export function MyList() {
  const { room, me } = useRoomCtx();
  useDocumentTitle(`Ma liste · ${room.name}`);
  const { data: all, isLoading } = useRoomGifts(room.id);
  const reorder = useReorderGifts(room.id);
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [cat, setCat] = useState<string | null>(null);

  const mine = useMemo(() => (all ?? []).filter((g) => g.owner_id === me).sort((a, b) => a.position - b.position), [all, me]);
  const shown = cat ? mine.filter((g) => g.category === cat) : mine;
  const usedCats = CATEGORIES.filter((c) => mine.some((g) => g.category === c.id));
  const { data: urls } = useImageUrls(mine.map((g) => g.image_path));

  const move = (index: number, delta: number) => {
    const ids = mine.map((g) => g.id);
    const j = index + delta;
    if (j < 0 || j >= ids.length) return;
    [ids[index], ids[j]] = [ids[j], ids[index]];
    reorder.mutate(ids, { onError: (e) => toast(errorMessage(e), 'error') });
  };

  return (
    <>
      <TopBar back={`/salon/${room.id}`} title={room.name} right={
        mine.length > 1 ? (
          <button className="icon-btn" onClick={() => { setReordering((r) => !r); setCat(null); }} aria-pressed={reordering}
            aria-label={reordering ? 'Terminer la réorganisation' : 'Réorganiser ma liste'}>
            <Icon name={reordering ? 'check' : 'reorder'} />
          </button>
        ) : undefined
      } />
      <main className="container container--wide page">
        <div className="page-head">
          <span className="eyebrow">{room.emoji} {room.name}</span>
          <div className="row row--between row--wrap">
            <h1>Ma liste</h1>
            <span className="chip" data-testid="my-count">{plural(mine.length, 'cadeau', 'cadeaux')}</span>
          </div>
        </div>

        <SecretNote>
          Ici, vous voyez votre liste exactement comme vous l'avez écrite. Ce que les autres réservent reste secret : même nous, on ne vous le dira pas.
        </SecretNote>

        {!reordering && (
          <button className="btn btn--primary btn--block" onClick={() => setAdding(true)} data-testid="add-gift">
            <Icon name="plus" size={19} /> Ajouter une envie
          </button>
        )}

        {isLoading ? <Spinner /> : !mine.length ? (
          <Empty icon="✍️" title="Votre liste est vide">
            <p className="muted">Un simple mot suffit : « Un livre », « Une surprise ! »… Vous pourrez toujours ajouter des détails plus tard.</p>
          </Empty>
        ) : reordering ? (
          <div className="stack" style={{ gap: 8 }}>
            <p className="small muted">Utilisez les flèches pour changer l'ordre de vos envies. Les autres verront votre liste dans cet ordre.</p>
            {mine.map((g, i) => (
              <div key={g.id} className="card reorder-item">
                <span className="reorder-item__thumb">
                  {g.image_path && urls?.[g.image_path] ? <img src={urls[g.image_path]} alt="" /> : '🎁'}
                </span>
                <span className="reorder-item__title">{g.title}</span>
                <button className="icon-btn icon-btn--sm" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Monter « ${g.title} »`}><Icon name="up" size={18} /></button>
                <button className="icon-btn icon-btn--sm" onClick={() => move(i, 1)} disabled={i === mine.length - 1} aria-label={`Descendre « ${g.title} »`}><Icon name="down" size={18} /></button>
              </div>
            ))}
            <button className="btn btn--dark btn--block" onClick={() => setReordering(false)}>Terminé</button>
          </div>
        ) : (
          <>
            {usedCats.length > 1 && (
              <div className="chips-scroll" role="toolbar" aria-label="Filtrer par catégorie">
                <button className="filter-chip" aria-pressed={!cat} onClick={() => setCat(null)}>Tout</button>
                {usedCats.map((c) => (
                  <button key={c.id} className="filter-chip" aria-pressed={cat === c.id} onClick={() => setCat(cat === c.id ? null : c.id)}>{c.emoji} {c.label}</button>
                ))}
              </div>
            )}
            <div className="grid grid--3">
              {shown.map((g) => (
                <GiftCard key={g.id} gift={g} imageUrl={g.image_path ? urls?.[g.image_path] : undefined}
                  href={`/salon/${room.id}/cadeau/${g.id}`} me={me} mode="owner" />
              ))}
            </div>
          </>
        )}
      </main>
      {adding && <GiftForm roomId={room.id} me={me} onClose={() => setAdding(false)} />}
    </>
  );
}
