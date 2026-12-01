import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Segmented } from '../../components/Segmented';
import { SourceLine } from '../../components/SourceLine';
import { RENDER_LABEL } from '../../domain/labels';
import {
  ADJUSTMENT_MAX, ADJUSTMENT_MIN, ADJUSTMENT_STEP, adjustSeconds, expectedRender, isOutsideRange, percentFromSeconds,
} from '../../domain/simulation';
import { formatDuration, toSeconds } from '../../domain/time';
import type { ExpectedRender } from '../../domain/types';
import { useDevelopment } from '../useDevelopment';
import { Curve } from './Curve';
import { formatDilution, formatTemp } from '../../domain/dilution';

const EXPLANATION: Record<ExpectedRender, string> = {
  softer: "Révélation raccourcie : densité et contraste tendent à diminuer, surtout dans les hautes lumières.",
  reference: 'Temps de la recette, sans correction.',
  contrastier:
    "Révélation allongée : densité et contraste tendent à augmenter, surtout dans les hautes lumières. Les détails jamais enregistrés dans les ombres ne sont pas récupérés.",
};

const PRESET: Record<ExpectedRender, number> = { softer: -10, reference: 0, contrastier: 10 };

function splitTime(seconds: number) {
  const [min = '', sec = ''] = formatDuration(seconds).split(':');
  return { min, sec };
}

export function Simulator() {
  const { data, format, qty, targetSeconds, setTargetSeconds } = useDevelopment();
  const selection = data?.selection;
  const base = selection?.recipe.durationSec ?? 0;
  const target = targetSeconds ?? base;
  const [entry, setEntry] = useState({ min: '', sec: '' });
  const entered = toSeconds(entry.min, entry.sec);
  const invalid = entered === null;

  // Resynchronise les champs seulement si le temps vient d'ailleurs (curseur, boutons, rechargement).
  useEffect(() => {
    setEntry((e) => (toSeconds(e.min, e.sec) === target ? e : splitTime(target)));
  }, [target]);

  if (!data) return <p>Chargement…</p>;
  if (!selection) return <p>Cette sélection n'est pas valide. <Link to="/films">Choisir une pellicule</Link></p>;
  const { recipe, film, developer } = selection;

  const percent = percentFromSeconds(base, target);
  const render = expectedRender(percent);
  const applyPercent = (p: number) => setTargetSeconds(adjustSeconds(base, p));
  const type = (key: 'min' | 'sec', value: string) => {
    const next = { ...entry, [key]: value.replace(/\D/g, '') };
    setEntry(next);
    const seconds = toSeconds(next.min, next.sec);
    if (seconds !== null) setTargetSeconds(seconds);
  };
  const signed = `${percent > 0 ? '+' : ''}${percent.toLocaleString('fr-FR')} %`;

  return (
    <>
      <p><Link to={`/films/${film.id}?format=${format}&qty=${qty}&ei=${recipe.ei}`}>‹ Recettes</Link></p>
      <h1>Simulateur de révélation</h1>
      <p>
        <strong>{film.brand} {film.name}</strong> · {format} · EI {recipe.ei}<br />
        {developer.brand} {developer.name} {formatDilution(recipe.dilutionParts)} · {formatTemp(recipe.tempC)} · référence {formatDuration(base)}
      </p>
      <p className="muted">{film.character}</p>
      <SourceLine recipe={recipe} format={format} />

      <section className="card hero" aria-live="polite">
        <span className="bigtime">{formatDuration(target)}</span>
        <strong>{RENDER_LABEL[render]} · {signed}</strong>
        <p>{EXPLANATION[render]}</p>
      </section>

      {percent !== 0 && (
        <p className="notice warn">Estimation expérimentale, pas une préconisation chiffrée du fabricant.</p>
      )}
      {isOutsideRange(percent) && (
        <p className="notice danger" role="alert">
          Écart supérieur à ±{ADJUSTMENT_MAX} % : hors de la plage prévue par le simulateur.
        </p>
      )}

      <Segmented<ExpectedRender> legend="Rendu souhaité" value={target === adjustSeconds(base, PRESET[render]) ? render : null}
        onChange={(v) => applyPercent(PRESET[v])}
        options={(['softer', 'reference', 'contrastier'] as const).map((v) => ({ value: v, label: RENDER_LABEL[v] }))} />

      <label className="field">
        <span>Variation du temps : {signed}</span>
        <input type="range" min={ADJUSTMENT_MIN} max={ADJUSTMENT_MAX} step={ADJUSTMENT_STEP}
          value={Math.min(ADJUSTMENT_MAX, Math.max(ADJUSTMENT_MIN, percent))}
          onChange={(e) => applyPercent(Number(e.target.value))} />
      </label>

      <fieldset className="duration">
        <legend>Temps personnalisé</legend>
        <div>
          {(['min', 'sec'] as const).map((key) => (
            <label key={key} className="field">
              <input type="text" inputMode="numeric" maxLength={key === 'min' ? 3 : 2} value={entry[key]}
                aria-label={key === 'min' ? 'Minutes' : 'Secondes'} aria-invalid={invalid}
                onChange={(e) => type(key, e.target.value)} onFocus={(e) => e.target.select()}
                onBlur={() => { if (!invalid) setEntry(splitTime(entered)); }} />
              <span className="muted">{key === 'min' ? 'min' : 's'}</span>
            </label>
          ))}
        </div>
        {invalid && <span className="error">Saisir un temps non nul, avec des secondes de 00 à 59.</span>}
      </fieldset>

      <Curve percent={percent} />
      <p className="muted">
        Les ombres dépendent surtout de l'exposition. Le grain apparent peut évoluer, sans loi quantitative générale.
        Changer d'EI demande une autre recette documentée.
      </p>

      <div className="row">
        {percent !== 0 && <button className="btn ghost" onClick={() => applyPercent(0)}>Revenir à la référence</button>}
        {invalid ? null : (
          <Link className="btn primary" to={`/preparation/${recipe.id}?format=${format}&qty=${qty}&t=${entered}`}>
            Valider et préparer
          </Link>
        )}
      </div>
    </>
  );
}
