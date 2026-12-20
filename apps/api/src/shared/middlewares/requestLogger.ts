import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { pinoHttp } from 'pino-http';
import type { Logger } from '../logger';

const SAFE_REQUEST_ID = /^[\w-]{1,64}$/;

function reuseOrCreateRequestId(req: IncomingMessage, res: ServerResponse): string {
  const fromHeader = req.headers['x-request-id'];
  const id = typeof fromHeader === 'string' && SAFE_REQUEST_ID.test(fromHeader) ? fromHeader : randomUUID();
  res.setHeader('X-Request-Id', id);
  return id;
}

export function requestLogger(logger: Logger) {
  return pinoHttp({
    logger,
    genReqId: reuseOrCreateRequestId,
    customAttributeKeys: { reqId: 'requestId' },
    quietReqLogger: true,
    autoLogging: { ignore: (req) => req.url === '/health' || req.url === '/ready' },
  });
}
