import pino from 'pino';

export type Logger = pino.Logger;

export function createLogger(
  options: { level: string; env: string },
  destination?: pino.DestinationStream,
): Logger {
  return pino(
    {
      level: options.level,
      base: { service: 'api', env: options.env },
      timestamp: pino.stdTimeFunctions.isoTime,
      formatters: { level: (label) => ({ level: label }) },
      redact: ['req.headers.authorization', 'req.headers["webhook-signature"]', 'password', '*.password'],
    },
    destination,
  );
}
