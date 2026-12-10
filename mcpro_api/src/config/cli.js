const { readFileSync } = require('node:fs');
const { env } = require('./env');

const config = {
  dialect: 'mysql',
  host: env.DB_HOST,
  port: env.DB_PORT,
  database: env.DB_NAME,
  username: env.DB_USER,
  password: env.DB_PASSWORD,
  logging: false,
  timezone: '+00:00',
  pool: { max: 12, min: 0, acquire: 15000, idle: 10000 },
  dialectOptions: {
    dateStrings: false,
    ...(env.DB_SSL_CA && { ssl: { ca: readFileSync(env.DB_SSL_CA, 'utf8'), rejectUnauthorized: true } }),
  },
  migrationStorageTableName: 'sequelize_migrations',
  seederStorage: 'sequelize',
  seederStorageTableName: 'sequelize_seeders',
};
module.exports = { development: config, production: config, test: config };
