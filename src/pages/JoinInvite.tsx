import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { useAuth } from '../lib/auth';
import { useInvitePreview, useJoinRoom } from '../lib/api';
import { errorMessage } from '../lib/errors';
import { plural } from '../lib/format';
import { Empty, Spinner, TopBar, useDocumentTitle } from '../components/ui';

export function JoinInvite() {
  const { code = '' } = useParams();
  const { ready, session } = useAuth();
  const { data: invite, isLoading } = useInvitePreview(code);
  const join = useJoinRoom();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  useDocumentTitle(invite ? `Invitation · ${invite.name}` : 'Invitation');

  if (!ready || isLoading) return <Spinner />;
  if (invite?.already_member) return <Navigate to={`/salon/${invite.room_id}`} replace />;

  const here = `/rejoindre/${code}`;
  return (
    <div className="app">
      <TopBar back="/" />
      <main className="container page" style={{ maxWidth: 480 }}>
        {!invite ? (
          <Empty icon="🔑" title="Invitation invalide">
            <p className="muted">Ce code n'existe pas ou a été remplacé par le créateur du salon. Demandez-lui un nouveau lien.</p>
            <Link to="/" className="btn btn--primary">Retour à l'accueil</Link>
          </Empty>
        ) : (
          <div className="card card--pad stack stack--lg center" style={{ alignItems: 'center', padding: 28 }}>
            <span style={{ fontSize: '3.2rem' }} aria-hidden="true">{invite.emoji}</span>
            <div className="stack" style={{ gap: 6 }}>
              <span className="eyebrow">Vous êtes invité·e</span>
              <h1>{invite.name}</h1>
              <p className="muted">
                Salon créé par {invite.owner_name} · {plural(Number(invite.member_count), 'membre', 'membres')}
              </p>
            </div>
            {error && <div className="form-error" role="alert">{error}</div>}
            {session ? (
              <button className="btn btn--primary btn--block" disabled={join.isPending} onClick={async () => {
                try {
                  const id = await join.mutateAsync(code);
                  navigate(`/salon/${id}`, { replace: true });
                } catch (e) {
                  setError(errorMessage(e));
                }
              }}>
                {join.isPending ? <span className="spinner spinner--inline" /> : 'Rejoindre le salon'}
              </button>
            ) : (
              <div className="stack" style={{ width: '100%', gap: 8 }}>
                <Link to={`/inscription?suite=${encodeURIComponent(here)}`} className="btn btn--primary btn--block">Créer un compte pour rejoindre</Link>
                <Link to={`/connexion?suite=${encodeURIComponent(here)}`} className="btn btn--ghost btn--block">J'ai déjà un compte</Link>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
