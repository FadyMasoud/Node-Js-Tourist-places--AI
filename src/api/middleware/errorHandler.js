// src/api/middleware/errorHandler.js
import { config } from '../../config/env.js';  // if you log stack only in dev
export function errorHandler(err, req, res, _next) {
  const status = err.status || 500;
  res.status(status).json({
    message: err.message || 'Internal Server Error',
    ...(config.nodeEnv === 'development' && { stack: err.stack }),
  });
}