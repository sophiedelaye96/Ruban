import type { Profile } from '../lib/types';

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const s = parts.length > 1 ? parts[0][0] + parts[1][0] : (parts[0] ?? '?').slice(0, 2);
  return s.toUpperCase();
}

export function Avatar({ profile, size }: { profile?: Pick<Profile, 'display_name' | 'avatar_color'> | null; size?: 'sm' | 'lg' }) {
  const name = profile?.display_name ?? '?';
  return (
    <span className={`avatar avatar--${profile?.avatar_color ?? 'sable'}${size ? ` avatar--${size}` : ''}`} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

export function AvatarStack({ profiles, max = 4 }: { profiles: Profile[]; max?: number }) {
  return (
    <span className="avatars">
      {profiles.slice(0, max).map((p) => <Avatar key={p.id} profile={p} size="sm" />)}
      {profiles.length > max && <span className="avatar avatar--sm avatar--sable">+{profiles.length - max}</span>}
    </span>
  );
}
