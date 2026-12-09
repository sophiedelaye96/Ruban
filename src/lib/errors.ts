const MAP: [RegExp, string][] = [
  [/invalid login credentials/i, 'E-mail ou mot de passe incorrect.'],
  [/user already registered|already been registered/i, 'Un compte existe déjà avec cette adresse e-mail.'],
  [/password should be at least|weak password|password.*characters/i, 'Le mot de passe doit contenir au moins 8 caractères.'],
  [/unable to validate email|invalid format|email address .* is invalid/i, 'Adresse e-mail invalide.'],
  [/email not confirmed/i, 'Adresse e-mail non confirmée.'],
  [/rate limit|too many requests|security purposes/i, 'Trop de tentatives. Patientez quelques instants puis réessayez.'],
  [/failed to fetch|network|load failed/i, 'Connexion impossible. Vérifiez votre réseau puis réessayez.'],
  [/jwt expired|invalid jwt|not authenticated|connexion requise/i, 'Votre session a expiré. Reconnectez-vous.'],
  [/same_password|should be different/i, 'Le nouveau mot de passe doit être différent de l\'ancien.'],
  [/payload too large|exceeded the maximum allowed size/i, 'Photo trop lourde (5 Mo maximum).'],
  [/mime type|invalid_mime/i, 'Format de photo non pris en charge (JPEG, PNG, WebP).'],
  [/violates check constraint.*url/i, 'Le lien doit commencer par http:// ou https://'],
  [/violates check constraint/i, 'Une des informations saisies est invalide ou trop longue.'],
];

// Codes d'erreur levés par nos fonctions serveur : leurs messages sont déjà en français.
const OWN_CODES = new Set(['P0002', '42501', '23505', '22023', '28000']);

export function errorMessage(err: unknown): string {
  const e = (typeof err === 'string' ? { message: err } : err ?? {}) as { message?: string; code?: string };
  const msg = e.message ?? '';
  for (const [re, fr] of MAP) if (re.test(msg)) return fr;
  if (e.code && OWN_CODES.has(e.code) && msg && !/violates|permission denied|duplicate key/i.test(msg)) return msg;
  if (/permission denied|row-level security/i.test(msg)) return 'Action non autorisée.';
  return 'Une erreur est survenue. Réessayez dans un instant.';
}
