import { Link } from 'react-router';
import { Logo } from '../components/Logo';
import { useDocumentTitle } from '../components/ui';

export function Landing() {
  useDocumentTitle(undefined);
  return (
    <div className="landing">
      <header className="container row row--between" style={{ paddingTop: 'max(16px, env(safe-area-inset-top))' }}>
        <Logo />
        <Link to="/connexion" className="btn btn--ghost btn--sm">Se connecter</Link>
      </header>

      <main className="container stack stack--lg">
        <section className="landing__hero">
          <span className="eyebrow">Listes de cadeaux partagées</span>
          <h1 className="landing__title">
            Offrez juste.<br /><em>Gardez la surprise.</em>
          </h1>
          <p className="landing__lead">
            Noël, anniversaire, Secret Santa : chacun partage ses envies, les autres se répartissent les cadeaux.
            Et personne ne découvre ce qu'on va lui offrir.
          </p>
          <div className="landing__cta">
            <Link to="/inscription" className="btn btn--primary">Créer un compte</Link>
            <Link to="/connexion" className="btn btn--ghost">Se connecter</Link>
          </div>
        </section>

        <section className="landing__visual" aria-hidden="true">
          <div className="demo-card" style={{ left: '0%', top: 0, transform: 'rotate(-4deg)' }}>
            <div className="demo-card__img" style={{ background: 'linear-gradient(140deg,#fbe5df,#fff3e6)' }}>📚</div>
            <strong style={{ fontFamily: 'var(--font-display)' }}>Un roman policier</strong>
            <span className="status status--free">Disponible</span>
          </div>
          <div className="demo-card" style={{ right: '0%', top: 22, transform: 'rotate(5deg)' }}>
            <div className="demo-card__img" style={{ background: 'linear-gradient(140deg,#f0e6f3,#fbeee5)' }}>🎧</div>
            <strong style={{ fontFamily: 'var(--font-display)' }}>Un casque audio</strong>
            <span className="status status--reserved">Réservé</span>
          </div>
          <div className="demo-card" style={{ left: '50%', top: 196, width: 270, transform: 'translateX(-50%) rotate(-1deg)' }}>
            <div className="row" style={{ gap: 10 }}>
              <span style={{ fontSize: '1.6rem' }}>🤫</span>
              <span className="small"><strong>Côté destinataire,</strong> rien ne bouge : sa liste reste exactement comme il l'a écrite.</span>
            </div>
          </div>
        </section>

        <section className="steps">
          {[
            ['Créez un salon', 'Donnez-lui un nom (« Noël 2026 », « Anniversaire de maman »…) et partagez le code d\'invitation.'],
            ['Partagez vos envies', 'Un simple mot ou une fiche complète : photo, lien, prix, taille. Rien n\'est obligatoire.'],
            ['Réservez en secret', '« Je prends ce cadeau ! » Les autres le voient, le destinataire jamais. Fini les doublons.'],
          ].map(([t, d], i) => (
            <div key={t} className="card step">
              <span className="step__num">{i + 1}</span>
              <h3>{t}</h3>
              <p className="muted small">{d}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="footer">Ruban · gratuit, sans publicité · la surprise est protégée jusque dans la base de données</footer>
    </div>
  );
}
