import type { Config } from './config';
import type { Logger } from './logger';

export type AppDeps = {
  config: Config;
  logger: Logger;
};
