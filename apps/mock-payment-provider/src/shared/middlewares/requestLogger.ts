import { randomUUID } from 'node:crypto';
import { pinoHttp } from 'pino-http';
import type { Logger } from '../logger';

export function requestLogger(logger: Logger) {
  return pinoHttp({
    logger,
    genReqId: (req) => {
      const id = req.headers['x-request-id'];
      return typeof id === 'string' && id !== '' ? id : randomUUID();
    },
    quietReqLogger: true,
    autoLogging: { ignore: (req) => req.url === '/health' },
  });
}
