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

Les données restent dans le navigateur de chaque appareil (IndexedDB), qui peut les effacer : faire régulièrement
une sauvegarde complète (Paramètres › Sauvegarde) et la conserver hors de l'appareil.

## Organisation

```text
src/
  domain/          règles pures : dilutions, cuve, recettes, chrono, codes d'archive, étiquettes, sauvegarde, import
  application/     cas d'usage : séances, bidons, évaluations, export / import
  infrastructure/  base IndexedDB (Dexie), son, écran, téléchargement, apparence
  features/        écrans
  components/      composants partagés
  seed/            catalogue, recettes et sources
  styles/          thèmes et mise en page
  tests/
```

Règles : aucune donnée fabricant inventée ; une version publiée du schéma Dexie ne se modifie pas
(ajouter la version suivante avec sa migration) ; les données initiales n'écrasent jamais les modifications locales.

## Écarts et conventions

- Cuve de 500 ml : un seul film (135 ou 120). La configuration « 2 films 135 » (§5.1, §13) n'est pas proposée.
- Agent mouillant : 30 s, d'après la fiche atelier Kentmere 200 & 400 (guide FOMA : 1 min, réglable dans Paramètres).
- Chrono : START au début du versement. La durée réelle va de START à l'appui sur « Vider maintenant ».
- Un cycle ne démarre pas si un bidon manque, est épuisé, trop vieux (arrêt : 14 jours), plein de sa capacité
  (fixateur : 24 films par litre) ou si son volume est insuffisant. Une fois le film dans la cuve, rien n'est bloqué.

- Recettes essayées à l'atelier : PAN 200 en 135, PAN 400 en 120. L'autre format de chacune reste « à valider ».
- Couleurs : six palettes d'accent, sans rouge (réservé aux alertes). Le contraste est vérifié par les tests.

## Sauvegarde et import

- « Sauvegarde complète » : tout, sauf la date de dernière sauvegarde. « Données de référence » : pellicules,
  produits, recettes, cuve et réglages.
- L'import affiche un aperçu avant toute écriture, télécharge une sauvegarde de l'appareil, puis s'applique en une
  seule transaction. En cas de conflit, la version de l'appareil est gardée sauf choix contraire.
- Deux films différents portant le même numéro interdisent la fusion : aucun numéro n'est jamais réattribué.
- Un bidon venu d'un fichier reste « à confirmer » dans Chimie avant tout usage.
- Une évaluation par film. Une correction de mesure s'ajoute à la séance sans effacer la valeur d'origine.
- Format décrit dans `src/domain/backup.ts` (`schemaVersion: 2` ; les fichiers de version 1 restent importables,
  mais une application antérieure à la 0.4.0 refuse un fichier de version 2).

## Historique

- **Film déjà développé** : Historique › Saisir un film déjà développé. Pellicule et date suffisent ; rien n'est
  déduit pour un champ vide. La saisie reste modifiable, sans changer de numéro. Elle ne crée pas de recette. Les
  compteurs de bidons ne changent que pour les bidons cochés.
- **Suppression** : en bas de la fiche du film, définitive et en deux temps. Le numéro n'est jamais réattribué. Par
  défaut les bidons gardent le film dans leur compteur (reporté dans le solde initial). Importer une sauvegarde
  antérieure fait revenir le film.

## Étiquettes

90 × 60 mm par défaut, 8 par feuille A4, dimensions réglables sur l'écran Étiquettes. Imprimer à 100 %
(« taille réelle »), sans ajustement à la page. Pas de QR code en V1 (facultatif).

« Envoyer par mail (PDF) » prépare le PDF sur l'appareil et ouvre le partage du système : l'application n'envoie
rien elle-même et ne choisit pas le destinataire. Sans partage de fichiers, télécharger le PDF et le joindre. Les
caractères hors alphabet latin (emoji…) apparaissent « ? » dans le PDF.

## Limites connues

- Aucune alerte n'est garantie écran verrouillé ou application en arrière-plan : garder un chronomètre de secours.
- Après un rechargement, le son revient au premier appui sur l'écran.
- La page ne peut pas vérifier qu'un fichier téléchargé a bien été enregistré : le contrôler.
- Impression non testée sur une imprimante réelle : mesurer une première feuille avant d'utiliser des planches
  autocollantes.
- Partage du PDF non testé sur un téléphone réel.

## Avancement V1

- [x] Socle PWA, thèmes clair / sombre / système, déploiement Netlify
- [x] Schéma IndexedDB (v3) et données sourcées
- [x] Parcours film → recette → simulateur → préparation, calculateur de dilution
- [x] Cycle guidé : séances persistées, chronos, alertes, maintien de l'écran, reprise, abandon
- [x] Lots de bains : prélèvements, restitutions, contrôles, capacité
- [x] Codes d'archive, historique et recherche, confirmation du film sec
- [x] Impression des étiquettes, évaluation différée, variantes, correction tracée des mesures
- [x] Apparence : palettes, taille du texte, police
- [x] Export / import JSON (Zod), rapprochement des bidons importés
- [x] Saisie d'un film déjà développé, suppression, étiquettes en PDF par mail
- [ ] Saisie manuelle de recettes, ajout de films, profil de matériel, réinitialisation sécurisée
- [ ] Tests E2E dans le dépôt (Playwright) et essais réels iOS / Android
