import { DEMO_CARDS, formatCardNumber, type CardFields as Card } from './card';

type Props = { card: Card; showDemoCards: boolean; onChange: (card: Card) => void };

export function CardFields({ card, showDemoCards, onChange }: Props) {
  return (
    <>
      <h2>Carte bancaire</h2>
      <label htmlFor="card-number">Numéro de carte</label>
      <input
        id="card-number"
        inputMode="numeric"
        autoComplete="cc-number"
        value={card.number}
        onChange={(e) => onChange({ ...card, number: formatCardNumber(e.target.value) })}
      />
      <div className="row">
        <div>
          <label htmlFor="card-expiry">Expiration (MM/AA)</label>
          <input
            id="card-expiry"
            autoComplete="cc-exp"
            placeholder="12/30"
            value={card.expiry}
            onChange={(e) => onChange({ ...card, expiry: e.target.value })}
          />
        </div>
        <div>
          <label htmlFor="card-cvc">Code</label>
          <input
            id="card-cvc"
            inputMode="numeric"
            autoComplete="cc-csc"
            value={card.cvc}
            onChange={(e) => onChange({ ...card, cvc: e.target.value })}
          />
        </div>
      </div>
      {showDemoCards && (
        <p className="muted">
          Démo :{' '}
          {DEMO_CARDS.map((demo) => (
            <button
              key={demo.number}
              type="button"
              className="link"
              onClick={() => onChange({ number: demo.number, expiry: '12/30', cvc: '123' })}
            >
              {demo.label}
            </button>
          ))}
        </p>
      )}
    </>
  );
}
