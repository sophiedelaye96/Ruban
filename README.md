# Ruban

*Offrez juste. Gardez la surprise.*

**L'app : https://ruban.bancos-books.workers.dev**

Ruban est une web app de **listes de cadeaux partagées**. Des proches se retrouvent dans un **salon** privé (« Noël 2026 », « Anniversaire de maman »…). Chacun y écrit sa liste d'envies, consulte celles des autres et réserve en un geste le cadeau qu'il va offrir. Les autres voient qui s'en occupe, mais **le destinataire ne voit jamais rien** : ni « réservé », ni « acheté », ni compteur, ni notification.

**100 % gratuit** : GitHub (code) · Cloudflare (la web app) · Supabase (comptes, base de données, photos).

---

## Fonctionnalités

- **Comptes** : inscription, connexion, déconnexion, mot de passe oublié, pseudonyme et couleur d'avatar, suppression du compte. La session est conservée d'une visite à l'autre.
- **Salons** : création (nom, icône, date facultative), code d'invitation de 8 caractères et lien d'invitation (partage natif sur téléphone), rejointure par code ou par lien (y compris sans compte au départ), liste des membres, départ, nouveau code (l'ancien cesse de fonctionner), retrait d'un membre, transmission du salon, suppression définitive avec confirmation (il faut retaper le nom).
- **Ma liste** : ajout ultra-rapide (seul le nom est obligatoire), puis détails facultatifs : photo depuis le téléphone ou l'ordinateur (redimensionnée avant l'envoi), lien boutique, prix, catégorie, taille/couleur/modèle, préférences, commentaire, niveau d'envie. Modification, suppression, réorganisation, filtre par catégorie, compteur.
- **Les listes des autres** : cartes avec photo, prix, catégorie, lien ; filtre « Disponibles » ; « Je prends ce cadeau ! » avec confirmation ; statuts *Disponible*, *Réservé par…*, *Acheté par…* ; passage à « Acheté » et annulation (avec confirmation).
- **À offrir** : tous les cadeaux que je me suis engagé·e à offrir, tous salons confondus, avec le budget estimé.
- **Recherche** d'un membre ou d'un cadeau dans un salon, **lien direct** vers un cadeau (lisible uniquement par les membres du salon).
- **Actualisation automatique** des réservations (toutes les 8 secondes, et au retour sur l'onglet) et **notifications discrètes** dans l'app pour les membres qui consultent les listes des autres (« Thomas a réservé… », « … est de nouveau disponible »). Jamais pour le destinataire.
- Pensée pour le **smartphone**, confortable sur tablette et ordinateur, **installable** sur l'écran d'accueil (iPhone : Safari → Partager → *Sur l'écran d'accueil*).

## Comment la surprise est protégée

La règle n'est pas appliquée par l'interface : elle est appliquée **par la base de données**, si bien qu'aucune manipulation d'URL, de requête ou de réponse ne peut la contourner.

1. Les réservations vivent dans une table séparée (`reservations`) ; la table des cadeaux ne contient aucune information de réservation.
2. Une règle de sécurité PostgreSQL (*Row Level Security*) ne renvoie une réservation qu'aux membres du salon **dont l'identifiant est différent de celui du propriétaire du cadeau**. Pour Anne, la table des réservations de ses cadeaux est tout simplement vide, quelle que soit la requête (filtre, comptage, jointure…).
3. Aucune écriture directe n'est autorisée : réserver, passer à « acheté » et annuler passent par des fonctions serveur qui vérifient d'abord que l'appelant est membre du salon et n'est pas le destinataire, **avant** de regarder l'état du cadeau. Anne reçoit donc exactement la même réponse que son cadeau soit réservé ou non.
4. La double réservation est impossible : l'identifiant du cadeau est la clé primaire de la table des réservations. Si deux personnes cliquent au même instant, la base n'en accepte qu'une ; l'autre reçoit « Trop tard : quelqu'un vient de réserver ce cadeau ».
5. La table des réservations n'est volontairement pas diffusée en temps réel (les événements de suppression échappent aux règles de lecture) : l'actualisation se fait par interrogation périodique, filtrée par les mêmes règles.
6. Les photos sont dans un espace de stockage **privé** : seuls les membres du salon peuvent les lire, via des liens temporaires d'une heure.
7. Une personne extérieure au salon ne voit rien : ni le salon, ni ses membres, ni les cadeaux, ni les photos.

Tout cela est vérifié automatiquement (voir *Tests*).

## Technologies

| Rôle | Choix |
|---|---|
| Web app | React 19 + TypeScript, Vite, React Router, TanStack Query |
| Design | CSS sur mesure (aucun framework), typographies Fraunces et Manrope auto-hébergées |
| Comptes | Supabase Auth (e-mail + mot de passe) |
| Base de données | PostgreSQL (Supabase) avec Row Level Security et fonctions serveur |
| Photos | Supabase Storage (privé) |
| Hébergement | Cloudflare Workers, fichiers statiques (déploiement automatique à chaque push) |
| CI | GitHub Actions : Supabase local dans Docker + tests de sécurité + parcours navigateur Playwright |

## Organisation du code

```
supabase/migrations/      schéma, règles de sécurité, fonctions serveur, stockage (le cœur de la confidentialité)
src/lib/                  client Supabase, requêtes (api.ts), session, photos, erreurs
src/components/           cartes cadeau, formulaire d'ajout, feuilles modales, réservation…
src/pages/                accueil, connexion, tableau de bord, invitation, profil, « À offrir »
src/pages/room/           salon, ma liste, liste d'un membre, fiche cadeau, réglages
tests/security.test.mjs   scénarios 1 à 8 + attaques, via la vraie API
tests/e2e-ui.mjs          parcours complet dans Chromium (4 comptes), trafic réseau inspecté
scripts/                  application des migrations, génération des icônes
```

## Administration

- **Tableau de bord Supabase** (supabase.com → projet `ruban`) : *Authentication → Users* pour voir ou supprimer des comptes ; *Table Editor* pour consulter les données ; *Storage → gift-images* pour les photos.
  ⚠️ Le tableau de bord Supabase contourne les règles de sécurité : il montre les réservations. Évitez de le consulter si vous êtes vous-même membre d'un salon !
- **Cloudflare** (*Workers & Pages → ruban*) : *Deployments* pour l'historique des mises en ligne ; *Settings → Domains & Routes* pour un nom de domaine personnalisé (pensez alors à l'ajouter dans Supabase → *Authentication → URL Configuration*).
- **Clés publiques** : l'adresse et la clé *publishable* Supabase sont dans `.env.production` (publiques par conception).
- **Mises à jour du backend** : toute nouvelle migration dans `supabase/migrations/` est appliquée automatiquement par l'action *Déployer le backend*, si le secret GitHub `SUPABASE_ACCESS_TOKEN` et la variable `SUPABASE_PROJECT_REF` sont définis (*Settings → Secrets and variables → Actions*). Ajoutez aussi la variable `SITE_URL` (adresse de l'app) pour que les liens des e-mails pointent au bon endroit.
- **Veille** : l'action *Garder Supabase éveillé* interroge la base chaque jour pour que le projet gratuit ne soit pas mis en pause.

