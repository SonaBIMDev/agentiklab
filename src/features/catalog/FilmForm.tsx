import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { removeFilm, saveFilm } from '../../application/catalog';
import { DeleteButton } from '../../components/DeleteButton';
import { TextField } from '../../components/TextField';
import { useAction } from '../../components/useAction';
import { readNumber } from '../../domain/numbers';
import type { Film, FilmFormat } from '../../domain/types';
import { db } from '../../infrastructure/db';
import { SEED_IDS } from '../../seed/catalog';

export function FilmForm() {
  const { filmId } = useParams();
  const film = useLiveQuery(async () => (filmId ? (await db.films.get(filmId)) ?? null : null), [filmId]);
  if (film === undefined) return <p>Chargement…</p>;
  if (filmId && (!film || SEED_IDS.has(filmId))) {
    return <p>Cette pellicule ne se modifie pas. <Link to="/films">Retour aux pellicules</Link></p>;
  }
  return <Form key={filmId ?? 'new'} existing={film ?? undefined} />;
}

function Form({ existing }: { existing?: Film }) {
  const navigate = useNavigate();
  const { run, error, busy } = useAction();
  const [brand, setBrand] = useState(existing?.brand ?? '');
  const [name, setName] = useState(existing?.name ?? '');
  const [iso, setIso] = useState(existing ? String(existing.nominalIso) : '');
  const [formats, setFormats] = useState<FilmFormat[]>(existing?.formats ?? ['135']);
  const [character, setCharacter] = useState(existing?.character ?? '');

  const submit = () => run(async () => {
    const id = await saveFilm({ brand, name, nominalIso: readNumber(iso), formats, character }, existing?.id);
    navigate(`/films/${id}`, { replace: true });
  });

  return (
    <>
      <p><Link to={existing ? `/films/${existing.id}` : '/films'}>‹ Retour</Link></p>
      <h1>{existing ? 'Modifier la pellicule' : 'Ajouter une pellicule'}</h1>
      <p className="muted">Pellicules noir et blanc. Les temps de développement s'ajoutent ensuite, en recettes.</p>
      <form className="stack" noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <TextField label="Marque" value={brand} onChange={setBrand} maxLength={60} />
        <TextField label="Modèle" value={name} onChange={setName} maxLength={60} />
        <TextField label="Sensibilité ISO" value={iso} onChange={setIso} mode="numeric" maxLength={6} />
        <fieldset>
          <legend>Formats</legend>
          {(['135', '120'] as const).map((f) => (
            <label key={f} className="check">
              <input type="checkbox" checked={formats.includes(f)}
                onChange={(e) => setFormats((x) => (e.target.checked ? [...x, f] : x.filter((i) => i !== f)))} />
              <span>{f}</span>
            </label>
          ))}
        </fieldset>
        <TextField label="Caractère ou remarque (facultatif)" value={character} onChange={setCharacter} maxLength={200} />
        {error && <p className="notice danger" role="alert">{error}</p>}
        <button type="submit" className="btn primary" disabled={busy}>Enregistrer</button>
      </form>
      {existing && (
        <DeleteButton label="Supprimer cette pellicule" busy={busy}
          warning={`Supprimer ${existing.brand} ${existing.name} et ses recettes ?`}
          onConfirm={() => void run(async () => {
            await removeFilm(existing.id);
            navigate('/films', { replace: true });
          })} />
      )}
    </>
  );
}
