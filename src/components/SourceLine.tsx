import { SOURCE_TYPE_LABEL } from '../domain/labels';
import { validationBadges } from '../domain/recipes';
import type { FilmFormat, Recipe } from '../domain/types';

export function SourceLine({ recipe, format }: { recipe: Recipe; format?: FilmFormat }) {
  const { source } = recipe;
  return (
    <div className="source">
      <span className="badge">{SOURCE_TYPE_LABEL[recipe.sourceType]}</span>
      {validationBadges(recipe, format).map((b) => (
        <span key={b.label} className={b.tested ? 'badge reusable' : 'badge'}>{b.label}</span>
      ))}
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
