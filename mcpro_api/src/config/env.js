const { existsSync } = require('node:fs');
const { z } = require('zod');

if (existsSync('.env')) process.loadEnvFile();
const flag = (fallback) => z.enum(['true', 'false']).default(String(fallback)).transform(value => value === 'true');
const optional = z.string().default('');
const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(0).max(65535).default(4000),
  DB_HOST: z.string().default('127.0.0.1'),
  DB_PORT: z.coerce.number().int().default(3306),
  DB_NAME: z.string().default('mcpro'),
  DB_USER: z.string().default('mcpro'),
  DB_PASSWORD: optional,
  DB_SSL_CA: optional,
  JWT_SECRET: optional,
  DATA_ENCRYPTION_KEY: optional,
  CORS_ORIGINS: z.string().default('http://localhost:3000').transform(value => value.split(',').map(origin => origin.trim()).filter(Boolean)),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
  REQUIRE_HTTPS: flag(false),
  AUTH_PASSWORD_ENABLED: flag(false),
  RESEND_API_KEY: z.string().trim().default(''),
  RESEND_FROM: z.string().trim().default(''),
  LOCAL_STORAGE_DIR: z.string().default('.storage'),
  R2_ACCOUNT_ID: z.string().trim().default(''),
  R2_ACCESS_KEY_ID: z.string().trim().default(''),
  R2_SECRET_ACCESS_KEY: z.string().trim().default(''),
  R2_BUCKET_NAME: z.string().trim().default(''),
  R2_JURISDICTION: z.enum(['default', 'eu', 'fedramp']).default('default'),
  R2_PUBLIC_URL: z.string().trim().pipe(z.union([z.literal(''), z.url({ protocol: /^https$/ })])).default(''),
  S3_BUCKET: optional,
  S3_REGION: z.string().default('ap-southeast-3'),
  S3_ENDPOINT: optional,
  FIREBASE_ENABLED: flag(false),
  WHATSAPP_GATEWAY_URL: optional,
  WHATSAPP_GATEWAY_TOKEN: optional,
  JOBS_ENABLED: flag(true),
  DELAY_THRESHOLD: z.coerce.number().min(0).max(100).default(10),
  EARLY_WARNING_DAYS: z.coerce.number().int().min(1).default(14),
  DEMO_SEED: flag(false),
  DEMO_PASSWORD: optional,
  DEMO_OTP_EMAILS: z.string().default('field@demo.com,buyer@demo.com').transform(value => value.split(',').map(email => email.trim().toLowerCase()).filter(Boolean)),
  DEMO_OTP_CODE: z.string().trim().pipe(z.union([z.literal(''), z.string().regex(/^\d{6}$/)])).default('123123'),
});
const env = schema.parse(process.env);
const r2Settings = [env.R2_ACCOUNT_ID, env.R2_ACCESS_KEY_ID, env.R2_SECRET_ACCESS_KEY, env.R2_BUCKET_NAME];
const r2Configured = r2Settings.every(Boolean);
const resendConfigured = Boolean(env.RESEND_API_KEY && env.RESEND_FROM);

function validateRuntime() {
  if (env.JWT_SECRET.length < 32) throw new Error('Set JWT_SECRET to at least 32 characters.');
  if (!/^[a-f0-9]{64}$/i.test(env.DATA_ENCRYPTION_KEY)) throw new Error('Set DATA_ENCRYPTION_KEY to 64 hexadecimal characters.');
  if ((r2Settings.some(Boolean) && !r2Configured) || (r2Configured && !/^[a-f0-9]{32}$/i.test(env.R2_ACCOUNT_ID))) {
    throw new Error('Set the R2 account ID, access key ID, secret access key and bucket name together.');
  }
  if ((env.RESEND_API_KEY || env.RESEND_FROM) && !resendConfigured) {
    throw new Error('Set both RESEND_API_KEY and RESEND_FROM.');
  }
  if (env.NODE_ENV === 'production' && (!env.REQUIRE_HTTPS || !r2Configured || !resendConfigured || env.DEMO_SEED)) {
    throw new Error('Production requires HTTPS, Cloudflare R2, Resend and demo seeding disabled.');
  }
}
module.exports = { env, validateRuntime, r2Configured, resendConfigured };
