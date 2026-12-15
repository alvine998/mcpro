const { spawnSync } = require('node:child_process');
const path = require('node:path');

const SEED_FILE = '20261210000200-core-data.js';
const ALREADY_APPLIED = 'Migration is not pending';
const ROOT = path.resolve(__dirname, '../..');
const CLI = path.join(ROOT, 'node_modules', '.bin', 'sequelize-cli');

// The core seeder is idempotent, but sequelize-cli exits non-zero when the
// seed is already recorded, which would fail every redeploy. Only that
// specific outcome is treated as success; any other seed failure fails.
const result = spawnSync(CLI, ['db:seed', '--seed', SEED_FILE], { cwd: ROOT, encoding: 'utf8' });

if (result.error) {
  process.stderr.write(`Failed to run sequelize-cli: ${result.error.message}\n`);
  process.exitCode = 1;
} else {
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  const alreadyApplied = `${result.stdout ?? ''}\n${result.stderr ?? ''}`.includes(ALREADY_APPLIED);
  if (result.status !== 0 && alreadyApplied) {
    process.stdout.write(`Core seed ${SEED_FILE} already applied; skipping.\n`);
  } else if (result.status !== 0) {
    process.exitCode = result.status ?? 1;
  }
}
