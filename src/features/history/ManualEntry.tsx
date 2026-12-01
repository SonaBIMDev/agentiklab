import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { type ManualFilmInput, saveManualFilm } from '../../application/history';
import type { FilmInfo } from '../../application/session';
import { FilmInfoFields } from '../../components/FilmInfoFields';
import { Segmented } from '../../components/Segmented';
import { useAction } from '../../components/useAction';
import { localDate } from '../../domain/batches';
import { ROLE_LABEL } from '../../domain/labels';
import { toSeconds } from '../../domain/time';
import type { Chemical, ChemicalBatch, DevelopmentSession, Film, FilmFormat, FilmRun, StepRun } from '../../domain/types';
import { db } from '../../infrastructure/db';
import { frDate } from '../chemistry/BatchPanel';

const OTHER = 'other';
const decimal = (s: string) => (s.trim() === '' ? undefined : Number(s.trim().replace(',', '.')));

interface Existing {
  film: FilmRun;
  session: DevelopmentSession;
  develop?: StepRun;
}

/** Saisie d'un film développé sans l'application, ou modification de cette saisie. */
export function ManualEntry() {
  const { filmRunId } = useParams();
  const data = useLiveQuery(async () => {
    const film = filmRunId ? await db.filmRuns.get(filmRunId) : undefined;
    const session = film && (await db.sessions.get(film.sessionId));
    const develop = session
      && (await db.stepRuns.where('sessionId').equals(session.id).filter((r) => r.stepId === 'develop').first());
    return {
      films: await db.films.toArray(),
      chemicals: await db.chemicals.toArray(),
      batches: await db.batches.where('status').anyOf('active', 'checkRequired').toArray(),
      existing: film && session?.manual ? { film, session, develop } : undefined,
    };
  }, [filmRunId]);

  if (!data) return <p>Chargement…</p>;
  if (filmRunId && !data.existing) {
    return <p>Ce film ne peut pas être modifié ici. <Link to="/historique">Retour à l'historique</Link></p>;
  }
  return <Form key={filmRunId ?? 'new'} {...data} />;
}

