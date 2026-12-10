const { randomInt, randomUUID, timingSafeEqual } = require('node:crypto');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const { env } = require('../config/env');
const { db, models: m } = require('../models');
const { z, id, roles, ensure, send, ApiError } = require('../services/http');
const { audit, scope } = require('../services/access');
const { encrypt, otpHash, digest } = require('../services/crypto');
const { profile } = require('../services/dto');
const { mail } = require('../services/delivery');

const expirySeconds = 8 * 3600;
const otpMinutes = 5;
const maxAttempts = 5;
const email = z.email().max(254).trim().toLowerCase();
const phone = z.string().trim().regex(/^(?:\+?[0-9][0-9 ()-]{6,29})?$/);
const tokenInput = z.string().trim().min(10).max(4096);
const requestBody = z.object({ email });
const verifyBody = requestBody.extend({ otpCode: z.string().regex(/^\d{6}$/), role: roles.optional() });
const loginBody = requestBody.extend({ password: z.string().min(1).max(72) });
const profileBody = z.object({
  phone: phone.optional(), biometricEnabled: z.boolean().optional(), whatsappNotifEnabled: z.boolean().optional(),
  pushNotifEnabled: z.boolean().optional(), consentVersion: z.string().trim().min(1).max(40).optional(),
  revokeConsent: z.boolean().optional(), fcmToken: tokenInput.optional(),
});

