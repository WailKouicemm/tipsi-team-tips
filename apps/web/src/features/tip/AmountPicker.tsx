import { formatCentsShort } from '../../shared/money';

type Props = {
  presets: number[];
  presetCents: number | null;
  otherAmount: string;
  onChange: (presetCents: number | null, otherAmount: string) => void;
};

export function AmountPicker({ presets, presetCents, otherAmount, onChange }: Props) {
  return (
    <>
      <h2>Votre pourboire</h2>
      <div className="row">
        {presets.map((preset) => (
          <button
            key={preset}
            type="button"
            className={!otherAmount && presetCents === preset ? 'selected' : ''}
            onClick={() => onChange(preset, '')}
          >
            {formatCentsShort(preset)}
          </button>
        ))}
      </div>
      <label htmlFor="other-amount">Autre montant (€)</label>
      <input
        id="other-amount"
        inputMode="decimal"
        placeholder="ex. 7,50"
        value={otherAmount}
        onChange={(e) => onChange(null, e.target.value)}
      />
    </>
  );
}
