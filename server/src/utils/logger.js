import { env } from '../config/env.js';

// Logger terstruktur sederhana agar mudah dibaca di terminal maupun aggregator log
function formatLog(level, message, meta = {}) {
  const payload = {
    timestamp: new Date().toISOString(),
    level,
    message,
    ...meta,
  };
  return JSON.stringify(payload);
}

export const logger = {
  info(message, meta) {
    if (env.nodeEnv !== 'test') {
      console.log(formatLog('INFO', message, meta));
    }
  },
  warn(message, meta) {
    if (env.nodeEnv !== 'test') {
      console.warn(formatLog('WARN', message, meta));
    }
  },
  error(message, meta) {
    if (env.nodeEnv !== 'test') {
      console.error(formatLog('ERROR', message, meta));
    }
  },
};

// Middleware logging setiap HTTP request masuk
export function requestLogger(req, res, next) {
  const start = Date.now();
  res.on('finish', () => {
    logger.info('HTTP Request', {
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs: Date.now() - start,
      tenant: req.tenant?.slug || null,
      userId: req.user?.id || null,
    });
  });
  next();
}
