const bcrypt = require('bcryptjs');
const { db, models: m } = require('../models');
const { z, ensure, line } = require('../services/http');
const { email } = require('../validators/account');

async function bootstrap() {
  const input = z.object({
    email, name: line(), password: z.string().min(12).refine(value => Buffer.byteLength(value) <= 72).optional(),
  }).parse({ email: process.env.ADMIN_EMAIL, name: process.env.ADMIN_NAME, password: process.env.ADMIN_PASSWORD || undefined });
  await db.transaction(async transaction => {
    const role = await m.roles.findOne({ where: { code: 'admin' }, lock: true, transaction });
    ensure(role, 409, 'Run npm run seed before provisioning administrator access.');
    ensure(!await m.users.count({ where: { role_id: role.id }, transaction }), 409, 'An administrator already exists. Use the user management API.');
    const user = await m.users.create({
      role_id: role.id, email: input.email, name: input.name,
      ...(input.password && { password_hash: await bcrypt.hash(input.password, 12) }),
    }, { transaction });
    await m.audit_logs.create({ action: 'bootstrap_admin', entity_name: 'user', entity_id: user.id }, { transaction });
  });
  process.stdout.write('Administrator created. Use the configured authentication method.\n');
}
bootstrap().catch(error => {
  // Validation errors can include account identifiers and must stay out of deployment logs.
  process.stderr.write((error.status ? error.message : 'Administrator provisioning failed. Check configuration.') + '\n');
  process.exitCode = 1;
}).finally(() => db.close());
