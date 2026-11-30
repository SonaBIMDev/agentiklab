import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useWidth } from '../../components/useWidth';
import { A4, LABEL_LIMITS, labelContent, labelLayout, paginate, pdfNaming } from '../../domain/label';
import { withDefaults } from '../../domain/settings';
import { byDevelopment } from '../../domain/history';
import { db } from '../../infrastructure/db';
import { LabelView, MM_TO_PX } from './LabelView';
import { ShareLabels } from './ShareLabels';

export function Labels() {
  const [params, setParams] = useSearchParams();
  const settings = withDefaults(useLiveQuery(() => db.settings.get('app')));
  const data = useLiveQuery(async () => {
    const films = await db.filmRuns.toArray();
    const sessions = await db.sessions.bulkGet(films.map((f) => f.sessionId));
    const develops = await db.stepRuns.filter((r) => r.stepId === 'develop').toArray();
    return films
      .flatMap((film, i) => (sessions[i]
        ? [{ film, session: sessions[i], develop: develops.find((r) => r.sessionId === film.sessionId) }] : []))
      .sort((a, b) => byDevelopment(a.session, b.session));
  });
  const [ref, width] = useWidth();
  // Fixé à l'arrivée : la liste ne se referme pas dès le premier film coché.
  const [pickerOpen] = useState(() => !params.get('ids'));

  const layout = labelLayout(settings.labelWidthMm, settings.labelHeightMm);
  const selected = (params.get('ids') ?? '').split(',').filter(Boolean);
  const copies = Math.min(64, Math.max(1, Math.trunc(Number(params.get('copies'))) || 1));
  const start = Math.min(layout.perPage, Math.max(1, Math.trunc(Number(params.get('start'))) || 1));
  const set = (key: string, value: string) =>
    setParams((prev) => { prev.set(key, value); return prev; }, { replace: true });

  if (!data) return <p>Chargement…</p>;
  const chosen = data
    .filter((d) => selected.includes(d.film.id))
    .map((d) => ({ id: d.film.id, content: labelContent(d.film, d.session, d.develop, layout.descriptionMax) }));
  const pages = paginate(chosen.flatMap((c) => Array.from({ length: copies }, () => c)), layout.perPage, start);
  const zoom = width ? Math.min(1, width / (A4.widthMm * MM_TO_PX)) : 0.4;
  const cut = chosen.filter((c) => c.content.truncated);

  return (
    <div className="labels-page">
      <div className="stack no-print">
        <p><Link to={selected.length === 1 ? `/historique/${selected[0]}` : '/historique'}>‹ Retour</Link></p>
        <h1>Étiquettes</h1>
        {data.length === 0 && <p className="muted">Aucun film archivé.</p>}
        <details className="card" open={pickerOpen}>
          <summary>Films à imprimer ({chosen.length})</summary>
          {data.map(({ film }) => (
            <label key={film.id} className="check">
              <input type="checkbox" checked={selected.includes(film.id)}
                onChange={(e) => set('ids', (e.target.checked ? [...selected, film.id] : selected.filter((x) => x !== film.id)).join(','))} />
              <span>{film.archiveCode} · {film.filmSnapshot.name} {film.format}</span>
            </label>
          ))}
        </details>
        <label className="field">
          <span>Exemplaires par film</span>
          <select value={copies} onChange={(e) => set('copies', e.target.value)}>
            {[...new Set([1, 2, 3, 4, layout.perPage, copies])].sort((a, b) => a - b)
              .map((n) => <option key={n} value={n}>{n === layout.perPage ? `${n} (planche entière)` : n}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Première étiquette à l'emplacement (feuille entamée)</span>
          <select value={start} onChange={(e) => set('start', e.target.value)}>
            {Array.from({ length: layout.perPage }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n} · rangée {Math.ceil(n / layout.cols)}, colonne {((n - 1) % layout.cols) + 1}
              </option>
            ))}
          </select>
        </label>
        <details className="card">
          <summary>Dimensions : {layout.widthMm} × {layout.heightMm} mm, {layout.perPage} par feuille A4</summary>
          <div className="row">
            {(['labelWidthMm', 'labelHeightMm'] as const).map((key) => (
              <Dimension key={`${key}-${settings[key]}`} name={key} value={settings[key]} />
            ))}
          </div>
        </details>
        {cut.map((c) => (
          <p key={c.id} className="notice warn">
            {c.content.code} : description abrégée sur l'étiquette. Le texte complet reste dans l'historique.
          </p>
        ))}
        <button type="button" className="btn primary huge" disabled={!pages.length} onClick={() => window.print()}>
          Imprimer
        </button>
        <ShareLabels pages={pages.map((page) => page.map((cell) => cell?.content ?? null))} layout={layout}
          {...pdfNaming(chosen.map((c) => c.content.code))} />
        <p className="muted">
          Format A4, échelle 100 % (« taille réelle »), sans ajustement à la page. Coller sur la pochette, jamais sur
          les négatifs.
        </p>
      </div>

      <div ref={ref} className="sheets">
        {pages.map((page, i) => (
          <div key={i} className="sheet" style={{
            zoom, paddingLeft: `${layout.marginLeftMm}mm`, paddingTop: `${layout.marginTopMm}mm`,
            gridTemplateColumns: `repeat(${layout.cols}, ${layout.widthMm}mm)`, gridAutoRows: `${layout.heightMm}mm`,
          }}>
            {page.map((cell, j) => (cell
              ? <LabelView key={j} content={cell.content} widthMm={layout.widthMm} heightMm={layout.heightMm} fontPt={layout.fontPt} />
              : <div key={j} />))}
          </div>
        ))}
      </div>
    </div>
  );
}

function Dimension({ name, value }: { name: 'labelWidthMm' | 'labelHeightMm'; value: number }) {
  const limits = name === 'labelWidthMm' ? LABEL_LIMITS.width : LABEL_LIMITS.height;
  const [text, setText] = useState(String(value));
  const commit = () => {
    const n = Number(text.replace(',', '.'));
    const next = Number.isFinite(n) ? Math.min(limits.max, Math.max(limits.min, n)) : value;
    setText(String(next));
    void db.settings.update('app', { [name]: next });
  };
  return (
    <label className="field">
      <span>{name === 'labelWidthMm' ? 'Largeur' : 'Hauteur'} (mm, {limits.min} à {limits.max})</span>
      <input type="text" inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
    </label>
  );
}
