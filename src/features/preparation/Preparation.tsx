import { useLiveQuery } from 'dexie-react-hooks';
import { type ReactNode, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { createSession, type FilmInfo } from '../../application/session';
import { FilmInfoFields } from '../../components/FilmInfoFields';
import { useAction } from '../../components/useAction';
import { bathChemical, hasColorIndicator } from '../../domain/chemicals';
import { dilute, formatMl, hasEnoughConcentrate, formatDilution, formatTemp } from '../../domain/dilution';
import { RENDER_LABEL, ROLE_LABEL } from '../../domain/labels';
import { JUG_NUMBER } from '../../domain/process';
import { withDefaults } from '../../domain/settings';
import { expectedRender, percentFromSeconds } from '../../domain/simulation';
import { checkVolume } from '../../domain/tank';
import { formatDuration } from '../../domain/time';
import type { Chemical } from '../../domain/types';
import { unlockAudio } from '../../infrastructure/audio';
import { db } from '../../infrastructure/db';
import { BatchForm } from '../chemistry/BatchForm';
import { BatchChecks, BatchSummary, healthOf } from '../chemistry/BatchPanel';
import { useDevelopment } from '../useDevelopment';

const CHECKLIST = [
  'Produits dosés et volumes vérifiés',
  'Thermomètre prêt',
  'Cuve et spires sèches',
  'Pièce totalement obscure',
  'Gants et lunettes de protection',
  'Zone de séchage et récipients de récupération prêts',
  'Chronomètre physique de secours à portée de main',
];

function Bath({ chemical, status, children }: { chemical: Chemical; status: string; children: ReactNode }) {
  return (
    <li className="card">
      <div className="recipe-head">
        <div>
          <strong>{ROLE_LABEL[chemical.role]}</strong>
          <span className="muted">{chemical.brand} {chemical.name} · {formatDilution(chemical.dilutionParts)}</span>
        </div>
      </div>
      <span className={`badge ${chemical.reuse === 'singleUse' ? 'lost' : 'reusable'}`}>{status}</span>
      {children}
    </li>
  );
}

function Doses({ volume, parts }: { volume: number; parts: number }) {
  const d = dilute(volume, parts);
  return (
    <dl className="doses">
      <div><dt>Concentré</dt><dd>{formatMl(d.concentrateMl)}</dd></div>
      <div><dt>Eau</dt><dd>{formatMl(d.waterMl)}</dd></div>
      <div><dt>Volume final</dt><dd>{formatMl(d.finalMl)}</dd></div>
    </dl>
  );
}

export function Preparation() {
  const { data, format, qty, targetSeconds } = useDevelopment();
  const navigate = useNavigate();
  const batches = useLiveQuery(() => db.batches.where('status').anyOf('active', 'checkRequired').toArray());
  const activeCount = useLiveQuery(() => db.sessions.where('status').equals('inProgress').count());
  const settings = withDefaults(useLiveQuery(() => db.settings.get('app')));
  const [temp, setTemp] = useState('');
  const [checked, setChecked] = useState<string[]>([]);
  const [controlled, setControlled] = useState<string[]>([]);
  const [info, setInfo] = useState<FilmInfo>({});
  const [replacing, setReplacing] = useState<string | null>(null);
  const { run, error, busy } = useAction();

  if (!data || !batches || activeCount === undefined) return <p>Chargement…</p>;
  const selection = data.selection;
  if (!selection) return <p>Cette sélection n'est pas valide. <Link to="/films">Choisir une pellicule</Link></p>;
  const { recipe, film, developer, equipment, config, chemicals } = selection;

  const target = targetSeconds ?? recipe.durationSec;
  const percent = percentFromSeconds(recipe.durationSec, target);
  const devDose = dilute(config.developerVolumeMl, recipe.dilutionParts);
  const enough = hasEnoughConcentrate(devDose, qty, developer.minConcentrateMlPerFilm);
  const volumeState = checkVolume(equipment, config, config.developerVolumeMl);
  const measured = temp.trim() === '' ? undefined : Number(temp.replace(',', '.'));
  const badTemp = measured !== undefined && Number.isNaN(measured);
  const others = (['stop', 'fixer', 'wetting'] as const).flatMap((role) => bathChemical(chemicals, role) ?? []);
  const reusable = others
    .filter((c) => c.reuse === 'reusable')
    .map((chemical) => {
      const batch = batches.find((b) => b.chemicalId === chemical.id && b.status === 'active');
      const imported = !batch && batches.some((b) => b.chemicalId === chemical.id);
      return { chemical, batch, imported, health: batch && healthOf(batch, chemical, config.bathVolumeMl) };
    });

  const missing = [
    activeCount > 0 && 'Une séance est déjà en cours.',
    (volumeState !== 'ok' || !enough) && 'Volume ou dose de révélateur non conforme.',
    ...reusable.map(({ chemical, batch, imported, health }) =>
      !batch ? `${imported ? 'Confirmer' : 'Enregistrer'} le bidon ${JUG_NUMBER[chemical.role]}.`
        : health!.blocking.length ? `Remplacer le bidon ${JUG_NUMBER[chemical.role]}.`
          : !controlled.includes(batch.id) && `Confirmer le contrôle du bidon ${JUG_NUMBER[chemical.role]}.`),
    checked.length < CHECKLIST.length && 'Compléter la liste de contrôle.',
    badTemp && 'Corriger la température.',
  ].filter((m): m is string => Boolean(m));

  const start = async () => {
    unlockAudio();
    const ok = await run(() => createSession({
      recipeId: recipe.id, format, targetSeconds: target, prewash: settings.prewashDefault, measuredTempC: measured,
      film: info, checkedChemicalIds: reusable.map((r) => r.chemical.id),
    }));
    if (ok) navigate('/developpement');
  };

  return (
    <>
      <p><Link to={`/recettes/${recipe.id}?format=${format}&qty=${qty}&t=${target}`}>‹ Simulateur</Link></p>
      <h1>Préparation des bains</h1>
      <p>
        <strong>{film.brand} {film.name}</strong> · {config.label} · EI {recipe.ei}<br />
        Révélation {formatDuration(target)} ({RENDER_LABEL[expectedRender(percent)]}, {percent > 0 ? '+' : ''}
        {percent.toLocaleString('fr-FR')} %) à {formatTemp(recipe.tempC)}
      </p>
      <p className="muted">
        {equipment.tankName} : minimum {config.minVolumeMl} ml.{' '}
        {equipment.capacityMl === null
          ? 'Capacité maximale non renseignée : contrôler les marquages de la cuve.'
          : `Capacité maximale ${equipment.capacityMl} ml.`}
      </p>
      {percent !== 0 && (
        <p className="notice warn">Estimation expérimentale, pas une préconisation chiffrée du fabricant.</p>
      )}
      {volumeState !== 'ok' && <p className="notice danger" role="alert">Volume hors des limites de la cuve.</p>}
      {!enough && (
        <p className="notice danger" role="alert">
          Concentré insuffisant : minimum {developer.minConcentrateMlPerFilm} ml par film.
        </p>
      )}

      <ul className="list">
        <Bath chemical={developer} status="Bain perdu — à préparer neuf">
          <Doses volume={config.developerVolumeMl} parts={recipe.dilutionParts} />
        </Bath>
        {others.map((c) => {
          const jug = reusable.find((r) => r.chemical.id === c.id);
          if (!jug) {
            return (
              <Bath key={c.id} chemical={c} status="Bain neuf, non réutilisable">
                <Doses volume={config.bathVolumeMl} parts={c.dilutionParts} />
                {c.notes && <p className="muted">{c.notes}</p>}
              </Bath>
            );
          }
          const { batch, health } = jug;
          return (
            <Bath key={c.id} chemical={c} status="Réutilisable sous réserve de contrôle">
              <p className="volume">Prélever {formatMl(config.bathVolumeMl)} dans le bidon {JUG_NUMBER[c.role]}. Ne pas rediluer.</p>
              {batch ? (
                <>
                  <BatchSummary batch={batch} health={health!} />
                  <details>
                    <summary>Noter un contrôle</summary>
                    <BatchChecks batch={batch} chemical={c} />
                  </details>
                  {!health!.blocking.length && (
                    <label className="check">
                      <input type="checkbox" checked={controlled.includes(batch.id)}
                        onChange={(e) => setControlled((v) => (e.target.checked ? [...v, batch.id] : v.filter((x) => x !== batch.id)))} />
                      <span>
                        {hasColorIndicator(c) ? 'Couleur vérifiée : bain efficace' : 'Efficacité vérifiée : bain bon pour ce film'}
                      </span>
                    </label>
                  )}
                  <button type="button" className="btn ghost" aria-expanded={replacing === c.id}
                    onClick={() => setReplacing(replacing === c.id ? null : c.id)}>
                    Remplacer ce bidon
                  </button>
                </>
              ) : (
                <p className="notice">
                  {jug.imported
                    ? <>Un lot importé attend confirmation : <Link to="/chimie">écran Chimie</Link>. Sinon, enregistrer le bidon présent.</>
                    : "Aucun bidon enregistré. S'il est déjà préparé, indiquez sa date et le nombre de films qui y sont passés."}
                </p>
              )}
              {(!batch || replacing === c.id) && <BatchForm chemical={c} onSaved={() => setReplacing(null)} />}
            </Bath>
          );
        })}
      </ul>

      <label className="field">
        <span>Température mesurée du révélateur (°C)</span>
        <input type="text" inputMode="decimal" value={temp} onChange={(e) => setTemp(e.target.value)} />
      </label>
      {badTemp && <p className="error">Température non reconnue.</p>}
      {measured !== undefined && !badTemp && Math.abs(measured - recipe.tempC) > 0.5 && (
        <p className="notice danger" role="alert">
          Écart avec les {formatTemp(recipe.tempC)} de la recette. Ramener les bains à température : aucune correction de temps
          n'est appliquée.
        </p>
      )}

      <label className="check">
        <input type="checkbox" checked={settings.prewashDefault}
          onChange={(e) => void db.settings.update('app', { prewashDefault: e.target.checked })} />
        <span>Pré-mouillage (choix mémorisé)</span>
      </label>
      {settings.prewashDefault && film.brand === 'Kentmere' && (
        <p className="notice warn">Kentmere déconseille le pré-mouillage : risque d'irrégularités.</p>
      )}

      <details>
        <summary>Informations sur le film (facultatif, modifiable ensuite)</summary>
        <FilmInfoFields value={info} onChange={setInfo} />
      </details>

      <fieldset className="checklist">
        <legend>Avant de commencer</legend>
        {CHECKLIST.map((item) => (
          <label key={item} className="check">
            <input type="checkbox" checked={checked.includes(item)}
              onChange={(e) => setChecked((c) => (e.target.checked ? [...c, item] : c.filter((x) => x !== item)))} />
            <span>{item}</span>
          </label>
        ))}
      </fieldset>

      {activeCount > 0 && <Link className="btn" to="/developpement">Reprendre la séance en cours</Link>}
      {error && <p className="notice danger" role="alert">{error}</p>}
      <button type="button" className="btn primary huge" disabled={busy || missing.length > 0} onClick={() => void start()}>
        Démarrer le cycle
      </button>
      {missing.length > 0 && (
        <ul className="muted" aria-label="Reste à faire">{missing.map((m) => <li key={m}>{m}</li>)}</ul>
      )}
    </>
  );
}
