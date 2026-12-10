const { Sequelize, Transaction } = require('sequelize');
const { env } = require('./env');
const config = require('./cli')[env.NODE_ENV];

const db = new Sequelize({
  ...config,
  isolationLevel: Transaction.ISOLATION_LEVELS.READ_COMMITTED,
});
module.exports = { db };
