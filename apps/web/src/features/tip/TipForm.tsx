import { useState, type FormEvent } from 'react';
import { newIdempotencyKey } from '../../shared/idempotencyKey';
import { errorLabel } from '../../shared/labels';
import { formatCentsShort, parseEurosToCents } from '../../shared/money';
import type { Restaurant } from '../../shared/types';
import { AmountPicker } from './AmountPicker';
import { amountError, readCard, type CardFields as Card } from './card';
import { CardFields } from './CardFields';
import { createCardToken, createTip } from './payTip';

type Props = { restaurant: Restaurant; onPaid: (tipId: string) => void };

function newAttempt(): { idempotencyKey: string; cardToken: string | null } {
  return { idempotencyKey: newIdempotencyKey(), cardToken: null };
}

export function TipForm({ restaurant, onPaid }: Props) {
  const [presetCents, setPresetCents] = useState<number | null>(restaurant.presetAmountsCents[1] ?? null);
  const [otherAmount, setOtherAmount] = useState('');
  const [card, setCard] = useState<Card>({ number: '', expiry: '', cvc: '' });
  const [error, setError] = useState<string | null>(null);
  const [isPaying, setIsPaying] = useState(false);
  // in case the network drops: a retry keeps the same key and card token, so the tip is never charged twice
  const [attempt, setAttempt] = useState(newAttempt);

  const amountCents = otherAmount ? parseEurosToCents(otherAmount) : presetCents;

  function changeAmount(preset: number | null, other: string) {
    setPresetCents(preset);
    setOtherAmount(other);
    setAttempt(newAttempt());
  }

  function changeCard(fields: Card) {
    setCard(fields);
    setAttempt(newAttempt());
  }

  async function pay(event: FormEvent) {
    event.preventDefault();
    const invalidAmount = amountError(amountCents, restaurant);
    const cardDetails = readCard(card);
    if (invalidAmount || amountCents === null) return setError(invalidAmount);
    if (!cardDetails) return setError('Vérifiez le numéro de carte, la date (MM/AA) et le code.');

    setError(null);
    setIsPaying(true);
    try {
      const cardToken = attempt.cardToken ?? (await createCardToken(cardDetails));
      setAttempt({ ...attempt, cardToken });
      const tip = await createTip(restaurant.slug, amountCents, cardToken, attempt.idempotencyKey);
      onPaid(tip.tipId);
    } catch (err) {
      setError(errorLabel(err));
    } finally {
      setIsPaying(false);
    }
  }

  return (
    <form className="card" onSubmit={pay}>
      <AmountPicker
        presets={restaurant.presetAmountsCents}
        presetCents={presetCents}
        otherAmount={otherAmount}
        onChange={changeAmount}
      />
      <CardFields card={card} showDemoCards={restaurant.demoMode} onChange={changeCard} />
      {error && <p className="error">{error}</p>}
      <button className="primary" type="submit" disabled={isPaying}>
        {isPaying ? 'Paiement…' : `Payer ${amountCents ? formatCentsShort(amountCents) : ''}`}
      </button>
    </form>
  );
}
