import { bathSecondsOf } from '../../domain/chemicals';
import { SOURCES } from '../../seed/sources';
import type { Chemical } from '../../domain/types';

/** Mode opératoire du test, d'après la fiche ILFORD Rapid Fixer. */
export function ClearingHelp({ chemical }: { chemical: Chemical }) {
  const fix = bathSecondsOf(chemical);
  return (
    <details>
      <summary>Comment faire le test de clarification ?</summary>
      <div className="stack">
        <p>
          Il vérifie que le fixateur du bidon travaille encore. Prendre une chute de film <strong>non développé</strong>{' '}
          (une amorce 135 convient), en lumière normale.
        </p>
        <ol>
          <li>Déposer une goutte de fixateur dilué, pris dans le bidon, sur le côté émulsion.</li>
          <li>Attendre que la tache s'éclaircisse (environ 30 à 60 s).</li>
          <li>Plonger toute la chute dans le fixateur et chronométrer jusqu'à ce que le reste soit aussi clair que la tache.</li>
        </ol>
        <p>
          Saisir ce temps en secondes. Un test fait avant le premier film devient la référence « bain neuf ». Le bidon
          est à remplacer au-delà du double de cette référence, ou au-delà de {Math.floor(fix / 2)} s (la fixation
          prévue, {fix} s, ne couvre plus le double du temps mesuré).
        </p>
        <a href={SOURCES.S6.url} target="_blank" rel="noreferrer">[{SOURCES.S6.code}] {SOURCES.S6.label}</a>
      </div>
    </details>
  );
}
