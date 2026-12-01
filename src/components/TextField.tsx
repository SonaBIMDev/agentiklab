export function TextField({ label, value, onChange, mode = 'text', maxLength = 80 }: {
  label: string; value: string; onChange: (v: string) => void;
  mode?: 'text' | 'numeric' | 'decimal' | 'url'; maxLength?: number;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <input type={mode === 'url' ? 'url' : 'text'} inputMode={mode} maxLength={maxLength} value={value}
        onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
