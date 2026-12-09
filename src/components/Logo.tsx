import { Link } from 'react-router';

/** Le nœud de ruban : deux boucles, un nœud, deux pans. */
export function LogoMark({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="18" fill="#d4473a" />
      <g fill="none" stroke="#fff" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M32 30c-5-9-17-14-19.5-7.5C10 29.5 22 33 32 30z" />
        <path d="M32 30c5-9 17-14 19.5-7.5C54 29.5 42 33 32 30z" />
        <path d="M30 33l-8 17M34 33l8 17" />
      </g>
      <circle cx="32" cy="30.5" r="4.6" fill="#fff" />
    </svg>
  );
}

export function Logo({ to = '/' }: { to?: string }) {
  return (
    <Link to={to} className="logo" aria-label="Ruban, accueil">
      <LogoMark />
      <span className="logo__word">Ruban</span>
    </Link>
  );
}
