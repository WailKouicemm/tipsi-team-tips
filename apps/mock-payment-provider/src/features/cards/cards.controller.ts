import type { Request, Response } from 'express';
import type { Deps } from '../../shared/deps';
import { sendError } from '../../shared/errors';
import { newId } from '../../shared/ids';
import { isExpired, TEST_CARDS } from './cards.domain';
import type { CardToken } from './cards.store';
import { createTokenBody } from './cards.schema';

export function createToken(deps: Deps, req: Request, res: Response): void {
  const parsed = createTokenBody.safeParse(req.body);
  if (!parsed.success) {
    // no details: they could echo the card number
    return sendError(res, 400, 'VALIDATION_ERROR', 'Invalid card details.');
  }
  const { number, expMonth, expYear } = parsed.data;
  if (isExpired(expMonth, expYear, new Date())) {
    return sendError(res, 400, 'CARD_EXPIRED', 'The card has expired.');
  }
  const testCard = TEST_CARDS[number];
  if (!testCard) {
    return sendError(res, 400, 'CARD_NOT_SUPPORTED', 'Only test cards are accepted.');
  }

  const token: CardToken = {
    id: newId('tok'),
    brand: testCard.brand,
    last4: number.slice(-4),
    expMonth,
    expYear,
    outcome: testCard.outcome,
  };
  deps.cardTokens.add(token);
  req.log.info({ event: 'card_token.created', tokenId: token.id, last4: token.last4 }, 'Card token created');
  res.status(201).json({
    id: token.id,
    card: { brand: token.brand, last4: token.last4, expMonth, expYear },
  });
}
