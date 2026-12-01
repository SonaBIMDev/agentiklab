import { RETIRED } from '../seed/catalog';
import type { ChemicalBatch, DevelopmentSession, Recipe } from './types';

/** Le révélateur retiré a-t-il servi ? Si oui, il est seulement masqué : aucune donnée de l'atelier n'est perdue. */
export function retiredInUse(d: { sessions: DevelopmentSession[]; batches: ChemicalBatch[]; recipes: Recipe[] }): boolean {
  const { developerId, recipeIds } = RETIRED;
  return d.batches.some((b) => b.chemicalId === developerId)
    || d.recipes.some((r) => r.developerId === developerId && !recipeIds.includes(r.id))
    || d.sessions.some((s) => s.recipeSnapshot?.developerId === developerId || s.manual?.developerId === developerId);
}
