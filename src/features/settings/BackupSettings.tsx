import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { applyImport, backupFileName, buildBackup, markBackup, previewImport } from '../../application/backup';
import { Segmented } from '../../components/Segmented';
import { useAction } from '../../components/useAction';
import { MAX_BACKUP_BYTES, parseBackup, type BackupFile, type BackupScope } from '../../domain/backup';
import type { Counts, ImportOptions, ImportPlan } from '../../domain/importPlan';
import { downloadJson } from '../../infrastructure/download';

export function BackupSettings({ lastBackupAt }: { lastBackupAt?: string }) {
  const { run, error, busy } = useAction();
  const [done, setDone] = useState<string | null>(null);
  const { hash } = useLocation();
  const [section, setSection] = useState<HTMLElement | null>(null);

  // Arrivée depuis le rappel de l'accueil.
  useEffect(() => {
    if (hash === '#sauvegarde') section?.scrollIntoView();
  }, [hash, section]);

  const save = async (scope: BackupScope) => {
    setDone(null);
    await run(async () => {
      const now = new Date();
      const name = backupFileName(scope === 'full' ? 'sauvegarde' : 'reference', now);
      const backup = await buildBackup(scope, now);
      // Relecture immédiate : une sauvegarde qui ne pourrait pas être réimportée doit se voir tout de suite.
      const check = parseBackup(JSON.stringify(backup));
      downloadJson(name, backup);
      if (!check.ok) throw new Error(`Fichier ${name} créé mais non réimportable : ${check.errors.join(' ')}`);
      if (scope === 'full') await markBackup(now);
      setDone(`Fichier créé : ${name}. Vérifier sa présence dans les téléchargements et le conserver hors de l'appareil.`);
    });
  };

  return (
    <section className="stack" ref={setSection} id="sauvegarde">
      <h2>Sauvegarde</h2>
      <p>
        Dernière sauvegarde complète : <strong>{lastBackupAt ? new Date(lastBackupAt).toLocaleString('fr-FR') : 'aucune'}</strong>
      </p>
      <p className="muted">Les données restent sur cet appareil : le navigateur peut les effacer. Exporter régulièrement.</p>
      <button type="button" className="btn primary" disabled={busy} onClick={() => void save('full')}>
        Sauvegarde complète
      </button>
      <button type="button" className="btn" disabled={busy} onClick={() => void save('reference')}>
        Données de référence uniquement
      </button>
      {done && <p className="notice" role="status">{done}</p>}
      {error && <p className="notice danger" role="alert">{error}</p>}
      <ImportPanel />
    </section>
  );
}

const DEFAULT_OPTIONS: ImportOptions = { reference: 'merge', history: 'merge', settings: false, choices: {} };

