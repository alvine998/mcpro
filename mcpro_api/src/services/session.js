const { randomUUID } = require('node:crypto');
const jwt = require('jsonwebtoken');
const { env } = require('../config/env');
const { models: m } = require('../models');
const { audit, scope } = require('./access');
const { profile } = require('./dto');

const sessionIssuer = 'mcpro-api';
const sessionAudience = 'midland-build-tracker';
const sessionAlgorithm = 'HS256';

const expirySeconds = 8 * 3600;

async function createSession(user, req, transaction) {
  const session = await m.sessions.create({
    id: randomUUID(), user_id: user.id, expires_at: new Date(Date.now() + expirySeconds * 1000),
  }, { transaction });
  await audit({ ...req, actor: user, ip: req.ip }, 'login', 'session', session, transaction);
  const token = jwt.sign({}, env.JWT_SECRET, {
    jwtid: session.id, subject: user.id, expiresIn: expirySeconds,
    algorithm: sessionAlgorithm, issuer: sessionIssuer, audience: sessionAudience,
  });
  // Respond only after the caller commits the session transaction.
  return { user: profile(user, (await scope(user)).projects), token, expiresIn: expirySeconds };
}

module.exports = { createSession, expirySeconds, sessionIssuer, sessionAudience, sessionAlgorithm };
