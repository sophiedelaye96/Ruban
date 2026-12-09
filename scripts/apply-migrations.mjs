// Applique les migrations SQL via l'API d'administration Supabase (aucun mot de passe de base requis).
// Usage (GitHub Actions) : SUPABASE_ACCESS_TOKEN=… SUPABASE_PROJECT_REF=… node scripts/apply-migrations.mjs
import { readdirSync, readFileSync } from 'node:fs';

const { SUPABASE_ACCESS_TOKEN: token, SUPABASE_PROJECT_REF: ref } = process.env;
if (!token || !ref) throw new Error('SUPABASE_ACCESS_TOKEN et SUPABASE_PROJECT_REF sont requis');

async function sql(query) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} : ${text}`);
  return text ? JSON.parse(text) : [];
}

await sql(`create schema if not exists ruban_meta;
  create table if not exists ruban_meta.applied_migrations (name text primary key, applied_at timestamptz not null default now());
  revoke all on schema ruban_meta from public, anon, authenticated;`);
const done = new Set((await sql('select name from ruban_meta.applied_migrations')).map((r) => r.name));
const dir = 'supabase/migrations';
for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
  if (done.has(file)) { console.log(`= ${file} (déjà appliquée)`); continue; }
  console.log(`→ ${file}`);
  // Une migration et son enregistrement dans la même transaction : tout ou rien
  await sql(`begin;\n${readFileSync(`${dir}/${file}`, 'utf8')}\ninsert into ruban_meta.applied_migrations(name) values ('${file.replace(/'/g, "''")}');\ncommit;`);
  console.log(`✓ ${file}`);
}
console.log('Base de données à jour.');
