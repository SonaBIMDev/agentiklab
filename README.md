# ARGENTIKLAB

> Développer. Révéler. Archiver.

Assistant de laboratoire pour le développement de négatifs noir et blanc (135 et 120). PWA locale, en français,
utilisable hors connexion. Référence : `Sources/ARGENTIKLAB_Cahier_des_charges_PWA.md`.

## Démarrer (VS Code)

Prérequis : Node.js 22.12 ou plus récent.

```bash
npm install
npm run dev        # http://localhost:5173
```

| Commande | Rôle |
|---|---|
| `npm run test` | Tests unitaires (Vitest) |
| `npm run typecheck` | Vérification TypeScript |
| `npm run build` | Types, tests puis build de production dans `dist/` |
| `npm run preview` | Sert `dist/` (service worker actif, à utiliser pour tester le hors-ligne) |

## Déployer sur Netlify

Dans Netlify : **Add new project › Import an existing project › GitHub**, puis choisir `SonaBIMDev/agentiklab`.
Les réglages (commande de build, dossier `dist`, version de Node, redirections) sont lus dans `netlify.toml`.
Chaque push sur la branche de production déclenche un déploiement ; un test en échec bloque la publication.

## Installer la PWA

- **Android (Chrome)** : menu ⋮ › Installer l'application.
- **iPhone / iPad (Safari)** : Partager › Sur l'écran d'accueil.
- **Ordinateur (Chrome, Edge)** : icône d'installation dans la barre d'adresse.

Les données restent dans le navigateur de chaque appareil (IndexedDB). Pas encore d'export : ne rien y stocker
d'irremplaçable.

## Organisation

```text
src/
  domain/          règles pures : dilutions, cuve, recettes, simulation, chrono, codes d'archive
  infrastructure/  base IndexedDB (Dexie), données initiales
  features/        écrans
  components/      composants partagés
  seed/            catalogue, recettes et sources
  styles/          thèmes et mise en page
  tests/
```

Règles : aucune donnée fabricant inventée ; une version publiée du schéma Dexie ne se modifie pas
(ajouter `version(2)` avec sa migration) ; les données initiales n'écrasent jamais les modifications locales.

## Écarts et conventions

- Cuve de 500 ml : un seul film (135 ou 120). La configuration « 2 films 135 » (§5.1, §13) n'est pas proposée.
- Agent mouillant : 30 s, d'après la fiche atelier Kentmere 200 & 400 (guide FOMA : 1 min, réglable dans Paramètres).
- Chrono : START au début du versement. La durée réelle va de START à l'appui sur « Vider maintenant ».
- Un cycle ne démarre pas si un bidon manque, est épuisé, trop vieux (arrêt : 14 jours), plein de sa capacité
  (fixateur : 24 films par litre) ou si son volume est insuffisant. Une fois le film dans la cuve, rien n'est bloqué.

## Limites connues

- Aucune alerte n'est garantie écran verrouillé ou application en arrière-plan : garder un chronomètre de secours.
- Après un rechargement, le son revient au premier appui sur l'écran.
- Pas encore de sauvegarde : les données n'existent que dans le navigateur utilisé.

## Avancement V1

- [x] Socle PWA, thèmes clair / sombre / système, déploiement Netlify
- [x] Schéma IndexedDB (v2) et données sourcées
- [x] Parcours film → recette → simulateur → préparation, calculateur de dilution
- [x] Cycle guidé : séances persistées, chronos, alertes, maintien de l'écran, reprise, abandon
- [x] Lots de bains : prélèvements, restitutions, contrôles, capacité
- [x] Codes d'archive, historique et recherche, confirmation du film sec
- [ ] Impression des étiquettes, évaluation différée, correction tracée des mesures
- [ ] Saisie manuelle de recettes, ajout de films, profil de matériel, apparence complète
- [ ] Export / import JSON (Zod)
- [ ] Tests E2E dans le dépôt (Playwright) et essais réels iOS / Android
