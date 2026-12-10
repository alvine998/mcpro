const auth = require('../controllers/auth');
const { authRateLimit } = require('../middlewares/auth');
const { expirySeconds } = require('../services/session');
const { z, roles } = require('../services/http');
const { email, phone } = require('../validators/account');

const tokenInput = z.string().trim().min(10).max(4096);
const requestBody = z.object({ email });
const verifyBody = requestBody.extend({ otpCode: z.string().regex(/^\d{6}$/), role: roles.optional() });
const loginBody = requestBody.extend({ password: z.string().min(1).max(72) });
const profileBody = z.object({
  phone: phone.optional(), biometricEnabled: z.boolean().optional(), whatsappNotifEnabled: z.boolean().optional(),
  pushNotifEnabled: z.boolean().optional(), consentVersion: z.string().trim().min(1).max(40).optional(),
  revokeConsent: z.boolean().optional(), fcmToken: tokenInput.optional(),
});

function authRoutes(route, sendOtp) {
  const ipLimit = authRateLimit(50);
  route('post', '/auth/request-otp', {
    summary: 'Minta kode OTP email', public: true, input: requestBody, middleware: [ipLimit, authRateLimit(5, true)],
    example: { accepted: true },
  }, auth.requestOtp(sendOtp));
  route('post', '/auth/verify-otp', {
    summary: 'Verifikasi OTP dan buka sesi', public: true, input: verifyBody, middleware: [ipLimit, authRateLimit(12, true)],
    example: { user: { id: 'ba277347-9912-40d0-8182-970143c0b299', role: 'buyer' }, token: 'eyJ...', expiresIn: expirySeconds },
  }, auth.verifyOtp);
  route('post', '/auth/login-internal', {
    summary: 'Login password akun internal', public: true, input: loginBody, middleware: [ipLimit, authRateLimit(10, true)],
    example: { user: { role: 'admin' }, token: 'eyJ...', expiresIn: expirySeconds },
  }, auth.loginInternal);
  route('get', '/users/me', { summary: 'Profil dan cakupan akun' }, auth.getProfile);
  route('put', '/users/me', { summary: 'Ubah nomor telepon, persetujuan, dan preferensi', input: profileBody }, auth.updateProfile);
  route('put', '/users/me/devices', { summary: 'Daftarkan token perangkat', input: z.object({ fcmToken: tokenInput }) }, auth.registerDevice);
  route('delete', '/users/me/devices', { summary: 'Hapus token perangkat', input: z.object({ fcmToken: tokenInput }) }, auth.removeDevice);
  route('post', '/auth/logout', { summary: 'Cabut sesi saat ini', input: z.object({ fcmToken: tokenInput.optional() }).optional() }, auth.logout);
}

module.exports = { authRoutes };
