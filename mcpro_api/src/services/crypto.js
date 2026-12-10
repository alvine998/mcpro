const { randomBytes, createCipheriv, createDecipheriv, createHmac, createHash } = require('node:crypto');
const { env } = require('../config/env');

function encrypt(value) {
  if (!value) return null;
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', Buffer.from(env.DATA_ENCRYPTION_KEY, 'hex'), iv);
  const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map(part => part.toString('base64url')).join('.');
}
function decrypt(value) {
  if (!value) return '';
  const [iv, tag, ciphertext] = value.split('.').map(part => Buffer.from(part, 'base64url'));
  const decipher = createDecipheriv('aes-256-gcm', Buffer.from(env.DATA_ENCRYPTION_KEY, 'hex'), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}
const otpHash = (userId, code) => createHmac('sha256', env.JWT_SECRET).update('otp:' + userId + ':' + code).digest('hex');
const digest = value => createHash('sha256').update(value).digest('hex');

module.exports = { encrypt, decrypt, otpHash, digest };
