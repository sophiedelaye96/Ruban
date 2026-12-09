import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { Icon } from './Icon';

export function TopBar({ title, back, right }: { title?: ReactNode; back?: string | true; right?: ReactNode }) {
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 4);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  return (
    <header className={`topbar${scrolled ? ' topbar--scrolled' : ''}`}>
      <div className="topbar__side">
        {back === true ? (
          <button className="icon-btn" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))} aria-label="Retour">
            <Icon name="back" />
          </button>
        ) : back ? (
          <Link className="icon-btn" to={back} aria-label="Retour">
            <Icon name="back" />
          </Link>
        ) : null}
      </div>
      <div className="topbar__title">{title}</div>
      <div className="topbar__side">{right}</div>
    </header>
  );
}

export function Spinner() {
  return <div className="spinner" role="status" aria-label="Chargement" />;
}

export function Empty({ icon, title, children }: { icon: string; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty__icon" aria-hidden="true">{icon}</div>
      <h3>{title}</h3>
      {children}
    </div>
  );
}

export function SecretNote({ children }: { children: ReactNode }) {
  return (
    <div className="secret-note">
      <span className="secret-note__icon" aria-hidden="true">🤫</span>
      <span>{children}</span>
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="input-group">
      <span className="input-group__icon"><Icon name="search" size={19} /></span>
      <input className="input" type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
    </div>
  );
}

export function useDocumentTitle(title: string | undefined) {
  useEffect(() => {
    document.title = title ? `${title} · Ruban` : 'Ruban · Listes de cadeaux partagées';
  }, [title]);
}
