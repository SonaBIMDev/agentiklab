# ARGENTIKLAB — Cahier des charges PWA

> Développer. Révéler. Archiver.

**Version du cahier des charges :** 1.1 — 30 novembre 2026  
**Périmètre :** développement manuel de négatifs argentiques noir et blanc, formats 135 (35 mm) et 120. Application personnelle, extensible, en français, utilisable hors connexion sur smartphone et ordinateur.

## 1. Vision et parcours principal

ARGENTIKLAB est un assistant de laboratoire : je choisis une pellicule dans un catalogue, je sélectionne une recette compatible avec ma chimie, j'ajuste le rendu souhaité via le simulateur, puis l'application me guide de la mise en spire au séchage. Elle chronomètre chaque bain, me rappelle les inversions et conserve les paramètres réellement utilisés. Chaque pellicule reçoit un numéro d'archive imprimable pour retrouver son historique à partir de sa pochette de négatifs.

```mermaid
flowchart TD
  A[Choisir une pellicule et son format] --> B[Choisir EI et recette compatible]
  B --> C[Simuler le rendu et choisir le temps]
  C --> D[Préparer la chimie et contrôler les bains]
  D --> E[Mise en spire]
  E --> F[Cycle guidé avec chronos et alertes]
  F --> G[Séchage et confirmation]
  G --> H[Enregistrement de la séance]
  H --> I[Étiquette unique et archivage]
  I --> K[Recherche par numéro dans historique]
  K --> J[Évaluation différée du résultat et recette personnelle]
```

### Principes de conception

- Le parcours de développement prime sur la gestion administrative : démarrer un nouveau film en quelques interactions.
- Une seule action principale par écran, utilisable avec des gants, caractères lisibles et boutons larges.
- Le calcul des doses et la préparation des chronomètres sont automatiques ; les manipulations physiques sont toujours confirmées par l'utilisateur.
- Aucun compte ni serveur obligatoire en V1. Fonctionnement local-first et hors connexion après installation initiale.
- Ne jamais confondre une indication du fabricant, une recette externe et un essai personnel ; ne jamais garantir le rendu d'un négatif.

## 2. Navigation

| Menu | Fonction |
|---|---|
| Accueil | Nouveau développement, reprendre une séance, état des bains, derniers films |
| Pellicules | Catalogue par marque, modèle, ISO nominal et format ; favoris ; ajout/modification |
| Recettes | Combinaisons film/révélateur, sources, versions, réglages personnels |
| Chimie | Produits, préparation des bains, contrôle d'épuisement et réutilisation |
| Historique | Recherche par identifiant, film, date, appareil, recette ; détail et étiquette |
| Calculateur | Dilution, volume, temps personnalisé ; également intégré au parcours |
| Paramètres | Apparence, matériel, alertes, sauvegarde JSON, restauration/importation |

Sur mobile : barre de navigation courte (Accueil, Films, Chimie, Historique, Paramètres), les recettes et le calculateur étant accessibles depuis les écrans concernés. Le mode développement prend tout l'écran, avec une sortie explicite et une reprise persistante.

## 3. Catalogue et sélection du film

Premier écran : liste filtrable de marques et modèles, avec recherche et favoris. Préselectionner les produits habituels, sans imposer Kentmere à tous les utilisateurs.

Données initiales : Kentmere PAN 200 et PAN 400, chacun en 135 et 120. L'ISO nominal est distinct de l'indice d'exposition choisi (EI). Par défaut, EI = ISO nominal. Ajouter au catalogue Ilford, Kodak, Foma, etc. au besoin, sans créer de temps non sourcés.

Champs : marque, modèle, ISO nominal, formats, nombre de vues éventuel, procédé, description du rendu, fiche fabricant, photo facultative, statut actif/archivé. Pour une séance : format, EI réel, quantité de films, appareil (facultatif), date de prise de vue (ou période, facultative), description du sujet et notes facultatives.

Filtrer les recettes par film, format, EI, révélateur, dilution, température, méthode de traitement et agitation. En absence de correspondance, afficher « recette non disponible » et proposer une saisie manuelle documentée ; ne pas extrapoler automatiquement un temps d'un autre film ou d'un autre révélateur.

## 4. Recettes et simulateur de temps de révélation

### 4.1 Provenance et versionnement

