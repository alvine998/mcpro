const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const pinoHttp = require('pino-http');
const swagger = require('swagger-ui-express');
const { randomUUID } = require('node:crypto');
const { env, validateRuntime } = require('./config/env');
const { models: m } = require('./models');
const { authenticate } = require('./middlewares/auth');
const { authRoutes } = require('./routes/auth');
const { masterRoutes } = require('./routes/master');
const { progressRoutes } = require('./routes/progress');
const { syncRoutes } = require('./routes/sync');
const { mediaRoutes } = require('./routes/media');
const { fieldRoutes } = require('./routes/field');
const { operationsRoutes } = require('./routes/operations');
const { ownerRoutes } = require('./routes/owner');
const { openapi, operationOf } = require('./services/openapi');
const { z, id, failure, send, ApiError } = require('./services/http');

function createApp(options = {}) {
  validateRuntime();
  const app = express();
  app.disable('x-powered-by');
  if (env.TRUST_PROXY_HOPS) app.set('trust proxy', env.TRUST_PROXY_HOPS);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' } }));
  app.use(pinoHttp({
    ...(options.logger && { logger: options.logger }),
    genReqId: () => randomUUID(),
    // The mobile app sends X-Client-App; the web proxy strips it, so absence means web.
    serializers: { req: req => ({ id: req.id, method: req.method, path: req.url.split('?')[0], client: req.headers['x-client-app'] || 'web' }) },
  }));
  app.use((req, res, next) => {
    if (env.REQUIRE_HTTPS && !req.secure && req.path !== '/health/live') return next(new ApiError(403, 'HTTPS diperlukan.'));
    res.set('X-Request-Id', req.id);
    next();
  });
  app.use(cors({
    origin(origin, callback) { callback(null, !origin || env.CORS_ORIGINS.includes(origin)); },
    exposedHeaders: ['Content-Disposition', 'Content-Range', 'X-Request-Id'],
  }));
  app.use(express.json({ limit: '1mb' }));
  app.get('/health/live', (req, res) => send(res, { status: 'ok' }));
  app.get(['/health', '/health/ready'], async (req, res) => {
    try {
      if ((await m.roles.count()) < 7) throw new Error('Role seed incomplete');
      return send(res, { status: 'ready' });
    } catch {
      throw new ApiError(503, 'Database tidak tersedia.');
    }
  });
  const api = express.Router();
  const spec = openapi();
  function route(method, path, config, handler) {
    const keys = [...path.matchAll(/:([A-Za-z]+)/g)].map(([, key]) => key);
    const pathSchema = z.object(Object.fromEntries(keys.map(key => [key, id])));
    api[method](path, ...(config.public ? [] : [authenticate]), ...(config.middleware || []), (req, res, next) => {
      pathSchema.parse(req.params);
      if (config.input) {
        let body = req.body;
        if (config.decode && body) {
          try { body = config.decode(body); }
          catch { throw new ApiError(422, 'Format data multipart tidak valid.'); }
        }
        req.input = config.input.parse(body);
      }
      if (config.query) req.queryInput = config.query.parse(Object.fromEntries(Object.entries(req.query).filter(([, value]) => value !== '')));
      next();
    }, handler);
    const docPath = path.replace(/:([A-Za-z]+)/g, '{$1}');
    spec.paths[docPath] ||= {};
    spec.paths[docPath][method] = operationOf(method, path, config);
  }
  authRoutes(route, options.sendOtp);
  masterRoutes(route);
  progressRoutes(route);
  mediaRoutes(route);
  fieldRoutes(route);
  operationsRoutes(route);
  ownerRoutes(route);
  syncRoutes(route);
  app.use('/api/v1', (req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); }, api);
  app.get('/api/openapi.json', (req, res) => res.json(spec));
  app.use('/api/docs', swagger.serve, swagger.setup(null, { swaggerOptions: { url: '/api/openapi.json', persistAuthorization: false } }));
  app.use((req, res, next) => next(new ApiError(404, 'Endpoint tidak ditemukan.')));
  app.use(failure);
  return app;
}
module.exports = { createApp };
