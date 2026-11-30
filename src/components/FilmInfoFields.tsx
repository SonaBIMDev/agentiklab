import type { FilmInfo } from '../application/session';

export function FilmInfoFields({ value, onChange, archive = false }: {
  value: FilmInfo; onChange: (v: FilmInfo) => void; archive?: boolean;
}) {
  const field = (key: keyof FilmInfo, label: string, type = 'text') => (
    <label className="field">
      <span>{label}</span>
      <input type={type} value={value[key] ?? ''} onChange={(e) => onChange({ ...value, [key]: e.target.value })} />
    </label>
  );
  return (
    <div className="stack">
      {field('description', 'Description du sujet')}
      {field('captureDate', 'Date de prise de vue (ou début de période)', 'date')}
      {field('captureDateEnd', 'Fin de période', 'date')}
      {field('camera', 'Appareil')}
      {archive && field('location', 'Emplacement de rangement')}
    </div>
  );
}