function limiter(limit, keyed = false) {
  return rateLimit({
    windowMs: 15 * 60000, limit, standardHeaders: 'draft-8', legacyHeaders: false,
    ...(keyed && { keyGenerator: req => ipKeyGenerator(req.ip) + ':' + String(req.body?.email || '').trim().toLowerCase().slice(0, 254) }),
    handler: (req, res, next) => next(new ApiError(429, 'Terlalu banyak percobaan. Coba lagi nanti.')),
  });
}
async function authenticate(req, res, next) {
  const token = req.get('authorization')?.match(/^Bearer ([^ ]+)$/i)?.[1];
  let claims;
  if (token) {
    try {
      claims = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'], issuer: 'mcpro-api', audience: 'midland-build-tracker' });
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
async function createSession(user, req, transaction) {
  const session = await m.sessions.create({
    id: randomUUID(), user_id: user.id, expires_at: new Date(Date.now() + expirySeconds * 1000),
  }, { transaction });
  await audit({ ...req, actor: user, ip: req.ip }, 'login', 'session', session, transaction);
  const token = jwt.sign({}, env.JWT_SECRET, {
    jwtid: session.id, subject: user.id, expiresIn: expirySeconds,
    algorithm: 'HS256', issuer: 'mcpro-api', audience: 'midland-build-tracker',
  });
  // Respond only after the caller commits the session transaction.
  return { user: profile(user, (await scope(user)).projects), token, expiresIn: expirySeconds };
}
async function upsertDevice(req, token, transaction) {
  if (!token) return;
  const hash = digest(token);
  await m.devices.upsert({
    user_id: req.actor.id, token_digest: hash, fcm_token: encrypt(token),
  }, { transaction });
}
function authRoutes(route, sendOtp = mail) {
  const ipLimit = limiter(50);
  route('post', '/auth/request-otp', {
    summary: 'Minta kode OTP email', public: true, input: requestBody, middleware: [ipLimit, limiter(5, true)],
    example: { accepted: true },
  }, async (req, res) => {
    const code = String(randomInt(100000, 1000000));
    const user = await db.transaction(async transaction => {
      const row = await m.users.findOne({ where: { email: req.input.email }, lock: true, transaction });
      if (!row?.is_active || (row.otp_sent_at && Date.now() - row.otp_sent_at.getTime() < 60000)) return null;
      await row.update({
        otp_code_hash: otpHash(row.id, code), otp_attempts: 0,
        otp_sent_at: new Date(), otp_expires_at: new Date(Date.now() + otpMinutes * 60000),
      }, { transaction });
      return row;
    });
    if (user) {
      try {
        await sendOtp(user.email, 'Kode OTP Midland', 'Kode OTP Anda: ' + code + '. Berlaku 5 menit.');
      } catch (error) {
        await m.users.update({ otp_code_hash: null, otp_expires_at: null, otp_sent_at: null }, {
          where: { id: user.id, otp_code_hash: otpHash(user.id, code) },
        });
        req.log?.warn({ transportError: error.code || error.name }, 'OTP delivery failed');
        // Keep the external response identical for known and unknown accounts.
      }
    }
    return send(res, { accepted: true }, { status: 202, toastType: 'info', message: 'Jika akun terdaftar, kode OTP akan dikirim.' });
  });
  route('post', '/auth/verify-otp', {
    summary: 'Verifikasi OTP dan buka sesi', public: true, input: verifyBody, middleware: [ipLimit, limiter(12, true)],
    example: { user: { id: 'ba277347-9912-40d0-8182-970143c0b299', role: 'buyer' }, token: 'eyJ...', expiresIn: expirySeconds },
  }, async (req, res) => {
    const session = await db.transaction(async transaction => {
      const user = await m.users.findOne({ where: { email: req.input.email }, lock: true, transaction });
      if (!user?.is_active || !user.otp_code_hash || user.otp_expires_at <= new Date() || user.otp_attempts >= maxAttempts) return null;
      const role = await m.roles.findByPk(user.role_id, { transaction });
      const expected = Buffer.from(user.otp_code_hash, 'hex');
      const provided = Buffer.from(otpHash(user.id, req.input.otpCode), 'hex');
      if (!timingSafeEqual(expected, provided) || (req.input.role && role.code !== req.input.role)) {
        await user.increment('otp_attempts', { transaction });
        return null;
      }
      await user.update({ otp_code_hash: null, otp_expires_at: null, otp_attempts: 0 }, { transaction });
      user.role = role;
      return createSession(user, req, transaction);
    });
    ensure(session, 401, 'Kode OTP, akun, atau peran tidak valid.');
    return send(res, session, { message: 'Sesi berhasil dibuka.' });
  });
  route('post', '/auth/login-internal', {
    summary: 'Login password akun internal', public: true, input: loginBody, middleware: [ipLimit, limiter(10, true)],
    example: { user: { role: 'admin' }, token: 'eyJ...', expiresIn: expirySeconds },
  }, async (req, res) => {
    ensure(env.AUTH_PASSWORD_ENABLED, 403, 'Login password dinonaktifkan.');
    const user = await m.users.findOne({ where: { email: req.input.email }, include: ['role'] });
    const valid = await bcrypt.compare(req.input.password, user?.password_hash ?? '$2b$12$3uZ34efoMV1QJSZmmdGfqOxfE8y4FCFkwkZFM4HpMIEgUiXWwI6fy');
    ensure(valid && user?.is_active && user.role.code !== 'buyer', 401, 'Email atau password tidak valid.');
    const session = await db.transaction(async transaction => {
      const current = await m.users.findByPk(user.id, { lock: true, transaction });
      ensure(current.is_active && current.role_id === user.role_id && current.password_hash === user.password_hash, 401, 'Email atau password tidak valid.');
      current.role = user.role;
      return createSession(current, req, transaction);
    });
    return send(res, session);
  });
  route('get', '/users/me', { summary: 'Profil dan cakupan akun' }, (req, res) => send(res, profile(req.actor, req.scope.projects)));
  route('put', '/users/me', { summary: 'Ubah nomor telepon, persetujuan, dan preferensi', input: profileBody }, async (req, res) => {
    const value = req.input;
    const data = await db.transaction(async transaction => {
      const current = await m.users.findByPk(req.actor.id, { lock: true, transaction });
      current.role = req.actor.role;
      const before = profile(current);
      ensure(!value.whatsappNotifEnabled || (!value.revokeConsent && (current.consent_at || value.consentVersion)), 422, 'Persetujuan data diperlukan untuk notifikasi WhatsApp.');
      await current.update({
        ...(value.phone !== undefined && { phone: encrypt(value.phone) }),
        ...(value.biometricEnabled !== undefined && { biometric_enabled: value.biometricEnabled }),
        ...(value.pushNotifEnabled !== undefined && { push_notif: value.pushNotifEnabled }),
        ...(value.whatsappNotifEnabled !== undefined && { wa_notif: value.whatsappNotifEnabled }),
        ...(value.consentVersion && { consent_at: new Date(), consent_version: value.consentVersion }),
        ...(value.revokeConsent && { consent_at: null, consent_version: null, wa_notif: false }),
      }, { transaction });
      await upsertDevice(req, value.fcmToken, transaction);
      const after = profile(current, req.scope.projects);
      await audit(req, 'update', 'user', current, transaction,
        { ...before, phone: undefined, email: undefined }, { ...after, phone: undefined, email: undefined, phoneChanged: value.phone !== undefined });
      return after;
    });
    return send(res, data);
  });
  route('put', '/users/me/devices', { summary: 'Daftarkan token perangkat', input: z.object({ fcmToken: tokenInput }) }, async (req, res) => {
    await upsertDevice(req, req.input.fcmToken);
    return send(res, { registered: true });
  });
  route('delete', '/users/me/devices', { summary: 'Hapus token perangkat', input: z.object({ fcmToken: tokenInput }) }, async (req, res) => {
    await m.devices.destroy({ where: { user_id: req.actor.id, token_digest: digest(req.input.fcmToken) } });
    return send(res, { removed: true });
  });
  route('post', '/auth/logout', { summary: 'Cabut sesi saat ini', input: z.object({ fcmToken: tokenInput.optional() }).optional() }, async (req, res) => {
    await db.transaction(async transaction => {
      if (req.input?.fcmToken) await m.devices.destroy({
        where: { user_id: req.actor.id, token_digest: digest(req.input.fcmToken) }, transaction,
      });
      await req.session.destroy({ transaction });
      await audit(req, 'logout', 'session', req.session, transaction);
    });
    return send(res, { revoked: true });
  });
}
module.exports = { authRoutes, authenticate, phone, email };
