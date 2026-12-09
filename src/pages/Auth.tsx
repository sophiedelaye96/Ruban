import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import { errorMessage } from '../lib/errors';
import { LogoMark } from '../components/Logo';
import { Spinner, TopBar, useDocumentTitle } from '../components/ui';

/** Destination après connexion : uniquement un chemin interne (pas de redirection ouverte). */
function useNext() {
  const [params] = useSearchParams();
  const raw = params.get('suite') ?? '/';
  return raw.startsWith('/') && !raw.startsWith('//') ? raw : '/';
}

function AuthShell({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children: ReactNode }) {
  useDocumentTitle(title);
  return (
    <div className="auth">
      <TopBar back="/" />
      <main className="container" style={{ maxWidth: 460 }}>
        <div className="auth__head">
          <LogoMark size={54} />
          <h1>{title}</h1>
          {subtitle && <p className="muted">{subtitle}</p>}
        </div>
        <div className="card auth__card">{children}</div>
      </main>
    </div>
  );
}

function Submit({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <button type="submit" className="btn btn--primary btn--block" disabled={busy}>
      {busy ? <span className="spinner spinner--inline" /> : children}
    </button>
  );
}

export function SignIn() {
  const { session, ready } = useAuth();
  const next = useNext();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!ready) return <Spinner />;
  if (session && !busy) return <Navigate to={next} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) return setError(errorMessage(error));
    navigate(next, { replace: true });
  };

  return (
    <AuthShell title="Bon retour !" subtitle="Connectez-vous pour retrouver vos salons et vos listes.">
      <form className="stack" onSubmit={submit}>
        <div className="field">
          <label htmlFor="email">Adresse e-mail</label>
          <input id="email" className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="password">Mot de passe</label>
          <input id="password" className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {error && <div className="form-error" role="alert">{error}</div>}
        <Submit busy={busy}>Se connecter</Submit>
        <Link to="/mot-de-passe-oublie" className="center small muted">Mot de passe oublié ?</Link>
      </form>
      <p className="center small">
        Pas encore de compte ? <Link to={`/inscription${next !== '/' ? `?suite=${encodeURIComponent(next)}` : ''}`}><strong>Créer un compte</strong></Link>
      </p>
    </AuthShell>
  );
}

export function SignUp() {
  const { session, ready } = useAuth();
  const next = useNext();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!ready) return <Spinner />;
  if (session && !busy) return <Navigate to={next} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) return setError('Choisissez un prénom ou un pseudonyme.');
    if (password.length < 8) return setError('Le mot de passe doit contenir au moins 8 caractères.');
    setBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { display_name: name.trim().slice(0, 40) }, emailRedirectTo: `${window.location.origin}${next}` },
    });
    setBusy(false);
    if (error) return setError(errorMessage(error));
    if (!data.session) {
      if (data.user && (data.user.identities?.length ?? 0) === 0) return setError('Un compte existe déjà avec cette adresse e-mail.');
      return setInfo('Presque fini ! Ouvrez l\'e-mail que nous venons de vous envoyer pour activer votre compte.');
    }
    navigate(next, { replace: true });
  };

  return (
    <AuthShell title="Bienvenue sur Ruban" subtitle="Créez votre compte en quelques secondes.">
      <form className="stack" onSubmit={submit}>
        <div className="field">
          <label htmlFor="name">Prénom ou pseudonyme</label>
          <input id="name" className="input" autoComplete="given-name" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
          <span className="hint">C'est le nom que verront les autres membres de vos salons.</span>
        </div>
        <div className="field">
          <label htmlFor="email">Adresse e-mail</label>
          <input id="email" className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="password">Mot de passe</label>
          <input id="password" className="input" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
          <span className="hint">8 caractères minimum.</span>
        </div>
        {error && <div className="form-error" role="alert">{error}</div>}
        {info && <div className="form-success" role="status">{info}</div>}
        <Submit busy={busy}>Créer mon compte</Submit>
      </form>
      <p className="center small">
        Déjà inscrit ? <Link to={`/connexion${next !== '/' ? `?suite=${encodeURIComponent(next)}` : ''}`}><strong>Se connecter</strong></Link>
      </p>
    </AuthShell>
  );
}

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/nouveau-mot-de-passe` });
    setBusy(false);
    if (error) return setError(errorMessage(error));
    setDone(true);
  };

  return (
    <AuthShell title="Mot de passe oublié" subtitle="Recevez un lien pour en choisir un nouveau.">
      {done ? (
        <div className="form-success">Si un compte existe pour cette adresse, un e-mail vient de vous être envoyé. Pensez à vérifier vos indésirables.</div>
      ) : (
        <form className="stack" onSubmit={submit}>
          <div className="field">
            <label htmlFor="email">Adresse e-mail</label>
            <input id="email" className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          {error && <div className="form-error" role="alert">{error}</div>}
          <Submit busy={busy}>Envoyer le lien</Submit>
        </form>
      )}
      <Link to="/connexion" className="center small"><strong>Retour à la connexion</strong></Link>
    </AuthShell>
  );
}

export function ResetPassword() {
  const { session, ready } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!ready) return <Spinner />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < 8) return setError('Le mot de passe doit contenir au moins 8 caractères.');
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setError(errorMessage(error));
    navigate('/', { replace: true });
  };

  return (
    <AuthShell title="Nouveau mot de passe">
      {!session ? (
        <>
          <div className="form-error">Ce lien a expiré ou a déjà été utilisé. Demandez-en un nouveau.</div>
          <Link to="/mot-de-passe-oublie" className="btn btn--primary btn--block">Recevoir un nouveau lien</Link>
        </>
      ) : (
        <form className="stack" onSubmit={submit}>
          <div className="field">
            <label htmlFor="password">Nouveau mot de passe</label>
            <input id="password" className="input" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          {error && <div className="form-error" role="alert">{error}</div>}
          <Submit busy={busy}>Enregistrer</Submit>
        </form>
      )}
    </AuthShell>
  );
}
