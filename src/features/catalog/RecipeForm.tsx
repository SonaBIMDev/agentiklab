import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { deleteRecipe, saveRecipe } from '../../application/catalog';
import { DeleteButton } from '../../components/DeleteButton';
import { TextField } from '../../components/TextField';
import { useAction } from '../../components/useAction';
import { SOURCE_TYPE_LABEL } from '../../domain/labels';
import { readNumber } from '../../domain/numbers';
import { REFERENCE_TEMP_C } from '../../domain/recipes';
import { toSeconds } from '../../domain/time';
import type { Chemical, Film, FilmFormat, Recipe, SourceType } from '../../domain/types';
import { db } from '../../infrastructure/db';
import { SEED_IDS } from '../../seed/catalog';

/** Création depuis une pellicule (`filmId`) ou modification d'une recette ajoutée (`recipeId`). */
export function RecipeForm() {
  const { filmId, recipeId } = useParams();
  const data = useLiveQuery(async () => {
    const recipe = recipeId ? await db.recipes.get(recipeId) : undefined;
    const film = await db.films.get(recipe?.filmId ?? filmId ?? '');
    const developers = await db.chemicals.where('role').equals('developer').toArray();
    return { recipe, film, developers };
  }, [filmId, recipeId]);
  if (!data) return <p>Chargement…</p>;
  const { recipe, film, developers } = data;
  if (!film || (recipeId && (!recipe || SEED_IDS.has(recipeId)))) {
    return <p>Cette recette ne se modifie pas. <Link to="/films">Retour aux pellicules</Link></p>;
  }
  return (
    <Form key={recipeId ?? 'new'} film={film} existing={recipe}
      developers={developers.filter((d) => d.active || d.id === recipe?.developerId)} />
  );
}

function Form({ film, developers, existing }: { film: Film; developers: Chemical[]; existing?: Recipe }) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { run, error, busy } = useAction();
  const asked = film.formats.find((f) => f === params.get('format'));

  const [developerId, setDeveloperId] = useState(existing?.developerId ?? '');
  const [dilution, setDilution] = useState(existing ? String(existing.dilutionParts).replace('.', ',') : '');
  const [formats, setFormats] = useState<FilmFormat[]>(existing?.formats ?? (asked ? [asked] : film.formats));
  const [ei, setEi] = useState(existing ? String(existing.ei) : params.get('ei') ?? String(film.nominalIso));
  const [temp, setTemp] = useState(String(existing?.tempC ?? REFERENCE_TEMP_C).replace('.', ','));
  const [min, setMin] = useState(existing ? String(Math.floor(existing.durationSec / 60)) : '');
  const [sec, setSec] = useState(existing ? String(existing.durationSec % 60) : '');
  // Agitation de la fiche atelier, modifiable.
  const [inversions, setInversions] = useState(String(existing?.agitation.inversions ?? 4));
  const [windowSec, setWindowSec] = useState(String(existing?.agitation.windowSec ?? 10));
  const [intervalSec, setIntervalSec] = useState(String(existing?.agitation.intervalSec ?? 60));
  const [sourceType, setSourceType] = useState<SourceType | ''>(existing?.sourceType ?? '');
  const [url, setUrl] = useState(existing?.source?.url ?? '');
  const [comment, setComment] = useState(existing?.comment ?? '');

  const choose = (id: string) => {
    setDeveloperId(id);
    const developer = developers.find((d) => d.id === id);
    if (developer) setDilution(String(developer.dilutionParts).replace('.', ','));
  };
  const back = `/films/${film.id}?format=${formats[0] ?? film.formats[0]}&ei=${ei}`;

  const submit = () => run(async () => {
    await saveRecipe({
      filmId: film.id, developerId, formats, ei: readNumber(ei), dilutionParts: readNumber(dilution),
      tempC: readNumber(temp), durationSec: toSeconds(min || '0', sec || '0'), inversions: readNumber(inversions),
      windowSec: readNumber(windowSec), intervalSec: readNumber(intervalSec),
      sourceType: sourceType || undefined, url, comment,
    }, existing?.id);
    navigate(back, { replace: true });
  });

  return (
    <>
      <p><Link to={back}>‹ Retour</Link></p>
      <h1>{existing ? 'Modifier la recette' : 'Ajouter une recette'}</h1>
      <p><strong>{film.brand} {film.name}</strong></p>
      <p className="muted">Reporter un temps tiré d'une notice, d'une table ou d'un essai personnel. Aucun n'est calculé.</p>
      <form className="stack" noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <label className="field">
          <span>Révélateur</span>
          <select value={developerId} onChange={(e) => choose(e.target.value)}>
            <option value="">Choisir…</option>
            {developers.map((d) => <option key={d.id} value={d.id}>{d.brand} {d.name}</option>)}
          </select>
        </label>
        <p><Link to="/chimie/nouveau">Ajouter un révélateur dans Chimie</Link></p>
        <TextField label="Dilution 1 + …" value={dilution} onChange={setDilution} mode="decimal" maxLength={6} />
        <fieldset>
          <legend>Formats concernés</legend>
          {film.formats.map((f) => (
            <label key={f} className="check">
              <input type="checkbox" checked={formats.includes(f)}
                onChange={(e) => setFormats((x) => (e.target.checked ? [...x, f] : x.filter((i) => i !== f)))} />
              <span>{f}</span>
            </label>
          ))}
        </fieldset>
        <TextField label="Indice d'exposition (EI)" value={ei} onChange={setEi} mode="numeric" maxLength={6} />
        <TextField label="Température (°C)" value={temp} onChange={setTemp} mode="decimal" maxLength={5} />
        <div className="row">
          <TextField label="Révélation : minutes" value={min} onChange={setMin} mode="numeric" maxLength={3} />
          <TextField label="Secondes" value={sec} onChange={setSec} mode="numeric" maxLength={2} />
        </div>
        <fieldset className="stack">
          <legend>Agitation (préremplie d'après la fiche atelier)</legend>
          <TextField label="Nombre d'inversions" value={inversions} onChange={setInversions} mode="numeric" maxLength={3} />
          <TextField label="Durée des inversions (s)" value={windowSec} onChange={setWindowSec} mode="numeric" maxLength={3} />
          <TextField label="Intervalle entre deux agitations (s)" value={intervalSec} onChange={setIntervalSec}
            mode="numeric" maxLength={4} />
        </fieldset>
        <label className="field">
          <span>Origine de ce temps</span>
          <select value={sourceType} onChange={(e) => setSourceType(e.target.value as SourceType | '')}>
            <option value="">Choisir…</option>
            {(Object.keys(SOURCE_TYPE_LABEL) as SourceType[]).map((t) => (
              <option key={t} value={t}>{SOURCE_TYPE_LABEL[t]}</option>
            ))}
          </select>
        </label>
        <TextField label="Adresse web de la source (facultatif)" value={url} onChange={setUrl} mode="url" maxLength={500} />
        <label className="field">
          <span>Référence ou commentaire (facultatif)</span>
          <textarea rows={3} maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} />
        </label>
        {existing && <p className="muted">Changer une consigne remet la recette « à valider ».</p>}
        {error && <p className="notice danger" role="alert">{error}</p>}
        <button type="submit" className="btn primary" disabled={busy}>Enregistrer la recette</button>
      </form>
      {existing && (
        <DeleteButton label="Supprimer cette recette" busy={busy}
          warning="Supprimer cette recette ? Les films déjà développés gardent leurs consignes."
          onConfirm={() => void run(async () => {
            await deleteRecipe(existing.id);
            navigate(back, { replace: true });
          })} />
      )}
    </>
  );
}
