const euro = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2, minimumFractionDigits: 0 });

export const formatPrice = (p: number | null | undefined) => (p == null ? '' : euro.format(Number(p)));

export function formatEventDate(d: string | null): string {
  if (!d) return '';
  const date = new Date(`${d}T12:00:00`);
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const days = Math.round((date.getTime() - today.getTime()) / 86_400_000);
  const label = date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: date.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
  if (days === 0) return `Aujourd'hui · ${label}`;
  if (days === 1) return `Demain · ${label}`;
  if (days > 1) return `Dans ${days} jours · ${label}`;
  return label;
}

export const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

export function hostOf(url: string | null): string {
  if (!url) return '';
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

/** Accepte « amazon.fr/… » et ajoute https:// */
export function normalizeUrl(raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  const withScheme = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  try {
    const u = new URL(withScheme);
    if (!u.hostname.includes('.')) return null;
    return u.toString();
  } catch {
    return null;
  }
}

export function normalize(s: string) {
  return s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}
