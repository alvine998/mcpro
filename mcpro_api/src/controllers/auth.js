const { randomInt, timingSafeEqual } = require("node:crypto");
const bcrypt = require("bcryptjs");
const { env } = require("../config/env");
const { db, models: m } = require("../models");
const { ensure, send } = require("../services/http");
const { audit } = require("../services/access");
const { encrypt, otpHash, digest } = require("../services/crypto");
const { profile } = require("../services/dto");
const { sendEmail: mail } = require("../services/email");
const { createSession } = require("../services/session");

const otpMinutes = 5;

const maxAttempts = 5;

async function upsertDevice(req, token, transaction) {
  if (!token) return;
  const hash = digest(token);
  await m.devices.upsert(
    {
      user_id: req.actor.id,
      token_digest: hash,
      fcm_token: encrypt(token),
    },
    { transaction },
  );
}

function requestOtp(sendOtp = mail) {
  return async (req, res) => {
    const code = String(randomInt(100000, 1000000));
    const user = await db.transaction(async (transaction) => {
      const row = await m.users.findOne({
        where: { email: req.input.email },
        lock: true,
        transaction,
      });
      if (
        !row?.is_active ||
        (row.otp_sent_at && Date.now() - row.otp_sent_at.getTime() < 60000)
      )
        return null;
      await row.update(
        {
          otp_code_hash: otpHash(row.id, code),
          otp_attempts: 0,
          otp_sent_at: new Date(),
          otp_expires_at: new Date(Date.now() + otpMinutes * 60000),
        },
        { transaction },
      );
      return row;
    });
    if (user) {
      try {
        await sendOtp(
          user.email,
          "Kode OTP Midland",
          "Kode OTP Anda: " + code + ". Berlaku 5 menit.",
        );
      } catch (error) {
        await m.users.update(
          { otp_code_hash: null, otp_expires_at: null, otp_sent_at: null },
          {
            where: { id: user.id, otp_code_hash: otpHash(user.id, code) },
          },
        );
        req.log?.warn(
          { transportError: error.code || error.name },
          "OTP delivery failed",
        );
        // Keep the external response identical for known and unknown accounts.
      }
    }
    return send(
      res,
      { accepted: true },
      {
        status: 202,
        toastType: "info",
        message: "Jika akun terdaftar, kode OTP akan dikirim.",
      },
    );
  };
}

async function verifyOtp(req, res) {
  const session = await db.transaction(async (transaction) => {
    const user = await m.users.findOne({
      where: { email: req.input.email },
      lock: true,
      transaction,
    });
    if (
      !user?.is_active ||
      !user.otp_code_hash ||
      user.otp_expires_at <= new Date() ||
      user.otp_attempts >= maxAttempts
    )
      return null;
    const role = await m.roles.findByPk(user.role_id, { transaction });
    const expected = Buffer.from(user.otp_code_hash, "hex");
    const provided = Buffer.from(otpHash(user.id, req.input.otpCode), "hex");
    if (
      !timingSafeEqual(expected, provided) ||
      (req.input.role && role.code !== req.input.role)
    ) {
      await user.increment("otp_attempts", { transaction });
      return null;
    }
    await user.update(
      { otp_code_hash: null, otp_expires_at: null, otp_attempts: 0 },
      { transaction },
    );
    user.role = role;
    return createSession(user, req, transaction);
  });
  ensure(session, 401, "Kode OTP, akun, atau peran tidak valid.");
  return send(res, session, { message: "Sesi berhasil dibuka." });
}

async function loginInternal(req, res) {
  ensure(env.AUTH_PASSWORD_ENABLED, 403, "Login password dinonaktifkan.");
  const user = await m.users.findOne({
    where: { email: req.input.email },
    include: ["role"],
  });
  const valid = await bcrypt.compare(
    req.input.password,
    user?.password_hash ??
      "$2b$12$3uZ34efoMV1QJSZmmdGfqOxfE8y4FCFkwkZFM4HpMIEgUiXWwI6fy",
  );
  ensure(
    valid && user?.is_active && user.role.code !== "buyer",
    401,
    "Email atau password tidak valid.",
  );
  const session = await db.transaction(async (transaction) => {
    const current = await m.users.findByPk(user.id, {
      lock: true,
      transaction,
    });
    ensure(
      current.is_active &&
        current.role_id === user.role_id &&
        current.password_hash === user.password_hash,
      401,
      "Email atau password tidak valid.",
    );
    current.role = user.role;
    return createSession(current, req, transaction);
  });
  return send(res, session);
}

function getProfile(req, res) {
  return send(res, profile(req.actor, req.scope.projects));
}

async function updateProfile(req, res) {
  const value = req.input;
  const data = await db.transaction(async (transaction) => {
    const current = await m.users.findByPk(req.actor.id, {
      lock: true,
      transaction,
    });
    current.role = req.actor.role;
    const before = profile(current);
    ensure(
      !value.whatsappNotifEnabled ||
        (!value.revokeConsent && (current.consent_at || value.consentVersion)),
      422,
      "Persetujuan data diperlukan untuk notifikasi WhatsApp.",
    );
    await current.update(
      {
        ...(value.phone !== undefined && { phone: encrypt(value.phone) }),
        ...(value.biometricEnabled !== undefined && {
          biometric_enabled: value.biometricEnabled,
        }),
        ...(value.pushNotifEnabled !== undefined && {
          push_notif: value.pushNotifEnabled,
        }),
        ...(value.whatsappNotifEnabled !== undefined && {
          wa_notif: value.whatsappNotifEnabled,
        }),
        ...(value.consentVersion && {
          consent_at: new Date(),
          consent_version: value.consentVersion,
        }),
        ...(value.revokeConsent && {
          consent_at: null,
          consent_version: null,
          wa_notif: false,
        }),
      },
      { transaction },
    );
    await upsertDevice(req, value.fcmToken, transaction);
    const after = profile(current, req.scope.projects);
    await audit(
      req,
      "update",
      "user",
      current,
      transaction,
      { ...before, phone: undefined, email: undefined },
      {
        ...after,
        phone: undefined,
        email: undefined,
        phoneChanged: value.phone !== undefined,
      },
    );
    return after;
  });
  return send(res, data);
}

async function registerDevice(req, res) {
  await upsertDevice(req, req.input.fcmToken);
  return send(res, { registered: true });
}

async function removeDevice(req, res) {
  await m.devices.destroy({
    where: { user_id: req.actor.id, token_digest: digest(req.input.fcmToken) },
  });
  return send(res, { removed: true });
}

async function logout(req, res) {
  await db.transaction(async (transaction) => {
    if (req.input?.fcmToken)
      await m.devices.destroy({
        where: {
          user_id: req.actor.id,
          token_digest: digest(req.input.fcmToken),
        },
        transaction,
      });
    await req.session.destroy({ transaction });
    await audit(req, "logout", "session", req.session, transaction);
  });
  return send(res, { revoked: true });
}

module.exports = {
  requestOtp,
  verifyOtp,
  loginInternal,
  getProfile,
  updateProfile,
  registerDevice,
  removeDevice,
  logout,
};