Chaque recette contient : film et format(s), EI, révélateur exact, dilution, température, mode de traitement, temps en secondes, agitation (nombre d'inversions, durée, intervalle), pré-mouillage, source URL, date/version de la fiche, page/ligne pertinente, date de vérification, commentaire et statut.

Séparer le type de source (`manufacturer`, `community`, `personal`, `manual`) du statut de validation personnelle (`untested`, `tested`, `validated`). Une variante personnelle dérive d'une recette par `parentRecipeId` ; elle ne remplace jamais la référence d'origine. Une donnée constructeur ne doit pas être déduite d'une recette portant seulement un nom de chimie proche.

### 4.2 Données initiales pour l'atelier

Cuve à inversions, 20 °C, EI nominal. Les temps ci-dessous sont des références de départ, non des mesures de contraste. Les deux lignes officielles DD-X sont des exemples de recettes constructeur (produit non détenu actuellement).

| Film | Format | EI | Révélateur | Dilution | Temps | Provenance |
|---|---|---:|---|---|---|---|
| PAN 200 | 135, 120 | 200 | ADOX Adonal / Rodinal | 1+25 | 10:00 (600 s) | Base communautaire [S3], à valider |
| PAN 400 | 135, 120 | 400 | ADOX Adonal / Rodinal | 1+25 | 11:30 (690 s) | Base communautaire [S3], à valider |
| PAN 200 | 135, 120 | 200 | ILFORD DD-X | 1+4 | 09:00 (540 s) | Fabricant [S1], exemple |
| PAN 400 | 135, 120 | 400 | ILFORD DD-X | 1+4 | 11:30 (690 s) | Fabricant [S2], exemple |

La table communautaire comporte aussi des valeurs concurrentes (PAN 200/120 à 6 min, PAN 400 à 7 min 30). Conserver la provenance de ces écarts et ne pas les moyenner ; 10:00 et 11:30 sont les choix d'atelier déjà retenus. La documentation Kentmere consultée ne fournit pas de temps Adonal ni de relation mesurée temps/contraste pour cette combinaison. Les recettes constructeur DD-X ne sont pas transférables à Adonal.

### 4.3 Simulateur — avant le lancement du cycle

Après la sélection de la recette, afficher :

- Film, format, EI, révélateur, dilution, température, temps de référence et provenance cliquable.
- Caractère du film selon le fabricant : PAN 200, contraste naturellement plus prononcé ; PAN 400, large gamme tonale et latitude d'exposition.
- Choix visuel « Plus doux / Référence / Plus contrasté », curseur de variation de temps (par défaut -20 % à +20 %, pas de 5 %), et champ numérique en min:s.
- Courbe sensitométrique **schématique** (densité/log exposition), montrant surtout la variation des hautes lumières ; éventuellement trois vignettes de la même image illustrative ou une photo importée localement avec traitement numérique, clairement identifiées comme simulations non prédictives.
- Temps résultant en gros caractères, explication qualitative du rendu, possibilité de revenir à la référence et bouton « Valider et préparer ».

Les fiches Kentmere [S1, S2] autorisent d'ajuster la durée de développement pour adapter le contraste. À exposition et conditions de traitement constantes, allonger la révélation tend à augmenter la densité et le contraste, surtout dans les hautes lumières ; raccourcir tend à les réduire. Les ombres dépendent surtout de l'exposition. Un temps accru ne récupère pas des détails jamais enregistrés. Le grain apparent peut évoluer, sans loi quantitative générale.

Si une source fabricant fournit des temps mesurés pour plusieurs niveaux de contraste, utiliser ces points et leurs limites ; n'interpoler qu'avec méthode explicitée et validée. Sinon, appliquer uniquement une correction expérimentale relative :

```ts
const adjustedSeconds = Math.round(baseSeconds * (1 + adjustmentPercent / 100));
```

| Variation expérimentale | PAN 200 (base 10:00) | PAN 400 (base 11:30) |
|---:|---:|---:|
| -20 % | 08:00 | 09:12 |
| -10 % | 09:00 | 10:21 |
| 0 % | 10:00 | 11:30 |
| +10 % | 11:00 | 12:39 |
| +20 % | 12:00 | 13:48 |

Afficher « estimation expérimentale, pas une préconisation chiffrée du fabricant » pour ces corrections. Ne pas simuler un push/pull par le même curseur : changement d'EI = nouvelle recette documentée. V1 : température de référence 20 °C ; si une autre température est saisie, demander une recette adaptée ou un réglage manuel sourcé, sans correction générique automatique. Enregistrer séparément temps de référence, correction, temps cible et temps réel. Enregistrer aussi le rendu attendu sélectionné, le pourcentage de correction et la version de la recette. Dans l’historique, les afficher côte à côte avec le résultat observé, que l’utilisateur peut renseigner ultérieurement (§9.3). Ne jamais recalibrer automatiquement le simulateur à partir d’une appréciation subjective.

## 5. Matériel, volumes et préparation

### 5.1 Profil de matériel initial

- Cuve Paterson Universal PTP115, deux spires réglables 135/120.
- Éprouvettes AP 50 ml et 1 L ; trois seringues graduées ; thermomètre ; pièce totalement obscure ; pinces de séchage maison ; gants, lunettes de protection et ciseaux/ouvre-cartouche à prévoir.
- Deux bidons Ahel Riviera 1 L : arrêt et fixateur.

| Configuration | Minimum cuve (ml) | Révélateur (ml) | Autres bains (ml) |
|---|---:|---:|---:|
| 1 film 135 | 290 | 300 | 500 |
| 1 film 120 | 500 | 500 | 500 |
| 2 films 135 | 580 | 600 | 600 |

Deux films ne peuvent être traités ensemble que si leur recette complète est identique. Prévoir un profil de cuve modifiable (capacité, configurations, volumes minimum/maximum utilisables). Contrôler les marquages physiques de la cuve ; ne jamais autoriser un volume inférieur au minimum ni supérieur à la capacité.

### 5.2 Produits et calculateur

| Fonction | Produit | Dilution | Gestion |
|---|---|---|---|
| Révélateur | ADOX Adonal | 1+25 | Neuf à chaque séance ; bain perdu |
| Arrêt | ADOX Adostop Eco | 1+19 | Bidon 1, réutilisable si efficace |
| Fixation | ILFORD Rapid Fixer | 1+4 | Bidon 2, réutilisable si efficace |
| Agent mouillant | FOMA Fotonal | 1+200 | Bain final neuf, eau déminéralisée de préférence |

Formule pour 1+N : concentré = volume final / (1+N) ; eau = volume final - concentré. Conserver la précision interne, afficher les valeurs arrondies à deux décimales ou selon précision du matériel. Pour Adonal, appliquer le minimum ADOX de 5 ml de concentré par film [S4].

| Adonal 1+25 | Concentré | Eau |
|---:|---:|---:|
| 300 ml | 11,54 ml | 288,46 ml |
| 500 ml | 19,23 ml | 480,77 ml |
| 600 ml | 23,08 ml | 576,92 ml |

| Préparation | Concentré | Eau | Volume final |
|---|---:|---:|---:|
| Adostop 1+19 | 50 ml | 950 ml | 1 000 ml |
| Rapid Fixer 1+4 | 200 ml | 800 ml | 1 000 ml |
| Fotonal 1+200 | 2,49 ml | 497,51 ml | 500 ml |
| Fotonal 1+200 | 2,99 ml | 597,01 ml | 600 ml |

L'écran de préparation doit indiquer pour chaque produit « à préparer neuf », « à prélever dans le bidon » ou « à remplacer ». Ne jamais ajouter d'eau à un bain déjà à sa dilution de travail. Température cible commune : 20 °C ; saisir les températures mesurées et signaler les écarts (les bains doivent rester proches de celle du révélateur).

Checklist : produits et volumes, thermomètre, cuve et spires sèches, pièce obscure, bains vérifiés, protection, zone de séchage et récipients de récupération. Pour deux séances consécutives, rincer la cuve et utiliser une spire parfaitement sèche.

## 6. Cycle de développement assisté

Toutes les étapes affichent numéro, nom, produit, volume, dilution, température, consigne, durée, agitation, destination du bain et action suivante. Pour chaque bain, afficher en permanence un statut textuel « Réutilisable » ou « Bain perdu / non réutilisable », ainsi que la destination exacte à la vidange. Ne pas se limiter à une couleur ou à un pictogramme. Les étapes manuelles n'ont pas de faux chronomètre obligatoire. Les étapes temporisées affichent le temps préchargé et un bouton **START** ; aucune saisie répétitive du temps.

| # | Étape | Durée / agitation | Action / destination |
|---:|---|---|---|
| 1 | Mise en spire | Manuel | Noir absolu ; verrouiller la cuve avant lumière ; valider |
| 2 | Pré-mouillage (option) | 4 inversions | Eau à 20 °C, vidange immédiate ; pas de bain prolongé |
| 3 | Révélation | Temps simulé et validé ; 4 inversions en 10 s au départ puis à chaque minute | Verser ; START ; tapoter pour chasser bulles ; vider au signal vers récupération chimique |
| 4 | Bain d'arrêt | 00:30, agitation douce | Prélever le volume du bidon 1 ; reverser dans le bidon 1 si efficace, sinon collecte séparée |
| 5 | Fixation | 05:00 si bain efficace ; 4 inversions en 10 s au départ puis à chaque minute | Prélever du bidon 2 ; reverser dans le bidon 2 si efficace, sinon collecte séparée ; ouvrir la cuve après fixation correcte |
| 6 | Rinçage 1 | 5 inversions | Eau neuve, vider |
| 7 | Rinçage 2 | 10 inversions | Eau neuve, vider |
| 8 | Rinçage 3 | 20 inversions | Eau neuve, vider |
| 9 | Agent mouillant | 01:00 selon FOMA [S7] | Bain neuf non réutilisable, agitation douce, sans rinçage ultérieur ; élimination adaptée |
| 10 | Séchage | Indicatif 2–4 h, manuel | Suspendre par les extrémités avec lest léger ; sans essuyage ; confirmer film sec |
| 11 | Archivage | Manuel | Découper film sec, ranger en pochette ; afficher le numéro et les informations à inscrire sur l’étiquette (§9.1) ; imprimer ou recopier |

Le pré-mouillage reste une préférence d'atelier, désactivée par défaut pour une nouvelle recette Kentmere car le fabricant déconseille ce traitement. Si le profil personnel l'active, afficher un avertissement et mémoriser le choix. Durée d'arrêt 30 s : protocole d'atelier. Fixation 5 min : valeur d'atelier conditionnée par le test d'efficacité (voir §8). Le Fotonal est réglé sur 60 s, conformément au guide FOMA ; le précédent réglage personnel de 30 s peut rester éditable et identifié comme tel. Ne pas modifier une recette historique en rétroactif.

### 6.1 Maquette de l'écran Révélation

```text
ARGENTIKLAB                  Étape 03 / 11
Kentmere PAN 400 · 120 · EI 400
━━━━━━━━━━╺━━━━━━━━━━━━━━━━━━━━━━

                RÉVÉLATION
                 11:30
            [     START     ]

Adonal 1+25          500 ml · 20 °C
19,23 ml concentré + 480,77 ml eau

Agitation : 4 inversions / 10 s
Prochaine agitation : au démarrage

BAIN PERDU — NE PAS RÉUTILISER
À la fin : vider vers récipient de déchets chimiques
Puis : bain d'arrêt · 00:30
```

Pendant le bain : temps restant, temps écoulé, prochain rappel, message « Retourner la cuve 4 fois » pendant la fenêtre d'agitation, bouton discret de confirmation, alerte de fin distincte. En fin de bain, afficher « Vider maintenant » puis « Bain vidé » ; afficher la prochaine étape avec son temps prêt. Aucun démarrage automatique de l'étape suivante avant introduction physique du produit.

### 6.2 Destination des bains : rappel et validation

| Produit | Statut affiché pendant le cycle | Action proposée à la fin |
|---|---|---|
| Adonal | Bain perdu | Collecter le révélateur usagé ; ne jamais remettre dans le concentré |
| Adostop Eco | Réutilisable sous réserve de contrôle | « Remis dans le bidon 1 » ou « Non récupéré / à éliminer » |
| Rapid Fixer | Réutilisable sous réserve de contrôle | « Remis dans le bidon 2 » ou « Non récupéré / à éliminer » |
| Fotonal | Bain neuf, non réutilisable | Ne pas stocker pour le prochain film ; élimination adaptée |
| Eau | Non réutilisable dans le cycle | Vidanger selon les consignes locales |

Pour un bain réutilisable, demander explicitement la destination réellement choisie et le volume restitué (prérempli avec le volume prélevé, modifiable). Si le bain n'est pas remis, proposer « fraction éliminée » ou « lot entier écarté » : ne pas déclarer le reste du bidon épuisé sans motif. Si le contrôle est défavorable, empêcher la restitution dans un lot actif et proposer son remplacement. Enregistrer le choix et la raison éventuelle dans l'historique, sans doubler le compteur de films traités. Pour le révélateur et le Fotonal, aucune option de remise en stock.

## 7. Moteur de chronométrage (exigence critique)

- États : `ready`, `running`, `elapsed`, `awaitingDrain`, `done`, `interrupted`. Session : `draft`, `inProgress`, `drying`, `completed`, `aborted`.
- START au début du versement selon convention affichée ; enregistrer `startedAt`, `targetEndAt`, `drainStartedAt`, `drainCompletedAt`, `actualDurationSec`, événements d'agitation et éventuels retards. La durée cible ne doit pas inclure un délai de manipulation non prévu ; préciser la convention dans la recette.
- Calculer le compte à rebours à partir d'une échéance absolue, non par décrément de `setInterval`. Utiliser aussi une horloge monotone en premier plan pour détecter les changements d'horloge ; sauvegarder les échéances et l'état dans IndexedDB immédiatement.
- Agitation : événement initial à t=0, puis à t=60,120,... strictement avant la fin du bain. Fenêtre de 10 s, compteur de 4 inversions affiché. Pour 11:30, 12 séquences au total (t=0 à t=660 s). Pour 5:00, 5 séquences (t=0 à t=240 s). Ne pas émettre une inversion à l'instant de fin.
- Trois signaux différenciés : début/consigne, agitation, fin/vidange. Pré-alerte optionnelle 10 s avant la fin. Son, vibration et animation paramétrables ; test sonore avant la séance, activation audio par geste utilisateur. Pas de dépendance exclusive au son ou à la couleur.
- En bain actif, ne pas offrir de pause qui ferait croire que la réaction chimique s'arrête. Un acquittement ou silence n'interrompt jamais le chrono ; si besoin, un abandon explicite et documenté garde la durée physique enregistrée.
- Prévenir les doubles START, les sessions actives concurrentes (y compris deux onglets) et le passage involontaire à l'étape suivante ; modification du temps en cours uniquement en action explicite tracée.
- Reprise après verrouillage, fermeture ou rechargement : recalcul à partir des horodatages, signaler les alertes manquées et les dépassements, ne pas rejouer en rafale les anciennes alertes. Jamais d'auto-validation d'une manipulation manquée.
- Écran maintenu actif par Screen Wake Lock si disponible, redemande après changement de visibilité. En PWA, audio, vibrations, notifications et wake lock dépendent du système ; ne pas promettre une alerte fiable écran verrouillé ou application suspendue. Afficher un avertissement, recommander premier plan/écran allumé et chrono physique de secours. Les Service Workers ne constituent pas une horloge temps réel.
- Sauvegarde au lancement et à chaque transition critique. En cas d'erreur de stockage, signal visible et procédure manuelle disponible. Empêcher les mises à jour/rechargements volontaires du service worker pendant un bain actif.

## 8. Gestion des bains réutilisables

Un bidon physique contient un lot de solution de travail. Un nouveau mélange crée un nouvel identifiant de lot ; l'ancien reste consultable. Les films 135 et 120, 200 et 400 peuvent utiliser les mêmes lots de bain d'arrêt et fixateur noir et blanc compatibles. Exemple : après PAN 400/120, reverser 500 ml de chaque bain dans son propre bidon ; pour PAN 200/135, prélever 500 ml de ces mêmes lots, sans redilution. Préparer seulement 300 ml de révélateur neuf.

### Bidon 1 — Adostop Eco

Dilution 1+19, 1 L initial, conservation de solution de travail recommandée par ADOX : 1–2 semaines ; virage du jaune vers vert/bleu = épuisement [S5]. Avertir à 7 jours, demander remplacement à 14 jours pour le profil initial, ou dès virage de couleur. Compteur de films informatif, pas une garantie de capacité.

### Bidon 2 — Rapid Fixer

Dilution 1+4, 1 L initial. ILFORD indique 24 films 135-36 par litre, sans renouvellement [S6] ; suivre les autres formats en équivalents de surface (120 ≈ 1 équivalent comme estimation, 135-24 à documenter). La capacité dépend du volume effectivement récupéré, de l'état et de la contamination. Conservation indicative : jusqu'à 6 mois en flacon plein bien fermé, 1 mois à moitié plein. L'état réel prime.

Test de clarification : mesurer sur un morceau de film non développé, comparer avec le temps initial de la même combinaison film/fixateur ; temps de fixation au moins 2× le temps de clarification courant. Remplacer si le temps courant dépasse 2× celui du bain frais, si la capacité est atteinte, ou si le temps requis excède la plage de la recette. Ne pas compenser un bain épuisé en allongeant indéfiniment. Demander le test avant réutilisation selon fréquence configurable, et afficher « contrôle requis » si inconnu.

Données de lot : identifiant, produit/dilution, date de préparation, volume initial et disponible, date dernier usage, capacité et unité, compteur films/équivalents, état de couleur ou tests de clarification (date, résultat, type de film), conditions de stockage, statut (`active`, `checkRequired`, `expired`, `exhausted`, `discarded`), notes.

Enregistrer chaque prélèvement/restitution et pertes mesurées. Le compteur est incrémenté par film effectivement passé dans le bain, même si la séance est ensuite abandonnée. Éviter les doubles écritures avec une clé unique `sessionId + stepId + batchId` et transaction atomique. Ne pas réintégrer automatiquement un volume disparu. Collecter les solutions usées séparément selon les règles locales, notamment le fixateur argentifère ; éviter l'évier pour les déchets chimiques.

## 9. Historique et étiquetage des négatifs

### 9.1 Identifiant physique

À la création de la séance, réserver un identifiant interne UUID et un code d'archive unique **par pellicule**, par exemple `AL-2026-7K3M-0001`. Le segment court distingue les installations/archives et le compteur est monotone ; collisions contrôlées en base. Une séance de deux films donne deux codes. Les codes réservés/abandonnés ne sont jamais recyclés. L'UUID est la clé d'identité ; le code imprimé est immuable.

À la fin du cycle, présenter le récapitulatif, enregistrer une seule fois, afficher le code avec « Copier », « Imprimer l'étiquette », « Retrouver dans l'historique ». La séance passe à `drying` avant confirmation de film sec puis à `completed`. Il est possible d'imprimer le code dès le séchage ; aucune obligation de laisser l'application ouverte pendant plusieurs heures.

Dernière étape « Archivage et étiquette » : afficher une prévisualisation et une liste des informations à recopier, avec le code permanent mis en évidence. Autoriser la saisie ou la correction de la date de prise de vue et de la description avant ou après impression. La date de développement est distincte de la date de prise de vue ; une période ou une date inconnue est possible. Les informations inconnues restent vides, sans date inventée.

```text
ARGENTIKLAB — ARCHIVES
N° AL-2026-7K3M-0001
Film : Kentmere PAN 400 | 120 | EI 400
Prise de vue : 24/11/2026 (exemple)
Développement : 30/11/2026
Adonal 1+25 | 20 °C | 11:30 (réel)
Description : Portraits, promenade à Nantes
```

Champs de l'étiquette : code unique obligatoire, marque/modèle, format, ISO nominal et EI si différent, date ou période de prise de vue, date de développement, révélateur/dilution, température et durée réelle de révélation, description courte (texte libre). Appareil et emplacement facultatifs dans l'historique. Si une valeur réelle n'est pas connue, afficher « non renseigné », jamais une mesure inventée. Actions : copier le numéro, imprimer une étiquette, imprimer une planche A4, ouvrir la fiche historique. Le modèle Word associé `ARGENTIKLAB_Etiquettes_negatifs_A4.docx` permet aussi de remplir à la main ces mêmes champs.

Impression CSS (format initial 90 × 60 mm, ajustable ; feuille A4 de 8 étiquettes, deux colonnes, quatre rangées ; noir sur blanc, 100 %). Code lisible obligatoire ; QR facultatif encodant l'identifiant, sans dépendance à une URL distante. Coller sur la pochette d'archivage, jamais sur l'émulsion ou directement sur les bandes de négatifs. Réimpression à tout moment sans créer un nouvel identifiant. Une description longue reste intégrale dans l'historique ; avertir si elle doit être abrégée sur l'étiquette.

### 9.2 Contenu de l'historique

Recherche plein texte et exacte par code, filtre par date de prise de vue ou de développement, description, marque, modèle, format, EI, appareil, révélation et résultat. Chaque séance contient un instantané des paramètres et sources, temps cible/réel, température mesurée, doses, lots de bains, événements de chronométrage, incidents, date d'archivage et code(s) de film. Modifier les notes et l'évaluation sans modifier silencieusement les mesures enregistrées ; si correction nécessaire, tracer le changement. Recettes et produits archivés ne suppriment pas les historiques associés.

Après numérisation : appréciation du contraste (trop doux / équilibré / trop fort), densité, détail des ombres/hautes lumières, grain, note, observations, appareil, sujet, emplacement de rangement et images optionnelles. Bouton « Réutiliser cette recette » ou « Créer une variante personnelle ». Comparer les séances à conditions similaires, sans déduire une loi de contraste de notes subjectives.

### 9.3 Retour d'expérience différé (V1)

Depuis Historique, saisir ou rechercher le numéro inscrit sur la pochette (recherche exacte insensible à la casse, espaces périphériques ignorés). Ouvrir la fiche de la pellicule et sélectionner « Renseigner le résultat » ou « Modifier l'évaluation » à n'importe quel moment après séchage ou numérisation. Le développement peut être archivé sans attendre cette évaluation.

| Paramètres enregistrés (lecture seule) | Résultats à renseigner (facultatifs) |
|---|---|
| Film, format, ISO/EI (date de prise de vue et description modifiables séparément) | Contraste observé : trop doux / équilibré / trop fort |
| Recette, source, température, dilution et agitation | Densité : trop faible / correcte / trop forte |
| Temps de référence, correction en %, rendu attendu | Détails dans les ombres et hautes lumières : faibles / satisfaisants / bons |
| Temps cible et temps réellement effectué | Grain : fin / modéré / marqué ; netteté et défauts éventuels |
| Pré-mouillage, lots, incidents et destination réelle des bains | Note sur 5, commentaire libre, date d'évaluation |

Afficher le rendu attendu et observé côte à côte. Exemple fictif : AL-2026-7K3M-0001, PAN 400, base 11:30, +10 %, cible 12:39, réel 12:39, attendu « plus contrasté », résultat « trop contrasté, hautes lumières difficiles ». L'utilisateur peut repartir de la recette et choisir un temps différent pour un prochain film. Ne pas modifier la séance d'origine ni en déduire automatiquement un temps constructeur. Statuts « À évaluer » / « Évalué », filtre dédié et date de dernière modification. Les évaluations, descriptions et dates de prise de vue font partie de l'export/import JSON ; préserver leurs liens avec le code d'archive. Une correction de mesure historique doit être tracée, une modification de commentaire ou d'évaluation ne change pas le code.

## 10. Paramètres de l'application

| Groupe | Réglages |
|---|---|
| Thème | Clair, sombre, système |
| Couleurs | Plusieurs palettes d'accent (ambre, bleu, vert sauge, monochrome) ; contraste accessible |
| Typographie | Taille XS/S/M/L/XL ou curseur 85–150 % ; style système, sans-serif, serif, monospace selon préférence ; chrono à chiffres tabulaires |
| Interface | Langue FR initiale, unités ml/°C, aperçu immédiat, restauration des valeurs par défaut |
| Alertes | Son agitation, fin, pré-alerte, volume si supporté, vibration si supportée, test, maintien écran actif |
| Matériel | Profil de cuve, spires, volumes, bidons, précision de dosage |
| Protocole | Produits favoris, pré-mouillage par défaut, agitation, température, seuils de contrôle |
| Données | Export JSON, import JSON, historique, réinitialisation sécurisée, dernière sauvegarde |
| Étiquettes | Dimensions, préfixe et format pour futurs identifiants, impression A4 |

Appliquer les réglages par variables CSS (`--font-scale`, `--font-family`, `--accent`, `--surface`, `--text`). Les boutons et zones de chrono restent utilisables au zoom élevé ; cibles tactiles au moins 44 × 44 px. États critiques affichés par texte/icône et couleur, respect du contraste WCAG AA. Persister les préférences localement.

## 11. Exportation / importation JSON

### Export

Proposer « Sauvegarde complète » (catalogues, recettes, matériel, réglages, lots, journaux d'utilisation, séances, films, évaluations, identifiants et compteurs) ou « Données de référence uniquement » (sans données d'activité). Télécharger un fichier UTF-8 daté, versionné et réimportable. Pour les photos facultatives, décider en V2 d'un export avec pièces jointes (ou JSON avec médias encodés et limite de taille) ; en V1 pas de médias locaux promis dans un JSON qui ne les contient pas.

```json
{
  "app": "argentiklab",
  "schemaVersion": 1,
  "exportedAt": "2026-11-30T10:18:00Z",
  "scope": "full",
  "data": {
    "films": [], "chemicals": [], "recipes": [], "equipment": [],
    "batches": [], "batchUsages": [], "sessions": [], "filmRuns": [],
    "stepRuns": [], "evaluations": [], "archiveNamespaces": [], "settings": {}
  }
}
```

### Import — choix explicite de l'historique

1. Sélectionner le fichier, analyser sa taille, son format et sa version, valider le schéma et les relations ; aucune écriture à ce stade.
2. Présenter un aperçu (films, recettes, réglages, séances, conflits, lots). Choisir si les données de référence et les paramètres locaux doivent être fusionnés ou remplacés.
3. Poser explicitement : **« Souhaites-tu conserver ton historique actuel ? »**

| Option | Effet |
|---|---|
| Conserver et fusionner (défaut) | Garder les séances locales et ajouter celles importées, dédoublonnées par UUID ; résoudre les divergences explicitement |
| Conserver, sans importer l'historique du fichier | Importer seulement les données de référence et éventuellement les paramètres ; garder les séances, lots et usages locaux |
| Remplacer par l'historique importé | Après sauvegarde et confirmation, remplacer l'activité locale par celle du fichier ; un fichier sans historique doit être signalé comme suppression totale, jamais implicite |

Traiter lots, usages, séances et films archivés comme un ensemble cohérent : les compteurs ne sont pas additionnés aveuglément, mais recalculés depuis les usages uniques et les éventuels soldes initiaux documentés. Si seul le catalogue est remplacé, préserver les instantanés historiques et les références encore nécessaires (archiver plutôt que casser un lien). Importer les lots actifs d'une autre installation ne prouve pas leur état physique : demander une réconciliation manuelle, ne jamais présumer qu'ils correspondent aux bidons présents.

4. Avant modification, générer une sauvegarde complète locale/téléchargeable. Valider l'intégralité de l'import dans une transaction atomique ; annuler tout en cas d'erreur. Bloquer l'import pendant une séance humide active.
5. Conflits : même UUID/même contenu = ignorer ; même UUID/contenu différent = choix explicite ; UUID différents avec même code d'étiquette = signaler collision, ne jamais renuméroter silencieusement un négatif physique. Préserver les espaces d'identifiants et compteurs maximum ; une suppression d'historique ne doit jamais recycler les codes déjà attribués. Si le fichier est invalide ou plus récent que les migrations supportées, refuser sans modifier les données.
6. Bilan d'import : ajoutés, mis à jour, ignorés, conflits, historique conservé/remplacé. Réimporter le même fichier ne doit pas créer de doublons.

## 12. Architecture technique proposée

- React + TypeScript + Vite, PWA avec manifest et service worker (Workbox ou vite-plugin-pwa), IndexedDB via Dexie. Schéma JSON validé (Zod ou équivalent), migrations versionnées. Déploiement statique HTTPS, pas de backend en V1.
- Séparer les couches : domaine (dilutions, recettes, lots, archivage), application (cas d'usage), infrastructure (IndexedDB, import/export, timers), interface (écrans). Tests unitaires Vitest, E2E Playwright et tests réels iOS/Android.
- Service worker : cache du shell et catalogue initial, utilisation hors ligne après premier chargement ; aucune requête réseau nécessaire pour démarrer une séance. Demander un stockage persistant si disponible, sans garantie contre l'effacement navigateur ; rappeler l'export régulier. Aucun suivi publicitaire ni transmission de données par défaut.
- Manifest : `name: ARGENTIKLAB`, `short_name: ARGENTIKLAB`, `display: standalone`, `lang: fr`, icônes PNG 192/512 et maskable ; écran compatible portrait, paysage et desktop.

### Modèle de données indicatif

| Entité | Rôle et champs principaux |
|---|---|
| `Film` | UUID, brand, name, nominalIso, formats, source, active |
| `Chemical` | UUID, role, brand, name, dilution, reuse, source |
| `Recipe` | UUID, version, filmId, format, ei, chemicalId, dilutionParts, tempC, durationSec, agitation, source, validation, parentId |
| `EquipmentProfile` | UUID, cuve, configurations, volumes, bidons |
| `ChemicalBatch` | UUID, chemicalId, dilution, dates, volumes, tests, capacité, état |
| `ChemicalUsage` | UUID, sessionId, stepId, batchId, films, équivalents, volume prélevé/restitué, destination réelle, motif, timestamp |
| `DevelopmentSession` | UUID, statut, dates, recipeSnapshot, équipement, paramètres mesurés, baseSeconds, adjustmentPercent, expectedRender, targetSeconds |
| `FilmRun` | UUID, sessionId, archiveCode unique, filmSnapshot, appareil, captureDate/captureDateEnd (date civile), description, emplacement |
| `ProcessStep` | Modèle d'étape : ordre, rôle, durée, agitation, destination, mode |
| `StepRun` | UUID, sessionId, stepId, horodatages, temps prévu/réel, événements, notes |
| `DevelopmentEvaluation` | UUID, filmRunId, contraste, grain, densité, détails ombres/hautes lumières, netteté, défauts, note, observations, evaluatedAt, updatedAt |
| `Settings` | Préférences, alertes, valeurs d'atelier |
| `ArchiveNamespace` | Préfixe stable, compteur monotone, codes réservés |

```mermaid
erDiagram
  FILM ||--o{ RECIPE : concerne
  CHEMICAL ||--o{ RECIPE : utilise
  CHEMICAL ||--o{ CHEMICAL_BATCH : prepare
  RECIPE ||--o{ DEVELOPMENT_SESSION : inspire
  DEVELOPMENT_SESSION ||--|{ FILM_RUN : contient
  DEVELOPMENT_SESSION ||--o{ STEP_RUN : execute
  DEVELOPMENT_SESSION ||--o{ CHEMICAL_USAGE : journalise
  CHEMICAL_BATCH ||--o{ CHEMICAL_USAGE : alimente
  FILM_RUN ||--o{ DEVELOPMENT_EVALUATION : evalue
```

Stocker les horodatages en UTC ISO 8601 ; les dates civiles de prise de vue en YYYY-MM-DD sans conversion de fuseau ; durées entières en secondes, volumes en ml, températures en °C. Les snapshots contiennent les valeurs historiques même si le catalogue ou la recette évolue. Index sur `archiveCode`, `date`, `filmId`, `batchId`, `sessionId` ; contraintes d'unicité sur UUID, code et événements d'utilisation.

### Organisation de fichiers suggérée

```text
src/
  domain/          films, recipes, dilution, batches, archive
  application/     session-runner, import-export, use-cases
  infrastructure/  db, migrations, clock, audio, storage
  features/        home, films, simulator, preparation, development,
                   chemistry, history, settings, labels
  components/      timer, agitation, step-card, dose-table
  styles/          tokens, themes, print
  seed/            catalog, recipes, source-metadata
  tests/
public/            manifest, icons, offline assets
```

## 13. Roadmap et critères de recette

**V1 — indispensable** : catalogue initial, recettes sourcées, simulateur qualitatif, calculateur, préparation, cycle complet et alertes, gestion des deux bains, historique/code d'archive, évaluation différée et impression, paramètres d'apparence/alertes, import/export JSON avec choix d'historique, fonctionnement offline.

**V2 — évolutions** : photos/planche-contact et export média, comparaisons entre négatifs, graphiques personnels, QR et lecture caméra, catalogue élargi, synchronisation facultative entre appareils, courbes mesurées si données disponibles.

### Tests d'acceptation V1

- PAN 400/120 à EI 400, Adonal 1+25, 20 °C, correction 0 % : temps 690 s, 500 ml de révélateur, 19,23 ml concentré, 480,77 ml eau, alerte d'agitation à chaque minute et fin à 690 s ; code imprimable à la fin.
- PAN 200/135 ensuite : 300 ml de révélateur neuf (11,54 + 288,46 ml), 500 ml de chaque bain récupéré, temps 600 s ; deux films comptés au total dans chaque lot si les deux ont atteint ces bains.
- Correction +10 % de 690 s = 759 s (12:39) ; statut expérimental visible. EI différent sans recette compatible : pas de temps inventé.
- Pré-mouillage activable/désactivable ; avertissement Kentmere ; fixation inefficace ou volume insuffisant déclenche un contrôle avant START.
- Rechargement après 90 s : le chrono reprend selon échéance réelle, agitation manquée identifiable. Pas de double START, pas de double comptage de bain, aucune inversion programmée à la fin du bain.
- Deux films 135 identiques : 600 ml de chaque bain, un seul cycle et deux codes distincts ; combinaison de recettes différentes refusée.
- Export/import round-trip ; fusion idempotente ; catalogue seul conserve historique ; remplacement demande confirmation et sauvegarde ; import invalide ne modifie rien ; collision de code visible.
- Mode avion après installation : sélection, préparation, cycle et archivage fonctionnent. Test de sons et de maintien écran actif sur appareils réels, signaler les limites en arrière-plan.
- Mode sombre/clair et grande police : aucun débordement, chronomètre lisible, impression des étiquettes indépendante du thème.

- Fin du cycle : chaque bain affiche sa destination ; si l'arrêt est récupéré et le fixateur non récupéré, les volumes et événements enregistrés reflètent ces choix, sans double comptage.
- Recherche par code d'étiquette après fermeture : paramètres historiques et rendu attendu disponibles ; l'évaluation saisie ultérieurement persiste et est exportée/importée avec le même code.
- Étiquette : date de prise de vue/période et description facultatives, date de développement distincte, durée réelle ; planche A4 de 8 étiquettes et réimpression sans nouveau code.

## 14. Identité visuelle et logo

Nom retenu : **ARGENTIKLAB**. Disponibilité juridique, domaines et noms de stores non vérifiés.

Direction : minimalisme argentique, pictogramme immédiatement reconnaissable à 24 px, fond anthracite #18181B, ivoire #F5F3ED, accent ambre #D7A15B. Variante monochrome obligatoire pour les impressions. Le logo film + chronomètre est retenu. Le SVG ci-dessous constitue la référence des assets PWA ; prévoir aussi une déclinaison monochrome pour les étiquettes.

### Film + chronomètre (logo retenu)

Une bande de négatif avec un cadran de temps dans la vue centrale. Évoque immédiatement le cycle guidé.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" role="img" aria-label="Film et chronometre">
  <rect width="128" height="128" rx="25" fill="#18181B"/>
  <rect x="30" y="22" width="68" height="84" rx="9" fill="none" stroke="#F5F3ED" stroke-width="5"/>
  <g fill="#F5F3ED">
    <rect x="36" y="33" width="7" height="10" rx="2"/><rect x="36" y="59" width="7" height="10" rx="2"/><rect x="36" y="85" width="7" height="10" rx="2"/>
    <rect x="85" y="33" width="7" height="10" rx="2"/><rect x="85" y="59" width="7" height="10" rx="2"/><rect x="85" y="85" width="7" height="10" rx="2"/>
  </g>
  <circle cx="64" cy="64" r="15" fill="none" stroke="#D7A15B" stroke-width="4"/>
  <path d="M64 49v-6m-5 0h10M64 55v9l6 4" fill="none" stroke="#D7A15B" stroke-width="3.5" stroke-linecap="round"/>
</svg>
```

## 15. Sources et règles de maintenance

Sources consultées le 30/11/2026 ; conserver URL, édition, page et date de vérification dans les recettes et produits. Ne pas copier automatiquement une base externe complète sans vérifier ses conditions de réutilisation. Chaque durée non fabricant doit être explicitement identifiée.

- [S1] HARMAN, Kentmere PAN 200, fiche technique mars 2025, p. 1–4 : https://www.ilfordphoto.com/wp/wp-content/uploads/2025/05/KENTMERE-PAN-200-260325.pdf
- [S2] HARMAN, Kentmere PAN 400, fiche technique juillet 2022, p. 1–4 : https://www.ilfordphoto.com/wp/wp-content/uploads/2022/12/KENTMERE-PAN-400_04_07_22.pdf
- [S3] Digitaltruth, Massive Dev Chart, Kentmere/Rodinal (source communautaire, données pouvant évoluer) : https://www.digitaltruth.com/devchart.php?Developer=Rodinal&Film=Kentmere%25&TempUnits=C&TimeUnits=D&mdc=Search
- [S4] ADOX, Rodinal/Adonal (dilutions, bain perdu, minimum concentré) : https://www.adox.de/adox-film-developer/rodinal-adonal/
- [S5] ADOX, Adostop Eco (dilution, conservation, couleur) : https://www.adox.de/adostop-eco-2/
- [S6] ILFORD, Rapid Fixer, fiche technique juillet 2010, p. 2, 4, 5 (fixation, capacité, lavage, clarification, conservation) : https://www.ilfordphoto.com/amfile/file/download/file/1833/product/711/
- [S7] FOMA, Fotonal (5 ml de concentré par litre d'eau) : https://www.foma.cz/en/catalogue-fotonal-detail-293 ; guide de traitement §1.8 (bain final d'une minute) : https://www.foma.cz/en/catalogue_bw_photo_materials_and_developing_information
- [S8] Paterson, fabricant des cuves : https://patersonphotographic.com/ ; vérifier les volumes sur la cuve réelle.

## 16. Consigne de démarrage pour l'assistant de développement

Implémenter une V1 de ARGENTIKLAB en React/TypeScript/Vite, local-first, en respectant ce cahier des charges. Commencer par le schéma IndexedDB versionné, les données de référence sourcées et les fonctions pures testées de calcul de dilution, simulation et chronométrage. Construire ensuite le parcours principal (film → recette → simulateur → préparation → cycle guidé → historique → étiquette), puis la gestion des bains (destination réelle), l’évaluation différée dans l’historique, les étiquettes et les paramètres/import-export. Ne pas inventer de données fabricant. Tester les chronos et la persistance en conditions réelles, puis livrer un README de démarrage, les tests et les instructions d'installation de la PWA. Priorité à une interface réellement exploitable pendant les manipulations plutôt qu'à des écrans décoratifs.
