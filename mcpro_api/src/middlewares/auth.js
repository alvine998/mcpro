const jwt = require('jsonwebtoken');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const { env } = require('../config/env');
const { models: m } = require('../models');
const { ensure, ApiError } = require('../services/http');
const { scope } = require('../services/access');
const { sessionAlgorithm, sessionIssuer, sessionAudience } = require('../services/session');

async function authenticate(req, res, next) {
  const token = req.get('authorization')?.match(/^Bearer ([^ ]+)$/i)?.[1];
  let claims;
  if (token) {
    try {
      claims = jwt.verify(token, env.JWT_SECRET, { algorithms: [sessionAlgorithm], issuer: sessionIssuer, audience: sessionAudience });
    } catch {
      throw new ApiError(401, 'Sesi tidak valid atau sudah berakhir.');
    }
  }
  ensure(claims?.jti, 401, 'Silakan masuk.');
  const session = await m.sessions.findByPk(claims.jti);
  ensure(session && session.expires_at > new Date() && session.user_id === claims.sub, 401, 'Sesi telah berakhir.');
  const user = await m.users.findByPk(session.user_id, { include: ['role'] });
  ensure(user?.is_active, 401, 'Akun tidak aktif.');
  req.session = session;
  req.actor = user;
  req.scope = await scope(user);
  next();
}

function authRateLimit(limit, keyed = false) {
  return rateLimit({
    windowMs: 15 * 60000, limit, standardHeaders: 'draft-8', legacyHeaders: false,
    ...(keyed && { keyGenerator: req => ipKeyGenerator(req.ip) + ':' + String(req.body?.email || '').trim().toLowerCase().slice(0, 254) }),
    handler: (req, res, next) => next(new ApiError(429, 'Terlalu banyak percobaan. Coba lagi nanti.')),
  });
}

module.exports = { authenticate, authRateLimit };
