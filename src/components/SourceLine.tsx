import { SOURCE_TYPE_LABEL, VALIDATION_LABEL } from '../domain/labels';
import type { Recipe } from '../domain/types';

export function SourceLine({ recipe }: { recipe: Recipe }) {
  const { source } = recipe;
  return (
    <div className="source">
      <span className="badge">{SOURCE_TYPE_LABEL[recipe.sourceType]}</span>
      <span className="badge">{VALIDATION_LABEL[recipe.validation]}</span>
      {source && (
        <p>
          <a href={source.url} target="_blank" rel="noreferrer">[{source.code}] {source.label}</a>
          {source.edition ? `, ${source.edition}` : ''}{source.page ? `, ${source.page}` : ''} · vérifié le{' '}
          {new Date(`${source.verifiedAt}T12:00:00`).toLocaleDateString('fr-FR')}
        </p>
      )}
      {recipe.comment && <p>{recipe.comment}</p>}
    </div>
  );
}
