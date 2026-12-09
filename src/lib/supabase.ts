import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined;

export const isConfigured = Boolean(url && key);

// Clé « publishable » : publique par conception. Toute la sécurité est appliquée
// dans la base (Row Level Security + fonctions serveur), jamais dans le navigateur.
export const supabase = createClient(url ?? 'http://localhost', key ?? 'missing', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'ruban.auth' },
});

export const IMAGE_BUCKET = 'gift-images';
