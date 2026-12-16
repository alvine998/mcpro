const { test, mock } = require('node:test');
const assert = require('node:assert/strict');

Object.assign(process.env, {
  NODE_ENV: 'test',
  JWT_SECRET: 'example-integration-test-secret-not-for-deployment',
  DATA_ENCRYPTION_KEY: '1'.repeat(64),
  DEMO_OTP_EMAILS: 'field@demo.com,buyer@demo.com',
  DEMO_OTP_CODE: '123123',
});

const { db, models: m } = require('../src/models');
const { otpHash } = require('../src/services/crypto');
const { requestOtp, verifyOtp } = require('../src/controllers/auth');

function createRes() {
  return {
    statusCode: 200,
    payload: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.payload = body;
      return this;
    },
  };
}

function makeUser({ id, email, roleCode, otpSentAt = null }) {
  const row = {
    id,
    name: 'Demo User',
    email,
    phone: '',
    role_id: 'role-' + roleCode,
    is_active: true,
    otp_code_hash: null,
    otp_attempts: 0,
    otp_sent_at: otpSentAt,
    otp_expires_at: null,
    async update(fields) {
      Object.assign(row, fields);
      return row;
    },
    async increment(field) {
      row[field] += 1;
      return row;
    },
  };
  return row;
}

test('demo OTP accounts use static 123123, skip email delivery, and bypass cooldown', async (t) => {
  const users = new Map([
    ['field@demo.com', makeUser({ id: 'user-field', email: 'field@demo.com', roleCode: 'field_supervisor', otpSentAt: new Date() })],
    ['buyer@demo.com', makeUser({ id: 'user-buyer', email: 'buyer@demo.com', roleCode: 'buyer', otpSentAt: new Date() })],
  ]);

  t.mock.method(db, 'transaction', async (fn) => fn({}));
  t.mock.method(m.users, 'findOne', async ({ where }) => users.get(where.email) ?? null);
  t.mock.method(m.roles, 'findByPk', async (roleId) => ({ id: roleId, code: roleId.replace('role-', '') }));
  t.mock.method(m.sessions, 'create', async (data) => data);
  t.mock.method(m.audit_logs, 'create', async (data) => data);
  t.mock.method(m.projects, 'findAll', async () => []);
  t.mock.method(m.project_members, 'findAll', async () => []);
  t.mock.method(m.units, 'findAll', async () => []);
  t.mock.method(m.buyers, 'findOne', async () => null);

  const sendOtp = mock.fn(async () => {});
  const handleRequestOtp = requestOtp(sendOtp);

  for (const [email, expectedRole] of [
    ['field@demo.com', 'field_supervisor'],
    ['buyer@demo.com', 'buyer'],
  ]) {
    const reqRes = createRes();
    await handleRequestOtp({ input: { email }, log: { warn() {} } }, reqRes);
    assert.equal(reqRes.statusCode, 202);
    assert.deepEqual(reqRes.payload.data, { accepted: true });
    assert.equal(sendOtp.mock.callCount(), 0);

    const row = users.get(email);
    assert.equal(row.otp_code_hash, otpHash(row.id, '123123'));

    // Wrong OTP is still rejected
    await assert.rejects(
      () => verifyOtp({ input: { email, otpCode: '000000' } }, createRes()),
      { status: 401 },
    );

    // Static OTP 123123 succeeds
    const verifyRes = createRes();
    await verifyOtp({ input: { email, otpCode: '123123', role: expectedRole } }, verifyRes);
    assert.equal(verifyRes.statusCode, 200);
    assert.equal(verifyRes.payload.data.user.email, email);
    assert.equal(verifyRes.payload.data.user.role, expectedRole);
  }
});

test('non-demo account still sends random OTP via email and enforces cooldown', async (t) => {
  const regular = makeUser({ id: 'user-regular', email: 'regular@example.com', roleCode: 'buyer' });

  t.mock.method(db, 'transaction', async (fn) => fn({}));
  t.mock.method(m.users, 'findOne', async ({ where }) => (where.email === regular.email ? regular : null));
  t.mock.method(m.audit_logs, 'create', async (data) => data);

  const sentCodes = [];
  const sendOtp = mock.fn(async (_to, _subject, text) => {
    sentCodes.push(text.match(/\d{6}/)[0]);
  });
  const handleRequestOtp = requestOtp(sendOtp);

  await handleRequestOtp({ input: { email: regular.email }, log: { warn() {} } }, createRes());
  assert.equal(sendOtp.mock.callCount(), 1);
  assert.equal(regular.otp_code_hash, otpHash(regular.id, sentCodes[0]));

  // Second request within 60s is ignored by cooldown
  await handleRequestOtp({ input: { email: regular.email }, log: { warn() {} } }, createRes());
  assert.equal(sendOtp.mock.callCount(), 1);
});
