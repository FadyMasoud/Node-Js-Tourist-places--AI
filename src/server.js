// src/server.js
import express from 'express';
import cors from 'cors';
import serveIndex from 'serve-index';
import path from 'path';
import { fileURLToPath } from 'url';

import { config } from './config/env.js';
import tourismRoutes from './api/routes/tourismRoutes.js';
import { errorHandler } from './api/middleware/errorHandler.js';
import { requestLogger } from './api/middleware/requestLogger.js';

// const __filename = fileURLToPath(import.meta.url);
// const __dirname = path.dirname(__filename);

const app = express();

app.use(cors());
app.use(express.json());
app.use(requestLogger);

// (optional) static dir if you later store files
// app.use('/uploaded', express.static(path.join(__dirname, 'uploaded')));
// app.use('/uploaded', serveIndex(path.join(__dirname, 'uploaded'), { icons: true }));

// routes
app.use('/api', tourismRoutes);

// health
app.get('/health', (_req, res) => res.json({ ok: true , routeTest: 'Connectivity OK' }));

// errors
app.use(errorHandler);

app.listen(config.port, '0.0.0.0', () => {
  console.log(`🚀 Server running on http://localhost:${config.port}`);
});
