import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { deleteChemical, saveChemical } from '../../application/catalog';
import { DeleteButton } from '../../components/DeleteButton';
import { TextField } from '../../components/TextField';
import { useAction } from '../../components/useAction';
import { isJugRole } from '../../domain/chemicals';
import { ROLE_LABEL } from '../../domain/labels';
import { readNumber } from '../../domain/numbers';
import type { Chemical, ChemicalRole } from '../../domain/types';
import { db } from '../../infrastructure/db';
import { SEED_IDS } from '../../seed/catalog';

const ROLES: ChemicalRole[] = ['developer', 'stop', 'fixer', 'wetting'];
const text = (n: number | undefined) => (n === undefined ? '' : n.toLocaleString('fr-FR', { useGrouping: false }));

export function ChemicalForm() {
  const { chemicalId } = useParams();
  const chemical = useLiveQuery(
    async () => (chemicalId ? (await db.chemicals.get(chemicalId)) ?? null : null), [chemicalId],
  );
  if (chemical === undefined) return <p>Chargement…</p>;
  if (chemicalId && (!chemical || SEED_IDS.has(chemicalId))) {
    return <p>Ce produit ne se modifie pas. <Link to="/chimie">Retour à la chimie</Link></p>;
  }
  return <Form key={chemicalId ?? 'new'} existing={chemical ?? undefined} />;
}

function Form({ existing }: { existing?: Chemical }) {
  const navigate = useNavigate();
  const { run, error, busy } = useAction();
  const [role, setRole] = useState<ChemicalRole>(existing?.role ?? 'developer');
  const [brand, setBrand] = useState(existing?.brand ?? '');
  const [name, setName] = useState(existing?.name ?? '');
  const [dilution, setDilution] = useState(text(existing?.dilutionParts));
  const [minimum, setMinimum] = useState(text(existing?.minConcentrateMlPerFilm));
  const [duration, setDuration] = useState(text(existing?.bathSeconds));
  const [days, setDays] = useState(text(existing?.limits?.replaceDays));
  const [capacity, setCapacity] = useState(text(existing?.limits?.filmsPerLitre));
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [use, setUse] = useState(false);
  const jug = isJugRole(role);

  const submit = () => run(async () => {
    await saveChemical({
      role, brand, name, dilutionParts: readNumber(dilution), minConcentrateMlPerFilm: readNumber(minimum),
      bathSeconds: readNumber(duration), limits: { replaceDays: readNumber(days), filmsPerLitre: readNumber(capacity) },
      notes, use,
    }, existing?.id);
    navigate('/chimie', { replace: true });
  });

  return (
    <>
      <p><Link to="/chimie">‹ Chimie</Link></p>
      <h1>{existing ? 'Modifier le produit' : 'Ajouter un produit'}</h1>
      <p className="muted">Reporter les valeurs de la notice ou du flacon : l'application n'en complète aucune.</p>
      <form className="stack" noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        {existing ? <p><strong>{ROLE_LABEL[existing.role]}</strong></p> : (
          <label className="field">
            <span>Usage</span>
            <select value={role} onChange={(e) => setRole(e.target.value as ChemicalRole)}>
              {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
            </select>
          </label>
        )}
        <p className="muted">
          {jug ? 'Géré en bidon réutilisable, avec contrôle avant chaque film.' : 'Préparé neuf à chaque film, non réutilisé.'}
        </p>
        <TextField label="Marque" value={brand} onChange={setBrand} maxLength={60} />
        <TextField label="Nom du produit" value={name} onChange={setName} maxLength={60} />
        <TextField label="Dilution habituelle 1 + … (0 si employé pur)" value={dilution} onChange={setDilution}
          mode="decimal" maxLength={6} />
        {role === 'developer' && (
          <TextField label="Concentré minimal par film, en ml (facultatif)" value={minimum} onChange={setMinimum}
            mode="decimal" maxLength={6} />
        )}
        {jug && (
          <>
            <TextField label={role === 'stop' ? "Durée du bain d'arrêt, en secondes" : 'Durée de fixation, en secondes'}
              value={duration} onChange={setDuration} mode="numeric" maxLength={4} />
            <TextField label="Conservation maximale du bain préparé, en jours (facultatif)" value={days} onChange={setDays}
              mode="numeric" maxLength={4} />
          </>
        )}
        {role === 'fixer' && (
          <TextField label="Capacité : films par litre de bain (facultatif)" value={capacity} onChange={setCapacity}
            mode="numeric" maxLength={4} />
        )}
        {jug && <p className="muted">Une limite laissée vide n'est pas contrôlée : un avertissement le rappellera.</p>}
        <label className="field">
          <span>Remarques (facultatif)</span>
          <textarea rows={3} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
        {role !== 'developer' && !existing?.active && (
          <label className="check">
            <input type="checkbox" checked={use} onChange={(e) => setUse(e.target.checked)} />
            <span>Utiliser ce produit pour les prochains développements</span>
          </label>
        )}
        {error && <p className="notice danger" role="alert">{error}</p>}
        <button type="submit" className="btn primary" disabled={busy}>Enregistrer</button>
      </form>
      {existing && (
        <DeleteButton label="Supprimer ce produit" busy={busy}
          warning={`Supprimer ${existing.brand} ${existing.name} ?`}
          onConfirm={() => void run(async () => {
            await deleteChemical(existing.id);
            navigate('/chimie', { replace: true });
          })} />
      )}
    </>
  );
}
