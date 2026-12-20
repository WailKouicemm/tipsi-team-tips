import type { CardTokenStore } from '../features/cards/cards.store';
import type { Store } from '../features/payments/payments.store';
import type { Config } from './config';
import type { Logger } from './logger';
import type { WebhookEvent } from './types';

export type AppDeps = {
  config: Config;
  logger: Logger;
  random: () => number;
  sleep: (ms: number) => Promise<void>;
  sendWebhook: (event: WebhookEvent) => Promise<boolean>;
};

export type Deps = AppDeps & { store: Store; cardTokens: CardTokenStore };
