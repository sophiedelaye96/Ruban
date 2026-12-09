import { Link } from 'react-router';
import { Empty, TopBar, useDocumentTitle } from '../components/ui';

export function NotFound() {
  useDocumentTitle('Page introuvable');
  return (
    <div className="app">
      <TopBar back="/" />
      <main className="container page">
        <Empty icon="🎀" title="Page introuvable">
          <p className="muted">Ce lien ne mène nulle part… ou plus nulle part.</p>
          <Link to="/" className="btn btn--primary">Retour à l'accueil</Link>
        </Empty>
      </main>
    </div>
  );
}
