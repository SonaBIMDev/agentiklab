import { Segmented } from '../../components/Segmented';
import { FONT_SCALE, FONTS, PALETTES } from '../../domain/appearance';
import { DEFAULT_APPEARANCE, type EffectiveSettings } from '../../domain/settings';
import type { FontChoice, Settings, ThemePreference } from '../../domain/types';

export function AppearanceSettings({ settings, save }: { settings: EffectiveSettings; save: (c: Partial<Settings>) => void }) {
  const percent = Math.round(settings.fontScale * 100);
  return (
    <section className="stack">
      <h2>Apparence</h2>
      <fieldset className="palettes">
        <legend>Couleurs de l'application</legend>
        <div>
          {PALETTES.map((p) => (
            <button key={p.id} type="button" className="palette" aria-pressed={settings.palette === p.id}
              onClick={() => save({ palette: p.id })}>
              {/* Aperçu en thème clair (gauche) et sombre (droite). */}
              <span className="swatch" aria-hidden="true">
                {[p.light, p.dark].map((c, i) => (
                  <span key={i} style={{ background: c.surface }}><i style={{ background: c.accent }} /></span>
                ))}
              </span>
              <span>{settings.palette === p.id ? '✓ ' : ''}{p.label}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <Segmented<ThemePreference> legend="Thème" value={settings.theme} onChange={(theme) => save({ theme })}
        options={[{ value: 'system', label: 'Système' }, { value: 'light', label: 'Clair' }, { value: 'dark', label: 'Sombre' }]} />

      <label className="field">
        <span>Taille du texte : {percent} %</span>
        <input type="range" min={FONT_SCALE.min * 100} max={FONT_SCALE.max * 100} step={FONT_SCALE.step * 100} value={percent}
          onChange={(e) => save({ fontScale: Number(e.target.value) / 100 })} />
      </label>

      <Segmented<FontChoice> legend="Police" value={settings.fontFamily} onChange={(fontFamily) => save({ fontFamily })}
        options={(Object.keys(FONTS) as FontChoice[]).map((value) => ({ value, label: FONTS[value].label }))} />

      <div className="card preview" aria-label="Aperçu">
        <strong>Kentmere PAN 400 · 120</strong>
        <span className="time">11:30</span>
        <p className="muted">Aperçu immédiat. <a href="#apercu" onClick={(e) => e.preventDefault()}>Exemple de lien</a></p>
        <button type="button" className="btn primary">Bouton principal</button>
      </div>
      <button type="button" className="btn ghost" onClick={() => save({ ...DEFAULT_APPEARANCE })}>
        Restaurer l'apparence par défaut
      </button>
    </section>
  );
}
