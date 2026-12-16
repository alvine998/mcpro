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

function isDemoOtpAccount(email) {
  return Boolean(env.DEMO_OTP_CODE) && env.DEMO_OTP_EMAILS.includes(email);
}

function requestOtp(sendOtp = mail) {
  return async (req, res) => {
    const demoAccount = isDemoOtpAccount(req.input.email);
    const code = demoAccount
      ? env.DEMO_OTP_CODE
      : String(randomInt(100000, 1000000));
    const user = await db.transaction(async (transaction) => {
      const row = await m.users.findOne({
        where: { email: req.input.email },
        lock: true,
        transaction,
      });
      if (
        !row?.is_active ||
        (!demoAccount &&
          row.otp_sent_at &&
          Date.now() - row.otp_sent_at.getTime() < 60000)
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
      let delivered = true;
      let transportError;
      if (!demoAccount) {
        try {
          const otpHtml = [
            '<!doctype html>',
            '<html lang="id">',
            '<head>',
            '<meta charset="utf-8">',
            '<meta name="viewport" content="width=device-width, initial-scale=1">',
            '<title>Kode OTP Midland</title>',
            '</head>',
            '<body style="margin:0;padding:24px 12px;background:#f4f7f5;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1f2933;">',
            '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;border-collapse:separate;border-spacing:0;">',
            '<tr><td style="padding:28px;border-radius:16px;background:#ffffff;border:1px solid #e4ebe7;">',
            '<div style="margin-bottom:20px;font-size:20px;font-weight:800;color:#246b45;">Midland</div>',
            '<h1 style="margin:0 0 10px;font-size:24px;line-height:32px;color:#17221c;">Kode verifikasi Anda</h1>',
            '<p style="margin:0 0 24px;font-size:15px;line-height:24px;color:#526159;">Gunakan kode satu kali berikut untuk masuk ke akun Midland Anda.</p>',
            '<div style="padding:20px;text-align:center;border-radius:12px;background:#edf6f1;border:1px solid #d3e8dc;">',
            '<div style="font-size:32px;line-height:40px;font-weight:800;letter-spacing:8px;color:#1d633e;user-select:all;-webkit-user-select:all;">' + code + '</div>',
            '</div>',
            '<p style="margin:18px 0 8px;text-align:center;font-size:13px;line-height:20px;color:#6b7771;">Kode berlaku selama ' + otpMinutes + ' menit.</p>',
            '<p style="margin:0;text-align:center;font-size:13px;line-height:20px;color:#526159;">Ketuk atau blok kode di atas untuk menyalin secara manual.</p>',
            '<p style="margin:24px 0 0;font-size:12px;line-height:20px;color:#7a8580;">Jangan bagikan kode ini kepada siapa pun. Midland tidak pernah meminta kode OTP Anda melalui telepon atau pesan.</p>',
            '</td></tr>',
            '</table>',
            '</body>',
            '</html>',
          ].join('');
          await sendOtp(
            user.email,
            "Kode OTP Midland",
            "Kode OTP Anda: " + code + ". Berlaku 5 menit.",
            { html: otpHtml },
          );
        } catch (error) {
          delivered = false;
          transportError = error.code || error.name;
          await m.users.update(
            { otp_code_hash: null, otp_expires_at: null, otp_sent_at: null },
            {
              where: { id: user.id, otp_code_hash: otpHash(user.id, code) },
            },
          );
          req.log?.warn(
            { transportError },
            "OTP delivery failed",
          );
          // Keep the external response identical for known and unknown accounts.
        }
      }
      try {
        await audit({ ...req, actor: user }, "request_otp", "otp", user, undefined, null, {
          delivered,
          ...(demoAccount && { demoOtp: true }),
          ...(transportError && { transportError }),
        });
      } catch (error) {
        req.log?.warn({ errorName: error.name }, "OTP audit failed");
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
  const tokenDigest = digest(req.input.fcmToken);
  await upsertDevice(req, req.input.fcmToken);
  await audit(req, "register_device", "device", { id: req.actor.id }, undefined, null, { tokenDigest });
  return send(res, { registered: true });
}

async function removeDevice(req, res) {
  const tokenDigest = digest(req.input.fcmToken);
  await m.devices.destroy({
    where: { user_id: req.actor.id, token_digest: tokenDigest },
  });
  await audit(req, "remove_device", "device", { id: req.actor.id }, undefined, null, { tokenDigest });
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
