// api/middleware/requestLogger.js
export function requestLogger(req, _res, next) {
const started = Date.now();
const id = Math.random().toString(36).slice(2, 8);
console.log(`[${id}] → ${req.method} ${req.originalUrl}`);
req.on('close', () => {
console.log(`[${id}] ← ${req.method} ${req.originalUrl} in ${Date.now() - started}ms`);
});
next();
}