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
  SMTP_HOST: optional,
  SMTP_PORT: z.coerce.number().int().default(587),
  SMTP_USER: optional,
  SMTP_PASSWORD: optional,
  SMTP_FROM: optional,
  MAIL_TRANSPORT: z.enum(['smtp', 'json']).default('smtp'),
  LOCAL_STORAGE_DIR: z.string().default('.storage'),
  S3_BUCKET: optional,
  S3_REGION: z.string().default('ap-southeast-3'),
  S3_ENDPOINT: optional,
  S3_KMS_KEY_ID: optional,
  FIREBASE_ENABLED: flag(false),
  WHATSAPP_GATEWAY_URL: optional,
  WHATSAPP_GATEWAY_TOKEN: optional,
  JOBS_ENABLED: flag(true),
  DELAY_THRESHOLD: z.coerce.number().min(0).max(100).default(10),
  EARLY_WARNING_DAYS: z.coerce.number().int().min(1).default(14),
  DEMO_SEED: flag(false),
  DEMO_PASSWORD: optional,
});
const env = schema.parse(process.env);

function validateRuntime() {
  if (env.JWT_SECRET.length < 32) throw new Error('Set JWT_SECRET to at least 32 characters.');
  if (!/^[a-f0-9]{64}$/i.test(env.DATA_ENCRYPTION_KEY)) throw new Error('Set DATA_ENCRYPTION_KEY to 64 hexadecimal characters.');
  if (env.NODE_ENV === 'production' && (!env.REQUIRE_HTTPS || !env.S3_BUCKET || !env.SMTP_HOST || !env.SMTP_FROM || env.MAIL_TRANSPORT !== 'smtp' || env.DEMO_SEED)) {
    throw new Error('Production requires HTTPS, private S3 storage, SMTP and demo seeding disabled.');
  }
}
module.exports = { env, validateRuntime };
