import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { useCreateRoom, useJoinRoom } from '../lib/api';
import { ROOM_EMOJIS } from '../lib/categories';
import { errorMessage } from '../lib/errors';
import { appUrl, copyText, shareOrCopy } from '../lib/share';
import { useToast } from '../lib/toast';
import type { Room } from '../lib/types';
import { Sheet } from './Sheet';
import { Icon } from './Icon';

export function CreateRoomSheet({ onClose }: { onClose: () => void }) {
  const create = useCreateRoom();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('🎁');
  const [date, setDate] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Donnez un nom à votre salon.');
    setError(null);
    try {
      const room = await create.mutateAsync({ name: name.trim(), emoji, event_date: date || null });
      navigate(`/salon/${room.id}?inviter=1`);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Sheet title="Créer un salon" onClose={onClose}>
      <form className="stack stack--lg" onSubmit={submit}>
        <div className="field">
          <label htmlFor="room-name">Nom du salon</label>
          <input id="room-name" className="input input--big" value={name} onChange={(e) => setName(e.target.value)}
            placeholder="Ex. : Noël 2026" maxLength={60} autoFocus />
        </div>
        <div className="field">
          <span className="label">Une icône</span>
          <div className="emoji-grid">
            {ROOM_EMOJIS.map((e) => (
              <button key={e} type="button" className="emoji-btn" aria-pressed={emoji === e} onClick={() => setEmoji(e)} aria-label={`Icône ${e}`}>{e}</button>
            ))}
          </div>
        </div>
        <div className="field">
          <label htmlFor="room-date">Date de l'événement <span className="hint">(facultatif)</span></label>
          <input id="room-date" className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        {error && <div className="form-error" role="alert">{error}</div>}
        <button className="btn btn--primary btn--block" disabled={create.isPending}>
          {create.isPending ? <span className="spinner spinner--inline" /> : 'Créer le salon'}
        </button>
      </form>
    </Sheet>
  );
}

export function JoinRoomSheet({ onClose }: { onClose: () => void }) {
  const join = useJoinRoom();
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    // Accepte aussi un lien d'invitation collé en entier
    const raw = code.includes('/rejoindre/') ? code.split('/rejoindre/')[1] : code;
    const clean = raw.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (clean.length !== 8) return setError('Le code d\'invitation contient 8 caractères.');
    setError(null);
    try {
      const roomId = await join.mutateAsync(clean);
      navigate(`/salon/${roomId}`);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Sheet title="Rejoindre un salon" onClose={onClose}>
      <form className="stack stack--lg" onSubmit={submit}>
        <p className="muted">Saisissez le code d'invitation que l'on vous a transmis.</p>
        <input className="input input--code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="ABCD2345"
          aria-label="Code d'invitation" autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} autoFocus />
        {error && <div className="form-error" role="alert">{error}</div>}
        <button className="btn btn--primary btn--block" disabled={join.isPending}>
          {join.isPending ? <span className="spinner spinner--inline" /> : 'Rejoindre'}
        </button>
      </form>
    </Sheet>
  );
}

export function InviteSheet({ room, onClose }: { room: Pick<Room, 'name' | 'invite_code'>; onClose: () => void }) {
  const toast = useToast();
  const link = appUrl(`/rejoindre/${room.invite_code}`);
  const formatted = `${room.invite_code.slice(0, 4)} ${room.invite_code.slice(4)}`;
  return (
    <Sheet title="Inviter des proches" onClose={onClose}>
      <div className="stack stack--lg">
        <p className="muted">Partagez ce code ou ce lien : il permet de rejoindre « {room.name} ».</p>
        <div className="code-box" data-testid="invite-code">{formatted}</div>
        <div className="stack" style={{ gap: 8 }}>
          <button className="btn btn--primary btn--block" onClick={async () => {
            const r = await shareOrCopy({ title: `Rejoins « ${room.name} » sur Ruban`, text: `Rejoins mon salon « ${room.name} » sur Ruban pour partager nos listes de cadeaux 🎁`, url: link });
            if (r === 'copied') toast('Lien d\'invitation copié', 'success');
            if (r === 'failed') toast('Copie impossible : sélectionnez le code à la main.', 'error');
          }}>
            <Icon name="share" size={19} /> Partager le lien
          </button>
          <button className="btn btn--ghost btn--block" onClick={async () => {
            toast((await copyText(room.invite_code)) ? 'Code copié' : 'Copie impossible', 'success');
          }}>
            <Icon name="copy" size={19} /> Copier le code
          </button>
        </div>
        <p className="hint center" style={{ overflowWrap: 'anywhere' }}>{link}</p>
      </div>
    </Sheet>
  );
}