function Form({ films, chemicals, batches, existing }: {
  films: Film[]; chemicals: Chemical[]; batches: ChemicalBatch[]; existing?: Existing;
}) {
  const navigate = useNavigate();
  const { run, error, busy } = useAction();
  const today = localDate(new Date());
  const old = existing?.film;
  const manual = existing?.session.manual;
  const catalog = films.filter((f) => f.active || f.id === old?.filmSnapshot.id)
    .sort((a, b) => a.brand.localeCompare(b.brand) || a.nominalIso - b.nominalIso);
  const developers = chemicals.filter((c) => c.role === 'developer' && (c.active || c.id === manual?.developerId));

  const [filmId, setFilmId] = useState(() => {
    if (!old) return catalog[0]?.id ?? OTHER;
    return catalog.some((f) => f.id === old.filmSnapshot.id) ? old.filmSnapshot.id : OTHER;
  });
  const custom = old && filmId === OTHER ? old.filmSnapshot : undefined;
  const [brand, setBrand] = useState(custom?.brand ?? '');
  const [name, setName] = useState(custom?.name ?? '');
  const [iso, setIso] = useState(custom ? String(custom.nominalIso) : '');
  const [format, setFormat] = useState<FilmFormat>(old?.format ?? '135');
  const [ei, setEi] = useState(old ? String(old.ei) : '');
  const [date, setDate] = useState(
    existing?.session.developedAt ? localDate(new Date(existing.session.developedAt)) : '',
  );
  const [developer, setDeveloper] = useState(manual?.developerId ?? (manual?.developerName ? OTHER : ''));
  const [developerName, setDeveloperName] = useState(manual?.developerName ?? '');
  const [dilution, setDilution] = useState(manual?.dilutionParts === undefined ? '' : String(manual.dilutionParts));
  const seconds = existing?.develop?.actualDurationSec;
  const [min, setMin] = useState(seconds ? String(Math.floor(seconds / 60)) : '');
  const [sec, setSec] = useState(seconds ? String(seconds % 60) : '');
  const [temp, setTemp] = useState(existing?.session.measuredTempC?.toLocaleString('fr-FR') ?? '');
  const [info, setInfo] = useState<FilmInfo>({
    description: old?.description, captureDate: old?.captureDate, captureDateEnd: old?.captureDateEnd,
    camera: old?.camera, location: old?.location,
  });
  const [counted, setCounted] = useState<string[]>([]);

  const film = catalog.find((f) => f.id === filmId);
  const formats: FilmFormat[] = film?.formats ?? ['135', '120'];
  const chosenFormat = formats.includes(format) ? format : formats[0]!;
  const nominal = film ? film.nominalIso : decimal(iso);
  const duration = min === '' && sec === '' ? undefined : toSeconds(min || '0', sec || '0');
  const eligible = batches.filter((b) => date && b.preparedAt.slice(0, 10) <= date);

  const submit = () => run(async () => {
    if (duration === null) throw new Error('Durée incorrecte : minutes et secondes (0 à 59).');
    const input: ManualFilmInput = {
      filmId: film?.id,
      otherFilm: film ? undefined : { brand, name, nominalIso: decimal(iso) ?? 0 },
      format: chosenFormat,
      ei: decimal(ei) ?? nominal ?? 0,
      developedOn: date,
      developer: {
        developerId: developer && developer !== OTHER ? developer : undefined,
        developerName: developer === OTHER ? developerName : undefined,
        dilutionParts: decimal(dilution),
      },
      durationSec: duration,
      tempC: decimal(temp),
      info,
      countInBatchIds: counted.filter((id) => eligible.some((b) => b.id === id)),
    };
    const id = await saveManualFilm(input, old?.id);
    navigate(`/historique/${id}`, { replace: true });
  });

  return (
    <>
      <p><Link to={old ? `/historique/${old.id}` : '/historique'}>‹ Retour</Link></p>
      <h1>{old ? `Modifier ${old.archiveCode}` : 'Film déjà développé'}</h1>
      <p className="muted">
        Seules la pellicule et la date de développement sont nécessaires. Un champ laissé vide apparaîtra comme
        « non renseigné ».
      </p>
      <form className="stack" noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <label className="field">
          <span>Pellicule</span>
          <select value={filmId} onChange={(e) => setFilmId(e.target.value)}>
            {catalog.map((f) => <option key={f.id} value={f.id}>{f.brand} {f.name} (ISO {f.nominalIso})</option>)}
            <option value={OTHER}>Autre pellicule</option>
          </select>
        </label>
        {!film && (
          <div className="row">
            <label className="field"><span>Marque</span>
              <input type="text" maxLength={60} value={brand} onChange={(e) => setBrand(e.target.value)} />
            </label>
            <label className="field"><span>Modèle</span>
              <input type="text" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className="field"><span>Sensibilité ISO</span>
              <input type="text" inputMode="numeric" maxLength={6} value={iso} onChange={(e) => setIso(e.target.value)} />
            </label>
          </div>
        )}
        <Segmented<FilmFormat> legend="Format" value={chosenFormat} onChange={setFormat}
          options={formats.map((f) => ({ value: f, label: f }))} />
        <label className="field">
          <span>Indice d'exposition (EI){nominal ? ` — vide : ${nominal}` : ''}</span>
          <input type="text" inputMode="numeric" maxLength={6} value={ei} onChange={(e) => setEi(e.target.value)} />
        </label>
        <label className="field">
          <span>Date de développement</span>
          <input type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="field">
          <span>Révélateur</span>
          <select value={developer} onChange={(e) => setDeveloper(e.target.value)}>
            <option value="">Non renseigné</option>
            {developers.map((c) => <option key={c.id} value={c.id}>{c.brand} {c.name}</option>)}
            <option value={OTHER}>Autre révélateur</option>
          </select>
        </label>
        {developer === OTHER && (
          <label className="field"><span>Nom du révélateur</span>
            <input type="text" maxLength={80} value={developerName} onChange={(e) => setDeveloperName(e.target.value)} />
          </label>
        )}
        {developer !== '' && (
          <label className="field"><span>Dilution 1 + … (vide si inconnue)</span>
            <input type="text" inputMode="decimal" maxLength={5} value={dilution} onChange={(e) => setDilution(e.target.value)} />
          </label>
        )}
        <div className="row">
          <label className="field"><span>Révélation : minutes</span>
            <input type="text" inputMode="numeric" maxLength={3} value={min} onChange={(e) => setMin(e.target.value)} />
          </label>
          <label className="field"><span>Secondes</span>
            <input type="text" inputMode="numeric" maxLength={2} value={sec} onChange={(e) => setSec(e.target.value)} />
          </label>
        </div>
        <label className="field"><span>Température (°C)</span>
          <input type="text" inputMode="decimal" maxLength={5} value={temp} onChange={(e) => setTemp(e.target.value)} />
        </label>
        <FilmInfoFields value={info} onChange={setInfo} archive />
        {!old && eligible.length > 0 && (
          <fieldset className="card">
            <legend>Compteurs des bidons</legend>
            <p className="muted">
              Cocher seulement si ce film est passé dans ce bidon et n'a pas été compté à son enregistrement.
            </p>
            {eligible.map((b) => {
              const chemical = chemicals.find((c) => c.id === b.chemicalId);
              return (
                <label key={b.id} className="check">
                  <input type="checkbox" checked={counted.includes(b.id)}
                    onChange={(e) => setCounted((x) => (e.target.checked ? [...x, b.id] : x.filter((i) => i !== b.id)))} />
                  <span>
                    {chemical && ROLE_LABEL[chemical.role]} préparé le {frDate(b.preparedAt)} ({b.filmCount} film(s))
                  </span>
                </label>
              );
            })}
          </fieldset>
        )}
        {error && <p className="notice danger" role="alert">{error}</p>}
        <button type="submit" className="btn primary" disabled={busy}>
          {old ? 'Enregistrer les modifications' : 'Ajouter à l’historique'}
        </button>
      </form>
    </>
  );
}
