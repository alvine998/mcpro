const { env, resendConfigured } = require('../config/env');
const { ApiError } = require('./http');

async function sendEmail(to, subject, text, { idempotencyKey, attachments, html } = {}) {
  if (!resendConfigured) throw new ApiError(503, 'Layanan email belum dikonfigurasi.');
  const payload = { from: env.RESEND_FROM, to: [to], subject, text, ...(html && { html }), ...(attachments && { attachments }) };
  let response;
  try {
    response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + env.RESEND_API_KEY,
        'Content-Type': 'application/json',
        ...(idempotencyKey && { 'Idempotency-Key': idempotencyKey }),
      },
      body: JSON.stringify(payload),
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    });
  } catch (cause) {
    const error = new ApiError(503, 'Layanan email tidak dapat dihubungi.');
    error.code = cause.name === 'TimeoutError' ? 'RESEND_TIMEOUT' : 'RESEND_UNAVAILABLE';
    throw error;
  }
  const result = await response.json().catch(() => null);
  if (!response.ok || typeof result?.id !== 'string' || !result.id) {
    const error = new ApiError(502, 'Pengiriman email gagal.');
    const code = typeof result?.name === 'string' && /^[a-z0-9_]{1,60}$/.test(result.name) ? result.name : 'http_' + response.status;
    error.code = 'RESEND_' + code;
    if (response.status === 429) {
      const seconds = Number(response.headers.get('retry-after'));
      if (Number.isFinite(seconds) && seconds > 0) error.retryAfterMs = seconds * 1000;
    }
    throw error;
  }
  return result.id;
}

module.exports = { sendEmail };
