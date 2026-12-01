/** Signalement d'un problème ou d'une idée : contexte d'écran et format attendu par Netlify Forms. */
import type { Feedback, FeedbackKind } from './types';

export const FEEDBACK_FORM = 'signalement';
export const FEEDBACK_MAX_LENGTH = 4000;

export const FEEDBACK_LABEL: Record<FeedbackKind, string> = { problem: 'Problème', idea: 'Idée' };

const SCREENS: [RegExp, string][] = [
  [/^\/$/, 'Accueil'],
  [/^\/films$/, 'Films'],
  [/^\/films\/nouvelle$/, 'Films › Ajouter une pellicule'],
  [/^\/films\/[^/]+$/, 'Films › Recettes'],
  [/^\/films\/[^/]+\/modifier$/, 'Films › Modifier la pellicule'],
  [/^\/films\/[^/]+\/recettes\/nouvelle$/, 'Films › Ajouter une recette'],
  [/^\/recettes\/[^/]+$/, 'Films › Simulateur'],
  [/^\/recettes\/[^/]+\/modifier$/, 'Films › Modifier la recette'],
  [/^\/preparation\/[^/]+$/, 'Films › Préparation des bains'],
  [/^\/developpement$/, 'Développement en cours'],
  [/^\/chimie$/, 'Chimie'],
  [/^\/chimie\/nouveau$/, 'Chimie › Ajouter un produit'],
  [/^\/chimie\/[^/]+\/modifier$/, 'Chimie › Modifier un produit'],
  [/^\/calculateur$/, 'Chimie › Calculateur de dilution'],
  [/^\/historique$/, 'Historique'],
  [/^\/historique\/saisie$/, 'Historique › Film déjà développé'],
  [/^\/historique\/[^/]+$/, 'Historique › Fiche du film'],
  [/^\/historique\/[^/]+\/modifier$/, 'Historique › Modifier un film'],
  [/^\/etiquettes$/, 'Historique › Étiquettes'],
  [/^\/parametres$/, 'Paramètres'],
];

/** Menu et écran, suivis du titre affiché quand il précise de quoi il s'agit (pellicule, étape, numéro). */
export function screenName(pathname: string, title?: string): string {
  const path = pathname.replace(/(.)\/+$/, '$1');
  const screen = SCREENS.find(([pattern]) => pattern.test(path))?.[1] ?? 'Autre écran';
  const detail = title?.trim();
  return detail && !screen.endsWith(detail) ? `${screen} — ${detail}` : screen;
}

/** Corps attendu par Netlify Forms (les champs sont déclarés dans index.html). */
export function formBody(f: Feedback): string {
  return new URLSearchParams({
    'form-name': FEEDBACK_FORM,
    type: FEEDBACK_LABEL[f.kind],
    ecran: f.screen,
    message: f.message,
    adresse: f.path,
    version: f.appVersion,
    appareil: f.device,
    date: f.createdAt,
    reference: f.id,
  }).toString();
}

/**
 * Au déploiement, Netlify réécrit les formulaires qu'il prend en charge : il retire `data-netlify` et ajoute un champ
 * `form-name`. Tant que la détection n'est pas activée, un envoi serait perdu tout en paraissant réussi.
 */
export function formIsHandled(html: string): boolean {
  const form = /<form\b[^>]*\bname\s*=\s*["']?signalement\b[^>]*>([\s\S]*?)<\/form>/i.exec(html);
  if (!form) return false;
  const opening = form[0].slice(0, form[0].indexOf('>') + 1);
  return !/\sdata-netlify\s*=/i.test(opening) || /name\s*=\s*["']?form-name\b/i.test(form[1]!);
}