function ImportPanel() {
  const [file, setFile] = useState<BackupFile | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [options, setOptions] = useState<ImportOptions>(DEFAULT_OPTIONS);
  const [preview, setPreview] = useState<{ file: BackupFile; options: ImportOptions; plan: ImportPlan } | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [report, setReport] = useState<{ plan: ImportPlan; history: ImportOptions['history']; backup: string } | null>(null);
  const [inputKey, setInputKey] = useState(0);
  const { run, error, busy } = useAction();

  useEffect(() => {
    let current = true;
    if (file) {
      previewImport(file, options).then((plan) => { if (current) setPreview({ file, options, plan }); }, (e: unknown) => {
        console.error(e);
        if (current) setErrors(['Aperçu impossible.']);
      });
    }
    return () => { current = false; };
  }, [file, options]);

  // L'aperçu précédent reste affiché pendant le recalcul, mais l'import attend le nouveau.
  const plan = preview && preview.file === file ? preview.plan : null;
  const stale = preview?.options !== options;

  const reset = () => { setFile(null); setConfirmed(false); setInputKey((k) => k + 1); };

  const read = async (picked: File | undefined) => {
    reset();
    setErrors([]);
    setReport(null);
    if (!picked) return;
    if (picked.size > MAX_BACKUP_BYTES) { setErrors(['Fichier trop volumineux (10 Mo au maximum).']); return; }
    const result = parseBackup(await picked.text());
    if (!result.ok) { setErrors(result.errors); return; }
    // Un fichier sans historique ne remplace rien par défaut.
    setOptions({ ...DEFAULT_OPTIONS, history: result.file.scope === 'full' ? 'merge' : 'keep' });
    setFile(result.file);
  };

  const change = (next: Partial<ImportOptions>) => { setConfirmed(false); setOptions((o) => ({ ...o, ...next })); };
  const chooseAll = (choice: 'local' | 'file') =>
    change({ choices: Object.fromEntries((plan?.conflicts ?? []).map((c) => [c.key, choice])) });

  const apply = () => run(async () => {
    const now = new Date();
    const backup = backupFileName('avant-import', now);
    downloadJson(backup, await buildBackup('full', now));
    const applied = await applyImport(file!, options);
    await markBackup(now);
    setReport({ plan: applied, history: options.history, backup });
    reset();
  });

  const destructive = options.history === 'replace';
  const full = file?.scope === 'full';

  return (
    <div className="stack">
      <h2>Importer un fichier</h2>
      <label className="field">
        <span>Fichier de sauvegarde (.json)</span>
        <input key={inputKey} type="file" accept=".json,application/json" onChange={(e) => void read(e.target.files?.[0])} />
      </label>
      {errors.length > 0 && (
        <div className="notice danger" role="alert">
          <p>Import refusé, aucune donnée modifiée.</p>
          <ul>{errors.map((m) => <li key={m}>{m}</li>)}</ul>
        </div>
      )}

      {file && (
        <div className="card">
          <p>
            <strong>{full ? 'Sauvegarde complète' : 'Données de référence'}</strong> du{' '}
            {new Date(file.exportedAt).toLocaleString('fr-FR')} : {file.data.films.length} pellicules,{' '}
            {file.data.recipes.length} recettes, {file.data.sessions.length} séances,{' '}
            {file.data.filmRuns.length} films développés, {file.data.batches.length} lots de bains.
          </p>

          <Segmented<ImportOptions['reference']> legend="Pellicules, produits, recettes, matériel" value={options.reference}
            onChange={(reference) => change({ reference, settings: reference === 'replace' })}
            options={[{ value: 'merge', label: 'Fusionner' }, { value: 'replace', label: 'Remplacer' }]} />
          {options.reference === 'replace' && (
            <p className="muted">Le fichier l'emporte. Ce qui n'y figure pas est archivé, pas supprimé.</p>
          )}
          {file.data.settings && (
            <label className="check">
              <input type="checkbox" checked={options.settings} onChange={(e) => change({ settings: e.target.checked })} />
              <span>Reprendre les réglages du fichier</span>
            </label>
          )}

          <fieldset className="choices">
            <legend>Souhaites-tu conserver ton historique actuel ?</legend>
            {(full ? ['merge', 'keep', 'replace'] as const : ['keep', 'replace'] as const).map((value) => (
              <label key={value} className="check">
                <input type="radio" name="history" checked={options.history === value}
                  onChange={() => change({ history: value, choices: {} })} />
                <span>
                  {value === 'merge' && 'Oui, et ajouter celui du fichier (conseillé)'}
                  {value === 'keep' && (full ? 'Oui, sans importer l’historique du fichier' : 'Oui (le fichier n’en contient pas)')}
                  {value === 'replace' && (full ? 'Non, le remplacer par celui du fichier' : 'Non, le supprimer entièrement')}
                </span>
              </label>
            ))}
          </fieldset>

          {!plan ? <p role="status">Analyse…</p> : (
            <>
              <PlanSummary plan={plan} />
              {plan.conflicts.length > 0 && (
                <fieldset className="stack">
                  <legend>{plan.conflicts.length} conflit(s) : même élément, contenu différent</legend>
                  <div className="row">
                    <button type="button" className="btn ghost" onClick={() => chooseAll('local')}>Tout garder (appareil)</button>
                    <button type="button" className="btn ghost" onClick={() => chooseAll('file')}>Tout prendre (fichier)</button>
                  </div>
                  {plan.conflicts.map((c) => (
                    <Segmented<'local' | 'file'> key={c.key} legend={c.label} value={options.choices[c.key] ?? 'local'}
                      onChange={(v) => change({ choices: { ...options.choices, [c.key]: v } })}
                      options={[{ value: 'local', label: 'Appareil' }, { value: 'file', label: 'Fichier' }]} />
                  ))}
                </fieldset>
              )}
              {plan.blocked.map((m) => <p key={m} className="notice danger" role="alert">{m}</p>)}
              {destructive && (
                <label className="check notice danger">
                  <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
                  <span>
                    {full
                      ? `Je confirme le remplacement : ${plan.removedSessions} séance(s) de cet appareil seront supprimées.`
                      : `Je confirme la suppression de tout l’historique : ${plan.removedSessions} séance(s), les bidons et les évaluations.`}
                  </span>
                </label>
              )}
              <p className="muted">Une sauvegarde complète de l'appareil est téléchargée juste avant l'import.</p>
              <button type="button" className="btn primary" onClick={() => void apply()}
                disabled={busy || stale || plan.blocked.length > 0 || (destructive && !confirmed)}>
                Sauvegarder puis importer
              </button>
            </>
          )}
          <button type="button" className="btn ghost" onClick={reset}>Annuler</button>
        </div>
      )}
      {error && <p className="notice danger" role="alert">{error} Aucune donnée n'a été modifiée.</p>}
      {report && (
        <div className="notice" role="status">
          <strong>Import terminé</strong>
          <PlanSummary plan={report.plan} />
          <p>
            Historique de l'appareil {report.history === 'replace' ? 'remplacé' : 'conservé'}.
            Sauvegarde préalable : {report.backup}.
          </p>
        </div>
      )}
    </div>
  );
}

const countText = (c: Counts) => `${c.added} ajouté(s), ${c.updated} mis à jour, ${c.ignored} ignoré(s)`;

function PlanSummary({ plan }: { plan: ImportPlan }) {
  return (
    <ul>
      <li>Catalogue : {countText(plan.counts.reference)}{plan.archived ? `, ${plan.archived} archivé(s)` : ''}</li>
      <li>Historique et bidons : {countText(plan.counts.history)}{plan.removedSessions ? `, ${plan.removedSessions} séance(s) supprimée(s)` : ''}</li>
      <li>Conflits : {plan.conflicts.length}</li>
      {plan.notes.map((n) => <li key={n}>{n}</li>)}
    </ul>
  );
}
