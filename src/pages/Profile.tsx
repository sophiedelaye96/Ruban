import { useEffect, useState, type FormEvent } from 'react';
import { IMAGE_BUCKET, supabase } from '../lib/supabase';
import { signOut, useAuth, useMe } from '../lib/auth';
import { useProfile, useUpdateProfile } from '../lib/api';
import { errorMessage } from '../lib/errors';
import { useToast } from '../lib/toast';
import type { AvatarColor } from '../lib/types';
import { Avatar } from '../components/Avatar';
import { Icon } from '../components/Icon';
import { Confirm } from '../components/Sheet';
import { Spinner, TopBar, useDocumentTitle } from '../components/ui';

const COLORS: AvatarColor[] = ['corail', 'rose', 'prune', 'ciel', 'sapin', 'sauge', 'ocre', 'sable'];

export function Profile() {
  useDocumentTitle('Mon profil');
  const me = useMe();
  const { session } = useAuth();
  const { data: profile } = useProfile(me);
  const update = useUpdateProfile(me);
  const toast = useToast();
  const [name, setName] = useState('');
  const [color, setColor] = useState<AvatarColor>('corail');
  const [password, setPassword] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [confirm, setConfirm] = useState<null | 'logout' | 'delete'>(null);

  useEffect(() => {
    if (profile) {
      setName(profile.display_name);
      setColor(profile.avatar_color);
    }
  }, [profile]);

  if (!profile) return <Spinner />;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return toast('Le pseudonyme ne peut pas être vide.', 'error');
    try {
      await update.mutateAsync({ display_name: name.trim().slice(0, 40), avatar_color: color });
      toast('Profil enregistré', 'success');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const changePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < 8) return toast('Le mot de passe doit contenir au moins 8 caractères.', 'error');
    setPwBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setPwBusy(false);
    if (error) return toast(errorMessage(error), 'error');
    setPassword('');
    toast('Mot de passe modifié', 'success');
  };

  return (
    <>
      <TopBar title="Mon profil" />
      <main className="container page" style={{ maxWidth: 560 }}>
        <div className="stack center" style={{ alignItems: 'center', gap: 10 }}>
          <Avatar profile={{ display_name: name || profile.display_name, avatar_color: color }} size="lg" />
          <h1>{profile.display_name}</h1>
          <span className="small muted">{session?.user.email}</span>
        </div>

        <form className="card card--pad stack stack--lg" onSubmit={save}>
          <div className="field">
            <label htmlFor="pf-name">Prénom ou pseudonyme</label>
            <input id="pf-name" className="input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
            <span className="hint">Visible par les membres de vos salons.</span>
          </div>
          <div className="field">
            <span className="label">Couleur</span>
            <div className="row row--wrap" style={{ gap: 8 }}>
              {COLORS.map((c) => (
                <button key={c} type="button" onClick={() => setColor(c)} aria-label={`Couleur ${c}`} aria-pressed={color === c}
                  className={`avatar avatar--${c}`}
                  style={{ border: 0, cursor: 'pointer', outline: color === c ? '3px solid var(--ink)' : 'none', outlineOffset: 2 }}>
                  {color === c ? <Icon name="check" size={18} /> : ''}
                </button>
              ))}
            </div>
          </div>
          <button className="btn btn--dark" disabled={update.isPending}>Enregistrer</button>
        </form>

        <form className="card card--pad stack" onSubmit={changePassword}>
          <h2>Mot de passe</h2>
          <div className="field">
            <label htmlFor="pf-pw">Nouveau mot de passe</label>
            <input id="pf-pw" className="input" type="password" autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <button className="btn btn--ghost" disabled={pwBusy || !password}>Changer le mot de passe</button>
        </form>

        <div className="card">
          <button className="menu-item" onClick={() => setConfirm('logout')}><Icon name="logout" /> Se déconnecter</button>
          <button className="menu-item" style={{ color: 'var(--ruban-dark)' }} onClick={() => setConfirm('delete')}><Icon name="trash" /> Supprimer mon compte</button>
        </div>
      </main>

      {confirm === 'logout' && (
        <Confirm title="Se déconnecter ?" confirmLabel="Se déconnecter" onClose={() => setConfirm(null)}
          message={<p>Vos salons et vos listes vous attendront à votre prochaine connexion.</p>}
          onConfirm={async () => { await signOut(); window.location.replace('/'); }} />
      )}
      {confirm === 'delete' && (
        <Confirm title="Supprimer votre compte ?" confirmLabel="Supprimer mon compte" tone="danger" typeToConfirm="SUPPRIMER" onClose={() => setConfirm(null)}
          message={<p>Vos listes et vos réservations seront effacées de tous vos salons. Les salons que vous avez créés seront transmis à un autre membre (ou supprimés si vous y êtes seul). Cette action est irréversible.</p>}
          onConfirm={async () => {
            // Mes photos d'abord (le stockage n'est pas effacé par la base)
            const { data: mine } = await supabase.from('gifts').select('image_path').eq('owner_id', me).not('image_path', 'is', null);
            const paths = (mine ?? []).map((g) => g.image_path as string);
            if (paths.length) await supabase.storage.from(IMAGE_BUCKET).remove(paths);
            const { error } = await supabase.rpc('delete_my_account');
            if (error) return toast(errorMessage(error), 'error');
            await signOut();
            // Rechargement complet vers l'accueil : aucune donnée en mémoire ne survit au compte
            window.location.replace('/');
          }} />
      )}
    </>
  );
}
