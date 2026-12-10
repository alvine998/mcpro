const pino = require('pino');
const { env } = require('./config/env');
const { db } = require('./models');
const { createApp } = require('./app');
const { startJobs } = require('./jobs');

const logger = pino();
async function start() {
  const app = createApp({ logger });
  await db.authenticate();
  const server = app.listen(env.PORT, () => logger.info({ port: server.address().port }, 'Midland Build Tracker API started'));
  const jobs = startJobs(logger);
  async function shutdown() {
    for (const job of jobs) await job.stop();
    server.close(async () => { await db.close(); });
  }
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}
start().catch(error => {
  logger.fatal({ errorName: error.name, reason: error.original?.code || error.message }, 'Could not start API');
  process.exitCode = 1;
});
