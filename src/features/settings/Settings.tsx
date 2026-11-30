import { useLiveQuery } from 'dexie-react-hooks';
import { Segmented } from '../../components/Segmented';
import type { SignalKind } from '../../domain/alerts';
import { withDefaults } from '../../domain/settings';
import type { Settings as Preferences, ThemePreference } from '../../domain/types';
import { signal, unlockAudio } from '../../infrastructure/audio';
import { db } from '../../infrastructure/db';

const TESTS: [SignalKind, string][] = [['start', 'Départ'], ['agitation', 'Agitation'], ['end', 'Fin / vider']];

export function Settings() {
  const settings = withDefaults(useLiveQuery(() => db.settings.get('app')));
  const save = (change: Partial<Preferences>) => void db.settings.update('app', change);
  const toggle = (key: 'sound' | 'vibration' | 'preAlert' | 'keepAwake', label: string) => (
    <label className="check">
      <input type="checkbox" checked={settings[key]} onChange={(e) => save({ [key]: e.target.checked })} />
      <span>{label}</span>
    </label>
  );

  return (
    <>
      <h1>Paramètres</h1>
      <Segmented<ThemePreference> legend="Thème" value={settings.theme} onChange={(theme) => save({ theme })}
        options={[{ value: 'system', label: 'Système' }, { value: 'light', label: 'Clair' }, { value: 'dark', label: 'Sombre' }]} />

      <h2>Alertes</h2>
      {toggle('sound', 'Son')}
      <label className="field">
        <span>Volume</span>
        <input type="range" min="0.1" max="1" step="0.1" value={settings.volume}
          onChange={(e) => save({ volume: Number(e.target.value) })} />
      </label>
      {toggle('vibration', 'Vibration (non prise en charge sur iPhone)')}
      {toggle('preAlert', 'Pré-alerte 10 s avant la fin')}
      {toggle('keepAwake', "Maintenir l'écran allumé pendant une séance")}
      <div className="row">
        {TESTS.map(([kind, label]) => (
          <button key={kind} type="button" className="btn"
            onClick={() => { unlockAudio(); setTimeout(() => signal(kind, settings), 150); }}>
            Tester : {label}
          </button>
        ))}
      </div>

      <h2>Protocole</h2>
      <Segmented<number> legend="Agent mouillant" value={settings.wettingSec} onChange={(wettingSec) => save({ wettingSec })}
        options={[{ value: 30, label: '30 s (fiche atelier)' }, { value: 60, label: '1 min (guide FOMA)' }]} />
      <label className="check">
        <input type="checkbox" checked={settings.prewashDefault} onChange={(e) => save({ prewashDefault: e.target.checked })} />
        <span>Pré-mouillage par défaut (déconseillé par Kentmere)</span>
      </label>
      <p className="muted">Les réglages de protocole s'appliquent à la prochaine séance.</p>
      <p className="muted">
        La sauvegarde JSON arrivera dans un prochain lot. Les données restent sur cet appareil. Version {__APP_VERSION__}.
      </p>
    </>
  );
}
