import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { Gift, GiftInput } from '../lib/types';
import { CATEGORIES, PRIORITIES } from '../lib/categories';
import { normalizeUrl } from '../lib/format';
import { compressImage, removeGiftImage, uploadGiftImage } from '../lib/images';
import { useAddGift, useUpdateGift } from '../lib/api';
import { errorMessage } from '../lib/errors';
import { useToast } from '../lib/toast';
import { Sheet } from './Sheet';
import { Icon } from './Icon';

const EXAMPLES = [
  'Un livre de Stephen King',
  'Un casque Sony WH-1000XM6 noir',
  'Une surprise, faites-moi plaisir !',
  'Un pull en laine, taille M',
  'Une journée au spa',
  'Un jeu de société pour 4',
];

interface Props {
  roomId: string;
  me: string;
  gift?: Gift;
  imageUrl?: string;
  onClose: () => void;
}

export function GiftForm({ roomId, me, gift, imageUrl, onClose }: Props) {
  const editing = !!gift;
  const add = useAddGift(roomId, me);
  const update = useUpdateGift(roomId);
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const example = useMemo(() => EXAMPLES[Math.floor(Math.random() * EXAMPLES.length)], []);

  const [title, setTitle] = useState(gift?.title ?? '');
  const [description, setDescription] = useState(gift?.description ?? '');
  const [url, setUrl] = useState(gift?.url ?? '');
  const [price, setPrice] = useState(gift?.price != null ? String(gift.price).replace('.', ',') : '');
  const [category, setCategory] = useState<string | null>(gift?.category ?? null);
  const [priority, setPriority] = useState<1 | 2 | 3 | null>(gift?.priority ?? null);
  const [details, setDetails] = useState(gift?.details ?? '');
  const [preferences, setPreferences] = useState(gift?.preferences ?? '');
  const [notes, setNotes] = useState(gift?.notes ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(imageUrl ?? null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [more, setMore] = useState(
    editing && !!(gift.description || gift.url || gift.price != null || gift.category || gift.priority || gift.details || gift.preferences || gift.notes || gift.image_path),
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => () => { if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview); }, [preview]);

  const pickFile = async (f: File | undefined) => {
    if (!f) return;
    setError(null);
    try {
      await compressImage(f); // valide que l'image est lisible
      setFile(f);
      setRemovePhoto(false);
      setPreview(URL.createObjectURL(f));
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const t = title.trim();
    if (!t) return setError('Donnez au moins un nom à votre idée de cadeau.');
    const normUrl = url.trim() ? normalizeUrl(url) : null;
    if (url.trim() && !normUrl) return setError('Ce lien ne semble pas valide.');
    const priceNum = price.trim() ? Number(price.replace(/\s/g, '').replace(',', '.').replace(/€/g, '')) : null;
    if (priceNum != null && (!Number.isFinite(priceNum) || priceNum < 0)) return setError('Le prix doit être un nombre positif.');

    setBusy(true);
    let uploaded: string | null = null;
    try {
      if (file) uploaded = await uploadGiftImage(roomId, me, file);
      const input: GiftInput = {
        title: t,
        description: description.trim() || null,
        url: normUrl,
        price: priceNum == null ? null : Math.round(priceNum * 100) / 100,
        category,
        priority,
        details: details.trim() || null,
        preferences: preferences.trim() || null,
        notes: notes.trim() || null,
        image_path: uploaded ?? (removePhoto ? null : gift?.image_path ?? null),
      };
      if (editing) {
        await update.mutateAsync({ id: gift.id, input, previousImage: gift.image_path });
        toast('Cadeau mis à jour', 'success');
      } else {
        await add.mutateAsync(input);
        toast(`« ${t} » ajouté à votre liste`, 'success');
      }
      onClose();
    } catch (err) {
      if (uploaded) await removeGiftImage(uploaded);
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet title={editing ? 'Modifier le cadeau' : 'Une nouvelle envie'} onClose={() => !busy && onClose()}>
      <form className="stack stack--lg" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="gift-title">Qu'est-ce qui vous ferait plaisir ?</label>
          <input
            id="gift-title"
            className="input input--big"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={`Ex. : ${example}`}
            maxLength={140}
            autoFocus={!editing}
            enterKeyHint="done"
          />
          <span className="hint">C'est le seul champ obligatoire. Tout le reste est facultatif.</span>
        </div>

        {!more && (
          <button type="button" className="disclosure" onClick={() => setMore(true)}>
            <Icon name="plus" size={18} /> Ajouter des détails (photo, lien, prix…)
          </button>
        )}

        {more && (
          <>
            <div className="field">
              <span className="label">Photo</span>
              <div className="photo-drop" onClick={() => fileRef.current?.click()} role="button" tabIndex={0}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && fileRef.current?.click()}>
                <div className="photo-drop__thumb">
                  {preview && !removePhoto ? <img src={preview} alt="Aperçu" /> : <Icon name="camera" size={26} />}
                </div>
                <div className="grow">
                  <strong>{preview && !removePhoto ? 'Changer la photo' : 'Ajouter une photo'}</strong>
                  <div className="hint">Depuis votre téléphone ou votre ordinateur</div>
                </div>
              </div>
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => pickFile(e.target.files?.[0])} />
              {preview && !removePhoto && (
                <button type="button" className="btn btn--quiet btn--sm" style={{ alignSelf: 'flex-start' }}
                  onClick={() => { setRemovePhoto(true); setFile(null); setPreview(null); }}>
                  Retirer la photo
                </button>
              )}
            </div>

            <div className="two-cols">
              <div className="field">
                <label htmlFor="gift-price">Prix estimé</label>
                <input id="gift-price" className="input" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="ex. 35 €" />
              </div>
              <div className="field">
                <label htmlFor="gift-url">Lien</label>
                <input id="gift-url" className="input" type="url" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="boutique.fr/…" autoCapitalize="off" />
              </div>
            </div>

            <div className="field">
              <span className="label">Catégorie</span>
              <div className="cat-grid">
                {CATEGORIES.map((c) => (
                  <button key={c.id} type="button" className="cat-btn" aria-pressed={category === c.id}
                    onClick={() => setCategory(category === c.id ? null : c.id)}>
                    <span>{c.emoji}</span>
                    <span>{c.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <span className="label">À quel point en avez-vous envie ?</span>
              <div className="segmented">
                {([1, 2, 3] as const).map((p) => (
                  <button key={p} type="button" aria-pressed={priority === p} onClick={() => setPriority(priority === p ? null : p)}>
                    {'♥'.repeat(PRIORITIES[p].hearts)}<br />{PRIORITIES[p].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <label htmlFor="gift-desc">Description</label>
              <textarea id="gift-desc" className="textarea" value={description} onChange={(e) => setDescription(e.target.value)}
                placeholder="Quelques mots pour décrire votre envie" maxLength={2000} />
            </div>
            <div className="field">
              <label htmlFor="gift-details">Taille, couleur, modèle, référence</label>
              <input id="gift-details" className="input" value={details} onChange={(e) => setDetails(e.target.value)} placeholder="ex. Taille M, bleu marine" maxLength={500} />
            </div>
            <div className="field">
              <label htmlFor="gift-prefs">Préférences</label>
              <textarea id="gift-prefs" className="textarea" value={preferences} onChange={(e) => setPreferences(e.target.value)}
                placeholder="ex. Plutôt en poche, pas de couverture rigide" maxLength={1000} />
            </div>
            <div className="field">
              <label htmlFor="gift-notes">Commentaire libre</label>
              <textarea id="gift-notes" className="textarea" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} />
            </div>
          </>
        )}

        {error && <div className="form-error" role="alert">{error}</div>}

        <button type="submit" className="btn btn--primary btn--block" disabled={busy}>
          {busy ? <span className="spinner spinner--inline" /> : editing ? 'Enregistrer' : 'Ajouter à ma liste'}
        </button>
      </form>
    </Sheet>
  );
}
