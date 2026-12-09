import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { roomRpc, useRoomAction, useUpdateRoom } from '../../lib/api';
import { ROOM_EMOJIS } from '../../lib/categories';
import { errorMessage } from '../../lib/errors';
import { useToast } from '../../lib/toast';
import type { Member } from '../../lib/types';
import { Avatar } from '../../components/Avatar';
import { Icon } from '../../components/Icon';
import { Confirm } from '../../components/Sheet';
import { InviteSheet } from '../../components/RoomSheets';
import { TopBar, useDocumentTitle } from '../../components/ui';
import { useRoomCtx } from './RoomLayout';

type Pending =
  | { kind: 'regenerate' }
  | { kind: 'leave' }
  | { kind: 'delete' }
  | { kind: 'remove'; member: Member }
  | { kind: 'transfer'; member: Member };

export function RoomSettings() {
  const { room, me, isOwner } = useRoomCtx();
  useDocumentTitle(`Réglages · ${room.name}`);
  const navigate = useNavigate();
  const toast = useToast();
  const update = useUpdateRoom(room.id);
  const [name, setName] = useState(room.name);
  const [emoji, setEmoji] = useState(room.emoji);
  const [date, setDate] = useState(room.event_date ?? '');
  const [pending, setPending] = useState<Pending | null>(null);
  const [invite, setInvite] = useState(false);

  const regenerate = useRoomAction(room.id, () => roomRpc.regenerate(room.id));
  const leave = useRoomAction(room.id, () => roomRpc.leave(room.id));
  const removeRoom = useRoomAction(room.id, () => roomRpc.remove_room(room.id));
  const removeMember = useRoomAction(room.id, (uid: string) => roomRpc.remove(room.id, uid));
  const transfer = useRoomAction(room.id, (uid: string) => roomRpc.transfer(room.id, uid));

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return toast('Le nom du salon ne peut pas être vide.', 'error');
    try {
      await update.mutateAsync({ name: name.trim(), emoji, event_date: date || null });
      toast('Salon mis à jour', 'success');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const attempt = async (fn: () => Promise<unknown>, success: string, after?: () => void) => {
    try {
      await fn();
      toast(success, 'success');
      setPending(null);
      after?.();
    } catch (e) {
      toast(errorMessage(e), 'error');
      setPending(null);
    }
  };

  const others = room.members.filter((m) => m.user_id !== me);

  return (
    <>
      <TopBar back={`/salon/${room.id}`} title="Réglages du salon" />
      <main className="container page" style={{ maxWidth: 640 }}>
        {isOwner && (
          <form className="card card--pad stack stack--lg" onSubmit={save}>
            <h2>Le salon</h2>
            <div className="field">
              <label htmlFor="rs-name">Nom</label>
              <input id="rs-name" className="input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="field">
              <span className="label">Icône</span>
              <div className="emoji-grid">
                {ROOM_EMOJIS.map((e) => (
                  <button key={e} type="button" className="emoji-btn" aria-pressed={emoji === e} onClick={() => setEmoji(e)} aria-label={`Icône ${e}`}>{e}</button>
                ))}
              </div>
            </div>
            <div className="field">
              <label htmlFor="rs-date">Date de l'événement</label>
              <input id="rs-date" className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <button className="btn btn--dark" disabled={update.isPending}>Enregistrer</button>
          </form>
        )}

        <section className="card card--pad stack">
          <h2>Invitation</h2>
          <div className="code-box">{room.invite_code.slice(0, 4)} {room.invite_code.slice(4)}</div>
          <button className="btn btn--primary" onClick={() => setInvite(true)}><Icon name="share" size={18} /> Partager l'invitation</button>
          {isOwner && (
            <button className="btn btn--ghost" onClick={() => setPending({ kind: 'regenerate' })}><Icon name="refresh" size={18} /> Générer un nouveau code</button>
          )}
        </section>

        <section className="card stack" style={{ gap: 0 }}>
          <div className="card--pad" style={{ paddingBottom: 6 }}><h2>Membres ({room.members.length})</h2></div>
          <ul className="list-plain">
            {room.members.map((m) => (
              <li key={m.user_id} className="menu-item" style={{ cursor: 'default' }}>
                <Avatar profile={m.profile} />
                <span className="grow">
                  <strong>{m.profile.display_name}</strong>{m.user_id === me && <span className="muted"> (vous)</span>}
                  <span className="tiny muted" style={{ display: 'block' }}>
                    {m.user_id === room.owner_id ? 'Créateur du salon' : `Membre depuis le ${new Date(m.joined_at).toLocaleDateString('fr-FR')}`}
                  </span>
                </span>
                {isOwner && m.user_id !== me && (
                  <span className="row" style={{ gap: 2 }}>
                    <button className="icon-btn icon-btn--sm" onClick={() => setPending({ kind: 'transfer', member: m })} aria-label={`Transmettre le salon à ${m.profile.display_name}`} title="Transmettre le salon">
                      <Icon name="crown" size={18} />
                    </button>
                    <button className="icon-btn icon-btn--sm" onClick={() => setPending({ kind: 'remove', member: m })} aria-label={`Retirer ${m.profile.display_name}`} title="Retirer du salon">
                      <Icon name="close" size={18} />
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>

        <section className="stack">
          <button className="btn btn--danger btn--block" onClick={() => setPending({ kind: 'leave' })}><Icon name="door" size={18} /> Quitter le salon</button>
          {isOwner && (
            <button className="btn btn--danger-solid btn--block" onClick={() => setPending({ kind: 'delete' })}><Icon name="trash" size={18} /> Supprimer définitivement le salon</button>
          )}
        </section>
      </main>

      {invite && <InviteSheet room={room} onClose={() => setInvite(false)} />}

      {pending?.kind === 'regenerate' && (
        <Confirm title="Nouveau code d'invitation ?" confirmLabel="Générer un nouveau code" onClose={() => setPending(null)}
          message={<p>L'ancien code et l'ancien lien ne fonctionneront plus. Les membres actuels restent dans le salon.</p>}
          onConfirm={() => attempt(() => regenerate.mutateAsync(undefined), 'Nouveau code généré')} />
      )}
      {pending?.kind === 'leave' && (
        <Confirm title="Quitter le salon ?" confirmLabel="Quitter" tone="danger" onClose={() => setPending(null)}
          message={
            <div className="stack">
              <p>Votre liste de ce salon sera supprimée et vos réservations seront annulées (les cadeaux redeviendront disponibles).</p>
              {isOwner && (others.length
                ? <p>Vous êtes le créateur : le salon sera transmis à {others.sort((a, b) => a.joined_at.localeCompare(b.joined_at))[0].profile.display_name}.</p>
                : <p>Vous êtes le seul membre : le salon sera supprimé.</p>)}
            </div>
          }
          onConfirm={() => attempt(() => leave.mutateAsync(undefined), 'Vous avez quitté le salon', () => navigate('/', { replace: true }))} />
      )}
      {pending?.kind === 'delete' && (
        <Confirm title="Supprimer le salon ?" confirmLabel="Supprimer définitivement" tone="danger" typeToConfirm={room.name} onClose={() => setPending(null)}
          message={<p>Toutes les listes, tous les cadeaux et toutes les réservations de « {room.name} » seront effacés pour tous les membres. Cette action est irréversible.</p>}
          onConfirm={() => attempt(() => removeRoom.mutateAsync(undefined), 'Salon supprimé', () => navigate('/', { replace: true }))} />
      )}
      {pending?.kind === 'remove' && (
        <Confirm title={`Retirer ${pending.member.profile.display_name} ?`} confirmLabel="Retirer du salon" tone="danger" onClose={() => setPending(null)}
          message={<p>Sa liste dans ce salon sera supprimée et ses réservations annulées. Pour revenir, il lui faudra le code d'invitation (pensez à en générer un nouveau).</p>}
          onConfirm={() => attempt(() => removeMember.mutateAsync(pending.member.user_id), `${pending.member.profile.display_name} a été retiré·e du salon`)} />
      )}
      {pending?.kind === 'transfer' && (
        <Confirm title="Transmettre le salon ?" confirmLabel={`Transmettre à ${pending.member.profile.display_name}`} onClose={() => setPending(null)}
          message={<p>{pending.member.profile.display_name} deviendra créateur du salon et pourra le gérer. Vous resterez membre.</p>}
          onConfirm={() => attempt(() => transfer.mutateAsync(pending.member.user_id), 'Salon transmis')} />
      )}
    </>
  );
}