## Développement local

Prérequis : Node 22 et Docker.

```bash
npm install
npm run local:start              # Supabase complet en local (Docker), migrations appliquées
cp .env.example .env             # puis collez la clé PUBLISHABLE_KEY affichée
npm run dev                      # http://localhost:5173
```

## Tests

```bash
SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_KEY=<clé publishable> npm test     # sécurité, via l'API
BASE_URL=http://localhost:5173 npm run test:e2e                                  # parcours navigateur
```

Les mêmes tests tournent sur GitHub à chaque push (onglet *Actions → Vérifications*, captures d'écran en pièce jointe). Ils couvrent :

1. Anne crée un salon, Thomas le rejoint par lien et Sophie par code.
2. Anne ajoute 10 cadeaux ; Thomas en réserve 2, Sophie 1 ; Anne voit toujours ses 10 cadeaux sans aucune indication (texte de la page **et** réponses réseau inspectés).
3. Thomas et Sophie voient les 3 réservations et leurs auteurs ; impossible de réserver un cadeau déjà pris.
4. Thomas annule : le cadeau redevient disponible pour Sophie (sans recharger la page), qui le réserve.
5. Thomas passe un cadeau en « Acheté » : Sophie le voit et reçoit une notification discrète ; Anne, restée sur sa liste, ne reçoit rien et ne voit rien.
6. Anne forge des requêtes (filtres, comptage, jointures, appels de fonctions, écritures directes) : aucune information ; réponses identiques que le cadeau soit réservé ou non.
7. Une personne extérieure ne peut ni voir ni modifier quoi que ce soit, photos comprises.
8. Six réservations simultanées du même cadeau : une seule est acceptée (répété sur 4 cadeaux).

S'y ajoutent : gestion du salon (nouveau code, retrait, départ, transmission, suppression), réorganisation, suppression de compte.
