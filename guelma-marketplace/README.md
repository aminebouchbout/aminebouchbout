# Souk Guelma — marketplace mobile de la wilaya de Guelma

Application de mise en relation : les habitants vendent des produits dans leur **boutique**
(miel, galettes, artisanat, startups…) et les artisans proposent leurs **services**
(plombier, soudeur, déménagement, transport de marchandises…). Paiement de main à main,
contact par **appel** ou **WhatsApp**.

| Dossier | Contenu | Technologie |
|---|---|---|
| `backend/` | API REST, sécurité, panneau admin (API) | NestJS 11, TypeScript, Prisma, PostgreSQL |
| `mobile/` | Application Android + iOS (arabe / français) | Flutter 3.50 |

## Fonctionnalités

**Application mobile**
- Entrée : créer un compte, se connecter, ou parcourir sans compte (visiteur).
- Inscription : prénom, nom, numéro de téléphone, adresse et mot de passe. Connexion : numéro + mot de passe.
- Accueil : recherche, catégories, services, produits récents (pagination infinie).
- Boutiques : un client crée sa boutique (nom, téléphone, catégorie ; adresse facultative), puis publie ses produits en 3 étapes (catégorie et titre, photos et description, prix et commune).
- Services : choix du métier → liste des prestataires (disponibles d'abord, filtre par commune) → fiche avec nom, téléphone et adresse.
- Favoris, abonnement aux boutiques, avis (seulement après un contact), signalement, blocage.
- Statuts d'annonce : disponible / réservé / vendu, expiration après 45 jours avec « Renouveler ».
- Suppression du compte depuis l'app (exigée par Apple).

**Panneau admin (API `/v1/admin/*`)** — accès total : voir, ajouter, modifier, supprimer
utilisateurs, boutiques, annonces, prestataires, catégories, communes, avis et signalements ;
créer un compte ou une boutique à la place d'un vendeur ; réinitialiser un mot de passe oublié.
Connexion email + mot de passe + code 2FA, corbeille de 30 jours, journal d'audit.

## Sécurité (résumé)

Choix assumé : pas de vérification par SMS. Le numéro saisi à l'inscription n'est donc pas prouvé ;
quelqu'un peut s'inscrire avec le numéro d'une autre personne. Les signalements, le blocage et le
bannissement par l'admin limitent ce risque.

- Le numéro et l'adresse ne sont **jamais** dans les listes publiques : révélés à un utilisateur connecté qui clique sur Contacter, avec une limite de 50 par jour (anti-robots).
- Mots de passe hachés (scrypt), 8 caractères minimum, mots de passe trop simples ou égaux au numéro refusés.
- Après 5 mots de passe faux, le compte est bloqué 15 minutes. Même message d'erreur que le numéro existe ou non.
- Mot de passe oublié : l'admin définit un mot de passe provisoire ; changer son mot de passe déconnecte les autres appareils.
- Jetons d'accès de 15 minutes, jetons de rafraîchissement hachés et renouvelés à chaque usage ; la réutilisation d'un ancien jeton coupe toutes les sessions.
- Chaque modification vérifie côté serveur que l'utilisateur est propriétaire de la ressource.
- Photos : type réel vérifié, recompressées en WebP, métadonnées (GPS) supprimées. Seules nos propres URL d'images sont acceptées.
- Champs inconnus refusés, limites de débit, en-têtes de sécurité HTTP (helmet), erreurs sans détails internes.
- Bannissement : effet immédiat, toutes les sessions coupées.

## Démarrer en développement

Prérequis : Node.js 22, PostgreSQL 16, Flutter 3.50.

```bash
cd backend
cp .env.example .env            # puis remplacer chaque secret
npm install
npx prisma migrate deploy       # crée les tables
npm run db:seed                 # 34 communes de Guelma + catégories
npm run dev                     # API sur http://localhost:3000
npx ts-node --transpile-only scripts/demo-data.ts   # facultatif : données de démonstration
```

Créer le premier compte admin (le secret 2FA s'affiche une seule fois) :

```bash
ADMIN_PASSWORD='un-mot-de-passe-long' npm run admin:create -- admin@exemple.dz SUPER_ADMIN
```

Application mobile :

```bash
cd mobile
flutter pub get
flutter run --dart-define=API_URL=http://10.0.2.2:3000     # émulateur Android
```

Alternative : `docker compose up --build` à la racine (PostgreSQL + API).

## Tests

```bash
cd backend && npm test      # 57 tests (unitaires + API sur une vraie base PostgreSQL)
cd mobile && flutter analyze && flutter test
```

Les tests API utilisent la base `guelma_test` (variable `TEST_DATABASE_URL`).

## Mise en production — à faire

- [ ] Générer de vrais secrets (`openssl rand -hex 32`).
- [ ] Base PostgreSQL managée en Europe, sauvegardes quotidiennes, restauration testée.
- [ ] Stockage objet + CDN pour les photos.
- [ ] Stockage Redis pour les limites de débit si plusieurs serveurs.
- [ ] Interface web du panneau admin (l'API est prête).
- [ ] Notifications push (Firebase), alertes de recherche.
- [ ] Sentry, tests de charge, audit de sécurité externe.
- [ ] Vérification juridique : loi 18-07 (données personnelles, hébergement à l'étranger), loi 18-05.
- [ ] Comptes Google Play et Apple Developer, icône, captures d'écran, politique de confidentialité.
